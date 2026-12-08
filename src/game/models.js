import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { SHARED, disposeObject } from "./dispose.js";
import { textures } from "./textures.js";
import { MOVES, pickMove, movePhase, applyMove } from "./moves.js";
import { attackSound } from "./sfx.js";
import { mat, metal, cloth, leather, glow, twoSided, G, put, pivot, spot, bake, skirt, humanoid, sword, katana, shield, staff, crown, tatters, pauldron } from "./modelkit.js";

// Characters are built-in stand-in models until a real model is listed in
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

const PI = Math.PI;
const SKIN = mat(0xd8a982, { roughness: 0.7 });
const forward = (grip, a = 0.95) => { grip.rotation.x = a; return grip; }; // weapon tilted up and forward

// ======================= heroes =======================
const BUILDERS = {
  player_samurai() {
    const red = cloth(0xa8231f), dark = cloth(0x1c1a22), lacquer = mat(0x2a0e0c, { roughness: 0.35, metalness: 0.3 });
    const h = humanoid({ shirt: red, pants: dark, sleeves: red, forearms: cloth(0xe8e0d0), boots: leather(0x1a1410), gloves: leather(0x2a1a14) });
    put(h.torso, G.box(0.08, 0.3, 0.02), cloth(0xe8e0d0), [0, 0.42, 0.155], [-0.12, 0, 0]); // kimono collar
    put(h.torso, G.cyl(0.165, 0.165, 0.09, 16), cloth(0xe8e0d0), [0, 0.12, 0], [0, 0, 0], [1, 1, 0.78]); // obi
    put(h.torso, G.box(0.12, 0.08, 0.03), cloth(0xe8e0d0), [0.06, 0.1, 0.13]); // obi knot
    put(h.hips, skirt(0.17, 0.33, 0.62), twoSided(0x1c1a22, { roughness: 0.95 }), [0, -0.27, 0], [0, 0, 0], [1, 1, 0.85]); // hakama
    for (const s of [-1, 1]) {
      const sh = spot(h.torso, [s * 0.3, 0.52, 0]);
      for (let i = 0; i < 3; i++) put(sh, G.box(0.2, 0.06, 0.24), i % 2 ? red : lacquer, [s * 0.03, -0.02 - i * 0.065, 0], [0, 0, -s * 0.35]);
    }
    put(h.head, G.sph(0.162, 14, 10, 0), mat(0x14110f), [0, 0.22, -0.02], [0, 0, 0], [1, 0.85, 1]); // hair
    put(h.head, G.cyl(0.04, 0.03, 0.1, 8), mat(0x14110f), [0, 0.38, -0.06], [-0.4, 0, 0]); // topknot
    put(h.head, G.tor(0.158, 0.018, PI * 2, 4, 18), cloth(0xc8201a), [0, 0.24, 0], [PI / 2, 0, 0]); // headband
    put(h.head, G.box(0.04, 0.22, 0.01), cloth(0xc8201a), [0.03, 0.14, -0.17], [0.2, 0, 0.2]);
    katana(forward(h.grip));
    put(h.hips, G.cyl(0.03, 0.03, 0.8, 8), mat(0x1a1a22, { roughness: 0.4 }), [-0.2, 0.0, 0.05], [0.4, 0, 1.2]); // saya
    return h;
  },

  player_mage() {
    const robe = cloth(0x3a2c88), trim = metal(0xd8b04a, 0.4), inner = cloth(0x221a5a);
    const h = humanoid({ shirt: robe, pants: inner, sleeves: robe, forearms: robe, gloves: SKIN, noBoots: true });
    put(h.hips, skirt(0.17, 0.38, 0.92), twoSided(0x3a2c88, { roughness: 0.95 }), [0, -0.4, 0], [0, 0, 0], [1, 1, 0.9]);
    put(h.hips, G.tor(0.375, 0.025, PI * 2, 5, 22), trim, [0, -0.84, 0], [PI / 2, 0, 0], [1, 0.9, 1]);
    put(h.torso, G.box(0.06, 0.5, 0.02), trim, [0, 0.3, 0.165]);
    put(h.torso, G.cyl(0.17, 0.17, 0.06, 16), trim, [0, 0.12, 0], [0, 0, 0], [1, 1, 0.78]);
    for (const a of [h.hand, h.offHand]) put(a, G.cone(0.11, 0.24, 10), robe, [0, -0.48, 0], [PI, 0, 0]); // wide sleeves
    put(h.head, G.cyl(0.36, 0.36, 0.025, 20), robe, [0, 0.29, 0]); // hat brim
    put(h.head, G.cone(0.17, 0.32, 14), robe, [0, 0.45, -0.01]);
    put(h.head, G.cone(0.09, 0.26, 10), robe, [0.04, 0.7, -0.08], [-0.5, 0, -0.35]);
    put(h.head, G.tor(0.17, 0.02, PI * 2, 4, 16), trim, [0, 0.32, 0], [PI / 2, 0, 0]);
    put(h.head, G.cone(0.1, 0.18, 8), mat(0xd8d0c0), [0, 0.05, 0.1], [0.3, 0, 0], [1, 1, 0.6]); // beard
    h.grip.position.z += 0.06;
    staff(h.grip, { len: 1.8 });
    h.orbit = pivot(h.body, [0, 1.0, 0]);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(h.orbit, G.oct(0.045), glow(0xc8a8ff, 2.2), [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55]); }
    return h;
  },

  player_knight() {
    const steel = metal(0x9aa2b0, 0.3), darkSteel = metal(0x5a6270, 0.4), blue = cloth(0x2a4a9a);
    const h = humanoid({ bulk: 1.22, limb: 1.15, shirt: steel, pants: darkSteel, sleeves: steel, forearms: steel, gloves: darkSteel, boots: darkSteel, skin: darkSteel });
    put(h.torso, G.box(0.36, 0.5, 0.04), blue, [0, 0.2, 0.17]); // tabard
    put(h.torso, G.box(0.06, 0.28, 0.01), metal(0xe8c050, 0.3), [0, 0.28, 0.195]); put(h.torso, G.box(0.2, 0.06, 0.01), metal(0xe8c050, 0.3), [0, 0.34, 0.195]);
    put(h.hips, skirt(0.18, 0.27, 0.3, 12), darkSteel, [0, -0.1, 0], [0, 0, 0], [1, 1, 0.85]); // tassets
    for (const s of [-1, 1]) pauldron(spot(h.torso, [s * 0.33, 0.52, 0]), s, { r: 0.15, material: steel });
    // great helm
    put(h.head, G.cyl(0.17, 0.165, 0.32, 16), steel, [0, 0.2, 0]);
    put(h.head, G.hemi(0.17, 16), steel, [0, 0.36, 0]);
    put(h.head, G.box(0.24, 0.025, 0.02), glow(0x7ad0ff, 1.4), [0, 0.23, 0.165]);
    put(h.head, G.box(0.02, 0.18, 0.02), darkSteel, [0, 0.17, 0.168]);
    put(h.head, G.cap(0.035, 0.28, 6), cloth(0xc82020), [0, 0.5, -0.08], [-1.0, 0, 0]); // plume
    sword(forward(h.grip), { len: 1.15, width: 0.09 });
    h.offGrip.rotation.set(0, PI / 2, 0); h.offGrip.position.x -= 0.08;
    shield(h.offGrip, { w: 0.5, h: 0.72, face: cloth(0x2a4a9a), rim: steel, emblem: metal(0xe8c050, 0.3) });
    return h;
  },

  player_deathknight(cape = 0x2a0a10, eye = 0x6ad8ff) {
    const plate = metal(0x46546a, 0.32), trim = metal(0x9ac8e8, 0.3), capeM = twoSided(cape, { roughness: 0.95 });
    const h = humanoid({ bulk: 1.18, limb: 1.1, shirt: plate, pants: metal(0x1a222e, 0.45), sleeves: plate, forearms: plate, gloves: metal(0x141a22, 0.4), boots: metal(0x141a22, 0.4), skin: plate });
    put(h.torso, G.box(0.3, 0.06, 0.02), trim, [0, 0.4, 0.165]); put(h.torso, G.box(0.04, 0.32, 0.02), glow(eye, 1.2), [0, 0.28, 0.17]);
    put(h.hips, skirt(0.18, 0.27, 0.32, 12), metal(0x1a222e, 0.45), [0, -0.11, 0], [0, 0, 0], [1, 1, 0.85]);
    for (const s of [-1, 1]) pauldron(spot(h.torso, [s * 0.32, 0.53, 0]), s, { r: 0.15, material: plate, spikes: 3, spikeMat: metal(0xb8c8d8, 0.3) });
    tatters(h.torso, { y: 0.6, z: -0.17, w: 0.46, len: 1.15, n: 6, material: capeM });
    put(h.head, G.sph(0.17, 16, 12), plate, [0, 0.2, 0], [0, 0, 0], [1, 1.1, 1.05]);
    put(h.head, G.box(0.2, 0.03, 0.03), mat(0x05080c), [0, 0.2, 0.16]);
    put(h.head, G.sph(0.022, 8, 6), glow(eye, 3), [-0.05, 0.2, 0.165]); put(h.head, G.sph(0.022, 8, 6), glow(eye, 3), [0.05, 0.2, 0.165]);
    for (const s of [-1, 1]) { put(h.head, G.cone(0.04, 0.26, 7), metal(0xc8c0b0, 0.4), [s * 0.16, 0.34, -0.02], [0, 0, -s * 0.9]); put(h.head, G.cone(0.03, 0.16, 7), metal(0xc8c0b0, 0.4), [s * 0.27, 0.47, -0.02], [0, 0, -s * 0.2]); }
    sword(forward(h.grip), { len: 1.05, width: 0.1, blade: metal(0x8ab8d8, 0.25), guard: metal(0x2a3444, 0.3), glowEdge: glow(eye, 2.2) });
    return h;
  },

  player_archer() {
    const green = cloth(0x3f6b3a), leatherM = leather(0x6a4a2a), dark = leather(0x3a2a1c);
    const h = humanoid({ shirt: green, pants: cloth(0x4a3a28), sleeves: cloth(0x5a4a34), forearms: leatherM, gloves: leather(0x3a2a1c), boots: dark });
    put(h.torso, G.box(0.03, 0.55, 0.32), dark, [0, 0.32, 0], [0, 0, 0.7]); // strap
    put(h.torso, G.cyl(0.165, 0.165, 0.06, 16), dark, [0, 0.08, 0], [0, 0, 0], [1, 1, 0.78]);
    put(h.hips, skirt(0.17, 0.25, 0.32, 12), twoSided(0x3f6b3a, { roughness: 0.95 }), [0, -0.12, 0], [0, 0, 0], [1, 1, 0.85]);
    // hood + cloak
    put(h.head, G.sph(0.185, 16, 10, PI * 0.8, PI * 1.4, 0, PI * 0.66), twoSided(0x3f6b3a, { roughness: 0.95 }), [0, 0.2, -0.015]); // hood, open at the face
    put(h.head, G.cone(0.08, 0.22, 8), green, [0, 0.27, -0.2], [-1.2, 0, 0]);
    put(h.torso, G.box(0.42, 0.75, 0.02), cloth(0x2f5a2a), [0, 0.2, -0.18], [0.1, 0, 0]);
    // quiver
    const q = put(h.torso, G.cyl(0.07, 0.06, 0.48, 10), leatherM, [0.12, 0.42, -0.2], [0.25, 0, -0.35]);
    for (let i = 0; i < 4; i++) put(h.torso, G.cone(0.03, 0.09, 4), cloth(0xe8e0d0), [0.2 + i * 0.02, 0.72 + (i % 2) * 0.03, -0.27 + i * 0.015], [0.25, 0, -0.35]);
    // bow in the left hand
    const bowG = h.offGrip; bowG.position.z += 0.05;
    put(bowG, G.tor(0.6, 0.022, PI * 0.9, 5, 20), leather(0x7a5530), [0, 0.0, 0], [0, PI / 2, PI / 2 + PI * 0.05]);
    put(bowG, G.cyl(0.004, 0.004, 1.16, 3), mat(0xe8e0d0), [0, 0, -0.13], [0, 0, 0]);
    put(bowG, G.cyl(0.03, 0.03, 0.12, 8), leather(0x2a1a10), [0, 0, 0]);
    return h;
  },

  player_jester() {
    const purple = cloth(0x8a2280), gold = cloth(0xf0c030), white = mat(0xf0ece4, { roughness: 0.6 });
    const h = humanoid({ shirt: purple, pants: gold, sleeves: gold, forearms: purple, gloves: white, boots: leather(0x2a1a2a), skin: white });
    // harlequin: swap colours on one leg and add diamonds
    h.legs[0].traverse((o) => { if (o.isMesh && o.material === gold) o.material = purple; });
    for (const [x, y] of [[0, 0.3], [-0.1, 0.45], [0.1, 0.45], [0, 0.6]]) put(h.torso, G.oct(0.06), gold, [x, y - 0.1, 0.15], [0, 0, 0], [1, 1.3, 0.25]);
    put(h.torso, G.tor(0.16, 0.06, PI * 2, 8, 18), white, [0, 0.58, 0], [PI / 2, 0, 0], [1, 0.8, 1]); // ruff
    put(h.head, G.box(0.08, 0.02, 0.01), mat(0xc82040), [0, 0.12, 0.15], [0, 0, 0]); // smile
    put(h.head, G.cone(0.025, 0.06, 4), mat(0x1a1020), [-0.055, 0.25, 0.14], [0, 0, 0]); put(h.head, G.cone(0.025, 0.06, 4), mat(0x1a1020), [0.055, 0.25, 0.14]);
    put(h.head, G.sph(0.165, 14, 8, 0, PI * 2, 0, PI / 2), purple, [0, 0.24, 0]);
    const bell = metal(0xf0c030, 0.3);
    [[-1, purple], [0, gold], [1, purple]].forEach(([s, m]) => {
      const horn = spot(h.head, [s * 0.1, 0.32, 0], [0, 0, -s * 0.6]);
      put(horn, G.cone(0.07, 0.3, 10), m, [0, 0.13, 0]);
      put(horn, G.cone(0.05, 0.22, 10), m, [s * 0.08, 0.32, 0], [0, 0, -s * 1.3]);
      put(horn, G.sph(0.045, 10, 8), bell, [s * 0.2, 0.36, 0]);
    });
    for (const g of [h.grip, h.offGrip]) { forward(g); put(g, G.box(0.04, 0.32, 0.012), metal(0xe0e0e8, 0.25), [0, 0.16, 0]); put(g, G.box(0.1, 0.025, 0.03), bell, [0, 0, 0]); }
    return h;
  },

  player_ranger() {
    const brown = leather(0x5a4a2a), green = cloth(0x3a5228), fur = mat(0x8a7a60, { roughness: 1 });
    const h = humanoid({ shirt: brown, pants: cloth(0x3a2e1c), sleeves: cloth(0x4a5a34), forearms: leather(0x3a2a1a), gloves: leather(0x2a1e14), boots: leather(0x2a1e14) });
    put(h.torso, G.tor(0.2, 0.07, PI * 2, 6, 16), fur, [0, 0.56, 0], [PI / 2, 0, 0], [1, 0.8, 1]); // fur mantle
    put(h.torso, G.cyl(0.165, 0.165, 0.07, 16), leather(0x2a1e14), [0, 0.1, 0], [0, 0, 0], [1, 1, 0.78]);
    for (const x of [-0.12, 0.1]) put(h.torso, G.box(0.08, 0.1, 0.06), leather(0x6a5030), [x, 0.04, 0.13]);
    put(h.head, G.sph(0.185, 16, 10, PI * 0.8, PI * 1.4, 0, PI * 0.66), twoSided(0x3a5228, { roughness: 0.95 }), [0, 0.2, -0.015]);
    put(h.head, G.cone(0.08, 0.24, 8), green, [0, 0.25, -0.2], [-1.25, 0, 0]);
    put(h.torso, G.box(0.46, 0.85, 0.02), cloth(0x2f4520), [0, 0.15, -0.18], [0.1, 0, 0]);
    for (const g of [h.grip, h.offGrip]) {
      forward(g);
      put(g, G.cyl(0.022, 0.022, 0.16, 8), leather(0x2a1a10), [0, -0.02, 0]);
      const bl = metal(0xc8ffc0, 0.25);
      for (let i = 0; i < 4; i++) put(g, G.box(0.05, 0.16, 0.012), bl, [i * i * 0.008, 0.12 + i * 0.145, 0], [0, 0, -i * 0.12]);
    }
    return h;
  },

  // ======================= enemies =======================
  skeleton(c = 0xe6dccb, eye = 0xff3a2a, bulk = 1) {
    const bone = mat(c, { roughness: 0.6 });
    const h = humanoid({ bulk, limb: 0.55, shirt: bone, pants: bone, sleeves: bone, forearms: bone, gloves: bone, skin: bone, noTorso: true, noHead: true, noBoots: true, noPelvis: true, hunch: 0.12 });
    put(h.hips, G.tor(0.1, 0.035, PI * 2, 6, 12), bone, [0, 0, 0], [PI / 2, 0, 0], [1.3, 1, 1]); // pelvis
    for (const leg of h.legs) put(leg, G.box(0.1, 0.05, 0.2), bone, [0, -0.84, 0.05]);
    put(h.torso, G.cyl(0.03, 0.03, 0.62, 6), bone, [0, 0.3, -0.06]); // spine
    for (let i = 0; i < 5; i++) put(h.torso, G.tor(0.17 * bulk - i * 0.012, 0.018, PI * 1.6, 4, 14), bone, [0, 0.22 + i * 0.075, 0], [PI / 2, 0, PI * 0.7], [1, 0.75, 1]);
    put(h.torso, G.box(0.42 * bulk, 0.05, 0.08), bone, [0, 0.52, -0.02]); // collarbones
    put(h.head, G.sph(0.15, 14, 10), bone, [0, 0.21, 0], [0, 0, 0], [1, 1.05, 1.05]);
    put(h.head, G.box(0.17, 0.08, 0.13), bone, [0, 0.09, 0.05]); // jaw
    const sock = mat(0x0a0606, { roughness: 1 });
    for (const s of [-1, 1]) { put(h.head, G.sph(0.042, 8, 6), sock, [s * 0.055, 0.21, 0.12]); put(h.head, G.sph(0.022, 8, 6), glow(eye, 3), [s * 0.055, 0.21, 0.14]); }
    for (let i = 0; i < 5; i++) put(h.head, G.box(0.018, 0.03, 0.02), bone, [-0.05 + i * 0.025, 0.12, 0.13]);
    // rusty sword + battered round shield
    sword(forward(h.grip), { len: 0.7, width: 0.07, blade: metal(0x7a6a5a, 0.6), guard: metal(0x4a3a2a, 0.6) });
    h.offGrip.rotation.set(0, PI / 2, 0); h.offGrip.position.x -= 0.06;
    shield(h.offGrip, { w: 0.42, round: true, face: leather(0x5a3a22), rim: metal(0x6a5a4a, 0.6) });
    return h;
  },

  goblin(c = 0x5f9a3a, bulk = 1) {
    const skin = mat(c, { roughness: 0.75 });
    const h = humanoid({ bulk: 1.05 * bulk, legLen: 0.72, skin, shirt: skin, pants: leather(0x5a3a22), sleeves: skin, forearms: skin, gloves: skin, boots: skin, hunch: 0.35, headR: 0.17 });
    h.head.scale.multiplyScalar(1.2); h.head.position.y -= 0.05; h.head.position.z += 0.05;
    put(h.hips, G.box(0.3, 0.22, 0.04), leather(0x6a4a2a), [0, -0.12, 0.13]); // loincloth
    put(h.torso, G.box(0.04, 0.5, 0.3), leather(0x4a2a1a), [0, 0.3, 0], [0, 0, -0.6]); // strap
    for (const s of [-1, 1]) { put(h.head, G.cone(0.06, 0.32, 8), skin, [s * 0.2, 0.22, -0.02], [0, 0, -s * 1.3], [1, 1, 0.45]); put(h.head, G.sph(0.03, 8, 6), glow(0xffd23a, 2.4), [s * 0.06, 0.22, 0.145]); }
    put(h.head, G.cone(0.04, 0.12, 8), skin, [0, 0.17, 0.18], [1.2, 0, 0]); // nose
    for (const s of [-1, 1]) put(h.head, G.cone(0.015, 0.05, 5), mat(0xe8e0c8), [s * 0.05, 0.09, 0.14]);
    // spiked club
    forward(h.grip);
    put(h.grip, G.cyl(0.05, 0.1, 0.62, 8), leather(0x6a4a2a), [0, 0.3, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; put(h.grip, G.cone(0.025, 0.08, 5), metal(0x8a8a8a, 0.5), [Math.cos(a) * 0.1, 0.5 + (i % 2) * 0.08, Math.sin(a) * 0.1], [Math.sin(a) * 1.5, 0, -Math.cos(a) * 1.5]); }
    return h;
  },

  imp(c = 0xd8401c) {
    const skin = mat(c, { roughness: 0.6 }), wingM = twoSided(0x4a1a10, { roughness: 0.8 });
    const group = pivot(null), body = pivot(group);
    const core = put(body, G.sph(0.4, 18, 14), skin, [0, 0.75, 0], [0, 0, 0], [1, 1.05, 0.95]);
    put(body, G.sph(0.24, 14, 10), glow(0xff8a1a, 1.6), [0, 0.7, 0.2], [0, 0, 0], [1, 1, 0.5]); // glowing belly
    for (const s of [-1, 1]) {
      put(body, G.cone(0.07, 0.3, 8), mat(0x2a1a10, { roughness: 0.5 }), [s * 0.2, 1.17, 0], [0.2, 0, -s * 0.45]);
      put(body, G.sph(0.07, 10, 8), mat(0xfff2c0), [s * 0.13, 0.88, 0.32]); put(body, G.sph(0.035, 8, 6), glow(0xffd23a, 3), [s * 0.13, 0.88, 0.38]);
      put(body, G.cap(0.06, 0.22, 6), skin, [s * 0.16, 0.25, 0.05]);
      put(body, G.cap(0.05, 0.18, 6), skin, [s * 0.38, 0.62, 0.12], [0.6, 0, -s * 0.7]);
    }
    put(body, G.box(0.16, 0.03, 0.02), mat(0x1a0a06), [0, 0.68, 0.38], [0, 0, 0]); // grin
    const wings = [-1, 1].map((s) => {
      const w = pivot(body, [s * 0.22, 0.95, -0.2], [0, s * 0.3, 0]);
      put(w, G.shape([[0, 0], [0.55, 0.3], [0.75, 0.05], [0.6, -0.15], [0.45, -0.05], [0.3, -0.2], [0.15, -0.05]]), wingM, [0, 0, 0], [0, s > 0 ? 0 : PI, 0]);
      return w;
    });
    const tail = pivot(body, [0, 0.5, -0.32]);
    put(tail, G.cap(0.03, 0.4, 6), skin, [0, -0.05, -0.2], [1.3, 0, 0]); put(tail, G.cone(0.07, 0.12, 4), skin, [0, -0.1, -0.44], [-1.6, 0, 0]);
    return { group, body, head: core, hand: null, wings, tail, float: 0.18 };
  },

  lich(c = 0x4b2d7a, eye = 0x6aff8a) {
    const robe = twoSided(c, { roughness: 0.95 }), bone = mat(0xd8d0bc, { roughness: 0.6 }), darkRobe = cloth(0x1a1028);
    const h = humanoid({ shirt: robe, pants: robe, sleeves: robe, forearms: robe, gloves: bone, skin: bone, noBoots: true, noHead: true, hunch: 0.1 });
    for (const leg of h.legs) leg.clear();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2; put(h.hips, G.box(0.17, 0.85 - (i % 3) * 0.1, 0.02), robe, [Math.cos(a) * 0.3, -0.42, Math.sin(a) * 0.3], [0, -a + PI / 2, 0]); }
    put(h.hips, skirt(0.18, 0.36, 0.85), twoSided(0x1a1028, { roughness: 0.95 }), [0, -0.4, 0]);
    put(h.torso, G.box(0.08, 0.4, 0.02), metal(0x8a6a2a, 0.4), [0, 0.3, 0.155]);
    put(h.head, G.sph(0.15, 14, 10), bone, [0, 0.2, 0.02], [0, 0, 0], [0.95, 1.05, 1.05]);
    put(h.head, G.box(0.14, 0.06, 0.1), bone, [0, 0.09, 0.07]);
    for (const s of [-1, 1]) { put(h.head, G.sph(0.04, 8, 6), mat(0x050308), [s * 0.05, 0.21, 0.13]); put(h.head, G.sph(0.025, 8, 6), glow(eye, 3.5), [s * 0.05, 0.21, 0.15]); }
    put(h.head, G.sph(0.21, 16, 10, PI * 0.8, PI * 1.4, 0, PI * 0.68), twoSided(0x1a1028, { roughness: 0.95 }), [0, 0.2, -0.04], [-0.15, 0, 0]); // hood
    h.grip.position.z += 0.06;
    put(h.grip, G.cyl(0.025, 0.03, 1.7, 7), leather(0x2a2228), [0, 0.5, 0]);
    put(h.grip, G.sph(0.09, 10, 8), bone, [0, 1.38, 0]);
    put(h.grip, G.sph(0.13, 12, 10), glow(eye, 2.2), [0, 1.52, 0], [0, 0, 0], [0.8, 1.2, 0.8]);
    h.float = 0.22;
    return h;
  },

  spider(c = 0x2a2228, eye = 0xff3a2a, mark = 0xc8201a) {
    const shell = mat(c, { roughness: 0.4, metalness: 0.2 }), hair = mat(0x3a3038, { roughness: 1 });
    const group = pivot(null), body = pivot(group);
    put(body, G.sph(0.42, 16, 12), shell, [0, 0.55, -0.45], [0, 0, 0], [1, 0.82, 1.2]);
    put(body, G.oct(0.12), glow(mark, 0.8), [0, 0.88, -0.5], [0, 0, 0], [1, 0.25, 1.8]); // hourglass mark
    put(body, G.sph(0.25, 14, 10), hair, [0, 0.5, 0.08], [0, 0, 0], [1, 0.75, 1.1]);
    put(body, G.sph(0.16, 12, 10), shell, [0, 0.5, 0.33]);
    for (let i = 0; i < 6; i++) put(body, G.sph(i < 2 ? 0.04 : 0.025, 8, 6), glow(eye, 2.8), [-0.08 + (i % 3) * 0.08, 0.56 + Math.floor(i / 3) * 0.05 - (i < 2 ? 0 : 0.02), 0.46]);
    for (const s of [-1, 1]) put(body, G.cone(0.03, 0.14, 6), mat(0x1a0a0a), [s * 0.06, 0.4, 0.46], [2.6, 0, -s * 0.2]);
    const legs = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const leg = pivot(body, [s * 0.18, 0.55, 0.18 - i * 0.14], [0, s * (0.6 - i * 0.4), 0]);
      put(leg, G.cap(0.035, 0.42, 6), hair, [s * 0.24, 0.16, 0], [0, 0, -s * 1.0]);
      put(leg, G.cap(0.03, 0.55, 6), shell, [s * 0.6, -0.08, 0], [0, 0, s * 0.55]);
      leg.userData.phase = (i % 2 ? PI : 0) + (s > 0 ? PI : 0);
      leg.userData.base = leg.rotation.y;
      legs.push(leg);
    }
    return { group, body, head: body, hand: null, spiderLegs: legs };
  },

  wolf(fur = 0x6a6e78, eye = 0x7affff) {
    const f = mat(fur, { roughness: 1 }), dark = mat(0x3a3e46, { roughness: 1 });
    const group = pivot(null), body = pivot(group);
    put(body, G.cap(0.24, 0.6, 12), f, [0, 0.68, -0.05], [PI / 2, 0, 0], [1, 1, 1.05]);
    put(body, G.sph(0.28, 14, 10), f, [0, 0.74, 0.28], [0, 0, 0], [1, 1.05, 1]); // chest
    put(body, G.sph(0.2, 12, 8), dark, [0, 0.86, 0.05], [0, 0, 0], [1, 0.55, 1.8]); // back fur
    const head = pivot(body, [0, 0.92, 0.5]);
    put(head, G.sph(0.17, 14, 10), f, [0, 0, 0], [0, 0, 0], [1, 0.95, 1.05]);
    put(head, G.box(0.13, 0.11, 0.24), f, [0, -0.05, 0.18]);
    put(head, G.sph(0.035, 8, 6), mat(0x111111), [0, -0.02, 0.3]);
    for (const s of [-1, 1]) { put(head, G.cone(0.06, 0.16, 6), f, [s * 0.09, 0.15, -0.04], [-0.2, 0, -s * 0.2]); put(head, G.sph(0.025, 8, 6), glow(eye, 2.6), [s * 0.07, 0.04, 0.13]); }
    const legs = [[-1, 0.3], [1, 0.3], [-1, -0.38], [1, -0.38]].map(([s, z], i) => {
      const leg = pivot(body, [s * 0.14, 0.6, z]);
      put(leg, G.cap(0.065, 0.25, 6), f, [0, -0.18, 0]); put(leg, G.cap(0.05, 0.25, 6), dark, [0, -0.43, 0.03]);
      leg.userData.phase = (i === 0 || i === 3) ? 0 : PI;
      return leg;
    });
    const tail = pivot(body, [0, 0.78, -0.5]);
    put(tail, G.cap(0.07, 0.4, 8), f, [0, -0.08, -0.22], [1.0, 0, 0]);
    return { group, body, head, hand: head, legs, tail, stride: 13 };
  },

  trader() {
    const robe = cloth(0x6a4a30);
    const h = humanoid({ shirt: robe, pants: cloth(0x4a3420), sleeves: robe, forearms: robe, hunch: 0.25 });
    put(h.hips, skirt(0.17, 0.34, 0.78), twoSided(0x6a4a30, { roughness: 0.95 }), [0, -0.36, 0], [0, 0, 0], [1, 1, 0.9]);
    put(h.head, G.sph(0.19, 16, 10, PI * 0.8, PI * 1.4, 0, PI * 0.66), twoSided(0x4a3420, { roughness: 0.95 }), [0, 0.2, -0.02]);
    put(h.head, G.cone(0.1, 0.2, 8), mat(0xc8c0b0), [0, 0.04, 0.1], [0.3, 0, 0], [1, 1, 0.6]); // beard
    // huge backpack
    put(h.torso, G.box(0.55, 0.7, 0.38), leather(0x7a5a38), [0, 0.45, -0.36]);
    put(h.torso, G.cyl(0.13, 0.13, 0.6, 12), cloth(0x8a3a2a), [0, 0.86, -0.36], [0, 0, PI / 2]); // bedroll
    put(h.torso, G.cyl(0.1, 0.12, 0.2, 10), mat(0x6a6a7a, { metalness: 0.6 }), [0.32, 0.4, -0.36]); // pot
    put(h.torso, G.sph(0.08, 10, 8), mat(0x3a7a4a), [-0.32, 0.3, -0.36]); // bottle
    // lantern on a stick
    forward(h.grip); h.grip.rotation.x = 0.5;
    put(h.grip, G.cyl(0.02, 0.02, 0.8, 6), leather(0x5a3b22), [0, 0.35, 0]);
    put(h.grip, G.box(0.13, 0.17, 0.13), glow(0xffb84a, 2.6), [0, 0.7, 0.1]);
    put(h.grip, G.cone(0.1, 0.08, 4), metal(0x3a3a3a), [0, 0.82, 0.1], [0, PI / 4, 0]);
    return h;
  },
};

