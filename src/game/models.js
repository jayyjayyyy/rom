import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { SHARED, disposeObject } from "./dispose.js";
import { textures } from "./textures.js";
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

// Zombie: grey-green rotting skin, torn clothes, ribs showing through, jaw hanging open,
// one glowing eye, arms reaching out in front as it shambles.
BUILDERS.zombie = () => {
  const skin = mat(0x6f8079, { roughness: 0.85 }), dark = mat(0x3e4a3a, { roughness: 0.9 });
  const shirt = twoSided(0x4a4640, { roughness: 1 }), blood = mat(0x3a0806, { roughness: 0.45 }), bone = mat(0xd8d0b8, { roughness: 0.6 });
  const h = humanoid({ skin, shirt, pants: cloth(0x3a3644), sleeves: shirt, forearms: skin, gloves: skin, boots: leather(0x2a2018), hunch: 0.3, headR: 0.15, limb: 0.9 });
  h.head.rotation.z = 0.28; h.head.position.z += 0.04; // lolling head
  // Torn shirt hem and a ripped-open chest showing ribs.
  tatters(h.torso, { y: 0.02, z: 0.0, w: 0.34, len: 0.28, n: 5, material: shirt, sway: 0.12 });
  put(h.torso, G.sph(0.14, 12, 8), blood, [0.04, 0.34, 0.13], [0, 0, 0], [1, 1.1, 0.35]);
  for (let i = 0; i < 3; i++) put(h.torso, G.tor(0.09 - i * 0.008, 0.012, PI * 0.9, 4, 10), bone, [0.04, 0.28 + i * 0.06, 0.15], [0, 0, PI * 0.05]);
  // Wounds and rot patches.
  for (const [part, at, sc] of [[h.hand, [0, -0.3, 0.05], 0.06], [h.offHand, [0, -0.45, 0.04], 0.05], [h.head, [-0.08, 0.26, 0.09], 0.05], [h.torso, [-0.12, 0.5, 0.12], 0.05]]) put(part, G.sph(sc, 8, 6), blood, at, [0, 0, 0], [1.2, 1, 0.4]);
  for (const [part, at] of [[h.head, [0.08, 0.3, 0.04]], [h.hand, [0.03, -0.15, -0.04]]]) put(part, G.sph(0.06, 8, 6), dark, at, [0, 0, 0], [1, 1, 0.5]);
  // Face: one glowing eye, one dark socket, hanging jaw, sunken nose, a few hair tufts.
  put(h.head, G.sph(0.03, 8, 6), glow(0xe8ff8a, 2.6), [0.055, 0.21, 0.135]);
  put(h.head, G.sph(0.04, 8, 6), mat(0x0a0806, { roughness: 1 }), [-0.055, 0.21, 0.13]);
  put(h.head, G.box(0.13, 0.045, 0.1), skin, [0, 0.05, 0.07], [0.45, 0, 0]);
  put(h.head, G.box(0.1, 0.04, 0.02), mat(0x1a0806), [0, 0.1, 0.135]);
  for (let i = 0; i < 4; i++) put(h.head, G.box(0.015, 0.025, 0.015), bone, [-0.03 + i * 0.02, 0.08, 0.125]);
  put(h.head, G.box(0.04, 0.03, 0.02), dark, [0, 0.16, 0.15]);
  for (let i = 0; i < 5; i++) put(h.head, G.cone(0.02, 0.09, 4), mat(0x2a2218), [-0.08 + i * 0.04, 0.33, -0.04 + (i % 2) * 0.05], [-0.4 + (i % 3) * 0.3, 0, (i - 2) * 0.3]);
  // Patchy, matted hair and a torn-open scalp, so the head reads from the overhead camera.
  put(h.head, G.sph(0.162, 12, 8, 0, PI * 1.25, 0, PI * 0.42), mat(0x2a2218, { roughness: 1 }), [0, 0.215, -0.01], [0.15, 0.9, 0.1]);
  put(h.head, G.sph(0.05, 8, 6), blood, [-0.06, 0.34, 0.02], [0, 0, 0], [1.2, 0.4, 1]);
  h.zombie = true; h.stride = 6;
  return h;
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

// Frost Sprite: a cluster of floating ice crystals around a cold blue core.
BUILDERS.frostsprite = () => {
  const ice = mat(0xbfefff, { roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.85, emissive: 0x4ab8ff, emissiveIntensity: 0.6 });
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.oct(0.16), glow(0x9ae8ff, 3), [0, 0.75, 0]);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; put(body, G.oct(0.1 + (i % 2) * 0.05), ice, [Math.cos(a) * 0.22, 0.75 + Math.sin(i * 2.1) * 0.12, Math.sin(a) * 0.22], [0, a, 0.3], [0.6, 1.8, 0.6]); }
  const orbit = pivot(body, [0, 0.75, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; put(orbit, G.oct(0.04), glow(0xe8faff, 2.5), [Math.cos(a) * 0.45, Math.sin(a * 2) * 0.08, Math.sin(a) * 0.45]); }
  return { group, body, head: core, hand: null, orbit, float: 0.3 };
};

