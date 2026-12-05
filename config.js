// ============================================================
//  BUSINESS CONFIG — edit this file to customize the site AND
//  the AI phone/text assistant (the server reads this file too).
// ============================================================
(function (root) {
  const SHOP = {
    name: "Peak Shine Detailing",
    tagline: "Showroom shine, brought to your driveway.",
    intro: "Hand-corrected paint, deep-cleaned interiors, and headlights restored to clear — brought straight to your driveway.",
    area: "Mobile auto detailing · Pittsfield, MA",
    phone: "413-464-4100",          // your phone, shown on the site and texted about new bookings
    aiPhone: "",                    // your Twilio number for the AI assistant (see README). Blank = buttons use `phone`
    email: "",
    timezone: "America/New_York",

    depositRate: 0.20,              // 20% deposit option
    newCustomerDiscount: 0.15,      // 15% off for first-time customers

    // Open hours (24h clock). Sunday = 0 ... Saturday = 6. null = closed
    hours: {
      0: null,
      1: [8, 18],
      2: [8, 18],
      3: [8, 18],
      4: [8, 18],
      5: [8, 18],
      6: [9, 15],
    },
    slotIntervalMinutes: 30,
    daysAhead: 60,
    minLeadHours: 12,

    vehicles: [
      { id: "car",   label: "Car / Coupe" },
      { id: "suv",   label: "SUV / Crossover" },
      { id: "truck", label: "Truck / Van" },
    ],

    // price: a number, or { car, suv, truck } for size-based pricing.
    // startingAt: shows "$200+" — the final price is confirmed on site.
    // core: true = can be booked on its own; add-ons need a core service.
    services: [
      { id: "interior", category: "Core services", core: true, name: "Interior Detail",
        desc: "Vacuum, wipe-down, glass, console & door jambs.",
        price: { car: 100, suv: 125, truck: 150 }, duration: 120 },
      { id: "exterior", category: "Core services", core: true, name: "Exterior Detail",
        desc: "Hand wash, decontaminate, dry & protect.",
        price: { car: 100, suv: 125, truck: 150 }, duration: 120 },
      { id: "headlights", category: "Core services", core: true, name: "Headlight Restoration",
        desc: "Wet sand, multi-stage polish, ceramic seal.",
        price: 90, duration: 60 },
      { id: "ceramic", category: "Core services", core: true, name: "Ceramic Coating",
        desc: "Long-term gloss & paint protection.",
        price: 300, duration: 240 },
      { id: "engine", category: "Core services", core: true, name: "Engine Bay Cleaning",
        desc: "Degrease, detail & dress safely.",
        price: 50, duration: 45 },
      { id: "polish", category: "Add-ons", core: true, name: "Polishing (Paint Correction)",
        desc: "Machine polish to remove swirls and restore gloss. Final price depends on paint condition.",
        price: 200, startingAt: true, duration: 180 },
      { id: "trim", category: "Add-ons", name: "Trim Dressing",
        desc: "Restores and protects faded exterior trim.",
        price: 15, duration: 15 },
      { id: "tire", category: "Add-ons", name: "Tire Dressing",
        desc: "Deep black, long-lasting tire finish.",
        price: 15, duration: 15 },
      { id: "pethair", category: "Extra care", name: "Pet Hair Removal",
        desc: "For heavier shedding that takes extra time to do right.",
        price: 25, duration: 30 },
      { id: "steam", category: "Extra care", name: "Steam Cleaning",
        desc: "Deep sanitizing steam for seats, carpets and vents.",
        price: 30, duration: 30 },
    ],

    // Where the server (server/) is hosted, e.g. "https://peakshine.onrender.com".
    // The Android app needs this to reach your calendar and payments. The website can leave it blank.
    siteUrl: "",

    // Square card payments. Both values are public (safe to put here); the secret
    // access token goes only on the server (SQUARE_ACCESS_TOKEN). Blank = demo mode, nothing charged.
    // Sandbox IDs start with "sandbox-sq0idb-", live ones with "sq0idp-".
    square: {
      applicationId: "",
      locationId: "",
    },
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SHOP;
  else root.SHOP = SHOP;
})(this);