BUILDERS.ghoul = () => {
  const b = BUILDERS.skeleton(0x9aa8a0, 0x6ad8ff);
  tatters(b.torso, { y: 0.55, z: -0.1, w: 0.34, len: 0.6, n: 4, material: twoSided(0x2a3a3a) });
  return b;
};

// ======================= mini-bosses =======================
BUILDERS.miniboss_brute = () => {
  const b = BUILDERS.skeleton(0xcfc5ae, 0xff5a1a, 1.35);
  const armor = metal(0x5a4a3a, 0.6);
  for (const s of [-1, 1]) pauldron(spot(b.torso, [s * 0.36, 0.53, 0]), s, { r: 0.15, material: armor, spikes: 2 });
  put(b.head, G.cyl(0.16, 0.17, 0.12, 14), armor, [0, 0.3, 0]);
  return b;
};
BUILDERS.miniboss_warchief = () => {
  const b = BUILDERS.goblin(0x3f7a22, 1.15);
  for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; put(b.head, G.cone(0.03, 0.3, 4), cloth([0xc82020, 0xf0c030, 0xe8e0d0][i % 3]), [Math.sin(a) * 0.15, 0.38, -0.08], [-0.3, 0, -a * 0.8], [1, 1, 0.3]); }
  put(b.torso, G.box(0.5, 0.6, 0.02), twoSided(0x8a1a1a), [0, 0.2, -0.2], [0.15, 0, 0]);
  return b;
};
BUILDERS.miniboss_matriarch = () => {
  const b = BUILDERS.imp(0xb02810);
  crown(b.body, [0, 1.12, 0], 0.17, 0xff8a2a);
  return b;
};