// Spectral Blade: a ghostly longsword hovering point-down, trailing motes.
BUILDERS.spectralblade = () => {
  const ghost = mat(0xd8d0ff, { roughness: 0.3, metalness: 0.6, transparent: true, opacity: 0.8, emissive: 0x8a6aff, emissiveIntensity: 0.9 });
  const group = pivot(null), body = pivot(group);
  const blade = put(body, G.box(0.1, 1.0, 0.025), ghost, [0, 0.75, 0]);
  put(body, G.cone(0.05, 0.16, 4), ghost, [0, 0.17, 0], [PI, PI / 4, 0], [1, 1, 0.35]); // point
  put(body, G.box(0.42, 0.06, 0.07), glow(0xb8a8ff, 1.8), [0, 1.27, 0]); // crossguard
  put(body, G.cyl(0.03, 0.03, 0.26, 8), mat(0x3a2a5a), [0, 1.43, 0]); // grip
  put(body, G.sph(0.06, 10, 8), glow(0xd8c8ff, 2.6), [0, 1.59, 0]); // pommel
  const orbit = pivot(body, [0, 0.9, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(orbit, G.sph(0.035, 6, 4), glow(0xc8b8ff, 2.6), [Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3]); }
  return { group, body, head: blade, hand: null, orbit, float: 0.2 };
};

// Mire Toad: a squat, warty swamp toad with a glowing poison sac.
BUILDERS.miretoad = () => {
  const skin = mat(0x4a6a2a, { roughness: 0.75 }), belly = mat(0xb8b070, { roughness: 0.8 }), wart = mat(0x6a8a3a, { roughness: 1 });
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.sph(0.3, 16, 12), skin, [0, 0.28, 0], [0, 0, 0], [1.15, 0.75, 1.2]);
  put(body, G.sph(0.24, 14, 10), belly, [0, 0.2, 0.12], [0, 0, 0], [1.1, 0.6, 1]);
  put(body, G.sph(0.13, 12, 10), glow(0x8aff5a, 1.8), [0, 0.2, 0.33], [0, 0, 0], [1.2, 0.8, 0.7]); // throat sac
  for (const s of [-1, 1]) {
    put(body, G.sph(0.08, 10, 8), skin, [s * 0.16, 0.48, 0.2]);
    put(body, G.sph(0.05, 8, 6), glow(0xffe04a, 2.2), [s * 0.17, 0.5, 0.26]); // eyes
    put(body, G.cap(0.06, 0.22, 6), skin, [s * 0.32, 0.12, -0.12], [0.6, 0, -s * 0.9]); // back legs
    put(body, G.cap(0.04, 0.14, 6), skin, [s * 0.22, 0.08, 0.28], [0.4, 0, -s * 0.4]); // front legs
  }
  for (let i = 0; i < 9; i++) put(body, G.sph(0.035, 6, 4), wart, [Math.cos(i * 2.4) * 0.22, 0.42 - (i % 3) * 0.04, -0.1 + Math.sin(i * 2.4) * 0.18]);
  return { group, body, head: core, hand: null };
};

