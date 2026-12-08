// Attack animations for the built-in (stand-in) models.
//
// Every move is two poses: `wind` (eased into during the wind-up and held until the blow lands)
// and `strike` (snapped to on the hit, then eased back to normal). Each value is added on top of
// the character's normal pose.
//   parts:  hand (weapon arm), off (other arm), torso, head, body, hips, jaw, tail,
//           wings (mirrored left/right), legs, spider (spider legs)
//   values: rx / ry / rz rotation (radians), px / py / pz position, s scale (+0.2 = 20% bigger)
// Arms: rx -1.57 points the arm straight ahead, -3.1 straight up, positive swings it back.
// hand.rz > 0 swings the weapon arm out to its side; off.rz < 0 does the same for the other arm.
// torso.ry > 0 pulls the weapon shoulder back (wind-up for a forehand), < 0 swings it through.
// Extras: spin (full turns during the follow-through), flurry (rapid repeated cuts),
// recover (seconds of follow-through; default 0.28 for basic attacks, 0.42 for big moves).

export const MOVES = {
  // ---------- blades and clubs ----------
  slash: {
    wind: { "torso.ry": 0.7, "hand.rx": -1.3, "hand.rz": 1.1, "off.rx": -0.3, "body.pz": -0.05 },
    strike: { "torso.ry": -0.6, "torso.rx": 0.15, "hand.rx": -1.45, "hand.rz": -0.8, "off.rx": 0.2, "body.pz": 0.15 },
  },
  overhead: { // two-handed chop
    wind: { "hand.rx": -3.0, "off.rx": -2.7, "torso.rx": -0.25, "head.rx": -0.15 },
    strike: { "hand.rx": -0.7, "off.rx": -0.6, "torso.rx": 0.45, "body.pz": 0.15, "body.py": -0.04 },
  },
  pummel: { // one-armed club smash
    wind: { "hand.rx": -3.0, "torso.rx": -0.2, "torso.ry": 0.25, "off.rx": -0.4 },
    strike: { "hand.rx": -0.5, "torso.rx": 0.4, "torso.ry": -0.2, "off.rx": 0.3, "body.pz": 0.12 },
  },
  thrust: {
    wind: { "hand.rx": 0.6, "torso.ry": 0.45, "torso.rx": -0.1, "body.pz": -0.1 },
    strike: { "hand.rx": -1.6, "torso.ry": -0.35, "torso.rx": 0.25, "body.pz": 0.3 },
  },
  twin: { // two blades crossing in front
    wind: { "hand.rx": -1.2, "hand.rz": 1.0, "off.rx": -1.2, "off.rz": -1.0, "torso.rx": -0.1 },
    strike: { "hand.rx": -1.3, "hand.rz": -0.6, "off.rx": -1.3, "off.rz": 0.6, "torso.rx": 0.25, "body.pz": 0.15 },
  },
  reap: { // huge sweeping cut
    wind: { "torso.ry": 1.0, "hand.rx": -2.0, "hand.rz": 1.3, "off.rx": -0.6, "body.py": 0.05 },
    strike: { "torso.ry": -1.0, "torso.rx": 0.3, "hand.rx": -1.2, "hand.rz": -1.1, "off.rx": 0.3, "body.pz": 0.2 },
    recover: 0.5,
  },
  dash_slash: { // iaido: crouched draw, then a cut out to the side as you dash
    wind: { "hand.rx": 0.3, "hand.rz": -0.4, "torso.ry": -0.6, "torso.rx": 0.35, "body.py": -0.1 },
    strike: { "hand.rx": -1.5, "hand.rz": 1.3, "torso.ry": 0.5, "torso.rx": 0.2, "body.pz": 0.35 },
  },
  flurry: { // thousand cuts
    wind: { "hand.rx": -1.4, "hand.rz": 0.8, "torso.ry": 0.4 },
    strike: { "hand.rx": -1.5, "torso.rx": 0.2, "body.pz": 0.1 },
    flurry: { ch: "hand.rz", amp: 1.0, n: 6, also: { "torso.ry": 0.35 } },
    recover: 0.7,
  },
  spin: { // whirlwind: two full turns with the blade out
    wind: { "body.ry": -0.5, "hand.rx": -1.4, "hand.rz": 1.3, "off.rz": -1.0 },
    strike: { "hand.rx": -1.4, "hand.rz": 1.3, "off.rz": -1.0, "torso.rx": 0.1 },
    spin: 2, recover: 0.55,
  },
  whirl: { // a boss's long spinning blade storm
    wind: { "body.ry": -0.5, "hand.rx": -1.5, "hand.rz": 1.4, "off.rx": -1.5, "off.rz": -1.4 },
    strike: { "hand.rx": -1.5, "hand.rz": 1.4, "off.rx": -1.5, "off.rz": -1.4, "torso.rx": 0.1 },
    spin: 5, recover: 1.6,
  },
  claw: { // both arms rake down
    wind: { "hand.rx": -2.4, "hand.rz": 0.6, "off.rx": -2.4, "off.rz": -0.6, "torso.rx": -0.15 },
    strike: { "hand.rx": -0.6, "hand.rz": -0.3, "off.rx": -0.6, "off.rz": 0.3, "torso.rx": 0.45, "body.pz": 0.2 },
  },
  lunge: {
    wind: { "body.pz": -0.15, "torso.rx": 0.55, "body.py": -0.12, "hand.rx": 0.7, "off.rx": 0.4 },
    strike: { "body.pz": 0.5, "torso.rx": 0.35, "hand.rx": -1.6, "off.rx": 0.5 },
  },
  // ---------- heavy moves ----------
  smash: { // leap and slam both fists / the weapon into the ground
    wind: { "hand.rx": -3.0, "off.rx": -3.0, "body.py": 0.25, "torso.rx": -0.3 },
    strike: { "hand.rx": -0.4, "off.rx": -0.4, "torso.rx": 0.7, "body.py": -0.15, "body.pz": 0.1 },
    recover: 0.5,
  },
  bash: { // shield shove
    wind: { "off.rx": 0.4, "torso.ry": -0.5, "body.pz": -0.1 },
    strike: { "off.rx": -1.55, "torso.ry": 0.4, "torso.rx": 0.15, "body.pz": 0.35 },
  },
  charge: { // head down, shoulder first
    wind: { "torso.rx": 0.5, "off.rx": -1.4, "hand.rx": 0.4, "body.py": -0.08, "body.pz": -0.08 },
    strike: { "torso.rx": 0.4, "off.rx": -1.5, "hand.rx": 0.5, "body.pz": 0.45 },
  },
  brace: { // iron wall / bone armor
    wind: { "body.py": -0.06, "off.rx": -0.5, "torso.rx": 0.1 },
    strike: { "body.py": -0.14, "torso.rx": 0.3, "off.rx": -1.5, "hand.rx": -0.9 },
    recover: 0.5,
  },
  roar: { // war cry
    wind: { "torso.rx": 0.35, "head.rx": 0.3, "hand.rx": -0.4, "off.rx": -0.4 },
    strike: { "torso.rx": -0.4, "head.rx": -0.45, "hand.rx": -2.3, "hand.rz": 0.9, "off.rx": -2.3, "off.rz": -0.9, "body.py": 0.05 },
    recover: 0.55,
  },
  summon: { // raise both arms to call something up
    wind: { "hand.rx": -0.6, "off.rx": -0.6, "torso.rx": 0.25, "head.rx": 0.2 },
    strike: { "hand.rx": -2.9, "off.rx": -2.9, "torso.rx": -0.3, "head.rx": -0.35, "body.py": 0.06 },
    recover: 0.55,
  },
  stance: { // buff: gather, then flare out
    wind: { "body.py": -0.08, "torso.rx": 0.2, "hand.rx": -0.8, "off.rx": -0.8, "hand.rz": -0.3, "off.rz": 0.3 },
    strike: { "torso.rx": -0.25, "head.rx": -0.2, "hand.rx": -1.2, "hand.rz": 0.5, "off.rx": -1.2, "off.rz": -0.5, "body.py": 0.04 },
    recover: 0.5,
  },
  grip: { // reach out, then yank back (death grip, the Warden's chain)
    wind: { "hand.rx": -1.6, "torso.rx": 0.15, "torso.ry": -0.2, "body.pz": 0.08 },
    strike: { "hand.rx": -0.3, "torso.rx": -0.2, "torso.ry": 0.35, "body.pz": -0.15 },
  },
  place: { // crouch to set a trap or a box
    wind: { "torso.rx": 0.7, "body.py": -0.2, "hand.rx": -0.8 },
    strike: { "torso.rx": 0.55, "body.py": -0.18, "hand.rx": -0.45 },
  },
  dash: { // blink / vanish forward
    wind: { "torso.rx": 0.45, "body.py": -0.1, "hand.rx": 0.6, "off.rx": 0.6 },
    strike: { "body.pz": 0.4, "torso.rx": 0.3, "hand.rx": 0.9, "off.rx": 0.9 },
  },
  hop_back: { // evasive roll
    wind: { "body.py": -0.12, "torso.rx": 0.3 },
    strike: { "body.pz": -0.45, "body.py": 0.15, "torso.rx": -0.35, "hand.rx": -0.6, "off.rx": -0.6 },
  },
  // ---------- throwing ----------
  throw: {
    wind: { "hand.rx": -3.3, "torso.ry": 0.5, "torso.rx": -0.15, "off.rx": -0.8 },
    strike: { "hand.rx": -1.0, "torso.ry": -0.45, "torso.rx": 0.3, "off.rx": 0.3, "body.pz": 0.1 },
  },
  throw_fan: { // backhand fling across the body
    wind: { "hand.rx": -1.4, "hand.rz": -0.8, "torso.ry": -0.5 },
    strike: { "hand.rx": -1.4, "hand.rz": 1.3, "torso.ry": 0.6 },
  },
  flourish: { // the jester's showy twirl
    wind: { "hand.rx": -1.2, "hand.rz": 0.5, "off.rx": -0.3, "torso.ry": -0.3 },
    strike: { "hand.rx": -2.8, "hand.rz": 0.9, "off.rx": -2.0, "off.rz": -0.6, "torso.rx": -0.2, "body.py": 0.1 },
    spin: 1, recover: 0.5,
  },
  // ---------- magic ----------
  cast: { // one-handed push
    wind: { "hand.rx": -0.3, "hand.rz": 0.3, "torso.ry": 0.35 },
    strike: { "hand.rx": -1.6, "torso.ry": -0.2, "torso.rx": 0.12, "body.pz": 0.08 },
  },
  cast_throw: { // hurl a fireball
    wind: { "hand.rx": -2.6, "torso.ry": 0.5, "torso.rx": -0.15, "off.rx": -1.0 },
    strike: { "hand.rx": -1.3, "torso.ry": -0.35, "torso.rx": 0.25, "off.rx": 0.2, "body.pz": 0.12 },
  },
  cast_fan: { // hands together, then spread
    wind: { "hand.rx": -1.4, "off.rx": -1.4, "hand.rz": -0.4, "off.rz": 0.4, "torso.rx": -0.1 },
    strike: { "hand.rx": -1.5, "off.rx": -1.5, "hand.rz": 0.8, "off.rz": -0.8, "torso.rx": 0.2, "body.pz": 0.08 },
  },
  cast_sky: { // call something down from above
    wind: { "hand.rx": -0.5, "off.rx": -0.5, "torso.rx": 0.25 },
    strike: { "hand.rx": -3.0, "off.rx": -3.0, "torso.rx": -0.3, "head.rx": -0.5 },
    recover: 0.5,
  },
  nova: { // gather overhead, slam hands down and out
    wind: { "hand.rx": -2.5, "off.rx": -2.5, "body.py": 0.08, "torso.rx": -0.15 },
    strike: { "hand.rx": -0.5, "hand.rz": 1.2, "off.rx": -0.5, "off.rz": -1.2, "body.py": -0.12, "torso.rx": 0.35 },
    recover: 0.5,
  },
  spit: {
    wind: { "torso.rx": -0.3, "head.rx": -0.4 },
    strike: { "torso.rx": 0.4, "head.rx": 0.35, "body.pz": 0.1 },
  },
  // ---------- bows ----------
  bow: { // draw and release
    wind: { "off.rx": -1.55, "hand.rx": -1.5, "hand.rz": -0.3, "torso.ry": 0.55 },
    strike: { "off.rx": -1.55, "hand.rx": -0.9, "hand.rz": 0.6, "torso.ry": 0.55, "body.pz": -0.04 },
  },
  bow_heavy: {
    wind: { "off.rx": -1.55, "hand.rx": -1.5, "hand.rz": -0.4, "torso.ry": 0.65, "torso.rx": -0.1, "body.pz": -0.05 },
    strike: { "off.rx": -1.4, "hand.rx": -0.7, "hand.rz": 0.8, "torso.ry": 0.55, "torso.rx": -0.15, "body.pz": -0.15 },
  },
  bow_fan: { // sweep the bow across while loosing
    wind: { "off.rx": -1.55, "hand.rx": -1.5, "hand.rz": -0.3, "torso.ry": 0.9 },
    strike: { "off.rx": -1.55, "hand.rx": -0.9, "hand.rz": 0.6, "torso.ry": 0.15 },
  },
  bow_sky: { // volley into the air
    wind: { "off.rx": -2.4, "hand.rx": -2.4, "hand.rz": -0.3, "torso.rx": -0.35, "torso.ry": 0.4 },
    strike: { "off.rx": -2.4, "hand.rx": -1.8, "hand.rz": 0.6, "torso.rx": -0.35, "torso.ry": 0.4 },
  },
  // ---------- creatures ----------
  bite_wolf: { // growl low, then snap forward
    wind: { "body.py": -0.08, "body.pz": -0.14, "body.rx": 0.15, "head.rx": 0.5 },
    strike: { "body.pz": 0.5, "body.py": 0.1, "body.rx": -0.2, "head.rx": -0.55 },
  },
  pounce: {
    wind: { "body.py": -0.1, "body.pz": -0.12, "body.rx": 0.15, "head.rx": 0.2 },
    strike: { "body.pz": 0.6, "body.py": 0.3, "body.rx": -0.35, "head.rx": -0.2 },
    recover: 0.4,
  },
  howl: { // call the pack
    wind: { "body.rx": 0.1, "head.rx": 0.3 },
    strike: { "body.rx": -0.3, "head.rx": -0.9, "body.py": 0.05 },
    recover: 0.6,
  },
  bite_spider: { // rear up, then strike down
    wind: { "body.rx": -0.35, "body.py": 0.05, "body.pz": -0.05, "spider.rz": 0.15 },
    strike: { "body.rx": 0.3, "body.pz": 0.25 },
  },
  rear_spider: { // rear high (webs, calling spiders)
    wind: { "body.rx": -0.6, "body.py": 0.15, "spider.rz": 0.25 },
    strike: { "body.rx": 0.2, "body.py": -0.05, "body.pz": 0.1 },
    recover: 0.45,
  },
  dive: { // imp: rise, then dive in
    wind: { "body.py": 0.25, "body.rx": -0.35, "body.pz": -0.1, "wings.rz": 0.6, "tail.ry": 0.5 },
    strike: { "body.rx": 0.6, "body.pz": 0.45, "body.py": -0.1, "wings.rz": -0.5 },
  },
  flare: { // shrink, then burst bigger and brighter
    wind: { "body.s": -0.15, "body.py": 0.1, "wings.rz": 0.5 },
    strike: { "body.s": 0.3, "body.pz": 0.1, "wings.rz": -0.4 },
  },
  burst: { // a bigger flare
    wind: { "body.s": -0.25, "body.py": 0.15 },
    strike: { "body.s": 0.5, "body.py": -0.05 },
    recover: 0.5,
  },
  moth_strike: {
    wind: { "body.py": 0.15, "body.rx": -0.3, "wings.rz": 0.7 },
    strike: { "body.rx": 0.5, "body.pz": 0.3, "body.py": -0.05, "wings.rz": -0.4 },
  },
  moth_glow: { // a soothing wingbeat
    wind: { "wings.rz": 0.9, "body.py": 0.2 },
    strike: { "wings.rz": -0.6, "body.s": 0.2 },
    recover: 0.5,
  },
  drake_bite: { // rear the head back with jaws open, then snap
    wind: { "head.rx": -0.75, "jaw.rx": 0.6, "body.pz": -0.15, "body.rx": -0.1 },
    strike: { "head.rx": 0.6, "jaw.rx": 0.05, "body.pz": 0.45, "body.rx": 0.15 },
  },
  drake_breath: { // draw in, then jaws wide open
    wind: { "head.rx": -0.6, "jaw.rx": 0.2, "body.rx": -0.15, "wings.rz": 0.5 },
    strike: { "head.rx": 0.25, "jaw.rx": 0.75, "body.rx": 0.05, "body.pz": 0.1 },
    recover: 0.6,
  },
  drake_stomp: { // rear up on the hind legs and crash down
    wind: { "body.rx": -0.45, "body.py": 0.2, "head.rx": -0.4, "jaw.rx": 0.4, "wings.rz": 0.7 },
    strike: { "body.rx": 0.15, "body.py": -0.05, "head.rx": 0.2, "wings.rz": -0.3 },
    recover: 0.5,
  },
  drake_roar: { // meteors: wings wide, roar at the sky
    wind: { "body.rx": 0.1, "head.rx": 0.2, "wings.rz": -0.2 },
    strike: { "body.rx": -0.3, "head.rx": -0.8, "jaw.rx": 0.8, "wings.rz": 0.9 },
    recover: 0.6,
  },
};

