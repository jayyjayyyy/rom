import * as THREE from "three";
import { share } from "./dispose.js";

// Procedural textures drawn once at start-up (no image files to download).

function canvas(size) { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d")]; }

function noise(ctx, size, amount, alpha) {
  const img = ctx.getImageData(0, 0, size, size), d = img.data;
  for (let i = 0; i < d.length; i += 4) { const n = (Math.random() - 0.5) * amount; d[i] += n; d[i + 1] += n; d[i + 2] += n; d[i + 3] = alpha ?? d[i + 3]; }
  ctx.putImageData(img, 0, 0);
}

function finish(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return share(t);
}

// ---------- stone generator (pixels, so we can derive a normal map for real surface relief) ----------
function rand32(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Tileable value noise, 0..1. cells = features across the texture.
function valueNoise(size, cells, rnd, octaves = 3) {
  const out = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const n = cells << o, g = new Float32Array(n * n);
    for (let i = 0; i < g.length; i++) g[i] = rnd();
    const step = size / n;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / step, fy = y / step, x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = g[(y0 % n) * n + (x0 % n)], b = g[(y0 % n) * n + ((x0 + 1) % n)];
      const c = g[((y0 + 1) % n) * n + (x0 % n)], d = g[((y0 + 1) % n) * n + ((x0 + 1) % n)];
      out[y * size + x] += amp * (a + (b - a) * sx + (c - a + (a - b + d - c) * sx) * sy);
    }
    total += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

// Stones: list of {x, y, w, h, tone}. Returns height (0 = mortar, ~1 = stone face) and stone index per pixel.
function stoneField(size, stones, bevel, rnd) {
  const height = new Float32Array(size * size), id = new Int16Array(size * size).fill(-1);
  const grain = valueNoise(size, 16, rnd, 3);
  stones.forEach((s, k) => {
    const bump = 0.75 + rnd() * 0.25, tilt = (rnd() - 0.5) * 0.25, tiltY = (rnd() - 0.5) * 0.25;
    // Slightly rounded, chipped corners.
    const chip = 2 + rnd() * bevel;
    for (let y = Math.max(0, s.y); y < Math.min(size, s.y + s.h); y++) for (let x = Math.max(0, s.x); x < Math.min(size, s.x + s.w); x++) {
      const dx = Math.min(x - s.x, s.x + s.w - 1 - x), dy = Math.min(y - s.y, s.y + s.h - 1 - y);
      const g = grain[y * size + x];
      let d = Math.min(dx, dy) - (g - 0.5) * bevel * 0.9; // ragged edges
      if (dx < chip && dy < chip) d = Math.min(d, Math.hypot(chip - dx, chip - dy) > chip ? -1 : d);
      if (d <= 0) continue;
      const e = Math.min(1, d / bevel), edge = e * e * (3 - 2 * e);
      const i = y * size + x;
      height[i] = edge * (bump + tilt * ((x - s.x) / s.w - 0.5) + tiltY * ((y - s.y) / s.h - 0.5)) * (0.82 + g * 0.3);
      id[i] = k;
    }
  });
  return { height, id };
}

function cracks(size, height, rnd, count, maxLen) {
  for (let c = 0; c < count; c++) {
    let x = rnd() * size, y = rnd() * size, a = rnd() * Math.PI * 2;
    const len = maxLen * (0.4 + rnd() * 0.6);
    for (let s = 0; s < len; s++) {
      a += (rnd() - 0.5) * 0.6; x += Math.cos(a); y += Math.sin(a);
      const xi = ((Math.round(x) % size) + size) % size, yi = ((Math.round(y) % size) + size) % size;
      height[yi * size + xi] *= 0.35;
      if (rnd() < 0.5) height[yi * size + ((xi + 1) % size)] *= 0.7;
    }
  }
}

// Height field -> tangent-space normal map canvas (tileable).
function normalCanvas(size, height, strength) {
  const [c, ctx] = canvas(size), img = ctx.createImageData(size, size), d = img.data;
  const H = (x, y) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const nx = (H(x - 1, y) - H(x + 1, y)) * strength, ny = (H(x, y + 1) - H(x, y - 1)) * strength;
    const l = Math.hypot(nx, ny, 1), i = (y * size + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function colorCanvas(size, fn) {
  const [c, ctx] = canvas(size), img = ctx.createImageData(size, size), d = img.data;
  for (let i = 0; i < size * size; i++) { const [r, g, b] = fn(i); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 255; }
  ctx.putImageData(img, 0, 0);
  return c;
}

const mix = (a, b, t) => a + (b - a) * t;

// Floor: one tile of irregular flagstones (3-6 slabs), recessed mortar, cracks, grime and moss.
function makeFloor(size, seed) {
  const rnd = rand32(seed), stones = [];
  const split = (x, y, w, h, depth) => {
    if (depth > 1 || (w < size * 0.45 && h < size * 0.45) || (depth > 0 && rnd() < 0.3)) { stones.push({ x, y, w, h, tone: rnd() }); return; }
    if (w > h * (0.8 + rnd() * 0.4)) { const c = Math.round(w * (0.35 + rnd() * 0.3)); split(x, y, c, h, depth + 1); split(x + c, y, w - c, h, depth + 1); }
    else { const c = Math.round(h * (0.35 + rnd() * 0.3)); split(x, y, w, c, depth + 1); split(x, y + c, w, h - c, depth + 1); }
  };
  split(0, 0, size, size, 0);
  // Mortar gap: shrink each stone a little (the tile edge also gets a gap, matching its neighbours).
  for (const s of stones) { s.x += 3; s.y += 3; s.w -= 6; s.h -= 6; }
  const { height, id } = stoneField(size, stones, 9, rnd);
  cracks(size, height, rnd, 5, size * 0.4);
  const dirt = valueNoise(size, 4, rnd, 4), moss = valueNoise(size, 6, rnd, 3), speck = valueNoise(size, 64, rnd, 1);
  const color = colorCanvas(size, (i) => {
    const h = height[i], k = id[i];
    if (k < 0) { const m = moss[i] > 0.58 ? 1 : 0; return [mix(62, 50, m), mix(55, 60, m), mix(48, 34, m)]; } // mortar
    const tone = stones[k].tone, g = dirt[i], sp = speck[i];
    let r = 128 + tone * 30 + (sp - 0.5) * 40, gg = r * 0.95, b = r * 0.88;
    const shade = 0.72 + h * 0.32;
    const grime = Math.max(0, g - 0.45) * 1.4;
    r = r * shade * (1 - grime * 0.45); gg = gg * shade * (1 - grime * 0.42); b = b * shade * (1 - grime * 0.4);
    const mo = Math.max(0, moss[i] - 0.62) * 3 * (1 - h * 0.6);
    return [mix(r, 52, mo), mix(gg, 70, mo), mix(b, 34, mo)];
  });
  return { map: finish(color), normalMap: finish(normalCanvas(size, height, 3.2), false) };
}

// Wall face: courses of rough cut stone blocks. v = 0 is the top of the wall, v = 1 the floor.
function makeWall(size, seed) {
  const rnd = rand32(seed), stones = [];
  const rows = 6, rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -Math.round(rnd() * size * 0.2);
    while (x < size) { const w = Math.round(size * (0.22 + rnd() * 0.2)); stones.push({ x: x + 4, y: Math.round(r * rh) + 4, w: w - 8, h: Math.round(rh) - 8, tone: rnd() }); x += w; }
  }
  // Tileable horizontally: copy stones that run off the right edge onto the left.
  for (const s of [...stones]) if (s.x + s.w > size) stones.push({ ...s, x: s.x - size });
  const { height, id } = stoneField(size, stones, 12, rnd);
  cracks(size, height, rnd, 5, size * 0.25);
  const dirt = valueNoise(size, 4, rnd, 4), moss = valueNoise(size, 5, rnd, 3), speck = valueNoise(size, 64, rnd, 1);
  const color = colorCanvas(size, (i) => {
    const y = Math.floor(i / size) / size, h = height[i], k = id[i];
    const base = Math.max(0, y - 0.72) / 0.28; // grime and damp near the floor
    if (k < 0) return [44 - base * 12, 38 - base * 10, 34 - base * 10];
    const tone = stones[k].tone, sp = speck[i];
    let r = 138 + tone * 36 + (sp - 0.5) * 36, g = r * 0.93, b = r * 0.9;
    const shade = 0.62 + h * 0.45;
    const grime = Math.min(1, Math.max(0, dirt[i] - 0.5) * 1.6 + base * 0.7);
    r *= shade * (1 - grime * 0.55); g *= shade * (1 - grime * 0.52); b *= shade * (1 - grime * 0.5);
    const mo = Math.min(1, Math.max(0, moss[i] - 0.6 + base * 0.25) * 3);
    return [mix(r, 46, mo), mix(g, 62, mo), mix(b, 30, mo)];
  });
  return { map: finish(color), normalMap: finish(normalCanvas(size, height, 2.6), false) };
}

// Wall top (what the overhead camera mostly sees): dark, rough capstones.
function makeCap(size, seed) {
  const rnd = rand32(seed), stones = [];
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) stones.push({ x: i * size / 2 + 4, y: j * size / 2 + 4, w: size / 2 - 8, h: size / 2 - 8, tone: rnd() });
  const { height, id } = stoneField(size, stones, 10, rnd);
  cracks(size, height, rnd, 3, size * 0.3);
  const speck = valueNoise(size, 32, rnd, 2);
  const color = colorCanvas(size, (i) => {
    if (id[i] < 0) return [30, 27, 25];
    const v = (78 + stones[id[i]].tone * 20 + (speck[i] - 0.5) * 30) * (0.65 + height[i] * 0.4);
    return [v, v * 0.95, v * 0.92];
  });
  return { map: finish(color), normalMap: finish(normalCanvas(size, height, 2.4), false) };
}

let cache;
// Texture filtering: higher keeps the floor and walls sharp when seen at an angle.
export function setTextureSharpness(n) {
  const t = textures();
  for (const k of ["floor", "wall", "cap"]) for (const tx of [t[k].map, t[k].normalMap]) if (tx && tx.anisotropy !== n) { tx.anisotropy = n; tx.needsUpdate = true; }
}

export function textures() {
  if (cache) return cache;
  const floor = makeFloor(512, 1337);
  const wall = makeWall(512, 4242);
  const cap = makeCap(256, 777);

  // Soft round shadow under characters.
  const [sc, s] = canvas(128);
  const g = s.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.75)"); g.addColorStop(0.55, "rgba(0,0,0,0.4)"); g.addColorStop(1, "rgba(0,0,0,0)");
  s.fillStyle = g; s.fillRect(0, 0, 128, 128);
  const shadow = finish(sc, false);

  // Soft glow for torches and fires.
  const [gc, gl] = canvas(128);
  const gg = gl.createRadialGradient(64, 64, 0, 64, 64, 64);
  gg.addColorStop(0, "rgba(255,200,120,1)"); gg.addColorStop(0.25, "rgba(255,140,60,0.5)"); gg.addColorStop(1, "rgba(255,90,20,0)");
  gl.fillStyle = gg; gl.fillRect(0, 0, 128, 128);
  const glow = finish(gc);

  const shadowMat = share(new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }));
  const shadowGeo = share(new THREE.PlaneGeometry(1, 1));
  cache = { floor, wall, cap, shadow, glow, shadowMat, shadowGeo };
  return cache;
}
