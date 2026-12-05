// Enemy stats are for floor 1; they scale up each floor (see scaleFor).
// ai: melee | bomber | caster | boss
export const MOBS = {
  skeleton: { name: "Skeleton", hp: 34, atk: 7, def: 2, speed: 3.4, radius: 0.55, ai: "melee", range: 1.7, cd: 1.2, xp: 9, gold: [3, 6], color: 0xe6e0cf, height: 1.8, minFloor: 1, weight: 4 },
  goblin: { name: "Goblin", hp: 24, atk: 5, def: 1, speed: 4.8, radius: 0.45, ai: "melee", range: 1.4, cd: 0.8, xp: 8, gold: [4, 8], color: 0x5f9a3a, height: 1.2, minFloor: 1, weight: 4 },
  imp: { name: "Blast Imp", hp: 18, atk: 16, def: 0, speed: 4.4, radius: 0.45, ai: "bomber", range: 2.0, fuse: 0.8, blast: 2.8, xp: 10, gold: [3, 7], color: 0xd8401c, height: 1.0, minFloor: 1, weight: 2 },
  lich: { name: "Lich", hp: 42, atk: 9, def: 2, speed: 2.6, radius: 0.55, ai: "caster", range: 9, keep: 6.5, cd: 2.2, summonEvery: 9, xp: 15, gold: [6, 12], color: 0x5b3d8a, height: 2.0, minFloor: 2, weight: 2 },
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
    xp: 200, gold: [120, 160], patterns: ["slam", "charge", "melee", "slam"] },
  lichlord: { name: "Lich Lord Morvane", model: "boss_lichlord", hp: 560, atk: 16, def: 6, speed: 2.8, radius: 1.2, height: 3.6, color: 0x3a2266,
    xp: 200, gold: [120, 160], patterns: ["volley", "summon_skeletons", "nova", "volley"] },
  goblinking: { name: "Grukk the Goblin King", model: "boss_goblinking", hp: 620, atk: 16, def: 8, speed: 4.2, radius: 1.3, height: 3.4, color: 0x4f8a2a,
    xp: 200, gold: [130, 170], patterns: ["charge", "melee", "summon_goblins", "slam"] },
};

export const BOSS_ORDER = ["warden", "goblinking", "lichlord"];

// Multiplier for enemy health/attack on a given floor.
export function scaleFor(floor) {
  return { hp: 1 + 0.22 * (floor - 1), atk: 1 + 0.14 * (floor - 1), xp: 1 + 0.15 * (floor - 1), gold: 1 + 0.2 * (floor - 1) };
}

export function pickMob(rng, floor) {
  const pool = Object.entries(MOBS).filter(([, m]) => m.minFloor <= floor);
  const total = pool.reduce((s, [, m]) => s + m.weight, 0);
  let r = rng() * total;
  for (const [id, m] of pool) { r -= m.weight; if (r <= 0) return id; }
  return pool[0][0];
}
