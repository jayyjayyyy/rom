import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import twilio from "twilio";
import { SHOP, busyMap, createBooking, money, describeWhen } from "./shop.js";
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

app.get("/api/busy", (req, res) => res.json(busyMap()));

app.post("/api/bookings", async (req, res) => {
  const b = req.body || {};
  const c = b.customer || {};
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  if (!str(c.name, 100) || !str(c.phone, 30) || !str(c.address, 200)) return res.status(400).json({ error: "Missing contact details" });
  try {
    const booking = createBooking({
      serviceIds: b.serviceIds,
      vehicle: b.vehicle,
      newCustomer: b.newCustomer === true,
      date: b.date,
      time: b.time,
      source: "website",
      // The website's card form is a demo until Stripe is connected (see README), so nothing was charged.
      payment: { status: SHOP.checkoutEndpoint ? "pending" : "demo - not charged", option: b.payType === "full" ? "full" : "deposit" },
      customer: { name: str(c.name, 100), phone: str(c.phone, 30), email: str(c.email, 120), address: str(c.address, 200) },
    });
    const paid = booking.payment.option === "full" ? booking.total : Math.round(booking.total * SHOP.depositRate * 100) / 100;
    await sendSms(ownerPhone(), `New website booking ${booking.id}: ${booking.customer.name}, ${booking.customer.phone}\n${describeWhen(booking)}\n${booking.services.join(", ")}\n${booking.customer.address}\nTotal ${money(booking.total)} (${booking.payment.option}, ${booking.payment.status})`);
    res.json({ ...booking, paid });
  } catch (err) {
    res.status(409).json({ error: err.message });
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
