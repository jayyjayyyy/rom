# Detailing Booking App

A mobile-friendly booking site for a car detailing business. Customers:

1. **Pick their vehicle size and services.** Prices adjust by vehicle size, and a running summary shows the total and the 20% deposit.
2. **Choose a date, then an available time.** Times are based on your business hours and the total job length, and booked times are blocked out.
3. **Pay.** Either the **20% deposit** or the **full amount**, then they get a confirmation with the balance due.

No build step: open `index.html` in a browser, or host the folder on any static host (GitHub Pages, Netlify, Vercel).

## Customize

Everything business-specific is in **`config.js`**:

- `name`, `tagline`, `phone`, `email`
- `services`: name, description, price ($), duration (minutes), category, `popular` flag
- `vehicles`: size options and their price multipliers
- `hours`: open hours per weekday (`null` = closed)
- `depositRate`, `slotIntervalMinutes`, `daysAhead`, `minLeadHours`

## Payments

Out of the box the payment page runs in **demo mode**: it validates the form but **charges nothing**, and it saves the booking in the browser so that time slot shows as taken.

To take real payments, connect Stripe:

1. Create a small server endpoint (e.g. a Netlify/Vercel function) that receives the booking JSON
   (`services`, `date`, `time`, `total`, `paid`, `payType`, `customer`) and creates a
   [Stripe Checkout Session](https://stripe.com/docs/payments/checkout) for `paid` dollars.
   Return `{ "url": session.url }`.
2. Set `checkoutEndpoint` in `config.js` to that endpoint's URL.

The card fields are then hidden, and customers are sent to Stripe's secure checkout page to pay.
Never collect real card numbers in your own form.

## Availability

Availability is currently simulated: `seededBusy()` in `app.js` adds placeholder bookings, and new
bookings are saved only in the customer's browser. For a live business, store bookings in a database
(or sync with Google Calendar) and load them in `busyBlocks()`, so every customer sees the same availability.
