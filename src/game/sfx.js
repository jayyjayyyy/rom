// Attack sounds, made from scratch with the Web Audio API (no sound files, so they cost nothing
// in download size and work offline). Every move has its own recipe, timed so the main sound
// lands on the blow. Distant attackers are quieter and panned left/right; bigger creatures
// sound deeper.
import { pickMove } from "./moves.js";

const KEY = "ashen-depths-sfx";
let ctx = null, out = null, noiseBuf = null;
let volume = load();
let voices = 0;
const recent = new Map(); // sound name → last start time, so a crowd doesn't stack the same sound
export const sfx = { live: false, listener: { x: 0, z: 0 } };

function load() {
  try { const v = parseFloat(localStorage.getItem(KEY)); return Number.isFinite(v) ? v : 0.8; } catch { return 0.8; }
}
export function getVolume() { return volume; }
export function setVolume(v) {
  volume = v;
  try { localStorage.setItem(KEY, String(v)); } catch { /* ignore */ }
  if (out) out.gain.value = volume;
}

// Browsers only allow sound after the player touches or presses something.
function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      const comp = ctx.createDynamicsCompressor(); // keeps a big fight from clipping
      comp.threshold.value = -14; comp.ratio.value = 6;
      out = ctx.createGain(); out.gain.value = volume;
      out.connect(comp).connect(ctx.destination);
      noiseBuf = makeNoise(ctx);
    }
    if (ctx.state === "suspended") ctx.resume();
  } catch { /* no audio on this device */ }
}
if (typeof window !== "undefined") for (const ev of ["pointerdown", "keydown", "touchend"]) window.addEventListener(ev, unlock, { passive: true });

function makeNoise(c) {
  const buf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// ---------------- building blocks ----------------
// Each takes the output node `o`, a start time `t` and options; times in seconds, pitch multiplied by `p`.
function env(g, t, { a = 0.005, d = 0.2, peak = 1 }) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function noise(o, t, { f0 = 1000, f1 = f0, q = 1, type = "bandpass", a = 0.01, d = 0.2, g = 0.5 }) {
  const c = o.context, src = c.createBufferSource(), flt = c.createBiquadFilter(), gn = c.createGain();
  src.buffer = noiseBuf || (noiseBuf = makeNoise(c)); src.loop = true;
  flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d);
  env(gn, t, { a, d, peak: g });
  src.connect(flt).connect(gn).connect(o);
  src.start(t, Math.random() * 0.8); src.stop(t + a + d + 0.05);
}
function tone(o, t, { f0 = 440, f1 = f0, type = "sine", a = 0.005, d = 0.2, g = 0.3, glide = null, lp = null, vib = 0 }) {
  const c = o.context, osc = c.createOscillator(), gn = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + (glide ?? a + d));
  let node = osc;
  if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = vib; lg.gain.value = f0 * 0.04; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + a + d + 0.05); }
  if (lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = lp; node.connect(f); node = f; }
  env(gn, t, { a, d, peak: g });
  node.connect(gn).connect(o);
  osc.start(t); osc.stop(t + a + d + 0.05);
}
// Metal ringing: a few out-of-tune partials.
function clang(o, t, p, { f = 520, d = 0.5, g = 0.18 } = {}) {
  for (const [m, k] of [[1, 1], [2.76, 0.6], [5.4, 0.35], [8.93, 0.2]]) tone(o, t, { f0: f * m * p, type: "triangle", d: d / Math.sqrt(m), g: g * k });
  noise(o, t, { f0: 4000, type: "highpass", d: 0.04, g: 0.25 });
}
const whoosh = (o, t, p, { lo = 500, hi = 2400, len = 0.2, g = 0.55 } = {}) => noise(o, t - len * 0.7, { f0: lo * p, f1: hi * p, q: 1.4, a: len * 0.7, d: len * 0.5, g });
const thud = (o, t, p, { f = 110, d = 0.3, g = 0.6 } = {}) => { tone(o, t, { f0: f * p, f1: f * 0.4 * p, d, g }); noise(o, t, { f0: 400 * p, f1: 120, type: "lowpass", d: d * 0.8, g: g * 0.6 }); };
const growl = (o, t, p, { f = 85, d = 0.5, g = 0.25 } = {}) => tone(o, t, { f0: f * p, f1: f * 0.8 * p, type: "sawtooth", a: 0.05, d, g, lp: 700 * p, vib: 23 });

