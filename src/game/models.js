import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { SHARED, disposeObject } from "./dispose.js";
import { textures } from "./textures.js";
import { mat, metal, cloth, leather, skin, bone, fur, rock, scales, glow, twoSided, fabric, membrane, G, put, pivot, spot, bake, skirt, humanoid, sword, katana, shield, staff, crown, tatters, hungCape, pauldron, hood, hair, eyes, claws, longbow, quiver } from "./modelkit.js";

// Characters are built-in stand-in models until a real model is listed in
// public/models/manifest.json (e.g. "player_samurai": "samurai.glb").
// GLBs are scaled to the stand-in's height and use clips named like idle / run / walk / attack.

const glbCache = {};
const weaponCache = {};
let heldByKey = {};

async function loadGlb(loader, url) {
  const gltf = await loader.loadAsync(url);
  // Clones share the file's geometry, so never free it when one enemy dies.
  gltf.scene.traverse((o) => { if (o.geometry) SHARED.add(o.geometry); });
  return gltf;
}

export async function loadModels() {
  let manifest;
  try { manifest = await (await fetch("models/manifest.json")).json(); } catch { return; }
  heldByKey = manifest.held || {};
  const loader = new GLTFLoader();
  const jobs = [];
  for (const [key, file] of Object.entries(manifest.models || {})) {
    jobs.push(loadGlb(loader, `models/${file}`).then((g) => { glbCache[key] = g; }).catch((e) => console.warn(`Model ${key} (${file}) failed to load, using stand-in`, e)));
  }
  for (const [name, file] of Object.entries(manifest.weapons || {})) {
    jobs.push(loadGlb(loader, `models/${file}`).then((g) => { weaponCache[name] = g; }).catch((e) => console.warn(`Weapon ${name} (${file}) failed to load`, e)));
  }
  await Promise.all(jobs);
}

