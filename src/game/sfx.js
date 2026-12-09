// Sound effects. Most sounds are synthesized with the Web Audio API, so the game
// still has audio offline. Attack clips in public/audio/sfx/ (<type>_<n>.ogg) are
// preloaded with fetch + decodeAudioData and played through the same positional
// and reverb path. If a file is missing, the synth recipe plays instead.
//
//   sfx.play("goblin_attack", enemy.pos)   // positional: quieter far away, panned, more echo
//   sfx.play("bow")                         // non-positional (the player's own sounds)
//   sfx.variation("sword_slash", pos, { fallback: "swing" })
//
// The engine runs at 48 kHz with stereo noise sources and a stone-room reverb, and builds
// sounds from physically-inspired parts rather than plain beeps:
//   whoosh  - air moving past a blade or arrow (band-passed noise with a bell-shaped swell)
//   modal   - struck metal, bone, wood or glass (a few inharmonic partials, each decaying)
//   pluck   - a plucked string (Karplus-Strong), for bowstrings
//   voice   - a throat (buzzing source through vowel formants), for every monster voice
//   crackle - fire, electricity and debris (sparse random clicks)
//   impact  - a transient click, a body thump and a burst of low rumble

const MAX_VOICES = 22;      // most sounds playing at once (keeps phones from choking in big fights)
const NEAR = 7, FAR = 26;   // full volume within NEAR, silent past FAR (world units from the player)
const VOL_KEY = "ashen-depths-sfx";
const REVERB = 0.2;         // base reverb send; far-away sounds get more

// Minimum seconds between two plays of the same sound, so 7 knives or a pack of
// goblins don't stack into one loud blast.
const GAP = { hit: 0.05, crit: 0.06, hurt: 0.1, bubble: 0.12, sizzle: 0.2, arrow_thunk: 0.08, explosion: 0.06, thud: 0.08 };
const VOICE_GAP = { aggro: 0.5, attack: 0.09, die: 0.06, cast: 0.15, fuse: 0.15, summon: 0.3 };

// Loudness trim per sound (measured by rendering each sound offline), so a whispering stalker and an
// explosion sit where they should and the arrows you fire constantly don't drown everything out.
const LEVEL = { ambush: 0.87, arcane: 3.83, archer_aggro: 4.24, archer_attack: 3.73, archer_die: 1.64, archer_shoot: 0.7, arrow_thunk: 3.56, blink: 1.55, blood_boil: 1.17, bone_armor: 1.05, boss_die: 0.58, boss_hit: 0.63, boss_roar: 0.52, boss_swing: 1.63, bow: 0.79, bow_heavy: 0.71, bow_multi: 0.65, bow_volley: 0.77, bubble: 1.34, buff: 0.99, card_flip: 2.34, cast: 1.83, chain: 3.0, charge_rush: 0.79, charge_wind: 0.63, chest_open: 0.86, chime: 1.02, coins: 2.21, confetti: 1.57, crit: 1.15, dash: 3.3, dash_slash: 2.64, death_coil: 1.2, earth_cast: 0.41, enemy_die: 1.59, explosion: 0.96, explosion_big: 0.71, fail: 6, fire_breath: 1.31, fire_cast: 1.21, focus: 2.09, frost_nova: 1.21, fuse_long: 0.49, goblin_aggro: 2.93, goblin_attack: 5.56, goblin_die: 2.57, ground_slam: 1.11, growl: 0.81, heal: 0.86, hit: 1.09, howl: 0.86, hurt: 0.99, ice_crack: 2.39, imp_aggro: 5.06, imp_die: 6, imp_fuse: 0.47, inhale: 2.94, iron_wall: 0.99, jack_box: 0.83, lich_aggro: 2.75, lich_cast: 1.68, lich_die: 2.29, lich_summon: 1.73, lightning: 2.41, meteor_call: 1.86, nova: 1.2, nova_wind: 0.97, ogre_aggro: 0.52, ogre_attack: 0.71, ogre_die: 0.78, ogre_slam: 0.91, parry: 0.8, plate: 1.26, quake: 0.85, raise_dead: 1.52, rattle: 1.01, reaper: 1.69, ring: 3.6, roll: 1.06, rune: 1.07, rune_slash: 3.17, saw: 1.46, shield: 0.71, shield_bash: 1.07, shot: 3.48, shriek: 6, sizzle: 0.63, skeleton_aggro: 1.08, skeleton_attack: 1.9, skeleton_die: 0.92, slam: 0.77, slam_wind: 0.8, slash: 2.95, slash_big: 0.69, slash_quick: 6, smoke: 2.08, snare: 1.6, solved: 0.66, spider_aggro: 0.85, spider_attack: 1.28, spider_die: 1.7, spikes: 1.4, spit: 2.72, stalker_aggro: 3.11, stalker_attack: 5.36, stalker_die: 3.69, stalker_lunge: 5.56, stance: 2.35, summon: 0.67, swing: 4.19, swing_heavy: 2.02, throw: 6, throw_fan: 5.86, thud: 0.99, trap_set: 2.51, venom: 3.26, vent: 1.35, volley: 4.26, war_cry: 3.08, warp: 2.68, web: 2.96, whisper: 3.05, whoosh: 5.69, wind_blade: 3.6, zombie_aggro: 3.7, zombie_attack: 4.26, zombie_die: 0.6, zombie_rise: 1.38 };

export const VOLUME_LEVELS = [["Off", 0], ["Low", 0.35], ["Medium", 0.7], ["High", 1]];

// Sound each ability makes when used. Anything not listed falls back to its effect type.
export const ABILITY_SFX = {
  katana_slash: "slash", riposte: "stance", whirlwind_cut: "slash", focus_stance: "focus", wind_blade: "wind_blade", thousand_cuts: "slash_quick", crescent_moon: "slash_big",
  arcane_bolt: "arcane", fireball: "fire_cast", frost_nova: "frost_nova", blink: "blink", chain_lightning: "lightning", meteor: "meteor_call", arcane_shield: "shield", astral_aegis: "chime",
  greatsword_cleave: "swing_heavy", shield_bash: "shield_bash", iron_wall: "iron_wall", ground_slam: "ground_slam", juggernaut_charge: "charge_rush", war_cry: "war_cry", earthsplitter: "earth_cast",
  arrow_shot: "bow", multishot: "bow_multi", rain_of_arrows: "bow_volley", evasive_roll: "roll", piercing_shot: "bow_heavy", explosive_arrow: "bow", eagle_eye: "focus",
  juggled_dagger: "throw", knife_fan: "throw_fan", smoke_and_mirrors: "smoke", jack_in_the_box: "trap_set", wild_card: "card_flip", confetti_cannon: "confetti", grand_finale: "fuse_long",
  runeblade_strike: "rune_slash", death_grip: "chain", blood_boil: "blood_boil", bone_armor: "bone_armor", soul_reaper: "reaper", army_of_the_dead: "raise_dead", death_coil: "death_coil",
  twin_blades: "slash_quick", snare_trap: "trap_set", call_wolf: "howl", healing_herbs: "heal", venom_blades: "venom", hunters_volley: "bow_multi", alpha_pack: "howl",
  heavenly_severance: "dash_slash", cataclysm: "meteor_call", titans_wrath: "ground_slam", starfall_barrage: "bow_volley", curtain_call: "fuse_long", lichs_dominion: "raise_dead", call_of_the_wild: "howl",
};
export const DEFAULT_SFX = { melee: "swing", proj: "shot", aoe: "cast", dash: "dash", buff: "buff", heal: "heal", summon: "summon", trap: "trap_set" };
// Sound when an ability lands (explodes, a delayed area goes off, a trap springs).
export const IMPACT_SFX = {
  fireball: "explosion", explosive_arrow: "explosion", meteor: "explosion_big", grand_finale: "explosion_big", earthsplitter: "quake",
  rain_of_arrows: "arrow_thunk", cataclysm: "explosion_big", curtain_call: "explosion_big", titans_wrath: "quake", jack_in_the_box: "jack_box", snare_trap: "snare",
};

