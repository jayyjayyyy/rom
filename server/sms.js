import twilio from "twilio";

const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;
const client = TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN ? twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN) : null;

// Sends a text from the business's Twilio number. Never throws: a failed text is logged, not fatal.
export async function sendSms(to, body) {
  if (!to) return;
  if (!client || !TWILIO_PHONE_NUMBER) {
    console.log(`[sms not sent: Twilio not configured] to ${to}: ${body}`);
    return;
  }
  try {
    await client.messages.create({ to, from: TWILIO_PHONE_NUMBER, body });
  } catch (err) {
    console.error(`SMS to ${to} failed:`, err.message);
  }
}

export const ownerPhone = () => process.env.OWNER_PHONE || "";
