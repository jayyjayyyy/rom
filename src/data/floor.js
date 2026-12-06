// Things that make each floor different: elite enemy traits, Ash Corruption, shrines and chests.

// Elite enemies: a tougher regular enemy with one trait. Shown with a colored glow and name.
export const ELITE_AFFIXES = {
  vampiric: { name: "Vampiric", color: 0xff3a5a, desc: "heals when it hits you" },
  shielded: { name: "Shielded", color: 0x6ab4ff, desc: "a shield soaks damage until it breaks" },
  explosive: { name: "Explosive", color: 0xff8a2a, desc: "blows up when it dies" },
  swift: { name: "Swift", color: 0x9aff6a, desc: "fast and attacks quickly" },
};
export const ELITE_STATS = { hp: 2.2, atk: 1.25, xp: 2, gold: 1.5, embers: 3 };
export function eliteChance(floor) { return Math.min(0.2, 0.05 + floor * 0.01); }

// Ash Corruption: every floor you go down without resting raises your ash level by 1.
// Every 2 levels adds a floor modifier (up to 3). Each one also adds +25% embers.
// Resting at a bonfire clears it.
export const ASH_MODS = {
  thick_ash: { name: "Thick Ash", desc: "you can't see as far" },
  ember_rot: { name: "Ember Rot", desc: "all healing is 40% weaker" },
  restless: { name: "Restless Dead", desc: "enemies move 15% faster" },
  hardened: { name: "Hardened", desc: "enemies have 20% more health" },
  volatile: { name: "Volatile", desc: "enemies may burst when they die" },
};
export function ashModCount(ash) { return Math.min(3, Math.floor(ash / 2)); }

// Shrines: one-time deals found in some rooms.
export const SHRINES = {
  blood: { name: "Blood Shrine", color: 0xd8202a, offer: "Give 20% of your max health for 1 skill point" },
  greed: { name: "Greed Shrine", color: 0xffc64a, offer: "Pay half your gold for a rare or better item" },
  ember: { name: "Ember Shrine", color: 0xff7a2a, offer: "Trade a health potion for embers" },
  wrath: { name: "Wrath Shrine", color: 0xb050ff, offer: "Call 2 elite enemies. Each drops an epic item" },
};
export const SHRINE_CHANCE = 0.45;

// Chests: 1-2 per floor. Some are mimics.
export function mimicChance(floor) { return floor <= 1 ? 0.1 : 0.25; }