// Recorded attack clips: public/audio/sfx/<type>_1.ogg and _2.ogg.
const SAMPLE_TYPES = ["sword_slash", "heavy_chop", "fist_smash", "bow_shot", "spell_cast", "fire_breath", "bite", "claw", "stab", "wing_buffet", "magic_nova", "shield_bash", "hit_impact", "whoosh"];
// These two measure about 6 dB quieter because their peaks already hit the cap.
const SAMPLE_GAIN = { claw_1: 10 ** (6 / 20), wing_buffet_2: 10 ** (6 / 20) };

// Character → clip, from the weapon it holds in public/models/manifest.json.
// Blades slash or stab, axes and hammers chop, fists smash, bows shoot, casters
// cast. Creatures with no prop use bite, breath, wings or a shield.
const ATTACK_CLIP = {
  samurai: "sword_slash", knight: "sword_slash", deathknight: "sword_slash", ranger: "sword_slash",
  skeleton: "sword_slash", fallen: "sword_slash", revenant: "sword_slash", spectralblade: "sword_slash",
  jester: "stab", gaoler: "stab", spider: "stab", spiderqueen: "stab",
  warden: "heavy_chop", goblinking: "heavy_chop", brute: "heavy_chop", warchief: "heavy_chop", ogre: "heavy_chop", goblin: "heavy_chop",
  zombie: "fist_smash", ghoul: "fist_smash", colossus: "fist_smash",
  stalker: "claw", ashhunter: "claw",
  archer: "bow_shot",
  mage: "spell_cast", lich: "spell_cast", lichlord: "spell_cast", plaguemother: "spell_cast", frostsprite: "spell_cast", miretoad: "spell_cast",
  dragon: "fire_breath", drake: "fire_breath",
  wolf: "bite", bonehound: "bite", cerberus: "bite", kingcobra: "bite",
  gravemoth: "wing_buffet", matriarch: "wing_buffet",
  emberwisp: "magic_nova",
  sentinel: "shield_bash",
};
const CLIP_RATE = { gravemoth: 0.65, matriarch: 0.65 };
// Abilities that aren't the class's usual weapon. "" keeps the synth.
const ABILITY_CLIP = {
  shield_bash: "shield_bash",
  frost_nova: "magic_nova", meteor: "magic_nova",
  wind_blade: "whoosh", juggernaut_charge: "whoosh",
  ground_slam: "heavy_chop", earthsplitter: "heavy_chop",
  hunters_volley: "bow_shot",
  death_coil: "spell_cast", death_grip: "spell_cast", blood_boil: "spell_cast",
  confetti_cannon: "", grand_finale: "",
};
const ATTACK_EFFECTS = new Set(["melee", "proj", "aoe", "chain"]);

// Clip for a character, or for one of its abilities. Null means use the synth.
export function clipFor(who, abilityId, effectType) {
  if (abilityId && Object.prototype.hasOwnProperty.call(ABILITY_CLIP, abilityId)) {
    const type = ABILITY_CLIP[abilityId];
    return type ? { type, rate: CLIP_RATE[who] } : null;
  }
  if (effectType && !ATTACK_EFFECTS.has(effectType)) return null;
  const type = ATTACK_CLIP[who];
  return type ? { type, rate: CLIP_RATE[who] } : null;
}

const rand = (a, b) => a + Math.random() * (b - a);
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];

// Vowel formants (Hz) for monster voices: [F1, F2, F3]. Scaled down for bigger throats.
const VOWEL = { a: [750, 1150, 2650], e: [450, 1900, 2600], i: [300, 2250, 2900], o: [480, 800, 2600], u: [330, 700, 2450], uh: [600, 1050, 2400], er: [500, 1350, 1700] };
// Partial ratios for struck materials.
const MAT = {
  steel: { r: [1, 2.32, 4.25, 6.63, 9.38], d: [1, 0.75, 0.55, 0.38, 0.25] },
  bell: { r: [1, 2.0, 2.76, 4.07, 5.4], d: [1, 0.8, 0.6, 0.4, 0.3] },
  bone: { r: [1, 2.57, 4.9], d: [1, 0.5, 0.3] },
  wood: { r: [1, 2.42, 3.95], d: [1, 0.45, 0.25] },
  glass: { r: [1, 2.89, 5.12, 7.3], d: [1, 0.8, 0.6, 0.5] },
  stone: { r: [1, 1.73, 2.61], d: [1, 0.5, 0.3] },
};

