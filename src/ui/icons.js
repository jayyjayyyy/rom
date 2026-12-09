// Filled ability icons for the HUD. Solid silhouettes, a light inner gleam,
// and a dark outline (the hero-colored glow is a CSS drop-shadow on top).
// Menus keep the text glyphs in abilities.js.

const f = (n) => (Math.round(n * 100) / 100).toString();

const glyph = (main, light = "") => `<svg viewBox="0 0 32 32" aria-hidden="true">
  <g fill="currentColor" stroke="#140c0a" stroke-width="2.15" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke fill">${main}</g>
  ${light ? `<g fill="#fff" fill-opacity="0.46">${light}</g>` : ""}
</svg>`;

const gleam = (cx, cy, rx, ry, rot = -32) =>
  `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})"/>`;

function spear(x, y, dx, dy, w) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, px = -uy, py = ux;
  const x2 = x + dx, y2 = y + dy;
  const shaft = w * 0.62;
  const flare = w * 1.85;
  const head = Math.max(w * 2.8, l * 0.42);
  return `M ${f(x + px * shaft)} ${f(y + py * shaft)} L ${f(x2 + px * shaft)} ${f(y2 + py * shaft)} L ${f(x2 + px * flare)} ${f(y2 + py * flare)} L ${f(x2 + ux * head)} ${f(y2 + uy * head)} L ${f(x2 - px * flare)} ${f(y2 - py * flare)} L ${f(x2 - px * shaft)} ${f(y2 - py * shaft)} Z`;
}

function arrow(x, y, dx, dy, w) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, px = -uy, py = ux;
  const vane = (s) => {
    const bx = x + px * w * 0.15 * s, by = y + py * w * 0.15 * s;
    const tx = x - ux * w * 1.15 + px * w * 2.3 * s, ty = y - uy * w * 1.15 + py * w * 2.3 * s;
    const ex = x + ux * w * 1.7, ey = y + uy * w * 1.7;
    return `M ${f(bx)} ${f(by)} L ${f(tx)} ${f(ty)} L ${f(ex)} ${f(ey)} Z`;
  };
  return `<path d="${spear(x, y, dx, dy, w)}"/>${`<path d="${vane(1)}"/>`}${`<path d="${vane(-1)}"/>`}`;
}

function star(cx, cy, r, inner, n = 8) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? inner : r;
    d += `${i ? "L" : "M"} ${f(cx + Math.cos(a) * rad)} ${f(cy + Math.sin(a) * rad)} `;
  }
  return `${d}Z`;
}

function ring(cx, cy, r, thick) {
  const ri = r - thick;
  return `<path fill-rule="evenodd" d="M ${f(cx - r)} ${f(cy)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0 Z M ${f(cx - ri)} ${f(cy)} a ${f(ri)} ${f(ri)} 0 1 0 ${f(ri * 2)} 0 a ${f(ri)} ${f(ri)} 0 1 0 ${f(-ri * 2)} 0 Z"/>`;
}

function arcBand(cx, cy, r, thick, a0, a1) {
  const ri = r - thick;
  const P = (a, rad) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
  const [x0, y0] = P(a0, r), [x1, y1] = P(a1, r), [x2, y2] = P(a1, ri), [x3, y3] = P(a0, ri);
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)} L ${f(x2)} ${f(y2)} A ${f(ri)} ${f(ri)} 0 ${large} 0 ${f(x3)} ${f(y3)} Z`;
}

function arcArrow(cx, cy, r, thick, a0, a1) {
  const ri = r - thick;
  const P = (a, rad) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
  const [x0, y0] = P(a0, r);
  const [x1, y1] = P(a1, r);
  const [x2, y2] = P(a1, ri);
  const [x3, y3] = P(a0, ri);
  const ux = Math.cos(a1), uy = Math.sin(a1);
  const tx = -uy, ty = ux;
  const hx = x1 + ux * thick * 0.15 + tx * thick * 0.15;
  const hy = y1 + uy * thick * 0.15 + ty * thick * 0.15;
  const tipx = x1 + tx * thick * 1.55;
  const tipy = y1 + ty * thick * 1.55;
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)} L ${f(hx)} ${f(hy)} L ${f(tipx)} ${f(tipy)} L ${f(x2)} ${f(y2)} A ${f(ri)} ${f(ri)} 0 ${large} 0 ${f(x3)} ${f(y3)} Z`;
}

