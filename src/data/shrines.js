// Shrines offer a deal: a power for a price. Accepted deals ("pacts") last until you next
// rest at a bonfire. Each shrine can be used once.
//
// mods (all optional; multipliers stack by multiplying, flat values by adding):
//   hpMul, mpMul, atkMul, defMul, speedMul, crit   – stat changes
//   emberMul, goldMul, potionMul, dmgTaken, cdMul   – game changes
//   drain (share of damage dealt healed back), noRegen (no out-of-combat regen)
export const SHRINES = {
  blood: { name: "Shrine of Blood", icon: "🩸", deal: "Lose 20% max health. Deal 30% more damage.", mods: { hpMul: 0.8, atkMul: 1.3 } },
  glass: { name: "Glass Idol", icon: "◇", deal: "+25% crit chance. Your defense is halved.", mods: { crit: 25, defMul: 0.5 } },
  tithe: { name: "Ember Tithe", icon: "✹", deal: "Enemies drop twice the embers. You take 20% more damage.", mods: { emberMul: 2, dmgTaken: 1.2 } },
  iron: { name: "Iron Vow", icon: "⛨", deal: "+50% defense. You move 15% slower.", mods: { defMul: 1.5, speedMul: 0.85 } },
  hunger: { name: "Hungering Altar", icon: "☠", deal: "Heal 4% of the damage you deal. No health regen.", mods: { drain: 0.04, noRegen: true } },
  greed: { name: "Altar of Greed", icon: "●", deal: "+75% gold from enemies. Potions heal 35% less.", mods: { goldMul: 1.75, potionMul: 0.65 } },
  haste: { name: "Quickened Idol", icon: "⌛", deal: "Abilities recharge 25% faster. Max MP is cut by 30%.", mods: { cdMul: 0.75, mpMul: 0.7 } },
};

// One-time offerings: pay something now for something now. `need` explains why you can't
// (checked in the game), `deal` is what's offered.
export const OFFERINGS = {
  bloodgift: { name: "Blood Shrine", icon: "🩸", deal: "Give 20% of your max health for 1 skill point." },
  greedgift: { name: "Greed Shrine", icon: "●", deal: "Pay half your gold for a rare or better item." },
  embergift: { name: "Ember Shrine", icon: "✹", deal: "Trade a health potion for a pile of embers." },
  wrathgift: { name: "Wrath Shrine", icon: "⚔", deal: "Call 2 elite enemies. Each drops an epic item." },
};

export const SHRINE_ORDER = [...Object.keys(SHRINES), ...Object.keys(OFFERINGS)];
export function shrineDef(id) { return SHRINES[id] || OFFERINGS[id]; }