// ------------------------------------------------------------------ recipes
// Low-level:  s.osc(type, f0, f1, dur, vol, o)   o: at, atk, shape ("perc"|"bell"|"hold"), lp, hp, q, vib [rate, depth], fm [ratio, index], detune (cents spread), voices
//             s.noise(dur, vol, o)               o: at, atk, shape, color ("white"|"pink"|"brown"), type (filter), f0, f1, q, f2 (second band)
// Building:   s.modal(f, mat, dur, vol, o) · s.pluck(f, dur, vol, o) · s.voice(f0, f1, v0, v1, dur, vol, o) · s.crackle(dur, vol, o) · s.impact(o)
const R = {
  // ---------- building blocks ----------
  // Air past a moving edge: rises then falls like a real swing, pitch rises with speed.
  whoosh: (s, { dur = 0.22, f0 = 500, f1 = 2400, q = 1.4, vol = 0.5, at = 0, color = "pink" } = {}) => {
    s.noise(dur, vol, { at, shape: "bell", color, type: "bandpass", f0, f1, q });
    s.noise(dur * 0.9, vol * 0.35, { at: at + dur * 0.08, shape: "bell", color: "white", type: "bandpass", f0: f0 * 2.2, f1: f1 * 1.7, q: q * 1.8 });
  },
  // A struck steel blade ringing.
  ring: (s, f = 2200, dur = 0.5, vol = 0.07, at = 0) => s.modal(f, "steel", dur, vol, { at }),
  rattle: (s, n = 8, vol = 0.3) => { for (let i = 0; i < n; i++) s.modal(rand(900, 2600), "bone", rand(0.03, 0.07), vol * rand(0.5, 1), { at: i * 0.035 + Math.random() * 0.025 }); },
  bubble: (s, n = 4, vol = 0.12) => { for (let i = 0; i < n; i++) { const f = rand(220, 480); s.osc("sine", f, f * rand(2, 3), 0.045, vol, { at: i * 0.07 + Math.random() * 0.03, shape: "perc" }); } },
  sizzle: (s, dur = 0.4, vol = 0.18) => { s.noise(dur, vol, { color: "white", type: "highpass", f0: 3500, f1: 5500, shape: "hold" }); s.crackle(dur, vol * 0.8, { f: 6000 }); },
  thud: (s, vol = 0.8) => s.impact({ f: 95, vol, bright: 0.2, body: 0.3 }),
  coins: (s, n = 10, at = 0) => { for (let i = 0; i < n; i++) s.modal(rand(2400, 4200), "bell", rand(0.15, 0.35), 0.05, { at: at + i * rand(0.03, 0.06) }); },
  chime: (s, notes = [659, 784, 988], gap = 0.07) => notes.forEach((f, i) => { s.osc("sine", f, f, 0.9, 0.1, { at: i * gap, shape: "perc", fm: [3.5, 0.6] }); s.osc("sine", f * 2, f * 2, 0.5, 0.025, { at: i * gap, shape: "perc" }); }),
  // Throaty growl: buzzing source through the "uh"/"a" formants, plus breath.
  growl: (s, f = 90, dur = 0.6, vol = 0.25, size = 1.6) => { s.voice(f * 1.05, f * 0.85, "uh", "a", dur, vol, { size, rough: 0.6, breath: 0.4, vib: [24, 0.06] }); s.osc("sine", f * 0.5, f * 0.45, dur, vol * 0.5, { shape: "bell", atk: 0.08 }); },
  shriek: (s, f = 1200, dur = 0.35, vol = 0.22) => { s.voice(f * 0.8, f * 1.3, "e", "i", dur * 0.45, vol, { size: 0.7, rough: 0.5, breath: 0.6 }); s.voice(f * 1.3, f * 0.6, "i", "a", dur * 0.6, vol, { at: dur * 0.4, size: 0.7, rough: 0.6, breath: 0.6 }); },
  whisper: (s, dur = 0.8, vol = 0.3) => { s.voice(160, 140, "o", "i", dur, vol, { breath: 1, rough: 0, size: 0.9, atk: 0.2 }); s.voice(150, 130, "a", "u", dur * 0.8, vol * 0.7, { at: dur * 0.25, breath: 1, rough: 0, size: 0.9 }); },

  // ---------- player weapons ----------
  swing: (s) => R.whoosh(s, { dur: 0.2, f0: 450, f1: 2000, vol: 0.55 }),
  slash: (s) => { R.whoosh(s, { dur: 0.17, f0: 900, f1: 3400, q: 1.8, vol: 0.55 }); R.ring(s, rand(2600, 3000), 0.35, 0.035, 0.05); },
  slash_quick: (s) => R.whoosh(s, { dur: 0.1, f0: 1400, f1: 4200, q: 2, vol: 0.45 }),
  slash_big: (s) => { R.whoosh(s, { dur: 0.45, f0: 300, f1: 2600, q: 1.1, vol: 0.7 }); R.ring(s, 1700, 0.9, 0.06, 0.12); s.impact({ f: 70, vol: 0.4, at: 0.14, bright: 0.1 }); },
  swing_heavy: (s) => { R.whoosh(s, { dur: 0.32, f0: 220, f1: 1100, q: 1, vol: 0.7, color: "brown" }); R.whoosh(s, { dur: 0.25, f0: 600, f1: 1800, q: 1.2, vol: 0.25 }); },
  rune_slash: (s) => { R.slash(s); s.osc("sine", 880, 660, 0.45, 0.06, { vib: [14, 0.02], fm: [2.01, 1.2], shape: "perc" }); },
  reaper: (s) => { R.whoosh(s, { dur: 0.55, f0: 250, f1: 2200, q: 1, vol: 0.65 }); s.voice(130, 80, "o", "u", 0.6, 0.12, { size: 1.4, breath: 0.8, rough: 0.2 }); s.osc("sine", 520, 260, 0.6, 0.06, { vib: [7, 0.03], shape: "bell" }); },
  venom: (s) => { R.swing(s); R.bubble(s, 5, 0.1); },
  dash: (s) => { R.whoosh(s, { dur: 0.32, f0: 250, f1: 1500, q: 0.8, vol: 0.55 }); s.noise(0.12, 0.2, { color: "brown", type: "lowpass", f0: 500, at: 0.02 }); },
  stance: (s) => { s.modal(1650, "steel", 1.0, 0.05); R.whoosh(s, { dur: 0.25, f0: 2400, f1: 4200, q: 3, vol: 0.2 }); },
  parry: (s) => { s.modal(1180, "steel", 1.3, 0.24); s.modal(2950, "steel", 0.6, 0.12); s.impact({ f: 140, vol: 0.4, bright: 1 }); s.crackle(0.1, 0.3, { f: 5000 }); },
  dash_slash: (s) => { R.dash(s); R.slash(s); },
  roll: (s) => { s.noise(0.28, 0.4, { color: "brown", type: "lowpass", f0: 900, f1: 350, shape: "bell" }); s.impact({ f: 80, vol: 0.25, at: 0.2, bright: 0.1 }); },
  charge_rush: (s) => { R.whoosh(s, { dur: 0.4, f0: 180, f1: 900, q: 0.8, vol: 0.5, color: "brown" }); for (let i = 0; i < 3; i++) s.impact({ f: 65, vol: 0.35, at: i * 0.1, bright: 0.05, body: 0.15 }); s.modal(420, "steel", 0.3, 0.04); },
  shield_bash: (s) => { s.impact({ f: 110, vol: 0.6, bright: 0.6 }); s.modal(520, "steel", 0.5, 0.12); s.modal(1310, "steel", 0.3, 0.05); },
  ground_slam: (s) => { s.impact({ f: 60, vol: 0.9, bright: 0.3, body: 0.8 }); s.crackle(0.5, 0.25, { f: 1800, at: 0.05 }); R.rattle(s, 5, 0.15); },
  wind_blade: (s) => { R.whoosh(s, { dur: 0.4, f0: 2600, f1: 900, q: 3, vol: 0.5 }); s.osc("sine", 1500, 700, 0.35, 0.03, { shape: "bell" }); },

  // ---------- bows & throws ----------
  // Bowstring pluck (Karplus-Strong), the arrow leaving with a short whoosh.
  bow: (s) => { s.pluck(rand(105, 125), 0.35, 0.45); s.modal(240, "wood", 0.12, 0.08); R.whoosh(s, { dur: 0.14, f0: 2400, f1: 4200, q: 2.5, vol: 0.3, at: 0.015 }); },
  bow_heavy: (s) => { s.pluck(82, 0.6, 0.6); s.modal(160, "wood", 0.2, 0.12); R.whoosh(s, { dur: 0.25, f0: 1500, f1: 3600, q: 2, vol: 0.45, at: 0.02 }); },
  bow_multi: (s) => { for (let i = 0; i < 3; i++) s.pluck(rand(100, 130), 0.3, 0.3, { at: i * 0.03 }); R.whoosh(s, { dur: 0.2, f0: 2200, f1: 4500, q: 2, vol: 0.35, at: 0.02 }); },
  bow_volley: (s) => { R.bow_multi(s); R.whoosh(s, { dur: 0.7, f0: 3800, f1: 1400, q: 1.5, vol: 0.3, at: 0.12 }); },
  arrow_thunk: (s) => { s.modal(rand(180, 240), "wood", 0.08, 0.3); s.noise(0.04, 0.3, { color: "pink", type: "bandpass", f0: 1600, q: 2, shape: "perc" }); },
  throw: (s) => { R.whoosh(s, { dur: 0.12, f0: 2000, f1: 5200, q: 2.5, vol: 0.4 }); s.modal(4100, "steel", 0.08, 0.02); },
  throw_fan: (s) => { for (let i = 0; i < 4; i++) R.whoosh(s, { dur: 0.1, f0: 1800 + i * 400, f1: 5000, q: 2.5, vol: 0.28, at: i * 0.03 }); },

  // ---------- magic ----------
  shot: (s) => s.osc("sine", 900, 400, 0.18, 0.18, { fm: [1.5, 2], shape: "perc" }),
  arcane: (s) => { s.osc("sine", 1250, 420, 0.22, 0.12, { fm: [2.01, 3], shape: "perc" }); s.osc("triangle", 1880, 640, 0.18, 0.05, { shape: "perc", detune: 12, voices: 2 }); s.noise(0.12, 0.1, { color: "white", type: "bandpass", f0: 4000, f1: 2000, q: 3 }); },
  cast: (s) => { s.osc("sine", 380, 900, 0.4, 0.12, { shape: "bell", fm: [2, 1.2], detune: 8, voices: 2 }); s.noise(0.4, 0.12, { shape: "bell", color: "pink", type: "bandpass", f0: 1500, f1: 3500, q: 2 }); },
  // Fire: a roaring whoomp with crackle.
  fire_cast: (s) => { s.noise(0.45, 0.6, { shape: "bell", color: "brown", type: "lowpass", f0: 300, f1: 2200, atk: 0.05 }); s.noise(0.4, 0.25, { shape: "bell", color: "pink", type: "bandpass", f0: 800, f1: 2400, q: 0.8 }); s.crackle(0.5, 0.35, { f: 3000 }); },
  explosion: (s) => { s.impact({ f: 85, vol: 1, bright: 0.9, body: 1.2 }); s.noise(0.9, 0.6, { color: "brown", type: "lowpass", f0: 2400, f1: 120, at: 0.01 }); s.crackle(0.7, 0.35, { f: 2500, at: 0.05 }); },
  explosion_big: (s) => { s.impact({ f: 60, vol: 1.2, bright: 1, body: 2 }); s.noise(1.6, 0.8, { color: "brown", type: "lowpass", f0: 2600, f1: 70, at: 0.01 }); s.crackle(1.2, 0.4, { f: 2200, at: 0.08 }); R.rattle(s, 6, 0.12); },
  meteor_call: (s) => { s.osc("sine", 2000, 260, 1.0, 0.06, { shape: "bell" }); s.noise(1.0, 0.35, { shape: "bell", color: "pink", type: "bandpass", f0: 3200, f1: 350, q: 1.4, atk: 0.4 }); s.crackle(0.9, 0.15, { f: 2000, at: 0.2 }); },
  // Frost: glassy shimmer and cracking ice.
  frost_nova: (s) => { for (let i = 0; i < 6; i++) s.modal(rand(1800, 4200), "glass", rand(0.4, 0.9), 0.05, { at: i * 0.03 }); s.noise(0.6, 0.35, { color: "white", type: "highpass", f0: 5500, f1: 2600, shape: "perc" }); s.impact({ f: 120, vol: 0.4, bright: 0.2 }); s.crackle(0.35, 0.3, { f: 5000 }); },
  ice_crack: (s) => { s.crackle(0.3, 0.6, { f: 4500 }); for (let i = 0; i < 4; i++) s.modal(rand(2200, 3800), "glass", 0.3, 0.05, { at: i * 0.05 }); },
  // Lightning: a sizzling arc and a rolling clap.
  lightning: (s) => { s.crackle(0.35, 0.9, { f: 3500 }); s.osc("sawtooth", 160, 60, 0.3, 0.1, { lp: 2400, vib: [60, 0.2], shape: "perc" }); s.noise(0.9, 0.5, { color: "brown", type: "lowpass", f0: 600, f1: 80, at: 0.06 }); },
  blink: (s) => { s.osc("sine", 300, 1800, 0.18, 0.14, { fm: [1.5, 2], shape: "bell" }); s.osc("sine", 1800, 500, 0.2, 0.1, { at: 0.12, fm: [1.5, 1.5], shape: "perc" }); R.whoosh(s, { dur: 0.25, f0: 2000, f1: 600, q: 2, vol: 0.2 }); },
  warp: (s) => { s.osc("sawtooth", 700, 70, 0.5, 0.08, { lp: 1800, vib: [24, 0.15], shape: "bell", detune: 15, voices: 2 }); s.noise(0.45, 0.25, { shape: "bell", color: "pink", type: "bandpass", f0: 400, f1: 2600, q: 2 }); },
  shield: (s) => { R.chime(s, [523, 659, 784], 0.1); s.osc("sine", 196, 196, 0.8, 0.12, { shape: "bell", detune: 6, voices: 3 }); },
  death_coil: (s) => { s.osc("sine", 300, 560, 0.4, 0.12, { vib: [9, 0.05], fm: [0.5, 2], shape: "bell" }); s.voice(220, 180, "o", "u", 0.4, 0.06, { breath: 1, size: 1 }); },
  blood_boil: (s) => { s.noise(0.6, 0.35, { shape: "bell", color: "brown", type: "lowpass", f0: 300, f1: 900 }); R.bubble(s, 8, 0.16); },
  chain: (s) => { for (let i = 0; i < 8; i++) s.modal(rand(1500, 2700), "steel", 0.12, 0.05, { at: i * 0.04 + Math.random() * 0.015 }); R.whoosh(s, { dur: 0.3, f0: 1500, f1: 3000, q: 2, vol: 0.15 }); },

  // ---------- buffs, heals, summons ----------
  buff: (s) => R.chime(s),
  focus: (s) => { s.modal(880, "bell", 1.3, 0.06); s.modal(1320, "bell", 1.0, 0.03, { at: 0.08 }); s.noise(0.5, 0.1, { shape: "bell", color: "pink", type: "bandpass", f0: 700, f1: 3200, q: 3 }); },
  iron_wall: (s) => { s.modal(260, "steel", 1.2, 0.14); s.modal(392, "steel", 0.9, 0.06); s.impact({ f: 80, vol: 0.35, bright: 0.3 }); },
  war_cry: (s) => { s.voice(150, 200, "a", "o", 0.8, 0.22, { size: 1.1, rough: 0.5, breath: 0.25, vib: [6, 0.03], atk: 0.05 }); s.voice(225, 300, "a", "o", 0.7, 0.08, { size: 1.1, rough: 0.4 }); },
  heal: (s) => { R.chime(s, [523, 659, 784, 1047], 0.06); s.noise(0.7, 0.06, { shape: "bell", color: "white", type: "bandpass", f0: 6000, q: 2 }); },
  bone_armor: (s) => { R.rattle(s, 10, 0.25); s.osc("sine", 196, 196, 0.6, 0.08, { shape: "bell" }); },
  smoke: (s) => { R.whoosh(s, { dur: 0.35, f0: 300, f1: 1500, vol: 0.4 }); s.noise(0.8, 0.3, { shape: "bell", color: "pink", type: "lowpass", f0: 1400, f1: 250 }); s.modal(1400, "bell", 0.6, 0.03, { at: 0.05 }); },
  summon: (s) => { s.osc("sine", 120, 240, 0.8, 0.18, { shape: "bell", detune: 10, voices: 3 }); s.noise(0.7, 0.18, { shape: "bell", color: "pink", type: "bandpass", f0: 200, f1: 900, q: 2 }); },
  raise_dead: (s) => { s.noise(0.9, 0.3, { shape: "bell", color: "brown", type: "lowpass", f0: 250, f1: 700 }); s.voice(110, 140, "u", "o", 1.0, 0.12, { size: 1.3, breath: 0.7, rough: 0.3, atk: 0.3 }); R.rattle(s, 6, 0.15); },
  howl: (s) => s.voice(380, 640, "u", "o", 1.1, 0.2, { size: 0.9, rough: 0.15, breath: 0.15, vib: [5, 0.02], atk: 0.15, f2: 520 }),
  trap_set: (s) => { s.modal(1800, "steel", 0.1, 0.08); s.modal(2600, "steel", 0.08, 0.06, { at: 0.07 }); s.impact({ f: 120, vol: 0.2, bright: 0.2 }); },
  snare: (s) => { s.modal(700, "wood", 0.15, 0.3); R.whoosh(s, { dur: 0.1, f0: 3000, f1: 1500, q: 3, vol: 0.3 }); R.rattle(s, 4, 0.2); },
  jack_box: (s) => { s.osc("sine", 300, 1200, 0.12, 0.08, { fm: [3, 1] }); s.modal(500, "wood", 0.2, 0.2, { at: 0.05 }); s.noise(0.35, 0.5, { at: 0.05, color: "pink", type: "lowpass", f0: 3000, f1: 300 }); R.chime(s, [784, 988, 1175], 0.04); },
  card_flip: (s) => { s.noise(0.05, 0.35, { color: "white", type: "highpass", f0: 2500, shape: "perc" }); s.noise(0.05, 0.3, { at: 0.08, color: "white", type: "highpass", f0: 2800, shape: "perc" }); },
  confetti: (s) => { s.impact({ f: 200, vol: 0.4, bright: 0.8 }); s.noise(0.2, 0.4, { color: "pink", type: "lowpass", f0: 3500, f1: 600 }); s.crackle(0.5, 0.3, { f: 4500, at: 0.04 }); },
  fuse_long: (s) => { R.sizzle(s, 0.6, 0.25); for (let i = 0; i < 4; i++) s.modal(900 + i * 220, "bell", 0.15, 0.04, { at: i * 0.14 }); },
  earth_cast: (s) => { s.noise(0.5, 0.4, { shape: "bell", color: "brown", type: "lowpass", f0: 150, f1: 450 }); s.crackle(0.5, 0.15, { f: 1200 }); s.osc("sine", 50, 42, 0.5, 0.3, { shape: "bell" }); },
  quake: (s) => { s.impact({ f: 50, vol: 1, bright: 0.2, body: 1.5 }); s.noise(1.0, 0.7, { color: "brown", type: "lowpass", f0: 500, f1: 50 }); s.crackle(0.9, 0.25, { f: 1500 }); R.rattle(s, 8, 0.15); },

  // ---------- hits ----------
  // Weapon into body: a blunt thud with a wet edge, a little steel ring now and then.
  hit: (s) => { s.impact({ f: rand(120, 160), vol: 0.5, bright: 0.35, body: 0.25 }); s.noise(0.07, 0.25, { color: "pink", type: "bandpass", f0: 700, f1: 350, q: 1.5, shape: "perc" }); },
  crit: (s) => { s.impact({ f: 110, vol: 0.7, bright: 0.8, body: 0.4 }); s.noise(0.09, 0.3, { color: "pink", type: "bandpass", f0: 900, f1: 300, q: 1.2, shape: "perc" }); s.modal(2350, "steel", 0.45, 0.05); },
  hurt: (s) => { s.impact({ f: 90, vol: 0.6, bright: 0.25, body: 0.3 }); s.voice(180, 120, "uh", "uh", 0.16, 0.08, { size: 1, breath: 0.6, rough: 0.3 }); },

  // ---------- monsters ----------
  skeleton_aggro: (s) => { R.rattle(s, 12, 0.3); s.voice(110, 95, "a", "uh", 0.5, 0.05, { breath: 1, size: 1 }); },
  skeleton_attack: (s) => { R.rattle(s, 3, 0.25); R.swing(s); },
  skeleton_die: (s) => { R.rattle(s, 16, 0.35); for (let i = 0; i < 3; i++) s.modal(rand(300, 600), "bone", 0.2, 0.15, { at: 0.2 + i * 0.08 }); },
  goblin_aggro: (s) => { for (let i = 0; i < 3; i++) s.voice(520 + i * 40, 760, "e", "i", 0.12, 0.14, { at: i * 0.13, size: 0.6, rough: 0.5, breath: 0.2 }); },
  goblin_attack: (s) => { s.voice(620, 880, "a", "i", 0.16, 0.13, { size: 0.6, rough: 0.6 }); R.swing(s); },
  goblin_die: (s) => s.voice(900, 260, "i", "uh", 0.45, 0.16, { size: 0.6, rough: 0.5, breath: 0.3, vib: [22, 0.05] }),
  imp_aggro: (s) => { s.voice(700, 520, "i", "e", 0.4, 0.08, { size: 0.5, breath: 1, rough: 0 }); s.noise(0.4, 0.15, { shape: "bell", color: "white", type: "bandpass", f0: 3500, f1: 2600, q: 2 }); },
  imp_fuse: (s) => { R.sizzle(s, 0.75, 0.25); for (let i = 0; i < 5; i++) s.osc("sine", 900 + i * 260, 900 + i * 260, 0.07, 0.06, { at: i * 0.15, shape: "perc" }); },
  imp_die: (s) => { s.osc("sine", 600, 1500, 0.1, 0.14, { shape: "perc" }); s.noise(0.15, 0.3, { color: "pink", type: "highpass", f0: 1500, shape: "perc" }); },
  spider_aggro: (s) => { for (let i = 0; i < 12; i++) s.modal(rand(3000, 5500), "bone", 0.02, 0.18, { at: i * 0.026 }); s.noise(0.35, 0.12, { shape: "bell", color: "white", type: "bandpass", f0: 5000, q: 3 }); },
  spider_attack: (s) => { s.noise(0.18, 0.3, { shape: "bell", color: "white", type: "highpass", f0: 3500, f1: 1800 }); s.modal(2200, "bone", 0.05, 0.35, { at: 0.12 }); },
  spider_die: (s) => { s.noise(0.25, 0.45, { color: "pink", type: "lowpass", f0: 1800, f1: 200, shape: "perc" }); R.spider_aggro(s); },
  archer_aggro: (s) => { s.voice(150, 120, "o", "u", 0.7, 0.1, { size: 1, breath: 0.9, rough: 0.3 }); R.rattle(s, 3, 0.15); },
  archer_attack: (s) => { s.modal(170, "wood", 0.4, 0.04); s.noise(0.35, 0.06, { shape: "bell", color: "pink", type: "bandpass", f0: 600, f1: 900, q: 5 }); }, // bow creaking as it's drawn
  archer_shoot: (s) => R.bow(s),
  archer_die: (s) => { s.voice(140, 70, "o", "u", 0.5, 0.1, { size: 1, breath: 0.9, rough: 0.3 }); R.rattle(s, 6, 0.2); },
  ogre_aggro: (s) => R.growl(s, 68, 1.0, 0.35, 2.2),
  ogre_attack: (s) => R.growl(s, 82, 0.55, 0.3, 2.2),
  ogre_slam: (s) => { s.impact({ f: 55, vol: 1, bright: 0.4, body: 1.2 }); s.crackle(0.5, 0.25, { f: 1500 }); R.rattle(s, 5, 0.18); },
  ogre_die: (s) => { s.voice(80, 50, "a", "o", 1.0, 0.3, { size: 2.2, rough: 0.7, breath: 0.4 }); s.impact({ f: 55, vol: 0.8, at: 0.7, body: 1 }); },
  stalker_aggro: (s) => R.whisper(s, 0.8, 0.35),
  stalker_lunge: (s) => R.shriek(s, 1000, 0.45, 0.25),
  stalker_attack: (s) => { R.swing(s); s.voice(400, 300, "i", "a", 0.2, 0.06, { breath: 1, size: 0.8 }); },
  stalker_die: (s) => { R.shriek(s, 850, 0.6, 0.22); s.noise(0.7, 0.2, { shape: "bell", color: "pink", type: "bandpass", f0: 1500, f1: 400, q: 2, at: 0.2 }); },
  lich_aggro: (s) => { R.whisper(s, 1.1, 0.3); s.voice(110, 104, "o", "o", 1.2, 0.08, { size: 1.2, rough: 0, breath: 0.2, vib: [5, 0.01], atk: 0.3 }); s.voice(165, 156, "u", "o", 1.1, 0.05, { size: 1.2, rough: 0, breath: 0.2, atk: 0.35 }); },
  lich_cast: (s) => { s.osc("sine", 420, 760, 0.3, 0.1, { fm: [1.5, 2], vib: [12, 0.03], shape: "bell" }); s.noise(0.3, 0.12, { shape: "bell", color: "pink", type: "bandpass", f0: 900, f1: 2000, q: 4 }); },
  lich_summon: (s) => R.raise_dead(s),
  lich_die: (s) => { s.voice(520, 140, "i", "o", 1.3, 0.14, { size: 1, rough: 0.2, breath: 0.5, vib: [6, 0.04] }); R.whisper(s, 0.9, 0.2); },
  // Zombies: wet, rattling moans.
  zombie_aggro: (s) => { s.voice(118, 84, "uh", "o", 1.4, 0.2, { size: 1.25, rough: 0.8, breath: 0.45, vib: [5, 0.04], atk: 0.15 }); },
  zombie_attack: (s) => { s.voice(150, 100, "a", "uh", 0.5, 0.18, { size: 1.25, rough: 0.8, breath: 0.4 }); R.swing(s); },
  zombie_die: (s) => { s.voice(130, 55, "o", "u", 0.9, 0.18, { size: 1.3, rough: 0.9, breath: 0.4 }); R.bubble(s, 4, 0.1); s.impact({ f: 75, vol: 0.6, at: 0.5, body: 0.6 }); },
  zombie_rise: (s) => { s.voice(70, 130, "u", "a", 1.0, 0.2, { size: 1.3, rough: 0.8, breath: 0.4, atk: 0.25 }); R.rattle(s, 6, 0.2); },
  enemy_die: (s) => { s.impact({ f: 110, vol: 0.4, bright: 0.2, body: 0.4 }); s.noise(0.25, 0.25, { color: "pink", type: "lowpass", f0: 1200, f1: 200, shape: "perc" }); },

  // ---------- bosses & mini-bosses ----------
  boss_roar: (s) => { s.voice(70, 52, "a", "o", 1.8, 0.4, { size: 2.6, rough: 0.9, breath: 0.5, vib: [18, 0.05], atk: 0.12 }); s.voice(105, 80, "a", "uh", 1.6, 0.15, { size: 2.2, rough: 0.6, atk: 0.15 }); s.osc("sine", 38, 30, 1.6, 0.4, { shape: "bell" }); },
  boss_swing: (s) => R.whoosh(s, { dur: 0.45, f0: 160, f1: 900, q: 0.9, vol: 0.75, color: "brown" }),
  boss_hit: (s) => { s.impact({ f: 65, vol: 0.9, bright: 0.5, body: 1 }); R.whoosh(s, { dur: 0.2, f0: 300, f1: 900, vol: 0.3 }); },
  slam_wind: (s) => R.growl(s, 72, 0.7, 0.25, 2.2),
  slam: (s) => { s.impact({ f: 48, vol: 1.1, bright: 0.5, body: 1.6 }); s.noise(0.9, 0.6, { color: "brown", type: "lowpass", f0: 700, f1: 50 }); s.crackle(0.6, 0.3, { f: 1600 }); R.rattle(s, 6, 0.2); },
  charge_wind: (s) => R.growl(s, 95, 0.8, 0.3, 2),
  volley: (s) => { s.osc("sawtooth", 200, 650, 0.35, 0.07, { lp: 2200, shape: "bell", detune: 20, voices: 3 }); s.noise(0.35, 0.3, { shape: "bell", color: "pink", type: "bandpass", f0: 600, f1: 2600, q: 2 }); },
  nova_wind: (s) => { s.osc("sine", 140, 620, 1.3, 0.12, { shape: "bell", atk: 0.6, fm: [1.5, 1], detune: 12, voices: 2 }); s.noise(1.3, 0.25, { shape: "bell", color: "pink", type: "bandpass", f0: 300, f1: 2200, q: 2, atk: 0.6 }); },
  nova: (s) => { s.impact({ f: 100, vol: 0.8, bright: 0.6, body: 0.8 }); s.noise(0.8, 0.6, { color: "pink", type: "lowpass", f0: 3500, f1: 200 }); s.osc("sine", 300, 55, 0.7, 0.25, { shape: "perc" }); },
  inhale: (s) => s.noise(0.9, 0.35, { shape: "bell", color: "pink", type: "bandpass", f0: 450, f1: 1700, q: 2, atk: 0.6 }),
  fire_breath: (s) => { s.noise(1.1, 0.75, { shape: "bell", color: "brown", type: "lowpass", f0: 3600, f1: 700, atk: 0.04 }); s.noise(1.0, 0.25, { shape: "bell", color: "pink", type: "bandpass", f0: 1200, q: 0.8 }); s.crackle(1.0, 0.45, { f: 2500 }); s.osc("sawtooth", 70, 55, 1.0, 0.1, { lp: 400, shape: "bell" }); },
  spit: (s) => { s.voice(300, 200, "u", "u", 0.15, 0.1, { breath: 1, size: 1.4 }); s.noise(0.2, 0.4, { color: "pink", type: "bandpass", f0: 1100, f1: 400, q: 1.5, shape: "perc" }); R.bubble(s, 5, 0.12); },
  web: (s) => { s.noise(0.28, 0.4, { shape: "bell", color: "white", type: "bandpass", f0: 2200, f1: 800, q: 3 }); s.osc("sine", 320, 180, 0.25, 0.12, { shape: "perc" }); },
  boss_die: (s) => { s.voice(65, 32, "a", "u", 2.2, 0.4, { size: 2.6, rough: 0.9, breath: 0.5 }); s.noise(2.4, 0.5, { color: "brown", type: "lowpass", f0: 700, f1: 40, at: 0.3 }); s.impact({ f: 45, vol: 1, at: 1.1, body: 2 }); s.crackle(1.5, 0.2, { f: 1500, at: 1.1 }); },

  // ---------- traps, puzzles, chests ----------
  spikes: (s) => { for (let i = 0; i < 3; i++) s.modal(rand(1300, 2000), "steel", 0.3, 0.07, { at: i * 0.01 }); s.impact({ f: 150, vol: 0.4, bright: 0.9 }); },
  plate: (s) => { s.modal(260, "stone", 0.12, 0.35); s.impact({ f: 120, vol: 0.25, bright: 0.4 }); },
  vent: (s) => { s.noise(1.2, 0.7, { shape: "bell", color: "brown", type: "lowpass", f0: 2800, f1: 700, atk: 0.04 }); s.crackle(1.1, 0.4, { f: 2600 }); },
  saw: (s) => { s.osc("sawtooth", 430, 450, 0.5, 0.04, { lp: 3000, vib: [45, 0.04], shape: "hold", detune: 25, voices: 2 }); s.noise(0.5, 0.15, { shape: "hold", color: "white", type: "bandpass", f0: 3800, q: 3 }); },
  rune: (s) => { s.modal(523, "bell", 1.4, 0.1); s.osc("sine", 1046, 1046, 0.7, 0.03, { shape: "perc" }); },
  fail: (s) => { s.osc("sawtooth", 196, 98, 0.45, 0.06, { lp: 1200, detune: 40, voices: 2 }); s.crackle(0.25, 0.35, { f: 4000 }); },
  solved: (s) => { R.chime(s, [523, 659, 784, 1047, 1319], 0.09); s.osc("sine", 131, 131, 1.2, 0.12, { shape: "bell", detune: 6, voices: 3 }); },
  // Heavy wooden lid creaking open, then coins spilling.
  chest_open: (s) => { s.voice(95, 160, "er", "er", 0.5, 0.07, { size: 0.6, rough: 1, breath: 0, vib: [14, 0.05] }); s.modal(180, "wood", 0.25, 0.25, { at: 0.42 }); R.coins(s, 12, 0.45); },
  ambush: (s) => { for (let i = 0; i < 3; i++) s.impact({ f: 70, vol: 0.7, at: i * 0.22, bright: 0.1, body: 0.4 }); R.growl(s, 80, 0.9, 0.25, 2); },
};

