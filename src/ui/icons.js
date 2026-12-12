// Illustrated HUD icons. Each one is a small ARPG picture in the hero's color:
// a metal or body gradient (highlight, midtone, shadow), a bevel rim, and the
// details that make the weapon or spell readable at phone size.
// Menus keep the text glyphs in abilities.js.

const f = (n) => (Math.round(n * 100) / 100).toString();

function painted(id, silhouette, extras = "", kind = "body") {
  return `<svg viewBox="0 0 64 64" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-metal" x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0.98"/>
        <stop offset="0.14" stop-color="#fff" stop-opacity="0.42"/>
        <stop offset="0.4" stop-color="currentColor"/>
        <stop offset="0.72" stop-color="currentColor" stop-opacity="0.62"/>
        <stop offset="1" stop-color="#120c0a" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="${id}-body" x1="32" y1="2" x2="36" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0.78"/>
        <stop offset="0.2" stop-color="currentColor"/>
        <stop offset="0.66" stop-color="currentColor" stop-opacity="0.8"/>
        <stop offset="1" stop-color="#140c0a" stop-opacity="0.9"/>
      </linearGradient>
      <linearGradient id="${id}-liq" x1="32" y1="18" x2="32" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0.8"/>
        <stop offset="0.16" stop-color="currentColor"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.5"/>
      </linearGradient>
      <linearGradient id="${id}-rim" x1="32" y1="0" x2="32" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#fff" stop-opacity="0.95"/>
        <stop offset="0.42" stop-color="#fff" stop-opacity="0.18"/>
        <stop offset="1" stop-color="#000" stop-opacity="0.65"/>
      </linearGradient>
    </defs>
    <g transform="translate(1.2,1.6)" fill="#0c0806" opacity="0.42">${silhouette}</g>
    <g fill="url(#${id}-${kind})" stroke="#160e0c" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" paint-order="stroke fill">${silhouette}</g>
    <g fill="none" stroke="url(#${id}-rim)" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round">${silhouette}</g>
    ${extras}
  </svg>`;
}

const edge = (d, w = 1.45, op = 0.88) =>
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${op}"/>`;
const ink = (d, w = 1.3, op = 0.62) =>
  `<path d="${d}" fill="none" stroke="#140c0a" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${op}"/>`;
const mote = (x, y, r, op = 0.9) =>
  `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#fff" fill-opacity="${op}"/>`;

function swirl(cx, cy, r, a0, a1, w = 1.7, op = 0.75) {
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  const x0 = cx + Math.cos(a0) * r, y0 = cy + Math.sin(a0) * r;
  const x1 = cx + Math.cos(a1) * r, y1 = cy + Math.sin(a1) * r;
  return `<path d="M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-opacity="${op}"/>`;
}

function arrowGeom(x, y, dx, dy, w) {
  const l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, px = -uy, py = ux;
  const x2 = x + dx, y2 = y + dy;
  const shaft = w * 0.5, flare = w * 1.65, head = Math.max(w * 2.5, l * 0.32);
  const d = `M ${f(x + px * shaft)} ${f(y + py * shaft)} L ${f(x2 + px * shaft)} ${f(y2 + py * shaft)} L ${f(x2 + px * flare)} ${f(y2 + py * flare)} L ${f(x2 + ux * head)} ${f(y2 + uy * head)} L ${f(x2 - px * flare)} ${f(y2 - py * flare)} L ${f(x2 - px * shaft)} ${f(y2 - py * shaft)} Z`;
  const vane = (s) => {
    const bx = x + px * w * 0.15 * s, by = y + py * w * 0.15 * s;
    const tx = x - ux * w * 0.15 + px * w * 2.5 * s, ty = y - uy * w * 0.15 + py * w * 2.5 * s;
    const mx = x + ux * w * 2.1, my = y + uy * w * 2.1;
    return `M ${f(bx)} ${f(by)} L ${f(tx)} ${f(ty)} L ${f(mx)} ${f(my)} Z`;
  };
  const quill = (s) => {
    const tx = x + px * w * 1.6 * s - ux * w * 0.05, ty = y + py * w * 1.6 * s - uy * w * 0.05;
    const mx = x + ux * w * 1.7, my = y + uy * w * 1.7;
    return edge(`M ${f(tx)} ${f(ty)} L ${f(mx)} ${f(my)}`, 0.8, 0.7);
  };
  return {
    sil: `<path d="${d}"/><path d="${vane(1)}"/><path d="${vane(-1)}"/>`,
    extra: quill(1) + quill(-1) + edge(`M ${f(x2)} ${f(y2)} L ${f(x2 + ux * head * 0.7)} ${f(y2 + uy * head * 0.7)}`, 1.15, 0.85),
  };
}

function starPath(cx, cy, r, inner, n = 5) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rad = i % 2 ? inner : r;
    d += `${i ? "L" : "M"} ${f(cx + Math.cos(a) * rad)} ${f(cy + Math.sin(a) * rad)} `;
  }
  return `${d}Z`;
}

function ringPath(cx, cy, r, thick) {
  const ri = r - thick;
  return `M ${f(cx - r)} ${f(cy)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0 Z M ${f(cx - ri)} ${f(cy)} a ${f(ri)} ${f(ri)} 0 1 0 ${f(ri * 2)} 0 a ${f(ri)} ${f(ri)} 0 1 0 ${f(-ri * 2)} 0 Z`;
}