// ======================= bosses =======================
BUILDERS.boss_warden = () => {
  const iron = metal(0x3a3e48, 0.45), ironLight = metal(0x6a7080, 0.35);
  const h = humanoid({ bulk: 1.4, limb: 1.25, shirt: iron, pants: iron, sleeves: iron, forearms: ironLight, gloves: iron, boots: iron, skin: iron });
  put(h.hips, skirt(0.2, 0.32, 0.4, 12), iron, [0, -0.14, 0], [0, 0, 0], [1, 1, 0.85]);
  for (const s of [-1, 1]) pauldron(spot(h.torso, [s * 0.38, 0.53, 0]), s, { r: 0.19, material: ironLight, spikes: 2, spikeMat: iron });
  put(h.torso, G.box(0.34, 0.08, 0.04), metal(0x8a2a1a, 0.4), [0, 0.3, 0.19]);
  put(h.head, G.cyl(0.18, 0.17, 0.34, 16), iron, [0, 0.2, 0]); put(h.head, G.hemi(0.18, 16), iron, [0, 0.37, 0]);
  put(h.head, G.box(0.26, 0.03, 0.02), glow(0xff2a1a, 3), [0, 0.22, 0.175]);
  for (const s of [-1, 1]) put(h.head, G.cone(0.05, 0.4, 8), metal(0xc8b8a0, 0.4), [s * 0.2, 0.42, 0], [0, 0, -s * 0.7]);
  // huge maul
  forward(h.grip);
  put(h.grip, G.cyl(0.035, 0.035, 1.2, 8), leather(0x2a1a10), [0, 0.35, 0]);
  put(h.grip, G.box(0.42, 0.26, 0.26), iron, [0, 1.0, 0]);
  for (const s of [-1, 1]) put(h.grip, G.cone(0.08, 0.16, 6), ironLight, [s * 0.28, 1.0, 0], [0, 0, -s * PI / 2]);
  return h;
};