const PI = Math.PI;
const SKIN = skin(0xd8a982);
const SOCKET = mat(0x100c0a, { roughness: 1, _id: "socket" });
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

  player_deathknight(cape = 0x4a1018, eye = 0x7ee8ff, opt = {}) {
    const plate = metal(0x6a7c90, 0.28), dark = metal(0x1a222c, 0.42), trim = metal(0xc5dff2, 0.25);
    const h = humanoid({
      bulk: 1.16, limb: 1.08, shoulder: 1.16, shirt: plate, pants: dark, sleeves: plate, forearms: plate,
      gloves: metal(0x141a22, 0.38), boots: metal(0x121820, 0.38), skin: plate, noFace: true,
    });
    put(h.torso, G.box(0.05, 0.38, 0.03), glow(eye, 1.6), [0, 0.32, 0.155]);
    put(h.torso, G.box(0.26, 0.045, 0.025), trim, [0, 0.48, 0.15]);
    put(h.torso, G.box(0.2, 0.04, 0.025), trim, [0, 0.18, 0.145]);
    put(h.torso, G.sph(0.055, 8, 6), bone(0xe4dcc8), [0, 0.08, 0.15]); // belt skull
    put(h.torso, G.box(0.06, 0.02, 0.02), SOCKET, [0, 0.09, 0.19]);
    put(h.hips, skirt(0.19, 0.32, 0.36, 10), dark, [0, -0.14, 0], [0, 0, 0], [1, 1, 0.82]);
    for (const s of [-1, 1]) pauldron(spot(h.torso, [s * 0.36, 0.52, 0]), s, { r: 0.17, material: plate, spikes: 3, spikeMat: trim });
    h.cape = hungCape(h.torso, { y: 0.58, z: -0.15, w: 0.58, len: 1.2, n: 6, material: fabric(cape) });
    // skull-faced greathelm
    put(h.head, G.sph(0.175, 12, 10), plate, [0, 0.2, 0.01], [0, 0, 0], [1, 1.08, 1.08]);
    put(h.head, G.box(0.15, 0.07, 0.04), SOCKET, [0, 0.19, 0.15]);
    eyes(h.head, { y: 0.2, z: 0.15, sep: 0.045, r: 0.024, color: eye, glowI: 3.2 });
    put(h.head, G.box(0.035, 0.05, 0.03), SOCKET, [0, 0.12, 0.16]);
    for (let i = 0; i < 5; i++) put(h.head, G.box(0.012, 0.028, 0.012), bone(0xf0e8dc), [-0.03 + i * 0.015, 0.09, 0.175]);
    if (opt.horns !== false) {
      const hornM = bone(0xe8e0cc);
      for (const s of [-1, 1]) {
        put(h.head, G.cone(0.05, 0.32, 6), hornM, [s * 0.13, 0.32, -0.02], [-0.25, 0, -s * 0.85]);
        put(h.head, G.cone(0.028, 0.16, 5), hornM, [s * 0.3, 0.5, -0.06], [-0.15, 0, -s * 0.2]);
      }
    }
    forward(h.grip, 1.05);
    h.grip.rotation.y = -0.7;
    sword(h.grip, { len: 1.12, width: 0.1, blade: metal(0xd5eaff, 0.18), guard: dark, glowEdge: glow(eye, 2.6) });
    return h;
  },

  player_archer() {
    const cloak = fabric(0x2c6a38), leatherM = leather(0x7a5230), dark = leather(0x3a2818);
    const h = humanoid({
      bulk: 0.9, limb: 0.86, shoulder: 0.94, shirt: leather(0x6a4c30), pants: cloth(0x3c3428),
      sleeves: cloak, forearms: leatherM, gloves: dark, boots: dark,
    });
    hair(h.head, 0x3a2a1c, { y: 0.22, r: 0.15 });
    put(h.torso, G.box(0.04, 0.48, 0.26), dark, [0.04, 0.32, 0.02], [0, 0, 0.7]); // baldric
    put(h.torso, G.box(0.07, 0.05, 0.03), metal(0xd4b060, 0.35), [0.02, 0.3, 0.16]);
    put(h.torso, G.cyl(0.15, 0.15, 0.05, 10), dark, [0, 0.08, 0], [0, 0, 0], [1, 1, 0.8]);
    hood(h.head, cloak, { r: 0.21, tail: 0.3 });
    put(h.head, G.tor(0.09, 0.028, PI * 2, 5, 10), cloth(0x7a3030), [0, 0.06, 0.04], [PI / 2.4, 0, 0]); // scarf
    h.cape = hungCape(h.torso, { y: 0.52, z: -0.14, w: 0.46, len: 0.95, n: 5, material: cloak });
    quiver(h.torso, { leatherM, fletch: cloth(0xf2e6d0), x: 0.16, y: 0.4, z: -0.14 });
    h.offGrip.position.z += 0.05;
    longbow(h.offGrip, { scale: 1.05, wood: leather(0x8a5a30) });
    h.stride = 12;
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
    const hide = leather(0x6a4e30), clothG = cloth(0x3e4e2e), furM = fur(0xd2c2a4);
    const h = humanoid({
      bulk: 0.96, limb: 0.9, shirt: hide, pants: cloth(0x3a2e1c), sleeves: clothG,
      forearms: leather(0x3a2a1a), gloves: leather(0x241c14), boots: leather(0x241810),
    });
    hair(h.head, 0x4a3424, { y: 0.24, r: 0.158 });
    put(h.head, G.sph(0.168, 10, 7, 0, PI * 2, 0, PI * 0.42), hide, [0, 0.27, -0.01]); // leather cap, face open
    put(h.head, G.box(0.2, 0.035, 0.06), furM, [0, 0.2, 0.06]); // fur band
    put(h.torso, G.tor(0.23, 0.075, PI * 2, 5, 14), furM, [0, 0.5, 0], [PI / 2, 0, 0], [1.08, 0.65, 1]); // pale fur mantle
    put(h.torso, G.cyl(0.15, 0.15, 0.055, 10), leather(0x241810), [0, 0.1, 0], [0, 0, 0], [1, 1, 0.78]);
    for (const x of [-0.12, 0.09]) put(h.torso, G.box(0.08, 0.11, 0.07), leather(0x8a6238), [x, 0.02, 0.14]);
    put(h.torso, G.tor(0.055, 0.014, PI * 2, 4, 8), leather(0xc4a46a), [-0.18, 0.24, 0.1], [0.5, 0.3, 0]); // rope
    put(h.torso, G.tor(0.1, 0.01, PI, 4, 8), leather(0x2a1c12), [0, 0.4, 0.1], [PI / 2.3, 0, 0]);
    for (const x of [-0.045, 0, 0.045]) put(h.torso, G.cone(0.014, 0.05, 4), bone(0xf4ecdc), [x, 0.34, 0.16], [PI, 0, 0]);
    h.cape = hungCape(h.torso, { y: 0.48, z: -0.14, w: 0.34, len: 0.5, n: 4, material: fabric(0x2a3a20) });
    const blade = metal(0xd7f0c4, 0.22);
    for (const g of [h.grip, h.offGrip]) {
      forward(g, 0.8);
      put(g, G.cyl(0.02, 0.02, 0.14, 6), leather(0x2a1a10), [0, -0.02, 0]);
      put(g, G.box(0.11, 0.022, 0.04), metal(0x8a7040, 0.35), [0, 0.06, 0]);
      for (let i = 0; i < 3; i++) put(g, G.box(0.05 - i * 0.01, 0.15, 0.012), blade, [0, 0.16 + i * 0.13, 0], [0, 0, -i * 0.1]);
    }
    h.stride = 12;
    return h;
  },

  // ======================= enemies =======================
  skeleton(c = 0xe6dccb, eye = 0xff3a2a, bulk = 1) {
    const boneM = bone(c);
    const h = humanoid({ bulk, limb: 0.48, shirt: boneM, pants: boneM, sleeves: boneM, forearms: boneM, gloves: boneM, skin: boneM, noTorso: true, noHead: true, noBoots: true, noPelvis: true, hunch: 0.16 });
    put(h.hips, G.tor(0.11 * bulk, 0.032, PI * 2, 5, 10), boneM, [0, 0.02, 0], [PI / 2, 0, 0], [1.35, 0.7, 1]);
    for (const leg of h.legs) {
      put(leg, G.sph(0.06, 6, 5), boneM, [0, -0.34, 0.02]);
      put(leg, G.box(0.1, 0.04, 0.18), boneM, [0, -0.84, 0.06]);
      for (const x of [-0.03, 0.03]) put(leg, G.box(0.02, 0.02, 0.06), boneM, [x, -0.86, 0.14]);
    }
    put(h.torso, G.cyl(0.028, 0.032, 0.58, 5), boneM, [0, 0.32, -0.04]);
    for (let i = 0; i < 6; i++) put(h.torso, G.tor(0.16 * bulk - i * 0.012, 0.016, PI * 1.35, 4, 12), boneM, [0, 0.18 + i * 0.065, 0.02], [PI / 2, 0.15, PI * 0.15]);
    put(h.torso, G.box(0.4 * bulk, 0.04, 0.06), boneM, [0, 0.52, 0]);
    // skull: cranium, deep sockets, open jaw
    put(h.head, G.sph(0.15, 12, 10), boneM, [0, 0.22, 0], [0, 0, 0], [1, 1.02, 1.05]);
    put(h.head, G.box(0.1, 0.06, 0.04), boneM, [0, 0.26, 0.1]); // brow ridge
    put(h.head, G.box(0.04, 0.06, 0.04), SOCKET, [0, 0.16, 0.12]); // nasal cavity
    eyes(h.head, { y: 0.22, z: 0.1, sep: 0.05, r: 0.028, color: eye, glowI: 3 });
    const jaw = pivot(h.head, [0, 0.1, 0.02]);
    jaw.rotation.x = 0.25;
    put(jaw, G.box(0.12, 0.035, 0.1), boneM, [0, -0.02, 0.06]);
    for (let i = 0; i < 5; i++) put(jaw, G.box(0.014, 0.028, 0.014), boneM, [-0.04 + i * 0.02, 0.01, 0.1]);
    h.jaw = jaw; h.chatter = true;
    const rust = metal(0x7a5a42, 0.55);
    sword(forward(h.grip), { len: 0.72, width: 0.07, blade: rust, guard: metal(0x4a3a2a, 0.55) });
    h.offGrip.rotation.set(0.2, PI / 2, 0.1); h.offGrip.position.x -= 0.04;
    shield(h.offGrip, { w: 0.4, round: true, face: leather(0x5a3a22), rim: metal(0x6a5a4a, 0.55) });
    h.stride = 10;
    return h;
  },

  goblin(c = 0x6aaa3a, bulk = 1) {
    const hide = skin(c), rag = leather(0x6a4428);
    const h = humanoid({
      bulk: 1.0 * bulk, limb: 0.92, legLen: 0.6, shoulder: 1.02, armLen: 1.14,
      skin: hide, shirt: hide, pants: rag, sleeves: hide, forearms: hide, gloves: hide, boots: hide,
      hunch: 0.5, headR: 0.175, headScale: 1.48, eyes: glow(0xffd24a, 2.4), noNose: true, noMouth: true,
    });
    h.legs[0].rotation.z = 0.28; h.legs[1].rotation.z = -0.28;
    h.stride = 14; h.bob = 0.08;
    put(h.torso, G.sph(0.18 * bulk, 10, 8), hide, [0, 0.2, 0.1], [0, 0, 0], [1.1, 0.85, 0.8]); // pot belly
    put(h.hips, G.box(0.26, 0.18, 0.035), rag, [0, -0.06, 0.1], [0.2, 0, 0]);
    put(h.torso, G.box(0.03, 0.4, 0.24), leather(0x3a2418), [0, 0.26, 0], [0, 0, -0.55]);
    for (const s of [-1, 1]) {
      put(h.head, G.cone(0.1, 0.38, 6), hide, [s * 0.16, 0.18, 0], [0.15, 0, -s * 1.25], [1, 1, 0.22]);
      put(h.head, G.sph(0.045, 6, 4), mat(0xc45a72, { roughness: 0.65, _id: "earin" }), [s * 0.28, 0.2, 0.02], [0, 0, -s * 1.1], [0.35, 0.6, 0.16]);
    }
    put(h.head, G.cone(0.04, 0.13, 5), hide, [0, 0.14, 0.18], [1.2, 0, 0]);
    put(h.head, G.box(0.09, 0.018, 0.016), SOCKET, [0, 0.08, 0.15]);
    for (const s of [-1, 1]) put(h.head, G.cone(0.015, 0.05, 4), bone(0xf0e6c8), [s * 0.035, 0.07, 0.15], [0.15, 0, s * 0.3]);
    for (const [x, y, z] of [[0.07, 0.16, 0.12], [-0.08, 0.24, 0.06]]) put(h.head, G.sph(0.016, 5, 4), hide, [x, y, z]);
    forward(h.grip, 0.65);
    put(h.grip, G.cyl(0.04, 0.06, 0.5, 6), leather(0x5a3a22), [0, 0.26, 0]);
    put(h.grip, G.sph(0.1, 8, 6), leather(0x4a3018), [0, 0.54, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      put(h.grip, G.cone(0.028, 0.09, 4), metal(0xb0b0b0, 0.4), [Math.cos(a) * 0.09, 0.58, Math.sin(a) * 0.09], [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2]);
    }
    return h;
  },

  imp(c = 0xe04818) {
    const hide = skin(c), hornM = mat(0x2a140c, { roughness: 0.5, _id: "imphorn" });
    const wingM = membrane(0x4a160e, 0x2a0804);
    const group = pivot(null), body = pivot(group);
    put(body, G.sph(0.32, 12, 10), hide, [0, 0.58, 0], [0, 0, 0], [0.95, 1.15, 0.88]);
    put(body, G.sph(0.2, 10, 8), hide, [0, 0.9, 0.02], [0, 0, 0], [1, 0.85, 0.92]);
    put(body, G.sph(0.14, 10, 8), glow(0xff8a22, 1.7), [0, 0.55, 0.18], [0, 0, 0], [1, 1.15, 0.4]);
    put(body, G.box(0.03, 0.14, 0.02), glow(0xffd090, 2.2), [0, 0.55, 0.28]);
    const arms = [];
    for (const s of [-1, 1]) {
      put(body, G.cone(0.055, 0.2, 6), hornM, [s * 0.1, 1.05, 0], [-0.5, 0, -s * 0.45]);
      put(body, G.cone(0.03, 0.14, 5), hornM, [s * 0.2, 1.2, -0.04], [-0.9, 0, -s * 0.15]);
      put(body, G.sph(0.05, 7, 5), mat(0xfff6d0, { roughness: 0.4, _id: "impeye" }), [s * 0.08, 0.94, 0.14]);
      put(body, G.sph(0.028, 6, 4), glow(0xffe14a, 3), [s * 0.08, 0.94, 0.18]);
      put(body, G.cap(0.045, 0.14, 5), hide, [s * 0.1, 0.2, 0.02], [0.15, 0, s * 0.2]);
      const arm = pivot(body, [s * 0.26, 0.72, 0.08]);
      put(arm, G.cap(0.04, 0.16, 5), hide, [s * 0.06, -0.08, 0.06], [0.5, 0, -s * 0.8]);
      claws(arm, hornM, { n: 3, len: 0.12, y: -0.02 });
      arms.push(arm);
    }
    put(body, G.box(0.12, 0.02, 0.016), SOCKET, [0, 0.8, 0.18]);
    for (let i = 0; i < 4; i++) put(body, G.cone(0.012, 0.035, 4), bone(0xf4f0e4), [-0.04 + i * 0.026, 0.81, 0.18], [PI, 0, 0]);
    const wings = [-1, 1].map((s) => {
      const w = pivot(body, [s * 0.16, 0.82, -0.1], [0, s * 0.15, 0]);
      const pts = [[0, 0], [0.18, 0.48], [0.62, 0.72], [1.05, 0.28], [0.92, 0.02], [1.0, -0.32], [0.62, -0.08], [0.58, -0.5], [0.3, -0.16], [0.14, -0.42]];
      put(w, G.shape(pts.map(([x, y]) => [x * s, y])), wingM, [0, 0, 0], [0.35, 0, 0]);
      put(w, G.cyl(0.016, 0.008, 0.85, 4), hornM, [s * 0.4, 0.32, 0.02], [0, 0, -s * 0.55]);
      put(w, G.cyl(0.012, 0.007, 0.6, 4), hornM, [s * 0.55, -0.08, 0.02], [0.7, 0, -s * 0.35]);
      return w;
    });
    const tail = pivot(body, [0, 0.38, -0.26]);
    put(tail, G.cap(0.028, 0.32, 5), hide, [0, 0.06, -0.18], [1.35, 0, 0]);
    put(tail, G.box(0.1, 0.08, 0.02), hornM, [0, 0.16, -0.38], [0.2, 0, 0]);
    return { group, body, head: body, hand: arms[1], offHand: arms[0], wings, tail, float: 0.16, lunge: 0.35 };
  },

  lich(c = 0x4b2d7a, eye = 0x6aff8a) {
    const robe = fabric(c), boneM = bone(0xe4dcc4), darkRobe = fabric(0x140c1c);
    const h = humanoid({ shirt: robe, pants: robe, sleeves: robe, forearms: robe, gloves: boneM, skin: boneM, noBoots: true, noHead: true, noFace: true, hunch: 0.12, limb: 0.85 });
    for (const leg of h.legs) leg.clear();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * PI * 2;
      put(h.hips, G.box(0.16, 0.9 - (i % 3) * 0.12, 0.02), i % 2 ? darkRobe : robe, [Math.cos(a) * 0.28, -0.42, Math.sin(a) * 0.26], [0.08, -a + PI / 2, 0]);
    }
    // open chest, ribs showing through the robe
    put(h.torso, G.box(0.16, 0.22, 0.04), SOCKET, [0, 0.32, 0.12]);
    for (let i = 0; i < 4; i++) put(h.torso, G.tor(0.1 - i * 0.012, 0.012, PI, 3, 8), boneM, [0, 0.24 + i * 0.05, 0.13], [PI / 2, 0, 0]);
    put(h.torso, G.box(0.06, 0.42, 0.02), metal(0xc8a050, 0.35), [0, 0.32, 0.16]);
    put(h.head, G.sph(0.145, 12, 9), boneM, [0, 0.2, 0.02], [0, 0, 0], [0.95, 1.08, 1.05]);
    put(h.head, G.box(0.035, 0.05, 0.03), SOCKET, [0, 0.14, 0.12]);
    eyes(h.head, { y: 0.2, z: 0.11, sep: 0.045, r: 0.026, color: eye, glowI: 3.4 });
    const jaw = pivot(h.head, [0, 0.1, 0.02]);
    jaw.rotation.x = 0.2;
    put(jaw, G.box(0.11, 0.03, 0.09), boneM, [0, -0.015, 0.05]);
    h.jaw = jaw;
    hood(h.head, darkRobe, { y: 0.22, r: 0.22, tail: 0.34 });
    h.grip.position.z += 0.06;
    put(h.grip, G.cyl(0.022, 0.028, 1.55, 6), leather(0x2a2228), [0, 0.55, 0]);
    put(h.grip, G.tor(0.07, 0.015, PI * 2, 4, 10), metal(0xc8a050, 0.35), [0, 1.28, 0], [PI / 2, 0, 0]);
    put(h.grip, G.sph(0.08, 8, 6), boneM, [0, 1.32, 0]);
    put(h.grip, G.oct(0.1), glow(eye, 2.4), [0, 1.5, 0], [0.4, 0.2, 0], [0.8, 1.3, 0.8]);
    h.float = 0.2;
    return h;
  },

  spider(c = 0x241c28, eye = 0xff3a2a, mark = 0xd02020) {
    const shell = mat(c, { roughness: 0.38, metalness: 0.28, _id: "shell" + c });
    const hairM = fur(0x3a3036);
    const group = pivot(null), body = pivot(group);
    put(body, G.sph(0.38, 12, 10), shell, [0, 0.5, -0.42], [0, 0, 0], [1.05, 0.78, 1.35]); // abdomen
    put(body, G.sph(0.12, 8, 6), glow(mark, 1.1), [0, 0.72, -0.55], [0, 0, 0], [0.7, 0.35, 1.1]);
    put(body, G.sph(0.08, 7, 5), glow(mark, 0.9), [0, 0.62, -0.72], [0, 0, 0], [0.5, 0.4, 0.7]);
    put(body, G.sph(0.22, 10, 8), hairM, [0, 0.48, 0.05], [0, 0, 0], [1.1, 0.72, 1.05]);
    put(body, G.sph(0.14, 10, 8), shell, [0, 0.46, 0.28]);
    for (let i = 0; i < 8; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      put(body, G.sph(row === 0 && col > 0 && col < 3 ? 0.032 : 0.02, 6, 4), glow(eye, 2.8), [-0.07 + col * 0.046, 0.52 + row * 0.045, 0.4]);
    }
    for (const s of [-1, 1]) put(body, G.cone(0.022, 0.12, 5), mat(0x1a0a0a, { roughness: 0.4, _id: "fang" }), [s * 0.045, 0.36, 0.4], [2.4, 0, -s * 0.15]);
    const legs = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const yaw = s * (1.05 - i * 0.62);
      const leg = pivot(body, [s * 0.14, 0.46, 0.16 - i * 0.14], [0, yaw, 0]);
      put(leg, G.cap(0.04, 0.1, 5), hairM, [s * 0.07, 0.03, 0], [0, 0, -s * 0.7]);
      put(leg, G.cap(0.032, 0.26, 5), shell, [s * 0.2, 0.18, 0], [0, 0, -s * 1.15]);
      put(leg, G.cap(0.024, 0.38, 5), shell, [s * 0.4, -0.12, 0], [0, 0, s * 0.95]);
      leg.userData.phase = (i % 2 ? PI : 0) + (s > 0 ? PI : 0);
      leg.userData.baseY = leg.rotation.y;
      leg.userData.baseZ = leg.rotation.z;
      legs.push(leg);
    }
    return { group, body, head: body, hand: null, spiderLegs: legs, stride: 12 };
  },

  wolf(furC = 0x6e727c, eye = 0x7affff, opt = {}) {
    const undead = !!opt.undead;
    const f = undead ? bone(furC) : fur(furC);
    const dark = undead ? bone(0xcbbfa6) : fur(0x2e3238);
    const group = pivot(null), body = pivot(group);
    if (undead) {
      put(body, G.cap(0.09, 0.48, 5), f, [0, 0.72, 0], [PI / 2, 0, 0]);
      put(body, G.cyl(0.022, 0.02, 0.46, 5), dark, [0, 0.84, 0.02], [PI / 2, 0, 0]);
      for (let i = 0; i < 6; i++) put(body, G.tor(0.17 - i * 0.012, 0.02, PI * 1.15, 3, 8), f, [0, 0.74, 0.18 - i * 0.1], [PI / 2, 0, 0]);
    } else {
      put(body, G.cap(0.2, 0.62, 7), f, [0, 0.7, -0.02], [PI / 2, 0, 0]);
      put(body, G.sph(0.24, 10, 8), f, [0, 0.74, 0.32], [0, 0, 0], [1.05, 0.9, 1.15]);
      put(body, G.sph(0.14, 8, 6), dark, [0, 0.94, 0.02], [0, 0, 0], [0.65, 0.35, 1.6]);
      put(body, G.sph(0.1, 8, 6), fur(0xded6cc), [0, 0.68, 0.42], [0, 0, 0], [0.9, 0.65, 0.45]);
    }
    const head = pivot(body, [0, 0.9, undead ? 0.4 : 0.52]);
    let jaw = null;
    if (!undead) {
      put(head, G.sph(0.15, 10, 8), f, [0, 0.02, 0], [0, 0, 0], [1, 0.9, 1]);
      put(head, G.cyl(0.055, 0.08, 0.26, 6), f, [0, -0.02, 0.16], [PI / 2, 0, 0]);
      put(head, G.sph(0.035, 6, 5), mat(0x161616, { roughness: 0.4, _id: "nose" }), [0, -0.02, 0.3]);
      for (const s of [-1, 1]) {
        put(head, G.cone(0.07, 0.22, 5), f, [s * 0.09, 0.16, -0.04], [-0.15, 0, -s * 0.15]);
        put(head, G.sph(0.03, 5, 4), mat(0xc48a8a, { roughness: 0.7, _id: "earin" }), [s * 0.09, 0.2, -0.03], [0, 0, -s * 0.15], [0.4, 0.55, 0.25]);
        put(head, G.sph(0.026, 6, 5), glow(eye, 2.6), [s * 0.06, 0.04, 0.1]);
      }
    } else {
      put(head, G.sph(0.14, 10, 8), f, [0, 0.03, 0], [0, 0, 0], [1, 0.82, 1.1]);
      put(head, G.box(0.08, 0.05, 0.16), f, [0, 0, 0.12]);
      put(head, G.box(0.05, 0.04, 0.08), SOCKET, [0, 0.01, 0.16]);
      eyes(head, { y: 0.05, z: 0.08, sep: 0.05, r: 0.022, color: eye, glowI: 3 });
      jaw = pivot(head, [0, -0.04, 0.04]);
      jaw.rotation.x = 0.35;
      put(jaw, G.box(0.07, 0.03, 0.14), f, [0, -0.01, 0.08]);
      for (let i = 0; i < 4; i++) put(jaw, G.cone(0.01, 0.035, 4), bone(0xf4f0e4), [-0.025 + i * 0.017, 0.015, 0.1]);
    }
    const legs = [[-1, 0.28], [1, 0.28], [-1, -0.32], [1, -0.32]].map(([s, z], i) => {
      const leg = pivot(body, [s * 0.12, 0.58, z]);
      put(leg, G.cap(0.055, 0.18, 5), f, [0, -0.14, 0]);
      put(leg, G.cap(0.04, 0.18, 5), dark, [0, -0.36, 0.03], [0.2, 0, 0]);
      put(leg, G.box(0.08, 0.04, 0.11), dark, [0, -0.52, 0.07]);
      for (const k of [-1, 0, 1]) put(leg, G.cone(0.012, 0.035, 4), undead ? bone(0xf0e8dc) : mat(0x222222, { _id: "claw" }), [k * 0.022, -0.54, 0.12], [PI / 2, 0, 0]);
      leg.userData.phase = (i === 0 || i === 3) ? 0 : PI;
      return leg;
    });
    const tail = pivot(body, [0, 0.78, undead ? -0.32 : -0.4]);
    put(tail, G.cap(0.05, 0.28, 5), f, [0, 0.16, -0.08], [0.7, 0, 0]);
    put(tail, G.sph(undead ? 0.045 : 0.09, 7, 5), undead ? dark : fur(0xe6ded2), [0, 0.36, -0.16]);
    return { group, body, head, hand: head, legs, tail, jaw, chatter: undead, stride: undead ? 14 : 12, bob: 0.06 };
  },

  trader() {
    const robe = cloth(0x7a5434), darkRobe = fabric(0x5a3c28);
    const h = humanoid({ shirt: robe, pants: cloth(0x4a3422), sleeves: robe, forearms: robe, boots: leather(0x3a2a1c), hunch: 0.32, bulk: 1.05 });
    put(h.hips, skirt(0.17, 0.3, 0.62, 12), darkRobe, [0, -0.28, 0], [0, 0, 0], [1, 1, 0.85]);
    put(h.head, G.cone(0.08, 0.16, 6), fur(0xd8d0c0), [0, 0.04, 0.1], [0.35, 0, 0], [1.1, 1, 0.55]); // beard
    put(h.head, G.cyl(0.24, 0.24, 0.02, 12), leather(0x5a4030), [0, 0.3, 0.02]); // brim
    put(h.head, G.cyl(0.08, 0.11, 0.12, 8), leather(0x4a3424), [0, 0.36, 0]);
    put(h.head, G.box(0.08, 0.04, 0.04), metal(0xc8a24a, 0.35), [0, 0.34, 0.18]); // hat buckle
    // overloaded pack — the silhouette from above
    put(h.torso, G.box(0.5, 0.62, 0.32), leather(0x8a6238), [0, 0.42, -0.32]);
    put(h.torso, G.box(0.42, 0.08, 0.34), leather(0x6a4a2c), [0, 0.74, -0.32]);
    put(h.torso, G.cyl(0.11, 0.11, 0.55, 8), cloth(0x8a3030), [0.02, 0.78, -0.3], [0.2, 0, PI / 2]);
    put(h.torso, G.cyl(0.08, 0.1, 0.16, 8), metal(0x6a6a74, 0.45), [0.28, 0.55, -0.28]);
    put(h.torso, G.sph(0.07, 8, 6), mat(0x2a6a44, { roughness: 0.4, _id: "bottle" }), [-0.26, 0.4, -0.26]);
    put(h.torso, G.box(0.12, 0.04, 0.16), leather(0xc4a878), [-0.22, 0.62, -0.22]); // folded map
    put(h.torso, G.sph(0.05, 6, 5), metal(0xe8c868, 0.3), [0.2, 0.2, 0.16]); // coin purse
    forward(h.grip, 0.45);
    put(h.grip, G.cyl(0.018, 0.02, 0.72, 5), leather(0x5a3b22), [0, 0.32, 0]);
    put(h.grip, G.box(0.12, 0.16, 0.12), glow(0xffc15a, 2.4), [0, 0.7, 0.08]);
    put(h.grip, G.cone(0.09, 0.07, 4), metal(0x3a3a3a, 0.4), [0, 0.82, 0.08], [0, PI / 4, 0]);
    put(h.grip, G.tor(0.07, 0.012, PI * 2, 4, 8), metal(0x3a3a3a, 0.4), [0, 0.62, 0.08], [PI / 2, 0, 0]);
    h.stride = 8; h.bob = 0.03;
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
  const b = BUILDERS.skeleton(0xd8d0b4, 0xff5a1a, 1.28);
  const armor = metal(0x6a5040, 0.48);
  for (const s of [-1, 1]) pauldron(spot(b.torso, [s * 0.32, 0.5, 0]), s, { r: 0.16, material: armor, spikes: 2, spikeMat: metal(0xd0b090, 0.35) });
  put(b.head, G.cyl(0.17, 0.18, 0.1, 10), armor, [0, 0.34, 0]);
  put(b.torso, G.box(0.3, 0.2, 0.06), armor, [0, 0.32, 0.06]);
  b.grip.clear();
  forward(b.grip, 0.65);
  put(b.grip, G.cyl(0.04, 0.05, 0.7, 6), leather(0x4a3420), [0, 0.28, 0]);
  put(b.grip, G.box(0.36, 0.14, 0.05), metal(0xc8c8d0, 0.35), [0, 0.7, 0]);
  put(b.grip, G.cone(0.09, 0.2, 4), metal(0xa0a0a8, 0.35), [0.22, 0.7, 0], [0, 0, -PI / 2]);
  return b;
};
BUILDERS.miniboss_warchief = () => {
  const b = BUILDERS.goblin(0x3f8a28, 1.18);
  for (let i = 0; i < 7; i++) {
    const a = -1.15 + i * 0.38;
    put(b.head, G.cone(0.022, 0.36 - Math.abs(i - 3) * 0.03, 4), cloth([0xc82020, 0xf0c030, 0xf2efe4][i % 3]), [Math.sin(a) * 0.1, 0.46, -0.02], [-0.45, 0, -a * 0.35], [1, 1, 0.22]);
  }
  b.cape = hungCape(b.torso, { y: 0.48, z: -0.14, w: 0.48, len: 0.72, n: 5, material: fabric(0x8a1a1a) });
  put(b.head, G.box(0.16, 0.025, 0.02), mat(0xc82020, { roughness: 0.6, _id: "paint" }), [0, 0.22, 0.12]);
  b.grip.clear();
  forward(b.grip, 0.5);
  put(b.grip, G.cyl(0.028, 0.034, 0.95, 6), leather(0x4a3018), [0, 0.42, 0]);
  put(b.grip, G.cone(0.07, 0.2, 4), metal(0xd8d8e0, 0.3), [0, 0.95, 0]);
  return b;
};
BUILDERS.miniboss_matriarch = () => {
  const b = BUILDERS.imp(0xc02810);
  crown(b.body, [0, 1.18, 0], 0.15, 0xffb040);
  put(b.body, G.sph(0.15, 10, 8), skin(0xe07858), [0, 0.46, 0.2], [0, 0, 0], [1.15, 0.85, 0.65]);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI * 2;
    put(b.body, G.sph(0.045, 6, 5), glow(0xffc070, 1.5), [Math.cos(a) * 0.1, 0.4, 0.28 + Math.sin(a) * 0.03]);
  }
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
  const b = BUILDERS.goblin(0x4f9a32, 1.22);
  put(b.torso, G.sph(0.26, 12, 10), skin(0x5aaa38), [0, 0.16, 0.14], [0, 0, 0], [1.25, 0.95, 0.85]);
  crown(b.head, [0, 0.38, 0], 0.15, 0xffd060);
  put(b.torso, G.tor(0.24, 0.07, PI * 2, 5, 12), fur(0xf0e8d4), [0, 0.5, 0], [PI / 2, 0, 0]);
  put(b.torso, G.tor(0.16, 0.018, PI * 2, 4, 10), metal(0xe8c050, 0.3), [0, 0.14, 0.14], [PI / 2.2, 0, 0]);
  b.cape = hungCape(b.torso, { y: 0.5, z: -0.16, w: 0.6, len: 0.95, n: 5, material: fabric(0x8a1824) });
  b.grip.clear();
  forward(b.grip, 0.55);
  put(b.grip, G.cyl(0.03, 0.035, 0.4, 6), leather(0x3a2414), [0, 0.12, 0]);
  put(b.grip, G.box(0.08, 0.5, 0.26), metal(0xd0d0d8, 0.32), [0, 0.5, 0.06]);
  put(b.grip, G.box(0.14, 0.08, 0.28), metal(0x9a9aa2, 0.35), [0, 0.26, 0.06]);
  return b;
};