// Which move each attack or ability uses on a humanoid.
const MOVE_FOR = {
  // samurai
  katana_slash: "slash", iaido_dash: "dash_slash", whirlwind_cut: "spin", focus_stance: "stance", wind_blade: "slash", thousand_cuts: "flurry", crescent_moon: "reap",
  // mage
  arcane_bolt: "cast", fireball: "cast_throw", frost_nova: "nova", blink: "dash", chain_lightning: "cast_fan", meteor: "cast_sky", arcane_shield: "stance",
  // heavy knight
  greatsword_cleave: "overhead", shield_bash: "bash", iron_wall: "brace", ground_slam: "smash", juggernaut_charge: "charge", war_cry: "roar", earthsplitter: "smash",
  // archer
  arrow_shot: "bow", multishot: "bow_fan", rain_of_arrows: "bow_sky", evasive_roll: "hop_back", piercing_shot: "bow_heavy", explosive_arrow: "bow_heavy", eagle_eye: "stance",
  // jester
  juggled_dagger: "throw", knife_fan: "throw_fan", smoke_and_mirrors: "dash", jack_in_the_box: "place", wild_card: "flourish", confetti_cannon: "cast_fan", grand_finale: "flourish",
  // death knight
  runeblade_strike: "slash", death_grip: "grip", blood_boil: "roar", bone_armor: "brace", soul_reaper: "reap", army_of_the_dead: "summon", death_coil: "cast",
  // ranger
  twin_blades: "twin", snare_trap: "place", call_wolf: "summon", healing_herbs: "stance", venom_blades: "spin", hunters_volley: "bow_heavy", alpha_pack: "summon",
  // enemy and boss attacks
  slam: "smash", charge: "charge", volley: "cast_fan", nova: "nova", frost_nova: "nova", hook: "throw", frost_lines: "nova", poison_pools: "cast_sky",
  spit: "spit", meteor_rain: "cast_sky", pull: "grip", web: "spit", spin: "whirl", summon: "summon", lunge: "lunge",
};

