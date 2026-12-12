// Enemy stats are for floor 1; they scale up each floor (see scaleFor).
// ai: melee | bomber | caster | archer | heavy | stalker
// Optional: grab (seconds a hit slows you), rise (chance to get back up once when killed),
// pack (extra copies that spawn alongside it).
export const MOBS = {
  zombie: { name: "Zombie", hp: 44, atk: 8, def: 1, speed: 2.5, radius: 0.55, ai: "melee", range: 1.6, cd: 1.5, grab: 1.0, rise: 0.35, pack: [0, 2], xp: 9, gold: [2, 6], color: 0x6f8079, height: 1.85, minFloor: 1, weight: 5 },
  skeleton: { name: "Skeleton", hp: 34, atk: 7, def: 2, speed: 3.4, radius: 0.55, ai: "melee", range: 1.7, cd: 1.2, xp: 9, gold: [3, 6], color: 0xe6e0cf, height: 1.8, minFloor: 1, weight: 4 },
  goblin: { name: "Goblin", hp: 24, atk: 5, def: 1, speed: 4.8, radius: 0.45, ai: "melee", range: 1.4, cd: 0.8, xp: 8, gold: [4, 8], color: 0x5f9a3a, height: 1.2, minFloor: 1, weight: 4 },
  imp: { name: "Blast Imp", hp: 18, atk: 16, def: 0, speed: 4.4, radius: 0.45, ai: "bomber", range: 2.0, fuse: 0.8, blast: 2.8, xp: 10, gold: [3, 7], color: 0xd8401c, height: 1.0, minFloor: 1, weight: 2 },
  spider: { name: "Cave Spider", hp: 20, atk: 6, def: 1, speed: 5.4, radius: 0.5, ai: "melee", range: 1.3, cd: 0.7, xp: 8, gold: [3, 6], color: 0x2a2228, height: 0.8, minFloor: 3, weight: 2 },
  archer: { name: "Husk Archer", hp: 26, atk: 8, def: 1, speed: 3.6, radius: 0.5, ai: "archer", range: 11, keep: 7, cd: 2.0, aim: 0.55, xp: 11, gold: [4, 8], color: 0x8a7a5a, height: 1.75, minFloor: 2, weight: 2 },
  ogre: { name: "Chained Ogre", hp: 95, atk: 15, def: 4, speed: 2.4, radius: 0.85, ai: "heavy", range: 2.6, cd: 2.6, windup: 0.85, xp: 22, gold: [8, 14], color: 0x7a7468, height: 2.4, minFloor: 3, weight: 1.5 },
  stalker: { name: "Shadow Stalker", hp: 30, atk: 11, def: 1, speed: 4.2, radius: 0.5, ai: "stalker", range: 1.5, lunge: 6.5, cd: 3.2, xp: 14, gold: [5, 10], color: 0x1a1424, height: 1.8, minFloor: 4, weight: 1.5 },
  lich: { name: "Lich", hp: 42, atk: 9, def: 2, speed: 2.6, radius: 0.55, ai: "caster", range: 9, keep: 6.5, cd: 2.2, summonEvery: 9, xp: 15, gold: [6, 12], color: 0x5b3d8a, height: 2.0, minFloor: 2, weight: 2 },
  // Not found on floors: comes for you when the ash meter fills (see runmods.js). Never stops chasing.
  ashhunter: { name: "Ash Hunter", model: "stalker", tint: "ash", hp: 170, atk: 14, def: 4, speed: 4.6, radius: 0.6, ai: "melee", range: 1.9, cd: 1.0, relentless: true, embers: [40, 70], xp: 40, gold: [20, 32], color: 0x3a3430, height: 2.3, minFloor: 999, weight: 0 },
};

