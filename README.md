# Peak Shine Detailing — booking site + AI phone/text assistant

Customers can book two ways:

1. **Online:** pick vehicle size and services, then a date, then an open time, then pay a **20% deposit** or **in full**. First-time customers can tick the box for **15% off**.
2. **Call or text:** the **Call to book** and **Text to book** buttons reach an AI booking assistant built on Claude. It answers 24/7, quotes your real prices, checks open times, and books the appointment. It texts the customer a confirmation and texts you the details.

Both channels share one calendar, so a time booked by phone disappears from the website.

```
index.html, styles.css, app.js   the website
config.js                        YOUR business details, services, prices, hours (edit this)
booking-core.js                  pricing + availability rules, shared by site and assistant
server/                          hosts the site and runs the phone/text assistant
```

## Edit your business details

Everything lives in **`config.js`**: name, phone, hours, services and prices (Interior/Exterior use car/SUV/truck prices), deposit %, new-customer discount, and `aiPhone` (your Twilio number once you have one). The site and the assistant both read it.

The open hours are placeholders (Mon–Fri 8am–6pm, Sat 9am–3pm, closed Sunday). **Set your real hours.** Job lengths are estimates too.

## Running it

- **Just the website:** open `index.html`, or host the root folder anywhere static. Without the server it runs in demo mode: sample "booked" times, and bookings are saved only in the visitor's browser.
- **Website + AI assistant:** run the server (below). It serves the website too, with the real shared calendar.

## Setting up the AI phone/text assistant

You need three accounts: **Anthropic** (the AI), **Twilio** (the phone number), and a host that runs Node.js (e.g. Render or Railway).

1. **Anthropic:** create an account and API key at console.anthropic.com.
2. **Create the assistant once** (on your computer, from `server/`):
   ```bash
   npm install
   ant auth login        # or: export ANTHROPIC_API_KEY=sk-ant-...
   npm run setup
   ```
   It prints `AGENT_ID` and `ENVIRONMENT_ID`. Keep them for step 4. The assistant runs on Claude Managed Agents (beta). Anthropic hosts the conversation; this server handles the calendar.
3. **Twilio:** buy a local number with Voice + SMS (a 413 number suits Pittsfield). In the US, texting businesses must complete **A2P 10DLC registration** in the Twilio console before texts deliver reliably. This takes a few days, so start early.
4. **Deploy `server/`** to your host with start command `npm start` and these environment variables:

   | Variable | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your Anthropic API key |
   | `AGENT_ID`, `ENVIRONMENT_ID` | from step 2 |
   | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | from the Twilio console |
   | `TWILIO_PHONE_NUMBER` | your Twilio number, e.g. `+14135550123` |
   | `OWNER_PHONE` | your cell, e.g. `+15186874629` (gets a text for every booking) |
   | `DATA_DIR` | a **persistent disk** path; bookings are saved here as JSON |
   | `SESSION_BUDGET_CENTS` | optional; spending cap per conversation, default `300` ($3) |

   Without a persistent disk, many hosts wipe files on each redeploy, and you would lose bookings.
5. **Point Twilio at your server.** On the number's settings page:
   - *A call comes in* → Webhook `https://YOUR-SITE/voice` (POST)
   - *A message comes in* → Webhook `https://YOUR-SITE/sms` (POST)
6. Put the Twilio number in `config.js` as `aiPhone`, so the website's Call/Text buttons go to the assistant.

**What the assistant does and doesn't do:**
- It collects vehicle, services, date/time, name and address.
- It reads the booking back and gets a yes before booking.
- It takes no card payments; payment is due at the appointment.
- It doesn't reschedule or cancel. For those, and for complaints or a request to talk to a person, it texts you to call the customer back.
- Its instructions are in `server/setup.js`. Its tools are in `server/tools.js`.
- To change how it talks, edit `SYSTEM_PROMPT`, then run `npm run setup -- --force` and update `AGENT_ID`. This creates a new agent.
- Price and hour changes in `config.js` take effect immediately.

**Costs:** Twilio charges a few dollars a month for the number, plus per minute and per text. Claude usage is billed per conversation on your Anthropic account. A typical booking costs a small fraction of the per-conversation cap.

## Payments (website)

The card form is in **demo mode** and charges nothing. To take real payments:
1. Add an endpoint that creates a [Stripe Checkout Session](https://stripe.com/docs/payments/checkout) for the amount in the posted booking JSON (`paid`), and returns `{ "url": session.url }`.
2. Set `checkoutEndpoint` in `config.js`.

The card fields then disappear, and customers pay on Stripe's page. Never collect real card numbers in your own form.

Bookings and payments are recorded as `server/data/bookings.json` (or under `DATA_DIR`).