// ---------- Legendary summons ----------
// Ember Dragon: a medium wyrm that hovers on slow wingbeats and breathes fire.
BUILDERS.dragon = () => {
  const scale = mat(0x8a2a14, { roughness: 0.5, metalness: 0.15 }), belly = mat(0xe0a050, { roughness: 0.7 }), horn = mat(0x2a1a10, { roughness: 0.45 });
  const wingM = twoSided(0x3a120c, { roughness: 0.85, emissive: 0x5a1406, emissiveIntensity: 0.35 });
  const group = pivot(null), body = pivot(group);
  put(body, G.sph(0.42, 18, 14), scale, [0, 0.9, 0], [0, 0, 0], [0.45, 0.47, 1.6]); // lean, serpentine torso
  put(body, G.sph(0.33, 16, 12), belly, [0, 0.85, 0.1], [0, 0, 0], [0.48, 0.42, 1.55]);
  for (let i = 0; i < 6; i++) put(body, G.cone(0.05, 0.18 - i * 0.015, 5), horn, [0, 1.09 - i * 0.012, 0.45 - i * 0.17], [-0.4, 0, 0]); // back spikes
  const neck = pivot(body, [0, 0.98, 0.58], [-0.7, 0, 0]);
  for (let i = 0; i < 5; i++) put(neck, G.sph(0.1 - i * 0.008, 12, 10), scale, [0, i * 0.11, 0]);
  const head = pivot(neck, [0, 0.58, 0.04], [1.0, 0, 0]);
  put(head, G.sph(0.17, 14, 10), scale, [0, 0, 0.06], [0, 0, 0], [0.85, 0.75, 1.1]);
  put(head, G.cyl(0.08, 0.12, 0.32, 10), scale, [0, -0.02, 0.32], [PI / 2, 0, 0], [1.1, 1, 0.7]); // snout
  for (const s of [-1, 1]) {
    put(head, G.cone(0.045, 0.34, 7), horn, [s * 0.1, 0.13, -0.1], [-1.1, 0, s * 0.25]);
    put(head, G.sph(0.035, 8, 6), glow(0xffc020, 3.5), [s * 0.11, 0.05, 0.17]);
    put(head, G.sph(0.022, 6, 4), glow(0xff5a1a, 2.5), [s * 0.06, 0.02, 0.48]); // nostril embers
  }
  const jaw = pivot(head, [0, -0.09, 0.04]);
  put(jaw, G.box(0.19, 0.06, 0.38), belly, [0, -0.02, 0.25]);
  put(jaw, G.sph(0.05, 8, 6), glow(0xff7a1a, 2.2), [0, 0.02, 0.2]); // fire in the throat
  const wings = [-1, 1].map((s) => {
    const w = pivot(body, [s * 0.15, 1.06, 0.1]);
    put(w, G.cyl(0.03, 0.022, 0.95, 6), scale, [s * 0.42, 0.2, 0], [0, 0, -s * 1.15]);
    const pts = [[0, 0], [0.85, 0.4], [1.5, 0.2], [1.25, -0.15], [0.95, -0.05], [0.72, -0.32], [0.45, -0.12], [0.22, -0.35]];
    put(w, G.shape(pts.map(([x, y]) => [x * s, y])), wingM, [0, 0.12, 0], [PI / 2 - 0.25, 0, 0]);
    return w;
  });
  for (const [sx, z] of [[-1, 0.3], [1, 0.3], [-1, -0.3], [1, -0.3]]) { // legs tucked up in flight
    put(body, G.cap(0.042, 0.17, 6), scale, [sx * 0.14, 0.72, z], [0.9, 0, 0]);
    for (let k = -1; k <= 1; k++) put(body, G.cone(0.02, 0.07, 4), horn, [sx * 0.14 + k * 0.025, 0.65, z + 0.13], [PI / 2 + 0.6, 0, 0]);
  }
  const tail = pivot(body, [0, 0.88, -0.6]);
  for (let i = 0; i < 8; i++) put(tail, G.sph(0.095 - i * 0.01, 10, 8), scale, [0, -i * 0.03, -i * 0.17]);
  put(tail, G.cone(0.08, 0.22, 4), horn, [0, -0.25, -1.45], [-PI / 2, 0, 0], [1, 1, 0.3]);
  return { group, body, head, jaw, hand: head, wings, tail, wingFlap: 0.45, float: 0.45 };
};

