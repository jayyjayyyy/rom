import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { share } from "./dispose.js";

// Overgrowth on the dungeon walls: moss carpets on the wall tops, moss spilling over the
// edges in hanging strands, climbing ivy, moss patches and creeping moss where the wall meets the
// floor, damp streaks, mushroom clusters (some glowing on deeper floors) and cobwebs in the
// corners. Everything is drawn procedurally at start-up (no image files) and drawn with one
// instanced mesh per kind, so it costs a handful of draw calls however much there is.

const WALL_H = 3.2;

// ------------------------------------------------------------------ textures
function rand32(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Smooth tileable value noise, 0..1.
function fbm(w, h, cells, rnd, octaves = 4) {
  const out = new Float32Array(w * h);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const nx = cells << o, ny = Math.max(1, Math.round((cells * h) / w)) << o, g = new Float32Array(nx * ny);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = (x / w) * nx, fy = (y / h) * ny, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % ny) * nx + (x0 % nx)], b = g[(y0 % ny) * nx + ((x0 + 1) % nx)];
      const c = g[((y0 + 1) % ny) * nx + (x0 % nx)], d = g[((y0 + 1) % ny) * nx + ((x0 + 1) % nx)];
      out[y * w + x] += amp * (a + (b - a) * sx + (c - a + (a - b + d - c) * sx) * sy);
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function canvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return share(t);
}
// Normal map from a height field.
function normalFrom(w, h, height, strength) {
  const [c, ctx] = canvas(w, h), img = ctx.createImageData(w, h), d = img.data;
  const H = (x, y) => height[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength, l = Math.hypot(nx, ny, 1), i = (y * w + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c, false);
}

// A clump of thick cushion moss: fuzzy edges, lighter tips catching the light, darker hollows.
function mossPatch(size, seed) {
  const rnd = rand32(seed);
  const shape = fbm(size, size, 3, rnd, 4), clump = fbm(size, size, 10, rnd, 3), fuzz = fbm(size, size, 64, rnd, 2), tips = fbm(size, size, 128, rnd, 1);
  const warpX = fbm(size, size, 4, rnd, 2), warpY = fbm(size, size, 4, rnd, 2), hue = fbm(size, size, 5, rnd, 2);
  const [c, ctx] = canvas(size), img = ctx.createImageData(size, size), d = img.data;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    // Warp the outline so patches are lobed and ragged, not round.
    const dx = x / size - 0.5 + (warpX[i] - 0.5) * 0.35, dy = y / size - 0.5 + (warpY[i] - 0.5) * 0.35, r = Math.hypot(dx, dy) * 2;
    const body = shape[i] * 0.8 + (1 - r) * 0.8 + (fuzz[i] - 0.5) * 0.45 + (tips[i] - 0.5) * 0.18;
    const a = smooth(0.66, 0.7, body);
    const hgt = a * (0.45 + clump[i] * 0.55 + (tips[i] - 0.5) * 0.35);
    height[i] = hgt;
    const lit = Math.min(1, 0.35 + hgt * 0.9 + (tips[i] > 0.62 ? 0.35 : 0));
    // Dark olive in the hollows, yellow-green on the tips, patches of browner dead moss,
    // and a few rusty spore stalks.
    const h2 = hue[i], dead = smooth(0.58, 0.72, h2);
    let R = 26 + 62 * lit, G = 36 + 80 * lit, B = 14 + 22 * lit;
    R = R + (R * 0.18 + 4) * dead; G = G * (1 - dead * 0.08); B = B * (1 - dead * 0.05);
    if (h2 < 0.38) { R *= 0.85; G *= 1.05; } // fresher, greener patches
    if (tips[i] > 0.82 && fuzz[i] > 0.6) { R += 28; G += 14; }
    if (clump[i] < 0.3) { R *= 0.72; G *= 0.76; B *= 0.8; }
    d[i * 4] = R; d[i * 4 + 1] = G; d[i * 4 + 2] = B; d[i * 4 + 3] = a * 255;
  }
  ctx.putImageData(img, 0, 0);
  return { map: tex(c), normalMap: normalFrom(size, size, height, 5) };
}