BUILDERS.boss_lichlord = () => {
  const b = BUILDERS.lich(0x2a1650, 0x6aff8a);
  crown(b.head, [0, 0.4, 0.02], 0.16, 0xd8c070);
  b.orbit = pivot(b.body, [0, 1.35, 0]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    put(b.orbit, G.sph(0.09, 8, 6), bone(0xe4dcc4), [Math.cos(a) * 0.72, Math.sin(i) * 0.08, Math.sin(a) * 0.72]);
    put(b.orbit, G.sph(0.028, 5, 4), glow(0x6aff8a, 3), [Math.cos(a) * 0.8, 0.05, Math.sin(a) * 0.8]);
  }
  return b;
};

// From the old sound/elites branch: three late bosses.
BUILDERS.boss_hierophant = () => {
  const b = BUILDERS.lich(0x5a2a10, 0xff8a2a);
  crown(b.head, [0, 0.34, 0.02], 0.15, 0xffb84a);
  return b;
};
BUILDERS.boss_tyrant = () => {
  const b = BUILDERS.spider(0x4a2a1a, 0xff6a2a, 0xff8a2a);
  crown(b.body, [0, 0.66, 0.33], 0.14, 0xffb84a);
  return b;
};
BUILDERS.boss_emberking = () => {
  const b = BUILDERS.player_deathknight(0x6a2a0a, 0xffaa2a);
  crown(b.head, [0, 0.48, 0], 0.18, 0xffc84a);
  return b;
};

