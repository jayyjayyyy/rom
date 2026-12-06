// Sound effects. Every sound is synthesized on the fly with the Web Audio API,
// so there are no audio files to download and it all works offline in the APK.
//
//   sfx.play("goblin_attack", enemy.pos)   // positional: quieter far away, panned left/right
//   sfx.play("bow")                         // non-positional (the player's own sounds)
//
// Each recipe below builds one sound out of tones (osc) and filtered noise (noise).

const MAX_VOICES = 22;      // most sounds playing at once (keeps phones from choking in big fights)
const NEAR = 7, FAR = 26;   // full volume within NEAR, silent past FAR (world units from the player)
const VOL_KEY = "ashen-depths-sfx";

// Minimum seconds between two plays of the same sound, so 7 knives or a pack of
// goblins don't stack into one loud blast.
const GAP = { hit: 0.05, crit: 0.06, hurt: 0.1, bubble: 0.12, sizzle: 0.2, arrow_thunk: 0.08, explosion: 0.06, thud: 0.08 };
const VOICE_GAP = { aggro: 0.5, attack: 0.09, die: 0.06, cast: 0.15, fuse: 0.15, summon: 0.3 };

// Loudness trim per sound, so a whispering stalker and a goblin squeal sit at roughly the
// same level as a sword swing, and the arrows you fire constantly don't drown everything out.
const LEVEL = { zombie_aggro: 2.2, zombie_attack: 1.6, zombie_die: 1.4, zombie_rise: 2, saw: 2, rune: 1.4, plate: 1.6, arcane: 1.7, archer_aggro: 2.6, archer_attack: 4, archer_die: 3.0, archer_shoot: 0.73, blink: 1.7, blood_boil: 1.7, bone_armor: 2.8, boss_swing: 1.8, bow: 0.71, bow_heavy: 0.7, bow_multi: 0.66, bow_volley: 0.76, buff: 1.8, card_flip: 0.72, cast: 1.7, chain: 2.4, charge_rush: 1.3, charge_wind: 1.2, confetti: 0.93, crit: 0.87, dash: 2.5, dash_slash: 2.3, death_coil: 1.9, fire_cast: 3.0, focus: 2.9, goblin_aggro: 4, goblin_attack: 2.4, goblin_die: 3.9, heal: 1.7, hit: 0.92, howl: 2.6, hurt: 0.8, imp_aggro: 2.4, inhale: 3.2, lich_aggro: 3.0, lich_cast: 2.9, lich_die: 4, lich_summon: 1.9, meteor_call: 2.4, nova_wind: 2.1, raise_dead: 1.9, reaper: 1.8, roll: 1.7, rune_slash: 1.9, shield: 1.7, shield_bash: 1.4, shot: 1.7, skeleton_aggro: 4, skeleton_attack: 2.8, skeleton_die: 1.3, slam_wind: 1.6, slash: 2.5, slash_quick: 2.7, smoke: 2.0, spider_aggro: 4, spit: 1.4, stalker_aggro: 4, stalker_attack: 2.7, stalker_die: 2.5, stalker_lunge: 3.3, summon: 1.6, swing: 2.6, throw: 2.4, throw_fan: 2.9, trap_set: 1.4, venom: 2.1, volley: 2.3, war_cry: 1.3, warp: 2.1, web: 1.6, wind_blade: 2.0 };

export const VOLUME_LEVELS = [["Off", 0], ["Low", 0.35], ["Medium", 0.7], ["High", 1]];

// Sound each ability makes when used. Anything not listed falls back to its effect type.
export const ABILITY_SFX = {
  katana_slash: "slash", riposte: "stance", whirlwind_cut: "slash", focus_stance: "focus", wind_blade: "wind_blade", thousand_cuts: "slash_quick", crescent_moon: "slash_big",
  arcane_bolt: "arcane", fireball: "fire_cast", frost_nova: "frost_nova", blink: "blink", chain_lightning: "lightning", meteor: "meteor_call", arcane_shield: "shield",
  greatsword_cleave: "swing_heavy", shield_bash: "shield_bash", iron_wall: "iron_wall", ground_slam: "ground_slam", juggernaut_charge: "charge_rush", war_cry: "war_cry", earthsplitter: "earth_cast",
  arrow_shot: "bow", multishot: "bow_multi", rain_of_arrows: "bow_volley", evasive_roll: "roll", piercing_shot: "bow_heavy", explosive_arrow: "bow", eagle_eye: "focus",
  juggled_dagger: "throw", knife_fan: "throw_fan", smoke_and_mirrors: "smoke", jack_in_the_box: "trap_set", wild_card: "card_flip", confetti_cannon: "confetti", grand_finale: "fuse_long",
  runeblade_strike: "rune_slash", death_grip: "chain", blood_boil: "blood_boil", bone_armor: "bone_armor", soul_reaper: "reaper", army_of_the_dead: "raise_dead", death_coil: "death_coil",
  twin_blades: "slash_quick", snare_trap: "trap_set", call_wolf: "howl", healing_herbs: "heal", venom_blades: "venom", hunters_volley: "bow_multi", alpha_pack: "howl",
};
export const DEFAULT_SFX = { melee: "swing", proj: "shot", aoe: "cast", dash: "dash", buff: "buff", heal: "heal", summon: "summon", trap: "trap_set" };
// Sound when an ability lands (explodes, a delayed area goes off, a trap springs).
export const IMPACT_SFX = {
  fireball: "explosion", explosive_arrow: "explosion", meteor: "explosion_big", grand_finale: "explosion_big", earthsplitter: "quake",
  rain_of_arrows: "arrow_thunk", jack_in_the_box: "jack_box", snare_trap: "snare",
};

