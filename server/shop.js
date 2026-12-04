// Loads the same config.js and booking-core.js the website uses, so prices,
// hours and availability rules are defined in exactly one place.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
export const SHOP = require("../config.js");
export const Core = require("../booking-core.js");

// All date math happens in the shop's local time zone.
process.env.TZ = SHOP.timezone;

const dataDir = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
const file = path.join(dataDir, "bookings.json");
fs.mkdirSync(dataDir, { recursive: true });

export function loadBookings() {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return []; }
}

function saveBookings(all) {
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(all, null, 2));
  fs.renameSync(tmp, file);
}

export function busyFor(dateKey) {
  return loadBookings()
    .filter((b) => b.date === dateKey && b.status !== "cancelled")
    .map((b) => [b.time, b.time + b.duration]);
}

export function busyMap() {
  const out = {};
  for (const b of loadBookings()) {
    if (b.status === "cancelled") continue;
    (out[b.date] ||= []).push([b.time, b.time + b.duration]);
  }
  return out;
}

export function openSlots(dateKey, durationMin) {
  return Core.slotsFor(SHOP, Core.parseDateKey(dateKey), durationMin, busyFor(dateKey), Date.now());
}

const VEHICLES = new Set(SHOP.vehicles.map((v) => v.id));
const SERVICES = new Set(SHOP.services.map((s) => s.id));

// Validates and saves a booking. Prices are always recomputed here, never trusted from the caller.
// Bookings are written synchronously, so two requests can't take the same slot.
export function checkBooking({ serviceIds, vehicle, newCustomer, date, time }) {
  if (!Array.isArray(serviceIds) || !serviceIds.length || !serviceIds.every((id) => SERVICES.has(id)))
    throw new Error("Unknown service");
  if (!VEHICLES.has(vehicle)) throw new Error("Unknown vehicle type");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(time)) throw new Error("Invalid date or time");
  const quote = Core.quote(SHOP, serviceIds, vehicle, !!newCustomer);
  if (!quote.hasCore) throw new Error("Add-ons need at least one core service");
  if (!openSlots(date, quote.duration).includes(time)) throw new Error("That time was just taken");
  return quote;
}

export const newBookingId = () => "PS" + Date.now().toString(36).toUpperCase();

export function createBooking({ id, serviceIds, vehicle, newCustomer, date, time, customer, source, payment }) {
  const quote = checkBooking({ serviceIds, vehicle, newCustomer, date, time });

  const booking = {
    id: id || newBookingId(),
    createdAt: new Date().toISOString(),
    status: "confirmed",
    source,
    date,
    time,
    duration: quote.duration,
    vehicle,
    newCustomer: !!newCustomer,
    serviceIds,
    services: quote.items.map((s) => s.name),
    total: quote.total,
    priceIsStartingAt: quote.startingAt,
    payment,
    customer,
  };
  saveBookings(loadBookings().concat(booking));
  return booking;
}

export const money = (n) => "$" + n.toFixed(2).replace(/\.00$/, "");
export const describeWhen = (b) =>
  `${Core.parseDateKey(b.date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} at ${Core.fmtTime(b.time)}`;