BUILDERS.boss_fallen = () => {
  const b = BUILDERS.player_deathknight(0x6a1218, 0xff3a2a);
  crown(b.head, [0, 0.48, 0], 0.17, 0xc8b070);
  put(b.head, G.tor(0.22, 0.012, PI * 1.5, 4, 14), glow(0xff2a2a, 1.6), [0, 0.54, 0], [PI / 2, 0.5, 0.25]);
  return b;
};

BUILDERS.boss_spiderqueen = () => {
  const b = BUILDERS.spider(0x3a2848, 0xe0a0ff, 0xc070ff);
  crown(b.body, [0, 0.62, 0.28], 0.14, 0xe0c0ff);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    put(b.body, G.sph(0.065, 7, 5), mat(0xe8d8f4, { roughness: 0.4, _id: "egg" }), [Math.cos(a) * 0.16, 0.26, -0.52 + Math.sin(a) * 0.08]);
  }
  put(b.body, G.sph(0.09, 8, 6), glow(0xd8a0ff, 1.4), [0, 0.78, -0.15]);
  return b;
};

BUILDERS.boss_drake = () => {
  const scale = scales(0x8a3a22), belly = skin(0xe0a060), horn = mat(0x24140c, { roughness: 0.45, _id: "drakehorn" });
  const wingM = membrane(0x5a2014, 0x3a1008);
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
  put(head, G.cone(0.05, 0.28, 5), horn, [0, 0.2, -0.08], [-0.8, 0, 0]); // crest
  for (const s of [-1, 1]) {
    put(head, G.cone(0.06, 0.5, 6), horn, [s * 0.12, 0.18, -0.14], [-1.15, 0, s * 0.3]);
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
    const pts = [[0, 0], [1.25, 0.62], [2.15, 0.3], [1.85, -0.15], [1.4, -0.02], [1.15, -0.48], [0.7, -0.12], [0.35, -0.52]];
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
  const stone = rock(0x6a6258), stone2 = rock(0x4a4440), lava = glow(0xff6a1a, 2.6);
  const h = humanoid({ bulk: 1.55, limb: 1.55, shoulder: 1.2, noTorso: true, noHead: true, noBoots: true, noPelvis: true, pants: stone2, sleeves: stone, forearms: stone2, gloves: stone, skin: stone });
  put(h.hips, G.dode(0.28), stone2, [0, 0.02, 0]);
  for (const leg of h.legs) { put(leg, G.dode(0.16), stone, [0, -0.42, 0]); put(leg, G.box(0.28, 0.12, 0.34), stone2, [0, -0.84, 0.06]); }
  put(h.torso, G.dode(0.42), stone, [0, 0.36, 0], [0.2, 0.4, 0.1], [1.2, 1.05, 0.85]);
  put(h.torso, G.dode(0.32), stone2, [-0.46, 0.52, 0]); // uneven shoulders
  put(h.torso, G.dode(0.36), stone, [0.5, 0.48, 0.04]);
  put(h.torso, G.ico(0.16, 1), lava, [0, 0.34, 0.22]);
  for (const [x, y, rz] of [[-0.1, 0.28, 0.4], [0.12, 0.42, -0.5], [0.02, 0.55, 0.8], [-0.16, 0.18, 0.2]]) put(h.torso, G.box(0.2, 0.03, 0.025), lava, [x, y, 0.28], [0, 0, rz]);
  for (const a of [h.hand, h.offHand]) { put(a, G.dode(0.18), stone, [0, -0.08, 0]); put(a, G.dode(0.24), stone2, [0, -0.58, 0.04]); }
  put(h.head, G.box(0.22, 0.16, 0.2), stone, [0, 0.04, 0.08]); // sunk into the shoulders
  put(h.head, G.box(0.16, 0.03, 0.02), lava, [0, 0.06, 0.18]);
  h.head.position.y -= 0.12;
  h.stride = 7; h.bob = 0.03;
  return h;
};

// ======================= new common enemies =======================
// Husk Archer: a hooded, withered corpse with a longbow.
BUILDERS.archer = () => {
  const b = BUILDERS.skeleton(0xc2ae86, 0xffd070);
  b.grip.clear(); b.offGrip.clear();
  const cloak = fabric(0x3a3228);
  hood(b.head, cloak, { y: 0.22, r: 0.2, tail: 0.3 });
  b.cape = hungCape(b.torso, { y: 0.5, z: -0.12, w: 0.38, len: 0.72, n: 5, material: cloak });
  quiver(b.torso, { x: 0.12, y: 0.38, z: -0.12, leatherM: leather(0x5a3a22), n: 3 });
  b.offGrip.rotation.set(0, 0, 0);
  longbow(b.offGrip, { scale: 0.92, wood: bone(0xd8c8a4) });
  return b;
};

// Zombie: grey-green rotting skin, torn clothes, ribs showing through, jaw hanging open,
// one glowing eye, arms reaching out in front as it shambles.
BUILDERS.zombie = () => {
  const hide = skin(0x7d9488), dark = mat(0x3a4638, { roughness: 0.9, _id: "rot" });
  const shirt = fabric(0x4a4640), blood = mat(0x5a1410, { roughness: 0.4, _id: "blood" }), boneM = bone(0xd8d0b8);
  const h = humanoid({ skin: hide, shirt, pants: cloth(0x3a3644), sleeves: shirt, forearms: hide, gloves: hide, boots: leather(0x2a2018), hunch: 0.48, headR: 0.15, limb: 0.82, noFace: true });
  h.head.rotation.z = 0.38; h.head.position.z += 0.04;
  h.legs[0].rotation.x = 0.5; // one foot dragging
  tatters(h.torso, { y: 0.05, z: 0.02, w: 0.36, len: 0.32, n: 5, material: shirt, sway: 0.14 });
  put(h.torso, G.sph(0.13, 10, 8), blood, [0.05, 0.32, 0.14], [0, 0, 0], [1.1, 1.2, 0.35]);
  for (let i = 0; i < 4; i++) put(h.torso, G.tor(0.1 - i * 0.01, 0.012, PI * 0.85, 3, 8), boneM, [0.04, 0.24 + i * 0.05, 0.15]);
  put(h.head, G.sph(0.03, 6, 5), glow(0xd8ff6a, 2.8), [0.05, 0.2, 0.13]);
  put(h.head, G.sph(0.038, 6, 5), SOCKET, [-0.05, 0.2, 0.11]);
  const jaw = pivot(h.head, [0, 0.08, 0.04]);
  jaw.rotation.x = 0.55;
  put(jaw, G.box(0.11, 0.04, 0.09), hide, [0, -0.02, 0.05]);
  for (let i = 0; i < 4; i++) put(jaw, G.box(0.012, 0.02, 0.012), boneM, [-0.03 + i * 0.02, 0.01, 0.08]);
  h.jaw = jaw;
  put(h.head, G.sph(0.16, 10, 7, 0, PI * 1.2, 0, PI * 0.4), mat(0x2a2218, { roughness: 1, _id: "zhair" }), [0, 0.22, -0.02], [0.2, 0.8, 0]);
  put(h.head, G.sph(0.045, 6, 5), blood, [-0.05, 0.32, 0.02], [0, 0, 0], [1.2, 0.4, 1]);
  h.zombie = true; h.stride = 6; h.bob = 0.035;
  return h;
};

// Chained Ogre: a hulking grey brute dragging a chain and a stone club.
BUILDERS.ogre = () => {
  const hide = skin(0x8a8476), iron = metal(0x4a4a50, 0.55);
  const h = humanoid({
    bulk: 1.72, limb: 1.45, legLen: 0.76, shoulder: 1.3, armLen: 1.1,
    skin: hide, shirt: hide, pants: leather(0x4a3a2a), sleeves: hide, forearms: hide, gloves: hide, boots: hide,
    hunch: 0.42, headScale: 0.82, headR: 0.16, eyes: glow(0xff8a2a, 2.4), noNose: true,
  });
  put(h.torso, G.sph(0.38, 12, 10), hide, [0, 0.18, 0.12], [0, 0, 0], [1.15, 0.95, 0.85]);
  put(h.hips, G.box(0.5, 0.28, 0.05), leather(0x5a4030), [0, -0.08, 0.18], [0.1, 0, 0]);
  put(h.head, G.box(0.22, 0.07, 0.08), hide, [0, 0.26, 0.1]);
  for (const s of [-1, 1]) put(h.head, G.cone(0.028, 0.1, 5), bone(0xf0e6c8), [s * 0.06, 0.08, 0.14]);
  put(h.offHand, G.tor(0.1, 0.028, PI * 2, 5, 10), iron, [0, -0.62, 0], [PI / 2, 0, 0]);
  for (let i = 0; i < 7; i++) put(h.offHand, G.tor(0.055, 0.016, PI * 2, 4, 8), iron, [0.02, -0.78 - i * 0.09, 0.02], [0.4, i, 0.2]);
  forward(h.grip, 0.7);
  put(h.grip, G.cyl(0.055, 0.07, 0.85, 6), leather(0x4a3420), [0, 0.36, 0]);
  put(h.grip, G.dode(0.26), rock(0x6a645c), [0, 0.9, 0]);
  h.stride = 7; h.bob = 0.03;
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
  const rust = metal(0x8a4a28, 0.5), iron = metal(0x3a3a40, 0.5), hide = skin(0x8a6a5a);
  const h = humanoid({ bulk: 1.48, limb: 1.3, shoulder: 1.12, skin: hide, shirt: leather(0x3a2a1e), pants: leather(0x2a1e16), sleeves: hide, forearms: rust, gloves: iron, boots: iron, hunch: 0.18, noFace: true });
  put(h.torso, G.box(0.5, 0.5, 0.04), rust, [0, 0.25, 0.2]); // apron of plates
  put(h.torso, G.box(0.34, 0.42, 0.26), iron, [0, 0.4, -0.26]); // cage on his back
  for (let i = 0; i < 3; i++) put(h.torso, G.box(0.02, 0.42, 0.02), metal(0xb0b0b8, 0.3), [-0.1 + i * 0.1, 0.4, -0.12]);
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
  const b = BUILDERS.player_deathknight(0x143044, 0x9aecff, { horns: false });
  const ice = mat(0xd4f4ff, { roughness: 0.12, metalness: 0.15, emissive: 0x2a6a8a, emissiveIntensity: 0.7, _id: "ice" });
  for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; put(b.head, G.cone(0.035, 0.28 - Math.abs(a) * 0.1, 5), ice, [Math.sin(a) * 0.16, 0.4, -Math.cos(a) * 0.05], [-0.2, 0, -a * 0.6]); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) put(b.torso, G.cone(0.04, 0.22 - i * 0.04, 5), ice, [s * (0.3 + i * 0.05), 0.65, -0.05 + i * 0.05], [0, 0, -s * (0.5 + i * 0.3)]); // shoulder ice
  b.orbit = pivot(b.body, [0, 1.0, 0]);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2; put(b.orbit, G.oct(0.07), glow(0x9ae8ff, 2.4), [Math.cos(a) * 0.65, 0, Math.sin(a) * 0.65]); }
  return b;
};

