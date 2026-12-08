import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Building blocks for the stand-in character models.
// Parts are built from simple shapes, then each moving part (pivot) is merged into
// a handful of meshes so a whole character costs only a few draw calls.
// Large surfaces share a few procedural textures (cloth, leather, metal, skin, bone,
// fur, rock, scales) so they read as worn materials without extra geometry.

const matCache = new Map();
const NRM = new THREE.Vector2(0.28, 0.28);

function cacheKey(color, opts) {
  const bits = [String(color)];
  for (const k of Object.keys(opts).sort()) {
    const v = opts[k];
    if (v && v.isTexture) bits.push(k + ":" + v.uuid);
    else if (v && v.isVector2) bits.push(k + ":" + v.x + "," + v.y);
    else bits.push(k + ":" + v);
  }
  return bits.join("|");
}

export function mat(color, opts = {}) {
  const { _id, ...rest } = opts;
  const k = (_id ? _id + "|" : "") + cacheKey(color, rest);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...rest }));
  return matCache.get(k);
}

let texTried = false;
let texCache = null;

function hash(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, cells) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const tx = x - x0, ty = y - y0;
  const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
  const h = (ix, iy) => hash(((ix % cells) + cells) % cells, ((iy % cells) + cells) % cells);
  const a = h(x0, y0), b = h(x0 + 1, y0), c = h(x0, y0 + 1), d = h(x0 + 1, y0 + 1);
  return a + (b - a) * sx + (c - a + (a - b + d - c) * sx) * sy;
}
function fbm(x, y, cells, oct = 4) {
  let a = 0, f = 1, w = 1, s = 0;
  for (let i = 0; i < oct; i++) { a += w * vnoise(x * f, y * f, cells * f); s += w; w *= 0.5; f *= 2; }
  return a / s;
}

function canvasTex(size, fn, srgb, repeat = 1) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const [r, g, b] = fn(x, y);
    const i = (y * size + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 4;
  return t;
}
function heightTex(size, sample, strength, repeat) {
  const H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) H[y * size + x] = sample(x, y);
  const at = (x, y) => H[((y + size) % size) * size + ((x + size) % size)];
  return canvasTex(size, (x, y) => {
    const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
    const ny = (at(x, y - 1) - at(x, y + 1)) * strength;
    const l = Math.hypot(nx, ny, 1) || 1;
    return [(nx / l * 0.5 + 0.5) * 255, (ny / l * 0.5 + 0.5) * 255, (1 / l * 0.5 + 0.5) * 255];
  }, false, repeat);
}
const clamp = (v) => Math.max(0, Math.min(255, v | 0));

