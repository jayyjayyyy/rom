import * as THREE from "three";
import { PILLAR_COLORS } from "../world/dungeon.js";
import { BOSSES, BOSS_ORDER, MINIBOSSES, pickMob } from "../data/enemies.js";
import { makeMythic } from "../data/items.js";
import { textures } from "./textures.js";
import { disposeObject } from "./dispose.js";
import { sfx } from "./sfx.js";
import { TILE } from "./world.js";

// Mythic Sanctum (layout from world/dungeon.js placeSanctum). Stages:
//   1. outer  — a rune-carved wall seals the Antechamber. Four soul pillars stand in four other
//               rooms; the seal shows the order to light them in. Wrong order snuffs them all.
//   2. swarm  — step inside and the seal slams shut: three portals pour out three waves at once.
//   3. inner  — four rune plates rise. The inner seal flashes a five-rune sequence; touch the
//               plates in that order. A mistake shocks you and the sequence must be watched again.
//   4. minis  — the Inner Sanctum seals behind you: three mini-bosses at once.
//   5. keeper — then the Keeper, an echo of a floor boss, much tougher than a vault guardian.
//   6. done   — it drops a Mythic weapon attuned to your class, and the seals open.

const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const COLOR_HEX = [0xff4a3a, 0x5aff7a, 0x4aa8ff, 0xffc83a];
const COLOR_DOT = ["🔴", "🟢", "🔵", "🟡"];
const PITCH = [1, 1.26, 1.5, 1.68];
const WAVES = 3;

export class Sanctum {
  constructor(game, map) {
    this.game = game; this.map = map; this.sc = map.sanctum;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.t = 0; this.stage = "outer";
    this.lit = []; // pillar colours lit so far (outer puzzle)
    this.input = []; // plates touched so far (inner puzzle)
    this.build();
  }

  dispose() { disposeObject(this.group); }