// ======================= item summons =======================
BUILDERS.bonehound = () => BUILDERS.wolf(0xe6d8c0, 0xff9a3a, { undead: true });

BUILDERS.emberwisp = () => {
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.ico(0.14, 0), glow(0xfff2c8, 3.2), [0, 0.78, 0]);
  put(body, G.sph(0.12, 8, 6), mat(0xff5a14, { transparent: true, opacity: 0.45, emissive: 0xff4a10, emissiveIntensity: 1.5, _id: "flame" }), [0, 0.7, 0], [0, 0, 0], [0.7, 1.35, 0.7]);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * PI * 2;
    put(body, G.cone(0.055, 0.36 - (i % 2) * 0.08, 5), glow(i % 2 ? 0xffc25a : 0xff4a10, 2.4), [Math.cos(a) * 0.07, 1.02, Math.sin(a) * 0.07], [Math.cos(a) * 0.35, a, Math.sin(a) * 0.3]);
  }
  eyes(body, { y: 0.8, z: 0.14, sep: 0.055, r: 0.018, color: 0xfff6d0, glowI: 3 });
  const orbit = pivot(body, [0, 0.8, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; put(orbit, G.sph(0.03, 5, 4), glow(0xffd48a, 2.8), [Math.cos(a) * 0.36, Math.sin(a * 2) * 0.06, Math.sin(a) * 0.36]); }
  return { group, body, head: core, hand: null, orbit, float: 0.28 };
};

BUILDERS.sentinel = () => {
  const stone = rock(0x8a8278), stone2 = rock(0x5e5854), rune = glow(0x6ae8d8, 2.4);
  const h = humanoid({ bulk: 1.25, limb: 1.3, shoulder: 1.15, noTorso: true, noHead: true, noBoots: true, noPelvis: true, pants: stone2, sleeves: stone, forearms: stone2, gloves: stone, skin: stone });
  put(h.hips, G.box(0.36, 0.16, 0.22), stone2, [0, 0.02, 0]);
  put(h.torso, G.box(0.46, 0.42, 0.28), stone, [0, 0.36, 0]);
  put(h.torso, G.box(0.16, 0.04, 0.02), rune, [0, 0.4, 0.16]);
  put(h.torso, G.box(0.04, 0.16, 0.02), rune, [0, 0.4, 0.16]);
  for (const a of [h.hand, h.offHand]) put(a, G.box(0.16, 0.16, 0.16), stone2, [0, -0.55, 0.02]);
  put(h.head, G.box(0.2, 0.16, 0.18), stone, [0, 0.08, 0.04]);
  put(h.head, G.box(0.08, 0.1, 0.04), stone2, [0, 0.2, 0]); // crest
  put(h.head, G.box(0.14, 0.025, 0.02), rune, [0, 0.08, 0.14]);
  h.head.position.y -= 0.08;
  h.offGrip.rotation.set(0.15, PI / 2, 0);
  shield(h.offGrip, { w: 0.55, h: 0.7, face: stone2, rim: stone, emblem: rune });
  h.stride = 8;
  return h;
};

// Frost Sprite: a cluster of floating ice crystals around a cold blue core.
BUILDERS.frostsprite = () => {
  const ice = mat(0xd8f6ff, { roughness: 0.15, metalness: 0.12, transparent: true, opacity: 0.9, emissive: 0x3a98dd, emissiveIntensity: 0.55, _id: "ice" });
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.oct(0.1), glow(0xb8f0ff, 3), [0, 0.72, 0]);
  put(body, G.oct(0.09), ice, [0, 0.98, 0], [0.2, 0.4, 0], [0.65, 1.5, 0.6]); // head shard
  put(body, G.oct(0.13), ice, [0, 0.62, 0], [0.3, 0.2, 0.4], [0.75, 1.25, 0.55]);
  for (const s of [-1, 1]) {
    put(body, G.oct(0.07), ice, [s * 0.2, 0.72, 0.02], [0, 0, s * 0.7], [0.45, 1.3, 0.35]);
    put(body, G.oct(0.08), ice, [s * 0.26, 0.98, -0.04], [0.5, s * 0.4, 0.2], [0.35, 1.4, 0.3]);
  }
  eyes(body, { y: 1.0, z: 0.07, sep: 0.035, r: 0.016, color: 0xeef8ff, glowI: 2.6 });
  const orbit = pivot(body, [0, 0.78, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; put(orbit, G.oct(0.03), glow(0xe8faff, 2.2), [Math.cos(a) * 0.38, Math.sin(a * 2) * 0.07, Math.sin(a) * 0.38]); }
  return { group, body, head: core, hand: null, orbit, float: 0.32 };
};

// Spectral Blade: a ghostly longsword hovering point-down, trailing motes.
BUILDERS.spectralblade = () => {
  const ghost = mat(0xe4dcff, { roughness: 0.25, metalness: 0.55, transparent: true, opacity: 0.82, emissive: 0x8a6aff, emissiveIntensity: 1.1, _id: "ghost" });
  const group = pivot(null), body = pivot(group);
  const blade = put(body, G.box(0.1, 0.5, 0.02), ghost, [0, 0.95, 0]);
  put(body, G.box(0.07, 0.4, 0.016), ghost, [0, 0.55, 0]);
  put(body, G.box(0.035, 0.7, 0.012), glow(0xf0e8ff, 1.8), [0, 0.75, 0.012]);
  put(body, G.cone(0.045, 0.18, 4), ghost, [0, 0.22, 0], [PI, PI / 4, 0], [1, 1, 0.3]);
  put(body, G.box(0.4, 0.05, 0.06), glow(0xc8b8ff, 1.8), [0, 1.22, 0]);
  put(body, G.cone(0.06, 0.16, 4), glow(0xc8b8ff, 1.4), [0.22, 1.22, 0], [0, 0, -PI / 2]);
  put(body, G.cone(0.06, 0.16, 4), glow(0xc8b8ff, 1.4), [-0.22, 1.22, 0], [0, 0, PI / 2]);
  put(body, G.cyl(0.028, 0.028, 0.22, 6), mat(0x3a2a5a, { roughness: 0.45, _id: "wrap" }), [0, 1.36, 0]);
  put(body, G.sph(0.05, 8, 6), glow(0xe8dcff, 2.6), [0, 1.5, 0]);
  const orbit = pivot(body, [0, 0.85, 0]);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * PI * 2; put(orbit, G.sph(0.028, 5, 4), glow(0xd0c0ff, 2.4), [Math.cos(a) * 0.28, Math.sin(i) * 0.15, Math.sin(a) * 0.28]); }
  return { group, body, head: blade, hand: null, orbit, float: 0.22 };
};

