import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { SHARED, disposeObject } from "./dispose.js";
import { textures } from "./textures.js";

// Characters are simple stand-in shapes until a real model is listed in
// public/models/manifest.json (e.g. "player_samurai": "samurai.glb").
// GLBs are scaled to the stand-in's height and use clips named like idle / run / walk / attack.

const glbCache = {};
export async function loadModels() {
  let manifest;
  try { manifest = await (await fetch("models/manifest.json")).json(); } catch { return; }
  const loader = new GLTFLoader();
  await Promise.all(Object.entries(manifest.models || {}).map(async ([key, file]) => {
    try {
      glbCache[key] = await loader.loadAsync(`models/${file}`);
      // Clones share the GLB's geometry, so never free it when one enemy dies.
      glbCache[key].scene.traverse((o) => { if (o.geometry) SHARED.add(o.geometry); });
    }
    catch (e) { console.warn(`Model ${key} (${file}) failed to load, using stand-in`, e); }
  }));
}

const matCache = new Map();
function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, ...opts }));
  return matCache.get(k);
}
const box = (w, h, d, m) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
const sph = (r, m, seg = 10) => new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg - 2)), m);
const cyl = (rt, rb, h, m, seg = 10) => new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
const cone = (r, h, m, seg = 10) => new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), m);
const at = (mesh, x, y, z, rx = 0, ry = 0, rz = 0) => { mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); return mesh; };

// A basic humanoid ~1.8 tall facing +z. Returns { group, hand, offHand, head }.
function humanoid({ body, legs, skin = 0xd9b38c, robe = false, bulk = 1 }) {
  const g = new THREE.Group();
  if (robe) g.add(at(cone(0.55 * bulk, 1.1, mat(legs)), 0, 0.55, 0));
  else { g.add(at(box(0.22 * bulk, 0.8, 0.26, mat(legs)), -0.15 * bulk, 0.4, 0)); g.add(at(box(0.22 * bulk, 0.8, 0.26, mat(legs)), 0.15 * bulk, 0.4, 0)); }
  g.add(at(box(0.62 * bulk, 0.7, 0.36 * bulk, mat(body)), 0, 1.15, 0));
  const head = at(sph(0.2, mat(skin)), 0, 1.68, 0); g.add(head);
  const armM = mat(body);
  const hand = new THREE.Group(); hand.position.set(0.42 * bulk, 1.3, 0); g.add(hand);
  hand.add(at(box(0.16, 0.6, 0.16, armM), 0, -0.28, 0));
  const offHand = new THREE.Group(); offHand.position.set(-0.42 * bulk, 1.3, 0); g.add(offHand);
  offHand.add(at(box(0.16, 0.6, 0.16, armM), 0, -0.28, 0));
  return { group: g, hand, offHand, head };
}

const glow = (c, i = 1.6) => mat(c, { emissive: c, emissiveIntensity: i });