function buildTextures() {
  const S = 128;
  const clothH = (x, y) => {
    const weave = ((x % 4 < 2) !== (y % 4 < 2)) ? 0.15 : 0;
    return fbm(x / S * 6, y / S * 6, 6, 3) * 0.7 + weave;
  };
  const leatherH = (x, y) => fbm(x / S * 10, y / S * 10, 10, 4) + (Math.abs((x + y * 0.2) % 17 - 8) < 0.6 ? -0.35 : 0);
  const skinH = (x, y) => fbm(x / S * 5, y / S * 5, 5, 3) * 0.8 + fbm(x / S * 24, y / S * 24, 24, 2) * 0.2;
  const furH = (x, y) => fbm(x / S * 5, y / S * 5, 5, 3);
  const rockH = (x, y) => fbm(x / S * 4, y / S * 4, 4, 4);
  const scaleH = (x, y) => {
    const fx = (x % 14) / 14, fy = (y % 14) / 14;
    const d = Math.abs(fx - 0.5) + Math.abs(fy - 0.5);
    return d > 0.42 ? 0.15 : 0.85 - d;
  };
  // Albedo stays near white. sRGB values much below ~230 become a dark multiply
  // and muddy the palette under the dungeon's dim lights. Normals carry the detail.
  const gray = (n, lift = 244, gain = 16) => { const v = clamp(lift + (n - 0.5) * gain); return [v, v, v]; };
  return {
    clothC: canvasTex(S, (x, y) => gray(clothH(x, y)), true, 2),
    clothN: heightTex(S, clothH, 1.4, 2),
    leatherC: canvasTex(S, (x, y) => gray(leatherH(x, y), 240, 20), true, 2),
    leatherN: heightTex(S, leatherH, 1.6, 2),
    skinC: canvasTex(S, (x, y) => gray(skinH(x, y), 246, 12), true, 2),
    skinN: heightTex(S, skinH, 1.1, 2),
    boneC: canvasTex(S, (x, y) => {
      const n = fbm(x / S * 8, y / S * 8, 8, 3);
      const crack = Math.abs(Math.sin(x * 0.17 + y * 0.05)) < 0.05;
      return gray(crack ? 0 : n, 236, 22);
    }, true, 2),
    boneN: heightTex(S, (x, y) => fbm(x / S * 8, y / S * 8, 8, 3), 1.4, 2),
    furC: canvasTex(S, (x, y) => gray(furH(x, y), 238, 22), true, 2),
    furN: heightTex(S, furH, 1.2, 2),
    rockC: canvasTex(S, (x, y) => gray(rockH(x, y), 232, 28), true, 2),
    rockN: heightTex(S, rockH, 2.2, 2),
    scaleC: canvasTex(S, (x, y) => {
      const groove = scaleH(x, y) < 0.35;
      const v = groove ? 214 : 252;
      return [v, v, v];
    }, true, 3),
    scaleN: heightTex(S, scaleH, 2.0, 3),
    metalC: canvasTex(S, (x, y) => {
      const scratch = (y % 11 === 0 && hash(x, 3) > 0.62) || (x % 29 === 0 && hash(2, y) > 0.78);
      return gray(scratch ? 0 : 0.7, 248, 10);
    }, true, 2),
    metalR: canvasTex(S, (x, y) => {
      const scratch = (y % 11 === 0 && hash(x, 3) > 0.5) || (x % 29 === 0 && hash(2, y) > 0.72);
      const v = scratch ? 210 : 40 + fbm(x / S * 8, y / S * 8, 8, 2) * 50;
      return [v, v, v];
    }, false, 2),
  };
}

function maps() {
  if (texTried) return texCache;
  texTried = true;
  try {
    if (typeof document === "undefined") return null;
    texCache = buildTextures();
  } catch (e) { console.warn("Stand-in textures skipped", e); texCache = null; }
  return texCache;
}
function slots(id, pairs) {
  const m = maps();
  const o = { _id: id };
  if (m) for (const [slot, name] of pairs) if (m[name]) o[slot] = m[name];
  return o;
}

export const metal = (c, rough = 0.32) => mat(c, { metalness: 0.78, roughness: rough, ...slots("metal", [["map", "metalC"], ["roughnessMap", "metalR"]]) });
export const cloth = (c) => mat(c, { roughness: 0.94, metalness: 0, normalScale: NRM, ...slots("cloth", [["map", "clothC"], ["normalMap", "clothN"]]) });
export const leather = (c) => mat(c, { roughness: 0.62, metalness: 0.08, normalScale: NRM, ...slots("leather", [["map", "leatherC"], ["normalMap", "leatherN"]]) });
export const skin = (c) => mat(c, { roughness: 0.7, metalness: 0.02, normalScale: new THREE.Vector2(0.22, 0.22), ...slots("skin", [["map", "skinC"], ["normalMap", "skinN"]]) });
export const bone = (c) => mat(c, { roughness: 0.55, metalness: 0.08, normalScale: NRM, ...slots("bone", [["map", "boneC"], ["normalMap", "boneN"]]) });
export const fur = (c) => mat(c, { roughness: 0.95, metalness: 0, normalScale: new THREE.Vector2(0.25, 0.25), ...slots("fur", [["map", "furC"], ["normalMap", "furN"]]) });
export const rock = (c) => mat(c, { roughness: 0.96, metalness: 0.04, normalScale: new THREE.Vector2(0.45, 0.45), ...slots("rock", [["map", "rockC"], ["normalMap", "rockN"]]) });
export const scales = (c) => mat(c, { roughness: 0.42, metalness: 0.22, normalScale: new THREE.Vector2(0.4, 0.4), ...slots("scales", [["map", "scaleC"], ["normalMap", "scaleN"]]) });
export const glow = (c, i = 1.8) => mat(c, { emissive: c, emissiveIntensity: i, roughness: 0.4 });
export const twoSided = (c, opts = {}) => mat(c, { side: THREE.DoubleSide, ...opts });
export const fabric = (c, opts = {}) => mat(c, { side: THREE.DoubleSide, roughness: 0.96, normalScale: NRM, ...slots("fabric", [["map", "clothC"], ["normalMap", "clothN"]]), ...opts });
export const membrane = (c, em = 0) => mat(c, { side: THREE.DoubleSide, roughness: 0.62, emissive: em, emissiveIntensity: em ? 0.4 : 0, _id: "mem" + em });

