{
  const S = window.SHOP;
  const C = window.BookingCore;
  const $ = (sel) => document.querySelector(sel);
  const money = (n) => "$" + n.toFixed(2).replace(/\.00$/, "");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const STEPS = ["services", "schedule", "payment", "done"];
  const BOOKINGS_KEY = "peakshine_bookings_v1";

  const state = {
    step: "services",
    vehicle: S.vehicles[0].id,
    selected: new Set(),
    newCustomer: false,
    date: null,
    time: null,
    viewMonth: null,
  };

  // Modes:
  //  - live:    talking to the server (see server/): shared calendar with phone/text bookings
  //  - offline: siteUrl is set (e.g. the Android app) but the server can't be reached; booking is paused
  //  - demo:    no server configured; sample availability, bookings stay in this browser
  const API = S.siteUrl ? S.siteUrl.replace(/\/?$/, "/") : "";
  const squareOn = !!(S.square && S.square.applicationId && S.square.locationId);
  let serverBusy = null;
  let mode = "loading";
  function connect() {
    return fetch(API + "api/busy")
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((b) => { serverBusy = b; mode = "live"; })
      .catch(() => { mode = S.siteUrl ? "offline" : "demo"; })
      .finally(() => { $("#offline").hidden = mode !== "offline"; state.viewMonth = null; if (state.step === "schedule") { renderCalendar(); renderTimes(); } renderSummary(); });
  }
  connect();

  // ---------- Pricing ----------
  const q = () => C.quote(S, [...state.selected], state.vehicle, state.newCustomer);
  const priceLabel = (s) => money(C.priceOf(s, state.vehicle)) + (s.startingAt ? "+" : "");
  const fmtDur = (m) => {
    const h = Math.floor(m / 60), r = m % 60;
    return [h ? `${h} hr` : "", r ? `${r} min` : ""].filter(Boolean).join(" ");
  };
  const fmtDate = (d) => d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });

  // ---------- Availability ----------
  const loadLocal = () => { try { return JSON.parse(localStorage.getItem(BOOKINGS_KEY)) || []; } catch { return []; } };
  const saveLocal = (b) => { try { localStorage.setItem(BOOKINGS_KEY, JSON.stringify(loadLocal().concat(b))); } catch {} };

  // Demo-only placeholder bookings so the calendar looks realistic without a server.
  const demoBusy = (d) => {
    let seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const hrs = S.hours[d.getDay()];
    if (!hrs) return [];
    const out = [];
    for (let i = 0, n = Math.floor(rand() * 3); i < n; i++) {
      const start = (hrs[0] + Math.floor(rand() * (hrs[1] - hrs[0] - 1))) * 60;
      out.push([start, start + 60 + Math.floor(rand() * 3) * 60]);
    }
    return out;
  };
  const busyBlocks = (d) => {
    const key = C.dateKey(d);
    if (mode === "live") return serverBusy[key] || [];
    if (mode !== "demo") return null;
    return demoBusy(d).concat(loadLocal().filter((b) => b.date === key).map((b) => [b.time, b.time + b.duration]));
  };
  const slotsFor = (d) => { const busy = busyBlocks(d); return busy ? C.slotsFor(S, d, q().duration, busy, Date.now()) : []; };

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const lastDay = new Date(today); lastDay.setDate(lastDay.getDate() + S.daysAhead);

  // ---------- Services ----------
  function renderVehicles() {
    const el = $("#vehicle-picker");
    el.innerHTML = "";
    const sized = S.services.find((s) => typeof s.price === "object");
    S.vehicles.forEach((v) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vehicle";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(v.id === state.vehicle));
      b.innerHTML = `${esc(v.label)}<small>${sized ? `Interior/Exterior ${money(sized.price[v.id])}` : ""}</small>`;
      b.onclick = () => { state.vehicle = v.id; renderVehicles(); renderServices(); renderSummary(); };
      el.appendChild(b);
    });
  }

  function renderServices() {
    const el = $("#service-list");
    el.innerHTML = "";
    [...new Set(S.services.map((s) => s.category))].forEach((cat) => {
      const t = document.createElement("div");
      t.className = "cat-title"; t.textContent = cat;
      const grid = document.createElement("div");
      grid.className = "services";
      S.services.filter((s) => s.category === cat).forEach((s) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "service";
        b.setAttribute("aria-pressed", String(state.selected.has(s.id)));
        b.innerHTML = `
          <span class="s-check">✓</span>
          <div class="s-top">
            <span class="s-name">${esc(s.name)}</span>
            <span class="s-price">${priceLabel(s)}</span>
          </div>
          <span class="s-desc">${esc(s.desc)}</span>
          <span class="s-dur">About ${fmtDur(s.duration)}</span>`;
        b.onclick = () => {
          state.selected.has(s.id) ? state.selected.delete(s.id) : state.selected.add(s.id);
          state.time = null;
          b.setAttribute("aria-pressed", String(state.selected.has(s.id)));
          renderSummary();
        };
        grid.appendChild(b);
      });
      el.append(t, grid);
    });
  }
  $("#new-customer").addEventListener("change", (e) => { state.newCustomer = e.target.checked; renderSummary(); });

  // ---------- Schedule ----------
  function renderCalendar() {
    if (!state.viewMonth) {
      let first = today;
      for (let i = 0; i <= S.daysAhead; i++) {
        const d = new Date(today); d.setDate(d.getDate() + i);
        if (slotsFor(d).length) { first = d; break; }
      }
      state.viewMonth = new Date(first.getFullYear(), first.getMonth(), 1);
    }
    const vm = state.viewMonth;
    $("#cal-title").textContent = vm.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    $("#cal-prev").disabled = vm <= new Date(today.getFullYear(), today.getMonth(), 1);
    $("#cal-next").disabled = new Date(vm.getFullYear(), vm.getMonth() + 1, 1) > lastDay;

    const grid = $("#cal-days");
    grid.innerHTML = "";
    for (let i = 0; i < vm.getDay(); i++) {
      const e = document.createElement("span"); e.className = "day empty"; grid.appendChild(e);
    }
    const days = new Date(vm.getFullYear(), vm.getMonth() + 1, 0).getDate();
    for (let n = 1; n <= days; n++) {
      const d = new Date(vm.getFullYear(), vm.getMonth(), n);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "day";
      b.textContent = n;
      if (+d === +today) b.classList.add("today");
      if (state.date && +d === +state.date) b.classList.add("selected");
      b.disabled = slotsFor(d).length === 0;
      b.setAttribute("aria-label", fmtDate(d) + (b.disabled ? " (unavailable)" : ""));
      b.onclick = () => { state.date = d; state.time = null; renderCalendar(); renderTimes(); renderSummary(); };
      grid.appendChild(b);
    }
  }

  function renderTimes() {
    const el = $("#times");
    el.innerHTML = "";
    const hint = $("#times-hint");
    if (!state.date) {
      $("#times-heading").textContent = "Available times";
      hint.textContent = "Select a date to see open times.";
      hint.hidden = false;
      return;
    }
    $("#times-heading").textContent = `Available times · ${fmtDate(state.date)}`;
    const slots = slotsFor(state.date);
    hint.hidden = slots.length > 0;
    hint.textContent = "No open times this day. Try another date.";
    slots.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "time" + (state.time === t ? " selected" : "");
      b.textContent = C.fmtTime(t);
      b.onclick = () => { state.time = t; renderTimes(); renderSummary(); };
      el.appendChild(b);
    });
  }
  $("#cal-prev").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() - 1, 1); renderCalendar(); };
  $("#cal-next").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() + 1, 1); renderCalendar(); };

  // ---------- Summary ----------
  function renderSummary() {
    const qt = q();
    $("#summary-items").innerHTML = qt.items.length
      ? qt.items.map((s) => `<div class="sum-line"><span>${esc(s.name)}</span><span>${money(s.price)}${s.startingAt ? "+" : ""}</span></div>`).join("")
        + (qt.discount ? `<div class="sum-line discount"><span>New customer 15% off</span><span>−${money(qt.discount)}</span></div>` : "")
      : `<div class="empty">No services selected yet.</div>`;

    const meta = [];
    if (qt.items.length) meta.push(S.vehicles.find((v) => v.id === state.vehicle).label, `About ${fmtDur(qt.duration)}`);
    if (state.date) meta.push(fmtDate(state.date));
    if (state.time != null) meta.push(`${C.fmtTime(state.time)} – ${C.fmtTime(state.time + qt.duration)}`);
    $("#summary-meta").innerHTML = meta.map((m) => `<span>${esc(m)}</span>`).join("");

    $("#summary-total").textContent = money(qt.total) + (qt.startingAt ? "+" : "");
    $("#summary-deposit").textContent = qt.items.length ? `20% deposit: ${money(qt.deposit)}` : "";
    $("#amt-deposit").textContent = money(qt.deposit);
    $("#amt-full").textContent = money(qt.total);
    $("#core-hint").hidden = !(qt.items.length && !qt.hasCore);
    updatePayButton();

    const next = $("#next-btn");
    if (state.step === "services") {
      next.textContent = "Choose date & time";
      next.disabled = !qt.hasCore || mode === "offline";
    } else if (state.step === "schedule") {
      next.textContent = "Continue to payment";
      next.disabled = state.date == null || state.time == null;
    }
    next.hidden = state.step === "payment" || state.step === "done";
    $("#back-btn").hidden = state.step === "services" || state.step === "done";
  }

  // ---------- Navigation ----------
  function go(step) {
    state.step = step;
    STEPS.forEach((s) => ($(`#step-${s}`).hidden = s !== step));
    document.querySelectorAll(".stepper li").forEach((li) => {
      const i = STEPS.indexOf(li.dataset.step), cur = STEPS.indexOf(step);
      li.classList.toggle("active", i === cur);
      li.classList.toggle("done", i < cur);
    });
    $("#hero").hidden = step !== "services";
    $("#summary").hidden = step === "done";
    if (step === "schedule") { renderCalendar(); renderTimes(); }
    if (step === "payment") setupPayment();
    renderSummary();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $("#next-btn").onclick = () => {
    if (state.step === "services") go("schedule");
    else if (state.step === "schedule") go("payment");
  };
  $("#back-btn").onclick = () => go(STEPS[STEPS.indexOf(state.step) - 1]);
  document.querySelectorAll("[data-goto]").forEach((a) =>
    a.addEventListener("click", (e) => { e.preventDefault(); if (state.step !== "done") go("services"); })
  );

  // ---------- Payment ----------
  const form = $("#pay-form");
  let squareCard = null; // Square's secure card field (card details never touch our code)

  const squareScript = () => S.square.applicationId.startsWith("sandbox-")
    ? "https://sandbox.web.squarecdn.com/v1/square.js"
    : "https://web.squarecdn.com/v1/square.js";
  const loadScript = (src) => new Promise((resolve, reject) => {
    if (window.Square) return resolve();
    const el = document.createElement("script");
    el.src = src; el.onload = resolve; el.onerror = () => reject(new Error("Square failed to load"));
    document.head.appendChild(el);
  });

  async function setupPayment() {
    const live = squareOn && mode === "live";
    $("#card-fields").hidden = live;
    $("#square-wrap").hidden = !live;
    $("#demo-note").hidden = live;
    $("#secure-note").hidden = !live;
    if (!live || squareCard) return;
    try {
      await loadScript(squareScript());
      const payments = window.Square.payments(S.square.applicationId, S.square.locationId);
      squareCard = await payments.card();
      await squareCard.attach("#square-card");
    } catch (err) {
      console.error(err);
      $("#form-error").textContent = "Card payments couldn't load. Please refresh, or call or text us to book.";
    }
  }
  const payType = () => document.querySelector('input[name="payType"]:checked').value;
  const amountDue = () => (payType() === "full" ? q().total : q().deposit);
  function updatePayButton() {
    $("#pay-btn").textContent = `Pay ${money(amountDue())}${payType() === "deposit" ? " deposit" : ""}`;
  }
  document.querySelectorAll('input[name="payType"]').forEach((r) => r.addEventListener("change", updatePayButton));

  form.card.addEventListener("input", (e) => {
    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 16).replace(/(.{4})(?=.)/g, "$1 ");
  });
  form.exp.addEventListener("input", (e) => {
    const v = e.target.value.replace(/\D/g, "").slice(0, 4);
    e.target.value = v.length > 2 ? `${v.slice(0, 2)} / ${v.slice(2)}` : v;
  });
  form.cvc.addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4); });

  const luhn = (num) => {
    let sum = 0, alt = false;
    for (let i = num.length - 1; i >= 0; i--) {
      let n = +num[i];
      if (alt) { n *= 2; if (n > 9) n -= 9; }
      sum += n; alt = !alt;
    }
    return num.length >= 13 && sum % 10 === 0;
  };

  function validate() {
    const f = form;
    const checks = {
      name: () => f.name.value.trim().length > 1,
      phone: () => f.phone.value.replace(/\D/g, "").length >= 10,
      email: () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value),
      address: () => f.address.value.trim().length > 4,
      card: () => luhn(f.card.value.replace(/\D/g, "")),
      exp: () => {
        const m = f.exp.value.match(/^(\d{2}) \/ (\d{2})$/);
        if (!m) return false;
        const mo = +m[1], yr = 2000 + +m[2];
        return mo >= 1 && mo <= 12 && new Date(yr, mo, 1) > new Date();
      },
      cvc: () => /^\d{3,4}$/.test(f.cvc.value),
    };
    // With Square, Square's own field checks the card, so only contact info is checked here.
    const useSquare = !$("#square-wrap").hidden;
    const results = Object.entries(checks).filter(([k]) => !(useSquare && ["card", "exp", "cvc"].includes(k))).map(([k, fn]) => [k, fn()]);
    results.forEach(([k, ok]) => f[k].classList.toggle("invalid", !ok));
    return results.every(([, ok]) => ok);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#form-error").textContent = "";
    if (!validate()) { $("#form-error").textContent = "Please check the highlighted fields."; return; }
    const btn = $("#pay-btn");
    btn.disabled = true; btn.textContent = "Processing…";
    const qt = q();
    const booking = {
      serviceIds: [...state.selected],
      services: qt.items.map((s) => s.name),
      vehicle: state.vehicle,
      newCustomer: state.newCustomer,
      date: C.dateKey(state.date),
      time: state.time,
      duration: qt.duration,
      total: qt.total,
      paid: amountDue(),
      payType: payType(),
      source: "website",
      customer: { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), address: form.address.value.trim() },
    };
    try {
      let saved;
      if (mode === "live") {
        let endpoint = "api/bookings"; // no Square yet: booked, nothing charged
        if (squareOn) {
          if (!squareCard) throw new Error("Card payments aren't ready. Please refresh and try again.");
          const [given, ...rest] = booking.customer.name.split(" ");
          const tokenResult = await squareCard.tokenize({
            amount: booking.paid.toFixed(2),
            currencyCode: "USD",
            intent: "CHARGE",
            customerInitiated: true,
            sellerKeyedIn: false,
            billingContact: {
              givenName: given, familyName: rest.join(" "),
              email: booking.customer.email, phone: booking.customer.phone,
              addressLines: [booking.customer.address], countryCode: "US",
            },
          });
          if (tokenResult.status !== "OK") throw new Error("Please check your card details.");
          booking.sourceId = tokenResult.token;
          endpoint = "api/pay";
        } else {
          await new Promise((r) => setTimeout(r, 800));
        }
        const res = await fetch(API + endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(booking) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Booking failed");
        saved = data;
        serverBusy[booking.date] = (serverBusy[booking.date] || []).concat([[booking.time, booking.time + booking.duration]]);
      } else if (mode === "offline") {
        throw new Error("You're offline. Please reconnect, or call or text us to book.");
      } else {
        await new Promise((r) => setTimeout(r, 1000)); // demo: simulated card processing
        saved = { ...booking, id: "PS" + Date.now().toString(36).toUpperCase() };
        saveLocal(saved);
      }
      showConfirmation(saved);
    } catch (err) {
      $("#form-error").textContent = err.message === "That time was just taken"
        ? "Sorry, that time was just booked. Please go back and pick another."
        : err instanceof TypeError || !err.message ? "Payment could not be completed. Please try again." : err.message;
    } finally {
      btn.disabled = false; updatePayButton();
    }
  });

  function showConfirmation(b) {
    $("#confirm-text").textContent = `Thanks, ${b.customer.name.split(" ")[0]}! We'll see you then. Questions? Call or text ${S.phone}.`;
    $("#confirm-details").innerHTML = `
      <div class="sum-line"><span class="muted">Booking #</span><strong>${esc(b.id)}</strong></div>
      <div class="sum-line"><span class="muted">When</span><span>${esc(fmtDate(state.date))}, ${C.fmtTime(b.time)}</span></div>
      <div class="sum-line"><span class="muted">Where</span><span>${esc(b.customer.address)}</span></div>
      <div class="sum-line"><span class="muted">Services</span><span>${esc(b.services.join(", "))}</span></div>
      <div class="sum-line"><span class="muted">Paid today</span><span>${money(b.paid)}</span></div>
      <div class="sum-line"><span class="muted">Balance due at service</span><strong>${money(b.total - b.paid)}</strong></div>`;
    go("done");
  }

  $("#book-again").onclick = () => {
    state.selected.clear(); state.date = null; state.time = null; state.viewMonth = null;
    state.newCustomer = false; $("#new-customer").checked = false;
    form.reset();
    renderServices();
    go("services");
  };

  // ---------- Init ----------
  const bookingNumber = S.aiPhone || S.phone;
  const digits = bookingNumber.replace(/\D/g, "");
  const intl = digits.length === 10 ? "+1" + digits : "+" + digits;
  document.querySelectorAll('[data-contact="tel"]').forEach((a) => (a.href = "tel:" + intl));
  document.querySelectorAll('[data-contact="sms"]').forEach((a) => (a.href = "sms:" + intl + "?body=" + encodeURIComponent("Hi! I'd like to book a detail.")));
  $("#assistant-number").textContent = bookingNumber;
  $("#footer-phone").textContent = bookingNumber;
  $("#hero-area").textContent = S.area;
  $("#hero-intro").textContent = S.intro;
  $("#retry").onclick = connect;
  renderVehicles();
  renderServices();
  go("services");
}