// Mire Toad: a squat, warty swamp toad with a glowing poison sac.
BUILDERS.miretoad = () => {
  const hide = skin(0x4e722c), belly = skin(0xc8b878), wart = skin(0x6e8a3a);
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.sph(0.28, 12, 10), hide, [0, 0.32, 0], [0, 0, 0], [1.2, 0.7, 1.15]);
  put(body, G.sph(0.2, 10, 8), belly, [0, 0.24, 0.1], [0, 0, 0], [1.15, 0.55, 1]);
  const puff = pivot(body, [0, 0.22, 0.28]);
  put(puff, G.sph(0.11, 10, 8), glow(0x8aff5a, 1.6), [0, 0, 0], [0, 0, 0], [1.15, 0.75, 0.7]);
  put(body, G.box(0.16, 0.03, 0.02), SOCKET, [0, 0.2, 0.32]); // mouth
  for (const s of [-1, 1]) {
    put(body, G.sph(0.07, 8, 6), hide, [s * 0.14, 0.5, 0.16]); // eyes on top, for the overhead camera
    put(body, G.sph(0.045, 6, 5), glow(0xffe04a, 2.4), [s * 0.15, 0.54, 0.2]);
    put(body, G.cap(0.055, 0.2, 5), hide, [s * 0.28, 0.14, -0.1], [0.7, 0, -s * 1.0]);
    put(body, G.cap(0.035, 0.12, 5), hide, [s * 0.18, 0.1, 0.26], [0.5, 0, -s * 0.3]);
  }
  for (let i = 0; i < 8; i++) put(body, G.sph(0.03, 5, 4), wart, [Math.cos(i * 2.2) * 0.18, 0.46, -0.05 + Math.sin(i * 2.2) * 0.14]);
  return { group, body, head: core, hand: null, puff };
};