// geometry shorthands
export const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  sph: (r, ws = 12, hs = 8, ...rest) => new THREE.SphereGeometry(r, ws, hs, ...rest),
  hemi: (r, ws = 12) => new THREE.SphereGeometry(r, ws, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s),
  tube: (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s, 1, true),
  cone: (r, h, s = 8) => new THREE.ConeGeometry(r, h, s),
  cap: (r, len, s = 7) => new THREE.CapsuleGeometry(r, len, 3, s),
  tor: (r, t, arc = Math.PI * 2, rs = 5, ts = 14) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  oct: (r) => new THREE.OctahedronGeometry(r),
  ico: (r, d = 0) => new THREE.IcosahedronGeometry(r, d),
  dode: (r) => new THREE.DodecahedronGeometry(r),
  shape: (pts) => { const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) s.lineTo(x, y); return new THREE.ShapeGeometry(s); },
};

// Add a mesh to parent. at = [x, y, z], rot = [x, y, z], scale = number | [x, y, z]
export function put(parent, geo, material, at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...at); m.rotation.set(...rot);
  if (Array.isArray(scale)) m.scale.set(...scale); else m.scale.setScalar(scale);
  parent.add(m);
  return m;
}

// A joint that animates (arm, leg, wing, head...). Pivots stay separate when baked.
export function pivot(parent, at = [0, 0, 0], rot = [0, 0, 0]) {
  const g = new THREE.Group();
  g.userData.pivot = true;
  g.position.set(...at); g.rotation.set(...rot);
  parent?.add(g);
  return g;
}

// A non-moving attachment point (merged into its parent joint when baked).
export function spot(parent, at = [0, 0, 0], rot = [0, 0, 0]) {
  const g = new THREE.Group();
  g.position.set(...at); g.rotation.set(...rot);
  parent.add(g);
  return g;
}

// Merge every static mesh under each pivot into one mesh per material.
export function bake(root) {
  root.updateMatrixWorld(true);
  const pivots = [];
  root.traverse((o) => { if (o === root || o.userData.pivot) pivots.push(o); });
  for (const pv of pivots) {
    // Pivots tucked inside plain groups move up to their nearest pivot first.
    const lost = [];
    const findPivots = (o) => { for (const c of o.children) { if (c.userData.pivot) lost.push(c); else findPivots(c); } };
    for (const c of pv.children) if (!c.userData.pivot) findPivots(c);
    for (const p of lost) pv.attach(p);

    const inv = new THREE.Matrix4().copy(pv.matrixWorld).invert();
    const byMat = new Map();
    const collect = (o) => {
      for (const c of o.children) {
        if (c.userData.pivot) continue;
        if (c.isMesh) {
          let g = c.geometry.index ? c.geometry.toNonIndexed() : c.geometry.clone();
          for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(k)) g.deleteAttribute(k);
          if (!g.attributes.uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
          g.clearGroups();
          g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld));
          if (!byMat.has(c.material)) byMat.set(c.material, []);
          byMat.get(c.material).push(g);
          c.geometry.dispose();
        }
        collect(c);
      }
    };
    collect(pv);
    for (const c of [...pv.children]) if (!c.userData.pivot) pv.remove(c);
    for (const [m, geos] of byMat) {
      const merged = mergeGeometries(geos, false);
      for (const g of geos) g.dispose();
      if (merged) pv.add(new THREE.Mesh(merged, m));
    }
  }
  return root;
}