// Hanging moss / roots spilling down from the top of a wall. Top of the texture = top of the wall.
function hangingMoss(w, h, seed) {
  const rnd = rand32(seed);
  const [c, ctx] = canvas(w, h);
  const [hc, hctx] = canvas(w, h); // height (grey) for the normal map
  hctx.fillStyle = "#000"; hctx.fillRect(0, 0, w, h);
  // A dense mat along the top that the strands hang from.
  const mat = fbm(w, 64, 6, rnd, 3);
  const top = ctx.createImageData(w, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < w; x++) {
    const edge = 1 - Math.pow(Math.abs(x / w - 0.5) * 2, 3);
    const i = y * w + x, a = smooth(0.15, 0.45, mat[i] * 0.9 + (1 - y / 64) * 0.7 * edge - 0.2 - (1 - edge) * 0.3);
    const lit = 0.4 + mat[i] * 0.6;
    top.data[i * 4] = 24 + 60 * lit; top.data[i * 4 + 1] = 46 + 88 * lit; top.data[i * 4 + 2] = 16 + 24 * lit; top.data[i * 4 + 3] = a * 255;
  }
  ctx.putImageData(top, 0, 0);
  // Strands: long, thin, swaying, tapering to nothing. Some greener, some grey like old man's beard.
  for (let s = 0; s < 150; s++) {
    // Bell-shaped spread: dense and long in the middle, sparse and short at the sides.
    const u = (rnd() + rnd() + rnd()) / 3, mid = 1 - Math.abs(u - 0.5) * 2;
    let x = u * w;
    const len = h * (0.12 + Math.pow(rnd(), 0.8) * 0.88 * (0.3 + 0.7 * mid)), width = 1.5 + rnd() * 4.5, sway = (rnd() - 0.5) * 0.08, ph = rnd() * 6;
    const grey = rnd() < 0.35, lit = 0.5 + rnd() * 0.5;
    const col = grey ? [110 * lit + 30, 122 * lit + 30, 92 * lit + 20] : [36 + 60 * lit, 62 + 90 * lit, 22 + 30 * lit];
    for (let y = 8 + rnd() * 30; y < len; y += 2) {
      const k = y / len, wdt = width * (1 - k * 0.85);
      x += Math.sin(y * 0.02 + ph) * 0.6 + sway;
      const a = (1 - Math.pow(k, 3)) * 0.95;
      ctx.fillStyle = `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a})`;
      ctx.fillRect(((x % w) + w) % w - wdt / 2, y, wdt, 3);
      hctx.fillStyle = `rgba(255,255,255,${a})`; hctx.fillRect(((x % w) + w) % w - wdt / 4, y, wdt / 2, 3);
      // Little side tufts along the strand.
      if (rnd() < 0.08) { ctx.fillRect(((x % w) + w) % w + (rnd() < 0.5 ? -1 : 1) * wdt, y, wdt * 0.8, 6 + rnd() * 8); }
    }
  }
  const hd = hctx.getImageData(0, 0, w, h).data, height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) height[i] = hd[i * 4] / 255;
  return { map: tex(c), normalMap: normalFrom(w, h, height, 3) };
}

