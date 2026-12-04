(() => {
  const S = window.SHOP;
  const $ = (sel) => document.querySelector(sel);
  const money = (n) => "$" + n.toFixed(2).replace(/\.00$/, "");
  const STEPS = ["services", "schedule", "payment", "done"];
  const BOOKINGS_KEY = "detail_bookings_v1";

  const state = {
    step: "services",
    vehicle: S.vehicles[0].id,
    selected: new Set(),
    date: null,        // Date at local midnight
    time: null,        // minutes from midnight
    viewMonth: null,   // Date (1st of month)
  };

  // ---------- Pricing ----------
  const vehicleObj = () => S.vehicles.find((v) => v.id === state.vehicle);
  const priceOf = (svc) => Math.round(svc.price * vehicleObj().multiplier);
  const chosen = () => S.services.filter((s) => state.selected.has(s.id));
  const total = () => chosen().reduce((t, s) => t + priceOf(s), 0);
  const duration = () => chosen().reduce((t, s) => t + s.duration, 0);
  const deposit = () => Math.round(total() * S.depositRate * 100) / 100;

  const fmtDur = (m) => {
    const h = Math.floor(m / 60), r = m % 60;
    return [h ? `${h} hr` : "", r ? `${r} min` : ""].filter(Boolean).join(" ");
  };
  const fmtTime = (mins) => {
    const h = Math.floor(mins / 60), m = mins % 60;
    const ap = h >= 12 ? "PM" : "AM";
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${ap}`;
  };
  const fmtDate = (d) => d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  // ---------- Availability ----------
  const loadBookings = () => {
    try { return JSON.parse(localStorage.getItem(BOOKINGS_KEY)) || []; } catch { return []; }
  };
  const saveBooking = (b) => {
    const all = loadBookings(); all.push(b);
    try { localStorage.setItem(BOOKINGS_KEY, JSON.stringify(all)); } catch {}
  };

  // Placeholder "already booked" blocks so the calendar looks realistic.
  // Replace with real bookings from your backend when you have one.
  const seededBusy = (d) => {
    let seed = d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate();
    const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const hrs = S.hours[d.getDay()];
    if (!hrs) return [];
    const busy = [];
    const n = Math.floor(rand() * 3);
    for (let i = 0; i < n; i++) {
      const start = (hrs[0] + Math.floor(rand() * (hrs[1] - hrs[0] - 1))) * 60;
      busy.push([start, start + 60 + Math.floor(rand() * 3) * 60]);
    }
    return busy;
  };

  const busyBlocks = (d) => {
    const key = dateKey(d);
    return seededBusy(d).concat(
      loadBookings().filter((b) => b.date === key).map((b) => [b.time, b.time + b.duration])
    );
  };

  const slotsFor = (d) => {
    const hrs = S.hours[d.getDay()];
    if (!hrs) return [];
    const dur = duration();
    const open = hrs[0] * 60, close = hrs[1] * 60;
    const earliest = Date.now() + S.minLeadHours * 3600e3;
    const busy = busyBlocks(d);
    const out = [];
    for (let t = open; t + dur <= close; t += S.slotIntervalMinutes) {
      const when = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, t).getTime();
      if (when < earliest) continue;
      if (busy.some(([s, e]) => t < e && t + dur > s)) continue;
      out.push(t);
    }
    return out;
  };

  const today = startOfDay(new Date());
  const lastDay = new Date(today); lastDay.setDate(lastDay.getDate() + S.daysAhead);
  const dayBookable = (d) => d >= today && d <= lastDay && slotsFor(d).length > 0;

  // ---------- Render: services ----------
  function renderVehicles() {
    const el = $("#vehicle-picker");
    el.innerHTML = "";
    S.vehicles.forEach((v) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "vehicle";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(v.id === state.vehicle));
      const pct = Math.round((v.multiplier - 1) * 100);
      b.innerHTML = `${v.label}<small>${pct ? `+${pct}%` : "Base price"}</small>`;
      b.onclick = () => { state.vehicle = v.id; renderVehicles(); renderServices(); renderSummary(); };
      el.appendChild(b);
    });
  }

  function renderServices() {
    const el = $("#service-list");
    el.innerHTML = "";
    const cats = [...new Set(S.services.map((s) => s.category))];
    cats.forEach((cat) => {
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
            <span class="s-name">${s.name}${s.popular ? '<span class="badge">Popular</span>' : ""}</span>
            <span class="s-price">${money(priceOf(s))}</span>
          </div>
          <span class="s-desc">${s.desc}</span>
          <span class="s-dur">⏱ ${fmtDur(s.duration)}</span>`;
        b.onclick = () => {
          state.selected.has(s.id) ? state.selected.delete(s.id) : state.selected.add(s.id);
          state.time = null; // duration changed; re-pick time
          b.setAttribute("aria-pressed", String(state.selected.has(s.id)));
          renderSummary();
        };
        grid.appendChild(b);
      });
      el.append(t, grid);
    });
  }

  // ---------- Render: schedule ----------
  function renderCalendar() {
    if (!state.viewMonth) {
      const first = [...Array(S.daysAhead + 1).keys()]
        .map((i) => { const d = new Date(today); d.setDate(d.getDate() + i); return d; })
        .find(dayBookable) || today;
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
      b.disabled = !dayBookable(d);
      b.setAttribute("aria-label", fmtDate(d) + (b.disabled ? " (unavailable)" : ""));
      b.onclick = () => { state.date = d; state.time = null; renderCalendar(); renderTimes(); renderSummary(); };
      grid.appendChild(b);
    }
  }

  function renderTimes() {
    const el = $("#times");
    el.innerHTML = "";
    if (!state.date) {
      $("#times-heading").textContent = "Available times";
      $("#times-hint").textContent = "Select a date to see open times.";
      $("#times-hint").hidden = false;
      return;
    }
    $("#times-heading").textContent = `Available times · ${fmtDate(state.date)}`;
    const slots = slotsFor(state.date);
    $("#times-hint").hidden = slots.length > 0;
    $("#times-hint").textContent = "No open times this day. Try another date.";
    slots.forEach((t) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "time" + (state.time === t ? " selected" : "");
      b.textContent = fmtTime(t);
      b.onclick = () => { state.time = t; renderTimes(); renderSummary(); };
      el.appendChild(b);
    });
  }

  $("#cal-prev").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() - 1, 1); renderCalendar(); };
  $("#cal-next").onclick = () => { state.viewMonth = new Date(state.viewMonth.getFullYear(), state.viewMonth.getMonth() + 1, 1); renderCalendar(); };

  // ---------- Summary ----------
  function renderSummary() {
    const items = chosen();
    $("#summary-items").innerHTML = items.length
      ? items.map((s) => `<div class="sum-line"><span>${s.name}</span><span>${money(priceOf(s))}</span></div>`).join("")
      : `<div class="empty">No services selected yet.</div>`;

    const meta = [];
    if (items.length) meta.push(`🚗 ${vehicleObj().label}`, `⏱ Approx. ${fmtDur(duration())}`);
    if (state.date) meta.push(`📅 ${fmtDate(state.date)}`);
    if (state.time != null) meta.push(`🕒 ${fmtTime(state.time)} – ${fmtTime(state.time + duration())}`);
    $("#summary-meta").innerHTML = meta.map((m) => `<span>${m}</span>`).join("");

    $("#summary-total").textContent = money(total());
    $("#summary-deposit").textContent = items.length ? `20% deposit: ${money(deposit())}` : "";
    $("#amt-deposit").textContent = money(deposit());
    $("#amt-full").textContent = money(total());
    updatePayButton();

    const next = $("#next-btn");
    if (state.step === "services") {
      next.textContent = "Choose date & time";
      next.disabled = items.length === 0;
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
  const payType = () => form.ownerDocument.querySelector('input[name="payType"]:checked').value;
  const amountDue = () => (payType() === "full" ? total() : deposit());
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
      name: f.name.value.trim().length > 1,
      phone: f.phone.value.replace(/\D/g, "").length >= 10,
      email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.value),
      address: f.address.value.trim().length > 4,
      card: luhn(f.card.value.replace(/\D/g, "")),
      exp: (() => {
        const m = f.exp.value.match(/^(\d{2}) \/ (\d{2})$/);
        if (!m) return false;
        const mo = +m[1], yr = 2000 + +m[2];
        return mo >= 1 && mo <= 12 && new Date(yr, mo, 1) > new Date();
      })(),
      cvc: /^\d{3,4}$/.test(f.cvc.value),
    };
    // In Stripe mode the card fields are removed, so only contact info is checked.
    const live = Object.entries(checks).filter(([k]) => f[k]);
    live.forEach(([k, ok]) => f[k].classList.toggle("invalid", !ok));
    return live.every(([, ok]) => ok);
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    $("#form-error").textContent = "";
    if (!validate()) {
      $("#form-error").textContent = "Please check the highlighted fields.";
      return;
    }
    const btn = $("#pay-btn");
    btn.disabled = true; btn.textContent = "Processing…";

    const booking = {
      id: "BK" + Date.now().toString(36).toUpperCase(),
      services: chosen().map((s) => s.name),
      vehicle: vehicleObj().label,
      date: dateKey(state.date),
      time: state.time,
      duration: duration(),
      total: total(),
      paid: amountDue(),
      payType: payType(),
      customer: { name: form.name.value.trim(), email: form.email.value.trim(), phone: form.phone.value.trim(), address: form.address.value.trim() },
    };

    try {
      if (S.checkoutEndpoint) {
        const res = await fetch(S.checkoutEndpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(booking),
        });
        if (!res.ok) throw new Error("Checkout failed");
        const { url } = await res.json();
        window.location.href = url; // redirect to Stripe Checkout
        return;
      }
      await new Promise((r) => setTimeout(r, 1200)); // demo: simulate processing
      saveBooking(booking);
      showConfirmation(booking);
    } catch (err) {
      $("#form-error").textContent = "Payment could not be completed. Please try again.";
    } finally {
      btn.disabled = false; updatePayButton();
    }
  });

  function showConfirmation(b) {
    const balance = b.total - b.paid;
    $("#confirm-text").textContent = `Thanks, ${b.customer.name.split(" ")[0]}! A confirmation has been sent to ${b.customer.email}.`;
    $("#confirm-details").innerHTML = `
      <div class="sum-line"><span class="muted">Booking #</span><strong>${b.id}</strong></div>
      <div class="sum-line"><span class="muted">When</span><span>${fmtDate(state.date)}, ${fmtTime(b.time)}</span></div>
      <div class="sum-line"><span class="muted">Services</span><span>${b.services.join(", ")}</span></div>
      <div class="sum-line"><span class="muted">Paid today</span><span>${money(b.paid)}</span></div>
      <div class="sum-line"><span class="muted">Balance due at service</span><strong>${money(balance)}</strong></div>`;
    go("done");
  }

  $("#book-again").onclick = () => {
    state.selected.clear(); state.date = null; state.time = null; state.viewMonth = null;
    form.reset();
    renderServices();
    go("services");
  };

  // ---------- Init ----------
  document.title = `Book a Detail · ${S.name}`;
  $("#brand-name").textContent = S.name;
  $("#hero-tagline").textContent = S.tagline;
  $("#header-phone").textContent = S.phone;
  $("#header-phone").href = "tel:" + S.phone.replace(/\D/g, "");
  $("#footer-text").textContent = `© ${new Date().getFullYear()} ${S.name} · ${S.phone} · ${S.email}`;
  $("#demo-note").hidden = !!S.checkoutEndpoint;
  if (S.checkoutEndpoint) $("#card-fields").remove(); // card entry happens on Stripe's page
  renderVehicles();
  renderServices();
  go("services");
})();