// ------------------------------------------------------------------
// Humanoid rig (~1.85 tall, facing +z, feet at y = 0).
// Returns joints the animator uses: body, torso, head, hand (right arm), offHand (left arm),
// grip / offGrip (where weapons attach), legs [left, right].
// ------------------------------------------------------------------
export function humanoid(o = {}) {
  const b = (o.bulk ?? 1) * 1.08, limb = (o.limb ?? 1) * 1.25, L = o.legLen ?? 1;
  const armLen = o.armLen ?? 1, shoulder = o.shoulder ?? 1;
  const skinM = o.skin ?? skin(0xd8a982);
  const shirt = o.shirt ?? cloth(0x7a6a5a), pants = o.pants ?? cloth(0x3a3028);
  const boots = o.boots ?? leather(0x2a1e16), gloves = o.gloves ?? skinM;
  const group = pivot(null);
  const body = pivot(group);
  const hipY = 0.88 * L;

  const hips = pivot(body, [0, hipY, 0]);
  if (!o.noPelvis) put(hips, G.cyl(0.16 * b, 0.15 * b, 0.16), pants, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.78]);
  const legs = [-1, 1].map((s) => {
    const leg = pivot(hips, [s * 0.11 * b, 0, 0]);
    put(leg, G.cap(0.082 * limb * b, 0.2 * L, 6), pants, [0, -0.18 * L, 0]);
    put(leg, G.sph(0.07 * limb * b, 8, 6), pants, [0, -0.34 * L, 0.02]); // knee
    put(leg, G.cap(0.058 * limb * b, 0.22 * L, 6), pants, [0, -0.56 * L, 0]);
    if (!o.noBoots) {
      put(leg, G.cyl(0.07 * limb * b, 0.08 * limb * b, 0.16 * L, 8), boots, [0, -0.72 * L, 0]);
      put(leg, G.box(0.12 * b, 0.07, 0.16), boots, [0, -hipY + 0.07, -0.02]); // heel
      put(leg, G.box(0.115 * b, 0.055, 0.16), boots, [0, -hipY + 0.055, 0.12]); // toe
    }
    return leg;
  });

  const torso = pivot(body, [0, hipY, 0], [o.hunch ?? 0, 0, 0]);
  torso.userData.hunch = o.hunch ?? 0;
  if (!o.noTorso) {
    put(torso, G.cyl(0.145 * b, 0.15 * b, 0.16, 10), shirt, [0, 0.1, 0], [0, 0, 0], [1, 1, 0.78]); // waist
    put(torso, G.cyl(0.22 * b, 0.16 * b, 0.26, 10), shirt, [0, 0.3, 0.015], [0, 0, 0], [1, 1, 0.66]); // chest
    put(torso, G.sph(0.11 * b, 8, 6), shirt, [0, 0.34, 0.09], [0, 0, 0], [1.35, 0.85, 0.5]); // breastplate
    put(torso, G.sph(0.2 * b, 10, 7), shirt, [0, 0.5, 0], [0, 0, 0], [1.18, 0.38, 0.74]); // shoulders
    put(torso, G.cyl(0.07 * b, 0.09 * b, 0.08, 8), shirt, [0, 0.56, 0.01]); // collar
  }

  const head = pivot(torso, [0, 0.6, 0]);
  head.scale.setScalar(o.headScale ?? 1.25); // slightly chunky heads read better from the top-down camera
  put(head, G.cyl(0.055, 0.07, 0.1, 8), skinM, [0, 0.04, 0]);
  const hr = o.headR ?? 0.155;
  if (!o.noHead) {
    put(head, G.sph(hr, 14, 10), skinM, [0, 0.19, 0.005], [0, 0, 0], [1, 1.06, 1.02]);
    if (!o.noFace) {
      const eye = o.eyes ?? mat(0x1a1410, { roughness: 0.35 });
      const socket = mat(0x120e0c, { roughness: 1, _id: "socket" });
      const glowEye = (eye.emissiveIntensity || 0) > 1;
      for (const s of [-1, 1]) {
        put(head, G.sph(0.03, 7, 5), socket, [s * 0.055, 0.2, hr * 0.72]);
        put(head, G.sph(glowEye ? 0.02 : 0.016, 7, 5), eye, [s * 0.055, 0.202, hr * 0.9]);
      }
      put(head, G.box(0.12, 0.02, 0.03), skinM, [0, 0.245, hr * 0.7]); // brow
      if (!o.noNose) put(head, G.cone(0.02, 0.05, 5), skinM, [0, 0.155, hr + 0.015], [Math.PI / 2, 0, 0]);
      if (!o.noMouth) put(head, G.box(0.055, 0.012, 0.016), mat(0x5a3030, { roughness: 0.7, _id: "lip" }), [0, 0.115, hr * 0.92]);
    }
  }

  const arm = (s) => {
    const a = pivot(torso, [s * (0.2 * b * shoulder + 0.07), 0.5, 0]);
    a.rotation.x = s > 0 ? -0.18 : -0.12; // a little off the body, so weapons read
    put(a, G.cap(0.06 * limb * b, 0.15 * armLen, 6), o.sleeves ?? shirt, [0, -0.12 * armLen, 0]);
    put(a, G.sph(0.05 * limb * b, 7, 5), o.sleeves ?? shirt, [0, -0.24 * armLen, 0.01]); // elbow
    put(a, G.cap(0.048 * limb * b, 0.15 * armLen, 6), o.forearms ?? o.sleeves ?? shirt, [0, -0.38 * armLen, 0]);
    put(a, G.sph(0.05 * limb * b, 7, 5), gloves, [0, -0.52 * armLen, 0.02], [0.35, 0, 0], [1.15, 0.7, 0.6]);
    put(a, G.sph(0.026 * limb * b, 6, 4), gloves, [s * 0.045, -0.47 * armLen, 0.045]); // thumb
    const grip = pivot(a, [0, -0.55 * armLen, 0.03]);
    return { a, grip };
  };
  const R = arm(1), Lf = arm(-1);
  return { group, body, hips, torso, head, hand: R.a, offHand: Lf.a, grip: R.grip, offGrip: Lf.grip, legs };
}

