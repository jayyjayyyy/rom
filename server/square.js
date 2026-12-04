// Square Payments API (https://developer.squareup.com/reference/square/payments-api/create-payment).
// The access token is secret and lives only in the server's environment.
import crypto from "node:crypto";
import { SHOP } from "./shop.js";

const TOKEN = process.env.SQUARE_ACCESS_TOKEN || "";
const APP_ID = SHOP.square?.applicationId || "";
const BASE = process.env.SQUARE_BASE_URL /* testing only */ || (APP_ID.startsWith("sandbox-") ? "https://connect.squareupsandbox.com" : "https://connect.squareup.com");
const VERSION = "2026-11-18";

export const squareEnabled = () => !!(TOKEN && APP_ID && SHOP.square?.locationId);

async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Square-Version": VERSION, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.errors?.length) {
    const e = data.errors?.[0] || {};
    const err = new Error(e.detail || `Square error ${res.status}`);
    err.code = e.code;
    throw err;
  }
  return data;
}

const cents = (dollars) => Math.round(dollars * 100);

// Charges a card token from the Web Payments SDK. Returns the Square payment object.
export async function charge({ sourceId, amount, bookingId, note, email }) {
  const { payment } = await call("/v2/payments", {
    idempotency_key: crypto.randomUUID(),
    source_id: sourceId,
    amount_money: { amount: cents(amount), currency: "USD" },
    location_id: SHOP.square.locationId,
    autocomplete: true,
    reference_id: bookingId,
    note: note.slice(0, 500),
    ...(email ? { buyer_email_address: email } : {}),
  });
  if (!payment || !["COMPLETED", "APPROVED"].includes(payment.status)) throw new Error("Payment was not completed");
  return payment;
}

export async function refund(payment, reason) {
  return call("/v2/refunds", {
    idempotency_key: crypto.randomUUID(),
    payment_id: payment.id,
    amount_money: payment.amount_money,
    reason: reason.slice(0, 192),
  });
}

// Turns Square's error codes into something a customer can act on.
export function friendlyCardError(err) {
  const byCode = {
    CARD_DECLINED: "Your card was declined. Please try another card.",
    GENERIC_DECLINE: "Your card was declined. Please try another card.",
    INSUFFICIENT_FUNDS: "Your card was declined for insufficient funds.",
    CVV_FAILURE: "The security code (CVC) didn't match. Please check it.",
    ADDRESS_VERIFICATION_FAILURE: "The billing ZIP code didn't match your card.",
    INVALID_EXPIRATION: "The card's expiration date is invalid.",
    EXPIRATION_FAILURE: "The card's expiration date is invalid.",
    INVALID_CARD: "That card number isn't valid.",
    CARD_NOT_SUPPORTED: "That card type isn't supported. Please try another card.",
    VERIFY_CVV_FAILURE: "The security code (CVC) didn't match. Please check it.",
  };
  return byCode[err.code] || "Payment could not be completed. Please try again or use another card.";
}