BUILDERS.boss_goblinking = () => {
  const b = BUILDERS.goblin(0x4f8a2a, 1.3);
  put(b.torso, G.sph(0.3, 16, 12), mat(0x4f8a2a), [0, 0.2, 0.08], [0, 0, 0], [1, 1, 0.9]); // big belly
  crown(b.head, [0, 0.3, 0], 0.13);
  put(b.torso, G.tor(0.22, 0.07, PI * 2, 6, 16), mat(0xe8e0d0, { roughness: 1 }), [0, 0.55, 0], [PI / 2, 0, 0]); // fur collar
  put(b.torso, G.box(0.6, 0.8, 0.02), twoSided(0x8a1a2a), [0, 0.15, -0.24], [0.12, 0, 0]); // cape
  b.grip.clear();
  put(b.grip, G.cyl(0.03, 0.03, 0.5, 8), leather(0x3a2414), [0, 0.15, 0]);
  put(b.grip, G.box(0.06, 0.6, 0.32), metal(0x8a8a90, 0.4), [0, 0.65, 0.12]); // cleaver
  return b;
};

BUILDERS.boss_lichlord = () => {
  const b = BUILDERS.lich(0x2a1650, 0x6aff8a);
  crown(b.head, [0, 0.34, 0.02], 0.14, 0xc8ff8a);
  b.orbit = pivot(b.body, [0, 1.3, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    put(b.orbit, G.sph(0.1, 10, 8), mat(0xd8d0bc), [Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75]);
    put(b.orbit, G.sph(0.03, 6, 4), glow(0x6aff8a, 3), [Math.cos(a) * 0.82, 0.01, Math.sin(a) * 0.82]);
  }
  return b;
};

BUILDERS.boss_fallen = () => {
  const b = BUILDERS.player_deathknight(0x5a0a10, 0xff2a2a);
  crown(b.head, [0, 0.38, 0], 0.15, 0x9a9aa0);
  return b;
};

BUILDERS.boss_spiderqueen = () => {
  const b = BUILDERS.spider(0x3a2a40, 0xd88aff, 0xb06aff);
  for (let i = 0; i < 3; i++) put(b.body, G.sph(0.08, 10, 8), glow(0xb06aff, 1.4), [-0.2 + i * 0.2, 0.75 - (i % 2) * 0.05, -0.85]);
  crown(b.body, [0, 0.66, 0.33], 0.12, 0xc8a0ff);
  return b;
};

BUILDERS.boss_drake = () => {
  const scale = mat(0x6a2a1a, { roughness: 0.55 }), belly = mat(0xc8844a, { roughness: 0.7 }), horn = mat(0x2a1a10, { roughness: 0.5 });
  const wingM = twoSided(0x4a1a12, { roughness: 0.85 });
  const group = pivot(null), body = pivot(group);
  put(body, G.sph(0.55, 18, 14), scale, [0, 0.95, 0], [0, 0, 0], [1, 0.9, 1.45]);
  put(body, G.sph(0.42, 16, 12), belly, [0, 0.82, 0.18], [0, 0, 0], [1, 0.8, 1.3]);
  for (let i = 0; i < 7; i++) put(body, G.cone(0.07, 0.22 - i * 0.015, 5), horn, [0, 1.42 - i * 0.03, 0.45 - i * 0.17], [-0.4, 0, 0]); // back spikes
  const neck = pivot(body, [0, 1.15, 0.6], [-0.6, 0, 0]);
  for (let i = 0; i < 4; i++) put(neck, G.sph(0.22 - i * 0.02, 12, 10), scale, [0, i * 0.17, 0]);
  const head = pivot(neck, [0, 0.72, 0.05], [0.9, 0, 0]);
  put(head, G.sph(0.22, 14, 10), scale, [0, 0, 0.08], [0, 0, 0], [0.85, 0.75, 1.1]);
  put(head, G.cyl(0.1, 0.16, 0.42, 10), scale, [0, -0.02, 0.42], [PI / 2, 0, 0], [1.1, 1, 0.7]); // snout
  put(head, G.sph(0.08, 8, 6), scale, [0, 0.11, 0.1], [0, 0, 0], [1.6, 0.6, 1.2]); // brow ridge
  for (const s of [-1, 1]) {
    put(head, G.cone(0.06, 0.45, 7), horn, [s * 0.13, 0.17, -0.12], [-1.1, 0, s * 0.25]);
    put(head, G.sph(0.045, 8, 6), glow(0xffb020, 3.5), [s * 0.15, 0.06, 0.22]);
    put(head, G.sph(0.03, 6, 4), glow(0xff5a1a, 2), [s * 0.08, 0.02, 0.64]); // nostril glow
  }
  const jaw = pivot(head, [0, -0.12, 0.05]);
  put(jaw, G.box(0.26, 0.08, 0.5), belly, [0, -0.02, 0.32]);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) put(jaw, G.cone(0.018, 0.06, 4), mat(0xf0e8d0), [s * 0.1, 0.04, 0.2 + i * 0.1]);
  const wings = [-1, 1].map((s) => {
    const w = pivot(body, [s * 0.35, 1.3, 0.1], [0, 0, 0]);
    put(w, G.cyl(0.04, 0.03, 1.2, 6), scale, [s * 0.55, 0.25, 0], [0, 0, -s * 1.15]);
    put(w, G.cyl(0.03, 0.02, 1.0, 6), scale, [s * 1.35, 0.2, -0.3], [0.5, 0, s * 1.6]);
    const pts = [[0, 0], [1.1, 0.5], [1.9, 0.25], [1.6, -0.2], [1.25, -0.05], [0.95, -0.4], [0.6, -0.15], [0.3, -0.45]];
    put(w, G.shape(pts.map(([x, y]) => [x * s, y])), wingM, [0, 0.15, 0], [PI / 2 - 0.25, 0, 0]);
    return w;
  });
  const legs = [[-1, 0.4], [1, 0.4], [-1, -0.45], [1, -0.45]].map(([s, z], i) => {
    const leg = pivot(body, [s * 0.38, 0.75, z]);
    put(leg, G.cap(0.13, 0.3, 8), scale, [0, -0.2, 0]);
    put(leg, G.cap(0.1, 0.25, 8), scale, [0, -0.5, 0.05]);
    for (let k = -1; k <= 1; k++) put(leg, G.cone(0.03, 0.1, 4), horn, [k * 0.06, -0.72, 0.15], [PI / 2, 0, 0]);
    leg.userData.phase = (i === 0 || i === 3) ? 0 : PI;
    return leg;
  });
  const tail = pivot(body, [0, 0.9, -0.75]);
  for (let i = 0; i < 6; i++) put(tail, G.sph(0.2 - i * 0.028, 10, 8), scale, [0, -i * 0.05, -i * 0.25]);
  put(tail, G.cone(0.12, 0.3, 4), horn, [0, -0.32, -1.55], [-PI / 2, 0, 0], [1, 1, 0.3]);
  return { group, body, head, jaw, hand: head, wings, legs, tail, stride: 9, wingFlap: 0.35 };
};