// ---------------- recipes ----------------
// recipe(o, T, p, w): T = when the blow lands, w = wind-up length (some moves sound during it too).
const R = {
  swing: (o, T, p) => whoosh(o, T, p),
  heavy_swing: (o, T, p) => { whoosh(o, T, p, { lo: 260, hi: 1300, len: 0.32, g: 0.55 }); thud(o, T, p, { g: 0.35 }); },
  club: (o, T, p) => { whoosh(o, T, p, { lo: 300, hi: 1400, len: 0.24 }); thud(o, T, p, { f: 140, d: 0.2, g: 0.4 }); tone(o, T, { f0: 190 * p, type: "triangle", d: 0.08, g: 0.25 }); },
  stab: (o, T, p) => { whoosh(o, T, p, { lo: 1400, hi: 3600, len: 0.1, g: 0.4 }); tone(o, T, { f0: 2400 * p, d: 0.06, g: 0.06 }); },
  twin_swing: (o, T, p) => { whoosh(o, T - 0.06, p * 1.08); whoosh(o, T, p); },
  big_swing: (o, T, p) => { whoosh(o, T, p, { lo: 350, hi: 2000, len: 0.45, g: 0.6 }); clang(o, T + 0.02, p, { f: 700, d: 0.7, g: 0.07 }); },
  claw: (o, T, p) => { for (let i = 0; i < 3; i++) noise(o, T + i * 0.035, { f0: 2500 * p, f1: 6000 * p, type: "highpass", d: 0.07, g: 0.3 }); growl(o, T - 0.2, p * 1.4, { d: 0.3, g: 0.12 }); },
  bite: (o, T, p) => { growl(o, T - 0.25, p, { d: 0.3, g: 0.18 }); noise(o, T, { f0: 3000 * p, type: "highpass", d: 0.04, g: 0.6 }); tone(o, T, { f0: 300 * p, f1: 120 * p, d: 0.06, g: 0.3 }); },
  hiss: (o, T, p) => { noise(o, T - 0.25, { f0: 4500 * p, f1: 3000 * p, type: "highpass", a: 0.1, d: 0.3, g: 0.25 }); noise(o, T, { f0: 2500 * p, type: "highpass", d: 0.05, g: 0.4 }); },
  imp: (o, T, p) => { tone(o, T - 0.15, { f0: 900 * p, f1: 1500 * p, type: "sawtooth", a: 0.02, d: 0.18, g: 0.1, lp: 3000, vib: 30 }); R.flare(o, T, p); },
  flare: (o, T, p) => { noise(o, T - 0.05, { f0: 1600 * p, f1: 300 * p, type: "lowpass", a: 0.05, d: 0.35, g: 0.5 }); for (let i = 0; i < 4; i++) noise(o, T + Math.random() * 0.3, { f0: 3000, type: "highpass", d: 0.015, g: 0.2 }); },
  flutter: (o, T, p) => { for (let i = 0; i < 6; i++) noise(o, T - 0.25 + i * 0.06, { f0: 700 * p, type: "lowpass", d: 0.05, g: 0.4 }); },
  drake_bite: (o, T, p) => { growl(o, T - 0.35, p * 0.7, { d: 0.45, g: 0.3 }); R.bite(o, T, p * 0.6); thud(o, T, p * 0.7, { g: 0.3 }); },
  fire_breath: (o, T, p) => {
    growl(o, T - 0.3, p * 0.7, { f: 70, d: 0.4, g: 0.25 });
    noise(o, T, { f0: 2500 * p, f1: 500 * p, type: "lowpass", a: 0.08, d: 1.1, g: 0.7 });
    for (let i = 0; i < 10; i++) noise(o, T + Math.random() * 1.0, { f0: 3500, type: "highpass", d: 0.012, g: 0.25 });
  },
  slam: (o, T, p, w) => {
    if (w > 0.5) noise(o, T - w, { f0: 200 * p, f1: 900 * p, type: "bandpass", a: w * 0.9, d: 0.1, g: 0.2 }); // rising strain
    whoosh(o, T, p, { lo: 200, hi: 900, len: 0.3, g: 0.4 });
    tone(o, T, { f0: 95 * p, f1: 30 * p, d: 0.6, g: 0.8 });
    noise(o, T, { f0: 500 * p, f1: 80, type: "lowpass", d: 0.55, g: 0.7 });
    for (let i = 0; i < 5; i++) noise(o, T + 0.05 + Math.random() * 0.3, { f0: (700 + Math.random() * 900) * p, q: 4, d: 0.04, g: 0.15 }); // rocks
  },
  roar: (o, T, p) => { growl(o, T - 0.1, p * 0.7, { f: 70, d: 1.0, g: 0.4 }); noise(o, T - 0.1, { f0: 900 * p, f1: 400 * p, type: "bandpass", a: 0.1, d: 0.9, g: 0.3 }); },
  warcry: (o, T, p) => { for (const f of [700, 1150]) tone(o, T - 0.05, { f0: 190 * p, f1: 230 * p, type: "sawtooth", a: 0.06, d: 0.5, g: 0.14, lp: f * p }); },
  howl: (o, T, p) => { tone(o, T - 0.1, { f0: 420 * p, f1: 680 * p, glide: 0.35, a: 0.15, d: 0.8, g: 0.26, vib: 6 }); },
  bow: (o, T, p, w) => {
    if (w > 0.25) noise(o, T - w, { f0: 900 * p, f1: 1400 * p, q: 3, a: w * 0.8, d: 0.05, g: 0.08 }); // the draw creaks
    tone(o, T, { f0: 230 * p, f1: 180 * p, type: "triangle", d: 0.25, g: 0.35 }); tone(o, T, { f0: 920 * p, d: 0.12, g: 0.08 });
    noise(o, T + 0.01, { f0: 2200 * p, f1: 4500 * p, q: 2, d: 0.12, g: 0.25 });
  },
  bow_heavy: (o, T, p, w) => { R.bow(o, T, p * 0.8, w); thud(o, T, p, { f: 160, d: 0.12, g: 0.2 }); },
  bow_volley: (o, T, p, w) => { for (let i = 0; i < 3; i++) R.bow(o, T + i * 0.07, p * (1 + i * 0.05), i ? 0 : w); },
  throw: (o, T, p) => whoosh(o, T, p, { lo: 1200, hi: 3200, len: 0.12, g: 0.5 }),
  knives: (o, T, p) => { for (let i = 0; i < 5; i++) whoosh(o, T + i * 0.03, p * (1 + i * 0.06), { lo: 1500, hi: 3800, len: 0.09, g: 0.32 }); },
  arcane: (o, T, p) => { tone(o, T - 0.05, { f0: 520 * p, f1: 1100 * p, d: 0.25, g: 0.15 }); tone(o, T - 0.05, { f0: 527 * p, f1: 1120 * p, d: 0.25, g: 0.12 }); noise(o, T, { f0: 5000, type: "highpass", d: 0.12, g: 0.1 }); },
  fireball: (o, T, p) => { whoosh(o, T, p, { lo: 300, hi: 1200, len: 0.25, g: 0.4 }); noise(o, T, { f0: 1800 * p, f1: 300 * p, type: "lowpass", d: 0.5, g: 0.55 }); tone(o, T, { f0: 120 * p, f1: 60 * p, d: 0.35, g: 0.25 }); },
  volley_magic: (o, T, p) => { for (let i = 0; i < 3; i++) R.arcane(o, T + i * 0.06, p * (1 + i * 0.12)); },
  cast_up: (o, T, p, w) => { tone(o, T - Math.min(0.5, w || 0.3), { f0: 280 * p, f1: 1500 * p, glide: 0.5, a: 0.1, d: 0.55, g: 0.2 }); R.sparkle(o, T, p); },
  meteor: (o, T, p) => { R.cast_up(o, T, p, 0.3); tone(o, T + 0.2, { f0: 2200 * p, f1: 300 * p, glide: 0.7, a: 0.05, d: 0.7, g: 0.07 }); },
  frost: (o, T, p) => { for (const [f, dt] of [[1800, 0], [2400, 0.04], [3100, 0.08], [2050, 0.12]]) tone(o, T + dt, { f0: f * p, d: 0.4, g: 0.07 }); noise(o, T, { f0: 6000, f1: 3000, type: "highpass", d: 0.5, g: 0.25 }); },
  lightning: (o, T, p) => { for (let i = 0; i < 8; i++) noise(o, T + Math.random() * 0.25, { f0: 2000, type: "highpass", d: 0.03, g: 0.4 }); tone(o, T, { f0: 120 * p, f1: 55 * p, type: "sawtooth", d: 0.3, g: 0.15, lp: 2000 }); },
  dark_nova: (o, T, p, w) => {
    if (w > 0.4) tone(o, T - w, { f0: 60 * p, f1: 120 * p, type: "sawtooth", a: w * 0.9, d: 0.1, g: 0.15, lp: 500 });
    for (const f of [80, 83.5]) tone(o, T, { f0: f * p, f1: f * 0.6 * p, type: "sawtooth", d: 0.7, g: 0.2, lp: 1200 });
    noise(o, T, { f0: 1500 * p, f1: 200, type: "lowpass", d: 0.6, g: 0.4 });
  },
  dark_bolt: (o, T, p) => { tone(o, T - 0.05, { f0: 160 * p, f1: 90 * p, type: "sawtooth", d: 0.35, g: 0.2, lp: 900 }); whoosh(o, T, p, { lo: 400, hi: 1200, len: 0.2, g: 0.3 }); },
  summon: (o, T, p) => { tone(o, T - 0.2, { f0: 55 * p, f1: 48 * p, type: "sawtooth", a: 0.2, d: 0.8, g: 0.2, lp: 400 }); noise(o, T - 0.3, { f0: 200 * p, f1: 1500 * p, a: 0.35, d: 0.3, g: 0.25 }); tone(o, T, { f0: 330 * p, d: 0.8, g: 0.08 }); },
  chain: (o, T, p) => { for (let i = 0; i < 7; i++) clang(o, T - 0.1 + i * 0.045 + Math.random() * 0.02, p * (1.6 + Math.random() * 0.5), { d: 0.12, g: 0.05 }); },
  shield_bash: (o, T, p) => { clang(o, T, p * 0.7, { d: 0.35, g: 0.14 }); thud(o, T, p, { f: 120, d: 0.2, g: 0.45 }); },
  clang_heavy: (o, T, p) => { clang(o, T, p * 0.5, { d: 0.8, g: 0.16 }); thud(o, T, p, { g: 0.3 }); },
  charge: (o, T, p, w) => { for (let i = 0; i < 3; i++) thud(o, T - Math.max(0.2, w) + i * 0.12, p, { f: 70, d: 0.12, g: 0.3 }); growl(o, T - 0.1, p * 0.9, { d: 0.35, g: 0.15 }); whoosh(o, T + 0.1, p, { lo: 200, hi: 800, len: 0.3, g: 0.35 }); },
  focus: (o, T, p) => { tone(o, T, { f0: 880 * p, d: 0.6, g: 0.15 }); tone(o, T + 0.05, { f0: 1320 * p, d: 0.6, g: 0.12 }); },
  shield_magic: (o, T, p) => { R.focus(o, T, p * 0.75); tone(o, T, { f0: 110 * p, type: "triangle", a: 0.05, d: 0.6, g: 0.15 }); },
  heal: (o, T, p) => { [660, 880, 1100].forEach((f, i) => tone(o, T + i * 0.07, { f0: f * p, d: 0.35, g: 0.13 })); },
  blink: (o, T, p) => { tone(o, T - 0.05, { f0: 300 * p, f1: 2600 * p, d: 0.15, g: 0.12 }); noise(o, T, { f0: 3000, type: "highpass", d: 0.1, g: 0.15 }); },
  smoke: (o, T, p) => noise(o, T - 0.05, { f0: 700 * p, f1: 200 * p, type: "lowpass", a: 0.04, d: 0.45, g: 0.45 }),
  roll: (o, T, p) => { whoosh(o, T, p, { lo: 300, hi: 900, len: 0.25, g: 0.45 }); noise(o, T + 0.1, { f0: 800, type: "lowpass", d: 0.15, g: 0.25 }); },
  trap: (o, T, p) => { noise(o, T, { f0: 3500, type: "highpass", d: 0.02, g: 0.5 }); tone(o, T + 0.02, { f0: 400 * p, f1: 900 * p, d: 0.2, g: 0.12, vib: 18 }); },
  sparkle: (o, T, p) => { for (let i = 0; i < 5; i++) tone(o, T + i * 0.05, { f0: (1200 + Math.random() * 1600) * p, d: 0.25, g: 0.09 }); },
  pop: (o, T, p) => { noise(o, T, { f0: 1200 * p, type: "bandpass", q: 0.7, d: 0.12, g: 0.7 }); tone(o, T, { f0: 180 * p, f1: 60 * p, d: 0.12, g: 0.4 }); R.sparkle(o, T + 0.05, p); },
  poison: (o, T, p) => { for (let i = 0; i < 4; i++) tone(o, T + i * 0.06, { f0: (180 + Math.random() * 250) * p, f1: (450 + Math.random() * 300) * p, d: 0.08, g: 0.18 }); noise(o, T, { f0: 900 * p, f1: 300, type: "lowpass", d: 0.25, g: 0.3 }); },
  web: (o, T, p) => noise(o, T, { f0: 2500 * p, f1: 500 * p, q: 2, d: 0.16, g: 0.4 }),
  spin_whoosh: (o, T, p, w, n = 3, gap = 0.16) => { for (let i = 0; i < n; i++) whoosh(o, T + i * gap, p * (1 + (i % 2) * 0.08), { len: 0.18, g: 0.4 }); },
  whirl: (o, T, p) => R.spin_whoosh(o, T, p, 0, 8, 0.2),
  flurry: (o, T, p) => { for (let i = 0; i < 6; i++) whoosh(o, T + i * 0.1, p * (1 + (i % 3) * 0.07), { lo: 900, hi: 3000, len: 0.1, g: 0.32 }); },
  iaido: (o, T, p) => { noise(o, T - 0.3, { f0: 3000 * p, f1: 5000 * p, q: 3, a: 0.15, d: 0.1, g: 0.12 }); whoosh(o, T, p, { lo: 900, hi: 3600, len: 0.14, g: 0.55 }); clang(o, T + 0.03, p, { f: 1500, d: 0.6, g: 0.04 }); },
  wind: (o, T, p) => whoosh(o, T, p, { lo: 600, hi: 3200, len: 0.4, g: 0.45 }),
  lunge: (o, T, p) => { whoosh(o, T, p, { lo: 400, hi: 2000, len: 0.25 }); growl(o, T - 0.1, p * 1.3, { d: 0.2, g: 0.08 }); },
  bones: (o, T, p) => { for (let i = 0; i < 6; i++) tone(o, T + i * 0.04 + Math.random() * 0.02, { f0: (700 + Math.random() * 500) * p, type: "triangle", d: 0.04, g: 0.15 }); },
  boil: (o, T, p) => { for (let i = 0; i < 6; i++) tone(o, T + i * 0.05, { f0: (90 + Math.random() * 120) * p, f1: 300 * p, d: 0.07, g: 0.15 }); R.dark_bolt(o, T, p); },
};

