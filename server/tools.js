// The custom tools the booking agent can call, and how this server runs them.
// The agent never sees or sets the caller's phone number: it comes from Twilio, not the conversation.
import { SHOP, Core, openSlots, createBooking, money, describeWhen } from "./shop.js";
import { sendSms, ownerPhone } from "./sms.js";

export const TOOL_DEFINITIONS = [
  {
    type: "custom",
    name: "get_services",
    description:
      "Returns the full service menu with current prices by vehicle size, how long each takes, open hours, and current discounts. Call this before quoting any price or service.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
  {
    type: "custom",
    name: "check_availability",
    description:
      "Returns the open start times on a date for a set of services (their combined length decides which times fit). If the date has no openings, it also lists the next few dates that do. Call this before offering any time.",
    input_schema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Date to check, YYYY-MM-DD" },
        service_ids: { type: "array", items: { type: "string" }, description: "Service ids from get_services" },
      },
      required: ["date", "service_ids"],
    },
  },
  {
    type: "custom",
    name: "create_booking",
    description:
      "Books the appointment. Only call this after reading the full summary (services, vehicle, date, time, address, total) back to the customer and hearing a clear yes.",
    input_schema: {
      type: "object",
      properties: {
        customer_name: { type: "string" },
        address: { type: "string", description: "Where the vehicle will be (street, town)" },
        vehicle: { type: "string", enum: SHOP.vehicles.map((v) => v.id) },
        service_ids: { type: "array", items: { type: "string" } },
        date: { type: "string", description: "YYYY-MM-DD" },
        start_time: { type: "string", description: "24-hour start time HH:MM, exactly as returned by check_availability" },
        new_customer: { type: "boolean", description: "True if this is the customer's first time with Peak Shine (15% off)" },
        notes: { type: "string", description: "Anything the detailer should know (pet hair, heavy stains, gate code...)" },
      },
      required: ["customer_name", "address", "vehicle", "service_ids", "date", "start_time", "new_customer"],
    },
  },
  {
    type: "custom",
    name: "request_owner_callback",
    description:
      "Texts the owner to follow up personally. Use for anything you can't do: changing or cancelling an existing booking, complaints, custom quotes, or when the customer asks for a person.",
    input_schema: {
      type: "object",
      properties: { reason: { type: "string", description: "One or two sentences for the owner" } },
      required: ["reason"],
    },
  },
  {
    type: "custom",
    name: "end_call",
    description: "Phone calls only: hang up after your next reply is spoken. Use once the customer is done.",
    input_schema: { type: "object", properties: {}, required: [] },
  },
];

const hhmmToMin = (s) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || ""));
  return m ? +m[1] * 60 + +m[2] : null;
};
const minToHhmm = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
const isStringArray = (v) => Array.isArray(v) && v.every((x) => typeof x === "string");
const dateOk = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);

// ctx: { phone, channel: "sms" | "call", endCall: boolean }
export async function runTool(name, input, ctx) {
  input = input && typeof input === "object" ? input : {};
  switch (name) {
    case "get_services":
      return {
        vehicles: SHOP.vehicles,
        services: SHOP.services.map((s) => ({
          id: s.id, name: s.name, category: s.category, description: s.desc,
          price: s.price, price_is_starting_at: !!s.startingAt, minutes: s.duration,
          can_book_alone: !!s.core,
        })),
        new_customer_discount: `${SHOP.newCustomerDiscount * 100}% off the total for first-time customers`,
        open_hours: Object.fromEntries(
          ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => [d, SHOP.hours[i] ? `${Core.fmtTime(SHOP.hours[i][0] * 60)}-${Core.fmtTime(SHOP.hours[i][1] * 60)}` : "closed"])
        ),
        service_area: SHOP.area,
        payment: "Paid at the appointment. Customers can also book online and pay a 20% deposit or in full.",
      };

    case "check_availability": {
      if (!dateOk(input.date) || !isStringArray(input.service_ids)) return { error: "Send date as YYYY-MM-DD and service_ids as a list." };
      const quote = Core.quote(SHOP, input.service_ids, "car", false);
      if (!quote.items.length) return { error: "No known service ids. Call get_services." };
      const fmt = (d) => ({ date: d, times: openSlots(d, quote.duration).map((t) => ({ start_time: minToHhmm(t), spoken: Core.fmtTime(t) })) });
      const result = { job_minutes: quote.duration, ...fmt(input.date) };
      if (!result.times.length) {
        const next = [];
        const day = Core.parseDateKey(input.date);
        for (let i = 1; i <= 21 && next.length < 3; i++) {
          day.setDate(day.getDate() + 1);
          const r = fmt(Core.dateKey(day));
          if (r.times.length) next.push({ date: r.date, weekday: day.toLocaleDateString("en-US", { weekday: "long" }), first_times: r.times.slice(0, 4) });
        }
        result.next_open_dates = next;
      }
      return result;
    }

    case "create_booking": {
      const time = hhmmToMin(input.start_time);
      if (typeof input.customer_name !== "string" || typeof input.address !== "string" || !isStringArray(input.service_ids) || !dateOk(input.date) || time == null)
        return { error: "Missing or invalid fields. Check name, address, service_ids, date (YYYY-MM-DD) and start_time (HH:MM)." };
      try {
        const b = createBooking({
          serviceIds: input.service_ids,
          vehicle: input.vehicle,
          newCustomer: input.new_customer === true,
          date: input.date,
          time,
          source: ctx.channel === "call" ? "phone assistant" : "text assistant",
          payment: { status: "due at appointment" },
          customer: { name: input.customer_name.trim(), phone: ctx.phone, address: input.address.trim(), notes: typeof input.notes === "string" ? input.notes : "" },
        });
        const total = money(b.total) + (b.priceIsStartingAt ? "+" : "");
        await sendSms(ownerPhone(),
          `New booking ${b.id} (${b.source}): ${b.customer.name}, ${b.customer.phone}\n${describeWhen(b)}\n${b.services.join(", ")} · ${b.vehicle}\n${b.customer.address}\nTotal ${total}${b.newCustomer ? " (15% new customer applied)" : ""}${b.customer.notes ? "\nNotes: " + b.customer.notes : ""}`);
        if (ctx.channel === "call") {
          await sendSms(ctx.phone, `Peak Shine Detailing: you're booked for ${describeWhen(b)} at ${b.customer.address}. ${b.services.join(", ")}. Total ${total}, paid at the appointment. Ref ${b.id}. Questions? Call or text ${SHOP.phone}.`);
        }
        return { booked: true, booking_id: b.id, when: describeWhen(b), total, total_is_starting_price: b.priceIsStartingAt };
      } catch (err) {
        return { booked: false, error: err.message === "That time was just taken" ? "That time is no longer open. Check availability again and offer other times." : err.message };
      }
    }

    case "request_owner_callback":
      await sendSms(ownerPhone(), `Callback requested by ${ctx.phone} (${ctx.channel}): ${String(input.reason || "").slice(0, 500)}`);
      return { sent: true, tell_customer: `The owner will reach out to you soon at ${ctx.phone}.` };

    case "end_call":
      if (ctx.channel !== "call") return { error: "Only available on phone calls." };
      ctx.endCall = true;
      return { ok: true };

    default:
      return { error: `Unknown tool ${name}` };
  }
}