// Each model's own moves. `attack` and `skill` are its defaults; `creature: true` means it can't
// do the humanoid moves above, so anything not listed falls back to its skill.
const MOVESETS = {
  player_samurai: { attack: "slash", skill: "dash_slash" },
  player_mage: { attack: "cast", skill: "cast_throw" },
  player_knight: { attack: "overhead", skill: "smash" },
  player_archer: { attack: "bow", skill: "bow_heavy" },
  player_jester: { attack: "throw", skill: "flourish" },
  player_deathknight: { attack: "slash", skill: "reap" },
  player_ranger: { attack: "twin", skill: "spin" },
  skeleton: { attack: "slash", skill: "overhead" },
  goblin: { attack: "pummel", skill: "lunge" },
  archer: { attack: "bow", skill: "bow_heavy" },
  ogre: { attack: "overhead", skill: "smash" },
  stalker: { attack: "slash", skill: "lunge" },
  lich: { attack: "cast", skill: "summon" },
  ghoul: { attack: "claw", skill: "lunge" },
  trader: { attack: "stance", skill: "stance" },
  imp: { creature: true, attack: "dive", skill: "flare" },
  spider: { creature: true, attack: "bite_spider", skill: "rear_spider" },
  wolf: { creature: true, attack: "bite_wolf", skill: "pounce", summon: "howl" },
  bonehound: { creature: true, attack: "bite_wolf", skill: "pounce" },
  emberwisp: { creature: true, attack: "flare", skill: "burst" },
  gravemoth: { creature: true, attack: "moth_strike", skill: "moth_glow" },
  sentinel: { attack: "pummel", skill: "smash" },
  miniboss_brute: { attack: "overhead", skill: "smash" },
  miniboss_warchief: { attack: "pummel", skill: "roar" },
  miniboss_matriarch: { creature: true, attack: "dive", skill: "burst", volley: "flare" },
  boss_warden: { attack: "overhead", skill: "smash" },
  boss_goblinking: { attack: "pummel", skill: "roar" },
  boss_lichlord: { attack: "cast", skill: "cast_sky" },
  boss_drake: { creature: true, attack: "drake_bite", skill: "drake_stomp", breath: "drake_breath", meteor_rain: "drake_roar", charge: "drake_bite" },
  boss_spiderqueen: { creature: true, attack: "bite_spider", skill: "rear_spider" },
  boss_fallen: { attack: "reap", skill: "whirl" },
  boss_colossus: { attack: "pummel", skill: "smash", meteor_rain: "summon" },
  boss_gaoler: { attack: "overhead", skill: "smash" },
  boss_plaguemother: { attack: "claw", skill: "cast_sky" },
  boss_revenant: { attack: "slash", skill: "nova" },
};