// Cerberus: a big three-headed hound with dark fur, spiked collars and fiery eyes.
BUILDERS.cerberus = () => {
  const f = mat(0x54403a, { roughness: 1 }), dark = mat(0x2a1e1c, { roughness: 1 }), iron = mat(0x5a5560, { metalness: 0.7, roughness: 0.4 });
  const eye = glow(0xff4a1a, 3), maw = glow(0xff6a1a, 1.6);
  const group = pivot(null), body = pivot(group);
  put(body, G.cap(0.3, 0.7, 12), f, [0, 0.72, -0.08], [PI / 2, 0, 0], [1, 1, 1.05]);
  put(body, G.sph(0.36, 14, 10), f, [0, 0.8, 0.3], [0, 0, 0], [1.15, 1.05, 1]); // broad chest
  put(body, G.sph(0.24, 12, 8), dark, [0, 0.96, 0.0], [0, 0, 0], [1.1, 0.55, 2]); // mane ridge
  for (let i = 0; i < 5; i++) put(body, G.cone(0.04, 0.14, 5), dark, [0, 1.08, 0.35 - i * 0.2], [-0.3, 0, 0]); // bristles
  const heads = [-1, 0, 1].map((k) => {
    const head = pivot(body, [k * 0.3, 1.05 - Math.abs(k) * 0.08, 0.55 - Math.abs(k) * 0.06], [0, k * 0.45, k * -0.2]);
    put(head, G.sph(0.17, 14, 10), f, [0, 0, 0], [0, 0, 0], [1, 0.95, 1.05]);
    put(head, G.box(0.14, 0.1, 0.24), f, [0, -0.04, 0.18]);
    put(head, G.box(0.12, 0.04, 0.2), maw, [0, -0.1, 0.17]); // glowing maw
    put(head, G.sph(0.03, 8, 6), mat(0x111111), [0, 0, 0.31]);
    put(head, G.tor(0.15, 0.035, PI * 2, 6, 16), iron, [0, -0.12, -0.08], [PI / 2 - 0.3, 0, 0]); // collar
    for (let j = 0; j < 5; j++) { const a = (j / 5) * PI * 2; put(head, G.cone(0.025, 0.08, 4), iron, [Math.cos(a) * 0.17, -0.12 + Math.sin(a) * 0.05, -0.08 + Math.sin(a) * 0.1], [0, 0, a - PI / 2]); }
    for (const s of [-1, 1]) { put(head, G.cone(0.06, 0.16, 6), dark, [s * 0.09, 0.15, -0.04], [-0.2, 0, -s * 0.2]); put(head, G.sph(0.028, 8, 6), eye, [s * 0.07, 0.04, 0.13]); }
    return head;
  });
  const legs = [[-1, 0.32], [1, 0.32], [-1, -0.42], [1, -0.42]].map(([s, z], i) => {
    const leg = pivot(body, [s * 0.18, 0.62, z]);
    put(leg, G.cap(0.08, 0.26, 6), f, [0, -0.18, 0]); put(leg, G.cap(0.06, 0.26, 6), dark, [0, -0.45, 0.03]);
    for (let k = -1; k <= 1; k++) put(leg, G.cone(0.015, 0.06, 4), iron, [k * 0.03, -0.62, 0.08], [PI / 2, 0, 0]); // claws
    leg.userData.phase = (i === 0 || i === 3) ? 0 : PI;
    return leg;
  });
  const tail = pivot(body, [0, 0.85, -0.58]);
  put(tail, G.cap(0.06, 0.45, 8), f, [0, -0.05, -0.25], [1.1, 0, 0]);
  put(tail, G.sph(0.06, 8, 6), glow(0xff5a1a, 2), [0, -0.2, -0.5]); // ember tip
  return { group, body, head: heads[1], hand: heads[1], legs, tail, stride: 11 };
};