// One per floor, in a random room. Not locked in.
export const MINIBOSSES = {
  brute: { name: "Bone Brute", model: "miniboss_brute", base: "skeleton", hp: 260, atk: 14, def: 5, speed: 3.0, radius: 1.0, height: 3.0, color: 0xcfc5ae,
    xp: 70, gold: [40, 60], patterns: ["slam", "melee"] },
  warchief: { name: "Goblin Warchief", model: "miniboss_warchief", base: "goblin", hp: 210, atk: 11, def: 4, speed: 4.6, radius: 0.9, height: 2.3, color: 0x3f7a22,
    xp: 70, gold: [45, 65], patterns: ["charge", "melee"] },
  matriarch: { name: "Imp Matriarch", model: "miniboss_matriarch", base: "imp", hp: 200, atk: 12, def: 3, speed: 3.2, radius: 0.9, height: 2.2, color: 0xb02810,
    xp: 70, gold: [45, 65], patterns: ["volley", "summon_imps", "melee"] },
};

// Floor boss. Waits in a random room that locks once you walk in.
export const BOSSES = {
  warden: { name: "The Iron Warden", model: "boss_warden", hp: 700, atk: 18, def: 10, speed: 3.6, radius: 1.4, height: 4.0, color: 0x4a4e58,
    xp: 200, gold: [120, 160], patterns: ["slam", "charge", "melee", "slam"], armorBreak: true, arena: "rubble" },
  lichlord: { name: "Lich Lord Morvane", model: "boss_lichlord", hp: 560, atk: 16, def: 6, speed: 2.8, radius: 1.2, height: 3.6, color: 0x3a2266,
    xp: 200, gold: [120, 160], patterns: ["volley", "summon_skeletons", "nova", "volley"], arena: "ash_tide" },
  goblinking: { name: "Grukk the Goblin King", model: "boss_goblinking", hp: 620, atk: 16, def: 8, speed: 4.2, radius: 1.3, height: 3.4, color: 0x4f8a2a,
    xp: 200, gold: [130, 170], patterns: ["charge", "melee", "summon_goblins", "slam"], arena: "spike_walls" },
  drake: { name: "Cindermaw the Ashen Drake", model: "boss_drake", hp: 680, atk: 18, def: 7, speed: 3.4, radius: 1.6, height: 3.6, color: 0x5a2a1a,
    xp: 220, gold: [140, 180], patterns: ["breath", "meteor_rain", "charge", "breath", "slam"], arena: "rubble" },
  spiderqueen: { name: "Vexira, Queen of Webs", model: "boss_spiderqueen", hp: 600, atk: 15, def: 6, speed: 4.6, radius: 1.6, height: 2.4, color: 0x3a2a40,
    xp: 220, gold: [140, 180], patterns: ["web", "summon_spiders", "charge", "web", "melee"], arena: "ash_tide" },
  fallen: { name: "Sir Malgrave the Fallen", model: "boss_fallen", hp: 660, atk: 19, def: 9, speed: 4.0, radius: 1.3, height: 3.8, color: 0x1e2a3a,
    xp: 230, gold: [150, 190], patterns: ["teleport", "spin", "slam", "summon_skeletons", "teleport", "melee"], arena: "spike_walls" },
  colossus: { name: "The Hollow Colossus", model: "boss_colossus", hp: 800, atk: 19, def: 12, speed: 2.6, radius: 1.8, height: 4.6, color: 0x4a4440,
    xp: 250, gold: [160, 200], patterns: ["slam", "meteor_rain", "nova", "slam", "charge"], armorBreak: true, arena: "rubble" },
  gaoler: { name: "Ugrath the Gaoler", model: "boss_gaoler", hp: 720, atk: 18, def: 10, speed: 3.2, radius: 1.5, height: 4.0, color: 0x5a3a2a,
    xp: 220, gold: [140, 180], patterns: ["hook", "slam", "summon_ogres", "charge", "hook", "melee"], arena: "spike_walls" },
  plaguemother: { name: "The Plague Mother", model: "boss_plaguemother", hp: 640, atk: 16, def: 6, speed: 2.8, radius: 1.4, height: 3.6, color: 0x4a6a2a,
    xp: 230, gold: [150, 190], patterns: ["poison_pools", "spit", "summon_imps", "poison_pools", "nova"] },
  revenant: { name: "Kael the Frost Revenant", model: "boss_revenant", hp: 680, atk: 19, def: 8, speed: 3.8, radius: 1.3, height: 3.8, color: 0x2a4a6a,
    xp: 240, gold: [155, 195], patterns: ["frost_lines", "teleport", "frost_nova", "spin", "frost_lines", "melee"] },
  // armorBreak: at enrage its defense crumbles and it gets much faster. arena: a hazard in its room during the fight.
  hierophant: { name: "The Ashen Hierophant", model: "boss_hierophant", hp: 720, atk: 19, def: 7, speed: 3.0, radius: 1.3, height: 3.8, color: 0x5a2a10,
    xp: 260, gold: [170, 210], patterns: ["volley", "teleport", "summon_imps", "nova", "meteor_rain"], arena: "ash_tide" },
  tyrant: { name: "Gorvash the Brood Tyrant", model: "boss_tyrant", hp: 880, atk: 21, def: 11, speed: 3.4, radius: 1.7, height: 3.0, color: 0x4a2a1a,
    xp: 270, gold: [180, 220], patterns: ["charge", "slam", "summon_spiders", "web", "slam"], armorBreak: true, arena: "rubble" },
  emberking: { name: "The Ember King", model: "boss_emberking", hp: 980, atk: 22, def: 10, speed: 4.0, radius: 1.5, height: 4.2, color: 0x6a2a0a,
    xp: 320, gold: [220, 280], patterns: ["breath", "teleport", "meteor_rain", "spin", "slam", "charge"], armorBreak: true, arena: "spike_walls" },
  // Secret: hit the trader three times. Never in the floor rotation.
  hoarder: { name: "Mordecai the Hoarder", model: "trader", hp: 900, atk: 20, def: 9, speed: 4.2, radius: 1.2, height: 3.4, color: 0x6a4a2a,
    xp: 300, gold: [400, 500], patterns: ["volley", "charge", "summon_imps", "nova", "teleport"], secret: true },
};

