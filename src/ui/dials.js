// Circular ability buttons, painted into a canvas at devicePixelRatio so the rim
// and cooldown are anti-aliased. A CSS mask rasterizes at CSS pixels and goes
// jagged on phone screens; this buffer is width × DPR (capped at 3).

const DPR_CAP = 3;

function hexToRgb(hex) {
  let h = String(hex).trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  if (!Number.isFinite(n)) return [180, 160, 140];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const m = (i) => Math.round(A[i] + (B[i] - A[i]) * t);
  return `rgb(${m(0)},${m(1)},${m(2)})`;
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function paintDial(canvas, { hero = "#b8312f", accent = "#e8e2d0", sweep = 0, dim = false } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, DPR_CAP);
  const css = canvas.clientWidth;
  if (css < 2) return;
  const size = Math.max(2, Math.round(css * dpr));
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = size;
    canvas.height = size;
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, css, css);

  const heroC = dim ? mixHex(hero, "#6a7388", 0.72) : hero;
  const accentC = dim ? mixHex(accent, "#d5dbe6", 0.58) : accent;
  const cx = css / 2;
  const cy = css / 2;
  const rimW = Math.max(3.25, css * 0.078);
  const outer = css / 2 - 0.75;
  const mid = outer - rimW / 2;
  const inner = outer - rimW;

  // Soft hero-colored halo. A gradient, not a shadow blur, so it stays cheap
  // when the cooldown repaints every frame.
  const halo = ctx.createRadialGradient(cx, cy, inner * 0.72, cx, cy, outer + css * 0.06);
  halo.addColorStop(0, rgba(heroC, 0));
  halo.addColorStop(0.72, rgba(heroC, dim ? 0.05 : 0.12));
  halo.addColorStop(1, rgba(heroC, dim ? 0.2 : 0.55));
  ctx.beginPath();
  ctx.arc(cx, cy, outer + css * 0.04, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  const rim = ctx.createConicGradient(-0.7, cx, cy);
  rim.addColorStop(0, mixHex("#1a100c", heroC, 0.35));
  rim.addColorStop(0.16, accentC);
  rim.addColorStop(0.34, mixHex(heroC, "#2a160f", 0.25));
  rim.addColorStop(0.52, heroC);
  rim.addColorStop(0.7, mixHex("#120c0a", accentC, 0.28));
  rim.addColorStop(0.86, accentC);
  rim.addColorStop(1, mixHex("#1a100c", heroC, 0.4));
  ctx.beginPath();
  ctx.arc(cx, cy, mid, 0, Math.PI * 2);
  ctx.lineWidth = rimW;
  ctx.strokeStyle = rim;
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, outer - 0.4, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, css * 0.02);
  ctx.strokeStyle = "rgba(8,5,4,0.9)";
  ctx.stroke();

  const core = ctx.createRadialGradient(cx - inner * 0.28, cy - inner * 0.34, inner * 0.05, cx, cy + inner * 0.1, inner * 1.05);
  core.addColorStop(0, mixHex(accentC, "#5a4034", 0.28));
  core.addColorStop(0.5, mixHex(heroC, "#140c0a", 0.45));
  core.addColorStop(1, "#0c0908");
  ctx.beginPath();
  ctx.arc(cx, cy, inner - 0.4, 0, Math.PI * 2);
  ctx.fillStyle = core;
  ctx.fill();

  // Faint engraved dial behind the icon: rings and ticks, not a hard texture.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, inner * 0.78, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = rgba(accentC, dim ? 0.08 : 0.16);
  ctx.lineWidth = Math.max(0.6, css * 0.01);
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, inner * (0.18 + i * 0.16), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const innerR = inner * (i % 2 ? 0.34 : 0.42);
    ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
    ctx.lineTo(cx + Math.cos(a) * inner * 0.66, cy + Math.sin(a) * inner * 0.66);
  }
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(cx - inner * 0.08, cy - inner * 0.42, inner * 0.42, inner * 0.24, -0.2, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,248,240,0.16)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, inner - 0.8, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, css * 0.014);
  ctx.strokeStyle = "rgba(255,244,230,0.2)";
  ctx.stroke();

  if (sweep > 0.004) {
    const faceR = inner - 1.1;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, faceR, 0, Math.PI * 2);
    ctx.clip();
    ctx.beginPath();
    if (sweep > 0.992) {
      ctx.arc(cx, cy, faceR + 2, 0, Math.PI * 2);
    } else {
      const a0 = -Math.PI / 2 + (1 - sweep) * Math.PI * 2;
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, faceR + 2, a0, -Math.PI / 2);
      ctx.closePath();
    }
    ctx.fillStyle = "rgba(6,4,3,0.74)";
    ctx.fill();
    ctx.restore();

    if (sweep < 0.992) {
      const a0 = -Math.PI / 2 + (1 - sweep) * Math.PI * 2;
      const ex = cx + Math.cos(a0) * faceR;
      const ey = cy + Math.sin(a0) * faceR;
      ctx.save();
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = rgba(accentC, 0.35);
      ctx.lineWidth = Math.max(3, css * 0.07);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = accentC;
      ctx.lineWidth = Math.max(1.75, css * 0.032);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = "rgba(255,252,248,0.95)";
      ctx.lineWidth = Math.max(1, css * 0.012);
      ctx.stroke();
      ctx.restore();
    }
  }
}
