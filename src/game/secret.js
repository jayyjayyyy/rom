import * as THREE from "three";
import { SECRET_SYMBOLS, DIAL_COLORS } from "../world/dungeon.js";
import { BOSSES, BOSS_ORDER } from "../data/enemies.js";
import { makeLoot } from "../data/items.js";
import { textures } from "./textures.js";
import { disposeObject } from "./dispose.js";
import { sfx } from "./sfx.js";
import { TILE } from "./world.js";

// Secret vault (layout from world/dungeon.js placeSecret). A wall with faint runes seals a hidden
// room. Four dials stand in front of it; four clue tablets elsewhere on the floor tell you how to
// set them (two outright, two only in relation to another dial; one is sealed until the floor's
// mini-boss dies). Set all four and the wall sinks away, revealing a Vault Guardian:
// an echo of another floor's boss. Beat it for a legendary item and 3 skill points.

const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const COLOR_HEX = [0xff4a3a, 0x5aff7a, 0x4aa8ff, 0xffc83a];
const SYMBOL_HEX = [0xbfe8ff, 0xffd04a, 0xf0e8ff, 0xff6a2a, 0xe8e0c8, 0x7affd0];
const SYMBOL_ICON = ["☾", "☀", "✦", "🔥", "☠", "👁"];

function symbolMesh(i) {
  const m = new THREE.MeshStandardMaterial({ color: SYMBOL_HEX[i], emissive: SYMBOL_HEX[i], emissiveIntensity: 1.3, roughness: 0.4 });
  const g = new THREE.Group();
  if (i === 0) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 24, Math.PI * 1.3), m); t.rotation.z = Math.PI * 0.35; g.add(t); }
  else if (i === 1) { g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 1), m)); for (let k = 0; k < 8; k++) { const r = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 5), m); const a = (k / 8) * Math.PI * 2; r.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0); r.rotation.z = a - Math.PI / 2; g.add(r); } }
  else if (i === 2) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), m); s.scale.set(0.7, 1.15, 0.35); const s2 = s.clone(); s2.rotation.z = Math.PI / 4; s2.scale.set(0.45, 0.75, 0.3); g.add(s, s2); }
  else if (i === 3) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.55, 10), m); const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.35, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a })); f2.position.y = -0.06; g.add(f, f2); }
  else if (i === 4) { // skull
    const dark = new THREE.MeshBasicMaterial({ color: 0x1a0a0a });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), m); head.scale.set(1, 0.95, 0.85);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.16), m); jaw.position.set(0, -0.2, 0.04);
    for (const s of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), dark); eye.position.set(s * 0.09, 0.02, 0.19); g.add(eye); }
    g.add(head, jaw);
  } else { // eye
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), m); white.scale.set(1.3, 0.6, 0.4);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0x1a6a5a })); iris.position.z = 0.1;
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0x050505 })); pupil.position.z = 0.17;
    g.add(white, iris, pupil);
  }
  return g;
}

export class SecretVault {
  constructor(game, map) {
    this.game = game; this.sec = map.secret; this.map = map;
    this.group = new THREE.Group(); game.scene.add(this.group);
    this.t = 0; this.opened = false; this.solved = false;
    this.state = this.sec.code.map((c, i) => (c + 1 + i) % SECRET_SYMBOLS.length); // start wrong
    this.build();
  }

  dispose() { disposeObject(this.group); }