function arcArrow(cx, cy, r, thick, a0, a1) {
  const ri = r - thick;
  const P = (a, rad) => [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
  const [x0, y0] = P(a0, r), [x1, y1] = P(a1, r), [x2, y2] = P(a1, ri), [x3, y3] = P(a0, ri);
  const ux = Math.cos(a1), uy = Math.sin(a1), tx = -uy, ty = ux;
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0;
  return `M ${f(x0)} ${f(y0)} A ${f(r)} ${f(r)} 0 ${large} 1 ${f(x1)} ${f(y1)} L ${f(x1 + ux * thick * 0.2 + tx * thick * 0.15)} ${f(y1 + uy * thick * 0.2 + ty * thick * 0.15)} L ${f(x1 + tx * thick * 1.45)} ${f(y1 + ty * thick * 1.45)} L ${f(x2)} ${f(y2)} A ${f(ri)} ${f(ri)} 0 ${large} 0 ${f(x3)} ${f(y3)} Z`;
}

function wolf(cx, cy, s, flip = false) {
  const X = (x) => (flip ? cx - (x - cx) : x);
  const p = (x, y) => `${f(X(cx + x * s))} ${f(cy + y * s)}`;
  const ex = X(cx + 0.58 * s), ey = cy + 0.08 * s, er = Math.max(1.3, s * 0.09);
  const eye = `M ${f(ex - er)} ${f(ey)} a ${f(er)} ${f(er)} 0 1 0 ${f(er * 2)} 0 a ${f(er)} ${f(er)} 0 1 0 ${f(-er * 2)} 0`;
  return `<path fill-rule="evenodd" d="M ${p(-0.95, 0.32)} L ${p(-0.72, -0.18)} L ${p(-0.38, 0.02)} L ${p(-0.22, -0.78)} L ${p(0.02, -0.42)} L ${p(0.08, -0.12)} L ${p(0.38, -0.7)} L ${p(0.52, -0.08)} L ${p(1.12, 0.08)} L ${p(1.02, 0.38)} L ${p(0.7, 0.28)} L ${p(0.46, 0.68)} L ${p(-0.12, 0.55)} L ${p(-0.55, 0.74)} Z ${eye}"/>`;
}

function skull(cx, cy, r) {
  const eye = (ex) => {
    const erx = r * 0.2, ery = r * 0.26, ey = cy - r * 0.08;
    return `M ${f(ex - erx)} ${f(ey)} a ${f(erx)} ${f(ery)} 0 1 0 ${f(erx * 2)} 0 a ${f(erx)} ${f(ery)} 0 1 0 ${f(-erx * 2)} 0`;
  };
  const jw = r * 0.72, jh = r * 0.36, jy = cy + r * 0.95;
  return `<path fill-rule="evenodd" d="M ${f(cx - r)} ${f(cy)} a ${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0 a ${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0 Z M ${f(cx - jw)} ${f(jy)} h ${f(jw * 2)} v ${f(jh)} h ${f(-jw * 2)} Z ${eye(cx - r * 0.34)} ${eye(cx + r * 0.34)}"/>`;
}

function boneBar(x1, y1, x2, y2, w) {
  const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1;
  const px = (-dy / l) * w, py = (dx / l) * w;
  return `M ${f(x1 + px)} ${f(y1 + py)} A ${f(w)} ${f(w)} 0 1 0 ${f(x1 - px)} ${f(y1 - py)} L ${f(x2 - px)} ${f(y2 - py)} A ${f(w)} ${f(w)} 0 1 0 ${f(x2 + px)} ${f(y2 + py)} Z`;
}

const P = (d) => `<path d="${d}"/>`;

const katanaEdge = edge("M 49 9 C 42 20, 32 34, 22 46");
const katanaHamon = edge("M 46 13 C 40 22, 32 34, 26 44", 0.85, 0.4);
const katanaWrap = ink("M 13 52 L 20 49 M 12 56 L 20 52.5 M 11 60 L 18 56.5");

const ICONS = {
  katana_slash: painted("katana_slash", `
    ${P("M 50 6 C 43 18, 33 32, 23 44 L 17 50 C 26 45, 33 39, 37 35 C 45 24, 53 14, 56 8 Z")}
    ${P("M 14 42 L 34 52 L 30 57 L 10 47 Z")}
    ${P("M 18 50 L 8 60 L 14 63 L 24 53 Z")}
    <circle cx="9.5" cy="61" r="3.1"/>
  `, katanaEdge + katanaHamon + katanaWrap + edge("M 16 46 L 30 53", 1.1, 0.45), "metal"),

  riposte: painted("riposte", `
    <path fill-rule="evenodd" d="${ringPath(30, 34, 18, 6.2)}"/>
    ${arrowGeom(18, 48, 22, -26, 3.4).sil}
  `, edge("M 30 18 A 14 14 0 0 1 44 30", 1.3, 0.7) + arrowGeom(18, 48, 22, -26, 3.4).extra, "metal"),

  whirlwind_cut: painted("whirlwind_cut",
    P(arcArrow(32, 32, 24, 8, 0.5, Math.PI * 2 - 0.2)),
    swirl(32, 32, 11, 0.4, 3.4, 1.5, 0.55) + mote(46, 18, 1.6) + mote(18, 44, 1.4) + mote(40, 46, 1.2, 0.6),
    "metal"),

  focus_stance: painted("focus_stance", `
    <path fill-rule="evenodd" d="${ringPath(32, 32, 26, 4.2)}"/>
    ${P("M 27 10 H 37 L 35.2 34 H 28.8 Z")}
    ${P("M 22 33 H 42 V 38.5 H 22 Z")}
    ${P("M 29.4 38.5 H 34.6 V 50 H 29.4 Z")}
  `, edge("M 29 14 L 31 32", 1.5, 0.85) + mote(32, 22, 2.4, 0.9) + ink("M 22 10 H 27 M 37 10 H 42 M 10 30 V 35 M 54 30 V 35"), "metal"),

  wind_blade: painted("wind_blade",
    P("M 8 42 C 16 20, 32 10, 56 14 C 40 18, 28 26, 22 38 C 30 34, 40 32, 48 34 C 34 38, 20 42, 8 42 Z"),
    swirl(24, 28, 10, 0.6, 3.2, 1.6, 0.6) + swirl(36, 22, 7, -0.4, 2.2, 1.2, 0.45) + mote(50, 16, 1.7) + mote(18, 36, 1.3) + edge("M 14 38 C 28 22, 44 14, 54 15", 1.3, 0.8),
    "body"),

  thousand_cuts: painted("thousand_cuts", `
    ${P("M 8 18 L 48 8 L 52 15 L 12 25 Z")}
    ${P("M 8 32 L 52 22 L 55 29 L 11 39 Z")}
    ${P("M 10 46 L 54 36 L 57 43 L 13 53 Z")}
  `, edge("M 10 17 L 48 8", 1.2, 0.8) + edge("M 10 31 L 52 22", 1.1, 0.65) + edge("M 12 45 L 54 36", 1.1, 0.5) + mote(50, 12, 1.4) + mote(54, 26, 1.3) + mote(56, 40, 1.2), "metal"),

  crescent_moon: painted("crescent_moon",
    P("M 44 6 A 24 24 0 1 0 44 58 A 18 18 0 1 1 44 6 Z"),
    edge("M 40 12 A 18 18 0 0 0 28 32", 1.6, 0.85) + mote(30, 18, 1.6) + mote(22, 36, 1.2, 0.6),
    "metal"),

  arcane_bolt: painted("arcane_bolt", `
    ${P("M 32 4 L 50 28 L 32 60 L 14 28 Z")}
    ${P("M 32 16 L 24 28 L 32 46 L 40 28 Z")}
  `, edge("M 32 8 L 46 28 L 32 34", 1.3, 0.75) + swirl(32, 28, 8, -1, 2.2, 1.2, 0.4) + mote(18, 16, 1.5) + mote(48, 18, 1.4) + mote(32, 8, 1.6) + mote(44, 40, 1.2, 0.6), "body"),

  fireball: painted("fireball",
    P("M 32 4 C 35 14, 28 18, 30 26 C 22 22, 16 28, 18 36 C 10 36, 8 46, 14 52 C 18 58, 26 62, 32 62 C 46 62, 56 52, 56 42 C 56 32, 48 26, 46 22 C 50 22, 52 16, 46 12 C 42 16, 38 14, 38 8 C 36 12, 34 10, 32 4 Z"),
    `<g fill="#fff" fill-opacity="0.34">${P("M 32 18 C 36 24, 30 28, 32 34 C 26 32, 24 38, 28 44 C 32 50, 40 48, 42 40 C 44 32, 38 26, 36 20 C 34 24, 33 22, 32 18 Z")}</g>` + mote(18, 30, 1.5) + mote(48, 24, 1.6) + mote(50, 44, 1.3) + mote(22, 50, 1.2, 0.6),
    "body"),

  frost_nova: painted("frost_nova", `
    ${P("M 28.6 4 H 35.4 V 60 H 28.6 Z")}
    ${P("M 28.6 4 H 35.4 V 60 H 28.6 Z").replace("<path", '<path transform="rotate(60 32 32)"')}
    ${P("M 28.6 4 H 35.4 V 60 H 28.6 Z").replace("<path", '<path transform="rotate(120 32 32)"')}
    <circle cx="32" cy="32" r="6.2"/>
  `, mote(32, 32, 2.4) + mote(32, 10, 1.5) + mote(32, 54, 1.4) + mote(14, 22, 1.3) + mote(50, 42, 1.3) + edge("M 32 8 V 18", 1.2, 0.6), "body"),

  blink: painted("blink", `
    ${P("M 4 16 L 26 32 L 4 48 L 12 48 L 34 32 L 12 16 Z")}
    ${P("M 26 16 L 48 32 L 26 48 L 34 48 L 56 32 L 34 16 Z")}
  `, edge("M 8 20 L 22 32", 1.3, 0.7) + mote(16, 12, 1.4) + mote(38, 10, 1.5) + mote(52, 18, 1.2) + mote(20, 52, 1.2, 0.55), "body"),

  chain_lightning: painted("chain_lightning",
    P("M 38 2 L 16 28 H 28 L 20 62 L 52 26 H 36 L 44 2 Z"),
    edge("M 36 6 L 22 26 H 30 L 26 40", 1.6, 0.8) + mote(24, 18, 1.6) + mote(34, 30, 1.4) + mote(40, 16, 1.3) + mote(30, 48, 1.5, 0.7),
    "body"),

  meteor: painted("meteor", `
    ${P("M 36 28 C 46 22, 56 14, 60 6 C 52 16, 48 20, 42 24 C 46 26, 44 34, 36 36 C 38 32, 38 30, 36 28 Z")}
    <circle cx="26" cy="42" r="15"/>
  `, edge("M 18 34 C 22 30, 28 30, 32 36", 1.5, 0.75) + mote(54, 10, 1.6) + mote(48, 18, 1.3) + mote(40, 16, 1.2, 0.6), "body"),

  arcane_shield: painted("arcane_shield", `
    ${P("M 32 4 L 54 14 V 32 C 54 46, 44 54, 32 60 C 20 54, 10 46, 10 32 V 14 Z")}
    ${P("M 32 20 L 42 30 L 32 46 L 22 30 Z")}
  `, swirl(32, 32, 10, -0.8, 2.4, 1.3, 0.45) + edge("M 18 16 L 32 8 L 46 16", 1.3, 0.7) + mote(32, 18, 1.6) + mote(32, 30, 1.8, 0.8), "body"),

  astral_aegis: painted("astral_aegis", `
    <path fill-rule="evenodd" d="${ringPath(32, 32, 26, 6)}"/>
    ${P(starPath(32, 32, 14, 6, 4))}
  `, swirl(32, 32, 16, 0.2, 2.6, 1.2, 0.4) + mote(32, 10, 1.6) + mote(50, 32, 1.4) + mote(32, 54, 1.3) + mote(14, 32, 1.3), "body"),

  greatsword_cleave: painted("greatsword_cleave", `
    ${P("M 24 3 H 40 L 37 40 H 27 Z")}
    ${P("M 14 38 H 50 V 47 H 14 Z")}
    ${P("M 29 47 H 35 V 57 H 29 Z")}
    ${P("M 25 56 H 39 V 61 H 25 Z")}
  `, edge("M 26 6 L 28 38", 1.5, 0.85) + edge("M 38 6 L 36 38", 1.1, 0.4) + ink("M 32 8 V 36", 2.2, 0.45) + ink("M 30 50 L 34 48 M 30 53 L 34 51 M 30 56 L 34 54"), "metal"),

  shield_bash: painted("shield_bash", `
    ${P("M 8 8 H 56 V 32 C 56 46, 46 56, 32 62 C 18 56, 8 46, 8 32 Z")}
    <circle cx="32" cy="30" r="7"/>
    ${P("M 20 26 L 32 38 L 44 26 L 40 22 L 32 30 L 24 22 Z")}
  `, edge("M 14 12 H 50", 1.4, 0.65) + edge("M 26 26 A 6 6 0 0 1 38 28", 1.1, 0.7), "metal"),

  iron_wall: painted("iron_wall",
    P("M 6 58 V 28 H 16 V 12 H 26 V 28 H 38 V 12 H 48 V 28 H 58 V 58 Z"),
    ink("M 8 40 H 56 M 8 50 H 56 M 21 30 V 56 M 43 30 V 56") + edge("M 16 14 H 26 M 38 14 H 48", 1.4, 0.7),
    "metal"),

  ground_slam: painted("ground_slam", `
    ${P("M 32 4 L 46 28 H 38 V 34 H 26 V 28 H 18 Z")}
    <path fill-rule="evenodd" d="${ringPath(32, 48, 16, 5)}"/>
  `, edge("M 26 12 L 32 6 L 38 12", 1.3, 0.75) + ink("M 20 52 L 28 46 L 36 54 L 44 48"), "metal"),

  juggernaut_charge: painted("juggernaut_charge",
    P("M 4 22 H 30 V 10 L 58 32 L 30 54 V 42 H 4 Z"),
    edge("M 8 26 H 28", 1.6, 0.7) + ink("M 12 22 V 42") + mote(48, 32, 1.8) + mote(40, 24, 1.2, 0.5),
    "metal"),

  war_cry: painted("war_cry", `
    ${P("M 12 38 C 12 24, 24 18, 36 22 L 56 14 V 32 L 36 30 C 28 34, 24 38, 24 46 L 16 56 Z")}
    ${P("M 8 20 A 10 10 0 0 1 8 36 L 12 34 A 7 7 0 0 0 12 22 Z")}
  `, edge("M 20 30 C 30 26, 40 24, 52 18", 1.3, 0.65) + swirl(10, 22, 8, -2.2, -0.4, 1.4, 0.55), "body"),

  earthsplitter: painted("earthsplitter", `
    ${P("M 29 4 H 35 L 33.5 22 L 46 54 H 36 L 32 32 L 28 54 H 18 L 30.5 22 Z")}
    ${P("M 8 54 H 56 V 60 H 8 Z")}
  `, edge("M 31 8 L 32 28", 1.3, 0.75) + ink("M 14 57 H 50") + mote(32, 16, 1.4), "metal"),

  arrow_shot: painted("arrow_shot", `
    ${P("M 26 6 C 8 16, 6 32, 8 48 C 10 58, 20 60, 26 56 L 24 50 C 16 50, 14 36, 18 22 C 20 14, 24 10, 26 6 Z")}
    ${arrowGeom(32, 33, 24, -1, 3).sil}
  `, edge("M 26 8 Q 36 32 26 56", 1.7, 0.92) + ink("M 18 30 H 24 M 17 34 H 24 M 18 38 H 24") + arrowGeom(32, 33, 24, -1, 3).extra, "metal"),

  multishot: painted("multishot",
    arrowGeom(32, 54, 0, -30, 3.3).sil + arrowGeom(30, 54, -14, -26, 3).sil + arrowGeom(34, 54, 14, -26, 3).sil,
    arrowGeom(32, 54, 0, -30, 3.3).extra + arrowGeom(30, 54, -14, -26, 3).extra + arrowGeom(34, 54, 14, -26, 3).extra,
    "metal"),

  rain_of_arrows: painted("rain_of_arrows",
    arrowGeom(14, 6, 0, 28, 3).sil + arrowGeom(32, 3, 0, 32, 3.2).sil + arrowGeom(50, 6, 0, 28, 3).sil + P("M 8 54 H 56 V 60 H 8 Z"),
    arrowGeom(14, 6, 0, 28, 3).extra + arrowGeom(32, 3, 0, 32, 3.2).extra + arrowGeom(50, 6, 0, 28, 3).extra,
    "metal"),

  evasive_roll: painted("evasive_roll",
    P(arcArrow(32, 32, 22, 7, -2.4, 2.8)),
    swirl(32, 32, 10, -1, 2, 1.4, 0.45) + mote(48, 18, 1.5) + mote(16, 44, 1.3),
    "body"),

  piercing_shot: painted("piercing_shot", `
    ${P("M 24 4 H 32 V 20 H 24 Z")}
    ${P("M 24 44 H 32 V 60 H 24 Z")}
    ${arrowGeom(4, 32, 34, 0, 3.2).sil}
  `, arrowGeom(4, 32, 34, 0, 3.2).extra + edge("M 24 8 H 32 M 24 52 H 32", 1, 0.45), "metal"),

  explosive_arrow: painted("explosive_arrow", `
    ${arrowGeom(6, 50, 22, -20, 3.2).sil}
    ${P(starPath(46, 20, 14, 6, 8))}
  `, arrowGeom(6, 50, 22, -20, 3.2).extra + mote(46, 20, 2) + mote(58, 10, 1.4) + mote(36, 10, 1.3) + mote(56, 28, 1.2), "metal"),

  eagle_eye: painted("eagle_eye", `
    <path fill-rule="evenodd" d="M 4 32 C 12 18, 22 12, 32 12 C 42 12, 52 18, 60 32 C 52 46, 42 52, 32 52 C 22 52, 12 46, 4 32 Z M 32 24 a 8 8 0 1 0 0.1 0 Z"/>
    <circle cx="32" cy="32" r="3.6"/>
  `, edge("M 14 26 C 22 20, 28 18, 32 18", 1.4, 0.7) + mote(29, 29, 1.5), "body"),

  juggled_dagger: painted("juggled_dagger", `
    <g transform="rotate(-18 32 34)">
      ${P("M 28 2 L 36 2 L 42 22 L 32 36 L 22 22 Z")}
      ${P("M 18 34 H 46 V 39 H 18 Z")}
      ${P("M 29 39 H 35 V 54 H 29 Z")}
      <circle cx="32" cy="56" r="3.2"/>
    </g>
  `, edge("M 30 8 L 33 24", 1.45, 0.85) + ink("M 30 42 L 34 40.5 M 30 46 L 34 44.5 M 30 50 L 34 48.5"), "metal"),

  knife_fan: painted("knife_fan",
    arrowGeom(32, 56, 0, -28, 2.6).sil + arrowGeom(30, 56, -12, -24, 2.4).sil + arrowGeom(34, 56, 12, -24, 2.4).sil + arrowGeom(28, 56, -20, -18, 2.2).sil + arrowGeom(36, 56, 20, -18, 2.2).sil,
    edge("M 32 40 V 30", 1, 0.6) + mote(32, 16, 1.3) + mote(18, 24, 1.2) + mote(46, 24, 1.2),
    "metal"),

  smoke_and_mirrors: painted("smoke_and_mirrors", `
    ${P("M 16 46 C 6 46, 6 34, 14 32 C 12 22, 22 16, 28 24 C 32 14, 46 16, 46 26 C 56 26, 58 40, 48 44 C 46 48, 20 48, 16 46 Z")}
    ${P("M 32 28 L 38 34 L 32 40 L 26 34 Z")}
  `, swirl(22, 30, 6, 0.2, 2.8, 1.3, 0.45) + mote(12, 28, 1.4) + mote(50, 30, 1.5) + mote(40, 18, 1.2, 0.6) + edge("M 28 32 L 32 36 L 36 32", 1, 0.7), "body"),

  jack_in_the_box: painted("jack_in_the_box", `
    ${P("M 10 32 H 54 V 58 H 10 Z")}
    ${P("M 10 32 L 16 24 H 54 V 32 Z")}
    ${P("M 22 32 L 32 8 L 42 32 Z")}
    <circle cx="32" cy="10" r="3.4"/>
    ${P("M 29 22 H 35 V 32 H 29 Z")}
  `, edge("M 14 36 H 50", 1.2, 0.55) + ink("M 18 42 H 46 M 18 50 H 46") + edge("M 26 18 L 32 10 L 38 18", 1.1, 0.7) + mote(32, 10, 1.3), "body"),

  wild_card: painted("wild_card", `
    ${P("M 16 6 H 48 A 4 4 0 0 1 52 10 V 54 A 4 4 0 0 1 48 58 H 16 A 4 4 0 0 1 12 54 V 10 A 4 4 0 0 1 16 6 Z")}
    ${P(starPath(32, 34, 12, 5.2, 5))}
  `, edge("M 18 10 H 46", 1.3, 0.6) + mote(32, 34, 1.8) + mote(20, 16, 1.2, 0.55), "body"),

  confetti_cannon: painted("confetti_cannon", `
    ${P("M 6 52 L 24 32 L 32 42 Z")}
    ${P("M 24 32 L 50 8 L 58 22 L 32 42 Z")}
  `, mote(46, 8, 2) + mote(56, 12, 1.6) + mote(54, 28, 1.7) + mote(42, 22, 1.4) + mote(36, 14, 1.2, 0.6) + edge("M 28 34 L 52 12", 1.3, 0.6), "metal"),

  grand_finale: painted("grand_finale",
    P(starPath(32, 32, 26, 10, 10)),
    mote(32, 32, 2.4) + mote(32, 8, 1.6) + mote(52, 20, 1.4) + mote(48, 46, 1.3) + mote(16, 46, 1.4) + mote(12, 22, 1.3) + swirl(32, 32, 12, 0.3, 2.8, 1.3, 0.4),
    "body"),

  runeblade_strike: painted("runeblade_strike", `
    ${P("M 29 3 H 35 L 34 38 H 30 Z")}
    ${P("M 14 36 H 50 L 46 44 H 18 Z")}
    ${P("M 30 44 H 34 V 56 H 30 Z")}
    ${P("M 26 55 H 38 V 61 H 26 Z")}
  `, edge("M 30.5 6 L 31.5 34", 1.35, 0.9) +
    `<path d="M 32 12 l 2.4 3 -2.4 3 -2.4 -3 Z M 32 22 l 2.4 3 -2.4 3 -2.4 -3 Z M 32 32 l 2 2.4 -2 2.4 -2 -2.4 Z" fill="none" stroke="#fff" stroke-width="1.15" stroke-linejoin="round" stroke-opacity="0.9"/>` +
    ink("M 31 48 L 33 46.5 M 31 51 L 33 49.5 M 31 54 L 33 52.5"),
    "metal"),

  death_grip: painted("death_grip",
    P("M 12 38 C 10 24, 18 16, 24 26 L 27 36 L 30 14 C 31 8, 38 8, 40 18 L 37 36 L 44 18 C 47 12, 56 14, 54 26 L 44 42 C 40 54, 22 58, 14 50 C 10 46, 10 42, 12 38 Z"),
    edge("M 22 28 C 26 22, 30 20, 32 26", 1.2, 0.55) + ink("M 26 40 L 30 36 L 36 42") + mote(34, 20, 1.3),
    "body"),

  blood_boil: painted("blood_boil",
    P("M 32 4 C 33 16, 54 26, 54 40 A 22 22 0 1 1 10 40 C 10 26, 31 16, 32 4 Z"),
    `<g fill="#000" fill-opacity="0.28">${P("M 22 44 C 24 40, 40 40, 42 46 V 52 A 12 12 0 1 1 22 52 Z")}</g><g fill="#fff" fill-opacity="0.3">${P("M 32 30 C 38 32, 44 36, 44 42 A 10 10 0 1 1 22 40 C 22 36, 26 32, 32 30 Z")}</g>` + edge("M 24 22 C 28 16, 32 12, 34 18", 1.4, 0.65) + mote(26, 40, 1.7) + mote(38, 36, 1.3),
    "body"),

  bone_armor: painted("bone_armor", `
    ${P(boneBar(12, 16, 52, 48, 4.6))}
    ${P(boneBar(52, 16, 12, 48, 4.6))}
  `, edge("M 20 22 L 44 42", 1.5, 0.55) + edge("M 44 22 L 20 42", 1.3, 0.4) + ink("M 16 18 L 22 22 M 48 18 L 42 22 M 16 46 L 22 42 M 48 46 L 42 42"), "body"),

  soul_reaper: painted("soul_reaper", `
    ${P("M 16 58 L 22 54 L 40 22 L 34 18 Z")}
    ${P("M 36 14 C 56 10, 62 28, 50 38 L 42 30 C 50 26, 50 18, 38 20 Z")}
  `, edge("M 40 16 C 52 16, 56 26, 48 32", 1.6, 0.85) + ink("M 20 54 L 24 50 M 24 50 L 28 46 M 28 44 L 32 40") + mote(52, 22, 1.5), "metal"),

  army_of_the_dead: painted("army_of_the_dead",
    skull(18, 30, 9) + skull(46, 30, 9) + skull(32, 38, 12),
    edge("M 26 30 H 30 M 40 34 H 46", 1, 0.4) + mote(32, 30, 1.4, 0.7),
    "body"),

  death_coil: painted("death_coil",
    P("M 16 44 C 8 28, 18 12, 34 16 C 50 20, 54 40, 40 46 C 28 52, 22 40, 30 32 C 36 26, 44 30, 46 36 L 58 28 L 50 46 L 40 38 Z"),
    swirl(30, 30, 14, 0.2, 4.2, 1.6, 0.5) + swirl(32, 32, 7, 0.8, 3.6, 1.2, 0.45) + mote(56, 26, 1.7) + mote(20, 18, 1.4) + edge("M 46 34 L 56 28", 1.3, 0.8),
    "body"),

  twin_blades: painted("twin_blades", `
    <g transform="rotate(-32 32 34)">
      ${P("M 29 6 H 35 L 34 32 H 30 Z")}
      ${P("M 22 30 H 42 V 35 H 22 Z")}
      ${P("M 30 35 H 34 V 50 H 30 Z")}
    </g>
    <g transform="rotate(32 32 34)">
      ${P("M 29 6 H 35 L 34 32 H 30 Z")}
      ${P("M 22 30 H 42 V 35 H 22 Z")}
      ${P("M 30 35 H 34 V 50 H 30 Z")}
    </g>
  `, edge("M 24 16 L 28 28", 1.1, 0.7) + edge("M 40 16 L 36 28", 1.1, 0.7), "metal"),

  snare_trap: painted("snare_trap", `
    <path fill-rule="evenodd" d="${ringPath(32, 32, 24, 5.5)}"/>
    ${P("M 32 12 L 28 20 H 36 Z M 32 52 L 36 44 H 28 Z M 12 32 L 20 28 V 36 Z M 52 32 L 44 36 V 28 Z M 16 16 L 24 22 L 20 26 Z M 48 16 L 44 26 L 40 22 Z M 16 48 L 20 38 L 24 42 Z M 48 48 L 40 42 L 44 38 Z")}
  `, edge("M 20 20 A 16 16 0 0 1 44 20", 1.2, 0.5) + mote(32, 32, 1.6, 0.55), "metal"),

  call_wolf: painted("call_wolf", wolf(31, 32, 22),
    edge("M 22 30 C 28 26, 34 28, 38 34", 1.2, 0.45) + mote(40, 30, 1.5), "body"),

  healing_herbs: painted("healing_herbs", `
    ${P("M 28 58 V 26 H 36 V 58 Z")}
    ${P("M 32 34 C 10 32, 8 14, 18 10 C 26 18, 30 26, 32 34 Z")}
    ${P("M 32 30 C 54 26, 58 12, 46 8 C 38 16, 34 24, 32 30 Z")}
    ${P("M 32 24 C 24 16, 26 8, 32 5 C 38 10, 36 18, 32 24 Z")}
  `, edge("M 20 18 C 24 16, 28 20, 32 28", 1.2, 0.6) + edge("M 44 16 C 40 18, 36 22, 32 28", 1.1, 0.45) + ink("M 32 30 V 54"), "body"),

  venom_blades: painted("venom_blades",
    arrowGeom(14, 50, 4, -32, 2.8).sil + arrowGeom(40, 50, 4, -32, 2.8).sil + P("M 32 34 C 33 40, 42 42, 42 50 A 10 10 0 1 1 22 50 C 22 42, 31 40, 32 34 Z"),
    arrowGeom(14, 50, 4, -32, 2.8).extra + edge("M 28 42 C 32 38, 34 36, 36 42", 1.2, 0.6) + mote(30, 48, 1.4) + mote(38, 44, 1.2, 0.6),
    "metal"),

  hunters_volley: painted("hunters_volley",
    arrowGeom(4, 16, 36, 0, 2.8).sil + arrowGeom(4, 32, 42, 0, 3.1).sil + arrowGeom(4, 48, 36, 0, 2.8).sil,
    arrowGeom(4, 16, 36, 0, 2.8).extra + arrowGeom(4, 32, 42, 0, 3.1).extra + arrowGeom(4, 48, 36, 0, 2.8).extra,
    "metal"),

  spike_trap: painted("spike_trap", `
    <path fill-rule="evenodd" d="${ringPath(32, 40, 22, 5)}"/>
    ${P("M 14 44 L 18 18 L 22 44 Z M 25 44 L 29 10 L 33 44 Z M 36 44 L 40 14 L 44 44 Z M 45 44 L 49 22 L 52 44 Z")}
  `, edge("M 29 14 L 30 34", 1.2, 0.7) + edge("M 40 18 L 41 34", 1.1, 0.5) + mote(24, 52, 1.5, 0.6), "metal"),

  smoke_bomb: painted("smoke_bomb", `
    <circle cx="26" cy="42" r="14"/>
    ${P("M 32 30 L 38 22 L 42 26 L 36 32 Z")}
    ${P("M 38 22 C 44 14, 54 16, 54 24 C 60 24, 62 34, 54 36 C 52 42, 42 40, 42 34 C 36 34, 36 26, 38 22 Z")}
  `, edge("M 18 36 A 10 10 0 0 1 28 30", 1.3, 0.6) + mote(50, 22, 1.6, 0.6) + mote(56, 32, 1.3, 0.5), "body"),

  alpha_pack: painted("alpha_pack",
    wolf(22, 38, 16, true) + wolf(40, 30, 20),
    mote(46, 26, 1.4) + edge("M 36 28 C 42 26, 48 30, 50 36", 1.1, 0.4), "body"),

  heavenly_severance: painted("heavenly_severance", `
    ${P("M 46 6 A 26 26 0 1 0 46 58 A 16 16 0 1 1 46 6 Z")}
  `, `<g fill="#fff" fill-opacity="0.28">${P("M 40 14 A 16 16 0 1 0 40 50 A 10 10 0 1 1 40 14 Z")}</g>` + edge("M 38 12 A 20 20 0 0 0 22 34", 1.7, 0.85) + swirl(28, 32, 11, 0.6, 3.6, 1.4, 0.45) + mote(42, 14, 1.7) + mote(18, 36, 1.5) + mote(34, 50, 1.3, 0.65), "metal"),

  cataclysm: painted("cataclysm", `
    ${P("M 34 30 C 48 22, 60 12, 62 4 C 52 14, 46 20, 40 26 C 46 28, 42 36, 34 38 Z")}
    <circle cx="26" cy="44" r="16"/>
    ${P("M 8 56 L 18 48 L 26 58 L 36 46 L 48 58 L 58 50 V 62 H 8 Z")}
  `, edge("M 16 38 C 22 32, 30 34, 34 42", 1.5, 0.7) + mote(58, 8, 1.8) + mote(50, 16, 1.4) + mote(42, 14, 1.2) + mote(18, 40, 1.3, 0.6) + ink("M 16 58 L 24 52 L 34 60"), "body"),

  titans_wrath: painted("titans_wrath", `
    ${P("M 20 30 C 18 16, 24 8, 32 8 C 40 8, 46 16, 44 30 L 52 34 V 42 H 44 V 46 H 20 V 42 H 12 V 34 Z")}
    ${P("M 24 46 H 40 V 54 H 24 Z")}
    ${P("M 8 56 L 18 48 L 28 58 L 36 46 L 48 58 L 56 50 V 62 H 8 Z")}
  `, edge("M 24 18 C 28 14, 36 14, 40 18", 1.5, 0.75) + ink("M 24 28 V 40 M 32 24 V 44 M 40 28 V 40") + mote(32, 16, 1.6), "metal"),

  starfall_barrage: painted("starfall_barrage", `
    ${arrowGeom(8, 48, 16, -22, 2.6).sil}
    ${arrowGeom(22, 54, 10, -26, 2.6).sil}
    ${arrowGeom(36, 54, 4, -26, 2.6).sil}
    ${P(starPath(40, 16, 8, 3.4, 5))}
    ${P(starPath(28, 22, 5, 2.2, 5))}
    ${P(starPath(52, 22, 5, 2.2, 5))}
  `, mote(40, 16, 1.6) + mote(54, 12, 1.3) + mote(22, 12, 1.2) + arrowGeom(22, 54, 10, -26, 2.6).extra, "metal"),

  curtain_call: painted("curtain_call", `
    ${P("M 14 10 H 50 V 18 C 44 16, 38 22, 32 22 C 26 22, 20 16, 14 18 Z")}
    ${P("M 16 24 H 48 V 52 C 40 58, 24 58, 16 52 Z")}
    <circle cx="24" cy="36" r="3.2"/><circle cx="40" cy="36" r="3.2"/>
    ${P("M 26 46 Q 32 50, 38 46")}
  `, edge("M 18 14 H 46", 1.3, 0.65) + mote(32, 8, 1.6) + mote(10, 20, 1.3) + mote(54, 18, 1.4) + mote(8, 40, 1.2, 0.55) + swirl(32, 14, 8, -0.6, 2, 1.2, 0.4), "body"),

  lichs_dominion: painted("lichs_dominion", `
    ${P("M 12 22 L 18 8 L 24 20 L 32 4 L 40 20 L 46 8 L 52 22 Z")}
    ${skull(32, 40, 14)}
  `, edge("M 18 10 L 24 18 M 32 6 L 32 16 M 46 10 L 40 18", 1.15, 0.75) + mote(32, 8, 1.7) + mote(32, 34, 1.4, 0.65), "metal"),

  call_of_the_wild: painted("call_of_the_wild", `
    ${P("M 30 34 C 18 34, 10 26, 12 16 L 18 22 L 20 10 L 26 20 L 32 8 L 34 22 L 42 12 L 40 24 C 52 26, 54 38, 44 42 L 48 52 L 36 46 L 34 56 L 28 46 L 18 54 L 24 42 C 18 40, 16 38, 30 34 Z")}
    ${P("M 46 10 A 8 8 0 1 0 46 26 A 6 6 0 1 1 46 10 Z")}
  `, edge("M 22 24 C 28 20, 34 22, 38 28", 1.2, 0.5) + mote(48, 14, 1.4) + mote(16, 18, 1.2, 0.55), "body"),

  potion_hp: painted("potion_hp", `
    ${P("M 26 4 H 38 V 12 H 42 V 16 L 50 26 V 42 C 50 56, 42 60, 32 60 C 22 60, 14 56, 14 42 V 26 L 22 16 V 12 H 26 Z")}
  `, `
    <g fill="url(#potion_hp-liq)">${P("M 20 38 C 24 34, 28 36, 32 34 C 38 36, 44 34, 46 38 V 46 C 46 54, 40 58, 32 58 C 24 58, 18 54, 18 46 Z")}</g>
    ${edge("M 22 28 C 20 36, 20 46, 24 54", 2.1, 0.8)}
    ${edge("M 22 38 C 28 35, 36 35, 44 38", 1.1, 0.65)}
    ${ink("M 27 6 H 37 M 27 9 H 37")}
    ${mote(26, 46, 1.6)}
    ${mote(36, 50, 1.1, 0.55)}
  `, "body"),

  potion_mp: painted("potion_mp", `
    ${P("M 26 3 H 38 V 10 L 50 22 V 42 L 38 58 H 26 L 14 42 V 22 Z")}
  `, `
    <g fill="url(#potion_mp-liq)">${P("M 20 36 L 32 30 L 44 36 V 44 L 32 54 L 20 44 Z")}</g>
    ${P("M 32 34 L 38 40 L 32 50 L 26 40 Z")}
    <g fill="#fff" fill-opacity="0.45">${P("M 32 36 L 36 40 L 32 46 L 28 40 Z")}</g>
    ${edge("M 20 24 L 26 16", 2, 0.75)}
    ${edge("M 22 36 L 32 32 L 42 36", 1.1, 0.6)}
    ${ink("M 27 5 H 37 M 27 8 H 37")}
    ${mote(32, 40, 1.5)}
  `, "body"),
};

export function abilitySvg(id) {
  return ICONS[id] || ICONS.katana_slash;
}

export function potionSvg(kind) {
  return kind === "mp" ? ICONS.potion_mp : ICONS.potion_hp;
}