// King Cobra: coils on the floor, raised neck with a wide banded hood, swaying.
BUILDERS.kingcobra = () => {
  const sc = mat(0x4a5a1a, { roughness: 0.45, metalness: 0.1 }), band = mat(0xd8c060, { roughness: 0.5 }), bellyM = mat(0xe8dca0, { roughness: 0.6 });
  const hoodM = twoSided(0x3a4a14, { roughness: 0.5 });
  const group = pivot(null), body = pivot(group);
  for (let i = 0; i < 3; i++) put(body, G.tor(0.42 - i * 0.1, 0.11 - i * 0.012, PI * 2, 8, 22), i % 2 ? band : sc, [0, 0.1 + i * 0.16, 0], [PI / 2, 0, 0]); // coils
  const neck = pivot(body, [0, 0.45, 0.12]);
  for (let i = 0; i < 7; i++) put(neck, G.sph(0.11 - i * 0.004, 12, 10), i % 3 === 2 ? band : sc, [0, i * 0.12, Math.sin(i * 0.5) * 0.06]);
  for (let i = 0; i < 6; i++) put(neck, G.sph(0.08, 10, 8), bellyM, [0, 0.06 + i * 0.12, 0.07 + Math.sin(i * 0.5) * 0.06], [0, 0, 0], [1, 1, 0.5]);
  // Hood: a wide flat fan behind the head with pale bands.
  const hoodPts = [[0, -0.32], [0.17, -0.2], [0.24, 0.05], [0.2, 0.25], [0.08, 0.36], [0, 0.38], [-0.08, 0.36], [-0.2, 0.25], [-0.24, 0.05], [-0.17, -0.2]];
  put(neck, G.shape(hoodPts), hoodM, [0, 0.66, -0.02], [0, 0, 0], [1.5, 1.2, 1]);
  for (const s of [-1, 1]) put(neck, G.sph(0.05, 8, 6), band, [s * 0.17, 0.72, 0.0], [0, 0, 0], [1, 1.6, 0.3]); // hood markings
  const head = pivot(neck, [0, 0.9, 0.04], [0.35, 0, 0]);
  put(head, G.sph(0.11, 14, 10), sc, [0, 0, 0.06], [0, 0, 0], [1, 0.7, 1.4]);
  put(head, G.sph(0.08, 10, 8), band, [0, 0.03, 0.1], [0, 0, 0], [1, 0.4, 1.3]); // crown scales
  for (const s of [-1, 1]) put(head, G.sph(0.025, 8, 6), glow(0xffd23a, 3.2), [s * 0.07, 0.03, 0.14]);
  const jaw = pivot(head, [0, -0.05, 0.04]);
  put(jaw, G.box(0.13, 0.03, 0.17), bellyM, [0, -0.01, 0.09]);
  for (const s of [-1, 1]) put(head, G.cone(0.012, 0.07, 4), mat(0xf4f0e0), [s * 0.04, -0.07, 0.17], [PI, 0, 0]); // fangs
  put(head, G.cyl(0.006, 0.006, 0.12, 4), glow(0xff3a5a, 1.5), [0, -0.05, 0.26], [PI / 2, 0, 0]); // tongue
  const tip = pivot(body, [0.3, 0.06, -0.3]);
  put(tip, G.cone(0.05, 0.3, 6), sc, [0, 0, -0.12], [-PI / 2, 0, 0]);
  return { group, body, head, jaw, hand: head, tail: neck, sway: neck };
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
// One character in the world.
// Ultra graphics: metal parts reflect a soft studio light. null turns it off.
let metalEnv = null;
export function setMetalEnv(tex) { metalEnv = tex; }
export function applyMetalEnv(m) {
  if (!m.isMeshStandardMaterial || (m.metalness ?? 0) < 0.35) return;
  const want = metalEnv;
  if (m.envMap === want) return;
  m.envMap = want; m.envMapIntensity = 0.9; m.needsUpdate = true;
}

const TINTS = {
  ash: { color: 0x4a423c, glow: 0xff7a2a, emissive: 0x5a1a04, ei: 0.45 },
  shady: { color: 0x5a4a6a, glow: 0xc08aff, emissive: 0x2a0a3a, ei: 0.4 },
};

export class Avatar {
  constructor(key, height, { golden = false, tint = null } = {}) {
    this.root = new THREE.Group();
    // Drawn a bit larger than their hitbox so characters read clearly on a phone screen.
    height *= VISUAL_SCALE;
    this.height = height;
    this.swingT = 0; this.flashT = 0; this.time = Math.random() * 10; this.walk = 0;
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
      o.castShadow = true; // only used on Ultra graphics
      o.material = o.material.clone();
      applyMetalEnv(o.material);
      if (golden) {
        const glowy = o.material.emissiveIntensity > 1;
        o.material.color.set(glowy ? 0xffffff : 0xffc83a);
        o.material.metalness = 0.9; o.material.roughness = 0.25;
        o.material.emissive = new THREE.Color(0x6a4a00); o.material.emissiveIntensity = glowy ? 2.5 : 0.5;
      }
      if (tint && TINTS[tint]) {
        // Recolour a reused model (Ash Hunter, the Ashmonger).
        const T = TINTS[tint], glowy = o.material.emissiveIntensity > 1;
        o.material.color.set(glowy ? T.glow : T.color);
        o.material.emissive = new THREE.Color(T.emissive); o.material.emissiveIntensity = glowy ? 2.2 : T.ei;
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
    const find = (...names) => gltf.animations.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
    this.clips = {
      idle: find("idle", "stand", "breath"),
      run: find("run", "walk"),
      attack: find("attack", "slash", "punch", "hit", "cast", "spell", "swing", "strike", "shoot"),
    };
    this.actions = {};
    for (const [k, c] of Object.entries(this.clips)) if (c) this.actions[k] = this.mixer.clipAction(c);
    // No idle clip (Meshy rigs only come with Walking/Running): hold the first frame of the walk.
    const walk = find("walk") || this.clips.run;
    if (!this.actions.idle && walk) {
      const hold = this.mixer.clipAction(walk.clone());
      hold.timeScale = 0;
      this.actions.idle = hold;
    }
    if (this.actions.attack) { this.actions.attack.setLoop(THREE.LoopOnce); this.actions.attack.clampWhenFinished = false; }
    // No clips at all (e.g. Meshy's Smart Rig for spiders and other creatures): sway the bones in code.
    if (!gltf.animations.length) {
      this.wiggle = [];
      model.traverse((o) => { if (o.isBone && o.parent?.isBone) this.wiggle.push({ b: o, x: o.rotation.x, z: o.rotation.z, ph: this.wiggle.length * 0.9 }); });
    }
    this.current = null;
    this.play("idle");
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

  play(name) {
    if (!this.actions || this.current === name || !this.actions[name]) return;
    const next = this.actions[name];
    next.reset().fadeIn(0.15).play();
    if (this.current && this.actions[this.current]) this.actions[this.current].fadeOut(0.15);
    this.current = name;
  }

  attack() {
    this.swingT = 0.3;
    if (this.actions?.attack) { this.actions.attack.reset().play(); }
  }

  flash(color = 0xffffff, t = 0.12) { this.flashT = t; this.flashColor = color; }

  update(dt, moving) {
    this.time += dt;
    const t = this.time;
    if (this.mixer) {
      this.mixer.update(dt);
      if (this.swingT <= 0) this.play(moving ? "run" : "idle");
      if (this.wiggle) {
        const amp = moving ? 0.22 : 0.05, sp = moving ? 13 : 2.5;
        for (const w of this.wiggle) { w.b.rotation.x = w.x + Math.sin(t * sp + w.ph) * amp; w.b.rotation.z = w.z + Math.cos(t * sp + w.ph) * amp * 0.5; }
      }
      // No attack clip: a quick forward lunge so attacks still read on screen.
      if (!this.actions.attack) this.body.rotation.x = this.swingT > 0 ? Math.sin((1 - this.swingT / 0.3) * Math.PI) * 0.35 : 0;
    } else if (this.parts) {
      const p = this.parts;
      this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, dt * 10);
      const w = this.walk, cyc = t * (p.stride || 11);
      const swinging = this.swingT > 0;
      const swing = swinging ? Math.sin((1 - this.swingT / 0.3) * Math.PI) : 0;
      // body: walking bounce or idle breathing, plus hovering for floaters
      if (p.body) {
        p.body.position.y = Math.abs(Math.sin(cyc)) * 0.05 * w + Math.sin(t * 2.1) * 0.012 + (p.float ? p.float + Math.sin(t * 2.4) * 0.07 : 0);
        p.body.rotation.z = Math.sin(cyc) * 0.035 * w;
      }
      if (p.torso) p.torso.rotation.y = swing * -0.4;
      // legs
      if (p.legs) p.legs.forEach((l, i) => { l.rotation.x = Math.sin(cyc + (l.userData.phase ?? (i % 2 ? PI : 0))) * 0.65 * w; });
      // arms: swing opposite the legs; the weapon arm chops when attacking
      if (p.zombie) {
        // Both arms held out in front, swaying; an attack is a clawing swipe with both.
        const reach = -1.45 + Math.sin(t * 2.3) * 0.12;
        p.hand.rotation.x = reach - swing * 0.9 + Math.sin(cyc) * 0.1 * w;
        p.offHand.rotation.x = reach - swing * 0.7 + Math.sin(cyc + PI) * 0.1 * w;
        p.hand.rotation.z = -0.15 + swing * 0.4; p.offHand.rotation.z = 0.15 - swing * 0.4;
        if (p.body) p.body.rotation.z = Math.sin(cyc * 0.5) * 0.09 * w + Math.sin(t * 0.9) * 0.03; // lurching gait
      } else {
      if (p.hand && p.hand !== p.head) p.hand.rotation.x = swinging ? -2.3 * swing : Math.sin(cyc + PI) * 0.45 * w + Math.sin(t * 2.1) * 0.03;
      if (p.offHand) p.offHand.rotation.x = Math.sin(cyc) * 0.45 * w + (swinging ? -0.4 * swing : 0);
      }
      if (p.head && p.head !== p.body && p.legs && !p.spiderLegs) p.head.rotation.y = Math.sin(t * 0.7) * (p.zombie ? 0.25 : 0.08);
      // creature parts
      if (p.wings) p.wings.forEach((wg, i) => { const s = i ? 1 : -1; wg.rotation.z = s * (Math.sin(t * (p.wingFlap ? 4 : 14)) * (p.wingFlap || 0.5) + (p.wingFlap ? 0.15 : 0)); });
      if (p.tail) p.tail.rotation.y = Math.sin(t * 3) * 0.3;
      if (p.jaw) p.jaw.rotation.x = swinging ? 0.5 * swing : Math.max(0, Math.sin(t * 1.3)) * 0.08;
      if (p.orbit) p.orbit.rotation.y += dt * 1.6;
      if (p.spiderLegs) p.spiderLegs.forEach((l) => { const ph = l.userData.phase; l.rotation.y = l.userData.base + Math.sin(cyc * 1.4 + ph) * 0.3 * w; l.rotation.z = Math.max(0, Math.sin(cyc * 1.4 + ph + PI / 2)) * 0.25 * w; });
      if (p.spiderLegs && swinging) p.body.rotation.x = -0.35 * swing;
      else if (p.spiderLegs) p.body.rotation.x = 0;
      if (p.wings && !p.legs && p.body) p.body.rotation.x = swinging ? 0.4 * swing : 0; // imp lunge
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
