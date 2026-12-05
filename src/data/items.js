// Equipment: weapon, armor, accessory. Rarity decides how many stats roll and how strong they are.
export const RARITY = {
  common: { name: "Common", color: "#c9c2b6", stats: 1, power: 1.0, price: 1.0 },
  rare: { name: "Rare", color: "#4fa3ff", stats: 2, power: 1.35, price: 2.2 },
  epic: { name: "Epic", color: "#b35cff", stats: 3, power: 1.8, price: 4.5 },
  legendary: { name: "Legendary", color: "#ffae2b", stats: 4, power: 2.5, price: 9 },
};

export const SLOTS = { weapon: "Weapon", armor: "Armor", accessory: "Accessory" };

const NAMES = {
  weapon: { prefix: ["Rusted", "Tempered", "Ashen", "Runed", "Gravebound", "Ember", "Moonlit", "Vengeful"], base: ["Edge", "Blade", "Staff", "Bow", "Cleaver", "Daggers", "Fang"] },
  armor: { prefix: ["Patched", "Riveted", "Ashen", "Warded", "Bonecarved", "Cinder", "Hallowed", "Obsidian"], base: ["Mail", "Plate", "Robes", "Leathers", "Coat", "Cuirass"] },
  accessory: { prefix: ["Cracked", "Polished", "Ashen", "Whispering", "Blood", "Starlit", "Kingslayer's", "Ember"], base: ["Ring", "Amulet", "Charm", "Talisman", "Band", "Sigil"] },
};
const LEGENDARY_NAMES = {
  weapon: ["Dawnbreaker", "Oathkeeper", "The Last Ember", "Widowmaker", "Soulreaver"],
  armor: ["Aegis of the Fallen King", "Dragonhide of Vael", "Ironheart Bulwark", "Shroud of Ash"],
  accessory: ["Eye of the Abyss", "Crown Shard", "Heart of the Depths", "Phoenix Feather"],
};

// Stats each slot leans toward (first one is guaranteed).
const SLOT_STATS = {
  weapon: ["atk", "crit", "atk", "speed", "mp"],
  armor: ["def", "hp", "def", "hp", "speed"],
  accessory: ["crit", "mp", "hp", "speed", "atk", "def"],
};
const STAT_BASE = { atk: 2.2, def: 2.0, hp: 14, mp: 12, crit: 2.5, speed: 0.25 };
const STAT_GROWTH = { atk: 0.55, def: 0.5, hp: 4, mp: 3, crit: 0.4, speed: 0.04 };

let nextId = 1;

export function makeItem(rng, slot, rarity, floor) {
  const R = RARITY[rarity];
  const stats = {};
  const pool = [...SLOT_STATS[slot]];
  const picks = [pool[0]];
  while (picks.length < R.stats) {
    const s = pool[Math.floor(rng() * pool.length)];
    if (!picks.includes(s) || picks.length >= new Set(pool).size) picks.push(s);
  }
  for (const s of picks) {
    const v = (STAT_BASE[s] + STAT_GROWTH[s] * floor) * R.power * (0.85 + rng() * 0.3);
    stats[s] = round(s, (stats[s] || 0) + v);
  }
  const name = rarity === "legendary"
    ? pick(rng, LEGENDARY_NAMES[slot])
    : `${pick(rng, NAMES[slot].prefix)} ${pick(rng, NAMES[slot].base)}`;
  const value = Math.round((18 + floor * 7) * R.price);
  return { id: `i${Date.now().toString(36)}${nextId++}`, slot, rarity, name, stats, value, floor };
}

export function randomSlot(rng) {
  return pick(rng, ["weapon", "armor", "accessory"]);
}

// Trader stock: mostly common/rare gear for the current depth, sometimes an epic.
export function traderStock(rng, floor) {
  const items = [];
  for (let i = 0; i < 6; i++) {
    const r = rng();
    const rarity = r < 0.08 ? "epic" : r < 0.45 ? "rare" : "common";
    const it = makeItem(rng, i < 2 ? ["weapon", "armor", "accessory"][i % 3] : randomSlot(rng), rarity, floor);
    it.price = Math.round(it.value * 1.6);
    items.push(it);
  }
  return items;
}

export const POTIONS = {
  hp: { name: "Health Potion", price: 25, restore: 0.5, icon: "❤" },
  mp: { name: "MP Potion", price: 25, restore: 0.6, icon: "◆" },
};

export function sellPrice(item) { return Math.max(1, Math.round(item.value * 0.4)); }

export function statText(stats) {
  return Object.entries(stats).map(([k, v]) => `+${k === "crit" ? v + "%" : v} ${LABEL[k]}`).join("  ");
}
const LABEL = { atk: "ATK", def: "DEF", hp: "HP", mp: "MP", crit: "CRIT", speed: "SPD" };

function round(s, v) { return s === "speed" ? Math.round(v * 100) / 100 : s === "crit" ? Math.round(v * 10) / 10 : Math.round(v); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
