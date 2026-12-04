// ============================================================
//  BUSINESS CONFIG — edit this file to customize your app
// ============================================================
window.SHOP = {
  name: "Apex Auto Detailing",
  tagline: "Showroom finish, at your driveway.",
  phone: "(555) 123-4567",
  email: "bookings@example.com",

  // Percentage required as a deposit (0.20 = 20%)
  depositRate: 0.20,

  // Booking window and hours (24h clock). Sunday = 0 ... Saturday = 6
  hours: {
    0: null,              // Sunday: closed
    1: [8, 18],           // Monday 8am–6pm
    2: [8, 18],
    3: [8, 18],
    4: [8, 18],
    5: [8, 18],
    6: [9, 15],           // Saturday 9am–3pm
  },
  slotIntervalMinutes: 30,
  daysAhead: 60,          // how far out customers can book
  minLeadHours: 12,       // earliest a booking can be made from now

  // Vehicle size multipliers applied to every service price
  vehicles: [
    { id: "car",   label: "Car / Coupe",     multiplier: 1.0 },
    { id: "suv",   label: "SUV / Crossover", multiplier: 1.15 },
    { id: "truck", label: "Truck / Van",     multiplier: 1.25 },
  ],

  // Services: price in dollars, duration in minutes
  services: [
    { id: "exterior", category: "Packages", name: "Exterior Wash & Wax",
      desc: "Hand wash, decontamination, wheels & tires, spray wax.",
      price: 79, duration: 90 },
    { id: "interior", category: "Packages", name: "Interior Deep Clean",
      desc: "Vacuum, shampoo carpets & seats, wipe-down, glass, odor treatment.",
      price: 129, duration: 120 },
    { id: "full", category: "Packages", name: "Full Detail", popular: true,
      desc: "Our complete interior + exterior package with clay bar & sealant.",
      price: 229, duration: 240 },
    { id: "correction", category: "Paint & Protection", name: "Paint Correction (1-Step)",
      desc: "Machine polish to remove light swirls and restore gloss.",
      price: 349, duration: 300 },
    { id: "ceramic", category: "Paint & Protection", name: "Ceramic Coating",
      desc: "Multi-year ceramic protection. Includes prep polish.",
      price: 699, duration: 360 },
    { id: "headlights", category: "Add-ons", name: "Headlight Restoration",
      desc: "Sand, polish and UV-seal cloudy headlights.",
      price: 59, duration: 45 },
    { id: "engine", category: "Add-ons", name: "Engine Bay Clean",
      desc: "Safe degrease and dressing of the engine bay.",
      price: 49, duration: 30 },
    { id: "pethair", category: "Add-ons", name: "Pet Hair Removal",
      desc: "Extra time and tools for stubborn pet hair.",
      price: 39, duration: 30 },
  ],

  // Optional: Stripe. Leave blank to run the payment page in demo mode.
  // See README.md for how to connect real payments.
  checkoutEndpoint: "",
};