const BUILDERS = {
  player_samurai() {
    const h = humanoid({ body: 0xb8312f, legs: 0x1e1e26 });
    h.head.add(at(sph(0.09, mat(0x111111)), 0, 0.2, -0.05));
    h.hand.add(at(box(0.05, 1.3, 0.09, mat(0xe8e8f0, { metalness: 0.8, roughness: 0.25 })), 0, -0.55, 0.55, Math.PI / 2.4));
    h.group.add(at(box(0.66, 0.1, 0.4, mat(0xe8e2d0)), 0, 0.85, 0));
    return h;
  },
  player_mage() {
    const h = humanoid({ body: 0x4a3aa8, legs: 0x3a2c88, robe: true });
    h.head.add(at(cone(0.28, 0.6, mat(0x3a2c88)), 0, 0.32, 0, -0.15));
    h.hand.add(at(cyl(0.035, 0.035, 1.7, mat(0x5a3b22)), 0, -0.2, 0.25, 0.25));
    h.hand.add(at(sph(0.14, glow(0xa98bff, 2.2)), 0, 0.62, 0.45));
    return h;
  },
  player_knight() {
    const h = humanoid({ body: 0x5a6270, legs: 0x3c424c, skin: 0x6a7280, bulk: 1.25 });
    h.head.add(at(box(0.44, 0.46, 0.44, mat(0x7a8290, { metalness: 0.7, roughness: 0.35 })), 0, 0, 0));
    h.head.add(at(box(0.3, 0.05, 0.05, glow(0x6ad0ff, 1.2)), 0, 0.02, 0.23));
    h.offHand.add(at(box(0.12, 0.9, 0.7, mat(0x8a6a2a, { metalness: 0.5 })), -0.1, -0.35, 0.15));
    h.hand.add(at(box(0.12, 1.8, 0.24, mat(0xc0c8d8, { metalness: 0.85, roughness: 0.25 })), 0, -0.5, 0.8, Math.PI / 2.4));
    return h;
  },
  player_archer() {
    const h = humanoid({ body: 0x3f6b3a, legs: 0x4a3a28 });
    h.head.add(at(cone(0.26, 0.45, mat(0x2f5a2a)), 0, 0.12, -0.05));
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.035, 6, 16, Math.PI), mat(0x7a5530));
    h.offHand.add(at(bow, 0, -0.5, 0.35, 0, Math.PI / 2, Math.PI / 2));
    h.group.add(at(cyl(0.12, 0.12, 0.7, mat(0x5a3b22)), -0.15, 1.3, -0.25, 0.3));
    return h;
  },
  player_jester() {
    const h = humanoid({ body: 0x9a2a7a, legs: 0xffe14a });
    h.group.children[0].material = mat(0x9a2a7a);
    for (const [x, c] of [[-0.18, 0x9a2a7a], [0, 0xffe14a], [0.18, 0x9a2a7a]]) {
      const tip = at(cone(0.09, 0.45, mat(c)), x, 0.32, 0, 0, 0, -x * 3);
      tip.add(at(sph(0.06, glow(0xffe14a, 1)), 0, 0.25, 0));
      h.head.add(tip);
    }
    h.head.add(at(box(0.3, 0.06, 0.02, mat(0xffffff)), 0, -0.02, 0.2));
    h.hand.add(at(box(0.05, 0.45, 0.06, mat(0xdddddd, { metalness: 0.8 })), 0, -0.55, 0.2, Math.PI / 2.5));
    h.offHand.add(at(box(0.05, 0.45, 0.06, mat(0xdddddd, { metalness: 0.8 })), 0, -0.55, 0.2, Math.PI / 2.5));
    return h;
  },
  player_ranger() {
    const h = humanoid({ body: 0x5a4a2a, legs: 0x3a2e1c });
    h.head.add(at(cone(0.27, 0.42, mat(0x3f5a2a)), 0, 0.1, -0.06));
    h.group.add(at(box(0.7, 0.9, 0.06, mat(0x3f5a2a)), 0, 1.0, -0.22));
    for (const hand of [h.hand, h.offHand]) hand.add(at(box(0.05, 0.6, 0.08, mat(0xb8ffb0, { metalness: 0.6, emissive: 0x2a4a2a })), 0, -0.6, 0.3, Math.PI / 2.4));
    return h;
  },
  skeleton(c = 0xe6e0cf) {
    const g = new THREE.Group(); const bone = mat(c);
    g.add(at(box(0.1, 0.8, 0.1, bone), -0.14, 0.4, 0)); g.add(at(box(0.1, 0.8, 0.1, bone), 0.14, 0.4, 0));
    for (let i = 0; i < 4; i++) g.add(at(box(0.5 - i * 0.05, 0.06, 0.28, bone), 0, 0.95 + i * 0.14, 0));
    g.add(at(box(0.08, 0.6, 0.08, bone), 0, 1.15, -0.08));
    const head = at(sph(0.2, bone), 0, 1.62, 0); g.add(head);
    head.add(at(sph(0.05, glow(0xff3a2a, 2)), -0.07, 0.02, 0.17)); head.add(at(sph(0.05, glow(0xff3a2a, 2)), 0.07, 0.02, 0.17));
    const hand = new THREE.Group(); hand.position.set(0.32, 1.35, 0); g.add(hand);
    hand.add(at(box(0.08, 0.6, 0.08, bone), 0, -0.28, 0));
    hand.add(at(box(0.06, 0.9, 0.12, mat(0x7a6a5a, { metalness: 0.6 })), 0, -0.5, 0.45, Math.PI / 2.3));
    return { group: g, hand, head };
  },
  goblin(c = 0x5f9a3a) {
    const h = humanoid({ body: 0x6a4a2a, legs: 0x4a3a22, skin: c });
    h.head.scale.setScalar(1.5);
    h.head.add(at(cone(0.07, 0.3, mat(c)), -0.22, 0.05, 0, 0, 0, Math.PI / 2)); h.head.add(at(cone(0.07, 0.3, mat(c)), 0.22, 0.05, 0, 0, 0, -Math.PI / 2));
    h.head.add(at(sph(0.04, glow(0xffee55, 2)), -0.08, 0.04, 0.17)); h.head.add(at(sph(0.04, glow(0xffee55, 2)), 0.08, 0.04, 0.17));
    h.hand.add(at(cyl(0.05, 0.11, 0.7, mat(0x6a4a2a)), 0, -0.55, 0.3, Math.PI / 2.3));
    return h;
  },
  imp(c = 0xd8401c) {
    const g = new THREE.Group();
    const core = sph(0.42, mat(c, { emissive: 0xff5a00, emissiveIntensity: 0.6 }), 12); core.position.y = 0.7; g.add(core);
    core.add(at(cone(0.08, 0.3, mat(0x2a1a10)), -0.2, 0.38, 0, 0, 0, 0.4)); core.add(at(cone(0.08, 0.3, mat(0x2a1a10)), 0.2, 0.38, 0, 0, 0, -0.4));
    core.add(at(sph(0.07, glow(0xffee55, 2.5)), -0.14, 0.1, 0.36)); core.add(at(sph(0.07, glow(0xffee55, 2.5)), 0.14, 0.1, 0.36));
    core.add(at(box(0.5, 0.3, 0.03, mat(0x4a1a10)), -0.45, 0.1, -0.1, 0, 0.5, 0.4)); core.add(at(box(0.5, 0.3, 0.03, mat(0x4a1a10)), 0.45, 0.1, -0.1, 0, -0.5, -0.4));
    return { group: g, head: core, hand: null, core };
  },
  lich(c = 0x5b3d8a) {
    const g = new THREE.Group();
    g.add(at(cone(0.55, 1.5, mat(c)), 0, 0.85, 0));
    const head = at(sph(0.22, mat(0xd8d0bc)), 0, 1.75, 0); g.add(head);
    head.add(at(sph(0.05, glow(0x6aff8a, 3)), -0.08, 0.02, 0.18)); head.add(at(sph(0.05, glow(0x6aff8a, 3)), 0.08, 0.02, 0.18));
    head.add(at(cone(0.3, 0.4, mat(0x2a1a44)), 0, 0.08, -0.04));
    const hand = new THREE.Group(); hand.position.set(0.45, 1.3, 0); g.add(hand);
    hand.add(at(cyl(0.035, 0.035, 1.6, mat(0x2a2a2a)), 0, -0.1, 0.2, 0.2));
    hand.add(at(sph(0.13, glow(0x6aff8a, 2.5)), 0, 0.68, 0.35));
    return { group: g, hand, head };
  },
  wolf() {
    const g = new THREE.Group(); const fur = mat(0x8a8f98);
    g.add(at(box(0.5, 0.45, 1.1, fur), 0, 0.65, 0));
    const head = at(box(0.4, 0.38, 0.45, fur), 0, 0.85, 0.65); g.add(head);
    head.add(at(box(0.2, 0.16, 0.3, fur), 0, -0.06, 0.3));
    head.add(at(sph(0.04, glow(0x7affff, 2)), -0.1, 0.06, 0.23)); head.add(at(sph(0.04, glow(0x7affff, 2)), 0.1, 0.06, 0.23));
    head.add(at(cone(0.07, 0.18, fur), -0.12, 0.25, -0.05)); head.add(at(cone(0.07, 0.18, fur), 0.12, 0.25, -0.05));
    for (const [x, z] of [[-0.18, 0.4], [0.18, 0.4], [-0.18, -0.4], [0.18, -0.4]]) g.add(at(box(0.12, 0.45, 0.12, fur), x, 0.22, z));
    g.add(at(box(0.1, 0.1, 0.5, fur), 0, 0.8, -0.75, 0.5));
    return { group: g, head, hand: null };
  },
  trader() {
    const h = humanoid({ body: 0x6a4a30, legs: 0x4a3420, robe: true });
    h.head.add(at(cone(0.3, 0.5, mat(0x4a3420)), 0, 0.15, -0.05));
    h.group.add(at(box(0.6, 0.7, 0.4, mat(0x7a5a38)), 0, 1.2, -0.4));
    h.hand.add(at(box(0.18, 0.25, 0.18, glow(0xffb84a, 2.5)), 0, -0.65, 0.15));
    return h;
  },
};