// ------------------------------------------------------------------ engine
class Voice {
  constructor(sfx, out, t, pitch) { this.sfx = sfx; this.ctx = sfx.ctx; this.out = out; this.t = t; this.p = pitch; this.end = t; }

  // Gain envelope. perc: instant attack, exponential tail. bell: smooth swell then fall.
  // hold: fade in, stay, fade out.
  env(g, at, atk, dur, vol, shape = "perc") {
    const t0 = this.t + at, t1 = t0 + dur, v = Math.max(0.0002, vol);
    const a = Math.min(Math.max(atk, 0.002), dur * 0.9);
    g.gain.setValueAtTime(0.0001, t0);
    if (shape === "bell") {
      const peak = t0 + Math.max(a, dur * 0.35);
      g.gain.linearRampToValueAtTime(v, peak);
      g.gain.setTargetAtTime(0.0001, peak, (t1 - peak) / 3.5);
    } else if (shape === "hold") {
      g.gain.linearRampToValueAtTime(v, t0 + Math.max(a, 0.03));
      g.gain.setValueAtTime(v, t1 - Math.min(0.08, dur * 0.3));
      g.gain.linearRampToValueAtTime(0.0001, t1);
    } else {
      g.gain.linearRampToValueAtTime(v, t0 + a);
      g.gain.setTargetAtTime(0.0001, t0 + a, (dur - a) / 4.5);
    }
    this.end = Math.max(this.end, t1 + 0.05);
    return [t0, t1];
  }