function skull(cx, cy, r) {
  const eye = (ex) => {
    const erx = r * 0.22, ery = r * 0.28, ey = cy - r * 0.06;
    return `M ${f(ex - erx)} ${f(ey)} a ${f(erx)} ${f(ery)} 0 1 0 ${f(erx * 2)} 0 a ${f(erx)} ${f(ery)} 0 1 0 ${f(-erx * 2)} 0`;
  };
  const jw = r * 0.78, jh = r * 0.42, jy = cy + r * 0.92;
  return `<path fill-rule="evenodd" d="M ${f(cx - r)} ${f(cy)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0 Z M ${f(cx - jw)} ${f(jy)} h ${f(jw * 2)} v ${f(jh)} h ${f(-jw * 2)} Z ${eye(cx - r * 0.36)} ${eye(cx + r * 0.36)}"/>`;
}

function bone(x1, y1, x2, y2, w) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1;
  const px = -dy / l * w, py = dx / l * w;
  return `M ${f(x1 + px)} ${f(y1 + py)} A ${f(w)} ${f(w)} 0 1 0 ${f(x1 - px)} ${f(y1 - py)} L ${f(x2 - px)} ${f(y2 - py)} A ${f(w)} ${f(w)} 0 1 0 ${f(x2 + px)} ${f(y2 + py)} Z`;
}

function coilPath(cx, cy) {
  const steps = 40;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = -2.4 + t * 5.6;
    const r = 2.6 + t * 8.4;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  const left = [], right = [];
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
    let dx = next[0] - prev[0], dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const w = 1.15 + t * 1.15;
    left.push([pts[i][0] + -dy * w, pts[i][1] + dx * w]);
    right.push([pts[i][0] - -dy * w, pts[i][1] - dx * w]);
  }
  const end = pts[pts.length - 1], prev = pts[pts.length - 2];
  let dx = end[0] - prev[0], dy = end[1] - prev[1];
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const tip = [end[0] + dx * 5.2, end[1] + dy * 5.2];
  let d = `M ${f(left[0][0])} ${f(left[0][1])}`;
  for (const p of left.slice(1)) d += ` L ${f(p[0])} ${f(p[1])}`;
  d += ` L ${f(tip[0])} ${f(tip[1])}`;
  for (let i = right.length - 1; i >= 0; i--) d += ` L ${f(right[i][0])} ${f(right[i][1])}`;
  return d + " Z";
}

function wolf(cx, cy, s, flip = false) {
  const X = (x) => (flip ? cx - (x - cx) : x);
  const p = (x, y) => `${f(X(cx + x * s))} ${f(cy + y * s)}`;
  const ex = X(cx + 0.62 * s), ey = cy + 0.12 * s, er = Math.max(0.8, s * 0.1);
  const eye = `M ${f(ex - er)} ${f(ey)} a ${f(er)} ${f(er)} 0 1 0 ${f(er * 2)} 0 a ${f(er)} ${f(er)} 0 1 0 ${f(-er * 2)} 0`;
  return `<path fill-rule="evenodd" d="M ${p(-0.95, 0.35)} L ${p(-0.7, -0.15)} L ${p(-0.35, 0.05)} L ${p(-0.15, -0.85)} L ${p(0.15, -0.15)} L ${p(0.42, -0.72)} L ${p(0.55, -0.05)} L ${p(1.15, 0.12)} L ${p(1.05, 0.42)} L ${p(0.72, 0.32)} L ${p(0.48, 0.72)} L ${p(-0.15, 0.58)} L ${p(-0.55, 0.78)} Z ${eye}"/>`;
}

const P = (d) => `<path d="${d}"/>`;