BUILDERS.player_deathknight = (cape = 0x2a0a10, eye = 0x6ad8ff) => {
  const h = humanoid({ body: 0x1e2a3a, legs: 0x141c28, skin: 0x2a3444, bulk: 1.15 });
  const steel = mat(0x2e3a4c, { metalness: 0.8, roughness: 0.35 });
  h.head.add(at(box(0.42, 0.46, 0.42, steel), 0, 0, 0));
  h.head.add(at(cone(0.06, 0.3, steel, 5), -0.2, 0.28, 0, 0, 0, 0.5)); h.head.add(at(cone(0.06, 0.3, steel, 5), 0.2, 0.28, 0, 0, 0, -0.5));
  h.head.add(at(sph(0.045, glow(eye, 3)), -0.08, 0.02, 0.21)); h.head.add(at(sph(0.045, glow(eye, 3)), 0.08, 0.02, 0.21));
  h.group.add(at(box(0.8, 1.2, 0.05, mat(cape)), 0, 0.95, -0.26, 0.12));
  for (const x of [-0.42, 0.42]) h.group.add(at(sph(0.2, steel, 8), x, 1.48, 0));
  h.hand.add(at(box(0.1, 1.5, 0.2, mat(0x8ab8d8, { metalness: 0.7, emissive: eye, emissiveIntensity: 0.5 })), 0, -0.5, 0.65, Math.PI / 2.4));
  return h;
};
BUILDERS.ghoul = () => {
  const b = BUILDERS.skeleton(0x9aa8a0);
  b.head.children.forEach((c) => { c.material = glow(0x6ad8ff, 3); });
  return b;
};
BUILDERS.spider = (c = 0x2a2228, eye = 0xff3a2a) => {
  const g = new THREE.Group(); const m = mat(c);
  const body = at(sph(0.55, m, 10), 0, 0.6, -0.35); body.scale.set(1, 0.75, 1.2); g.add(body);
  const head = at(sph(0.32, m, 10), 0, 0.55, 0.4); g.add(head);
  for (let i = 0; i < 4; i++) head.add(at(sph(0.05, glow(eye, 2.5)), -0.15 + i * 0.1, 0.1, 0.28));
  for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
    const leg = new THREE.Group(); leg.position.set(side * 0.3, 0.6, 0.25 - i * 0.25); leg.rotation.y = side * (0.3 - i * 0.25);
    leg.add(at(box(0.7, 0.07, 0.07, m), side * 0.35, 0.15, 0, 0, 0, side * 0.5));
    leg.add(at(box(0.07, 0.7, 0.07, m), side * 0.7, -0.15, 0, 0, 0, side * -0.3));
    g.add(leg);
  }
  return { group: g, head, hand: null };
};
BUILDERS.boss_spiderqueen = () => {
  const b = BUILDERS.spider(0x3a2a40, 0xb06aff);
  b.group.add(at(sph(0.3, glow(0xb06aff, 0.8)), 0, 0.95, -0.55));
  crown(b.head, 0xb06aff);
  return b;
};
BUILDERS.boss_drake = () => {
  const g = new THREE.Group(); const scale = mat(0x5a2a1a, { roughness: 0.6 }); const belly = mat(0xb8743a);
  const body = at(sph(0.6, scale, 12), 0, 0.85, 0); body.scale.set(1, 0.85, 1.5); g.add(body);
  g.add(at(sph(0.42, belly, 10), 0, 0.7, 0.35));
  const neck = at(cyl(0.18, 0.28, 0.8, scale), 0, 1.3, 0.75, 0.7); g.add(neck);
  const head = at(box(0.42, 0.34, 0.6, scale), 0, 1.65, 1.15); g.add(head);
  head.add(at(box(0.3, 0.12, 0.35, scale), 0, -0.12, 0.4));
  head.add(at(sph(0.06, glow(0xffb020, 3)), -0.15, 0.08, 0.25)); head.add(at(sph(0.06, glow(0xffb020, 3)), 0.15, 0.08, 0.25));
  head.add(at(cone(0.06, 0.4, mat(0x2a1a10)), -0.14, 0.28, -0.15, -0.6)); head.add(at(cone(0.06, 0.4, mat(0x2a1a10)), 0.14, 0.28, -0.15, -0.6));
  head.add(at(sph(0.1, glow(0xff5a1a, 2.5)), 0, -0.15, 0.6));
  for (const s of [-1, 1]) {
    const wing = new THREE.Group(); wing.position.set(s * 0.45, 1.2, -0.1); wing.rotation.z = s * -0.5;
    wing.add(at(box(1.4, 0.05, 0.9, mat(0x3a1a12, { side: THREE.DoubleSide })), s * 0.7, 0, 0));
    g.add(wing);
  }
  for (const [x, z] of [[-0.35, 0.45], [0.35, 0.45], [-0.35, -0.5], [0.35, -0.5]]) g.add(at(cyl(0.12, 0.14, 0.6, scale), x, 0.3, z));
  g.add(at(cone(0.2, 1.4, scale), 0, 0.7, -1.4, -Math.PI / 2));
  return { group: g, head, hand: null };
};
BUILDERS.boss_colossus = () => {
  const g = new THREE.Group(); const rock = mat(0x4a4440, { roughness: 1 }); const lava = glow(0xff6a1a, 2.2);
  g.add(at(box(0.4, 0.9, 0.45, rock), -0.3, 0.45, 0)); g.add(at(box(0.4, 0.9, 0.45, rock), 0.3, 0.45, 0));
  const chest = at(box(1.2, 0.95, 0.7, rock), 0, 1.35, 0); g.add(chest);
  chest.add(at(box(0.5, 0.08, 0.02, lava), 0, 0.1, 0.36, 0, 0, 0.4)); chest.add(at(box(0.3, 0.08, 0.02, lava), 0.15, -0.2, 0.36, 0, 0, -0.5));
  const head = at(box(0.45, 0.4, 0.45, rock), 0, 2.0, 0.05); g.add(head);
  head.add(at(box(0.3, 0.07, 0.02, lava), 0, 0.03, 0.23));
  const hand = new THREE.Group(); hand.position.set(0.8, 1.7, 0); g.add(hand);
  hand.add(at(box(0.35, 1.0, 0.35, rock), 0, -0.45, 0)); hand.add(at(box(0.5, 0.45, 0.5, rock), 0, -1.05, 0));
  const offHand = new THREE.Group(); offHand.position.set(-0.8, 1.7, 0); g.add(offHand);
  offHand.add(at(box(0.35, 1.0, 0.35, rock), 0, -0.45, 0)); offHand.add(at(box(0.5, 0.45, 0.5, rock), 0, -1.05, 0));
  return { group: g, head, hand, offHand };
};
BUILDERS.boss_fallen = () => { const b = BUILDERS.player_deathknight(0x5a0a10, 0xff2a2a); crown(b.head, 0x8a8a90); return b; };