// ------------------------------------------------------------------
// Weapons and gear. All point "up" along +y from the grip; tilt with the grip's rotation.
// ------------------------------------------------------------------
export function sword(parent, { len = 0.95, width = 0.07, blade = metal(0xd8dde6, 0.22), guard = metal(0x8a6a2a, 0.35), handle = leather(0x2a1a10), curve = 0, glowEdge = null } = {}) {
  const g = new THREE.Group(); parent.add(g);
  put(g, G.cyl(0.022, 0.026, 0.2, 7), handle, [0, -0.02, 0]);
  put(g, G.sph(0.032, 7, 5), guard, [0, -0.14, 0]);
  put(g, G.box(width * 3.1, 0.04, 0.06), guard, [0, 0.08, 0]);
  put(g, G.box(width * 0.7, 0.05, 0.07), guard, [0, 0.08, 0]); // raised cross
  const bl = put(g, G.box(width, len, 0.028), blade, [0, 0.12 + len / 2, 0], [0, 0, curve]);
  put(g, G.box(width * 0.28, len * 0.86, 0.012), blade, [0, 0.14 + len / 2, 0.016], [0, 0, curve]); // ridge
  put(g, G.cone(width * 0.7, 0.14, 4), blade, [Math.sin(-curve) * len * 0.5, 0.12 + len + 0.04, 0], [0, Math.PI / 4, curve], [1, 1, 0.35]);
  if (glowEdge) put(g, G.box(width * 0.5, len * 0.82, 0.034), glowEdge, [0, 0.14 + len / 2, 0], [0, 0, curve]);
  return { group: g, blade: bl };
}

export function katana(parent) {
  const g = new THREE.Group(); parent.add(g);
  put(g, G.cyl(0.022, 0.022, 0.26, 8), mat(0x1a1a22), [0, -0.05, 0]);
  for (let i = 0; i < 4; i++) put(g, G.tor(0.024, 0.006, Math.PI * 2, 4, 8), mat(0xe8e0d0), [0, -0.14 + i * 0.06, 0], [Math.PI / 2, 0, 0]);
  put(g, G.cyl(0.06, 0.06, 0.015, 12), metal(0x6a5a2a, 0.4), [0, 0.09, 0]);
  const blade = metal(0xe8eef6, 0.18);
  for (let i = 0; i < 6; i++) put(g, G.box(0.034, 0.18, 0.012), blade, [i * i * 0.0022, 0.18 + i * 0.165, 0], [0, 0, -i * 0.022]);
  return g;
}

// Skirt / robe / tassets: wide at the bottom.
export const skirt = (top, bottom, h, s = 14) => new THREE.CylinderGeometry(top, bottom, h, s, 1, true);

