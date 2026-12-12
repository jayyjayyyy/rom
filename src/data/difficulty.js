// Difficulty modes. Picked on the hero screen and stored on the character.
// Normal is already tougher than the original tuning; Hard and Nightmare stack on top.
//
// enemyHp / enemyAtk: multipliers on top of the per-floor scaling.
// enemySpeed: mob move speed. tempo: how fast enemy attack cooldowns tick (1.25 = 25% more attacks).
// extraMobs: added to every normal room (and to the room cap).
// regenDelay / regenRate: seconds out of combat before health regen starts, and share of max health per second.
// levelUpHeal: share of max health/MP restored on level-up (1 = full refill).
// potionMul: multiplier on potion strength. potionPrice: multiplier on trader potion prices.
// enrageAt: boss health share where it enrages. enrageTempo: how much faster an enraged boss acts.
// bossPotion: free health potion for killing a boss. startPotions: health potions at the start of a run.
// reward: multiplier on XP and gold, so harder modes still feel worth it.
export const DIFFICULTIES = {
  normal: {
    name: "Normal", desc: "The intended challenge. Enemies hit harder and you no longer fully heal on level-up.",
    enemyHp: 1.2, enemyAtk: 1.25, enemySpeed: 1.0, tempo: 1.1, extraMobs: 0,
    regenDelay: 8, regenRate: 0.003, levelUpHeal: 0.35, potionMul: 0.8, potionPrice: 1,
    enrageAt: 0.5, enrageTempo: 0.65, bossPotion: true, startPotions: 2, reward: 1,
  },
  hard: {
    name: "Hard", desc: "Faster, deadlier enemies, bigger packs, weak regen. Bosses enrage at 60%.",
    enemyHp: 1.5, enemyAtk: 1.55, enemySpeed: 1.08, tempo: 1.25, extraMobs: 1,
    regenDelay: 10, regenRate: 0.0015, levelUpHeal: 0.15, potionMul: 0.7, potionPrice: 1.4,
    enrageAt: 0.6, enrageTempo: 0.6, bossPotion: true, startPotions: 1, reward: 1.25,
  },
  nightmare: {
    name: "Nightmare", desc: "No regen, no healing on level-up, no free potions. Bosses enrage at 70%. Good luck.",
    enemyHp: 1.9, enemyAtk: 1.9, enemySpeed: 1.15, tempo: 1.4, extraMobs: 2,
    regenDelay: Infinity, regenRate: 0, levelUpHeal: 0, potionMul: 0.6, potionPrice: 1.8,
    enrageAt: 0.7, enrageTempo: 0.55, bossPotion: false, startPotions: 1, reward: 1.5,
  },
};

export const DIFFICULTY_ORDER = ["normal", "hard", "nightmare"];

export function difficulty(id) { return DIFFICULTIES[id] || DIFFICULTIES.normal; }