// Pick the move for a model. `kind` is "attack" or "skill"; `move` is the ability or boss
// pattern (summon_skeletons and friends all count as "summon").
export function pickMove(key, kind, move) {
  const set = MOVESETS[key] || MOVESETS.skeleton;
  if (move?.startsWith("summon")) move = "summon";
  const name = set[move] ?? (!set.creature && MOVE_FOR[move]) ?? set[kind] ?? set.attack;
  return MOVES[name] ? name : set.attack;
}

// How far into the move we are, as pose weights. Wind-up eases in (reaching the full pose a
// little before the hit, so it reads as a held wind-up), the strike snaps in over a few
// frames, then eases back out.
export function movePhase(elapsed, hit, dur) {
  const SNAP = 0.06;
  if (elapsed < hit) {
    const u = Math.min(1, elapsed / Math.max(0.01, hit * 0.8));
    return { w: u * u * (3 - 2 * u), h: 0, t: 0, after: false };
  }
  const s = elapsed - hit, R = Math.max(SNAP + 0.02, dur - hit);
  const snap = Math.min(1, s / SNAP), v = Math.min(1, Math.max(0, (s - SNAP) / (R - SNAP)));
  return { w: 1 - snap, h: snap * (1 - v * v * (3 - 2 * v)), t: Math.min(1, s / R), after: true };
}