  filt(type, f, q = 0.7) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }

  osc(type, f0, f1, dur, vol, o = {}) {
    const c = this.ctx, g = c.createGain();
    const [t0, t1] = this.env(g, o.at || 0, o.atk ?? 0.004, dur, vol / Math.sqrt(o.voices || 1), o.shape);
    let tail = g;
    if (o.lp) { const f = this.filt("lowpass", o.lp, o.q ?? 0.7); g.connect(f); tail = f; }
    if (o.hp) { const f = this.filt("highpass", o.hp, 0.7); tail.connect(f); tail = f; }
    tail.connect(this.out);
    const n = o.voices || 1;
    for (let k = 0; k < n; k++) {
      const osc = c.createOscillator();
      osc.type = type;
      if (n > 1) osc.detune.value = ((k / (n - 1)) * 2 - 1) * (o.detune || 0);
      osc.frequency.setValueAtTime(f0 * this.p, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.p), t1);
      if (o.fm) { // frequency modulation for bell-like and metallic timbres
        const m = c.createOscillator(), mg = c.createGain();
        m.frequency.setValueAtTime(f0 * this.p * o.fm[0], t0);
        if (f1 !== f0) m.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.p * o.fm[0]), t1);
        mg.gain.setValueAtTime(f0 * this.p * o.fm[1], t0);
        mg.gain.setTargetAtTime(0, t0, dur / 3);
        m.connect(mg); mg.connect(osc.frequency); m.start(t0); m.stop(t1 + 0.05);
      }
      if (o.vib) {
        const l = c.createOscillator(), lg = c.createGain();
        l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1] * f0 * this.p;
        l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t1 + 0.05);
      }
      osc.connect(g); osc.start(t0); osc.stop(t1 + 0.05);
    }
  }

  noise(dur, vol, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.sfx.noise[o.color || "white"]; src.loop = true;
    const [t0, t1] = this.env(g, o.at || 0, o.atk ?? 0.004, dur, vol, o.shape);
    const f = this.filt(o.type || "bandpass", (o.f0 ?? 1000) * this.p, o.q ?? 1);
    const f1 = (o.f1 ?? o.f0 ?? 1000) * this.p;
    if (f1 !== f.frequency.value) { f.frequency.setValueAtTime(f.frequency.value, t0); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t1); }
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(t0, Math.random() * 1.5); src.stop(t1 + 0.05);
  }

  // Struck object: a few inharmonic partials, the higher ones dying away faster.
  modal(f, mat, dur, vol, o = {}) {
    const M = MAT[mat] || MAT.steel, c = this.ctx, t0 = this.t + (o.at || 0);
    M.r.forEach((r, k) => {
      const freq = f * r * this.p * (1 + (Math.random() - 0.5) * 0.004);
      if (freq > 20000) return;
      const osc = c.createOscillator(), g = c.createGain();
      osc.frequency.value = freq;
      const d = dur * M.d[k], a = vol * Math.pow(0.6, k);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(a, t0 + 0.0015); g.gain.setTargetAtTime(0.0001, t0 + 0.0015, d / 4.5);
      osc.connect(g); g.connect(this.out); osc.start(t0); osc.stop(t0 + d + 0.05);
    });
    // The strike itself: a tiny click.
    this.noise(0.012, vol * 0.8, { at: o.at || 0, color: "white", type: "highpass", f0: Math.min(9000, f * 1.5) });
    this.end = Math.max(this.end, t0 + dur + 0.05);
  }

  // Plucked string (Karplus-Strong), rendered once per pitch and cached.
  pluck(f, dur, vol, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), t0 = this.t + (o.at || 0);
    src.buffer = this.sfx.pluckBuffer(Math.round(f * this.p), dur);
    g.gain.value = vol;
    const tone = this.filt("lowpass", 2400, 0.5);
    src.connect(tone); tone.connect(g); g.connect(this.out); src.start(t0);
    this.end = Math.max(this.end, t0 + dur + 0.05);
  }

  // A creature's voice: a buzzing throat (sawtooth, roughened) plus breath, shaped by three
  // vowel formants that glide from vowel v0 to v1. size > 1 is a bigger, deeper throat.
  voice(f0, f1, v0, v1, dur, vol, o = {}) {
    const c = this.ctx, size = o.size ?? 1, rough = o.rough ?? 0.3, breath = o.breath ?? 0.3;
    const g = c.createGain();
    const [t0, t1] = this.env(g, o.at || 0, o.atk ?? 0.04, dur, vol, o.shape || "bell");
    g.connect(this.out);
    const bus = c.createGain(); bus.gain.value = 1;
    // Source: buzz (pitch with jitter) and breath noise.
    if (breath < 1) {
      const osc = c.createOscillator(); osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f0 * this.p, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1 * this.p), t1);
      if (o.vib || rough) {
        const l = c.createOscillator(), lg = c.createGain();
        l.type = rough > 0.5 ? "sawtooth" : "sine";
        l.frequency.value = o.vib ? o.vib[0] : 30 + rough * 20; lg.gain.value = (o.vib ? o.vib[1] : 0) * f0 + rough * f0 * 0.08;
        l.connect(lg); lg.connect(osc.frequency); l.start(t0); l.stop(t1 + 0.05);
      }
      const og = c.createGain(); og.gain.value = 1 - breath;
      osc.connect(og); og.connect(bus); osc.start(t0); osc.stop(t1 + 0.05);
      // Growly roughness: amplitude flutter.
      if (rough > 0.3) {
        const am = c.createOscillator(), ag = c.createGain();
        am.frequency.value = 18 + rough * 30; ag.gain.value = rough * 0.5;
        og.gain.value = (1 - breath) * (1 - rough * 0.25);
        am.connect(ag); ag.connect(og.gain); am.start(t0); am.stop(t1 + 0.05);
      }
    }
    if (breath > 0) {
      const n = c.createBufferSource(); n.buffer = this.sfx.noise.pink; n.loop = true;
      const ng = c.createGain(); ng.gain.value = breath * 1.6;
      n.connect(ng); ng.connect(bus); n.start(t0, Math.random()); n.stop(t1 + 0.05);
    }
    // Formants, gliding between the two vowels.
    const A = VOWEL[v0] || VOWEL.a, B = VOWEL[v1] || A;
    [0, 1, 2].forEach((k) => {
      const f = this.filt("bandpass", (A[k] / size) * this.p, 6 + k * 3);
      f.frequency.setValueAtTime((A[k] / size) * this.p, t0);
      f.frequency.linearRampToValueAtTime((B[k] / size) * this.p, t1);
      const fg = c.createGain(); fg.gain.value = [1.6, 1.0, 0.5][k];
      bus.connect(f); f.connect(fg); fg.connect(g);
    });
    // A little of the raw body for weight.
    const body = this.filt("lowpass", 400 / size, 0.7), bg = c.createGain(); bg.gain.value = 0.25;
    bus.connect(body); body.connect(bg); bg.connect(g);
  }

  // Fire, electricity, debris: sparse random clicks, high-passed around f.
  crackle(dur, vol, o = {}) {
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = this.sfx.crackleBuf; src.loop = true;
    const [t0, t1] = this.env(g, o.at || 0, 0.01, dur, vol, "hold");
    const f = this.filt("highpass", (o.f || 2500) * this.p, 0.7);
    src.connect(f); f.connect(g); g.connect(this.out);
    src.start(t0, Math.random() * 1.5); src.stop(t1 + 0.05);
  }

  // A hit: transient click, body thump (pitch drops fast), low rumble.
  impact({ f = 100, vol = 0.6, bright = 0.5, body = 0.5, at = 0 } = {}) {
    this.noise(0.02, vol * (0.4 + bright * 0.8), { at, color: "white", type: "highpass", f0: 2500 + bright * 3000, shape: "perc" });
    this.osc("sine", f * 2.2, f * 0.55, 0.12 + body * 0.15, vol, { at, shape: "perc" });
    this.noise(0.12 + body * 0.35, vol * 0.7, { at, color: "brown", type: "lowpass", f0: 900 + bright * 1500, f1: 120, shape: "perc" });
  }
}