const rand = (a, b) => a + Math.random() * (b - a);

// ------------------------------------------------------------------ recipes
// s.osc(type, f0, f1, dur, vol, opts)  opts: at (delay), atk (attack), vib [rate, depth], lp (lowpass Hz)
// s.noise(dur, vol, opts)              opts: at, atk, type (filter), f0, f1, q
const R = {
  // ---------- player weapons ----------
  swing: (s) => s.noise(0.16, 0.45, { type: "bandpass", f0: 700, f1: 2600, q: 1.3 }),
  slash: (s) => { s.noise(0.15, 0.45, { type: "bandpass", f0: 1100, f1: 3600, q: 1.6 }); s.osc("triangle", 2400, 1800, 0.12, 0.05, { at: 0.03 }); },
  slash_quick: (s) => s.noise(0.09, 0.35, { type: "bandpass", f0: 1500, f1: 4200, q: 1.8 }),
  slash_big: (s) => { s.noise(0.4, 0.6, { type: "bandpass", f0: 500, f1: 3000, q: 1.1, atk: 0.04 }); s.osc("sine", 160, 50, 0.35, 0.45, { at: 0.08 }); s.osc("triangle", 1800, 1500, 0.4, 0.06, { at: 0.08 }); },
  swing_heavy: (s) => { s.noise(0.26, 0.55, { type: "bandpass", f0: 320, f1: 1300, q: 1 }); s.osc("sine", 150, 55, 0.2, 0.35, { at: 0.05 }); },
  rune_slash: (s) => { R.slash(s); s.osc("sine", 880, 660, 0.25, 0.08, { vib: [18, 20] }); },
  reaper: (s) => { s.noise(0.45, 0.55, { type: "bandpass", f0: 400, f1: 2200, q: 1, atk: 0.05 }); s.osc("sawtooth", 110, 70, 0.5, 0.12, { lp: 600 }); s.osc("sine", 520, 260, 0.5, 0.08, { vib: [7, 15] }); },
  venom: (s) => { R.swing(s); R.bubble(s); },
  dash: (s) => s.noise(0.3, 0.5, { type: "bandpass", f0: 300, f1: 1800, q: 0.8, atk: 0.03 }),
  stance: (s) => { s.noise(0.25, 0.3, { type: "bandpass", f0: 2500, f1: 4500, q: 3, atk: 0.02 }); s.osc("triangle", 1900, 1900, 0.5, 0.06, { at: 0.05 }); },
  parry: (s) => { s.osc("triangle", 2300, 2100, 0.6, 0.22); s.osc("triangle", 3450, 3300, 0.45, 0.1); s.noise(0.08, 0.7, { type: "highpass", f0: 2500 }); s.osc("sine", 180, 70, 0.2, 0.4); s.noise(0.3, 0.4, { at: 0.04, type: "bandpass", f0: 700, f1: 2600, q: 1 }); },
  dash_slash: (s) => { R.dash(s); s.noise(0.12, 0.4, { at: 0.18, type: "bandpass", f0: 2000, f1: 4500, q: 2 }); },
  roll: (s) => { s.noise(0.24, 0.35, { type: "lowpass", f0: 900, f1: 300, atk: 0.02 }); s.osc("sine", 90, 60, 0.12, 0.25, { at: 0.18 }); },
  charge_rush: (s) => { s.noise(0.35, 0.5, { type: "bandpass", f0: 200, f1: 900, q: 0.8, atk: 0.04 }); for (let i = 0; i < 3; i++) s.osc("sine", 80, 45, 0.1, 0.35, { at: i * 0.09 }); },
  shield_bash: (s) => { s.osc("square", 300, 120, 0.12, 0.12, { lp: 1500 }); s.noise(0.15, 0.5, { type: "lowpass", f0: 1200, f1: 200 }); s.osc("triangle", 1300, 1250, 0.3, 0.05); },
  ground_slam: (s) => { R.thud(s); s.noise(0.6, 0.45, { at: 0.02, type: "lowpass", f0: 700, f1: 80 }); },
  wind_blade: (s) => { s.noise(0.35, 0.45, { type: "bandpass", f0: 2500, f1: 900, q: 3, atk: 0.02 }); s.osc("sine", 1400, 700, 0.3, 0.06); },

  // ---------- bows & throws ----------
  bow: (s) => { s.osc("triangle", 320, 210, 0.14, 0.3); s.noise(0.12, 0.3, { type: "highpass", f0: 2500, f1: 4000, at: 0.01 }); },
  bow_heavy: (s) => { s.osc("triangle", 220, 140, 0.25, 0.4); s.osc("sine", 110, 70, 0.15, 0.3); s.noise(0.2, 0.4, { type: "bandpass", f0: 3000, f1: 1200, q: 2, at: 0.02 }); },
  bow_multi: (s) => { for (let i = 0; i < 3; i++) s.osc("triangle", 340 - i * 30, 220, 0.12, 0.2, { at: i * 0.035 }); s.noise(0.18, 0.35, { type: "highpass", f0: 2500, f1: 4500, at: 0.02 }); },
  bow_volley: (s) => { R.bow_multi(s); s.noise(0.5, 0.25, { at: 0.1, type: "bandpass", f0: 4000, f1: 1500, q: 1.5 }); },
  arrow_thunk: (s) => { s.osc("sine", 300, 120, 0.06, 0.3); s.noise(0.05, 0.3, { type: "bandpass", f0: 1800, q: 2 }); },
  throw: (s) => s.noise(0.1, 0.35, { type: "bandpass", f0: 2200, f1: 4800, q: 2.5 }),
  throw_fan: (s) => { for (let i = 0; i < 4; i++) s.noise(0.08, 0.25, { at: i * 0.03, type: "bandpass", f0: 2000 + i * 400, f1: 5000, q: 2.5 }); },

  // ---------- magic ----------
  shot: (s) => s.osc("triangle", 900, 400, 0.12, 0.2),
  arcane: (s) => { s.osc("square", 1100, 380, 0.13, 0.08, { lp: 3000 }); s.osc("sine", 1650, 700, 0.12, 0.1); },
  cast: (s) => { s.osc("sine", 400, 900, 0.3, 0.15, { atk: 0.08 }); s.noise(0.3, 0.15, { type: "bandpass", f0: 1500, f1: 3000, q: 2, atk: 0.08 }); },
  fire_cast: (s) => { s.noise(0.35, 0.5, { type: "lowpass", f0: 400, f1: 2500, atk: 0.06 }); s.osc("sawtooth", 90, 160, 0.3, 0.08, { lp: 800 }); },
  explosion: (s) => { s.noise(0.7, 0.75, { type: "lowpass", f0: 2200, f1: 90, atk: 0.003 }); s.osc("sine", 120, 35, 0.45, 0.6); },
  explosion_big: (s) => { s.noise(1.3, 0.9, { type: "lowpass", f0: 2500, f1: 60, atk: 0.003 }); s.osc("sine", 95, 28, 0.9, 0.8); s.noise(0.4, 0.3, { at: 0.05, type: "highpass", f0: 3000, f1: 1500 }); },
  meteor_call: (s) => { s.osc("sine", 1800, 300, 0.95, 0.12, { atk: 0.1 }); s.noise(0.95, 0.25, { type: "bandpass", f0: 3000, f1: 400, q: 1.5, atk: 0.3 }); },
  frost_nova: (s) => { s.noise(0.5, 0.4, { type: "highpass", f0: 5000, f1: 2500, atk: 0.005 }); for (let i = 0; i < 5; i++) s.osc("sine", 2000 + i * 370, 1900 + i * 370, 0.5, 0.05, { at: i * 0.04 }); s.osc("sine", 200, 90, 0.3, 0.3); },
  ice_crack: (s) => { for (let i = 0; i < 6; i++) s.noise(0.05, 0.45, { at: i * 0.035, type: "highpass", f0: 3000 + Math.random() * 3000, q: 1 }); s.osc("sine", 2600, 2400, 0.5, 0.06); },
  lightning: (s) => { for (let i = 0; i < 6; i++) s.noise(0.04, 0.6, { at: i * 0.028 + Math.random() * 0.015, type: "highpass", f0: 1500 }); s.osc("sawtooth", 140, 60, 0.3, 0.12, { lp: 2000 }); },
  blink: (s) => { s.osc("sine", 300, 1600, 0.18, 0.2, { vib: [30, 60] }); s.osc("sine", 1600, 400, 0.18, 0.12, { at: 0.12 }); },
  warp: (s) => { s.osc("sawtooth", 600, 80, 0.4, 0.12, { lp: 1800, vib: [25, 40] }); s.noise(0.35, 0.3, { type: "bandpass", f0: 400, f1: 2400, q: 2 }); },
  shield: (s) => { R.chime(s, [523, 659, 784], 0.12); s.osc("sine", 196, 196, 0.6, 0.12, { atk: 0.05 }); },
  death_coil: (s) => { s.osc("sine", 300, 520, 0.3, 0.15, { vib: [9, 30] }); s.noise(0.3, 0.2, { type: "bandpass", f0: 700, f1: 1500, q: 3 }); },
  blood_boil: (s) => { s.noise(0.5, 0.35, { type: "lowpass", f0: 300, f1: 900, atk: 0.1 }); for (let i = 0; i < 6; i++) s.osc("sine", rand(180, 420), rand(500, 900), 0.06, 0.2, { at: 0.05 + i * 0.06 }); },
  chain: (s) => { for (let i = 0; i < 7; i++) { s.osc("square", rand(1800, 2600), rand(1500, 2400), 0.04, 0.04, { at: i * 0.045 }); s.noise(0.03, 0.3, { at: i * 0.045, type: "bandpass", f0: 3500, q: 4 }); } },

  // ---------- buffs, heals, summons ----------
  chime: (s, notes = [659, 784, 988], gap = 0.07) => notes.forEach((f, i) => { s.osc("sine", f, f, 0.45, 0.12, { at: i * gap }); s.osc("sine", f * 2, f * 2, 0.3, 0.03, { at: i * gap }); }),
  buff: (s) => R.chime(s),
  focus: (s) => { s.osc("sine", 880, 880, 0.6, 0.1, { atk: 0.02 }); s.osc("sine", 1320, 1320, 0.5, 0.06, { at: 0.08 }); s.noise(0.3, 0.12, { type: "bandpass", f0: 600, f1: 3000, q: 3, atk: 0.1 }); },
  iron_wall: (s) => { s.osc("triangle", 260, 255, 0.5, 0.12); s.osc("triangle", 390, 385, 0.5, 0.06); s.osc("sine", 90, 60, 0.25, 0.4); },
  war_cry: (s) => { s.osc("sawtooth", 140, 190, 0.5, 0.18, { lp: 900, vib: [6, 8], atk: 0.05 }); s.osc("sawtooth", 210, 280, 0.5, 0.08, { lp: 1200, vib: [6, 10], atk: 0.05 }); R.chime(s, [392, 494, 587], 0.06); },
  heal: (s) => R.chime(s, [523, 659, 784, 1047], 0.06),
  bone_armor: (s) => { R.rattle(s, 8, 0.25); s.osc("sine", 196, 196, 0.5, 0.1); },
  smoke: (s) => { R.dash(s); s.noise(0.6, 0.3, { type: "lowpass", f0: 1200, f1: 300, atk: 0.05 }); s.osc("sine", 700, 200, 0.4, 0.06, { vib: [14, 40] }); },
  summon: (s) => { s.osc("sine", 120, 240, 0.7, 0.2, { atk: 0.15 }); s.noise(0.6, 0.2, { type: "bandpass", f0: 200, f1: 900, q: 2, atk: 0.2 }); },
  raise_dead: (s) => { s.osc("sawtooth", 70, 110, 0.9, 0.15, { lp: 500, atk: 0.2 }); s.osc("sine", 330, 300, 0.8, 0.08, { vib: [5, 12], atk: 0.25 }); s.noise(0.8, 0.25, { type: "lowpass", f0: 200, f1: 600, atk: 0.3 }); },
  howl: (s) => { s.osc("sawtooth", 380, 620, 0.9, 0.12, { lp: 1600, atk: 0.12, vib: [5, 10] }); s.osc("sine", 620, 520, 0.4, 0.08, { at: 0.6 }); },
  trap_set: (s) => { s.osc("square", 900, 900, 0.03, 0.08, { lp: 3000 }); s.osc("square", 1300, 1300, 0.03, 0.08, { at: 0.07, lp: 3000 }); s.osc("sine", 120, 80, 0.08, 0.2); },
  snare: (s) => { s.noise(0.08, 0.6, { type: "highpass", f0: 1500 }); s.osc("triangle", 700, 300, 0.1, 0.2); R.rattle(s, 4, 0.2); },
  jack_box: (s) => { s.osc("sawtooth", 300, 900, 0.12, 0.12, { lp: 2500 }); s.noise(0.3, 0.6, { at: 0.05, type: "lowpass", f0: 3000, f1: 200 }); R.chime(s, [784, 988, 1175], 0.04); },
  card_flip: (s) => { s.noise(0.06, 0.35, { type: "highpass", f0: 2000 }); s.noise(0.05, 0.3, { at: 0.08, type: "highpass", f0: 2400 }); },
  confetti: (s) => { s.noise(0.15, 0.6, { type: "lowpass", f0: 3000, f1: 500 }); for (let i = 0; i < 8; i++) s.osc("sine", rand(800, 2400), rand(800, 2400), 0.05, 0.08, { at: 0.04 + i * 0.03 }); },
  fuse_long: (s) => { s.noise(0.6, 0.3, { type: "highpass", f0: 4000, f1: 6000 }); for (let i = 0; i < 4; i++) s.osc("square", 800 + i * 200, 800 + i * 200, 0.04, 0.05, { at: i * 0.14, lp: 3000 }); },
  earth_cast: (s) => { s.noise(0.45, 0.35, { type: "lowpass", f0: 200, f1: 500, atk: 0.1 }); s.osc("sine", 60, 50, 0.45, 0.3, { atk: 0.1 }); },
  quake: (s) => { s.noise(0.9, 0.8, { type: "lowpass", f0: 600, f1: 60 }); s.osc("sine", 70, 30, 0.8, 0.7); R.rattle(s, 6, 0.2); },

  // ---------- hits ----------
  hit: (s) => { s.noise(0.07, 0.45, { type: "bandpass", f0: 1200, f1: 500, q: 1.2 }); s.osc("sine", 180, 80, 0.07, 0.3); },
  crit: (s) => { R.hit(s); s.osc("triangle", 1800, 1500, 0.18, 0.12); },
  hurt: (s) => { s.osc("sine", 140, 70, 0.15, 0.5); s.noise(0.1, 0.4, { type: "lowpass", f0: 1500, f1: 300 }); },
  thud: (s) => { s.osc("sine", 110, 40, 0.3, 0.7); s.noise(0.2, 0.5, { type: "lowpass", f0: 900, f1: 100 }); },

  // ---------- building blocks used by monsters ----------
  rattle: (s, n = 8, vol = 0.3) => { for (let i = 0; i < n; i++) s.noise(0.025, vol, { at: i * 0.035 + Math.random() * 0.02, type: "bandpass", f0: rand(1500, 3500), q: 6 }); },
  bubble: (s) => { for (let i = 0; i < 4; i++) s.osc("sine", rand(200, 400), rand(600, 1000), 0.05, 0.12, { at: i * 0.07 }); },
  sizzle: (s) => s.noise(0.35, 0.18, { type: "highpass", f0: 3000, f1: 5000 }),
  growl: (s, f = 90, dur = 0.6, vol = 0.25) => { s.osc("sawtooth", f, f * 0.8, dur, vol, { lp: f * 6, vib: [22, f * 0.12], atk: 0.06 }); s.noise(dur, vol * 0.8, { type: "bandpass", f0: f * 3, f1: f * 2, q: 3, atk: 0.06 }); },
  shriek: (s, f = 1200, dur = 0.35) => { s.osc("sawtooth", f, f * 1.6, dur * 0.4, 0.1, { lp: 4000 }); s.osc("sawtooth", f * 1.6, f * 0.7, dur * 0.6, 0.1, { at: dur * 0.4, lp: 4000 }); s.noise(dur, 0.2, { type: "bandpass", f0: f * 2, f1: f, q: 4 }); },
  whisper: (s, dur = 0.8) => { s.noise(dur, 0.25, { type: "bandpass", f0: 1800, f1: 2600, q: 5, atk: 0.2 }); s.noise(dur, 0.15, { type: "bandpass", f0: 900, f1: 600, q: 6, atk: 0.2 }); },

  // ---------- monsters ----------
  skeleton_aggro: (s) => R.rattle(s, 10, 0.3),
  skeleton_attack: (s) => { R.rattle(s, 3, 0.25); R.swing(s); },
  skeleton_die: (s) => { R.rattle(s, 14, 0.35); s.osc("sine", 130, 60, 0.2, 0.25, { at: 0.25 }); },
  goblin_aggro: (s) => { for (let i = 0; i < 3; i++) s.osc("sawtooth", 700 - i * 40, 900, 0.09, 0.07, { at: i * 0.11, lp: 2500 }); },
  goblin_attack: (s) => { s.osc("sawtooth", 750, 1050, 0.12, 0.07, { lp: 2500, vib: [30, 50] }); R.swing(s); },
  goblin_die: (s) => s.osc("sawtooth", 1000, 300, 0.35, 0.09, { lp: 2500, vib: [25, 60] }),
  imp_aggro: (s) => s.noise(0.4, 0.3, { type: "bandpass", f0: 3500, f1: 2500, q: 2, atk: 0.05 }),
  imp_fuse: (s) => { R.sizzle(s); for (let i = 0; i < 5; i++) s.osc("square", 900 + i * 260, 900 + i * 260, 0.05, 0.06, { at: i * 0.15, lp: 3500 }); },
  imp_die: (s) => { s.osc("sine", 600, 1400, 0.08, 0.15); s.noise(0.15, 0.3, { type: "highpass", f0: 1500 }); },
  spider_aggro: (s) => { for (let i = 0; i < 10; i++) s.noise(0.018, 0.25, { at: i * 0.028, type: "bandpass", f0: rand(3500, 6000), q: 8 }); },
  spider_attack: (s) => { s.noise(0.18, 0.3, { type: "highpass", f0: 3000, f1: 1500 }); s.noise(0.03, 0.4, { at: 0.12, type: "bandpass", f0: 2500, q: 5 }); },
  spider_die: (s) => { s.noise(0.2, 0.45, { type: "lowpass", f0: 1800, f1: 200 }); R.spider_aggro(s); },
  archer_aggro: (s) => R.growl(s, 140, 0.7, 0.12),
  archer_attack: (s) => { s.osc("triangle", 160, 240, 0.3, 0.06); },
  archer_shoot: (s) => R.bow(s),
  archer_die: (s) => { R.growl(s, 120, 0.5, 0.1); R.rattle(s, 5, 0.2); },
  ogre_aggro: (s) => R.growl(s, 70, 0.9, 0.3),
  ogre_attack: (s) => R.growl(s, 85, 0.5, 0.25),
  ogre_slam: (s) => { R.thud(s); s.noise(0.5, 0.4, { type: "lowpass", f0: 500, f1: 60 }); R.rattle(s, 4, 0.2); },
  ogre_die: (s) => { R.growl(s, 75, 0.9, 0.25); s.osc("sine", 80, 35, 0.4, 0.6, { at: 0.6 }); },
  stalker_aggro: (s) => R.whisper(s, 0.7),
  stalker_lunge: (s) => R.shriek(s, 1100, 0.4),
  stalker_attack: (s) => { R.swing(s); s.noise(0.15, 0.2, { type: "bandpass", f0: 2500, q: 5 }); },
  stalker_die: (s) => { R.shriek(s, 900, 0.5); s.noise(0.6, 0.2, { type: "bandpass", f0: 1500, f1: 400, q: 2, at: 0.2 }); },
  lich_aggro: (s) => { R.whisper(s, 1); s.osc("sine", 220, 210, 1, 0.06, { vib: [5, 6], atk: 0.3 }); s.osc("sine", 330, 318, 1, 0.04, { vib: [4, 6], atk: 0.3 }); },
  lich_cast: (s) => { s.osc("sine", 420, 700, 0.25, 0.1, { vib: [12, 30] }); s.noise(0.25, 0.15, { type: "bandpass", f0: 900, f1: 1800, q: 4 }); },
  lich_summon: (s) => R.raise_dead(s),
  lich_die: (s) => { s.osc("sawtooth", 600, 150, 1.0, 0.08, { lp: 1500, vib: [6, 25] }); R.whisper(s, 0.8); },
  zombie_aggro: (s) => { s.osc("sawtooth", 105, 82, 1.2, 0.16, { lp: 520, vib: [5, 6], atk: 0.15 }); s.osc("sawtooth", 158, 120, 1.1, 0.07, { lp: 700, vib: [4, 8], atk: 0.2 }); s.noise(1.1, 0.18, { type: "bandpass", f0: 420, f1: 300, q: 4, atk: 0.2 }); },
  zombie_attack: (s) => { s.osc("sawtooth", 140, 95, 0.45, 0.14, { lp: 650, vib: [9, 10], atk: 0.05 }); s.noise(0.3, 0.2, { type: "bandpass", f0: 600, q: 3 }); R.swing(s); },
  zombie_die: (s) => { s.osc("sawtooth", 120, 55, 0.8, 0.15, { lp: 480, vib: [7, 12] }); for (let i = 0; i < 4; i++) s.osc("sine", rand(160, 300), rand(400, 700), 0.05, 0.12, { at: 0.2 + i * 0.07 }); R.thud(s); },
  zombie_rise: (s) => { s.osc("sawtooth", 70, 125, 0.9, 0.16, { lp: 600, vib: [6, 8], atk: 0.2 }); R.rattle(s, 5, 0.25); },
  enemy_die: (s) => { s.osc("sine", 160, 60, 0.25, 0.3); s.noise(0.2, 0.3, { type: "lowpass", f0: 1200, f1: 200 }); },

  // ---------- bosses & mini-bosses ----------
  boss_roar: (s) => { R.growl(s, 60, 1.6, 0.4); R.growl(s, 95, 1.4, 0.2); s.noise(1.5, 0.3, { type: "lowpass", f0: 400, f1: 150, atk: 0.2 }); },
  boss_swing: (s) => { s.noise(0.35, 0.6, { type: "bandpass", f0: 250, f1: 1000, q: 1, atk: 0.06 }); },
  boss_hit: (s) => { R.thud(s); R.swing_heavy(s); },
  slam_wind: (s) => R.growl(s, 75, 0.6, 0.2),
  slam: (s) => { R.thud(s); s.noise(0.8, 0.6, { type: "lowpass", f0: 700, f1: 50 }); R.rattle(s, 6, 0.25); },
  charge_wind: (s) => R.growl(s, 100, 0.7, 0.25),
  volley: (s) => { s.osc("sawtooth", 200, 600, 0.3, 0.1, { lp: 2000 }); s.noise(0.3, 0.35, { type: "bandpass", f0: 600, f1: 2500, q: 2 }); },
  nova_wind: (s) => { s.osc("sine", 150, 600, 1.25, 0.15, { atk: 0.3 }); s.noise(1.25, 0.25, { type: "bandpass", f0: 300, f1: 2000, q: 2, atk: 0.4 }); },
  nova: (s) => { s.noise(0.7, 0.7, { type: "lowpass", f0: 3000, f1: 200 }); s.osc("sine", 300, 60, 0.6, 0.4); },
  inhale: (s) => s.noise(0.85, 0.3, { type: "bandpass", f0: 500, f1: 1600, q: 2, atk: 0.5 }),
  fire_breath: (s) => { s.noise(1.0, 0.75, { type: "lowpass", f0: 3500, f1: 600, atk: 0.03 }); s.osc("sawtooth", 80, 60, 0.9, 0.15, { lp: 500 }); },
  spit: (s) => { s.noise(0.2, 0.45, { type: "bandpass", f0: 1200, f1: 400, q: 1.5 }); R.bubble(s); },
  web: (s) => { s.noise(0.25, 0.4, { type: "bandpass", f0: 2000, f1: 800, q: 3 }); s.osc("sine", 300, 180, 0.2, 0.15); },
  boss_die: (s) => { R.growl(s, 55, 2.0, 0.35); s.noise(2.2, 0.5, { type: "lowpass", f0: 600, f1: 40, at: 0.3 }); s.osc("sine", 70, 25, 1.6, 0.6, { at: 0.4 }); },

  // ---------- traps, puzzles, chests ----------
  spikes: (s) => { s.noise(0.12, 0.5, { type: "highpass", f0: 3000, f1: 5000 }); s.osc("triangle", 1700, 1500, 0.22, 0.08); s.osc("sine", 160, 90, 0.08, 0.3); },
  plate: (s) => { s.osc("square", 220, 120, 0.06, 0.12, { lp: 1200 }); s.noise(0.05, 0.4, { type: "lowpass", f0: 1500 }); },
  vent: (s) => { s.noise(1.1, 0.6, { type: "lowpass", f0: 2500, f1: 700, atk: 0.04 }); s.osc("sawtooth", 70, 55, 1.0, 0.12, { lp: 400 }); },
  saw: (s) => { s.osc("sawtooth", 420, 440, 0.5, 0.05, { lp: 2500, vib: [40, 30], atk: 0.05 }); s.noise(0.5, 0.15, { type: "bandpass", f0: 3500, q: 3, atk: 0.05 }); },
  rune: (s) => { s.osc("sine", 523, 523, 0.7, 0.2); s.osc("triangle", 1046, 1046, 0.4, 0.05); s.osc("sine", 784, 784, 0.6, 0.06, { at: 0.02 }); },
  fail: (s) => { s.osc("square", 220, 110, 0.4, 0.08, { lp: 1200 }); s.osc("square", 233, 116, 0.4, 0.08, { lp: 1200 }); s.noise(0.15, 0.4, { type: "highpass", f0: 2000 }); },
  solved: (s) => { R.chime(s, [523, 659, 784, 1047, 1319], 0.09); s.osc("sine", 131, 131, 0.9, 0.15, { atk: 0.05 }); },
  chest_open: (s) => { s.osc("sawtooth", 110, 170, 0.45, 0.08, { lp: 700, vib: [16, 12] }); for (let i = 0; i < 10; i++) s.osc("sine", rand(1800, 3200), rand(1800, 3200), 0.08, 0.07, { at: 0.35 + i * 0.05 }); R.chime(s, [784, 988, 1175], 0.06); },
  ambush: (s) => { for (let i = 0; i < 3; i++) s.osc("sine", 90, 45, 0.25, 0.6, { at: i * 0.22 }); R.growl(s, 80, 0.8, 0.2); },
};

