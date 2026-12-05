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

let cache;
export function textures() {
  if (cache) return cache;
  // Floor: worn flagstone with darker edges, blotches and a few cracks.
  const [fc, f] = canvas(256);
  f.fillStyle = "#9a9088"; f.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 40;
    const g = f.createRadialGradient(x, y, 0, x, y, r);
    const v = Math.random() < 0.5 ? "rgba(60,52,46,0.25)" : "rgba(200,190,175,0.18)";
    g.addColorStop(0, v); g.addColorStop(1, "rgba(0,0,0,0)");
    f.fillStyle = g; f.fillRect(x - r, y - r, r * 2, r * 2);
  }
  noise(f, 256, 38);
  const edge = f.createLinearGradient(0, 0, 0, 256);
  for (const [a, b] of [[0, 0.35], [0.06, 0], [0.94, 0], [1, 0.35]]) edge.addColorStop(a, `rgba(20,16,14,${b})`);
  f.fillStyle = edge; f.fillRect(0, 0, 256, 256);
  const edge2 = f.createLinearGradient(0, 0, 256, 0);
  for (const [a, b] of [[0, 0.35], [0.06, 0], [0.94, 0], [1, 0.35]]) edge2.addColorStop(a, `rgba(20,16,14,${b})`);
  f.fillStyle = edge2; f.fillRect(0, 0, 256, 256);
  f.strokeStyle = "rgba(25,20,18,0.55)"; f.lineWidth = 1.5;
  for (let i = 0; i < 3; i++) {
    f.beginPath(); let x = Math.random() * 256, y = Math.random() * 256; f.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (Math.random() - 0.5) * 50; y += (Math.random() - 0.5) * 50; f.lineTo(x, y); }
    f.stroke();
  }
  const floor = finish(fc);

  // Walls: rough brick courses.
  const [wc, w] = canvas(256);
  w.fillStyle = "#2a2522"; w.fillRect(0, 0, 256, 256);
  const rows = 8, h = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? 32 : 0;
    for (let x = -64; x < 256; x += 64) {
      const v = 120 + Math.random() * 50;
      w.fillStyle = `rgb(${v},${v * 0.94},${v * 0.9})`;
      w.fillRect(x + off + 2, r * h + 2, 60, h - 4);
    }
  }
  noise(w, 256, 40);
  const wall = finish(wc);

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
  cache = { floor, wall, shadow, glow, shadowMat, shadowGeo };
  return cache;
}