export class Sfx {
  constructor() {
    this.ctx = null;
    this.vol = loadVolume();
    this.last = new Map();
    this.voices = 0;
    this.lx = 0; this.lz = 0;
    this.plucks = new Map();
    this.samples = new Map();
    this.pendingSamples = [];
    this.fetchSamples();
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
      try { this.ctx = new AC({ latencyHint: "interactive", sampleRate: 48000 }); }
      catch { try { this.ctx = new AC({ latencyHint: "interactive" }); } catch { return; } }
      this.setup(this.ctx);
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
  }

  // Mixing chain: voices -> (dry + reverb send) -> master -> gentle EQ -> compressor -> limiter.
  setup(c) {
    this.master = c.createGain(); this.master.gain.value = this.vol * 0.7;
    const lowShelf = c.createBiquadFilter(); lowShelf.type = "lowshelf"; lowShelf.frequency.value = 120; lowShelf.gain.value = 2;
    const air = c.createBiquadFilter(); air.type = "highshelf"; air.frequency.value = 9000; air.gain.value = -2;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.18;
    const limit = c.createDynamicsCompressor();
    limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.08;
    this.master.connect(lowShelf); lowShelf.connect(air); air.connect(comp); comp.connect(limit); limit.connect(c.destination);
    // Noise sources (stereo, slightly different per ear for width).
    const len = Math.floor(c.sampleRate * 2);
    const mk = (fn) => { const b = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) fn(b.getChannelData(ch)); return b; };
    this.noise = {
      white: mk((d) => { for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; }),
      pink: mk((d) => { // Paul Kellet's filter
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
      }),
      brown: mk((d) => { let l = 0; for (let i = 0; i < len; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } }),
    };
    this.crackleBuf = mk((d) => { let env = 0; for (let i = 0; i < len; i++) { if (Math.random() < 0.0009) env = 0.4 + Math.random() * 0.6; env *= 0.93; d[i] = env * (Math.random() * 2 - 1); } });
    // Reverb: a stone room. Early reflections then a dark, decaying tail.
    const conv = c.createConvolver(), irLen = Math.floor(c.sampleRate * 1.8), ir = c.createBuffer(2, irLen, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < irLen; i++) {
        const t = i / c.sampleRate, k = Math.exp(-t * 3.2), damp = 0.15 + 0.8 * Math.min(1, t / 1.2);
        lp = lp + (1 - damp) * ((Math.random() * 2 - 1) - lp);
        d[i] = lp * k * 0.6;
      }
      for (const [ms, a] of [[11, 0.5], [19, 0.35], [27, 0.3], [41, 0.22], [58, 0.15]]) d[Math.floor(((ms + ch * 3) / 1000) * c.sampleRate)] += a * (Math.random() < 0.5 ? -1 : 1);
    }
    conv.buffer = ir;
    this.reverb = c.createGain(); this.reverb.gain.value = 1;
    const wetHp = c.createBiquadFilter(); wetHp.type = "highpass"; wetHp.frequency.value = 180;
    this.reverb.connect(wetHp); wetHp.connect(conv); conv.connect(this.master);
    const pending = this.pendingSamples;
    this.pendingSamples = [];
    for (const p of pending) this.decodeSample(p.type, p.id, p.raw);
  }

  // Start downloading every attack clip immediately. Decode once the audio context exists.
  fetchSamples() {
    const base = import.meta.env?.BASE_URL || "./";
    for (const type of SAMPLE_TYPES) {
      this.samples.set(type, []);
      for (let n = 1; n <= 2; n++) {
        const id = `${type}_${n}`;
        fetch(`${base}audio/sfx/${id}.ogg`)
          .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.arrayBuffer(); })
          .then((raw) => this.decodeSample(type, id, raw))
          .catch(() => {});
      }
    }
  }

  decodeSample(type, id, raw) {
    if (!this.ctx) { this.pendingSamples.push({ type, id, raw }); return; }
    this.ctx.decodeAudioData(raw.slice(0)).then((buf) => {
      const list = this.samples.get(type);
      if (list && !list.some((s) => s.id === id)) list.push({ id, buf, gain: SAMPLE_GAIN[id] || 1 });
    }).catch(() => {});
  }

  pluckBuffer(f, dur) {
    const key = `${f}:${dur}`;
    if (this.plucks.has(key)) return this.plucks.get(key);
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * dur), b = c.createBuffer(1, n, sr), d = b.getChannelData(0);
    const N = Math.max(2, Math.round(sr / f)), ring = new Float32Array(N);
    for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    for (let i = 0; i < n; i++) {
      const next = (idx + 1) % N, v = 0.4965 * (ring[idx] + ring[next]);
      d[i] = ring[idx]; ring[idx] = v; idx = next;
    }
    if (this.plucks.size > 40) this.plucks.clear();
    this.plucks.set(key, b);
    return b;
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

  // Dry gain, distance lowpass, pan and reverb send. Null when the sound should not play.
  openBus(name, pos, o = {}) {
    const now = this.ctx.currentTime;
    const suffix = name.slice(name.lastIndexOf("_") + 1);
    const gap = o.gap ?? GAP[name] ?? VOICE_GAP[suffix] ?? 0.03;
    if (now - (this.last.get(name) ?? -9) < gap) return null;
    if (this.voices >= MAX_VOICES) return null;
    let vol = (o.vol ?? 1) * (o.gain ?? 1) * (LEVEL[name] ?? 1), pan = 0, wet = REVERB;
    if (pos) {
      const dx = pos.x - this.lx, dz = pos.z - this.lz, d = Math.hypot(dx, dz);
      if (d > NEAR) vol *= Math.max(0, 1 - (d - NEAR) / (FAR - NEAR));
      if (vol < 0.04) return null;
      pan = Math.max(-0.75, Math.min(0.75, dx / 14));
      wet = REVERB + Math.min(0.45, d / 40); // distant sounds are mostly echo
    }
    this.last.set(name, now);
    const c = this.ctx, out = c.createGain();
    out.gain.value = vol;
    // Far sounds lose their top end.
    let tail = out;
    if (pos && wet > REVERB + 0.15) { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 12000 - (wet - REVERB) * 18000; out.connect(lp); tail = lp; }
    let dry = tail;
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; tail.connect(p); dry = p; }
    dry.connect(this.master);
    const send = c.createGain(); send.gain.value = wet; tail.connect(send); send.connect(this.reverb);
    return { out, dry, send, now };
  }

  hold(bus, end) {
    this.voices++;
    setTimeout(() => { this.voices--; try { bus.dry.disconnect(); bus.send.disconnect(); } catch { /* already gone */ } }, (end - bus.now) * 1000 + 250);
  }

  play(name, pos = null, o = {}) {
    const recipe = R[name];
    if (!recipe || this.vol <= 0 || !this.ctx || this.ctx.state !== "running") return;
    const bus = this.openBus(name, pos, o);
    if (!bus) return;
    const v = new Voice(this, bus.out, bus.now + 0.01, o.pitch ?? rand(0.95, 1.05));
    try { recipe(v); } catch (e) { if (this.debug) console.error(name, e); /* a bad recipe shouldn't break the game */ }
    this.hold(bus, v.end);
  }

  // Random recorded take of `type`. Falls back to a synth name, or a function, when no file loaded.
  variation(type, pos = null, o = {}) {
    const list = type && this.samples?.get(type);
    if (list?.length && this.vol > 0 && this.ctx && this.ctx.state === "running") {
      const pick = list[(Math.random() * list.length) | 0];
      const bus = this.openBus(type, pos, { ...o, gain: (o.gain ?? 1) * pick.gain });
      if (!bus) return true;
      const src = this.ctx.createBufferSource();
      src.buffer = pick.buf;
      src.playbackRate.value = Math.max(0.25, o.rate ?? o.pitch ?? rand(0.98, 1.02));
      src.connect(bus.out);
      const start = bus.now + 0.01;
      src.start(start);
      this.hold(bus, start + pick.buf.duration / src.playbackRate.value);
      return true;
    }
    if (list?.length) return false;
    if (typeof o.fallback === "function") o.fallback();
    else if (o.fallback) this.play(o.fallback, pos, o);
    return false;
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
export const _levels = LEVEL; // for the loudness tool
