// Ascension: reach floor 25 to unlock the next level. Each level keeps every rule below it.
const KEY = "ashen-depths-ascension-v1";
export const ASCENSION_GOAL = 25;

export const ASCENSION_RULES = [
  { text: "Enemies slowly regenerate health when you stop hitting them.", mods: { enemyRegen: 0.02 } },
  { text: "Bosses have 25% more health.", mods: { bossHp: 1.25 } },
  { text: "Enemies move 10% faster.", mods: { enemySpeed: 1.1 } },
  { text: "The trader charges 50% more.", mods: { tradePrice: 1.5 } },
  { text: "Bosses enrage at 80% health.", mods: { enrageAt: 0.8 } },
  { text: "You start with no health potions.", mods: { noStartPotions: true } },
  { text: "Mini-bosses bring 2 extra guards.", mods: { extraGuards: 2 } },
  { text: "You take 15% more damage.", mods: { dmgTaken: 1.15 } },
  { text: "All healing is 25% weaker.", mods: { healMul: 0.75 } },
  { text: "Enemies have 25% more health and damage.", mods: { enemyHp: 1.25, enemyAtk: 1.25 } },
];
export const MAX_ASCENSION = ASCENSION_RULES.length;

// Combined rules for an ascension level (0 = off).
export function ascensionMods(level = 0) {
  const out = { enemyRegen: 0, bossHp: 1, enemySpeed: 1, tradePrice: 1, enrageAt: 0, noStartPotions: false, extraGuards: 0, dmgTaken: 1, healMul: 1, enemyHp: 1, enemyAtk: 1 };
  for (let i = 0; i < Math.min(level, MAX_ASCENSION); i++) {
    for (const [k, v] of Object.entries(ASCENSION_RULES[i].mods)) {
      if (typeof v === "boolean") out[k] = v;
      else if (k === "enemyRegen" || k === "enrageAt" || k === "extraGuards") out[k] = Math.max(out[k], v);
      else out[k] *= v;
    }
  }
  return out;
}

const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } },
};

// Highest ascension level the player may pick.
export function unlockedAscension(s = store) { return Math.min(s.get().unlocked || 0, MAX_ASCENSION); }

// Call on reaching the goal floor at `level`. Returns the newly unlocked level, or 0.
export function clearAscension(level, s = store) {
  const d = s.get(), next = Math.min(level + 1, MAX_ASCENSION);
  if ((d.unlocked || 0) >= next) return 0;
  d.unlocked = next; s.set(d);
  return next;
}
