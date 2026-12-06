import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Building blocks for the stand-in character models.
// Parts are built from simple shapes, then each moving part (pivot) is merged into
// a handful of meshes so a whole character costs only a few draw calls.

const matCache = new Map();
export function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05, ...opts }));
  return matCache.get(k);
}
export const metal = (c, rough = 0.35) => mat(c, { metalness: 0.75, roughness: rough });
export const cloth = (c) => mat(c, { roughness: 0.95 });
export const leather = (c) => mat(c, { roughness: 0.7, metalness: 0.05 });
export const glow = (c, i = 1.8) => mat(c, { emissive: c, emissiveIntensity: i });
export const twoSided = (c, opts = {}) => mat(c, { side: THREE.DoubleSide, ...opts });

// geometry shorthands
export const G = {
  box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  sph: (r, ws = 14, hs = 10, ...rest) => new THREE.SphereGeometry(r, ws, hs, ...rest),
  hemi: (r, ws = 14) => new THREE.SphereGeometry(r, ws, 7, 0, Math.PI * 2, 0, Math.PI / 2),
  cyl: (rt, rb, h, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s),
  tube: (rt, rb, h, s = 14) => new THREE.CylinderGeometry(rt, rb, h, s, 1, true),
  cone: (r, h, s = 12) => new THREE.ConeGeometry(r, h, s),
  cap: (r, len, s = 10) => new THREE.CapsuleGeometry(r, len, 4, s),
  tor: (r, t, arc = Math.PI * 2, rs = 6, ts = 18) => new THREE.TorusGeometry(r, t, rs, ts, arc),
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
  const skin = o.skin ?? mat(0xd8a982, { roughness: 0.7 });
  const shirt = o.shirt ?? cloth(0x7a6a5a), pants = o.pants ?? cloth(0x3a3028);
  const boots = o.boots ?? leather(0x2a1e16), gloves = o.gloves ?? skin;
  const group = pivot(null);
  const body = pivot(group);
  const hipY = 0.88 * L;

  const hips = pivot(body, [0, hipY, 0]);
  if (!o.noPelvis) put(hips, G.cyl(0.15 * b, 0.14 * b, 0.18), pants, [0, 0.02, 0], [0, 0, 0], [1, 1, 0.8]);
  const legs = [-1, 1].map((s) => {
    const leg = pivot(hips, [s * 0.1 * b, 0, 0]);
    put(leg, G.cap(0.075 * limb * b, 0.26 * L), pants, [0, -0.22 * L, 0]);
    put(leg, G.cap(0.064 * limb * b, 0.28 * L), pants, [0, -0.6 * L, 0]);
    if (!o.noBoots) {
      put(leg, G.cyl(0.075 * limb * b, 0.08 * limb * b, 0.2 * L), boots, [0, -0.74 * L, 0]);
      put(leg, G.box(0.13 * b, 0.09, 0.24), boots, [0, -hipY + 0.045, 0.045]);
    }
    return leg;
  });

  const torso = pivot(body, [0, hipY, 0], [o.hunch ?? 0, 0, 0]);
  if (!o.noTorso) {
    put(torso, G.cyl(0.21 * b, 0.155 * b, 0.36), shirt, [0, 0.36, 0], [0, 0, 0], [1, 1, 0.72]);
    put(torso, G.cyl(0.16 * b, 0.15 * b, 0.2), shirt, [0, 0.12, 0], [0, 0, 0], [1, 1, 0.75]);
    put(torso, G.sph(0.21 * b, 14, 8), shirt, [0, 0.52, 0], [0, 0, 0], [1, 0.45, 0.72]); // shoulders
  }

  const head = pivot(torso, [0, 0.6, 0]);
  head.scale.setScalar(o.headScale ?? 1.25); // slightly chunky heads read better from the top-down camera
  put(head, G.cyl(0.055, 0.065, 0.12), skin, [0, 0.02, 0]);
  const hr = o.headR ?? 0.155;
  if (!o.noHead) {
    put(head, G.sph(hr, 16, 12), skin, [0, 0.19, 0.005], [0, 0, 0], [1, 1.08, 1.02]);
    const eye = o.eyes ?? mat(0x1a1410, { roughness: 0.3 });
    put(head, G.sph(0.021, 8, 6), eye, [-0.055, 0.2, hr * 0.9]);
    put(head, G.sph(0.021, 8, 6), eye, [0.055, 0.2, hr * 0.9]);
    put(head, G.cone(0.025, 0.06, 6), skin, [0, 0.16, hr + 0.01], [Math.PI / 2, 0, 0]);
  }

  const arm = (s) => {
    const a = pivot(torso, [s * (0.22 * b + 0.06), 0.5, 0]);
    put(a, G.cap(0.062 * limb * b, 0.2), o.sleeves ?? shirt, [0, -0.14, 0]);
    put(a, G.cap(0.055 * limb * b, 0.2), o.forearms ?? o.sleeves ?? shirt, [0, -0.4, 0]);
    put(a, G.sph(0.06 * limb * b, 10, 8), gloves, [0, -0.56, 0.01], [0, 0, 0], [1, 1.1, 0.9]);
    const grip = pivot(a, [0, -0.57, 0.02]);
    return { a, grip };
  };
  const R = arm(1), Lf = arm(-1);
  return { group, body, hips, torso, head, hand: R.a, offHand: Lf.a, grip: R.grip, offGrip: Lf.grip, legs };
}

