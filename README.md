# Peak Shine Detailing — booking site + AI phone/text assistant

Customers can book two ways:

1. **Online:** pick vehicle size and services, then a date, then an open time, then pay a **20% deposit** or **in full**. First-time customers can tick the box for **15% off**.
2. **Call or text:** the **Call to book** and **Text to book** buttons reach an AI booking assistant built on Claude. It answers 24/7, quotes your real prices, checks open times, and books the appointment. It texts the customer a confirmation and texts you the details.

Both channels share one calendar, so a time booked by phone disappears from the website.

```
index.html, styles.css, app.js   the website
config.js                        YOUR business details, services, prices, hours (edit this)
booking-core.js                  pricing + availability rules, shared by site and assistant
server/                          hosts the site, takes Square payments, runs the phone/text assistant
android-app/                     the Android app (the same booking site, packaged with Capacitor)
```

## Edit your business details

Everything lives in **`config.js`**: name, phone, hours, services and prices (Interior/Exterior use car/SUV/truck prices), deposit %, new-customer discount, `aiPhone` (your Twilio number once you have one), `siteUrl` (where the server is hosted) and your Square IDs. The site, the app and the assistant all read it.

The open hours are placeholders (Mon–Fri 8am–6pm, Sat 9am–3pm, closed Sunday). **Set your real hours.** Job lengths are estimates too.

## Running it

- **Just the website:** open `index.html`, or host the root folder anywhere static. Without the server it runs in demo mode: sample "booked" times, and bookings are saved only in the visitor's browser.
- **Website + AI assistant:** run the server (below). It serves the website too, with the real shared calendar.

## Setting up the AI phone/text assistant

You need three accounts: **Anthropic** (the AI), **Twilio** (the phone number), and a host that runs Node.js (see Hosting on Render below).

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
   | `SQUARE_ACCESS_TOKEN` | your Square access token (see Payments) |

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

## Hosting on Render

`render.yaml` sets up everything on [Render](https://render.com): the website, the payment API and the AI assistant, on one always-on server (about $7.25/month: the $7 starter plan plus a 1 GB disk that keeps your bookings).

1. Make a Render account at render.com and choose **Sign in with GitHub**.
2. In the Render dashboard click **New → Blueprint**, pick the `rom` repository, and click **Apply**/**Deploy**.
3. Render asks for the secret values (Anthropic, Twilio, Square, your cell). Leave any you don't have yet blank. You can add them later under the service's **Environment** tab; saving there redeploys.
4. When the deploy finishes, your site is live at `https://peak-shine.onrender.com` (Render shows the exact address). Opening `/healthz` there should show `ok`.
5. Then:
   - Put that address in `config.js` as `siteUrl` (so the Android app talks to it), and rebuild the app.
   - Point Twilio's webhooks at `https://YOUR-ADDRESS/voice` and `/sms` (step 5 above).
   - To use your own domain (e.g. peakshinedetailing.com), add it under the service's **Settings → Custom Domains**.

Every push to `main` that changes the website or `server/` redeploys automatically. **Until `SQUARE_ACCESS_TOKEN` and the Square IDs in `config.js` are set, the site takes bookings without payment**, so set up Square before you share the link.

## Payments with Square (website and app)

Until Square is connected, the card form is in **demo mode** and charges nothing. With Square connected:

- The customer types their card into **Square's own secure card field**. Card numbers never touch your server.
- The server charges the deposit or full amount. It always recalculates the price itself, then books the slot.
- If two people pay for the same time at the same moment, the second payment is **refunded automatically**. If a refund ever fails, you get a text.
- Square sends the money to your Square account like any other sale, and it shows in your Square Dashboard.

**Set up:**
1. Sign in at developer.squareup.com with your Square account and create an application.
2. Test first with the **Sandbox** credentials:
   - In `config.js`, set `square.applicationId` (`sandbox-sq0idb-...`) and `square.locationId`.
   - On the server, set the environment variable `SQUARE_ACCESS_TOKEN` to the sandbox access token.
   - Pay with Square's test card `4111 1111 1111 1111`, any future expiry, any CVC, ZIP `12345`.
3. To go live, swap in your **Production** application ID (`sq0idp-...`), location ID and access token.

The access token is secret. Keep it only in the server's environment variables, never in `config.js`.

Phone and text bookings still pay at the appointment.

Bookings and payments are recorded in `server/data/bookings.json` (or under `DATA_DIR`).

## Android app

`android-app/` packages the booking site as an Android app called **Peak Shine**, with your icon and splash screen. Its Call and Text buttons open the phone's dialer and messaging app.

**Before you publish the app, host the server and set `siteUrl`** in `config.js` (e.g. `https://peakshine.onrender.com`). The app needs it to reach your live calendar and Square. Without it, the app runs in demo mode. With it, if the phone is offline, the app says so and points customers to call or text, instead of booking.

**Build** (needs Node.js, JDK 21 and the Android SDK, or just install Android Studio):
```bash
cd android-app
npm install
npm run apk        # test build: android/app/build/outputs/apk/debug/app-debug.apk
```
Install the test APK on a phone by opening the file and allowing "install unknown apps".

After any change to the website or `config.js`, run `npm run sync` (or `npm run apk`). That copies the site into the app.

**Google Play:** Play needs a signed release bundle.
1. Open `android-app/android` in Android Studio.
2. Choose **Build → Generate Signed App Bundle**. Create an upload key and back it up: losing it means you can't update the app.
3. Upload the `.aab` in the Google Play Console. There is a one-time $25 developer fee, and Play asks for a privacy policy, because the app collects names, phone numbers and addresses.
