// Elite enemies: a tougher regular enemy with one trait, shown with a colored glow and its name.
export const ELITE_AFFIXES = {
  vampiric: { name: "Vampiric", color: 0xff3a5a, desc: "heals when it hits you" },
  shielded: { name: "Shielded", color: 0x6ab4ff, desc: "a shield soaks damage until it breaks" },
  explosive: { name: "Explosive", color: 0xff8a2a, desc: "blows up when it dies" },
  swift: { name: "Swift", color: 0x9aff6a, desc: "fast and attacks quickly" },
};
export const ELITE_IDS = Object.keys(ELITE_AFFIXES);
export const ELITE_STATS = { hp: 2.2, atk: 1.25, xp: 2, gold: 1.5, embers: 3 };
export function eliteChance(floor) { return Math.min(0.2, 0.05 + floor * 0.01); }