// Which recipe each ability or boss attack uses; otherwise it goes by the animation.
const BY_MOVE = {
  fireball: "fireball", meteor: "meteor", meteor_rain: "meteor", frost_nova: "frost", frost_lines: "frost", nova: "dark_nova", chain_lightning: "lightning",
  arcane_bolt: "arcane", arcane_shield: "shield_magic", blink: "blink", smoke_and_mirrors: "smoke", death_coil: "dark_bolt", blood_boil: "boil",
  bone_armor: "bones", iron_wall: "clang_heavy", healing_herbs: "heal", heal: "heal", focus_stance: "focus", eagle_eye: "focus",
  call_wolf: "howl", alpha_pack: "howl", confetti_cannon: "pop", grand_finale: "pop", wind_blade: "wind", explosive_arrow: "bow_heavy",
  multishot: "bow_volley", rain_of_arrows: "bow_volley", hunters_volley: "bow_volley", breath: "fire_breath", poison_pools: "poison", spit: "poison",
  web: "web", volley: "volley_magic", hook: "chain", pull: "chain", death_grip: "chain",
};
const BY_STYLE = {
  slash: "swing", overhead: "heavy_swing", pummel: "club", thrust: "stab", twin: "twin_swing", reap: "big_swing", dash_slash: "iaido", flurry: "flurry",
  spin: "spin_whoosh", whirl: "whirl", claw: "claw", lunge: "lunge", smash: "slam", bash: "shield_bash", charge: "charge", brace: "clang_heavy",
  roar: "warcry", summon: "summon", stance: "focus", grip: "chain", place: "trap", dash: "blink", hop_back: "roll", throw: "throw", throw_fan: "knives",
  flourish: "sparkle", cast: "arcane", cast_throw: "fireball", cast_fan: "volley_magic", cast_sky: "cast_up", nova: "dark_nova", spit: "poison",
  bow: "bow", bow_heavy: "bow_heavy", bow_fan: "bow_volley", bow_sky: "bow_volley", bite_wolf: "bite", pounce: "bite", howl: "howl",
  bite_spider: "hiss", rear_spider: "hiss", dive: "imp", flare: "flare", burst: "flare", moth_strike: "flutter", moth_glow: "heal",
  drake_bite: "drake_bite", drake_breath: "fire_breath", drake_stomp: "slam", drake_roar: "roar",
};
// Monsters whose roars use their own voice on big moves.
const ROARS = { boss_drake: "roar", boss_goblinking: "warcry", miniboss_warchief: "warcry", ogre: "roar", boss_gaoler: "roar", boss_colossus: "roar" };