BUILDERS.boss_colossus = () => {
  const rock = mat(0x5a524c, { roughness: 1 }), rock2 = mat(0x4a4440, { roughness: 1 }), lava = glow(0xff6a1a, 2.6);
  const h = humanoid({ bulk: 1.5, limb: 1.6, noTorso: true, noHead: true, noBoots: true, noPelvis: true, pants: rock2, sleeves: rock, forearms: rock2, gloves: rock, skin: rock });
  put(h.hips, G.dode(0.26), rock2, [0, 0.02, 0]);
  for (const leg of h.legs) { put(leg, G.dode(0.16), rock, [0, -0.42, 0]); put(leg, G.box(0.26, 0.14, 0.32), rock2, [0, -0.82, 0.04]); }
  put(h.torso, G.dode(0.38), rock, [0, 0.38, 0], [0.3, 0.2, 0], [1.15, 1, 0.85]);
  put(h.torso, G.ico(0.15, 1), lava, [0, 0.36, 0.25]); // molten core
  for (const [x, y, z, r] of [[-0.25, 0.55, 0.05, 0.18], [0.27, 0.52, 0.02, 0.2], [0.1, 0.12, 0.18, 0.12], [-0.12, 0.2, -0.2, 0.14]]) put(h.torso, G.dode(r), rock2, [x, y, z], [x * 3, y * 2, z]);
  for (const [x, y, rz] of [[-0.18, 0.3, 0.6], [0.2, 0.45, -0.4], [0.05, 0.62, 1.2]]) put(h.torso, G.box(0.18, 0.025, 0.02), lava, [x, y, 0.3], [0, 0, rz]);
  for (const a of [h.hand, h.offHand]) { put(a, G.dode(0.2), rock, [0, -0.05, 0]); put(a, G.dode(0.22), rock2, [0, -0.62, 0.04]); }
  put(h.head, G.box(0.26, 0.22, 0.24), rock, [0, 0.1, 0.06], [0.1, 0, 0]);
  put(h.head, G.box(0.2, 0.035, 0.02), lava, [0, 0.12, 0.185]);
  h.head.position.y -= 0.06;
  return h;
};

// ======================= new common enemies =======================
// Husk Archer: a hooded, withered corpse with a longbow.
BUILDERS.archer = () => {
  const b = BUILDERS.skeleton(0x8a7a5a, 0xffd070);
  b.grip.clear(); b.offGrip.clear();
  const cloak = twoSided(0x3a3226, { roughness: 1 });
  put(b.head, G.sph(0.2, 16, 10, PI * 0.8, PI * 1.4, 0, PI * 0.68), cloak, [0, 0.21, -0.02], [-0.15, 0, 0]); // hood
  tatters(b.torso, { y: 0.55, z: -0.12, w: 0.36, len: 0.75, n: 5, material: cloak });
  put(b.torso, G.cyl(0.07, 0.06, 0.5, 8), leather(0x5a3a22), [0.12, 0.45, -0.17], [0.3, 0, -0.3]); // quiver
  for (let i = 0; i < 3; i++) put(b.torso, G.cyl(0.008, 0.008, 0.18, 4), mat(0xe8e0d0), [0.08 + i * 0.03, 0.75, -0.24], [0.3, 0, -0.3]);
  const bowG = b.offGrip; bowG.rotation.set(0, 0, 0);
  put(bowG, G.tor(0.55, 0.02, PI * 0.9, 5, 20), leather(0x4a3420), [0, 0, 0], [0, PI / 2, PI / 2 + PI * 0.05]);
  put(bowG, G.cyl(0.004, 0.004, 1.06, 3), mat(0xe8e0d0), [0, 0, -0.12]);
  return b;
};

