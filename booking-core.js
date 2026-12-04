// Pricing and availability rules shared by the website and the AI assistant server,
// so both always quote the same prices and offer the same times.
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");

  function priceOf(svc, vehicleId) {
    return typeof svc.price === "number" ? svc.price : svc.price[vehicleId] ?? svc.price.car;
  }

  function quote(shop, serviceIds, vehicleId, newCustomer) {
    const items = shop.services.filter((s) => serviceIds.includes(s.id));
    const subtotal = items.reduce((t, s) => t + priceOf(s, vehicleId), 0);
    const discount = newCustomer ? Math.round(subtotal * shop.newCustomerDiscount * 100) / 100 : 0;
    const total = Math.round((subtotal - discount) * 100) / 100;
    return {
      items: items.map((s) => ({ id: s.id, name: s.name, price: priceOf(s, vehicleId), startingAt: !!s.startingAt })),
      subtotal,
      discount,
      total,
      deposit: Math.round(total * shop.depositRate * 100) / 100,
      duration: items.reduce((t, s) => t + s.duration, 0),
      startingAt: items.some((s) => s.startingAt),
      hasCore: items.some((s) => s.core),
    };
  }

  const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDateKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const fmtTime = (mins) => {
    const h = Math.floor(mins / 60), m = mins % 60;
    return `${((h + 11) % 12) + 1}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
  };

  // busy: array of [startMin, endMin] already booked that day. now: ms timestamp.
  function slotsFor(shop, date, durationMin, busy, now) {
    const hrs = shop.hours[date.getDay()];
    if (!hrs || durationMin <= 0) return [];
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    const last = new Date(today); last.setDate(last.getDate() + shop.daysAhead);
    if (date < today || date > last) return [];
    const earliest = now + shop.minLeadHours * 3600e3;
    const out = [];
    for (let t = hrs[0] * 60; t + durationMin <= hrs[1] * 60; t += shop.slotIntervalMinutes) {
      const when = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, t).getTime();
      if (when < earliest) continue;
      if (busy.some(([s, e]) => t < e && t + durationMin > s)) continue;
      out.push(t);
    }
    return out;
  }

  const api = { priceOf, quote, slotsFor, dateKey, parseDateKey, fmtTime };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.BookingCore = api;
})(this);
