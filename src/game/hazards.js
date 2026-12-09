import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { planHazards } from "../world/hazards-plan.js";
import { scaleFor, pickMob } from "../data/enemies.js";
import { makeLoot } from "../data/items.js";
import { textures } from "./textures.js";
import { disposeObject } from "./dispose.js";
import { sfx } from "./sfx.js";
import { makeRng } from "./rng.js";
import { TILE } from "./world.js";

// Traps, hazards and puzzle rooms on a floor (layout comes from world/hazards-plan.js).
// Traps hurt monsters too, so you can lure them in.

const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const HALF = TILE / 2;
const RUNE_COLORS = [0xff4a3a, 0x4aa8ff, 0x5aff7a, 0xffd04a];
const RUNE_PITCH = [1, 1.26, 1.5, 1.68]; // C, E, G, A-ish so each plate has its own note

// Damage per hit, as a multiple of a floor-scaled base (a skeleton swing is about 7).
const DMG = { spike: 10, arrow: 7, vent: 6.5, saw: 9 };
// Flame vents: how wide the pillar is, how long it burns, and the afterburn it leaves on you.
const VENT_RADIUS = 1.25, VENT_FIRE_T = 1.6, AFTERBURN_T = 2.5, AFTERBURN_TICK = 0.5, AFTERBURN_DMG = 0.3;