// Chained Ogre: a hulking grey brute dragging a chain and a stone club.
BUILDERS.ogre = () => {
  const skin = mat(0x7a7468, { roughness: 0.8 }), iron = metal(0x4a4a50, 0.55);
  const h = humanoid({ bulk: 1.55, limb: 1.45, legLen: 0.85, skin, shirt: skin, pants: leather(0x4a3a2a), sleeves: skin, forearms: skin, gloves: skin, boots: skin, hunch: 0.3, headR: 0.15 });
  put(h.torso, G.sph(0.34, 16, 12), skin, [0, 0.22, 0.08], [0, 0, 0], [1.1, 1, 0.9]); // gut
  put(h.hips, G.box(0.44, 0.26, 0.05), leather(0x5a4030), [0, -0.12, 0.2]);
  put(h.head, G.box(0.24, 0.07, 0.08), skin, [0, 0.27, 0.11]); // heavy brow
  for (const s of [-1, 1]) {
    put(h.head, G.sph(0.025, 8, 6), glow(0xff8a2a, 2.4), [s * 0.06, 0.22, 0.15]);
    put(h.head, G.cone(0.025, 0.09, 5), mat(0xe8e0c8), [s * 0.07, 0.07, 0.13], [0, 0, 0]); // tusks
    put(h.offHand, G.tor(0.09, 0.025, PI * 2, 5, 12), iron, [0, -0.6, 0], [PI / 2, 0, 0]); // shackle
  }
  for (let i = 0; i < 6; i++) put(h.offHand, G.tor(0.05, 0.015, PI * 2, 4, 8), iron, [0, -0.72 - i * 0.08, 0], [0, i % 2 ? PI / 2 : 0, 0]); // dangling chain
  forward(h.grip);
  put(h.grip, G.cyl(0.05, 0.06, 0.9, 8), leather(0x4a3420), [0, 0.35, 0]);
  put(h.grip, G.dode(0.22), mat(0x6a645c, { roughness: 1 }), [0, 0.9, 0]);
  return h;
};

// Shadow Stalker: thin, dark and long-armed with glowing violet eyes and claws.
BUILDERS.stalker = () => {
  const shade = mat(0x1a1424, { roughness: 0.9 }), wisp = twoSided(0x2a1a3a, { roughness: 1 });
  const h = humanoid({ bulk: 0.8, limb: 0.75, skin: shade, shirt: shade, pants: shade, sleeves: shade, forearms: shade, gloves: shade, boots: shade, noBoots: true, hunch: 0.3, headR: 0.13 });
  for (const s of [-1, 1]) put(h.head, G.sph(0.03, 8, 6), glow(0xc070ff, 3.5), [s * 0.05, 0.19, 0.12], [0, 0, 0], [1.4, 0.7, 1]);
  put(h.head, G.cone(0.14, 0.35, 10), wisp, [0, 0.3, -0.06], [-0.6, 0, 0]); // swept-back shadow
  tatters(h.torso, { y: 0.5, z: -0.12, w: 0.3, len: 0.9, n: 5, material: wisp, sway: 0.14 });
  for (const hand of [h.grip, h.offGrip]) for (let i = 0; i < 3; i++) put(hand, G.cone(0.02, 0.26, 5), glow(0x8a40d0, 1.2), [-0.04 + i * 0.04, 0.12, 0.04], [0.5, 0, 0]);
  return h;
};

// ======================= new bosses =======================
// Ugrath the Gaoler: a rusted jailer giant with a hook-and-chain.
BUILDERS.boss_gaoler = () => {
  const rust = metal(0x6a3a22, 0.55), iron = metal(0x3a3a40, 0.5), skin = mat(0x8a6a5a, { roughness: 0.8 });
  const h = humanoid({ bulk: 1.5, limb: 1.4, skin, shirt: leather(0x3a2a1e), pants: leather(0x2a1e16), sleeves: skin, forearms: rust, gloves: iron, boots: iron, hunch: 0.15 });
  put(h.torso, G.box(0.5, 0.5, 0.04), rust, [0, 0.25, 0.2]); // apron of plates
  for (const s of [-1, 1]) pauldron(spot(h.torso, [s * 0.38, 0.53, 0]), s, { r: 0.18, material: rust, spikes: 1, spikeMat: iron });
  for (let i = 0; i < 10; i++) { const a = -0.6 + i * 0.13; put(h.torso, G.tor(0.05, 0.016, PI * 2, 4, 8), iron, [Math.sin(a) * 0.32, 0.55 - Math.abs(a) * 0.5, 0.2 + Math.cos(a) * 0.02], [0, i % 2 ? PI / 2 : 0, 0]); } // chain sash
  put(h.head, G.box(0.3, 0.36, 0.3), iron, [0, 0.2, 0]); // bucket helm
  put(h.head, G.box(0.22, 0.03, 0.02), glow(0xffa030, 3), [0, 0.22, 0.155]);
  for (let i = 0; i < 4; i++) put(h.head, G.box(0.02, 0.2, 0.02), iron, [-0.09 + i * 0.06, 0.12, 0.16]); // grille
  put(h.torso, G.box(0.06, 0.1, 0.04), metal(0xc8a050, 0.3), [0.18, 0.12, 0.23]); // key ring
  forward(h.grip);
  for (let i = 0; i < 7; i++) put(h.grip, G.tor(0.05, 0.015, PI * 2, 4, 8), iron, [0, 0.05 + i * 0.09, 0], [0, i % 2 ? PI / 2 : 0, 0]);
  put(h.grip, G.tor(0.18, 0.04, PI * 1.3, 6, 14), metal(0x9a9aa0, 0.3), [0, 0.85, 0.12], [0, PI / 2, 0]); // hook
  put(h.grip, G.cone(0.05, 0.16, 6), metal(0x9a9aa0, 0.3), [0, 0.72, 0.28], [PI, 0, 0]);
  return h;
};