// ---------- Legendary summons ----------
// Ember Dragon: a medium wyrm that hovers on slow wingbeats and breathes fire.
BUILDERS.dragon = () => {
  const scale = scales(0xa33a18), belly = skin(0xe8a858), horn = mat(0x24140c, { roughness: 0.45, _id: "dhorn" });
  const wingM = membrane(0x4a160c, 0x5a1808);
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
    const pts = [[0, 0], [0.95, 0.5], [1.7, 0.28], [1.45, -0.08], [1.1, 0.02], [0.85, -0.38], [0.5, -0.08], [0.22, -0.42]];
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
  const f = fur(0x5c463c), dark = fur(0x2a1e1c), iron = metal(0x6a6570, 0.4);
  const eye = glow(0xff4a1a, 3), maw = glow(0xff6a1a, 1.6);
  const group = pivot(null), body = pivot(group);
  put(body, G.cap(0.3, 0.7, 12), f, [0, 0.72, -0.08], [PI / 2, 0, 0], [1, 1, 1.05]);
  put(body, G.sph(0.36, 14, 10), f, [0, 0.8, 0.3], [0, 0, 0], [1.15, 1.05, 1]); // broad chest
  put(body, G.sph(0.24, 12, 8), dark, [0, 0.96, 0.0], [0, 0, 0], [1.1, 0.55, 2]); // mane ridge
  for (let i = 0; i < 5; i++) put(body, G.cone(0.04, 0.14, 5), dark, [0, 1.08, 0.35 - i * 0.2], [-0.3, 0, 0]); // bristles
  const heads = [-1, 0, 1].map((k) => {
    const head = pivot(body, [k * 0.38, 1.02 - Math.abs(k) * 0.06, 0.5 - Math.abs(k) * 0.02], [0, k * 0.55, k * -0.15]);
    put(head, G.sph(0.16, 10, 8), f, [0, 0.02, 0], [0, 0, 0], [1, 0.9, 1]);
    put(head, G.cyl(0.06, 0.085, 0.22, 6), f, [0, -0.02, 0.16], [PI / 2, 0, 0]);
    put(head, G.box(0.1, 0.035, 0.16), maw, [0, -0.07, 0.16]); // glowing maw
    put(head, G.sph(0.028, 6, 5), mat(0x111111, { roughness: 0.4, _id: "nose" }), [0, -0.01, 0.28]);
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
  const sc = scales(0x5a6a22), band = mat(0xe4c868, { roughness: 0.45, _id: "band" }), bellyM = skin(0xf0e2a8);
  const hoodM = membrane(0x3a4a14, 0x2a3810);
  const group = pivot(null), body = pivot(group);
  for (let i = 0; i < 3; i++) put(body, G.tor(0.42 - i * 0.1, 0.11 - i * 0.012, PI * 2, 8, 22), i % 2 ? band : sc, [0, 0.1 + i * 0.16, 0], [PI / 2, 0, 0]); // coils
  const neck = pivot(body, [0, 0.45, 0.12]);
  for (let i = 0; i < 7; i++) put(neck, G.sph(0.11 - i * 0.004, 12, 10), i % 3 === 2 ? band : sc, [0, i * 0.12, Math.sin(i * 0.5) * 0.06]);
  for (let i = 0; i < 6; i++) put(neck, G.sph(0.08, 10, 8), bellyM, [0, 0.06 + i * 0.12, 0.07 + Math.sin(i * 0.5) * 0.06], [0, 0, 0], [1, 1, 0.5]);
  // Hood: a wide flat fan behind the head with pale bands.
  const hoodPts = [[0, -0.32], [0.17, -0.2], [0.24, 0.05], [0.2, 0.25], [0.08, 0.36], [0, 0.38], [-0.08, 0.36], [-0.2, 0.25], [-0.24, 0.05], [-0.17, -0.2]];
  put(neck, G.shape(hoodPts), hoodM, [0, 0.62, -0.02], [0, 0, 0], [2.05, 1.55, 1]);
  for (const s of [-1, 1]) {
    put(neck, G.sph(0.055, 7, 5), band, [s * 0.22, 0.78, 0.01], [0, 0, 0], [1, 1.5, 0.25]);
    put(neck, G.sph(0.04, 6, 4), SOCKET, [s * 0.28, 0.7, 0.02], [0, 0, 0], [1, 1.2, 0.2]); // hood eye-spots
  }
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
  const fuzz = fur(0x8a7894), wingM = membrane(0xddd0ff, 0x6a48b0);
  const group = pivot(null), body = pivot(group);
  const core = put(body, G.cap(0.12, 0.28, 6), fuzz, [0, 0.62, 0], [PI / 2, 0, 0]);
  put(body, G.sph(0.11, 10, 8), fuzz, [0, 0.64, 0.22]);
  for (const s of [-1, 1]) {
    put(body, G.sph(0.04, 6, 5), glow(0xd8c8ff, 2.8), [s * 0.05, 0.68, 0.3]);
    put(body, G.cyl(0.008, 0.005, 0.22, 4), fuzz, [s * 0.06, 0.88, 0.28], [0.9, 0, -s * 0.5]);
    put(body, G.sph(0.02, 5, 4), fuzz, [s * 0.14, 0.98, 0.34]);
  }
  for (let i = 0; i < 3; i++) put(body, G.sph(0.028, 5, 4), glow(0x7bff9a, 2), [0, 0.6, -0.12 - i * 0.1]);
  const wings = [-1, 1].map((s) => {
    const w = pivot(body, [s * 0.08, 0.7, 0.02]);
    const pts = [[0, 0], [0.2, 0.55], [0.75, 0.8], [1.15, 0.3], [1.05, -0.05], [0.8, -0.45], [0.4, -0.1], [0.32, -0.5], [0.08, -0.15]];
    put(w, G.shape(pts.map(([x, y]) => [x * s, y])), wingM, [0, 0, 0], [PI / 2 - 0.35, 0, 0]);
    put(w, G.cyl(0.1, 0.1, 0.02, 8), glow(0x1a1030, 0.5), [s * 0.5, 0.18, 0.02], [PI / 2 - 0.35, 0, 0]);
    put(w, G.sph(0.04, 6, 4), glow(0xf4ecff, 2.2), [s * 0.5, 0.18, 0.05]);
    return w;
  });
  return { group, body, head: core, hand: null, wings, float: 0.28, wingFlap: 0.42 };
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

// A few hovering creatures carry an invisible GroundAnchor marker. Its vertices
// sit below the body (the node origin does not). Height, floor placement and
// gallery framing all ignore that marker and anything parented under it.
const GROUND_ANCHOR = "GroundAnchor";

function detachNamed(root, name) {
  const taken = [];
  const nodes = [];
  root.traverse((o) => { if (o.name === name) nodes.push(o); });
  for (const node of nodes) {
    let p = node.parent, nested = false;
    while (p) { if (p.name === name) { nested = true; break; } p = p.parent; }
    if (nested || !node.parent) continue;
    taken.push({ node, parent: node.parent });
    node.parent.remove(node);
  }
  return taken;
}

// Same Box3.setFromObject the fitter and the gallery already use, minus GroundAnchor.
export function modelBounds(object, precise = false) {
  const taken = detachNamed(object, GROUND_ANCHOR);
  const bb = new THREE.Box3().setFromObject(object, precise);
  for (const { node, parent } of taken) parent.add(node);
  return bb;
}

// World Y of the anchor marker. The helper is a point stored in the mesh, so the
// node origin is not the floor.
function anchorFloorY(model) {
  const anchor = model.getObjectByName(GROUND_ANCHOR);
  if (!anchor) return undefined;
  const bb = new THREE.Box3().setFromObject(anchor, true);
  if (bb.isEmpty()) return undefined;
  return (bb.min.y + bb.max.y) * 0.5;
}

// ---------- attack clips ----------
const FADE = 0.12; // seconds to blend between clips
const ATTACK_SPEED = [0.5, 2.2]; // enemies: how much an attack clip may be slowed or sped to land on time
const MAX_RECOVER = 0.45; // seconds of follow-through shown after a blow lands
// Heroes: keep the wind-up. The old cap (2.2x, seeked to the strike) played only a blur.
const nodeOf = (track) => THREE.PropertyBinding.parseTrackName(track.name).nodeName;

// When the blow lands in a clip: the moment the arms and spine (or the head and jaw, on
// creatures) swing fastest.
function strikeTime(clip) {
  const pick = (re) => clip.tracks.filter((t) => t.name.endsWith(".quaternion") && re.test(nodeOf(t)) && !/Thumb|Index|Middle|Ring|Pinky|Finger/.test(nodeOf(t)));
  let tracks = pick(/Arm|Hand|Spine/);
  if (!tracks.length) tracks = pick(/head|neck|jaw|spine|chest/i);
  if (!tracks.length) tracks = clip.tracks.filter((t) => t.name.endsWith(".quaternion"));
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

// Attack clips play in place: drop the root bone's drift along the floor (keeping any rise
// and fall) so the character doesn't slide or leap off its spot and snap back when the clip
// ends. `up` is the world's up direction in the root bone's own space (rigs can be rotated).
function inPlace(clip, root, up) {
  const tracks = clip.tracks.map((t) => {
    if (nodeOf(t) !== root || !t.name.endsWith(".position")) return t;
    const v = t.values.slice(), x0 = v[0], y0 = v[1], z0 = v[2];
    for (let i = 0; i < v.length; i += 3) {
      // keep only the part of the movement along `up`
      const dx = v[i] - x0, dy = v[i + 1] - y0, dz = v[i + 2] - z0, k = dx * up.x + dy * up.y + dz * up.z;
      v[i] = x0 + up.x * k; v[i + 1] = y0 + up.y * k; v[i + 2] = z0 + up.z * k;
    }
    return new THREE.VectorKeyframeTrack(t.name, t.times, v);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

// Bones an attack clip doesn't move (a cape, hair, extra rig bones) would otherwise snap to their
// rest pose while it plays; hold them where the idle/walk pose has them instead.
function fillMissing(clip, ref) {
  if (!ref) return clip;
  const have = new Set(clip.tracks.map((t) => t.name));
  const extra = ref.tracks.filter((t) => !have.has(t.name) && !t.name.endsWith(".scale")).map((t) => {
    const n = t.getValueSize(), v = Array.from(t.values.slice(0, n));
    return new t.constructor(t.name, [0], v);
  });
  return extra.length ? new THREE.AnimationClip(clip.name, clip.duration, [...clip.tracks, ...extra]) : clip;
}

// Sort a GLB's clips once per file. Attack clips get an upper-body copy (played over the
// legs of the run cycle when attacking on the move) and a strike time. Any clip beyond
// walk/run/idle can be asked for by its own name (e.g. "slam" or "whirlwind_cut").
function prepareClips(gltf, model) {
  if (gltf.userData.anim) return gltf.userData.anim;
  const all = gltf.animations;
  const find = (pool, ...names) => pool.find((c) => names.some((n) => c.name.toLowerCase().includes(n)));
  const exact = (n) => all.find((c) => c.name.toLowerCase() === n);
  const loco = (c) => /walk|run|idle|stand|breath/i.test(c.name);
  const skill = exact("skill") || all.find((c) => /^skill/i.test(c.name));
  const rest = all.filter((c) => c !== skill && !loco(c));
  // "Attack" is the basic swing. Files name it Attack, Attack_Sword_Judgment, and so on.
  // Attack_Alt is the second basic swing. Attack_old is the previous take, never played.
  const isAlt = (c) => /attack_alt/i.test(c.name);
  const isOld = (c) => /attack_old/i.test(c.name);
  const attack = exact("attack")
    || rest.find((c) => /^attack/i.test(c.name) && !isAlt(c) && !isOld(c))
    || find(rest.filter((c) => !isAlt(c) && !isOld(c)), "slash", "punch", "hit", "cast", "spell", "swing", "strike", "shoot", "stab", "chop", "bite", "pounce", "breath", "flare", "nibble", "lunge", "volley");
  const run = find(all, "run", "walk");
  // Legs = the hips and everything under the thighs.
  const legs = new Set();
  let hips = null, root = null;
  model.traverse((o) => {
    if (!o.isBone) return;
    if (!root && !o.parent?.isBone) root = o;
    if (!hips && /hips|pelvis/i.test(o.name)) hips = o.name;
    if (/upleg|thigh/i.test(o.name)) o.traverse((c) => legs.add(c.name));
  });
  // Which way is up for the root bone's movement (its parent may be rotated or scaled).
  let up = null;
  if (root) {
    model.updateMatrixWorld(true);
    const q = root.parent ? root.parent.getWorldQuaternion(new THREE.Quaternion()) : new THREE.Quaternion();
    up = new THREE.Vector3(0, 1, 0).applyQuaternion(q.invert()).normalize();
  }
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
  // Attack_old is the previous attack, kept in the file for reference only.
  const named = rest.filter((c) => c !== attack && c.name.toLowerCase() !== "attack_old");
  for (const [kind, clip] of [["attack", attack], ["skill", skill], ...named.map((c) => [c.name.toLowerCase(), c])]) {
    if (!clip) continue;
    const full = fillMissing(root ? inPlace(clip, root.name, up) : clip, anim.idle || anim.walk);
    anim.attacks[kind] = { full, upper: legs.size ? split(full, false, `${clip.name}_upper`) : null, strike: strikeTime(full) };
  }
  gltf.userData.anim = anim;
  return anim;
}

export class Avatar {
  constructor(key, height, { golden = false, tint = null } = {}) {
    this.key = key;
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
      if (golden || tint) { o.material.map = null; o.material.normalMap = null; o.material.roughnessMap = null; }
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
    // GroundAnchor stays in the scene (it marks the floor) but must not draw.
    model.traverse((o) => {
      if (o.isSkinnedMesh) o.frustumCulled = false;
      if (o.name === GROUND_ANCHOR) o.visible = false;
    });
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
      // Read the marker before modelBounds detaches it. Its point is the floor.
      const anchorY = anchorFloorY(model);
      const bb = modelBounds(model, true);
      const fit = { h: bb.max.y - bb.min.y || 1, minY: bb.min.y };
      if (anchorY !== undefined) fit.anchorY = anchorY;
      gltf.userData.fit = fit;
    }
    // Measured above in the rest pose (every clip still at zero weight); now stand idle.
    if (this.acts.idle) { this.weights.idle = 1; this.acts.idle.setEffectiveWeight(1); }
    const { h, minY, anchorY } = gltf.userData.fit;
    const s = this.height / h;
    model.scale.setScalar(s);
    if (anchorY !== undefined) {
      this._floorY = -anchorY * s;
      this.hover = 0;
    } else {
      // The dragon GLB sits on its tail. Lift it so the hover reads, then bob around that.
      this._floorY = -minY * s;
      this.hover = this.key === "dragon" ? 0.38 : 0;
    }
    model.position.y = this._floorY + this.height * this.hover;
    this.attachGlbWeapons(model);
  }

  // Held weapons from manifest.held. A character can list more than one (sword and shield).
  // Grip is the weapon origin; +Y points at the tip.
  // k undoes the armature scale so a 1 m weapon stays 1 m in the model's space.
  attachGlbWeapons(model) {
    const spec = heldByKey[this.key];
    if (!spec?.length) return;
    model.updateMatrixWorld(true);
    for (const item of spec) {
      const src = weaponCache[item.weapon];
      const hand = model.getObjectByName(item.bone);
      if (!src || !hand) { console.warn(`No ${item.weapon} for ${this.key} (${item.bone})`); continue; }
      const w = src.scene.clone(true);
      const s = new THREE.Vector3();
      hand.getWorldScale(s);
      const k = model.scale.x / (s.x || 1);
      w.scale.setScalar(k);
      if (item.rot) w.rotation.set(item.rot[0], item.rot[1], item.rot[2]);
      const palm = item.palm ?? 0.08;
      w.position.set(0, palm * k, 0);
      w.name = "held-weapon";
      // Shields stay on the arm. Blades, bows and staves leave a trail from the tip (+Y).
      w.userData.trail = !/shield/i.test(item.weapon);
      w.userData.weapon = item.weapon;
      let tip = 0.2;
      w.traverse((m) => {
        if (!m.isMesh || !m.geometry) return;
        if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
        const y = m.position.y + m.geometry.boundingBox.max.y * (m.scale.y || 1);
        if (y > tip) tip = y;
      });
      w.userData.tip = tip;
      hand.add(w);
    }
  }

  // World position of the Head bone, for breath and venom that stay as code effects.
  mouth() {
    // Dragon and the cobra use "Head". The quadruped rig names it "head".
    const head = this.body?.getObjectByName("Head") || this.body?.getObjectByName("head");
    if (!head) return null;
    this.root.updateMatrixWorld(true);
    return head.getWorldPosition(new THREE.Vector3());
  }

  // Swing at something. `kind` is "attack" (basic hit) or "skill" (a big move; falls back to the
  // attack clip); `move` names the ability or boss attack (e.g. "whirlwind_cut", "slam") so a clip
  // with that name plays for it. The blow visibly lands `hitIn` seconds from now, so wind-ups line
  // up with the game's warnings and the moment damage happens.
  // `style === "hero"` plays the clip from the wind-up at a readable speed and lunges in.
  // Enemies keep the tight hitIn sync so their tells still land on time.
  attack(kind = "attack", hitIn = 0.15, move = kind, style = null) {
    hitIn = Math.max(0.05, hitIn);
    const hero = style === "hero";
    const big = hero && kind === "skill";
    const A = this.anim?.attacks;
    const named = A && (A[move] ? move : A[this.anim.alias[move]] ? this.anim.alias[move] : null);
    let clip = !A ? null : named || (A[kind] ? kind : A.attack ? "attack" : A.skill ? "skill" : null);
    // GLBs with a second basic attack (Attack_Alt): pick one of the two at random so repeated
    // swings don't all look the same. Named moves (slam, lunge, ...) and big abilities stay on
    // the primary clip.
    if (clip === "attack" && !big && A.attack_alt && Math.random() < 0.5) clip = "attack_alt";
    if (!clip) {
      // Built-in models and rigs without an attack clip: start the 0.3s swing so its strike
      // (about 0.12s in) lands on the hit.
      this.swingDelay = Math.max(0, hitIn - 0.12);
      if (!this.swingDelay) this.swingT = 0.3;
      if (hero) this.lunge = { t: 0, dur: 0.36, strike: 0.16, dist: big ? 0.7 : 0.45, pitch: big ? 0.26 : 0.16 };
      return { strikeIn: hitIn, dur: 0.4, big };
    }
    const { full, strike } = A[clip];
    let speed, start, delay, end, strikeIn;
    if (hero) {
      // Play the wind-up. Only a long hold (the archer's draw) is trimmed, and never the strike.
      start = strike > 1.05 ? Math.max(0, strike - 0.95) : 0;
      const windup = Math.max(0.05, strike - start);
      speed = THREE.MathUtils.clamp(windup / (big ? 0.58 : 0.4), big ? 0.75 : 0.85, big ? 1.2 : 1.65);
      delay = 0;
      strikeIn = windup / speed;
      const recover = Math.min(big ? 0.55 : 0.34, Math.max(0, full.duration - strike) / speed);
      end = strikeIn + Math.max(big ? 0.28 : 0.2, recover);
    } else {
      // Speed the clip up or slow it down so the strike lands on time. If it would need to go
      // faster than that, skip into the wind-up; if slower, hold the opening pose for a moment.
      speed = THREE.MathUtils.clamp(strike / hitIn, ...ATTACK_SPEED);
      start = Math.max(0, strike - hitIn * speed);
      delay = Math.max(0, hitIn - (strike - start) / speed);
      const recover = Math.min(MAX_RECOVER, (full.duration - strike) / speed);
      strikeIn = hitIn;
      end = hitIn + Math.max(0.15, recover);
    }
    for (const k of [clip, `${clip}_up`]) {
      const a = this.acts[k];
      if (!a) continue;
      a.reset(); a.timeScale = speed; a.time = start; a.startAt(this.mixer.time + delay); a.play();
    }
    this.atk = { kind: clip, t: 0, end, strikeIn, fullBody: hero };
    // Heroes snap into the wind-up. Enemies blend faster on short tells.
    this.atkFade = hero ? 0.05 : Math.min(FADE, hitIn * 0.6);
    if (hero) this.lunge = { t: 0, dur: end, strike: strikeIn, dist: big ? 0.78 : 0.5, pitch: big ? 0.3 : 0.18 };
    return { strikeIn, dur: end, big, clip: full.name };
  }

  // Blend clips by weight toward what the character is doing now.
  blend(dt, moving) {
    const A = this.acts, W = this.weights;
    if (this.atk && (this.atk.t += dt) >= this.atk.end) this.atk = null;
    // Hero swings stay at full weight through the strike. Fading them out early (and swapping
    // in the run cycle) was hiding the clip.
    const tail = this.atk?.fullBody ? 0.06 : FADE;
    const atk = this.atk && this.atk.t < this.atk.end - tail ? this.atk.kind : null;
    const split = atk && moving && A.legs && A[`${atk}_up`] && !this.atk.fullBody;
    const target = { idle: !moving && !atk ? 1 : 0, run: moving && !atk ? 1 : 0, legs: split ? 1 : 0 };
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

  flash(color = 0xffffff, t = 0.12, intensity = 1.2) { this.flashT = t; this.flashColor = color; this.flashI = intensity; }

  // Pull back, then step through the strike. The clip itself has no root travel (attacks play
  // in place), so the lunge is what reads from the overhead camera. Root position is rewritten
  // from the gameplay position every frame, before update.
  applyLunge(dt) {
    if (!this.lunge) {
      if (this._lungeOn) { this.body.rotation.x = this._restRx || 0; this._lungeOn = false; }
      return;
    }
    const L = this.lunge;
    L.t += dt;
    const u = Math.min(1, L.t / L.dur);
    const s = Math.min(0.86, Math.max(0.2, L.strike / L.dur));
    let z, pitch;
    if (u < s) {
      const k = u / s;
      if (k < 0.4) {
        const w = Math.sin((k / 0.4) * Math.PI / 2);
        z = -L.dist * 0.3 * w;
        pitch = -L.pitch * w;
      } else {
        const w = (k - 0.4) / 0.6;
        const e = w * w * (3 - 2 * w);
        z = -L.dist * 0.3 + L.dist * 1.3 * e;
        pitch = -L.pitch * (1 - e) + L.pitch * 0.45 * e;
      }
    } else {
      const k = (u - s) / Math.max(0.001, 1 - s);
      z = L.dist * (1 - k);
      pitch = L.pitch * 0.45 * (1 - k);
    }
    const ry = this.root.rotation.y;
    this.root.position.x += Math.sin(ry) * z;
    this.root.position.z += Math.cos(ry) * z;
    if (this._restRx === undefined) this._restRx = this.body.rotation.x;
    this.body.rotation.x = this._restRx + pitch;
    this._lungeOn = true;
    if (L.t >= L.dur) { this.lunge = null; this.body.rotation.x = this._restRx || 0; this._lungeOn = false; }
  }

  update(dt, moving) {
    this.time += dt;
    const t = this.time;
    if (this.swingDelay > 0 && (this.swingDelay -= dt) <= 0) this.swingT = 0.3;
    if (this.mixer) {
      this.blend(dt, moving);
      this.mixer.update(dt);
      if (this.hover) this.body.position.y = this._floorY + this.height * this.hover + Math.sin(t * 1.5) * this.height * 0.04;
      this.applyLunge(dt);
      if (this.wiggle) {
        const amp = moving ? 0.22 : 0.05, sp = moving ? 13 : 2.5;
        for (const w of this.wiggle) { w.b.rotation.x = w.x + Math.sin(t * sp + w.ph) * amp; w.b.rotation.z = w.z + Math.cos(t * sp + w.ph) * amp * 0.5; }
      }
      // No attack clip: a quick forward lunge so attacks still read on screen.
      if (!Object.keys(this.anim.attacks).length) this.body.rotation.x = this.swingT > 0 ? Math.sin((1 - this.swingT / 0.3) * Math.PI) * 0.35 : 0;
    } else if (this.parts) {
      const p = this.parts;
      this.walk += ((moving ? 1 : 0) - this.walk) * Math.min(1, dt * 8);
      const w = this.walk, cyc = t * (p.stride || 11);
      const swinging = this.swingT > 0;
      const u = swinging ? 1 - this.swingT / 0.3 : 0;
      // Wind up, strike, recover — so an attack reads as a swing and not a twitch.
      let swing = 0;
      if (swinging) {
        if (u < 0.22) swing = -Math.sin((u / 0.22) * PI) * 0.42;
        else if (u < 0.58) swing = Math.sin(((u - 0.22) / 0.36) * PI);
        else swing = Math.sin(((1 - u) / 0.42) * PI) * 0.22;
      }
      const rest = (o) => (o.userData.bx !== undefined ? o.userData.bx : (o.userData.bx = o.rotation.x));
      if (p.body) {
        p.body.position.y = Math.abs(Math.sin(cyc)) * (p.bob ?? 0.05) * w + Math.sin(t * 2.1) * 0.012 + (p.float ? p.float + Math.sin(t * 2.4) * 0.07 : 0);
        if (!p.zombie) p.body.rotation.z = Math.sin(cyc) * 0.05 * w + Math.sin(t * 0.85) * 0.012 * (1 - w);
        if (p.torso) p.body.rotation.x = swing * (p.lunge ?? 0.16);
      }
      if (p.hips) p.hips.rotation.y = Math.sin(cyc) * 0.12 * w;
      if (p.torso) {
        p.torso.rotation.y = swing * -0.55 + Math.sin(cyc + PI) * 0.08 * w;
        p.torso.rotation.x = (p.torso.userData.hunch || 0) + Math.sin(t * 2.15) * 0.02 + swing * 0.3;
      }
      if (p.legs) p.legs.forEach((l, i) => {
        const ph = l.userData.phase ?? (i % 2 ? PI : 0);
        l.rotation.x = rest(l) + Math.sin(cyc + ph) * 0.7 * w;
      });
      if (p.zombie) {
        const reach = -1.6 + Math.sin(t * 2.2) * 0.1;
        p.hand.rotation.x = reach - Math.max(0, swing) * 0.85 + Math.sin(cyc) * 0.12 * w;
        p.offHand.rotation.x = reach - Math.max(0, swing) * 0.6 + Math.sin(cyc + PI) * 0.12 * w;
        p.hand.rotation.z = -0.28 + swing * 0.35;
        p.offHand.rotation.z = 0.28 - swing * 0.35;
        if (p.body) p.body.rotation.z = Math.sin(cyc * 0.5) * 0.11 * w + Math.sin(t * 0.9) * 0.04;
      } else {
        if (p.hand && p.hand !== p.head) p.hand.rotation.x = rest(p.hand) + (swinging ? -2.15 * swing : Math.sin(cyc + PI) * 0.5 * w + Math.sin(t * 2.1) * 0.03);
        if (p.offHand) p.offHand.rotation.x = rest(p.offHand) + (swinging ? -0.35 * swing : Math.sin(cyc) * 0.5 * w);
      }
      if (p.head && p.head !== p.body && !p.spiderLegs && (p.legs || p.hand === p.head)) {
        if (p.head.userData.by === undefined) {
          p.head.userData.bx = p.head.rotation.x;
          p.head.userData.by = p.head.rotation.y;
          p.head.userData.bz = p.head.rotation.z;
        }
        const bite = p.hand === p.head;
        p.head.rotation.y = p.head.userData.by + (bite ? Math.sin(t * 0.6) * 0.06 : Math.sin(t * 0.7) * (p.zombie ? 0.22 : 0.1));
        p.head.rotation.z = p.head.userData.bz;
        p.head.rotation.x = p.head.userData.bx + (bite ? swing * 0.55 : Math.sin(t * 0.45) * 0.035);
      }
      if (p.wings) p.wings.forEach((wg, i) => {
        if (wg.userData.bz === undefined) { wg.userData.bx = wg.rotation.x; wg.userData.bz = wg.rotation.z; }
        const s = i ? 1 : -1;
        const slow = p.wingFlap;
        const flap = Math.sin(t * (slow ? 4.2 : 13));
        const amp = slow || 0.55;
        wg.rotation.z = wg.userData.bz + s * (flap * amp + (slow ? 0.12 : 0));
        wg.rotation.x = wg.userData.bx + Math.sin(t * (slow ? 4.2 : 13) + 0.6) * amp * 0.12;
      });
      if (p.tail) p.tail.rotation.y = Math.sin(t * (p.tailRate || 3)) * (p.tailAmp || 0.32) + Math.sin(cyc) * 0.08 * w;
      if (p.jaw) {
        const idle = p.chatter ? Math.abs(Math.sin(t * 7.5)) * 0.14 : Math.max(0, Math.sin(t * 1.4)) * 0.08;
        p.jaw.rotation.x = rest(p.jaw) + (swinging ? Math.max(0, swing) * 0.45 : idle);
      }
      if (p.orbit) p.orbit.rotation.y += dt * 1.6;
      if (p.spiderLegs) {
        p.spiderLegs.forEach((l) => {
          const ph = l.userData.phase || 0;
          const s = Math.sin(cyc * 1.35 + ph);
          l.rotation.y = (l.userData.baseY ?? 0) + s * (0.26 * w + 0.04);
          l.rotation.z = (l.userData.baseZ || 0) + Math.max(0, Math.sin(cyc * 1.35 + ph + PI / 2)) * (0.32 * w + 0.03);
        });
        if (p.body) p.body.rotation.x = swing * -0.45 + Math.sin(t * 1.6) * 0.02;
      }
      if (p.wings && !p.legs && p.body && !p.spiderLegs) p.body.rotation.x = swinging ? 0.5 * swing : Math.sin(t * 2.2) * 0.05;
      if (p.cape) {
        p.cape.rotation.x = 0.1 * w + Math.sin(t * 2.6) * 0.06 + Math.sin(cyc) * 0.05 * w - swing * 0.18;
        p.cape.rotation.z = Math.sin(t * 1.7) * 0.04;
      }
      if (p.puff) { const s = 1 + Math.sin(t * 3.2) * 0.12; p.puff.scale.set(s, s * 0.85, s); }
    }
    if (this.swingT > 0) this.swingT -= dt;
    if (this.flashT > 0) {
      this.flashT -= dt;
      const on = this.flashT > 0;
      for (const s of this.materials) {
        if (on) { s.m.emissive.set(this.flashColor); s.m.emissiveIntensity = this.flashI || 1.2; }
        else { s.m.emissive.copy(s.e); s.m.emissiveIntensity = s.ei; }
      }
    }
  }

  dispose() { this.mixer?.stopAllAction(); disposeObject(this.root); }
}