// Bosses reuse a base shape with bigger proportions and a crown or glow.
function crown(target, c = 0xffc23a) {
  const ring = new THREE.Group();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ring.add(at(cone(0.05, 0.18, glow(c, 0.8), 4), Math.cos(a) * 0.17, 0.24, Math.sin(a) * 0.17)); }
  target.add(ring);
}
BUILDERS.miniboss_brute = () => { const b = BUILDERS.skeleton(0xcfc5ae); b.group.scale.set(1.25, 1, 1.25); return b; };
BUILDERS.miniboss_warchief = () => { const b = BUILDERS.goblin(0x3f7a22); b.head.add(at(cone(0.3, 0.5, mat(0xb02020)), 0, 0.22, -0.05)); return b; };
BUILDERS.miniboss_matriarch = () => { const b = BUILDERS.imp(0xb02810); crown(b.head, 0xff6a2a); return b; };
BUILDERS.boss_warden = () => {
  const b = BUILDERS.player_knight();
  b.group.traverse((o) => { if (o.isMesh && o.material.emissive.getHex() === 0) o.material = mat(0x3a3e48, { metalness: 0.85, roughness: 0.4 }); });
  b.head.add(at(box(0.34, 0.07, 0.05, glow(0xff2a1a, 3)), 0, 0.02, 0.24));
  return b;
};
BUILDERS.boss_lichlord = () => { const b = BUILDERS.lich(0x3a2266); crown(b.head); return b; };
BUILDERS.boss_goblinking = () => { const b = BUILDERS.goblin(0x4f8a2a); crown(b.head); return b; };