// The Plague Mother: a bloated, robed horror dripping with toxic glow.
BUILDERS.boss_plaguemother = () => {
  const b = BUILDERS.lich(0x3a4a22, 0xb8ff3a);
  const flesh = mat(0x7a8a5a, { roughness: 0.6 }), tox = glow(0x9aff3a, 1.8);
  put(b.torso, G.sph(0.36, 18, 14), flesh, [0, 0.15, 0.1], [0, 0, 0], [1.1, 1, 1]); // swollen belly
  for (const [x, y, z, r] of [[0.15, 0.25, 0.4, 0.07], [-0.18, 0.05, 0.38, 0.06], [0.05, -0.05, 0.44, 0.05], [-0.1, 0.32, 0.36, 0.045]]) put(b.torso, G.sph(r, 10, 8), tox, [x, y, z]); // pustules
  for (let i = 0; i < 5; i++) { const a = (i / 5) * PI * 2; put(b.torso, G.sph(0.09, 10, 8), mat(0x5a6a3a), [Math.cos(a) * 0.3, 0.62, Math.sin(a) * 0.25 - 0.05]); } // fleshy collar
  crown(b.head, [0, 0.36, 0.02], 0.13, 0x9aff3a);
  b.orbit = pivot(b.body, [0, 1.25, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; put(b.orbit, G.sph(0.06, 8, 6), tox, [Math.cos(a) * 0.7, Math.sin(a * 2) * 0.1, Math.sin(a) * 0.7]); } // flies
  return b;
};

// Kael the Frost Revenant: an icy death knight crowned with frozen spikes.
BUILDERS.boss_revenant = () => {
  const b = BUILDERS.player_deathknight(0x1a3a5a, 0x8ae8ff);
  const ice = mat(0xb8e8ff, { roughness: 0.15, metalness: 0.1, emissive: 0x2a6a8a, emissiveIntensity: 0.6 });
  for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; put(b.head, G.cone(0.035, 0.28 - Math.abs(a) * 0.1, 5), ice, [Math.sin(a) * 0.16, 0.4, -Math.cos(a) * 0.05], [-0.2, 0, -a * 0.6]); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(b.torso, G.cone(0.04, 0.22 - i * 0.04, 5), ice, [s * (0.3 + i * 0.05), 0.65, -0.05 + i * 0.05], [0, 0, -s * (0.5 + i * 0.3)]); // shoulder ice
  b.orbit = pivot(b.body, [0, 1.0, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(b.orbit, G.oct(0.07), glow(0x9ae8ff, 2.4), [Math.cos(a) * 0.65, 0, Math.sin(a) * 0.65]); }
  return b;
};

// ======================= item summons =======================
BUILDERS.bonehound = () => {
  const b = BUILDERS.wolf(0xe8dcc0, 0xff9a3a);
  for (let i = 0; i < 5; i++) put(b.body, G.tor(0.18 - i * 0.01, 0.02, PI, 4, 10), mat(0xc8bca0), [0, 0.74, 0.2 - i * 0.12], [0, PI / 2, 0]); // exposed ribs
  return b;
};

BUILDERS.emberwisp = () => {
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.ico(0.22, 1), glow(0xffb04a, 2.8), [0, 0.7, 0]);
  put(body, G.sph(0.32, 14, 10), mat(0xff6a1a, { transparent: true, opacity: 0.35, emissive: 0xff4a1a, emissiveIntensity: 1.2 }), [0, 0.7, 0]);
  for (let i = 0; i < 4; i++) put(body, G.cone(0.08, 0.3 - i * 0.04, 6), glow(0xff7a2a, 2), [Math.cos(i * 1.6) * 0.1, 0.95 + i * 0.03, Math.sin(i * 1.6) * 0.1], [Math.sin(i) * 0.4, 0, Math.cos(i) * 0.4]); // flame tongues
  const orbit = pivot(body, [0, 0.7, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(orbit, G.sph(0.05, 8, 6), glow(0xffd07a, 3), [Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42]); }
  return { group, body, head: core, hand: null, orbit, float: 0.25 };
};

BUILDERS.sentinel = () => {
  const rock = mat(0x8a8078, { roughness: 1 }), rock2 = mat(0x6a6460, { roughness: 1 }), rune = glow(0x6ae8d8, 2.2);
  const h = humanoid({ bulk: 1.3, limb: 1.4, noTorso: true, noHead: true, noBoots: true, noPelvis: true, pants: rock2, sleeves: rock, forearms: rock2, gloves: rock, skin: rock });
  put(h.hips, G.dode(0.22), rock2);
  put(h.torso, G.dode(0.32), rock, [0, 0.36, 0], [0.2, 0.3, 0], [1.15, 1, 0.9]);
  put(h.torso, G.box(0.14, 0.03, 0.02), rune, [0, 0.4, 0.27]); put(h.torso, G.box(0.03, 0.14, 0.02), rune, [0, 0.4, 0.27]); // glowing rune
  for (const a of [h.hand, h.offHand]) put(a, G.dode(0.17), rock2, [0, -0.6, 0.04]);
  put(h.head, G.box(0.22, 0.18, 0.2), rock, [0, 0.06, 0.04]);
  put(h.head, G.box(0.16, 0.03, 0.02), rune, [0, 0.08, 0.15]);
  h.head.position.y -= 0.1;
  h.offGrip.rotation.set(0, PI / 2, 0);
  shield(h.offGrip, { w: 0.5, h: 0.6, face: rock2, rim: rock, emblem: rune });
  return h;
};

BUILDERS.gravemoth = () => {
  const fuzz = mat(0x6a5a7a, { roughness: 1 }), wingM = twoSided(0xc8b8ff, { roughness: 0.7, emissive: 0x4a3a8a, emissiveIntensity: 0.5 });
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.cap(0.13, 0.32, 10), fuzz, [0, 0.65, 0], [PI / 2, 0, 0]);
  put(body, G.sph(0.12, 12, 10), fuzz, [0, 0.68, 0.28]);
  for (const s of [-1, 1]) {
    put(body, G.sph(0.045, 8, 6), glow(0xb8a8ff, 3), [s * 0.06, 0.7, 0.37]);
    put(body, G.cyl(0.008, 0.008, 0.25, 4), fuzz, [s * 0.06, 0.88, 0.36], [0.4, 0, -s * 0.4]); // antennae
  }
  for (let i = 0; i < 3; i++) put(body, G.sph(0.03, 6, 4), glow(0x6aff8a, 2), [0, 0.62 - i * 0.02, -0.15 - i * 0.12]); // soul motes
  const wings = [-1, 1].map((s) => {
    const w = pivot(body, [s * 0.1, 0.72, 0.05], [0, 0, 0]);
    put(w, G.shape([[0, 0], [0.55, 0.35], [0.7, 0.05], [0.5, -0.3], [0.2, -0.25]].map(([x, y]) => [x * s, y])), wingM, [0, 0, 0], [PI / 2 - 0.2, 0, 0]);
    return w;
  });
  return { group, body, head: core, hand: null, wings, float: 0.3 };
};

export const MODEL_KEYS = Object.keys(BUILDERS);
export const VISUAL_SCALE = 1.25;

// ======================= animation =======================
const FADE = 0.12; // seconds to blend between clips
const ATTACK_SPEED = [0.5, 2.2]; // how much an attack clip may be slowed down or sped up to land on time
const MAX_RECOVER = 0.45; // seconds of follow-through shown after a blow lands
const nodeOf = (track) => THREE.PropertyBinding.parseTrackName(track.name).nodeName;

// When the blow lands in a clip: the moment the arms and spine swing fastest.
function strikeTime(clip) {
  const tracks = clip.tracks.filter((t) => t.name.endsWith(".quaternion") && /Arm|Hand|Spine/.test(nodeOf(t)) && !/Thumb|Index|Middle|Ring|Pinky|Finger/.test(nodeOf(t)));
  if (!tracks.length || clip.duration <= 0) return clip.duration * 0.4;
  const N = 90, step = clip.duration / N, ints = tracks.map((t) => t.createInterpolant());
  const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion();
  let best = clip.duration * 0.4, bestV = 0;
  let prev = ints.map((it) => Array.from(it.evaluate(0)));
  for (let i = 1; i <= N; i++) {
    const t = i * step;
    const cur = ints.map((it) => Array.from(it.evaluate(t)));
    let v = 0;
    for (let k = 0; k < cur.length; k++) { q0.fromArray(prev[k]); q1.fromArray(cur[k]); v += q0.angleTo(q1); }
    // Ignore the very start and end, where clips often snap into or out of a pose.
    if (t > clip.duration * 0.1 && t < clip.duration * 0.9 && v > bestV) { bestV = v; best = t - step / 2; }
    prev = cur;
  }
  return best;
}

// Attack clips play in place: drop sideways and forward drift of the hips so the character
// doesn't slide off its spot and snap back when the clip ends.
function inPlace(clip, hips) {
  const tracks = clip.tracks.map((t) => {
    if (nodeOf(t) !== hips || !t.name.endsWith(".position")) return t;
    const v = t.values.slice();
    for (let i = 0; i < v.length; i += 3) { v[i] = t.values[0]; v[i + 2] = t.values[2]; }
    return new THREE.VectorKeyframeTrack(t.name, t.times, v);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// Sort a GLB's clips once per file. Attack clips get an upper-body copy (played over the
// legs of the run cycle when attacking on the move) and a strike time.
function prepareClips(gltf, model) {
  if (gltf.userData.anim) return gltf.userData.anim;
  const all = gltf.animations;
  const find = (pool, ...names) => pool.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
  const exact = (n) => all.find((c) => c.name.toLowerCase() === n);
  const skill = exact("skill") || find(all, "skill", "heavy", "slam", "spin", "special", "power");
  const rest = all.filter((c) => c !== skill);
  const attack = exact("attack") || find(rest, "attack", "slash", "punch", "hit", "cast", "spell", "swing", "strike", "shoot", "stab", "chop");
  const run = find(all, "run", "walk");
  // Legs = the hips and everything under the thighs.
  const legs = new Set();
  let hips = null;
  model.traverse((o) => {
    if (!o.isBone) return;
    if (!hips && /hips|pelvis/i.test(o.name)) hips = o.name;
    if (/upleg|thigh/i.test(o.name)) o.traverse((c) => legs.add(c.name));
  });
  if (hips && legs.size) legs.add(hips);
  const split = (clip, keepLegs, name) => new THREE.AnimationClip(name, clip.duration, clip.tracks.filter((t) => legs.has(nodeOf(t)) === keepLegs));
  const anim = {
    idle: find(all, "idle", "stand", "breath"),
    run,
    walk: find(all, "walk") || run,
    legsRun: run && legs.size ? split(run, true, `${run.name}_legs`) : null,
    attacks: {},
    alias: {}, // a clip's own name → "attack"/"skill" when it is also one of those
  };
  if (attack) anim.alias[attack.name.toLowerCase()] = "attack";
  if (skill) anim.alias[skill.name.toLowerCase()] = "skill";
  // Any other clip can be asked for by name (e.g. a clip called "slam" or "whirlwind_cut").
  const named = all.filter((c) => c !== run && c !== anim.idle && c !== anim.walk && c !== attack && c !== skill && !/walk|run|idle/i.test(c.name));
  for (const [kind, clip] of [["attack", attack], ["skill", skill], ...named.map((c) => [c.name.toLowerCase(), c])]) {
    if (!clip) continue;
    const full = hips ? inPlace(clip, hips) : clip;
    anim.attacks[kind] = { full, upper: legs.size ? split(full, false, `${clip.name}_upper`) : null, strike: strikeTime(full) };
  }
  gltf.userData.anim = anim;
  return anim;
}

// One character in the world.
export class Avatar {
  constructor(key, height, { golden = false } = {}) {
    this.root = new THREE.Group();
    // Drawn a bit larger than their hitbox so characters read clearly on a phone screen.
    height *= VISUAL_SCALE;
    this.height = height;
    this.key = key;
    this.swingT = 0; this.swingDur = 0.3; this.swingHit = 0.15; this.moveRest = new Map();
    this.flashT = 0; this.time = Math.random() * 10; this.walk = 0;
    this.materials = [];
    const gltf = glbCache[key];
    if (gltf) this.useGlb(gltf);
    else {
      const built = (BUILDERS[key] || BUILDERS.skeleton)();
      bake(built.group);
      this.parts = built;
      this.body = built.group;
      // Scale to the requested height (measured standing still).
      const bb = new THREE.Box3().setFromObject(this.body);
      const h = Math.max(0.2, bb.max.y - Math.min(0, bb.min.y));
      this.body.scale.setScalar(height / h);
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
    // A skinned mesh's bounds come from its rest pose, which can be off; don't let culling hide it.
    model.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
    this.body = model; this.root.add(model);
    this.mixer = new THREE.AnimationMixer(model);
    const anim = prepareClips(gltf, model);
    this.anim = anim;
    // Every clip keeps running and is shown by its weight, so switching between them is a smooth blend.
    this.acts = {};
    const add = (name, clip, speed = 1) => {
      if (!clip) return;
      const a = this.mixer.clipAction(clip);
      a.timeScale = speed; a.setEffectiveWeight(0); a.play();
      this.acts[name] = a;
    };
    // No idle clip (Meshy rigs only come with Walking/Running): hold the first frame of the walk.
    add("idle", anim.idle || (anim.walk && anim.walk.clone()), anim.idle ? 1 : 0);
    add("run", anim.run);
    add("legs", anim.legsRun);
    for (const [kind, a] of Object.entries(anim.attacks)) {
      add(kind, a.full);
      add(`${kind}_up`, a.upper);
      for (const k of [kind, `${kind}_up`]) if (this.acts[k]) { this.acts[k].setLoop(THREE.LoopOnce); this.acts[k].clampWhenFinished = true; }
    }
    this.weights = {};
    for (const k in this.acts) this.weights[k] = 0;
    if (this.acts.idle) { this.weights.idle = 1; this.acts.idle.setEffectiveWeight(1); }
    this.atk = null;
    // No clips at all (e.g. Meshy's Smart Rig for spiders and other creatures): sway the bones in code.
    if (!gltf.animations.length) {
      this.wiggle = [];
      model.traverse((o) => { if (o.isBone && o.parent?.isBone) this.wiggle.push({ b: o, x: o.rotation.x, z: o.rotation.z, ph: this.wiggle.length * 0.9 }); });
    }
    // Measure the posed, skinned model (not the raw mesh): Meshy rigs can sit under a 0.01-scaled
    // armature, and the rest pose can differ from the idle pose. Measured once per model file.
    if (!gltf.userData.fit) {
      this.mixer.update(0);
      model.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(model, true);
      gltf.userData.fit = { h: bb.max.y - bb.min.y || 1, minY: bb.min.y };
    }
    const { h, minY } = gltf.userData.fit;
    model.scale.setScalar(this.height / h);
    model.position.y = -minY * (this.height / h);
  }

  // Swing at something. `kind` is "attack" (basic hit) or "skill" (a big move; falls back to the
  // attack clip); `move` names the ability or boss attack (e.g. "whirlwind_cut", "slam") so each
  // one can have its own animation. The blow visibly lands `hitIn` seconds from now, so wind-ups
  // line up with the game's telegraphs and the moment damage happens.
  attack(kind = "attack", hitIn = 0.15, move = kind) {
    hitIn = Math.max(0.05, hitIn);
    attackSound(this.key, kind, move, hitIn, this.root.position, this.height / VISUAL_SCALE);
    const A = this.anim?.attacks;
    const named = A && (A[move] ? move : A[this.anim.alias[move]] ? this.anim.alias[move] : null);
    const clip = !A ? null : named || (A[kind] ? kind : A.attack ? "attack" : A.skill ? "skill" : null);
    if (!clip) {
      // Built-in models (and GLBs without an attack clip): wind up for `hitIn`, strike, recover.
      this.move = this.parts ? MOVES[pickMove(this.key, kind, move)] : null;
      this.swingHit = hitIn;
      this.swingDur = hitIn + (this.move?.recover ?? (kind === "attack" ? 0.28 : 0.42));
      this.swingT = this.swingDur;
      return;
    }
    const { full, strike } = this.anim.attacks[clip];
    // Speed the clip up or slow it down so the strike lands on time. If it would need to go
    // faster than that, skip into the wind-up; if slower, hold the opening pose for a moment.
    const speed = THREE.MathUtils.clamp(strike / hitIn, ...ATTACK_SPEED);
    const start = Math.max(0, strike - hitIn * speed);
    const delay = Math.max(0, hitIn - (strike - start) / speed);
    const recover = Math.min(MAX_RECOVER, (full.duration - strike) / speed);
    for (const k of [clip, `${clip}_up`]) {
      const a = this.acts[k];
      if (!a) continue;
      a.reset(); a.timeScale = speed; a.time = start; a.startAt(this.mixer.time + delay); a.play();
    }
    this.atk = { kind: clip, t: 0, end: hitIn + Math.max(0.15, recover) };
    // Snap the blend in quickly for fast attacks so the strike still reads.
    this.atkFade = Math.min(FADE, hitIn * 0.6);
  }

  flash(color = 0xffffff, t = 0.12) { this.flashT = t; this.flashColor = color; }

  // Blend clips by weight toward what the character is doing now.
  blend(dt, moving) {
    const A = this.acts, W = this.weights;
    if (this.atk && (this.atk.t += dt) >= this.atk.end) this.atk = null;
    const atk = this.atk && this.atk.t < this.atk.end - FADE ? this.atk.kind : null;
    // Attacking on the move: legs keep running, the upper body swings.
    const split = atk && moving && A.legs && A[`${atk}_up`];
    const target = {
      idle: !moving && !atk ? 1 : 0,
      run: moving && !atk ? 1 : 0,
      legs: split ? 1 : 0,
    };
    if (atk) { target[atk] = split ? 0 : 1; target[`${atk}_up`] = split ? 1 : 0; }
    // Fall back to the walk/run when there's no idle, and keep something on screen when there's no run.
    if (!A.idle && target.idle) target.run = 1;
    if (!A.run && target.run) target.idle = 1;
    const fade = atk && this.atk.t < this.atkFade ? this.atkFade : FADE;
    for (const k in A) {
      const goal = target[k] ?? 0, step = dt / fade;
      W[k] = goal > W[k] ? Math.min(goal, W[k] + step) : Math.max(goal, W[k] - step);
      A[k].setEffectiveWeight(W[k]);
    }
    // Keep the legs-only run in step with the full run.
    if (A.legs && A.run) A.legs.time = A.run.time;
  }

  update(dt, moving) {
    this.time += dt;
    const t = this.time;
    // Where we are in an attack: wind-up weight `w`, strike weight `h`.
    const k = this.swingT > 0 ? movePhase(this.swingDur - this.swingT, this.swingHit, this.swingDur) : null;
    if (this.mixer) {
      this.blend(dt, moving);
      this.mixer.update(dt);
      if (this.wiggle) {
        const amp = moving ? 0.22 : 0.05, sp = moving ? 13 : 2.5;
        for (const w of this.wiggle) { w.b.rotation.x = w.x + Math.sin(t * sp + w.ph) * amp; w.b.rotation.z = w.z + Math.cos(t * sp + w.ph) * amp * 0.5; }
      }
      // No attack clip: rear back while winding up, then lunge forward on the strike.
      if (!Object.keys(this.anim.attacks).length) this.body.rotation.x = k ? -0.15 * k.w + 0.35 * k.h : 0;
    } else if (this.parts) {
      const p = this.parts;
      this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, dt * 10);
      const w = this.walk, cyc = t * (p.stride || 11);
      // While attacking, the arms stop swinging with the walk and follow the move instead.
      const free = this.move && k ? 1 - Math.max(k.w, k.h) : 1;
      // body: walking bounce or idle breathing, plus hovering for floaters
      if (p.body) {
        p.body.position.y = Math.abs(Math.sin(cyc)) * 0.05 * w + Math.sin(t * 2.1) * 0.012 + (p.float ? p.float + Math.sin(t * 2.4) * 0.07 : 0);
        p.body.rotation.z = Math.sin(cyc) * 0.035 * w;
      }
      if (p.torso) p.torso.rotation.y = 0;
      // legs
      if (p.legs) p.legs.forEach((l, i) => { l.rotation.x = Math.sin(cyc + (l.userData.phase ?? (i % 2 ? PI : 0))) * 0.65 * w; });
      // arms swing opposite the legs
      if (p.hand && p.hand !== p.head) p.hand.rotation.x = (Math.sin(cyc + PI) * 0.45 * w + Math.sin(t * 2.1) * 0.03) * free;
      if (p.offHand) p.offHand.rotation.x = Math.sin(cyc) * 0.45 * w * free;
      if (p.head && p.head !== p.body && p.legs && !p.spiderLegs) p.head.rotation.y = Math.sin(t * 0.7) * 0.08;
      // creature parts
      if (p.wings) p.wings.forEach((wg, i) => { const s = i ? 1 : -1; wg.rotation.z = s * (Math.sin(t * (p.wingFlap ? 4 : 14)) * (p.wingFlap || 0.5) + (p.wingFlap ? 0.15 : 0)); });
      if (p.tail) p.tail.rotation.y = Math.sin(t * 3) * 0.3;
      if (p.jaw) p.jaw.rotation.x = Math.max(0, Math.sin(t * 1.3)) * 0.08;
      if (p.orbit) p.orbit.rotation.y += dt * 1.6;
      if (p.spiderLegs) p.spiderLegs.forEach((l) => { const ph = l.userData.phase; l.rotation.y = l.userData.base + Math.sin(cyc * 1.4 + ph) * 0.3 * w; l.rotation.z = Math.max(0, Math.sin(cyc * 1.4 + ph + PI / 2)) * 0.25 * w; });
      // the attack itself
      applyMove(p, k && this.move, k, this.moveRest);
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
