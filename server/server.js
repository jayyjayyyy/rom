import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import twilio from "twilio";
import { SHOP, busyMap, checkBooking, createBooking, newBookingId, money, describeWhen } from "./shop.js";
import { squareEnabled, charge, refund, friendlyCardError } from "./square.js";
import { chat, FALLBACK } from "./agent.js";
import { sendSms, ownerPhone } from "./sms.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const app = express();
app.set("trust proxy", true); // hosts terminate HTTPS in front of us; Twilio signatures use the public https URL
app.use(express.urlencoded({ extended: false, limit: "20kb" }));
app.use(express.json({ limit: "20kb" }));

// ---------- Website ----------
const SITE_FILES = ["index.html", "styles.css", "app.js", "config.js", "booking-core.js"];
app.get("/", (req, res) => res.sendFile(path.join(root, "index.html")));
for (const f of SITE_FILES) app.get("/" + f, (req, res) => res.sendFile(path.join(root, f)));

// The Android app loads the site from inside the app (origin https://localhost), so allow it to call the API.
const APP_ORIGINS = new Set(["https://localhost", "capacitor://localhost", "http://localhost"]);
app.use("/api", (req, res, next) => {
  const origin = req.get("Origin");
  if (origin && APP_ORIGINS.has(origin)) {
    res.set({ "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST", "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin" });
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

app.get("/api/busy", (req, res) => res.json(busyMap()));

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const readCustomer = (c = {}) => ({ name: str(c.name, 100), phone: str(c.phone, 30), email: str(c.email, 120), address: str(c.address, 200) });
const amountFor = (total, option) => (option === "full" ? total : Math.round(total * SHOP.depositRate * 100) / 100);

async function notifyOwner(b, paidNote) {
  await sendSms(ownerPhone(), `New website booking ${b.id}: ${b.customer.name}, ${b.customer.phone}\n${describeWhen(b)}\n${b.services.join(", ")}\n${b.customer.address}\nTotal ${money(b.total)}${b.priceIsStartingAt ? "+" : ""} · ${paidNote}`);
}

// Booking without payment: only while Square isn't set up (demo). Once Square is on, use /api/pay.
app.post("/api/bookings", async (req, res) => {
  if (squareEnabled()) return res.status(403).json({ error: "Please pay to book." });
  const b = req.body || {};
  const customer = readCustomer(b.customer);
  if (!customer.name || !customer.phone || !customer.address) return res.status(400).json({ error: "Missing contact details" });
  try {
    const option = b.payType === "full" ? "full" : "deposit";
    const booking = createBooking({
      serviceIds: b.serviceIds, vehicle: b.vehicle, newCustomer: b.newCustomer === true, date: b.date, time: b.time,
      source: "website", customer,
      payment: { status: "demo - not charged", option },
    });
    await notifyOwner(booking, `${option}, demo - not charged`);
    res.json({ ...booking, paid: amountFor(booking.total, option) });
  } catch (err) {
    res.status(409).json({ error: err.message });
  }
});

// Charge the card with Square, then book. If the slot was taken in the moment between, refund automatically.
app.post("/api/pay", async (req, res) => {
  if (!squareEnabled()) return res.status(503).json({ error: "Card payments aren't set up yet." });
  const b = req.body || {};
  const customer = readCustomer(b.customer);
  if (!customer.name || !customer.phone || !customer.address) return res.status(400).json({ error: "Missing contact details" });
  if (typeof b.sourceId !== "string" || !b.sourceId) return res.status(400).json({ error: "Missing card details" });
  const option = b.payType === "full" ? "full" : "deposit";
  const details = { serviceIds: b.serviceIds, vehicle: b.vehicle, newCustomer: b.newCustomer === true, date: b.date, time: b.time };

  let quote;
  try { quote = checkBooking(details); } catch (err) { return res.status(409).json({ error: err.message }); }

  const id = newBookingId();
  const amount = amountFor(quote.total, option); // always computed here, never taken from the browser
  let payment;
  try {
    payment = await charge({
      sourceId: b.sourceId, amount, bookingId: id, email: customer.email,
      note: `${SHOP.name} ${option === "full" ? "payment" : "deposit"} ${id}: ${quote.items.map((s) => s.name).join(", ")} on ${b.date}`,
    });
  } catch (err) {
    console.error("Square charge failed:", err.code, err.message);
    return res.status(402).json({ error: friendlyCardError(err) });
  }

  try {
    const booking = createBooking({
      ...details, id, source: "website", customer,
      payment: { status: "paid", provider: "square", option, amount, squarePaymentId: payment.id },
    });
    await notifyOwner(booking, `paid ${money(amount)} by card (${option})`);
    res.json({ ...booking, paid: amount });
  } catch (err) {
    try { await refund(payment, "Time slot no longer available"); } catch (e) { console.error("REFUND FAILED for", payment.id, e.message); await sendSms(ownerPhone(), `Refund needed: Square payment ${payment.id} (${money(amount)}) for ${customer.name} ${customer.phone}. Their slot was taken.`); }
    res.status(409).json({ error: "That time was just taken" });
  }
});

// ---------- Twilio: text messages ----------
const twilioHook = twilio.webhook({ validate: process.env.TWILIO_VALIDATE !== "false" });
const { MessagingResponse, VoiceResponse } = twilio.twiml;
const VOICE = { voice: process.env.TWILIO_VOICE || "Polly.Joanna-Neural" };

app.post("/sms", twilioHook, (req, res) => {
  const from = req.body.From;
  const text = String(req.body.Body || "").slice(0, 1500);
  // Answer Twilio right away and text the reply when it's ready, so slow turns never time out.
  res.type("text/xml").send(new MessagingResponse().toString());
  if (!from || !text.trim()) return;
  chat(from, "sms", text).then((reply) => sendSms(from, reply));
});

// ---------- Twilio: phone calls ----------
// Each spoken turn starts the agent in the background; /voice/wait polls for its reply
// so no request to Twilio runs longer than its 15-second limit.
const pendingCalls = new Map(); // CallSid -> { reply: Promise<string>, ctx }

function listen(vr, prompt) {
  const g = vr.gather({ input: "speech", action: "/voice/turn", speechTimeout: "auto", language: "en-US" });
  if (prompt) g.say(VOICE, prompt);
  vr.say(VOICE, `I didn't hear anything, so I'll let you go. You can call or text this number anytime to book. Goodbye!`);
  vr.hangup();
  return vr;
}

app.post("/voice", twilioHook, (req, res) => {
  const vr = listen(new VoiceResponse(), `Thanks for calling ${SHOP.name}! I'm the automated booking assistant. What can I help you book today?`);
  res.type("text/xml").send(vr.toString());
});

app.post("/voice/turn", twilioHook, (req, res) => {
  const { CallSid, From, SpeechResult } = req.body;
  const vr = new VoiceResponse();
  if (!SpeechResult) return res.type("text/xml").send(listen(vr, "Sorry, I didn't catch that. Could you say it again?").toString());
  const ctx = {};
  pendingCalls.set(CallSid, { reply: chat(From, "call", String(SpeechResult).slice(0, 1000), ctx), ctx });
  vr.redirect("/voice/wait");
  res.type("text/xml").send(vr.toString());
});

app.post("/voice/wait", twilioHook, async (req, res) => {
  const { CallSid } = req.body;
  const vr = new VoiceResponse();
  const pending = pendingCalls.get(CallSid);
  if (!pending) return res.type("text/xml").send(listen(vr, "Sorry, could you say that again?").toString());

  const reply = await Promise.race([pending.reply, new Promise((r) => setTimeout(() => r(null), 10_000))]);
  if (reply == null) {
    vr.pause({ length: 1 });
    vr.redirect("/voice/wait");
  } else {
    pendingCalls.delete(CallSid);
    if (pending.ctx.endCall || reply === FALLBACK) {
      vr.say(VOICE, reply);
      vr.hangup();
    } else {
      listen(vr, reply);
    }
  }
  res.type("text/xml").send(vr.toString());
});

app.get("/healthz", (req, res) => res.send("ok"));

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`${SHOP.name} running on http://localhost:${port}`);
  if (!process.env.AGENT_ID) console.log("AGENT_ID not set: the phone/text assistant will only reply with the fallback message. Run `npm run setup`.");
});
