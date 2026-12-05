import * as THREE from "three";
import { ABILITIES } from "../data/abilities.js";
import { CLASSES } from "../data/classes.js";
import { RARITY } from "../data/items.js";
import { computeStats, xpToNext } from "../game/progression.js";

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
    const atk = $("#btn-attack");
    atk.addEventListener("pointerdown", (e) => { e.preventDefault(); atk.setPointerCapture(e.pointerId); this.attackTouch = true; atk.classList.add("held"); });
    const up = () => { this.attackTouch = false; atk.classList.remove("held"); };
    atk.addEventListener("pointerup", up); atk.addEventListener("pointercancel", up);

    document.querySelectorAll(".ability").forEach((b) => {
      b.innerHTML = `<div class="cd"></div><span class="ic"></span><span class="nm"></span><span class="mpc"></span><div class="cdt"></div>`;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const id = g().char.slots[+b.dataset.slot];
        if (!g().useAbility(id)) { b.classList.remove("denied"); void b.offsetWidth; b.classList.add("denied"); }
      });
    });
    document.querySelectorAll(".potion").forEach((b) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); g().usePotion(b.dataset.potion); }));
    $("#btn-interact").addEventListener("pointerdown", (e) => { e.preventDefault(); g().interact(); });
    $("#btn-menu").addEventListener("pointerdown", (e) => { e.preventDefault(); this.menus.openPause(); });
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
      if (k === "1" || k === "2" || k === "3") g.useAbility(g.char.slots[+k - 1]);
      if (k === "q") g.usePotion("hp");
      if (k === "e") g.usePotion("mp");
      if (k === "f") g.interact();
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
  frame(game, dt) {
    if (!game.char) return;
    this.pollInput();
    const ch = game.char, st = computeStats(ch, game.player.buffs);
    $("#hud-class").textContent = CLASSES[ch.classId].name;
    $("#hud-level").textContent = ch.level;
    const sp = $("#hud-sp");
    sp.classList.toggle("hidden", !ch.skillPoints);
    sp.textContent = `${ch.skillPoints} SP`;
    $("#hud-hp").style.transform = `scaleX(${Math.max(0, ch.hp / st.hp)})`;
    $("#hud-hp-t").textContent = `${Math.max(0, Math.ceil(ch.hp))} / ${st.hp}`;
    $("#hud-mp").style.transform = `scaleX(${Math.max(0, ch.mp / st.mp)})`;
    $("#hud-mp-t").textContent = `${Math.floor(ch.mp)} / ${st.mp}`;
    $("#hud-xp").style.transform = `scaleX(${ch.xp / xpToNext(ch.level)})`;
    $("#hud-floor").textContent = game.floor;
    $("#hud-gold").textContent = ch.gold;
    $("#vignette").classList.toggle("low", ch.hp / st.hp < 0.3 && !game.player.dead);

    document.querySelectorAll(".ability").forEach((b) => {
      const s = game.abilityState(ch.slots[+b.dataset.slot]);
      if (b.dataset.id !== s.id) { b.dataset.id = s.id; b.querySelector(".ic").textContent = s.icon; b.querySelector(".nm").textContent = s.name; b.querySelector(".mpc").textContent = s.mp ? `${s.mp} MP` : ""; }
      const k = s.cdLeft / s.cdMax;
      b.querySelector(".cd").style.background = k > 0 ? `conic-gradient(rgba(0,0,0,0.65) ${k * 360}deg, transparent 0)` : "none";
      b.querySelector(".cdt").textContent = s.cdLeft > 0 ? Math.ceil(s.cdLeft) : "";
      b.classList.toggle("nomp", !s.mpOk);
    });
    const basic = ABILITIES[CLASSES[ch.classId].basic];
    const atk = $("#btn-attack");
    if (atk.dataset.icon !== basic.icon) { atk.dataset.icon = basic.icon; atk.textContent = basic.icon; }
    document.querySelectorAll(".potion").forEach((b) => {
      const n = ch.potions[b.dataset.potion];
      b.querySelector("b").textContent = n;
      b.classList.toggle("empty", !n);
    });
    if (game.boss && this.bossShown) $("#boss-hp").style.transform = `scaleX(${Math.max(0, game.boss.hp / game.boss.maxHp)})`;

    // damage numbers
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      this.v.set(f.x, f.y + f.t * 1.6, f.z).project(game.camera);
      f.el.style.left = ((this.v.x + 1) / 2) * innerWidth + "px";
      f.el.style.top = ((1 - this.v.y) / 2) * innerHeight + "px";
      f.el.style.opacity = Math.min(1, 2.4 - f.t * 2.4);
      if (f.t > 1) { f.el.remove(); this.floaters.splice(i, 1); }
    }

    if ((this.mapT -= dt) <= 0) { this.mapT = 0.2; this.drawMinimap(game); }
  }

  // Whole-floor map in the top-left corner. The layout is shown faintly from the start;
  // places you've been are drawn brighter. The boss room turns red once you've seen it.
  // Tap the map to enlarge it.
  drawMinimap(game) {
    const cv = $("#minimap"), cx = cv.getContext("2d"), lv = game.level, m = game.map;
    const pad = 6, s = (cv.width - pad * 2) / Math.max(m.w, m.h);
    const ox = pad + (cv.width - pad * 2 - m.w * s) / 2, oy = pad + (cv.height - pad * 2 - m.h * s) / 2;
    cx.clearRect(0, 0, cv.width, cv.height);
    cx.save(); cx.translate(ox, oy);
    const boss = m.bossRoom;
    const bossSeen = boss && boss.seen;
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      if (m.tiles[i] !== 1) continue;
      const inBoss = boss && x >= boss.x && x < boss.x + boss.w && y >= boss.y && y < boss.y + boss.h;
      const seen = lv.seen[i];
      if (lv.blocked.has(i)) cx.fillStyle = "#ff5a2a";
      else if (inBoss && bossSeen) cx.fillStyle = seen ? "#a8382c" : "#5a2620";
      else cx.fillStyle = seen ? "#a8988a" : "#3a332e";
      cx.fillRect(x * s, y * s, s + 0.6, s + 0.6);
    }
    const r = Math.max(3, s * 1.1);
    const dot = (wx, wz, color, k = 1) => { cx.fillStyle = color; cx.beginPath(); cx.arc((wx / 2) * s, (wz / 2) * s, r * k, 0, 7); cx.fill(); };
    const seenAt = (pos) => { const t = lv.tileAt(pos.x, pos.z); return lv.seen[t.ty * m.w + t.tx]; };
    const tp = lv.teleporter;
    if (tp && (tp.active || seenAt(tp.pos))) dot(tp.pos.x, tp.pos.z, tp.active ? "#b89aff" : "#6a5a8a", 1.2);
    if (lv.bonfire) dot(lv.bonfire.pos.x, lv.bonfire.pos.z, "#ffa040", 1.3);
    if (game.trader) dot(game.trader.pos.x, game.trader.pos.z, "#ffd84a", 1.2);
    for (const e of game.enemies) {
      if (!seenAt(e.pos)) continue;
      if (e.golden) dot(e.pos.x, e.pos.z, "#ffd040", 1);
      else if (e.kind === "boss") dot(e.pos.x, e.pos.z, "#ff2a2a", 1.4);
      else if (e.kind === "mini") dot(e.pos.x, e.pos.z, "#ff8a2a", 1.2);
      else if (e.aggro) dot(e.pos.x, e.pos.z, "#d8504a", 0.55);
    }
    for (const p of game.pickups) dot(p.pos.x, p.pos.z, "#b35cff", 0.8);
    // player: white dot with a facing tick
    const px = (game.player.pos.x / 2) * s, pz = (game.player.pos.z / 2) * s, f = game.player.face;
    cx.strokeStyle = "#ffffff"; cx.lineWidth = Math.max(1.5, s * 0.5);
    cx.beginPath(); cx.moveTo(px, pz); cx.lineTo(px + f.x * r * 2.4, pz + f.z * r * 2.4); cx.stroke();
    dot(game.player.pos.x, game.player.pos.z, "#ffffff", 1.3);
    cx.restore();
  }

  toggleBigMap(on = !$("#minimap").classList.contains("big")) {
    $("#minimap").classList.toggle("big", on);
    $("#map-backdrop").classList.toggle("hidden", !on);
    this.mapT = 0;
  }

  // ---------------- called by the game ----------------
  floater(pos, text, cls = "dmg", height = 1.8) {
    if (this.floaters.length > 40) { const f = this.floaters.shift(); f.el.remove(); }
    const el = document.createElement("div");
    el.className = `fl ${cls}`; el.textContent = text;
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

  itemToast(item) { this.toast(`Picked up ${item.name} (${RARITY[item.rarity].name})`, RARITY[item.rarity].color); }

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
  openTrader(game) { this.menus.openTrader(game); }
}