export class Hazards {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    game.scene.add(this.group);
    this.traps = [];   // spikes, vents, saws, arrow plates
    this.puzzles = [];
    this.chests = [];
    this.t = 0;
    this.makeKit();
  }

  dispose() { disposeObject(this.group); }

  // ---------------- building ----------------
  makeKit() {
    const spikeCones = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const c = new THREE.ConeGeometry(0.13, 0.7, 6);
      c.translate((i - 1) * 0.55, 0.35, (j - 1) * 0.55);
      spikeCones.push(c);
    }
    this.kit = {
      plateGeo: new THREE.BoxGeometry(TILE * 0.94, 0.06, TILE * 0.94),
      plateMat: new THREE.MeshStandardMaterial({ color: 0x2c2826, roughness: 0.7, metalness: 0.4 }),
      spikeGeo: mergeGeometries(spikeCones),
      spikeMat: new THREE.MeshStandardMaterial({ color: 0x9a9aa2, metalness: 0.85, roughness: 0.35 }),
      ventMat: new THREE.MeshStandardMaterial({ color: 0x1a1412, emissive: 0xff5a10, emissiveIntensity: 0.2, roughness: 0.8 }),
      fireMat: new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }),
      sawMat: new THREE.MeshStandardMaterial({ color: 0xb8b8c0, metalness: 0.9, roughness: 0.3 }),
      grooveMat: new THREE.MeshStandardMaterial({ color: 0x0e0b0a, roughness: 1 }),
      stoneMat: new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 }),
      woodMat: new THREE.MeshStandardMaterial({ color: 0x5a3a1e, roughness: 0.8 }),
      goldMat: new THREE.MeshStandardMaterial({ color: 0xd8a83a, metalness: 0.9, roughness: 0.35 }),
    };
    // Saw blade: a disc with teeth.
    const teeth = [new THREE.CylinderGeometry(0.62, 0.62, 0.06, 24)];
    for (let i = 0; i < 12; i++) { const t = new THREE.BoxGeometry(0.2, 0.06, 0.2); t.rotateY(Math.PI / 4); t.translate(Math.cos((i / 12) * Math.PI * 2) * 0.66, 0, Math.sin((i / 12) * Math.PI * 2) * 0.66); teeth.push(t); }
    this.kit.sawGeo = mergeGeometries(teeth.map((g) => g.toNonIndexed()));
  }

  build(map, floor, seed) {
    this.floor = floor;
    this.map = map;
    const plan = planHazards(map, floor, seed);
    this.base = 1 * scaleFor(floor).atk;
    const lv = this.game.level;
    for (const h of plan.hazards) {
      if (h.type === "spikes" || h.type === "cspikes") for (const t of h.tiles) this.addSpike(lv.tileCenter(t.x, t.y), h.period, h.offset + t.phase);
      else if (h.type === "vents") for (const v of h.vents) this.addVent(lv.tileCenter(v.x, v.y), h.period, v.phase);
      else if (h.type === "saw") this.addSaw(lv.tileCenter(h.from.x, h.from.y), lv.tileCenter(h.to.x, h.to.y), h.speed, h.phase);
      else if (h.type === "arrows") this.addArrows(lv, h);
    }
    for (const p of plan.puzzles) this.addPuzzle(lv, p);
  }

  addSpike(pos, period, offset) {
    const k = this.kit, g = new THREE.Group();
    const plate = new THREE.Mesh(k.plateGeo, k.plateMat); plate.position.y = 0.03; plate.receiveShadow = true;
    const spikes = new THREE.Mesh(k.spikeGeo, k.spikeMat); spikes.position.y = -0.75; spikes.castShadow = true;
    g.add(plate, spikes); g.position.copy(pos); this.group.add(g);
    this.traps.push({ type: "spike", pos, period, offset, spikes, hit: new Set(), up: false });
  }

  addVent(pos, period, offset) {
    const k = this.kit, g = new THREE.Group();
    const grate = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.08, 16), k.ventMat.clone()); grate.position.y = 0.04;
    const bars = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 0.1), k.plateMat); bars.position.y = 0.09;
    const bars2 = bars.clone(); bars2.rotation.y = Math.PI / 2;
    // A column of fire: wide at the bottom, licking up to a point.
    const fire = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.95, 2.6, 12, 1, true), k.fireMat); fire.position.y = 1.3; fire.visible = false;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.55, 1.8, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); core.position.y = 0.9; core.visible = false;
    g.add(grate, bars, bars2, fire, core); g.position.copy(pos); this.group.add(g);
    this.traps.push({ type: "vent", pos, period, offset, grate, fire, core, tick: 0 });
  }

  addSaw(a, b, speed, phase) {
    const k = this.kit;
    const len = dist2(a, b);
    const groove = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(b.x - a.x) + 0.3, 0.03, Math.abs(b.z - a.z) + 0.3), k.grooveMat);
    groove.position.set((a.x + b.x) / 2, 0.015, (a.z + b.z) / 2); this.group.add(groove);
    // The blade spins flat, just above the floor, so it reads clearly from the overhead camera.
    const blade = new THREE.Mesh(k.sawGeo, k.sawMat); blade.castShadow = true;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0x3a1a10, emissive: 0xff3010, emissiveIntensity: 0.8 }));
    const holder = new THREE.Group(); holder.add(blade, hub); blade.scale.setScalar(1.2);
    holder.position.y = 0.35; this.group.add(holder);
    this.traps.push({ type: "saw", a, b, len, speed, s: phase * len, dir: 1, holder, blade, pos: a.clone(), cd: 0, cdE: new Map() });
  }

  addArrows(lv, h) {
    const k = this.kit;
    const pos = lv.tileCenter(h.x, h.y);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 1.5), new THREE.MeshStandardMaterial({ color: 0x6a5e50, roughness: 0.8 })); plate.position.set(pos.x, 0.04, pos.z);
    const mark = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.5, 3), new THREE.MeshBasicMaterial({ color: 0xc8a060, transparent: true, opacity: 0.6 })); mark.rotation.x = -Math.PI / 2; mark.position.set(pos.x, 0.09, pos.z);
    this.group.add(mark);
    this.group.add(plate);
    // The shooter: a slot in the wall the arrows come out of.
    const ax = h.axis === "x", side = h.side;
    const wallPos = V(pos.x + (ax ? side * (TILE * 1.5 + 0.05) : 0), pos.z + (ax ? 0 : side * (TILE * 1.5 + 0.05)));
    const shooter = new THREE.Mesh(new THREE.BoxGeometry(ax ? 0.16 : 1.4, 0.5, ax ? 1.4 : 0.16), new THREE.MeshStandardMaterial({ color: 0x2a2420, emissive: 0xff3010, emissiveIntensity: 0.15 }));
    shooter.position.set(wallPos.x, 1.1, wallPos.z); this.group.add(shooter);
    this.traps.push({ type: "arrows", pos, axis: h.axis, side, wallPos, plate, shooter, cd: 0, armed: true });
  }

  addPuzzle(lv, p) {
    const room = this.map.rooms[p.room];
    const chest = this.addChest(lv.tileCenter(p.chest.x, p.chest.y), p.type === "cursed");
    const pz = { ...p, room, chest, state: "idle" };
    chest.puzzle = pz;
    if (p.type === "runes") {
      pz.plateObjs = p.plates.map((t, i) => {
        const pos = lv.tileCenter(t.x, t.y);
        const base = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.1, 1.6), this.kit.stoneMat); base.position.set(pos.x, 0.05, pos.z);
        const mat = new THREE.MeshStandardMaterial({ color: RUNE_COLORS[i], emissive: RUNE_COLORS[i], emissiveIntensity: 0.15, roughness: 0.5 });
        const rune = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 4 + i), mat); rune.rotation.x = -Math.PI / 2; rune.position.set(pos.x, 0.12, pos.z);
        this.group.add(base, rune);
        return { pos, mat, i };
      });
      const sp = lv.tileCenter(p.pedestal.x, p.pedestal.y);
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 1.3, 6), this.kit.stoneMat); stone.position.set(sp.x, 0.65, sp.z); stone.castShadow = true;
      const gemMat = new THREE.MeshStandardMaterial({ color: 0xc8b8ff, emissive: 0x8a6aff, emissiveIntensity: 1.2 });
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), gemMat); gem.position.set(sp.x, 1.55, sp.z);
      this.group.add(stone, gem);
      pz.pedestalPos = sp; pz.gem = gem; pz.gemMat = gemMat;
    } else if (p.type === "braziers") {
      const tex = textures();
      pz.lights = p.braziers.map((t) => {
        const pos = lv.tileCenter(t.x, t.y);
        const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.3, 0.5, 10), this.kit.stoneMat); bowl.position.set(pos.x, 0.95, pos.z); bowl.castShadow = true;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.7, 6), this.kit.stoneMat); leg.position.set(pos.x, 0.35, pos.z);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a1a, emissiveIntensity: 2.5 })); flame.position.set(pos.x, 1.6, pos.z); flame.visible = false;
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffa050, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); halo.position.set(pos.x, 1.7, pos.z); halo.scale.setScalar(2.6); halo.visible = false;
        this.group.add(bowl, leg, flame, halo);
        return { pos, flame, halo, left: 0 };
      });
    }
    this.puzzles.push(pz);
  }

  addChest(pos, cursed) {
    const k = this.kit, g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.75, 0.85), k.woodMat); body.position.y = 0.38; body.castShadow = true;
    const band1 = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.89), k.goldMat); band1.position.y = 0.6;
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.75, -0.42);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.3, 12, 1, false, 0, Math.PI), k.woodMat); lid.rotation.z = Math.PI / 2; lid.position.z = 0.42; lid.castShadow = true;
    const lidBand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, 0.9), k.goldMat); lidBand.position.set(0, 0.22, 0.42);
    lidPivot.add(lid, lidBand);
    const lockColor = cursed ? 0xb050ff : 0xff3a2a;
    const seal = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.05, 6, 32), new THREE.MeshBasicMaterial({ color: lockColor, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    seal.rotation.x = -Math.PI / 2; seal.position.y = 0.08;
    g.add(body, band1, lidPivot, seal);
    g.position.copy(pos); this.group.add(g);
    const chest = { pos, group: g, lidPivot, seal, locked: true, opened: false, cursed };
    this.chests.push(chest);
    return chest;
  }

  // ---------------- per frame ----------------
  update(dt) {
    const g = this.game, p = g.player;
    this.t += dt;
    for (const tr of this.traps) this[`update_${tr.type}`](tr, dt, p);
    this.updateAfterburn(dt, p);
    for (const pz of this.puzzles) this[`puzzle_${pz.type}`](pz, dt, p);
    for (const c of this.chests) {
      c.seal.rotation.z += dt * (c.locked ? 0.6 : 2);
      if (c.opened && c.lidPivot.rotation.x > -1.9) c.lidPivot.rotation.x -= dt * 5;
    }
  }

  dmg(kind) { return DMG[kind] * this.base; }
  near(pos, r) { return dist2(this.game.player.pos, pos) < r; }
  nearEnemies(pos, r) { return this.game.enemies.filter((e) => !e.dying && !e.asleep && dist2(e.pos, pos) < r + e.r * 0.5); }
  inTile(q, pos, extra = 0) { return Math.abs(q.x - pos.x) < HALF + extra && Math.abs(q.z - pos.z) < HALF + extra; }

  // Spikes: down, then a short warning poke, then up and hurting.
  update_spike(tr, dt, p) {
    const ph = (((this.t + tr.offset) % tr.period) + tr.period) % tr.period, P = tr.period;
    const state = ph < P - 1.4 ? "down" : ph < P - 0.8 ? "warn" : "up";
    const y = state === "down" ? -0.75 : state === "warn" ? -0.5 + Math.sin(this.t * 40) * 0.03 : 0;
    tr.spikes.position.y += (y - tr.spikes.position.y) * Math.min(1, dt * (state === "up" ? 30 : 10));
    if (state === "up" && !tr.up) { tr.hit.clear(); sfx.play("spikes", tr.pos); }
    tr.up = state === "up";
    if (!tr.up) return;
    if (!p.dead && !tr.hit.has(p) && this.inTile(p.pos, tr.pos, p.r * 0.4)) { tr.hit.add(p); this.game.hurtPlayer(this.dmg("spike")); }
    for (const e of this.game.enemies) if (!e.dying && !e.asleep && !tr.hit.has(e) && this.inTile(e.pos, tr.pos)) { tr.hit.add(e); this.game.trapHurtEnemy(e, this.dmg("spike") * 1.5); }
  }

  // Flame vents: glow, then a pillar of fire that burns anything standing on it and
  // sets it alight, so it keeps burning for a moment after you step out.
  update_vent(tr, dt, p) {
    const P = tr.period, ph = (((this.t + tr.offset) % P) + P) % P;
    const fireT = VENT_FIRE_T, warnT = 0.8;
    const burning = ph > P - fireT, warn = !burning && ph > P - fireT - warnT;
    tr.grate.material.emissiveIntensity = burning ? 2.6 : warn ? 0.4 + ((ph - (P - fireT - warnT)) / warnT) * 1.8 : 0.2;
    if (burning && !tr.fire.visible) {
      sfx.play("vent", tr.pos);
      // Eruption: sparks, a fire ring and a little camera shake if you're close.
      const g = this.game;
      g.fx.ring(tr.pos, VENT_RADIUS + 0.3, 0xff6a1a, 0.35);
      g.fx.sparks(new THREE.Vector3(tr.pos.x, 0, tr.pos.z), 0xff8a2a, 10, 6);
      if (this.near(tr.pos, 7)) g.shake = Math.max(g.shake || 0, 0.12);
    }
    if (warn && !tr.warned) { tr.warned = true; sfx.play("sizzle", tr.pos, { vol: 0.6 }); }
    if (!warn) tr.warned = false;
    tr.fire.visible = tr.core.visible = burning;
    if (!burning) return;
    const s = (0.85 + Math.sin(this.t * 30) * 0.12) * (VENT_RADIUS / 0.95);
    tr.fire.scale.set(s, 1.25 + Math.sin(this.t * 17) * 0.12, s);
    tr.core.scale.set(VENT_RADIUS, 1.25, VENT_RADIUS);
    tr.fire.rotation.y += dt * 4;
    tr.tick -= dt;
    if (tr.tick > 0) return;
    tr.tick = 0.3;
    if (!p.dead && this.near(tr.pos, VENT_RADIUS + p.r)) {
      this.game.hurtPlayer(this.dmg("vent"));
      if (!(this.burnT > 0)) this.game.ui.floater(p.pos, "Burning!", "info", 1.4);
      this.burnT = AFTERBURN_T;
    }
    for (const e of this.nearEnemies(tr.pos, VENT_RADIUS)) {
      this.game.trapHurtEnemy(e, this.dmg("vent") * 1.5);
      if (!e.dying) { e.poison = Math.max(e.poison || 0, AFTERBURN_T); e.poisonDps = Math.max(e.poisonDps || 0, this.dmg("vent") * 0.5); }
    }
  }

  // Afterburn on the player from flame vents: small hits every half second, an orange flicker.
  updateAfterburn(dt, p) {
    if (!(this.burnT > 0)) return;
    if (p.dead) { this.burnT = 0; return; }
    this.burnT -= dt;
    this.burnTick = (this.burnTick ?? AFTERBURN_TICK) - dt;
    if (this.burnTick > 0) return;
    this.burnTick = AFTERBURN_TICK;
    this.game.hurtPlayer(this.dmg("vent") * AFTERBURN_DMG);
    this.game.fx.sparks(new THREE.Vector3(p.pos.x, 0, p.pos.z), 0xff7a1a, 4, 3);
  }

  // Saw blades: run back and forth along their groove.
  update_saw(tr, dt, p) {
    tr.s += tr.dir * tr.speed * dt;
    if (tr.s > tr.len) { tr.s = tr.len; tr.dir = -1; } else if (tr.s < 0) { tr.s = 0; tr.dir = 1; }
    const k = tr.len ? tr.s / tr.len : 0;
    tr.pos.set(tr.a.x + (tr.b.x - tr.a.x) * k, 0, tr.a.z + (tr.b.z - tr.a.z) * k);
    tr.holder.position.set(tr.pos.x, 0.35, tr.pos.z);
    tr.blade.rotation.y += dt * 25 * tr.dir;
    tr.cd -= dt;
    if (this.near(tr.pos, 7)) sfx.play("saw", tr.pos, { gap: 0.45 });
    if (!p.dead && tr.cd <= 0 && this.near(tr.pos, 0.85 + p.r)) {
      tr.cd = 0.6;
      this.game.hurtPlayer(this.dmg("saw"));
      // Knock you off the track.
      const along = { x: (tr.b.x - tr.a.x) / (tr.len || 1), z: (tr.b.z - tr.a.z) / (tr.len || 1) };
      const off = (p.pos.x - tr.pos.x) * along.z - (p.pos.z - tr.pos.z) * along.x >= 0 ? 1 : -1;
      this.game.level.move(p.pos, along.z * off * 1.2, -along.x * off * 1.2, p.r);
      this.game.fx.sparks(V(tr.pos.x, tr.pos.z), 0xffe0a0, 8, 6);
    }
    for (const e of this.nearEnemies(tr.pos, 0.9)) {
      if ((tr.cdE.get(e) || 0) > this.t) continue;
      tr.cdE.set(e, this.t + 0.6);
      this.game.trapHurtEnemy(e, this.dmg("saw") * 1.5);
    }
  }

  // Arrow plates: step on one and a volley flies out of the wall across the corridor.
  update_arrows(tr, dt, p) {
    tr.cd -= dt;
    tr.shooter.material.emissiveIntensity = tr.cd > 0 ? 0.1 : 0.15 + Math.sin(this.t * 4) * 0.08;
    if (tr.cd > 0 || p.dead || !this.inTile(p.pos, tr.pos, -0.15)) return;
    tr.cd = 2.6;
    sfx.play("plate", tr.pos);
    const ax = tr.axis === "x", dx = ax ? -tr.side : 0, dz = ax ? 0 : -tr.side;
    const fire = () => {
      sfx.play("bow_multi", tr.wallPos);
      for (const o of [-0.8, 0, 0.8]) {
        const from = V(tr.wallPos.x + (ax ? 0 : o), tr.wallPos.z + (ax ? o : 0));
        this.game.spawnProjectile({ owner: "enemy", pos: from, dx, dz, speed: 19, range: TILE * 3.4, dmg: this.dmg("arrow"), size: 0.2, color: 0xf0d890 });
      }
    };
    this.game.fx.lineTelegraph(tr.wallPos, dx, dz, TILE * 3, 2.4, 0.35, 0xffd070);
    this.game.later(0.35, fire);
  }

  // ---------------- puzzles ----------------
  // Rune plates: read the stone, then step on the plates in the order it showed.
  puzzle_runes(pz, dt, p) {
    pz.gem.position.y = 1.55 + Math.sin(this.t * 2) * 0.08; pz.gem.rotation.y += dt;
    if (pz.state === "showing") {
      pz.showT -= dt;
      if (pz.showT <= 0) {
        if (pz.showIdx >= pz.seq.length) { pz.state = "input"; pz.step = 0; this.lightRunes(pz, -1); this.game.ui.toast("Now step on the runes in that order"); }
        else { const i = pz.seq[pz.showIdx++]; this.lightRunes(pz, i); sfx.play("rune", pz.plateObjs[i].pos, { pitch: RUNE_PITCH[i] }); pz.showT = 0.75; this.game.later(0.5, () => pz.state === "showing" && this.lightRunes(pz, -1)); }
      }
      return;
    }
    if (pz.state !== "input") return;
    // Which plate (if any) are you standing on? Only stepping onto one counts.
    const on = pz.plateObjs.find((o) => this.inTile(p.pos, o.pos, -0.2));
    const onIdx = on ? on.i : -1;
    if (onIdx === pz.lastOn) return;
    pz.lastOn = onIdx;
    if (onIdx < 0) return;
    if (onIdx === pz.seq[pz.step]) {
      pz.step++;
      sfx.play("rune", on.pos, { pitch: RUNE_PITCH[onIdx] });
      on.mat.emissiveIntensity = 1.6;
      if (pz.step >= pz.seq.length) this.solve(pz);
    } else {
      sfx.play("fail", on.pos);
      this.game.hurtPlayer(this.dmg("spike") * 0.5);
      this.game.fx.ring(on.pos, 1.4, 0xff3a2a, 0.4);
      this.game.ui.toast("Wrong rune! Read the stone again.");
      pz.state = "idle"; this.lightRunes(pz, -1);
    }
  }

  lightRunes(pz, which) { pz.plateObjs.forEach((o) => { o.mat.emissiveIntensity = o.i === which ? 2.2 : 0.15; }); }

  readRunes(pz) {
    const rng = makeRng((Date.now() & 0xffff) + pz.room.index);
    pz.seq = [];
    for (let i = 0; i < pz.length; i++) {
      let n; do { n = Math.floor(rng() * 4); } while (i && n === pz.seq[i - 1]);
      pz.seq.push(n);
    }
    pz.state = "showing"; pz.showIdx = 0; pz.showT = 0.5; pz.lastOn = -2;
    this.lightRunes(pz, -1);
    sfx.play("chime", pz.pedestalPos);
  }

  // Braziers: light all four before the first one goes out.
  puzzle_braziers(pz, dt) {
    if (pz.state === "solved") { pz.lights.forEach((l, i) => { l.flame.scale.y = 1 + Math.sin(this.t * 11 + i) * 0.15; }); return; }
    let lit = 0;
    for (const [i, l] of pz.lights.entries()) {
      if (l.left <= 0) continue;
      l.left -= dt;
      const k = Math.max(0.25, l.left / pz.burn);
      l.flame.scale.set(k, k * (1 + Math.sin(this.t * 11 + i) * 0.15), k);
      l.halo.material.opacity = 0.25 + 0.4 * k;
      if (l.left <= 0) { l.flame.visible = l.halo.visible = false; sfx.play("sizzle", l.pos); }
      else lit++;
    }
    if (lit === pz.lights.length) this.solve(pz);
  }

  lightBrazier(pz, l) {
    l.left = pz.burn; l.flame.visible = l.halo.visible = true;
    sfx.play("fire_cast", l.pos);
    const lit = pz.lights.filter((x) => x.left > 0).length;
    if (lit < pz.lights.length) this.game.ui.toast(`${lit} of ${pz.lights.length} lit. Hurry, they burn out!`);
  }

  // Cursed chest: opening it calls two waves of monsters.
  puzzle_cursed(pz) {
    if (pz.state !== "fighting") return;
    pz.alive = pz.alive.filter((e) => this.game.enemies.includes(e));
    if (pz.alive.length) return;
    if (pz.wave < pz.waves) this.ambushWave(pz);
    else this.solve(pz);
  }

  ambushWave(pz) {
    const g = this.game, r = pz.room, lv = g.level;
    pz.wave++;
    pz.alive = [];
    for (let i = 0; i < pz.waveSize; i++) {
      for (let tries = 0; tries < 10; tries++) {
        const x = r.x + 1 + Math.floor(Math.random() * (r.w - 2)), y = r.y + 1 + Math.floor(Math.random() * (r.h - 2));
        const pos = lv.tileCenter(x, y);
        if (dist2(pos, g.player.pos) < 3.5) continue;
        const e = g.spawnMob(pickMob(Math.random, this.floor), pos, { summoned: true });
        e.aggro = true; e.ambush = true;
        g.fx.ring(pos, 1.3, 0xb050ff, 0.5);
        pz.alive.push(e);
        break;
      }
    }
    g.ui.banner(pz.wave === 1 ? "Ambush!" : "Another wave!", `Wave ${pz.wave} of ${pz.waves}`);
    sfx.play("ambush", pz.chest.pos);
  }

  solve(pz) {
    pz.state = "solved";
    pz.chest.locked = false;
    pz.chest.seal.material.color.set(0xffd04a);
    this.game.fx.ring(pz.chest.pos, 3, 0xffd04a, 0.8);
    sfx.play("solved");
    if (pz.type === "cursed") this.openChest(pz.chest);
    else this.game.ui.banner("Puzzle solved!", "The treasure chest is unlocked");
  }

  openChest(c) {
    if (c.opened) return;
    c.opened = true;
    const g = this.game, f = this.floor, s = scaleFor(f);
    sfx.play("chest_open", c.pos);
    g.fx.sparks(V(c.pos.x, c.pos.z), 0xffd04a, 24, 7);
    // Gear (better the deeper you are), plus gold and embers.
    const n = c.cursed ? 2 : 1 + (Math.random() < 0.35 + f * 0.02 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.6;
      let spot = V(c.pos.x + Math.cos(a) * 1.4, c.pos.z + 1.2 + Math.sin(a) * 0.6);
      if (!g.level.fits(spot.x, spot.z, 0.4)) spot = V(c.pos.x, c.pos.z + 1.2);
      g.dropItem(spot, null, makeLoot(Math.random, f, "chest", undefined, g.char.classId));
    }
    const gold = Math.round((40 + Math.random() * 40) * s.gold * (c.cursed ? 1.5 : 1));
    const embers = Math.round((6 + Math.random() * 6) * (1 + f * 0.12) * (c.cursed ? 1.5 : 1));
    g.char.gold += gold; g.char.embers = (g.char.embers || 0) + embers;
    g.ui.floater(c.pos, `+${gold}g`, "gold", 1.2);
    g.ui.floater(c.pos, `+${embers} ✹`, "ember", 1.8);
    if (Math.random() < Math.min(0.5, 0.1 + f * 0.02)) { g.char.potions[Math.random() < 0.5 ? "hp" : "mp"]++; g.ui.toast("Found a potion in the chest"); }
  }

  // What you can do here with the interact button, if anything.
  interactable(p) {
    for (const pz of this.puzzles) {
      if (pz.type === "runes" && (pz.state === "idle" || pz.state === "input") && dist2(p.pos, pz.pedestalPos) < 2.2)
        return { label: pz.state === "input" ? "Show the runes again" : "Read the runes", act: () => this.readRunes(pz) };
      if (pz.type === "braziers" && pz.state !== "solved") {
        const l = pz.lights.find((x) => x.left <= 0 && dist2(p.pos, x.pos) < 2.2);
        if (l) return { label: "Light the brazier", act: () => this.lightBrazier(pz, l) };
      }
    }
    for (const c of this.chests) {
      if (c.opened || dist2(p.pos, c.pos) > 2.3) continue;
      const pz = c.puzzle;
      if (c.cursed && pz.state === "idle") return { label: "Open the cursed chest", act: () => { pz.state = "fighting"; pz.wave = 0; pz.alive = []; this.ambushWave(pz); } };
      if (c.locked) return { label: "Locked chest", act: () => this.game.ui.toast(HINTS[pz.type]) };
      return { label: "Open chest", act: () => this.openChest(c) };
    }
    return null;
  }
}

const HINTS = {
  runes: "Read the rune stone, then step on the rune plates in the order they light up.",
  braziers: "Light all four braziers in this room before the first one burns out.",
  cursed: "Defeat the ambush to claim it.",
};
