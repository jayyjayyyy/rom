import * as THREE from "three";
import { ABILITIES } from "../data/abilities.js";
import { CLASSES, JESTER_CARDS } from "../data/classes.js";
import { RARITY, SUMMONS } from "../data/items.js";
import { computeStats, xpToNext } from "../game/progression.js";
import { CURSES, KINDLINGS, activeKindle } from "../game/runmods.js";
import { abilitySvg, potionSvg } from "./icons.js";
import { paintDial } from "./dials.js";

const $ = (s) => document.querySelector(s);

// In-game overlay: bars, touch controls, minimap, damage numbers, banners.
export class Hud {
  constructor() {
    this.el = $("#hud");
    this.floaters = [];
    this.v = new THREE.Vector3();
    this.mapT = 0;
    this.lastInteract = undefined;
  }

  bind(game, menus) {
    this.game = game; this.menus = menus;
    this.bindStick();
    this.bindButtons();
    this.bindKeys();
  }

  show(on) { this.el.classList.toggle("hidden", !on); }

  // ---------------- input ----------------
  bindStick() {
    const zone = $("#stick-zone"), stick = $("#stick"), knob = $("#stick-knob");
    let id = null, ox = 0, oy = 0;
    const R = 55;
    zone.addEventListener("pointerdown", (e) => {
      if (id !== null) return;
      id = e.pointerId; ox = e.clientX; oy = e.clientY;
      zone.setPointerCapture(id);
      stick.style.left = ox + "px"; stick.style.top = oy + "px";
      stick.classList.remove("hidden");
      knob.style.transform = "";
    });
    zone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - ox, dy = e.clientY - oy;
      const l = Math.hypot(dx, dy);
      if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchMove = { x: dx / R, z: dy / R };
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null; this.touchMove = null;
      stick.classList.add("hidden");
    };
    zone.addEventListener("pointerup", end);
    zone.addEventListener("pointercancel", end);
  }

  bindButtons() {
    const g = () => this.game;
    const face = `<span class="glow"></span><span class="face"><canvas class="dial" width="128" height="128" aria-hidden="true"></canvas><span class="ic"></span><span class="flash"></span><span class="cdt"></span></span>`;
    const atk = $("#btn-attack");
    atk.innerHTML = face;
    atk.addEventListener("pointerdown", (e) => { e.preventDefault(); atk.setPointerCapture(e.pointerId); this.attackTouch = true; g().queueBasic(); atk.classList.add("held"); });
    const up = () => { this.attackTouch = false; atk.classList.remove("held"); };
    atk.addEventListener("pointerup", up); atk.addEventListener("pointercancel", up);

    document.querySelectorAll(".ability").forEach((b) => {
      b.innerHTML = `${face}<span class="plate"><span class="nm"></span><span class="mpc"></span></span>`;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const id = g().char.slots[+b.dataset.slot];
        if (!g().queueAbility(id)) { b.classList.remove("denied"); void b.offsetWidth; b.classList.add("denied"); }
      });
    });
    document.querySelectorAll(".potion").forEach((b) => {
      b.innerHTML = `<span class="glow"></span><span class="face"><canvas class="dial" width="96" height="96" aria-hidden="true"></canvas><span class="ic"></span></span><b></b>`;
      b.querySelector(".ic").innerHTML = potionSvg(b.dataset.potion);
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); g().usePotion(b.dataset.potion); });
    });
    $("#btn-interact").addEventListener("pointerdown", (e) => { e.preventDefault(); g().interact(); });
    const card = $("#btn-card");
    card.addEventListener("pointerdown", (e) => { e.preventDefault(); if (!g().playCard()) { card.classList.remove("denied"); void card.offsetWidth; card.classList.add("denied"); } });
    // Open on release (click), not on touch-down: opening on touch-down put the menu's ✕ under your
    // finger, so lifting it closed the menu again straight away.
    $("#btn-menu").addEventListener("click", () => this.menus.openPause());
    // Tapping your health/level panel goes straight to the skill tree (handy when you have points to spend).
    $(".stat-panel").addEventListener("click", () => this.menus.openPause("skills"));
    $("#minimap").addEventListener("pointerdown", (e) => { e.preventDefault(); this.toggleBigMap(); });
    $("#map-backdrop").addEventListener("pointerdown", (e) => { e.preventDefault(); this.toggleBigMap(false); });
  }

  bindKeys() {
    this.keys = new Set();
    window.addEventListener("keydown", (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      const g = this.game;
      if (!g?.char || this.menus.open) { if (k === "escape" && this.menus.open && this.menus.closable) this.menus.close(); return; }
      if (k === "1" || k === "2" || k === "3") g.queueAbility(g.char.slots[+k - 1]);
      if (k === " " || k === "j") g.queueBasic();
      if (k === "q") g.usePotion("hp");
      if (k === "e") g.usePotion("mp");
      if (k === "f") g.interact();
      if (k === "r") g.playCard();
      if (k === "n") this.toggleBigMap();
      if (k === "tab" || k === "escape" || k === "m") { e.preventDefault(); this.menus.openPause(); }
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener("blur", () => this.keys.clear());
  }

  pollInput() {
    const g = this.game, k = this.keys;
    let x = 0, z = 0;
    if (k.has("a") || k.has("arrowleft")) x -= 1;
    if (k.has("d") || k.has("arrowright")) x += 1;
    if (k.has("w") || k.has("arrowup")) z -= 1;
    if (k.has("s") || k.has("arrowdown")) z += 1;
    if (this.touchMove) { x = this.touchMove.x; z = this.touchMove.z; }
    const l = Math.hypot(x, z);
    if (l > 1) { x /= l; z /= l; }
    g.input.x = x; g.input.z = z;
    g.input.attack = !!this.attackTouch || k.has(" ") || k.has("j");
  }

  // ---------------- per frame ----------------
  // Only writes to the page when a value actually changed: rewriting text and styles every
  // frame forces the browser to redo layout, which is a big source of stutter on phones.
  put(el, key, value, apply) {
    this.last ||= new Map();
    const k = el.id + "|" + key;
    if (this.last.get(k) === value) return;
    this.last.set(k, value);
    apply(value);
  }
  text(sel, v) { const el = this.el$(sel); this.put(el, "t", v, (x) => { el.textContent = x; }); }
  bar(sel, frac) { const el = this.el$(sel); const v = Math.round(Math.max(0, Math.min(1, frac)) * 400) / 400; this.put(el, "w", v, (x) => { el.style.transform = `scaleX(${x})`; }); }
  el$(sel) { this.cache ||= {}; return (this.cache[sel] ||= $(sel)); }

  frame(game, dt) {
    if (!game.char) return;
    const ch = game.char, st = game.stats;
    this.text("#hud-class", CLASSES[ch.classId].name);
    this.text("#hud-level", ch.level);
    const sp = this.el$("#hud-sp");
    this.put(sp, "sp", ch.skillPoints, (n) => { sp.classList.toggle("hidden", !n); sp.textContent = `${n} SP`; });
    this.bar("#hud-hp", ch.hp / st.hp);
    this.text("#hud-hp-t", `${Math.max(0, Math.ceil(ch.hp))} / ${st.hp}`);
    this.bar("#hud-mp", ch.mp / st.mp);
    this.text("#hud-mp-t", `${Math.floor(ch.mp)} / ${st.mp}`);
    this.bar("#hud-xp", Math.min(1, ch.xp / xpToNext(ch.level)));
    this.text("#hud-floor", game.floor);
    this.text("#hud-gold", ch.gold);
    this.text("#hud-embers", ch.embers || 0);
    this.drawCard(game);
    // Ash meter (regular floors only) and the floor curse / kindling icons.
    const ashWrap = this.el$("#hud-ash-wrap"), a = game.ash;
    this.put(ashWrap, "on", !!a, (on) => ashWrap.classList.toggle("hidden", !on));
    if (a) {
      this.bar("#hud-ash", a.t / a.limit);
      const hunted = game.enemies.some((e) => e.def?.relentless);
      this.put(ashWrap, "hunt", hunted, (h) => ashWrap.classList.toggle("hunted", h));
    }
    const C = CURSES[game.curse], k = activeKindle(ch);
    const mods = `${C ? `<span class="curse" title="${C.name}">${C.icon} ${C.name}</span>` : ""}${k ? `<span class="kindle" title="${KINDLINGS[k.id].name}">${KINDLINGS[k.id].icon}</span>` : ""}`;
    const modsEl = this.el$("#hud-mods");
    this.put(modsEl, "html", mods, (h) => { modsEl.innerHTML = h; modsEl.classList.toggle("hidden", !h); });
    const vig = this.el$("#vignette");
    this.put(vig, "low", ch.hp / st.hp < 0.3 && !game.player.dead, (on) => vig.classList.toggle("low", on));

    const controls = this.el$("#controls");
    const hero = CLASSES[ch.classId];
    const heroHex = "#" + hero.color.toString(16).padStart(6, "0");
    const accentHex = "#" + hero.accent.toString(16).padStart(6, "0");
    this.put(controls, "hero", ch.classId, () => {
      controls.style.setProperty("--hero", heroHex);
      controls.style.setProperty("--accent", accentHex);
    });
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    // Cooldown start eases in. Once the clock is running it tracks the real
    // remaining time, so the edge stays continuous instead of stepping.
    const easeCd = (rec, target) => {
      if (rec.shown == null || !Number.isFinite(rec.shown)) rec.shown = target;
      if (target > rec.shown) {
        const k = 1 - Math.exp(-Math.min(0.05, dt) * 14);
        rec.shown += (target - rec.shown) * k;
        if (target - rec.shown < 0.008) rec.shown = target;
      } else rec.shown = target;
      return rec.shown;
    };
    const paint = (rec, heroC, accentC, shown, dim) => {
      const sig = `${heroC}|${accentC}|${shown.toFixed(3)}|${dim ? 1 : 0}|${dpr}|${rec.dial.clientWidth}`;
      if (rec.paint === sig) return;
      rec.paint = sig;
      paintDial(rec.dial, { hero: heroC, accent: accentC, sweep: shown, dim });
    };
    this.abilityEls ||= [...document.querySelectorAll(".ability")].map((b) => ({
      b, ic: b.querySelector(".ic"), nm: b.querySelector(".nm"), mpc: b.querySelector(".mpc"),
      cdt: b.querySelector(".cdt"), dial: b.querySelector(".dial"),
    }));
    for (const a of this.abilityEls) {
      const s = game.abilityState(ch.slots[+a.b.dataset.slot]);
      if (a.id !== s.id || a.mpv !== s.mp) {
        a.id = s.id; a.mpv = s.mp;
        a.ic.innerHTML = abilitySvg(s.id);
        a.nm.textContent = s.name;
        a.mpc.textContent = s.mp ? `${s.mp} MP` : "";
        a.b.setAttribute("aria-label", s.mp ? `${s.name}, ${s.mp} MP` : s.name);
      }
      const shown = easeCd(a, s.cdLeft > 0 && s.cdMax > 0 ? Math.min(1, s.cdLeft / s.cdMax) : 0);
      const cooling = shown > 0.01;
      if (a.cooling !== cooling) { a.cooling = cooling; a.b.classList.toggle("cooling", cooling); }
      const secs = s.cdLeft > 0.35 ? String(Math.ceil(s.cdLeft)) : "";
      if (a.secs !== secs) { a.secs = secs; a.cdt.textContent = secs; }
      if (a.mpOk !== s.mpOk) { a.mpOk = s.mpOk; a.b.classList.toggle("nomp", !s.mpOk); }
      this.put(a.b, "rdy", !!(s.mpOk && !(s.cdLeft > 0) && shown < 0.02), (on) => a.b.classList.toggle("ready", on));
      paint(a, heroHex, accentHex, shown, !s.mpOk);
    }
    const basicId = hero.basic;
    const basic = ABILITIES[basicId];
    const atk = this.el$("#btn-attack");
    this.atkParts ||= { ic: atk.querySelector(".ic"), dial: atk.querySelector(".dial"), cdt: atk.querySelector(".cdt") };
    if (atk.dataset.ability !== basicId) {
      atk.dataset.ability = basicId;
      this.atkParts.ic.innerHTML = abilitySvg(basicId);
      atk.setAttribute("aria-label", basic.name);
    }
    const bs = game.abilityState(basicId);
    const bShown = easeCd(this.atkParts, bs.cdLeft > 0 && bs.cdMax > 0 ? Math.min(1, bs.cdLeft / bs.cdMax) : 0);
    const bCool = bShown > 0.01;
    if (this.atkParts.cooling !== bCool) { this.atkParts.cooling = bCool; atk.classList.toggle("cooling", bCool); }
    const bSecs = bs.cdLeft > 0.35 ? String(Math.ceil(bs.cdLeft)) : "";
    if (this.atkParts.secs !== bSecs) { this.atkParts.secs = bSecs; this.atkParts.cdt.textContent = bSecs; }
    this.put(atk, "rdy", !(bs.cdLeft > 0) && bShown < 0.02, (on) => atk.classList.toggle("ready", on));
    paint(this.atkParts, heroHex, accentHex, bShown, false);
    this.potionEls ||= [...document.querySelectorAll(".potion")].map((b) => ({ b, n: b.querySelector("b"), dial: b.querySelector(".dial") }));
    for (const p of this.potionEls) {
      const n = ch.potions[p.b.dataset.potion];
      if (p.count !== n) { p.count = n; p.n.textContent = n; p.b.classList.toggle("empty", !n); }
      const vial = p.b.dataset.potion === "mp" ? ["#3a7cff", "#d7e6ff"] : ["#e23b32", "#ffd4cc"];
      paint(p, vial[0], vial[1], 0, !n);
    }
    if (game.boss && this.bossShown) this.bar("#boss-hp", game.boss.hp / game.boss.maxHp);

    // damage numbers (moved with transforms, which don't trigger layout)
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      this.v.set(f.x, f.y + f.t * 1.6, f.z).project(game.camera);
      const x = ((this.v.x + 1) / 2) * innerWidth, y = ((1 - this.v.y) / 2) * innerHeight;
      f.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      f.el.style.opacity = Math.min(1, 2.4 - f.t * 2.4).toFixed(2);
      if (f.t > 1) { f.el.remove(); this.floaters.splice(i, 1); }
    }

    if ((this.mapT -= dt) <= 0) { this.mapT = 0.15; this.drawMinimap(game); }
  }

  // Jester's card button: shows the next card to be played and how many are in hand.
  drawCard(game) {
    const btn = this.el$("#btn-card");
    const jester = game.char.classId === "jester";
    const hand = game.player?.hand || [];
    const sig = jester ? `${hand[0] || ""}|${hand.length}` : "off";
    this.put(btn, "card", sig, () => {
      btn.classList.toggle("hidden", !jester);
      if (!jester) return;
      const c = JESTER_CARDS[hand[0]];
      btn.querySelector(".ic").textContent = c ? c.icon : "🂠";
      btn.querySelector(".nm").textContent = c ? c.name : "Drawing…";
      btn.querySelector("b").textContent = hand.length;
      btn.classList.toggle("empty", !hand.length);
    });
  }

  cardPlayed() { const b = this.el$("#btn-card"); b.classList.remove("fired"); void b.offsetWidth; b.classList.add("fired"); }

  // Whole-floor map in the top-left corner. The layout is shown faintly from the start;
  // places you've been are drawn brighter. The boss room turns red once you've seen it.
  // Tap the map to enlarge it.
  drawMinimap(game) {
    const cv = this.el$("#minimap"), cx = cv.getContext("2d"), lv = game.level, m = game.map;
    const pad = 6, s = (cv.width - pad * 2) / Math.max(m.w, m.h);
    const ox = pad + (cv.width - pad * 2 - m.w * s) / 2, oy = pad + (cv.height - pad * 2 - m.h * s) / 2;
    const boss = m.bossRoom;
    const bossSeen = boss && boss.seen;
    const sig = `${m.seed}|${m.floor}|${lv.seenCount || 0}|${lv.blocked.size}|${bossSeen}|${lv.secretOpen}`;
    if (this.mapSig !== sig) { this.mapSig = sig; this.drawMapLayer(lv, m, s, boss, bossSeen, cv); }
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.drawImage(this.mapLayer, 0, 0);
    cx.save(); cx.translate(ox, oy);
    this.drawMapMarkers(game, cx, s, lv, m);
    cx.restore();
  }

  drawMapLayer(lv, m, s, boss, bossSeen, cv) {
    this.mapLayer ||= document.createElement("canvas");
    this.mapLayer.width = cv.width; this.mapLayer.height = cv.height;
    const cx = this.mapLayer.getContext("2d");
    const pad = 6, ox = pad + (cv.width - pad * 2 - m.w * s) / 2, oy = pad + (cv.height - pad * 2 - m.h * s) / 2;
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.save(); cx.translate(ox, oy);
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      if (m.tiles[i] !== 1) continue;
      if (m.hidden?.[i] && !lv.secretOpen) continue; // secret room stays off the map until found
      const inBoss = boss && x >= boss.x && x < boss.x + boss.w && y >= boss.y && y < boss.y + boss.h;
      const seen = lv.seen[i];
      if (lv.blocked.has(i)) cx.fillStyle = "#ff5a2a";
      else if (inBoss && bossSeen) cx.fillStyle = seen ? "#a8382c" : "#5a2620";
      else cx.fillStyle = seen ? "#a8988a" : "#3a332e";
      cx.fillRect(x * s, y * s, s + 0.6, s + 0.6);
    }
    cx.restore();
  }

  drawMapMarkers(game, cx, s, lv, m) {
    const r = Math.max(3, s * 1.1);
    const dot = (wx, wz, color, k = 1) => { cx.fillStyle = color; cx.beginPath(); cx.arc((wx / 2) * s, (wz / 2) * s, r * k, 0, 7); cx.fill(); };
    const seenAt = (pos) => { const t = lv.tileAt(pos.x, pos.z); return lv.seen[t.ty * m.w + t.tx]; };
    const tp = lv.teleporter;
    if (tp && (tp.active || seenAt(tp.pos))) dot(tp.pos.x, tp.pos.z, tp.active ? "#b89aff" : "#6a5a8a", 1.2);
    if (lv.bonfire) dot(lv.bonfire.pos.x, lv.bonfire.pos.z, "#ffa040", 1.3);
    if (game.trader) dot(game.trader.pos.x, game.trader.pos.z, "#ffd84a", 1.2);
    if (game.shady) dot(game.shady.pos.x, game.shady.pos.z, "#c08aff", 1.3);
    for (const e of game.enemies) {
      if (!seenAt(e.pos) && !e.def?.relentless) continue;
      if (e.golden) dot(e.pos.x, e.pos.z, "#ffd040", 1);
      else if (e.kind === "boss") dot(e.pos.x, e.pos.z, "#ff2a2a", 1.4);
      else if (e.def?.relentless) dot(e.pos.x, e.pos.z, "#ff7a2a", 1.2);
      else if (e.kind === "mini") dot(e.pos.x, e.pos.z, "#ff8a2a", 1.2);
      else if (e.aggro) dot(e.pos.x, e.pos.z, "#d8504a", 0.55);
    }
    for (const p of game.pickups) dot(p.pos.x, p.pos.z, "#b35cff", 0.8);
    // Treasure chests (puzzle rooms) once you've seen them: red while locked, gold when ready.
    for (const c of game.hazards?.chests || []) if (!c.opened && seenAt(c.pos)) {
      const x = (c.pos.x / 2) * s, z = (c.pos.z / 2) * s, w = r * 1.7;
      cx.fillStyle = c.locked ? "#c8502a" : "#ffd04a"; cx.fillRect(x - w / 2, z - w / 2, w, w * 0.75);
    }
    // player: white dot with a facing tick
    const px = (game.player.pos.x / 2) * s, pz = (game.player.pos.z / 2) * s, f = game.player.face;
    cx.strokeStyle = "#ffffff"; cx.lineWidth = Math.max(1.5, s * 0.5);
    cx.beginPath(); cx.moveTo(px, pz); cx.lineTo(px + f.x * r * 2.4, pz + f.z * r * 2.4); cx.stroke();
    dot(game.player.pos.x, game.player.pos.z, "#ffffff", 1.3);
  }

  toggleBigMap(on = !$("#minimap").classList.contains("big")) {
    this.mapSig = null;
    $("#minimap").classList.toggle("big", on);
    $("#map-backdrop").classList.toggle("hidden", !on);
    this.mapT = 0;
  }

  // ---------------- called by the game ----------------
  floater(pos, text, cls = "dmg", height = 1.8) {
    if (this.floaters.length > 40) { const f = this.floaters.shift(); f.el.remove(); }
    const el = document.createElement("div");
    el.className = `fl ${cls}`; el.textContent = text; el.style.opacity = "0";
    $("#floaters").appendChild(el);
    this.floaters.push({ el, x: pos.x + (Math.random() - 0.5) * 0.6, y: height + 0.2, z: pos.z, t: 0 });
  }

  banner(title, sub = "") {
    const b = $("#banner");
    b.querySelector(".t").textContent = title; b.querySelector(".s").textContent = sub;
    b.classList.add("show");
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => b.classList.remove("show"), 2600);
  }

  toast(text, color) {
    const t = document.createElement("div");
    t.className = "toast"; t.textContent = text;
    if (color) t.style.borderColor = t.style.color = color;
    const box = $("#toasts");
    box.appendChild(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), 2600);
  }

  itemToast(item) { this.toast(`Picked up ${item.name} (${RARITY[item.rarity].name})${item.summon ? ` ✦ Summons ${SUMMONS[item.summon].legendary ? "LEGENDARY " : ""}${SUMMONS[item.summon].name}` : ""}`, RARITY[item.rarity].color); }

  hurt() {
    const v = $("#vignette");
    v.classList.add("hit");
    clearTimeout(this.hurtT);
    this.hurtT = setTimeout(() => v.classList.remove("hit"), 60);
  }

  setBoss(boss) {
    this.bossShown = !!boss;
    $("#boss-bar").classList.toggle("hidden", !boss);
    if (boss) $("#boss-name").textContent = boss.name;
  }

  setInteract(label) {
    if (label === this.lastInteract) return;
    this.lastInteract = label;
    const b = $("#btn-interact");
    b.classList.toggle("hidden", !label);
    if (label) b.textContent = label;
  }

  abilityFired(id) {
    const slot = this.game.char.slots.indexOf(id);
    const b = document.querySelector(`.ability[data-slot="${slot}"]`);
    if (b) { b.classList.remove("fired"); void b.offsetWidth; b.classList.add("fired"); }
  }

  onFloor() {
    this.toggleBigMap(false);
    for (const f of this.floaters) f.el.remove();
    this.floaters = [];
    this.lastInteract = undefined;
    this.mapT = 0;
  }

  fade(mid) {
    const f = $("#fade");
    f.classList.add("on");
    setTimeout(() => { mid(); setTimeout(() => f.classList.remove("on"), 120); }, 380);
  }

  onDeath(game) { this.menus.openDeath(game); }
  openTrader(game, tab, shady) { this.menus.openTrader(game, tab, shady); }
  openBonfire(game) { this.menus.openBonfire(game); }
  openShrine(game) { this.menus.openShrine(game); }
  openRelicPick(game, choices) { this.menus.openRelicPick(game, choices); }
  openLore(note, n, total) { this.menus.openLore(note, n, total); }
}