export function shield(parent, { w = 0.55, h = 0.75, face = metal(0x6a4a2a, 0.5), rim = metal(0xa8a8b0), emblem = null, round = false } = {}) {
  const g = new THREE.Group(); parent.add(g);
  if (round) {
    put(g, G.cyl(w / 2, w / 2, 0.05, 14), face, [0, 0, 0], [Math.PI / 2, 0, 0]);
    put(g, G.tor(w / 2 - 0.01, 0.028, Math.PI * 2, 5, 16), rim, [0, 0, 0.01]);
    put(g, G.hemi(0.07, 8), rim, [0, 0, 0.035], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(g, G.sph(0.018, 5, 4), rim, [Math.cos(a) * (w / 2 - 0.04), Math.sin(a) * (w / 2 - 0.04), 0.04]); }
  } else {
    put(g, G.box(w, h * 0.78, 0.05), face, [0, h * 0.08, 0]);
    put(g, G.cone(w * 0.52, h * 0.38, 4), face, [0, -h * 0.32, 0], [Math.PI, Math.PI / 4, 0], [1, 1, 0.14]);
    put(g, G.box(w + 0.04, 0.045, 0.07), rim, [0, h * 0.46, 0]);
    put(g, G.box(0.045, h * 0.78, 0.07), rim, [w / 2, h * 0.08, 0]);
    put(g, G.box(0.045, h * 0.78, 0.07), rim, [-w / 2, h * 0.08, 0]);
    for (const [x, y] of [[1, 1], [1, -0.2], [-1, 1], [-1, -0.2]]) put(g, G.sph(0.02, 5, 4), rim, [x * w * 0.4, y * h * 0.36, 0.04]);
    if (emblem) { put(g, G.box(0.07, h * 0.48, 0.02), emblem, [0, 0.08, 0.04]); put(g, G.box(w * 0.42, 0.07, 0.02), emblem, [0, 0.18, 0.04]); }
  }
  return g;
}

export function staff(parent, { len = 1.7, wood = leather(0x5a3b22), orb = glow(0xa98bff, 2.4), crystal = true } = {}) {
  const g = new THREE.Group(); parent.add(g);
  put(g, G.cyl(0.025, 0.034, len, 7), wood, [0, len * 0.28, 0]);
  put(g, G.tor(0.05, 0.016, Math.PI * 2, 4, 10), metal(0xc8a050, 0.35), [0, len * 0.55, 0], [Math.PI / 2, 0, 0]);
  const top = len * 0.78;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; put(g, G.cone(0.022, 0.22, 5), wood, [Math.cos(a) * 0.06, top + 0.06, Math.sin(a) * 0.06], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); }
  if (crystal) put(g, G.oct(0.09), orb, [0, top + 0.2, 0], [0, 0.4, 0.2], [1, 1.45, 1]);
  else put(g, G.sph(0.09, 10, 8), orb, [0, top + 0.18, 0]);
  return g;
}

export function crown(parent, at = [0, 0.32, 0], r = 0.15, c = 0xffc23a) {
  const gold = metal(c, 0.28);
  put(parent, G.tube(r, r * 1.04, 0.06, 12), gold, at);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tall = i % 2 === 0;
    put(parent, G.cone(tall ? 0.028 : 0.02, tall ? 0.14 : 0.08, 4), gold, [at[0] + Math.cos(a) * r, at[1] + (tall ? 0.09 : 0.06), at[2] + Math.sin(a) * r]);
    if (tall) put(parent, G.sph(0.016, 5, 4), glow(0xff3a3a, 1.6), [at[0] + Math.cos(a) * r, at[1] + 0.16, at[2] + Math.sin(a) * r]);
  }
}

// Tattered cloth strip set (capes, robes).
export function tatters(parent, { y = 1.4, z = -0.17, w = 0.5, len = 0.9, n = 5, material, sway = 0.08 }) {
  const count = Math.max(2, n);
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + (w / (count - 1)) * i;
    const l = len * (0.78 + ((i * 37) % 10) / 28);
    put(parent, G.box(w / count + 0.012, l, 0.018), material, [x, y - l / 2, z - Math.abs(x) * 0.12], [sway * (i % 2 ? 1 : -1), 0, (i - (count - 1) / 2) * 0.04]);
  }
}

// A cape hung from a joint so it can sway. Strips hang below the pivot.
export function hungCape(parent, opts) {
  const p = pivot(parent, [0, opts.y ?? 0.55, opts.z ?? -0.16]);
  tatters(p, { ...opts, y: 0, z: 0, sway: opts.sway ?? 0.05 });
  return p;
}