// One boss per normal floor, in this order (then it loops, stronger each time).
export const BOSS_ORDER = ["warden", "goblinking", "lichlord", "gaoler", "drake", "spiderqueen", "plaguemother", "fallen", "revenant", "colossus", "hierophant", "tyrant", "emberking"];

// Multiplier for enemy health/attack on a given floor.
export function scaleFor(floor) {
  // Gentle at first, then ramps up: by floor 10 enemies have ~4.7x health and ~3x attack.
  const f = floor - 1;
  return { hp: 1 + 0.28 * f + 0.016 * f * f, atk: 1 + 0.17 * f + 0.008 * f * f, xp: 1 + 0.15 * f, gold: 1 + 0.2 * f };
}

// Flat max-HP bonus for true floor bosses only (the BOSSES roster). scaleFor, the depth
// curve below, and curse health multipliers all stack on top of it. Enrage stays a
// fraction of max HP, so phase changes stay proportional. Mini-bosses, vault echoes,
// elites, and regular enemies do not use this.
export const BOSS_HP_MULT = 1.15;

// Floor bosses get a little tougher every floor on top of normal scaling: more health and
// damage, faster attack patterns, and they get enraged sooner.
export function bossDepth(floor) {
  const f = Math.max(0, floor - 1);
  return { hp: BOSS_HP_MULT * (1 + 0.03 * f), atk: 1 + 0.015 * f, pace: Math.max(0.7, 1 - 0.012 * f), enrageAt: Math.min(0.65, 0.5 + 0.006 * f) };
}

export function pickMob(rng, floor) {
  const pool = Object.entries(MOBS).filter(([, m]) => m.minFloor <= floor);
  const total = pool.reduce((s, [, m]) => s + m.weight, 0);
  let r = rng() * total;
  for (const [id, m] of pool) { r -= m.weight; if (r <= 0) return id; }
  return pool[0][0];
}