  // ---------------- building ----------------
  makeSeal(part, color) {
    const lv = this.game.level, tex = textures(), [dx, dy] = part.side;
    const stone = new THREE.MeshStandardMaterial({ map: tex.wall.map, normalMap: tex.wall.normalMap, roughness: 0.92 });
    const cap = new THREE.MeshStandardMaterial({ map: tex.cap.map, normalMap: tex.cap.normalMap, roughness: 0.95 });
    const g = new THREE.Group();
    for (const t of part.seal) {
      const c = lv.tileCenter(t.x, t.y);
      const block = new THREE.Mesh(new THREE.BoxGeometry(TILE, 3.2, TILE), [stone, stone, cap, cap, stone, stone]);
      block.position.set(c.x, 1.6, c.z); block.castShadow = block.receiveShadow = true;
      g.add(block);
    }
    const mid = lv.tileCenter(part.seal[1].x, part.seal[1].y);
    const runeMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    const face = new THREE.Group();
    face.position.set(mid.x - dx * (TILE / 2 + 0.02), 1.6, mid.z - dy * (TILE / 2 + 0.02)); face.rotation.y = Math.atan2(-dx, -dy);
    face.add(new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 8), runeMat));
    g.add(face);
    this.group.add(g);
    return { g, mid, face, runeMat, front: V(mid.x - dx * TILE * 1.2, mid.z - dy * TILE * 1.2), sinking: 0 };
  }

  block(part, on) {
    const lv = this.game.level, w = this.map.w;
    for (const t of part.seal) { const i = t.y * w + t.x; if (on) lv.blocked.add(i); else lv.blocked.delete(i); }
    lv.flowFrom = -1;
  }

  build() {
    const lv = this.game.level, sc = this.sc;
    // Outer seal: four coloured gems on its face, in the order the pillars must be lit.
    this.outer = this.makeSeal(sc.outer, 0xff3d6e);
    sc.order.forEach((col, k) => {
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshStandardMaterial({ color: COLOR_HEX[col], emissive: COLOR_HEX[col], emissiveIntensity: 1.5 }));
      gem.position.set(-0.75 + k * 0.5, 0.25, 0.05);
      this.outer.face.add(gem);
      // Tally marks under each gem: 1, 2, 3, 4.
      for (let d = 0; d <= k; d++) {
        const mark = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.02), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        mark.position.set(-0.75 + k * 0.5 + (d - k / 2) * 0.07, -0.05, 0.05);
        this.outer.face.add(mark);
      }
    });
    this.block(sc.outer, true);
    this.inner = this.makeSeal(sc.inner, 0xb070ff);
    this.block(sc.inner, true);

    // Soul pillars.
    this.pillars = sc.pillars.map((t) => {
      const pos = lv.tileCenter(t.x, t.y);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0x3a3440, roughness: 0.9 }));
      col.position.set(pos.x, 0.75, pos.z); col.castShadow = true;
      const mat = new THREE.MeshStandardMaterial({ color: COLOR_HEX[t.color], emissive: COLOR_HEX[t.color], emissiveIntensity: 0.25 });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), mat);
      crystal.position.set(pos.x, 1.85, pos.z);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8), new THREE.MeshBasicMaterial({ color: COLOR_HEX[t.color], transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      flame.position.set(pos.x, 2.4, pos.z); flame.visible = false;
      this.group.add(col, crystal, flame);
      return { ...t, pos, mat, crystal, flame };
    });

    // Antechamber: three swarm portals and four rune plates.
    const a = sc.outer.room, r = Math.min(a.w, a.h) / 2 - 1.2, ac = lv.tileCenter(a.cx, a.cy);
    this.center = ac;
    const [sdx, sdy] = sc.outer.side;
    const base = Math.atan2(sdy, sdx); // pointing away from the entrance
    this.portals = [0, 1, 2].map((k) => {
      const ang = base + (k - 1) * (Math.PI * 2 / 3);
      const pos = V(ac.x + Math.cos(ang) * r * TILE, ac.z + Math.sin(ang) * r * TILE);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.09, 8, 28), new THREE.MeshStandardMaterial({ color: 0xff3d6e, emissive: 0xff3d6e, emissiveIntensity: 0.2 }));
      ring.position.set(pos.x, 1.2, pos.z); ring.rotation.y = Math.atan2(ac.x - pos.x, ac.z - pos.z);
      this.group.add(ring);
      return { pos, ring };
    });
    this.plates = sc.plates.map((t) => {
      const pos = lv.tileCenter(t.x, t.y);
      const mat = new THREE.MeshStandardMaterial({ color: COLOR_HEX[t.color], emissive: COLOR_HEX[t.color], emissiveIntensity: 0.1, roughness: 0.6 });
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 0.12, 20), mat);
      plate.position.set(pos.x, -0.2, pos.z);
      this.group.add(plate);
      return { ...t, pos, mat, plate, flash: 0 };
    });
  }

  // ---------------- per frame ----------------
  update(dt) {
    this.t += dt;
    const g = this.game, p = g.player;
    for (const pl of this.pillars) pl.crystal.rotation.y += dt * (this.lit.includes(pl.color) ? 3 : 0.8);
    this.outer.runeMat.opacity = 0.25 + Math.sin(this.t * 1.6) * 0.1;
    this.inner.runeMat.opacity = this.stage === "inner" ? 0.45 + Math.sin(this.t * 3) * 0.2 : 0.2;
    for (const s of [this.outer, this.inner]) if (s.sinking > 0) {
      s.sinking -= dt;
      s.g.position.y = -3.4 * (1 - Math.max(0, s.sinking) / 1.6);
      if (s.sinking <= 0) s.g.visible = false;
    }
    for (const pt of this.portals) { pt.ring.rotation.z += dt * (this.stage === "swarm" ? 4 : 0.5); pt.ring.material.emissiveIntensity = this.stage === "swarm" ? 1.6 + Math.sin(this.t * 8) * 0.4 : 0.2; }
    for (const pl of this.plates) {
      const up = this.stage === "inner" ? 0.06 : -0.2;
      pl.plate.position.y += (up - pl.plate.position.y) * Math.min(1, dt * 4);
      pl.flash = Math.max(0, pl.flash - dt);
      pl.mat.emissiveIntensity = this.stage === "inner" ? 0.35 + pl.flash * 3 : 0.1;
    }
    if (p.dead) return;
    const inA = this.inside(this.sc.outer.room, p.pos), inB = this.inside(this.sc.inner.room, p.pos);
    if (this.stage === "enterA" && inA) this.startSwarm();
    if (this.stage === "swarm") this.updateSwarm(dt);
    if (this.stage === "enterB" && inB) this.startMinis();
    if (this.stage === "minis" && !g.enemies.some((e) => e.sanctumMini && !e.dying)) this.startKeeper();
  }

  inside(r, pos) {
    const { tx, ty } = this.game.level.tileAt(pos.x, pos.z);
    return tx >= r.x + 1 && tx < r.x + r.w - 1 && ty >= r.y + 1 && ty < r.y + r.h - 1;
  }

  // ---------------- interaction ----------------
  interactable(p) {
    if (this.stage === "outer") {
      for (const pl of this.pillars) if (dist2(p.pos, pl.pos) < 2) {
        if (this.lit.includes(pl.color)) return null;
        return { label: `Light the ${PILLAR_COLORS[pl.color]} pillar`, act: () => this.light(pl) };
      }
      if (dist2(p.pos, this.outer.front) < 3.2) return { label: "Study the sealed wall", act: () => this.readOuter() };
    }
    if (this.stage === "inner") {
      if (dist2(p.pos, this.inner.front) < 3.2 && !this.playing) return { label: "Watch the inner seal", act: () => this.playSequence() };
      if (this.shown && !this.playing) for (const pl of this.plates) if (dist2(p.pos, pl.pos) < 1.4) return { label: `Touch the ${PILLAR_COLORS[pl.color]} rune`, act: () => this.touch(pl) };
    }
    return null;
  }

  readOuter() {
    sfx.play("chime", this.outer.mid);
    const seq = this.sc.order.map((c) => `${COLOR_DOT[c]} ${PILLAR_COLORS[c]}`).join(" → ");
    this.game.ui.toast(`Mythic power hums behind the stone. Four gems, numbered: ${seq}. Somewhere on this floor stand four soul pillars.`, "#ff6a8e");
  }

  light(pl) {
    const g = this.game, want = this.sc.order[this.lit.length];
    if (pl.color !== want) {
      sfx.play("fail", pl.pos);
      g.ui.toast("The flames gutter out. The pillars must be lit in the order shown on the sealed wall.", "#ff5a4a");
      for (const x of this.pillars) { x.flame.visible = false; x.mat.emissiveIntensity = 0.25; }
      this.lit = [];
      return;
    }
    this.lit.push(pl.color);
    pl.flame.visible = true; pl.mat.emissiveIntensity = 1.8;
    sfx.play("rune", pl.pos, { pitch: PITCH[pl.color] });
    g.fx.ring(pl.pos, 1.6, COLOR_HEX[pl.color], 0.5);
    if (this.lit.length < 4) { g.ui.toast(`${COLOR_DOT[pl.color]} Pillar lit (${this.lit.length}/4).`); return; }
    // All four: the outer seal sinks.
    sfx.play("solved"); sfx.play("quake", this.outer.mid, { gap: 0 });
    g.shake = 0.5;
    g.ui.banner("The Mythic Sanctum opens!", "Something waits in the antechamber...");
    this.outer.sinking = 1.6;
    this.block(this.sc.outer, false);
    this.sc.outer.open = true;
    this.stage = "enterA";
  }

  // ---------------- the swarm ----------------
  startSwarm() {
    const g = this.game;
    this.stage = "swarm"; this.wave = 0; this.waveT = 0;
    this.outer.g.visible = true; this.outer.sinking = 0; this.outer.g.position.y = 0;
    this.block(this.sc.outer, true);
    g.shake = 0.4; sfx.play("quake", this.outer.mid);
    g.ui.banner("Sealed in!", "Three portals tear open. Survive the swarm.");
    this.nextWave();
  }

  nextWave() {
    const g = this.game;
    this.wave++; this.waveT = 0;
    const n = Math.min(2 + Math.floor(g.floor / 6), 5);
    g.ui.toast(`Wave ${this.wave} of ${WAVES}`, "#ff6a8e");
    for (const pt of this.portals) {
      g.fx.ring(pt.pos, 1.6, 0xff3d6e, 0.6);
      for (let i = 0; i < n; i++) g.later(i * 0.35, () => {
        if (this.stage !== "swarm") return;
        const pos = pt.pos.clone(); pos.x += (Math.random() - 0.5) * 1.2; pos.z += (Math.random() - 0.5) * 1.2;
        const e = g.spawnMob(pickMob(Math.random, g.floor), g.level.fits(pos.x, pos.z, 0.6) ? pos : pt.pos.clone());
        e.aggro = true; e.sanctumWave = true;
        g.fx.sparks(V(pos.x, pos.z), 0xff3d6e, 6, 4);
      });
    }
  }

  updateSwarm(dt) {
    const g = this.game;
    this.waveT += dt;
    const alive = g.enemies.filter((e) => e.sanctumWave && !e.dying).length;
    // Next wave once this one is nearly down (or after 25s); done once the last one is cleared.
    if (this.waveT < 2) return;
    if (this.wave < WAVES && (alive <= 2 || this.waveT > 25)) this.nextWave();
    else if (this.wave >= WAVES && alive === 0) {
      this.stage = "inner";
      this.block(this.sc.outer, false); this.outer.sinking = 1.6;
      sfx.play("solved");
      g.ui.banner("The swarm is broken", "Rune plates rise. Watch the inner seal, then repeat its sequence.");
    }
  }

  // ---------------- inner puzzle ----------------
  playSequence() {
    const g = this.game;
    this.playing = true; this.input = [];
    g.ui.toast("Watch closely...", "#c8b8ff");
    this.sc.sequence.forEach((c, k) => g.later(0.8 + k * 0.75, () => {
      const pl = this.plates[c];
      pl.flash = 0.55;
      this.inner.runeMat.color.setHex(COLOR_HEX[c]);
      sfx.play("rune", pl.pos, { pitch: PITCH[c], gap: 0 });
      g.fx.ring(pl.pos, 1.1, COLOR_HEX[c], 0.4);
    }));
    g.later(0.8 + this.sc.sequence.length * 0.75 + 0.2, () => {
      this.playing = false; this.shown = true;
      this.inner.runeMat.color.setHex(0xb070ff);
      g.ui.toast(`Now touch the runes in the same order (${this.sc.sequence.length} steps).`, "#c8b8ff");
    });
  }

  touch(pl) {
    const g = this.game, want = this.sc.sequence[this.input.length];
    pl.flash = 0.4;
    sfx.play("rune", pl.pos, { pitch: PITCH[pl.color] });
    if (pl.color !== want) {
      sfx.play("fail", pl.pos);
      g.hurtPlayer(g.stats.hp * 0.08);
      g.fx.ring(this.center, 4, 0xff3d6e, 0.4);
      g.ui.toast("Wrong rune! The sanctum lashes out. Watch the inner seal again.", "#ff5a4a");
      this.input = []; this.shown = false;
      return;
    }
    this.input.push(pl.color);
    if (this.input.length < this.sc.sequence.length) return;
    sfx.play("solved"); sfx.play("quake", this.inner.mid, { gap: 0 });
    g.shake = 0.5;
    g.ui.banner("The inner seal breaks!", "Enter the Inner Sanctum, if you dare.");
    this.inner.sinking = 1.6;
    this.block(this.sc.inner, false);
    this.sc.inner.open = true;
    this.stage = "enterB";
  }

  // ---------------- the inner sanctum ----------------
  spots(k, radius) {
    const b = this.sc.inner.room, c = this.game.level.tileCenter(b.cx, b.cy), [dx, dy] = this.sc.inner.side, base = Math.atan2(dy, dx);
    return Array.from({ length: k }, (_, i) => { const a = base + (i - (k - 1) / 2) * 1.1; return V(c.x + Math.cos(a) * radius, c.z + Math.sin(a) * radius); });
  }

  startMinis() {
    const g = this.game;
    this.stage = "minis";
    this.inner.g.visible = true; this.inner.sinking = 0; this.inner.g.position.y = 0;
    this.block(this.sc.inner, true);
    g.shake = 0.5; sfx.play("quake", this.inner.mid);
    g.ui.banner("The Inner Sanctum", "Three guardians rise. The Keeper waits beyond them.");
    const ids = Object.keys(MINIBOSSES).sort(() => Math.random() - 0.5);
    this.spots(3, TILE * 2.6).forEach((pos, i) => {
      const e = g.spawnBossLike("mini", ids[i % ids.length], pos, { hpMul: 0.85 });
      e.aggro = true; e.sanctumMini = true; e.actionCd = 1.5 + i * 0.6;
      g.fx.ring(pos, 2, 0xff3d6e, 0.6);
    });
  }

  startKeeper() {
    const g = this.game;
    this.stage = "keeperWait";
    g.ui.toast("The last guardian falls. The air goes cold...", "#ff6a8e");
    g.later(2.5, () => {
      if (this.stage !== "keeperWait") return;
      this.stage = "keeper";
      const floorBoss = g.boss?.type;
      const pool = BOSS_ORDER.filter((id) => id !== floorBoss);
      const id = pool[Math.floor(Math.random() * pool.length)], d = BOSSES[id];
      const pos = g.level.tileCenter(this.sc.inner.room.cx, this.sc.inner.room.cy);
      const e = g.spawnBossLike("mini", id, pos, { def: d, hpMul: 1.9, secret: true, name: `Mythic Keeper · ${d.name}` });
      e.sanctum = true; e.aggro = true; e.atk *= 1.15;
      for (const m of e.avatar.materials) if (m.ei <= 1) { m.m.emissive.set(0x7a1030); m.m.emissiveIntensity = 0.6; m.e = m.m.emissive.clone(); m.ei = 0.6; }
      e.bar?.userData.fg.material.color.set(0xff3d6e);
      g.fx.ring(pos, 5, 0xff3d6e, 1); g.shake = 0.6;
      sfx.play("boss_roar", pos);
      g.ui.banner(e.name, "Defeat it to claim a Mythic weapon");
    });
  }

  // Keeper defeated: the attuned mythic, and the way out.
  reward(e) {
    const g = this.game;
    this.stage = "done";
    const it = makeMythic(Math.random, g.floor, g.char.classId);
    g.dropItem(e.pos, null, it);
    g.char.skillPoints += 2;
    this.block(this.sc.inner, false); this.inner.sinking = 1.6;
    g.fx.ring(e.pos, 6, 0xff3d6e, 1.2);
    sfx.play("solved");
    g.ui.banner("The Mythic Sanctum is conquered!", `${it.name}, attuned to your class · +2 skill points`);
  }
}