// ------------------------------------------------------------------ engine
class Voice {
  constructor(sfx, out, t, pitch) { this.sfx = sfx; this.ctx = sfx.ctx; this.out = out; this.t = t; this.p = pitch; this.end = t; }

  env(g, at, atk, dur, vol) {
    const t0 = this.t + at;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(atk, dur * 0.9));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    this.end = Math.max(this.end, t0 + dur);
    return [t0, t0 + dur];
  }

  osc(type, f0, f1, dur, vol, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain();
    osc.type = type;
    const [t0, t1] = this.env(g, o.at || 0, o.atk ?? 0.005, dur, vol);
    osc.frequency.setValueAtTime(f0 * this.p, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.p), t1);
    let node = osc;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = o.lp; node.connect(f); node = f; }
    node.connect(g); g.connect(this.out);
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1];
      l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t1 + 0.02);
    }
    osc.start(t0); osc.stop(t1 + 0.02);
  }

  noise(dur, vol, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.sfx.noiseBuf; src.loop = true;
    f.type = o.type || "bandpass"; f.Q.value = o.q ?? 1;
    const [t0, t1] = this.env(g, o.at || 0, o.atk ?? 0.005, dur, vol);
    const f0 = (o.f0 ?? 1000) * this.p, f1 = (o.f1 ?? o.f0 ?? 1000) * this.p;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t1);
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(t0, Math.random() * 1.2); src.stop(t1 + 0.02);
  }
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.vol = loadVolume();
    this.last = new Map();
    this.voices = 0;
    this.lx = 0; this.lz = 0;
    // Browsers only allow sound to start after the player touches the screen or presses a key.
    const unlock = () => this.unlock();
    for (const ev of ["pointerdown", "touchend", "keydown", "click"]) window.addEventListener(ev, unlock, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
    });
  }

  unlock() {
    if (this.vol <= 0) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC({ latencyHint: "interactive" }); } catch { return; }
      const c = this.ctx;
      this.master = c.createGain(); this.master.gain.value = this.vol * 0.7;
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(c.destination);
      const len = Math.floor(c.sampleRate * 1.5);
      this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }

  setVolume(v) {
    this.vol = v;
    try { localStorage.setItem(VOL_KEY, String(v)); } catch { /* ignore */ }
    if (this.master) this.master.gain.value = v * 0.7;
    if (v > 0) { this.unlock(); this.play("chime"); }
  }

  // Where the player is, for distance and left/right panning. The camera never rotates,
  // so world x is screen x.
  listen(pos) { this.lx = pos.x; this.lz = pos.z; }

  play(name, pos = null, o = {}) {
    const recipe = R[name];
    if (!recipe || this.vol <= 0 || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const suffix = name.slice(name.lastIndexOf("_") + 1);
    const gap = o.gap ?? GAP[name] ?? VOICE_GAP[suffix] ?? 0.03;
    if (now - (this.last.get(name) ?? -9) < gap) return;
    if (this.voices >= MAX_VOICES) return;
    let vol = (o.vol ?? 1) * (LEVEL[name] ?? 1), pan = 0;
    if (pos) {
      const dx = pos.x - this.lx, dz = pos.z - this.lz, d = Math.hypot(dx, dz);
      if (d > NEAR) vol *= Math.max(0, 1 - (d - NEAR) / (FAR - NEAR));
      if (vol < 0.04) return;
      pan = Math.max(-0.75, Math.min(0.75, dx / 14));
    }
    this.last.set(name, now);
    const c = this.ctx, out = c.createGain();
    out.gain.value = vol;
    let tail = out;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; out.connect(p); tail = p; }
    tail.connect(this.master);
    const v = new Voice(this, out, now + 0.01, o.pitch ?? rand(0.94, 1.06));
    try { recipe(v); } catch { /* a bad recipe shouldn't break the game */ }
    this.voices++;
    setTimeout(() => { this.voices--; try { tail.disconnect(); } catch { /* already gone */ } }, (v.end - now) * 1000 + 150);
  }

  // Monster voice: "<type>_<what>", falling back to a generic sound.
  mob(type, what, pos, fallback, o) {
    const n = `${type}_${what}`;
    if (R[n]) this.play(n, pos, o); else if (fallback) this.play(fallback, pos, o);
  }
}

function loadVolume() {
  try { const v = parseFloat(localStorage.getItem(VOL_KEY)); return Number.isFinite(v) ? v : 0.7; } catch { return 0.7; }
}

export const sfx = new Sfx();
export const SOUND_NAMES = Object.keys(R);