  build() {
    const lv = this.game.level, tex = textures(), sec = this.sec;
    // The seal: looks like the surrounding wall, with faintly glowing runes as the only hint.
    const stone = new THREE.MeshStandardMaterial({ map: tex.wall.map, normalMap: tex.wall.normalMap, roughness: 0.92 });
    const cap = new THREE.MeshStandardMaterial({ map: tex.cap.map, normalMap: tex.cap.normalMap, roughness: 0.95 });
    this.runeMat = new THREE.MeshBasicMaterial({ color: 0xb070ff, transparent: true, opacity: 0.15, blending: THREE.AdditiveBlending, depthWrite: false });
    this.seal = new THREE.Group();
    const [dx, dy] = sec.side;
    for (const t of sec.seal) {
      const c = lv.tileCenter(t.x, t.y);
      const block = new THREE.Mesh(new THREE.BoxGeometry(TILE, 3.2, TILE), [stone, stone, cap, cap, stone, stone]);
      block.position.set(c.x, 1.6, c.z); block.castShadow = block.receiveShadow = true;
      this.seal.add(block);
      lv.blocked.add(t.y * this.map.w + t.x);
    }
    // Rune ring on the face toward the host room.
    const mid = lv.tileCenter(sec.seal[1].x, sec.seal[1].y);
    const rune = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.85, 6), this.runeMat);
    const glyph = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.33, 3), this.runeMat);
    for (const r of [rune, glyph]) { r.position.set(mid.x - dx * (TILE / 2 + 0.02), 1.6, mid.z - dy * (TILE / 2 + 0.02)); r.rotation.y = Math.atan2(-dx, -dy); this.seal.add(r); }
    this.group.add(this.seal);
    lv.flowFrom = -1;

    // Dials.
    this.dials = sec.dials.map((t, i) => {
      const pos = lv.tileCenter(t.x, t.y);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.2, 8), new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 }));
      pillar.position.set(pos.x, 0.6, pos.z); pillar.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 6, 20), new THREE.MeshStandardMaterial({ color: COLOR_HEX[i], emissive: COLOR_HEX[i], emissiveIntensity: 1.2 }));
      band.rotation.x = Math.PI / 2; band.position.set(pos.x, 1.0, pos.z);
      const holder = new THREE.Group(); holder.position.set(pos.x, 1.85, pos.z); holder.scale.setScalar(1.6);
      this.group.add(pillar, band, holder);
      const d = { pos, holder, i };
      this.setSymbol(d);
      return d;
    });

    // Clue tablets.
    // Each tablet is framed in its dial's colour. A plain clue shows its symbol; a relational one
    // shows an orb in the colour of the dial it refers to.
    this.clues = sec.clues.map((t) => {
      const i = t.dial, pos = lv.tileCenter(t.x, t.y);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.22), new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.9 }));
      slab.position.set(pos.x, 0.65, pos.z); slab.castShadow = true;
      const frameMat = new THREE.MeshStandardMaterial({ color: COLOR_HEX[i], emissive: COLOR_HEX[i], emissiveIntensity: 0.5 });
      const frame = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 4, 4), frameMat);
      frame.rotation.z = Math.PI / 4; frame.position.set(pos.x, 0.75, pos.z + 0.13);
      let sym;
      if (t.kind === "is") sym = symbolMesh(sec.code[i]);
      else {
        sym = new THREE.Group();
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 8), new THREE.MeshStandardMaterial({ color: COLOR_HEX[t.ref], emissive: COLOR_HEX[t.ref], emissiveIntensity: 1.4 }));
        sym.add(orb);
        if (t.kind === "next") { const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 6), new THREE.MeshBasicMaterial({ color: 0xffffff })); arrow.rotation.z = -Math.PI / 2; arrow.position.x = 0.3; sym.add(arrow); }
        else for (const y of [-0.05, 0.05]) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.04), new THREE.MeshBasicMaterial({ color: 0xffffff })); bar.position.set(0.32, y, 0); sym.add(bar); }
      }
      sym.scale.setScalar(1.1); sym.position.set(pos.x, 1.65, pos.z);
      // The tablet in the mini-boss's room is chained shut until the mini-boss is dead.
      let chain = null;
      if (t.sealed) {
        chain = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 24), new THREE.MeshStandardMaterial({ color: 0x3a3a40, metalness: 0.8, roughness: 0.4, emissive: 0x6a1010, emissiveIntensity: 0.6 }));
        chain.position.set(pos.x, 0.75, pos.z + 0.15);
        this.group.add(chain);
      }
      this.group.add(slab, frame, sym);
      return { ...t, pos, sym, frameMat, i, chain, read: false };
    });
  }

  setSymbol(d) {
    d.holder.clear();
    d.holder.add(symbolMesh(this.state[d.i]));
  }

  update(dt) {
    this.t += dt;
    for (const d of this.dials) { d.holder.rotation.y += dt * 1.2; d.holder.position.y = 1.85 + Math.sin(this.t * 2 + d.i) * 0.06; }
    for (const c of this.clues) { c.sym.rotation.y += dt; }
    if (!this.opened) this.runeMat.opacity = 0.12 + Math.sin(this.t * 1.5) * 0.06 + (this.solved ? 0.5 : 0);
    // The seal sinks into the floor once the puzzle is solved.
    if (this.sinking > 0) {
      this.sinking -= dt;
      this.seal.position.y = -3.4 * (1 - Math.max(0, this.sinking) / 1.6);
      this.seal.position.x = (Math.random() - 0.5) * 0.06;
      if (Math.random() < 0.3) this.game.fx.sparks(V(this.sealMid.x + (Math.random() - 0.5) * 4, this.sealMid.z + (Math.random() - 0.5) * 2), 0x9a8a7a, 3, 4);
      if (this.sinking <= 0) this.finishOpen();
    }
  }

  // ---------------- interaction ----------------
  interactable(p) {
    if (this.opened || this.sinking > 0) return null;
    for (const c of this.clues) if (dist2(p.pos, c.pos) < 2.2) return { label: "Read the tablet", act: () => this.read(c) };
    if (this.solved) return null;
    for (const d of this.dials) if (dist2(p.pos, d.pos) < 1.9) return { label: `Turn the ${DIAL_COLORS[d.i]} dial`, act: () => this.turn(d) };
    return null;
  }

  miniAlive() { return this.game.enemies.some((e) => e.kind === "mini" && !e.secret && !e.dying); }

  read(c) {
    if (c.sealed && this.miniAlive()) {
      sfx.play("fail", c.pos);
      this.game.ui.toast("Chains bind this tablet. They'll break when this floor's mini-boss falls.");
      return;
    }
    if (c.chain) { c.chain.visible = false; c.chain = null; this.game.fx.sparks(V(c.pos.x, c.pos.z), 0xc0c0c8, 10, 5); }
    c.read = true; c.frameMat.emissiveIntensity = 1.6;
    sfx.play("chime", c.pos);
    const me = DIAL_COLORS[c.i], code = this.sec.code;
    const text = c.kind === "is" ? `The ${me} dial must show the ${SECRET_SYMBOLS[code[c.i]]} ${SYMBOL_ICON[code[c.i]]}.`
      : c.kind === "same" ? `The ${me} dial shows the same symbol as the ${DIAL_COLORS[c.ref]} dial.`
      : `The ${me} dial shows the symbol that comes after the ${DIAL_COLORS[c.ref]} dial's. (${SECRET_SYMBOLS.map((s, k) => SYMBOL_ICON[k] + " " + s).join(" → ")} → back to the start)`;
    this.game.ui.toast(`An old carving: "${text}"`);
    const found = this.clues.filter((x) => x.read).length;
    if (found === 1 && !this.hinted) { this.hinted = true; this.game.later(3.2, () => this.game.ui.toast("Find the other tablets and the dials they speak of.")); }
  }

  turn(d) {
    this.state[d.i] = (this.state[d.i] + 1) % SECRET_SYMBOLS.length;
    this.setSymbol(d);
    sfx.play("plate", d.pos);
    sfx.play("rune", d.pos, { pitch: 0.8 + this.state[d.i] * 0.15, gap: 0 });
    this.game.ui.floater(d.pos, `${SYMBOL_ICON[this.state[d.i]]} ${SECRET_SYMBOLS[this.state[d.i]]}`, "info", 1.9);
    if (this.state.every((s, i) => s === this.sec.code[i])) this.solve();
  }

  solve() {
    this.solved = true;
    const g = this.game, lv = g.level;
    this.sealMid = lv.tileCenter(this.sec.seal[1].x, this.sec.seal[1].y);
    sfx.play("solved");
    sfx.play("quake", this.sealMid, { gap: 0 });
    g.ui.banner("A hidden passage opens!", "Something stirs in the dark beyond");
    g.shake = 0.5;
    this.sinking = 1.6;
  }

  finishOpen() {
    const g = this.game, lv = g.level, sec = this.sec;
    this.opened = true; this.map.secret.open = true;
    g.track?.("vaults");
    this.seal.visible = false;
    for (const t of sec.seal) lv.blocked.delete(t.y * this.map.w + t.x);
    lv.flowFrom = -1;
    // Purple soul-fires light the vault.
    const r = sec.room, tex = textures();
    for (const [x, y] of [[r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1], [r.x + 1, r.y + r.h - 2], [r.x + r.w - 2, r.y + r.h - 2]]) {
      const c = lv.tileCenter(x, y);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0xc080ff, emissive: 0x9a40ff, emissiveIntensity: 2.6 }));
      flame.position.set(c.x, 1.3, c.z);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.2, 0.9, 8), new THREE.MeshStandardMaterial({ color: 0x3a3440, roughness: 0.9 }));
      bowl.position.set(c.x, 0.45, c.z);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xb070ff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.position.set(c.x, 1.4, c.z); halo.scale.setScalar(2.4);
      this.group.add(flame, bowl, halo);
      lv.torches.push(new THREE.Vector3(c.x, 2.1, c.z));
    }
    // The guardian: an echo of a boss from another floor, tougher than a mini-boss.
    const floorBoss = g.boss?.type;
    const pool = BOSS_ORDER.filter((id) => id !== floorBoss);
    const id = pool[Math.floor(Math.random() * pool.length)];
    const d = BOSSES[id];
    const pos = lv.tileCenter(r.cx, r.cy);
    const e = g.spawnBossLike("mini", id, pos, { def: d, hpMul: 1.15, secret: true, name: `Echo of ${d.name}` });
    this.guardian = e;
    g.ui.toast(`The ${e.name} guards the vault.`);
  }

  // Reward for beating the guardian.
  reward(e) {
    const g = this.game, ch = g.char;
    ch.skillPoints += 3;
    g.dropItem(e.pos, null, makeLoot(Math.random, g.floor, "boss", "legendary", g.char.classId));
    g.ui.banner("Vault Guardian defeated!", "+3 skill points and a legendary item");
    g.fx.ring(e.pos, 5, 0xb070ff, 1);
    sfx.play("solved");
  }
}