// ------------------------------------------------------------------
// Weapons and gear. All point "up" along +y from the grip; tilt with the grip's rotation.
// ------------------------------------------------------------------
export function sword(parent, { len = 0.95, width = 0.07, blade = metal(0xd8dde6, 0.25), guard = metal(0x8a6a2a, 0.4), handle = leather(0x2a1a10), curve = 0, glowEdge = null } = {}) {
  const g = new THREE.Group(); parent.add(g);
  put(g, G.cyl(0.025, 0.025, 0.22, 8), handle, [0, -0.04, 0]);
  put(g, G.sph(0.035, 8, 6), guard, [0, -0.16, 0]);
  put(g, G.box(width * 3, 0.035, 0.07), guard, [0, 0.08, 0]);
  const bl = put(g, G.box(width, len, 0.022), blade, [0, 0.1 + len / 2, 0], [0, 0, curve]);
  put(g, G.cone(width * 0.72, 0.12, 4), blade, [Math.sin(-curve) * len / 2, 0.1 + len + 0.05, 0], [0, Math.PI / 4, curve], [1, 1, 0.3]);
  if (glowEdge) put(g, G.box(width * 0.28, len * 0.85, 0.026), glowEdge, [0, 0.1 + len / 2, 0], [0, 0, curve]);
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
export const skirt = (top, bottom, h, s = 16) => new THREE.CylinderGeometry(top, bottom, h, s, 1, true);

export function shield(parent, { w = 0.55, h = 0.75, face = metal(0x6a4a2a, 0.5), rim = metal(0xa8a8b0), emblem = null, round = false } = {}) {
  const g = new THREE.Group(); parent.add(g);
  if (round) {
    put(g, G.cyl(w / 2, w / 2, 0.06, 18), face, [0, 0, 0], [Math.PI / 2, 0, 0]);
    put(g, G.tor(w / 2, 0.025, Math.PI * 2, 6, 20), rim, [0, 0, 0]);
    put(g, G.hemi(0.08, 10), rim, [0, 0, 0.03], [Math.PI / 2, 0, 0]);
  } else {
    put(g, G.box(w, h, 0.06), face);
    put(g, G.box(w + 0.04, 0.05, 0.08), rim, [0, h / 2, 0]); put(g, G.box(w + 0.04, 0.05, 0.08), rim, [0, -h / 2, 0]);
    put(g, G.box(0.05, h, 0.08), rim, [w / 2, 0, 0]); put(g, G.box(0.05, h, 0.08), rim, [-w / 2, 0, 0]);
    put(g, G.cone(w / 2 + 0.02, 0.22, 4), face, [0, -h / 2 - 0.1, 0], [Math.PI, Math.PI / 4, 0], [1, 1, 0.12]);
    if (emblem) { put(g, G.box(0.08, h * 0.6, 0.02), emblem, [0, 0.02, 0.04]); put(g, G.box(w * 0.55, 0.08, 0.02), emblem, [0, 0.12, 0.04]); }
  }
  return g;
}

export function staff(parent, { len = 1.7, wood = leather(0x5a3b22), orb = glow(0xa98bff, 2.4), crystal = true } = {}) {
  const g = new THREE.Group(); parent.add(g);
  put(g, G.cyl(0.026, 0.034, len, 8), wood, [0, len * 0.3, 0]);
  const top = len * 0.8;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; put(g, G.cone(0.025, 0.24, 5), wood, [Math.cos(a) * 0.06, top + 0.08, Math.sin(a) * 0.06], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); }
  if (crystal) put(g, G.oct(0.09), orb, [0, top + 0.2, 0], [0, 0, 0], [1, 1.5, 1]);
  else put(g, G.sph(0.09, 12, 10), orb, [0, top + 0.18, 0]);
  return g;
}

export function crown(parent, at = [0, 0.32, 0], r = 0.15, c = 0xffc23a) {
  const gold = metal(c, 0.3);
  put(parent, G.tube(r, r * 1.05, 0.07, 16), gold, at);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    put(parent, G.cone(0.03, 0.11, 4), gold, [at[0] + Math.cos(a) * r, at[1] + 0.08, at[2] + Math.sin(a) * r]);
    if (i % 2 === 0) put(parent, G.sph(0.018, 6, 4), glow(0xff3a3a, 1.6), [at[0] + Math.cos(a) * r * 1.03, at[1], at[2] + Math.sin(a) * r * 1.03]);
  }
}

// Tattered cloth strip set (capes, robes).
export function tatters(parent, { y = 1.4, z = -0.17, w = 0.5, len = 0.9, n = 5, material, sway = 0.08 }) {
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / (n - 1)) * i;
    const l = len * (0.8 + ((i * 37) % 10) / 40);
    put(parent, G.box(w / n + 0.015, l, 0.02), material, [x, y - l / 2, z - Math.abs(x) * 0.15], [sway * (i % 2 ? 1 : -1), 0, 0]);
  }
}

export function pauldron(parent, s, { r = 0.13, material, spikes = 0, spikeMat } = {}) {
  put(parent, G.hemi(r, 14), material, [s * 0.02, 0.04, 0], [0, 0, -s * 0.35], [1.1, 0.9, 1]);
  put(parent, G.tor(r * 0.95, 0.018, Math.PI * 2, 4, 16), material, [s * 0.02, 0.03, 0], [Math.PI / 2, 0, -s * 0.35]);
  for (let i = 0; i < spikes; i++) put(parent, G.cone(0.035, 0.18, 6), spikeMat ?? material, [s * (0.05 + i * 0.03), 0.12 + i * 0.02, -0.02 + i * 0.05], [0, 0, -s * (0.5 + i * 0.25)]);
}