export function pauldron(parent, s, { r = 0.13, material, spikes = 0, spikeMat } = {}) {
  put(parent, G.hemi(r, 10), material, [s * 0.02, 0.04, 0], [0, 0, -s * 0.4], [1.15, 0.85, 1.05]);
  put(parent, G.tor(r * 0.9, 0.016, Math.PI, 4, 10), material, [s * 0.02, 0.02, 0.02], [Math.PI / 2, 0, -s * 0.4]);
  for (let i = 0; i < spikes; i++) put(parent, G.cone(0.03, 0.16 + i * 0.02, 5), spikeMat ?? material, [s * (0.04 + i * 0.035), 0.1 + i * 0.03, 0.02], [-0.4, 0, -s * (0.45 + i * 0.28)]);
}

const PI = Math.PI;

// Hood with a drooping tail. Sits on a head joint.
export function hood(parent, material, { y = 0.2, r = 0.2, tail = 0.26 } = {}) {
  put(parent, G.sph(r, 12, 8, PI * 0.55, PI * 1.9, 0, PI * 0.58), material, [0, y, -0.02]);
  put(parent, G.cone(r * 0.4, tail, 6), material, [0, y - 0.02, -r * 0.85], [-1.2, 0, 0]);
}

// A short cap of hair, for living heads.
export function hair(parent, color, { y = 0.25, r = 0.162 } = {}) {
  put(parent, G.sph(r, 10, 7, 0, PI * 2, 0, PI * 0.46), mat(color, { roughness: 0.9, _id: "hair" + color }), [0, y, -0.01]);
}

// Glowing eyes set into dark sockets.
export function eyes(parent, { y = 0.2, z = 0.14, sep = 0.05, r = 0.026, color = 0xffd23a, glowI = 2.8 } = {}) {
  const sock = mat(0x100c0a, { roughness: 1, _id: "socket" });
  for (const s of [-1, 1]) {
    put(parent, G.sph(r * 1.25, 7, 5), sock, [s * sep, y, z - r * 0.2]);
    put(parent, G.sph(r, 7, 5), glow(color, glowI), [s * sep, y, z + r * 0.35]);
  }
}

export function claws(parent, material, { n = 3, len = 0.18, y = 0.06 } = {}) {
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.032;
    put(parent, G.cone(0.014, len, 4), material, [x, y, 0.02], [0.65, 0, x * 4]);
  }
}

// Tall bow in the off hand, with a nocked arrow so it reads as a bow from the side.
export function longbow(parent, { scale = 1, wood, string, wrap } = {}) {
  wood = wood ?? leather(0x6b4a28);
  string = string ?? mat(0xe6dcc0, { roughness: 0.45, _id: "string" });
  wrap = wrap ?? leather(0x2a1a10);
  const s = scale;
  put(parent, G.tor(0.56 * s, 0.016, PI * 0.92, 4, 18), wood, [0, 0.02 * s, 0], [0, PI / 2, PI / 2 + 0.08]);
  put(parent, G.cyl(0.0035, 0.0035, 1.02 * s, 3), string, [0, 0.02 * s, -0.1 * s]);
  put(parent, G.cyl(0.026 * s, 0.026 * s, 0.14 * s, 6), wrap, [0, 0.02 * s, 0]);
  // nocked arrow along the aim
  put(parent, G.cyl(0.007, 0.007, 0.62 * s, 4), wood, [0, 0.02 * s, -0.02 * s], [PI / 2, 0, 0]);
  put(parent, G.cone(0.016, 0.07 * s, 4), metal(0xd0d4dc, 0.3), [0, 0.02 * s, 0.32 * s], [PI / 2, 0, 0]);
  put(parent, G.cone(0.028, 0.09 * s, 4), mat(0xf0e6d2, { roughness: 0.8, _id: "fletch" }), [0, 0.02 * s, -0.28 * s], [-PI / 2, 0, 0]);
}

export function quiver(parent, { x = 0.14, y = 0.42, z = -0.16, leatherM, fletch, n = 4 } = {}) {
  leatherM = leatherM ?? leather(0x6a4a2a);
  fletch = fletch ?? mat(0xf0e6d2, { roughness: 0.8, _id: "fletch" });
  put(parent, G.cyl(0.065, 0.05, 0.42, 8), leatherM, [x, y, z], [0.4, 0.2, -0.35]);
  for (let i = 0; i < n; i++) put(parent, G.cone(0.022, 0.09, 4), fletch, [x + 0.02 + (i - 1.5) * 0.02, y + 0.26, z - 0.08], [0.4, 0.2, -0.35]);
}