// Climbing ivy: woody vines branching up the wall with layered leaves. Bottom of texture = floor.
function ivy(w, h, seed) {
  const rnd = rand32(seed);
  const [c, ctx] = canvas(w, h);
  const leaves = [];
  const vine = (x, y, dir, len, thick, depth) => {
    ctx.strokeStyle = depth ? "#3a2e1c" : "#46361f"; ctx.lineCap = "round";
    for (let i = 0; i < len; i++) {
      const nx = x + Math.cos(dir) * 6, ny = y + Math.sin(dir) * 6;
      ctx.lineWidth = Math.max(1, thick * (1 - i / len));
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny; dir += (rnd() - 0.5) * 0.5; dir = dir * 0.85 + (-Math.PI / 2) * 0.15; // keep climbing
      if (rnd() < 0.55) leaves.push([x + (rnd() - 0.5) * 14, y + (rnd() - 0.5) * 10, 9 + rnd() * 12 * (1 - i / len * 0.5), rnd() * Math.PI * 2]);
      if (depth < 2 && rnd() < 0.06) vine(x, y, dir + (rnd() < 0.5 ? -1 : 1) * (0.6 + rnd() * 0.6), len * 0.45, thick * 0.6, depth + 1);
      if (y < 0) break;
    }
  };
  for (let v = 0; v < 3; v++) vine(w * (0.2 + v * 0.3 + (rnd() - 0.5) * 0.15), h + 4, -Math.PI / 2, 60 + rnd() * 40, 7, 0);
  // Leaves: three-pointed ivy leaves, darker underneath, a light vein.
  leaves.sort(() => rnd() - 0.5);
  for (const [x, y, s, a] of leaves) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    const g = 70 + rnd() * 70, dark = rnd() < 0.3;
    ctx.fillStyle = dark ? `rgb(${18 + rnd() * 10},${50 + rnd() * 20},${16 + rnd() * 10})` : `rgb(${30 + rnd() * 30},${g},${20 + rnd() * 20})`;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.4);
    ctx.quadraticCurveTo(-s * 0.9, s * 0.2, -s * 0.75, -s * 0.25);
    ctx.quadraticCurveTo(-s * 0.35, -s * 0.2, -s * 0.15, -s * 0.5);
    ctx.quadraticCurveTo(0, -s * 1.05, s * 0.15, -s * 0.5);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.2, s * 0.75, -s * 0.25);
    ctx.quadraticCurveTo(s * 0.9, s * 0.2, 0, s * 0.4);
    ctx.fill();
    ctx.strokeStyle = "rgba(170,200,120,0.35)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, s * 0.35); ctx.lineTo(0, -s * 0.7); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.55, -s * 0.2); ctx.moveTo(0, 0); ctx.lineTo(s * 0.55, -s * 0.2); ctx.stroke();
    ctx.restore();
  }
  // Height from alpha (leaves stand off the wall) for some relief.
  const d = ctx.getImageData(0, 0, w, h).data, height = new Float32Array(w * h);
  for (let i = 0; i < height.length; i++) height[i] = d[i * 4 + 3] / 255 * (0.6 + d[i * 4 + 1] / 400);
  return { map: tex(c), normalMap: normalFrom(w, h, height, 2.5) };
}

// Dark damp streak running down from a seep in the wall.
function stain(w, h, seed) {
  const rnd = rand32(seed), n = fbm(w, h, 4, rnd, 4);
  const [c, ctx] = canvas(w, h), img = ctx.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, cx = Math.abs(x / w - 0.5) * 2 + (n[i] - 0.5) * 0.7;
    const a = (1 - smooth(0.35, 0.9, cx)) * smooth(0, 0.08, y / h) * (1 - smooth(0.6, 1, y / h)) * (0.55 + n[i] * 0.45);
    const algae = n[i] > 0.62 ? 1 : 0;
    d[i * 4] = 18 + algae * 10; d[i * 4 + 1] = 20 + algae * 26; d[i * 4 + 2] = 16; d[i * 4 + 3] = a * 200;
  }
  ctx.putImageData(img, 0, 0);
  return tex(c);
}

// Corner cobweb: radial threads with sagging spiral rings. Corner at (0,0).
function cobweb(size, seed) {
  const rnd = rand32(seed);
  const [c, ctx] = canvas(size);
  ctx.strokeStyle = "rgba(235,235,230,0.75)"; ctx.lineWidth = 1.3;
  const spokes = 9, ang = [];
  for (let i = 0; i < spokes; i++) ang.push((i / (spokes - 1)) * (Math.PI / 2) + (rnd() - 0.5) * 0.08);
  for (const a of ang) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * size * 1.05, Math.sin(a) * size * 1.05); ctx.stroke(); }
  ctx.lineWidth = 0.9;
  for (let r = 14; r < size * 0.95; r += 9 + rnd() * 7) {
    ctx.strokeStyle = `rgba(230,230,225,${0.35 + rnd() * 0.35})`;
    ctx.beginPath();
    for (let i = 0; i < spokes - 1; i++) {
      const a0 = ang[i], a1 = ang[i + 1], am = (a0 + a1) / 2, sag = r * (0.86 + rnd() * 0.05);
      ctx.moveTo(Math.cos(a0) * r, Math.sin(a0) * r);
      ctx.quadraticCurveTo(Math.cos(am) * sag, Math.sin(am) * sag, Math.cos(a1) * r, Math.sin(a1) * r);
    }
    ctx.stroke();
  }
  // A couple of torn, drooping strands.
  ctx.strokeStyle = "rgba(220,220,215,0.4)";
  for (let k = 0; k < 4; k++) { const x = rnd() * size * 0.7, y = rnd() * size * 0.7; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 10, y + 30, x + rnd() * 20, y + 50 + rnd() * 40); ctx.stroke(); }
  return tex(c);
}