const PART = { hand: "hand", off: "offHand", torso: "torso", head: "head", body: "body", hips: "hips", jaw: "jaw", tail: "tail", wings: "wings", legs: "legs", spider: "spiderLegs" };
const CH = { rx: ["rotation", "x"], ry: ["rotation", "y"], rz: ["rotation", "z"], px: ["position", "x"], py: ["position", "y"], pz: ["position", "z"], s: ["scale", "x"] };
// Channels the walk/idle animation already sets every frame: the move is added on top of those.
// Everything else is put back to its rest value before the move is applied.
const LOCO = new Set(["hand.rx", "off.rx", "torso.ry", "head.ry", "body.py", "body.rz", "legs.rx", "wings.rz", "tail.ry", "jaw.rx", "spider.ry", "spider.rz"]);

// Put the move's offsets on the model's parts. `rest` remembers resting values between frames.
export function applyMove(p, move, k, rest) {
  for (const r of rest.values()) {
    if (r.ch === "s") r.o.scale.setScalar(r.v); else r.o[r.prop][r.axis] = r.v;
  }
  if (!move || !k) return;
  const add = {};
  for (const [c, v] of Object.entries(move.wind)) add[c] = (add[c] || 0) + v * k.w;
  for (const [c, v] of Object.entries(move.strike)) add[c] = (add[c] || 0) + v * k.h;
  if (move.spin) {
    const e = 1 - (1 - k.t) * (1 - k.t);
    add["body.ry"] = (add["body.ry"] || 0) + (k.after ? move.spin * Math.PI * 2 * e : 0);
  }
  if (move.flurry && k.after) {
    const f = move.flurry, osc = Math.sin(k.t * Math.PI * 2 * f.n) * (1 - k.t);
    add[f.ch] = (add[f.ch] || 0) + f.amp * osc;
    for (const [c, v] of Object.entries(f.also || {})) add[c] = (add[c] || 0) + v * osc;
  }
  for (const [c, v] of Object.entries(add)) {
    if (!v) continue;
    const [pk, ck] = c.split(".");
    let parts = p[PART[pk]];
    if (!parts || (pk === "hand" && p.hand === p.head)) continue;
    const list = Array.isArray(parts) ? parts : [parts];
    const [prop, axis] = CH[ck];
    list.forEach((o, i) => {
      if (!o?.isObject3D) return;
      const val = pk === "wings" && ck === "rz" ? v * (i ? 1 : -1) : v;
      if (!LOCO.has(c)) {
        const id = `${c}.${o.id}`;
        if (!rest.has(id)) rest.set(id, { o, prop, axis, ch: ck, v: ck === "s" ? o.scale.x : o[prop][axis] });
        const base = rest.get(id).v;
        if (ck === "s") o.scale.setScalar(base * (1 + val)); else o[prop][axis] = base + val;
      } else o[prop][axis] += val;
    });
  }
}