// One character in the world.
export class Avatar {
  constructor(key, height, { golden = false } = {}) {
    this.root = new THREE.Group();
    this.height = height;
    this.swingT = 0; this.flashT = 0; this.time = Math.random() * 10;
    this.materials = [];
    const gltf = glbCache[key];
    if (gltf) this.useGlb(gltf);
    else {
      const built = BUILDERS[key] ? BUILDERS[key]() : BUILDERS.skeleton();
      this.parts = built;
      this.body = built.group;
      this.body.scale.multiplyScalar(height / 1.85);
      this.root.add(this.body);
    }
    // Give every avatar its own materials so hit flashes and gold paint don't leak to others.
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = o.material.clone();
      if (golden) {
        const glowy = o.material.emissiveIntensity > 1;
        o.material.color.set(glowy ? 0xffffff : 0xffc83a);
        o.material.metalness = 0.9; o.material.roughness = 0.25;
        o.material.emissive = new THREE.Color(0x6a4a00); o.material.emissiveIntensity = glowy ? 2.5 : 0.5;
      }
      this.materials.push({ m: o.material, e: o.material.emissive.clone(), ei: o.material.emissiveIntensity });
    });
    // Soft shadow on the ground under the character.
    const t = textures();
    const sh = new THREE.Mesh(t.shadowGeo, t.shadowMat);
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; sh.renderOrder = 1;
    sh.scale.setScalar(Math.max(1.1, height * 0.75));
    this.root.add(sh);
  }

  useGlb(gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    const bb = new THREE.Box3().setFromObject(model);
    const h = bb.max.y - bb.min.y || 1;
    model.scale.setScalar(this.height / h);
    model.position.y = -bb.min.y * (this.height / h);
    this.body = model; this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const find = (...names) => gltf.animations.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
    this.clips = { idle: find("idle", "stand"), run: find("run", "walk"), attack: find("attack", "slash", "punch", "hit") };
    this.actions = {};
    for (const [k, c] of Object.entries(this.clips)) if (c) this.actions[k] = this.mixer.clipAction(c);
    if (this.actions.attack) { this.actions.attack.setLoop(THREE.LoopOnce); this.actions.attack.clampWhenFinished = false; }
    this.current = null;
    this.play("idle");
  }

  play(name) {
    if (!this.actions || this.current === name || !this.actions[name]) return;
    const next = this.actions[name];
    next.reset().fadeIn(0.15).play();
    if (this.current && this.actions[this.current]) this.actions[this.current].fadeOut(0.15);
    this.current = name;
  }

  attack() {
    this.swingT = 0.28;
    if (this.actions?.attack) { this.actions.attack.reset().play(); }
  }

  flash(color = 0xffffff, t = 0.12) { this.flashT = t; this.flashColor = color; }

  update(dt, moving) {
    this.time += dt;
    if (this.mixer) {
      this.mixer.update(dt);
      if (this.swingT <= 0) this.play(moving ? "run" : "idle");
    } else if (this.body) {
      const bob = moving ? Math.abs(Math.sin(this.time * 11)) * 0.12 : Math.sin(this.time * 2.2) * 0.03;
      this.body.position.y = bob;
      this.body.rotation.z = moving ? Math.sin(this.time * 11) * 0.05 : 0;
      if (this.parts?.hand) this.parts.hand.rotation.x = this.swingT > 0 ? -2.2 * Math.sin((1 - this.swingT / 0.28) * Math.PI) : moving ? Math.sin(this.time * 11) * 0.5 : 0;
      if (this.parts?.offHand) this.parts.offHand.rotation.x = moving ? -Math.sin(this.time * 11) * 0.5 : 0;
    }
    if (this.swingT > 0) this.swingT -= dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const on = this.flashT > 0;
      for (const s of this.materials) {
        if (on) { s.m.emissive.set(this.flashColor); s.m.emissiveIntensity = 1.2; }
        else { s.m.emissive.copy(s.e); s.m.emissiveIntensity = s.ei; }
      }
    }
  }

  dispose() { this.mixer?.stopAllAction(); disposeObject(this.root); }
}