const ICONS = {
  katana_slash: glyph(
    `${P("M 23.6 3.6 C 20.2 8.4 15.6 14.2 11.4 19.2 L 9.2 22.2 C 12.8 20.6 14.8 19.2 16.2 18.2 C 19.8 13.6 23.8 8.2 26.4 4.6 Z")}
     ${P("M 7.4 20.2 L 15.2 24.6 L 13.6 26.8 L 6 22.4 Z")}
     ${P("M 9.2 23.2 L 4.8 28.6 L 7.2 30.4 L 12 24.4 Z")}
     <circle cx="5.4" cy="29.2" r="1.9"/>`,
    gleam(20.5, 8.5, 3.2, 1.35),
  ),
  riposte: glyph(
    `${ring(15, 16.5, 9.2, 3.3)}
     ${P(spear(8, 24, 14, -16, 1.7))}`,
    gleam(12, 11, 2.4, 1.1),
  ),
  whirlwind_cut: glyph(
    P(arcArrow(16, 16, 12.2, 4.2, 0.4, Math.PI * 2 - 0.15)),
    gleam(18, 8, 2.6, 1.15),
  ),
  focus_stance: glyph(
    `${ring(16, 16, 13, 2.7)}
     ${P("M 14.7 7 H 17.3 L 16.8 18.2 H 15.2 Z")}
     ${P("M 12.2 17.6 H 19.8 V 19.6 H 12.2 Z")}
     ${P("M 15.2 19.6 H 16.8 V 24.2 H 15.2 Z")}
     ${P("M 12.4 6.2 H 14.6 V 8.2 H 12.4 Z")}
     ${P("M 17.4 6.2 H 19.6 V 8.2 H 17.4 Z")}
     ${P("M 6.2 14.6 H 8.2 V 17.4 H 6.2 Z")}
     ${P("M 23.8 14.6 H 25.8 V 17.4 H 23.8 Z")}`,
    gleam(16, 10, 1.6, 2.2, 0),
  ),
  wind_blade: glyph(
    P("M 4.5 20.5 C 8 10 16 5.5 27.5 7.2 C 20 9.2 14.5 12.5 11.2 18.2 C 14 16.5 18 15.2 23 15.6 C 16 18 11 20 4.5 20.5 Z"),
    gleam(16, 10, 3.4, 1.3),
  ),
  thousand_cuts: glyph(
    `${P("M 4.2 8.2 L 23.2 4.2 L 25.2 7.6 L 6.2 11.6 Z")}
     ${P("M 4.6 15.4 L 25.4 11.2 L 26.8 14.6 L 6 18.8 Z")}
     ${P("M 5.2 22.4 L 26.2 18.2 L 27.4 21.6 L 6.4 25.8 Z")}`,
    gleam(14, 8, 3.2, 1.1),
  ),
  crescent_moon: glyph(
    P("M 22.5 3.2 A 12.2 12.2 0 1 0 22.5 28.8 A 9.2 9.2 0 1 1 22.5 3.2 Z"),
    gleam(14, 10, 2.8, 1.4),
  ),

  arcane_bolt: glyph(
    `${P("M 16 1.8 L 25.2 13.6 L 16 30.2 L 6.8 13.6 Z")}
     ${P("M 16 8.2 L 12.2 13.6 L 16 22.4 L 19.8 13.6 Z")}`,
    P("M 16 4.2 L 21.4 13.2 L 16 14.8 L 10.6 13.2 Z"),
  ),
  fireball: glyph(
    P("M 16 2.4 C 17.2 7.2 14.2 9.4 15.2 13.2 C 11.2 11.2 9.2 14.6 10.2 17.6 C 6.4 17.2 4.6 21.2 6.6 25.2 C 8.2 28.6 12 30.2 16 30.2 C 22.6 30.2 27.4 26.2 27.4 20.6 C 27.4 16.2 24.6 13.6 23.2 11.2 C 25.2 11.6 26.2 9.2 24.4 7.2 C 22.2 8.6 20.4 7.4 20.6 4.6 C 19.2 6.6 17.2 6.2 16 2.4 Z"),
    gleam(14.5, 16, 3.2, 2.2),
  ),
  frost_nova: glyph(
    `${P("M 14.3 2 H 17.7 V 30 H 14.3 Z")}
     ${P("M 14.3 2 H 17.7 V 30 H 14.3 Z").replace("<path", '<path transform="rotate(60 16 16)"')}
     ${P("M 14.3 2 H 17.7 V 30 H 14.3 Z").replace("<path", '<path transform="rotate(120 16 16)"')}
     <circle cx="16" cy="16" r="3.3"/>`,
    gleam(16, 8, 1.5, 2.4, 0),
  ),
  blink: glyph(
    `${P("M 2.2 7.2 L 13.2 16 L 2.2 24.8 L 6.4 24.8 L 17.4 16 L 6.4 7.2 Z")}
     ${P("M 12.2 7.2 L 23.2 16 L 12.2 24.8 L 16.4 24.8 L 27.4 16 L 16.4 7.2 Z")}`,
    gleam(10, 12, 2.2, 1.1),
  ),
  chain_lightning: glyph(
    P("M 18.6 1.4 L 7.2 14.2 H 13.6 L 10.2 30.6 L 26.8 13.2 H 18.2 L 22.4 1.4 Z"),
    gleam(16, 8, 2.4, 1.5),
  ),
  meteor: glyph(
    `${P("M 18 14.2 C 23 11.2 27.4 7.2 30 3.2 C 26.6 8.2 24.2 10.6 21.6 12.6 C 24 13.6 22.4 17.2 18.6 18.2 C 19.6 16.2 19.2 15 18 14.2 Z")}
     <circle cx="12.6" cy="20.2" r="8"/>`,
    gleam(9.5, 17, 2.6, 1.6),
  ),
  arcane_shield: glyph(
    `${P("M 16 2.2 L 27.6 7.4 V 15.6 C 27.6 22.8 22.6 27.2 16 30 C 9.4 27.2 4.4 22.8 4.4 15.6 V 7.4 Z")}
     ${P("M 16 10.2 L 20.4 14.6 L 16 22.4 L 11.6 14.6 Z")}`,
    gleam(13, 9, 3, 1.4),
  ),
  astral_aegis: glyph(
    `${ring(16, 16, 13.2, 3.1)}
     ${P(star(16, 16, 7.4, 3.1, 4))}`,
    gleam(16, 8.5, 2.2, 1.1),
  ),

  greatsword_cleave: glyph(
    `${P("M 12.4 1.4 H 19.6 L 18.4 19.6 H 13.6 Z")}
     ${P("M 7.4 19 H 24.6 V 22.4 H 7.4 Z")}
     ${P("M 14.6 22.4 H 17.4 V 28.2 H 14.6 Z")}
     ${P("M 12.8 28 H 19.2 V 30.4 H 12.8 Z")}`,
    gleam(16, 6.5, 2.2, 2.4, 0),
  ),
  shield_bash: glyph(
    `${P("M 4.4 4.2 H 27.6 V 15.2 C 27.6 22.6 22.8 27.4 16 30 C 9.2 27.4 4.4 22.6 4.4 15.2 Z")}
     ${P("M 10.2 13.2 L 16 18.6 L 21.8 13.2 L 19.6 11.4 L 16 14.8 L 12.4 11.4 Z")}`,
    gleam(13, 9, 3.4, 1.5),
  ),
  iron_wall: glyph(
    P("M 3 28.4 V 14.2 H 8.2 V 7.2 H 13.4 V 14.2 H 18.6 V 7.2 H 23.8 V 14.2 H 29 V 28.4 Z"),
    `${P("M 8.6 8.2 H 12.6 V 12.2 H 8.6 Z")}${P("M 19 8.2 H 23 V 12.2 H 19 Z")}`,
  ),
  ground_slam: glyph(
    `${P("M 16 2.4 L 23.4 14.2 H 18.6 V 16.6 H 13.4 V 14.2 H 8.6 Z")}
     ${ring(16, 23.2, 8.4, 2.6)}`,
    gleam(16, 8, 2.2, 1.3, 0),
  ),
  juggernaut_charge: glyph(
    P("M 2.4 11.2 H 14.6 V 5.2 L 29.6 16 L 14.6 26.8 V 20.8 H 2.4 Z"),
    gleam(12, 13, 3.2, 1.4, 0),
  ),
  war_cry: glyph(
    `${P("M 6.4 18.6 C 6.2 12.2 12.4 9.2 18.2 11.4 L 28.6 7.4 V 16.2 L 18.4 14.8 C 14.2 16.4 12.2 18.4 12.2 22.6 L 8.2 27.2 Z")}
     ${P(arcBand(8, 14, 6.2, 1.8, -2.4, -0.7))}
     ${P(arcBand(7, 15, 9.2, 1.7, -2.5, -0.55))}`,
    gleam(16, 12, 2.2, 1.1),
  ),
  earthsplitter: glyph(
    `${P("M 14.6 2.2 H 17.4 L 16.8 10.5 L 23.2 27.2 H 18.4 L 16 15.2 L 13.6 27.2 H 8.8 L 15.2 10.5 Z")}
     ${P("M 4.2 27.4 H 27.8 V 30.4 H 4.2 Z")}`,
    gleam(16, 6, 1.4, 2.2, 0),
  ),

  arrow_shot: glyph(
    arrow(7.2, 25.2, 13.5, -14.5, 2.15),
    gleam(16, 14, 2.2, 1.1, -40),
  ),
  multishot: glyph(
    `${P(spear(16, 27, 0, -15, 1.7))}
     ${P(spear(15, 27, -8, -13, 1.55))}
     ${P(spear(17, 27, 8, -13, 1.55))}`,
    gleam(16, 14, 1.6, 1.8, 0),
  ),
  rain_of_arrows: glyph(
    `${P(spear(7.2, 3.2, 0, 13, 1.55))}
     ${P(spear(16, 1.8, 0, 15.5, 1.7))}
     ${P(spear(24.8, 3.2, 0, 13, 1.55))}
     ${P("M 4.5 27.2 H 27.5 V 30 H 4.5 Z")}`,
    gleam(16, 8, 1.3, 1.8, 0),
  ),
  evasive_roll: glyph(
    P(arcArrow(16, 16, 11.4, 3.6, -2.5, 2.7)),
    gleam(20, 10, 2.2, 1.1),
  ),
  piercing_shot: glyph(
    `${P("M 12.4 2.6 H 16.2 V 10.4 H 12.4 Z")}
     ${P("M 12.4 21.6 H 16.2 V 29.4 H 12.4 Z")}
     ${P(spear(1.4, 16, 17.2, 0, 1.65))}`,
    gleam(10, 14.6, 2.2, 0.9, 0),
  ),
  explosive_arrow: glyph(
    `${P(spear(4, 24, 10, -10, 1.7))}
     ${P(star(21.5, 10.5, 7.2, 3.1, 8))}`,
    gleam(21, 8, 2, 1.2),
  ),
  eagle_eye: glyph(
    `<path fill-rule="evenodd" d="M 2.2 16 C 6.4 9.2 11 6.4 16 6.4 C 21 6.4 25.6 9.2 29.8 16 C 25.6 22.8 21 25.6 16 25.6 C 11 25.6 6.4 22.8 2.2 16 Z M 16 11.2 a 4.6 4.6 0 1 0 0.1 0 Z"/>
     <circle cx="16" cy="16" r="2.1"/>`,
    gleam(12, 12, 2.6, 1.2),
  ),

  juggled_dagger: glyph(
    `<g transform="rotate(-32 16 17)">
       ${P("M 14.8 1.6 L 17.2 1.6 L 18.4 8.5 L 16 15.2 L 13.6 8.5 Z")}
       ${P("M 10.4 14.6 H 21.6 V 17.2 H 10.4 Z")}
       ${P("M 14.8 17.2 H 17.2 V 25.4 H 14.8 Z")}
       ${P("M 13.2 25.2 H 18.8 V 27.6 H 13.2 Z")}
     </g>`,
    gleam(17, 8, 1.8, 1.1, -40),
  ),
  knife_fan: glyph(
    `${P(spear(16, 27, 0, -16, 1.35))}
     ${P(spear(15, 26.5, -8, -13.5, 1.25))}
     ${P(spear(17, 26.5, 8, -13.5, 1.25))}
     ${P(spear(14.2, 26, -12, -9, 1.15))}
     ${P(spear(17.8, 26, 12, -9, 1.15))}`,
    gleam(16, 14, 2, 1.6, 0),
  ),
  smoke_and_mirrors: glyph(
    `${P("M 8.2 22.4 C 3.4 22.4 3.2 16.6 7.4 15.8 C 6.2 11.2 11 8.6 14.2 11.6 C 16 7.6 22.6 8.2 23.2 13.2 C 27.8 13.4 28.6 20.2 23.6 21.6 C 22.8 23.2 10 23.6 8.2 22.4 Z")}
     ${P("M 16 14.2 L 19.2 17.4 L 16 20.6 L 12.8 17.4 Z")}`,
    gleam(13, 14, 2.6, 1.3),
  ),
  jack_in_the_box: glyph(
    `${P("M 5.2 15.2 H 26.8 V 28.6 H 5.2 Z")}
     ${P("M 5.2 15.2 L 8.4 11.2 H 26.8 V 15.2 Z")}
     ${P("M 11.2 15 L 16 4.2 L 20.8 15 Z")}
     <circle cx="16" cy="5.6" r="1.8"/>
     ${P("M 14.6 11.2 H 17.4 V 15 H 14.6 Z")}`,
    gleam(12, 8, 1.6, 1.5, -20),
  ),
  wild_card: glyph(
    `${P("M 8 3.2 H 24 A 2.4 2.4 0 0 1 26.4 5.6 V 26.4 A 2.4 2.4 0 0 1 24 28.8 H 8 A 2.4 2.4 0 0 1 5.6 26.4 V 5.6 A 2.4 2.4 0 0 1 8 3.2 Z")}
     ${P(star(16, 16.2, 6.4, 2.7, 5))}`,
    gleam(12, 8, 2.8, 1.2),
  ),
  confetti_cannon: glyph(
    `${P("M 3.4 25.6 L 12.2 16.2 L 16.4 20.6 Z")}
     ${P("M 12.2 16.2 L 24.6 5.2 L 28.2 11.4 L 16.4 20.6 Z")}
     <circle cx="22" cy="4.2" r="1.5"/>
     <circle cx="27.2" cy="6.4" r="1.35"/>
     <circle cx="26.4" cy="15.2" r="1.45"/>
     <circle cx="20.2" cy="12.2" r="1.2"/>`,
    gleam(18, 10, 2.4, 1.2, -40),
  ),
  grand_finale: glyph(
    P(star(16, 16, 13.2, 5.4, 10)),
    gleam(13, 10, 2.6, 1.4),
  ),

  runeblade_strike: glyph(
    `<path fill-rule="evenodd" d="M 14.4 2 H 17.6 L 17.1 18.4 H 14.9 Z M 16 6.2 l 1.15 1.5 L 16 9.2 l -1.15 -1.5 Z M 16 10.6 l 1.15 1.5 L 16 13.6 l -1.15 -1.5 Z"/>
     ${P("M 7.6 17.8 H 24.4 L 22.2 21.4 H 9.8 Z")}
     ${P("M 14.8 21.2 H 17.2 V 27.4 H 14.8 Z")}
     ${P("M 13 27.2 H 19 V 29.8 H 13 Z")}`,
    gleam(16, 5.5, 1.3, 2, 0),
  ),
  death_grip: glyph(
    P("M 6.4 18.4 C 5.6 12.2 9.2 8.4 12.2 12.6 L 13.6 17.2 L 15.2 7.2 C 15.6 4.2 19.4 4 20.2 8.4 L 18.8 17.4 L 22.4 9.2 C 23.6 6.2 27.6 7.4 26.6 12.6 L 22.2 20.6 C 20.6 26.8 12.2 28.4 8.2 24.2 C 6.2 22.2 6.2 20 6.4 18.4 Z"),
    gleam(14, 14, 2.4, 1.4),
  ),
  blood_boil: glyph(
    P("M 16 2.6 C 16.4 8 26.6 13.6 26.6 20.4 A 10.6 10.6 0 1 1 5.4 20.4 C 5.4 13.6 15.6 8 16 2.6 Z"),
    `${gleam(12.5, 16, 2.8, 1.8)}<circle cx="13.2" cy="20.4" r="1.5" fill="#fff" fill-opacity="0.55"/><circle cx="18.4" cy="18.2" r="1.15"/>`,
  ),
  bone_armor: glyph(
    `${P(bone(6.2, 8.4, 25.8, 23.6, 2.15))}
     ${P(bone(25.8, 8.4, 6.2, 23.6, 2.15))}`,
    gleam(12, 11, 2.2, 1.1, -40),
  ),
  soul_reaper: glyph(
    `${P("M 8.2 28.4 L 11.6 26.4 L 19.4 11.2 L 16.4 9.6 Z")}
     ${P("M 18.2 7.2 C 28.4 5.4 31.6 14.6 25.2 18.6 L 21.6 15.2 C 25.6 13.2 25.2 9.4 18.8 10.2 Z")}`,
    gleam(22, 10, 2.4, 1.2),
  ),
  army_of_the_dead: glyph(
    `${skull(10, 15.5, 4.3)}${skull(22, 15.5, 4.3)}${skull(16, 18.6, 5.6)}`,
    gleam(14.5, 15, 1.8, 1),
  ),
  death_coil: glyph(
    P(coilPath(14.5, 17.5)),
    gleam(12, 14, 2, 1.1),
  ),

  twin_blades: glyph(
    `<g transform="rotate(-34 16 17)">
       ${P("M 14.6 3 H 17.4 L 16.8 15.2 H 15.2 Z")}
       ${P("M 11.4 14.8 H 20.6 V 17.2 H 11.4 Z")}
       ${P("M 15 17.2 H 17 V 24.4 H 15 Z")}
     </g>
     <g transform="rotate(34 16 17)">
       ${P("M 14.6 3 H 17.4 L 16.8 15.2 H 15.2 Z")}
       ${P("M 11.4 14.8 H 20.6 V 17.2 H 11.4 Z")}
       ${P("M 15 17.2 H 17 V 24.4 H 15 Z")}
     </g>`,
    gleam(12, 10, 2.2, 1.1, -40),
  ),
  snare_trap: glyph(
    `${ring(16, 16, 12.4, 2.8)}
     ${P("M 16 6.2 L 14.2 10.2 H 17.8 Z M 16 25.8 L 17.8 21.8 H 14.2 Z M 6.2 16 L 10.2 14.2 V 17.8 Z M 25.8 16 L 21.8 17.8 V 14.2 Z M 8.6 8.6 L 12 10.8 L 10.4 12.6 Z M 23.4 8.6 L 21.6 12.6 L 19.4 10.8 Z M 8.6 23.4 L 10.4 19.4 L 12 21.2 Z M 23.4 23.4 L 19.4 21.2 L 21.6 19.4 Z")}`,
    gleam(16, 8, 2.4, 1),
  ),
  call_wolf: glyph(wolf(15.5, 16, 11), gleam(12, 13, 2.2, 1.2)),
  healing_herbs: glyph(
    `${P("M 14.2 28.6 V 13.2 H 17.8 V 28.6 Z")}
     ${P("M 16 16.4 C 5.2 15.2 4.2 6.2 9.6 4.6 C 13.2 8.2 15.2 12.2 16 16.4 Z")}
     ${P("M 16 14.2 C 26.4 12.2 28.2 4.8 22.2 3.6 C 18.4 7.2 16.6 11 16 14.2 Z")}
     ${P("M 16 12.2 C 12.4 8.4 13.2 4.2 16.2 2.8 C 18.6 5.2 18.2 8.6 16 12.2 Z")}`,
    gleam(12, 10, 2, 1.4, -20),
  ),
  venom_blades: glyph(
    `${P(spear(8, 24, 2, -16, 1.45))}
     ${P(spear(20, 24, 2, -16, 1.45))}
     ${P("M 16 16.2 C 16.2 19 20.4 20.4 20.4 24.2 A 4.4 4.4 0 1 1 11.6 24.2 C 11.6 20.4 15.8 19 16 16.2 Z")}`,
    gleam(12, 12, 1.6, 2, -10),
  ),
  hunters_volley: glyph(
    `${P(spear(2.2, 7.4, 16.5, 0, 1.45))}
     ${P(spear(2.2, 16, 18.5, 0, 1.6))}
     ${P(spear(2.2, 24.6, 16.5, 0, 1.45))}`,
    gleam(12, 15, 2.4, 1, 0),
  ),
  alpha_pack: glyph(
    `${wolf(11, 18, 8, true)}${wolf(19.5, 15, 10)}`,
    gleam(18, 12, 2, 1.1),
  ),

  potion_hp: glyph(
    `${P("M 12.6 2.2 H 19.4 V 5.2 H 20.8 V 7.4 L 25.2 12.2 V 20.2 A 9.2 9.2 0 0 1 6.8 20.2 V 12.2 L 11.2 7.4 V 5.2 H 12.6 Z")}
     ${P("M 11.4 16.2 H 20.6 V 18.4 H 11.4 Z")}
     ${P("M 14.6 13.2 H 17.4 V 21.4 H 14.6 Z")}`,
    gleam(12.5, 16, 2.4, 1.6),
  ),
  potion_mp: glyph(
    P("M 12.4 1.8 H 19.6 V 5.6 L 26.2 11.4 V 20.4 L 19.6 28.2 H 12.4 L 5.8 20.4 V 11.4 Z"),
    P("M 16 9.2 L 20.2 16 L 16 22.8 L 11.8 16 Z"),
  ),
};

export function abilitySvg(id) {
  return ICONS[id] || ICONS.katana_slash;
}

export function potionSvg(kind) {
  return kind === "mp" ? ICONS.potion_mp : ICONS.potion_hp;
}