let kit;
function getKit() {
  if (kit) return kit;
  const moss = mossPatch(512, 9101), moss2 = mossPatch(512, 9707), hang = hangingMoss(256, 512, 9202), vines = ivy(256, 512, 9303);
  const std = (o) => share(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, alphaTest: 0.45, side: THREE.DoubleSide, ...o }));
  kit = {
    mossMat: std({ map: moss.map, normalMap: moss.normalMap, normalScale: new THREE.Vector2(1.4, 1.4) }),
    mossMat2: std({ map: moss2.map, normalMap: moss2.normalMap, normalScale: new THREE.Vector2(1.4, 1.4) }),
    hangMat: std({ map: hang.map, normalMap: hang.normalMap, alphaTest: 0.35 }),
    ivyMat: std({ map: vines.map, normalMap: vines.normalMap, alphaTest: 0.5 }),
    stainMat: share(new THREE.MeshBasicMaterial({ map: stain(128, 512, 9404), transparent: true, depthWrite: false, opacity: 0.85 })),
    webMat: share(new THREE.MeshBasicMaterial({ map: cobweb(256, 9505), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.6 })),
    shroomMat: share(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })),
    glowMat: share(new THREE.MeshBasicMaterial({ vertexColors: true })), // unlit, so they glow (and bloom on High/Ultra)
    plane: share(new THREE.PlaneGeometry(1, 1)),
    // Plane hanging down from its top edge.
    hangPlane: share(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0)),
    // Plane standing up from its bottom edge.
    standPlane: share(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)),
    // Quarter-circle web filling a corner (corner at the origin).
    webGeo: share(new THREE.PlaneGeometry(1, 1).translate(0.5, -0.5, 0)),
    shroomGeo: share(mushroomCluster(false)),
    glowGeo: share(mushroomCluster(true)),
  };
  return kit;
}

// A cluster of 4-6 mushrooms in one geometry (stems pale, caps brown or glowing teal).
function mushroomCluster(glow) {
  const rnd = rand32(glow ? 77 : 55), parts = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const s = 0.5 + rnd() * 0.7, x = (rnd() - 0.5) * 0.45, z = (rnd() - 0.5) * 0.35, hgt = 0.16 * s + rnd() * 0.12 * s;
    const stem = new THREE.CylinderGeometry(0.025 * s, 0.035 * s, hgt, 6).translate(x, hgt / 2, z);
    const cap = new THREE.SphereGeometry(0.09 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1).translate(x, hgt, z);
    const paint = (g, c) => { const col = new THREE.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let k = 0; k < a.length; k += 3) { a[k] = col.r; a[k + 1] = col.g; a[k + 2] = col.b; } g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
    paint(stem, glow ? 0x3a6a6a : 0xd8ccb0);
    paint(cap, glow ? (rnd() < 0.5 ? 0x40e8ff : 0x7affc8) : rnd() < 0.5 ? 0x7a4a28 : 0xa0602a);
    parts.push(stem.toNonIndexed(), cap.toNonIndexed());
  }
  return mergeGeometries(parts);
}