export function soundFor(key, kind, move) {
  if (move?.startsWith("summon")) move = "summon";
  return BY_MOVE[move] || BY_STYLE[pickMove(key, kind, move)] || "swing";
}

// Play an attack's sound. `hitIn` = seconds until the blow lands; `pos` = where it happens;
// `height` = how big the attacker is (bigger sounds deeper).
export function attackSound(key, kind, move, hitIn, pos, height = 1.85) {
  if (!sfx.live || !ctx || ctx.state !== "running" || volume <= 0) return;
  const dx = (pos?.x ?? sfx.listener.x) - sfx.listener.x, dz = (pos?.z ?? sfx.listener.z) - sfx.listener.z;
  const d = Math.hypot(dx, dz);
  if (d > 28 || voices > 24) return;
  const name = soundFor(key, kind, move);
  const now = ctx.currentTime;
  // A crowd swinging at once: one is enough. The player's own attacks always play.
  if (!key.startsWith("player_")) {
    if (now - (recent.get(name) ?? -1) < 0.05) return;
    recent.set(name, now);
  }
  const gain = ctx.createGain(), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
  gain.gain.value = 1 / (1 + (d / 9) ** 2);
  if (pan) { pan.pan.value = Math.max(-0.8, Math.min(0.8, dx / 12)); gain.connect(pan).connect(out); } else gain.connect(out);
  const p = Math.min(1.5, Math.max(0.55, Math.sqrt(1.85 / height))) * (0.94 + Math.random() * 0.12);
  const T = now + Math.max(0.02, hitIn);
  try {
    R[name](gain, T, p, hitIn);
    if (kind === "skill" && ROARS[key] && name !== ROARS[key]) R[ROARS[key]](gain, T - 0.1, p * 0.9, 0);
  } catch { /* a bad recipe never breaks the game */ }
  voices++;
  setTimeout(() => { voices--; try { gain.disconnect(); } catch { /* ignore */ } }, (hitIn + 2) * 1000);
}

// For testing: render one recipe into an offline buffer.
export function renderRecipe(c, name, hitIn = 0.3, p = 1) {
  noiseBuf = noiseBuf && noiseBuf.sampleRate === c.sampleRate ? noiseBuf : makeNoise(c);
  const g = c.createGain(); g.connect(c.destination);
  R[name](g, Math.max(0.02, hitIn) + 1.2, p, hitIn); // room before the hit for wind-up sounds
}
export const RECIPES = Object.keys(R);