// ------------------------------------------------------------------ placement
// walls: [[x, y], ...] wall tiles that touch the floor. isFloor(x, y). rng: seeded random.
// torches: positions to keep clear. floor: dungeon depth (more glowing mushrooms deeper).
export function buildWallDecor(group, { walls, isFloor, rng, torches, floor = 1, TILE = 2, density = 1 }) {
  const k = getKit();
  const lists = { capMoss: [], capMoss2: [], hang: [], ivy: [], facePatch: [], stain: [], creep: [], shroom: [], glow: [], web: [] };
  const nearTorch = (x, z) => torches.some((t) => Math.abs(t.x - x) < 1.3 && Math.abs(t.z - z) < 1.3);
  const chance = (p) => rng() < p * density;
  const glowP = Math.min(0.6, 0.05 + floor * 0.025); // share of mushroom clusters that glow
  const isWall = (x, y) => !isFloor(x, y);

  for (const [x, y] of walls) {
    const cx = x * TILE + TILE / 2, cz = y * TILE + TILE / 2;
    // Moss carpets on the wall tops, sometimes several overlapping into a big growth.
    if (chance(0.42)) {
      const n = 1 + (rng() < 0.4 ? 1 : 0);
      for (let i = 0; i < n; i++) (rng() < 0.5 ? lists.capMoss : lists.capMoss2).push({ x: cx + (rng() - 0.5) * 1.6, y: WALL_H + 0.012 + i * 0.004, z: cz + (rng() - 0.5) * 1.6, s: 1.1 + rng() * 1.3, r: rng() * Math.PI * 2 });
    }
    // Faces that look onto the floor. The camera looks from +z, so south faces (oy = +1) are the
    // ones you see most; side faces get less, north faces (hidden behind the wall) get nothing.
    for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0]]) {
      if (!isFloor(x + ox, y + oy)) continue;
      const fx = cx + ox * (TILE / 2), fz = cz + oy * (TILE / 2), rot = Math.atan2(ox, oy);
      const along = (t) => ({ x: fx + (oy ? t : 0), z: fz + (ox ? t : 0) }); // slide along the face
      const out = (d) => ({ x: ox * d, z: oy * d });                         // push out from the face
      const south = oy === 1, w = south ? 1 : 0.6;
      if (nearTorch(fx, fz)) continue;
      // Moss spilling over the top edge in hanging strands.
      if (chance(0.38 * w)) { const p = along((rng() - 0.5) * 1.2), o = out(0.03 + rng() * 0.02); lists.hang.push({ x: p.x + o.x, y: WALL_H + 0.05, z: p.z + o.z, sx: 0.9 + rng() * 1.0, sy: 0.9 + rng() * 1.7, r: rot }); if (rng() < 0.7) lists.capMoss.push({ x: fx - ox * 0.45, y: WALL_H + 0.014, z: fz - oy * 0.45, s: 1 + rng() * 0.6, r: rng() * 6 }); }
      // Ivy climbing from the floor.
      if (chance(0.13 * w)) { const p = along((rng() - 0.5) * 0.9), o = out(0.05); lists.ivy.push({ x: p.x + o.x, y: 0, z: p.z + o.z, sx: 1.2 + rng() * 0.9, sy: 1.6 + rng() * 1.5, r: rot }); }
      // Damp streaks under seeps.
      if (chance(0.16 * w)) { const p = along((rng() - 0.5) * 1.4), o = out(0.015); lists.stain.push({ x: p.x + o.x, y: WALL_H - 0.2 - rng() * 0.6, z: p.z + o.z, sx: 0.4 + rng() * 0.5, sy: 1.6 + rng() * 1.2, r: rot }); }
      // Moss patches low on the face, where it's damp.
      if (chance(0.3 * w)) { const p = along((rng() - 0.5) * 1.4), o = out(0.025); lists.facePatch.push({ x: p.x + o.x, y: 0.15 + Math.pow(rng(), 1.8) * 1.1, z: p.z + o.z, s: 0.7 + rng() * 0.9, r: rot, spin: rng() * 6 }); }
      // Moss and mushrooms where the wall meets the floor.
      // Moss creeping across the floor from the foot of the wall (half of it tucked under the wall).
      if (chance(0.36)) { const p = along((rng() - 0.5) * 1.4), o = out(0.25 + rng() * 0.3); lists.creep.push({ x: p.x + o.x, z: p.z + o.z, sx: 1.2 + rng() * 1.2, sz: 0.9 + rng() * 0.9, r: rot, spin: (rng() - 0.5) * 0.6, y: 0.008 + rng() * 0.004 }); }
      if (chance(0.09)) { const p = along((rng() - 0.5) * 1.4), o = out(0.25 + rng() * 0.15); (rng() < glowP ? lists.glow : lists.shroom).push({ x: p.x + o.x, z: p.z + o.z, s: 0.8 + rng() * 0.9, r: rng() * 6 }); }
    }
  }
  // Cobwebs in inside corners: a floor tile with walls on two touching sides (only corners the camera sees).
  const seen = new Set();
  for (const [x, y] of walls) for (const [ox, oy] of [[0, 1], [1, 0], [-1, 0]]) {
    const fx = x + ox, fy = y + oy;
    if (!isFloor(fx, fy) || seen.has(fy * 9999 + fx)) continue;
    seen.add(fy * 9999 + fx);
    // Corner where the north wall meets a side wall.
    for (const sx of [-1, 1]) {
      if (isWall(fx, fy - 1) && isWall(fx + sx, fy) && chance(0.35)) {
        const s = 0.9 + rng() * 0.8;
        lists.web.push({ x: fx * TILE + TILE / 2 + sx * (TILE / 2 - 0.02), y: WALL_H - 0.05, z: fy * TILE + 0.02, s, sx });
      }
    }
  }

  const dummy = new THREE.Object3D(), col = new THREE.Color();
  const add = (geo, mat, list, place, tint) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => { dummy.position.set(0, 0, 0); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); place(it); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); if (tint) { tint(it, col); m.setColorAt(i, col); } });
    m.receiveShadow = true;
    group.add(m);
  };
  const green = (it, c) => { const v = 0.78 + rng() * 0.3; c.setRGB(v * (0.9 + rng() * 0.15), v, v * (0.85 + rng() * 0.15)); };
  const flat = (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(-Math.PI / 2, 0, it.r); dummy.scale.set(it.s, it.s * (0.75 + ((it.r * 7) % 0.5)), 1); };
  add(k.plane, k.mossMat, lists.capMoss, flat, green);
  add(k.plane, k.mossMat2, lists.capMoss2, flat, green);
  add(k.hangPlane, k.hangMat, lists.hang, (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.y = it.r; dummy.scale.set(it.sx, it.sy, 1); }, green);
  add(k.standPlane, k.ivyMat, lists.ivy, (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.y = it.r; dummy.scale.set(it.sx, it.sy, 1); }, green);
  add(k.hangPlane, k.stainMat, lists.stain, (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.y = it.r; dummy.scale.set(it.sx, it.sy, 1); });
  add(k.plane, k.mossMat, lists.facePatch, (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(0, it.r, 0); dummy.rotateZ(it.spin); dummy.scale.set(it.s, it.s * 0.7, 1); }, green);
  add(k.plane, k.mossMat2, lists.creep, (it) => { dummy.position.set(it.x, it.y, it.z); dummy.rotation.set(-Math.PI / 2, 0, it.r + it.spin); dummy.scale.set(it.sx, it.sz, 1); }, green);
  add(k.shroomGeo, k.shroomMat, lists.shroom, (it) => { dummy.position.set(it.x, 0, it.z); dummy.rotation.y = it.r; dummy.scale.setScalar(it.s); });
  add(k.glowGeo, k.glowMat, lists.glow, (it) => { dummy.position.set(it.x, 0, it.z); dummy.rotation.y = it.r; dummy.scale.setScalar(it.s); });
  // Webs: a square plane tilted across the corner, hanging down from the top.
  add(k.webGeo, k.webMat, lists.web, (it) => {
    dummy.position.set(it.x, it.y, it.z);
    dummy.rotation.set(0, it.sx > 0 ? (-3 * Math.PI) / 4 : -Math.PI / 4, 0);
    dummy.scale.set(it.s, it.s, 1);
  });
  return Object.fromEntries(Object.entries(lists).map(([n, l]) => [n, l.length]));
}
