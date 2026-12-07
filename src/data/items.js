// Equipment: weapon, armor, accessory. Rarity decides how many stats roll and how strong they are.
export const RARITY = {
  common: { name: "Common", color: "#c9c2b6", stats: 1, power: 1.0, price: 1.0 },
  rare: { name: "Rare", color: "#4fa3ff", stats: 2, power: 1.2, price: 2.2 },
  epic: { name: "Epic", color: "#b35cff", stats: 3, power: 1.5, price: 4.5 },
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

// Summon trait: armor and accessories can call a companion that fights beside you while equipped.
// It comes back a while after it dies. Stronger with higher rarity.
export const SUMMONS = {
  bonehound: { name: "Bone Hound", desc: "fast melee biter" },
  emberwisp: { name: "Ember Wisp", desc: "shoots fire from range" },
  sentinel: { name: "Stone Sentinel", desc: "tough; draws enemies to it" },
  gravemoth: { name: "Grave Moth", desc: "nibbles foes and slowly heals you" },
  frostsprite: { name: "Frost Sprite", desc: "shoots ice shards that slow enemies" },
  spectralblade: { name: "Spectral Blade", desc: "a floating sword that slashes fast" },
  miretoad: { name: "Mire Toad", desc: "spits poison that eats away at enemies" },
  // Legendary summons: rarer (LEGENDARY_SUMMON_CHANCE) and much stronger.
  dragon: { name: "Ember Dragon", desc: "breathes fire over groups of enemies", legendary: true },
  cerberus: { name: "Cerberus", desc: "three heads bite three enemies at once", legendary: true },
  kingcobra: { name: "King Cobra", desc: "venom spit and a stunning bite", legendary: true },
};
const COMMON_SUMMONS = Object.keys(SUMMONS).filter((k) => !SUMMONS[k].legendary);
const LEGENDARY_SUMMONS = Object.keys(SUMMONS).filter((k) => SUMMONS[k].legendary);
// Any item, weapons included, has this chance to carry a summon.
const SUMMON_CHANCE = { common: 0.2, rare: 0.2, epic: 0.2, legendary: 0.2 };
// Epic weapons, armor and accessories only: 4% chance of a legendary summon (dragon, Cerberus, king cobra).
export const LEGENDARY_SUMMON_CHANCE = 0.04;
export const SUMMON_POWER = { common: 1, rare: 1, epic: 1.3, legendary: 1.7 };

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
  let value = Math.round((18 + floor * 7) * R.price);
  const item = { id: `i${Date.now().toString(36)}${nextId++}`, slot, rarity, name, stats, value, floor };
  if (rarity === "epic" && rng() < LEGENDARY_SUMMON_CHANCE) {
    item.summon = pick(rng, LEGENDARY_SUMMONS);
    item.value = Math.round(value * 2);
  } else if (rng() < SUMMON_CHANCE[rarity]) {
    item.summon = pick(rng, COMMON_SUMMONS);
    item.value = Math.round(value * 1.3);
  }
  return item;
}

// ---------------- Loot by depth ----------------
// Rarity odds for each kind of drop, shallow (floor 1) and deep (floor 25 and below).
// Floors in between blend the two, so every floor down is a little richer than the last.
const LOOT_TABLES = {
  mob:   { shallow: { common: 70, rare: 26, epic: 3.5, legendary: 0.5 }, deep: { common: 22, rare: 44, epic: 26, legendary: 8 } },
  chest: { shallow: { common: 15, rare: 60, epic: 21, legendary: 4 },    deep: { common: 0, rare: 22, epic: 50, legendary: 28 } },
  mini:  { shallow: { common: 0, rare: 75, epic: 22, legendary: 3 },     deep: { common: 0, rare: 25, epic: 52, legendary: 23 } },
  boss:  { shallow: { common: 0, rare: 50, epic: 40, legendary: 10 },    deep: { common: 0, rare: 8, epic: 52, legendary: 40 } },
};
export const DEEPEST_LOOT_FLOOR = 25;

// How far along the shallow → deep blend a floor is (0 to 1).
export function lootDepth(floor) { return Math.max(0, Math.min(1, (floor - 1) / (DEEPEST_LOOT_FLOOR - 1))); }

export function rarityOdds(floor, source = "mob") {
  const t = LOOT_TABLES[source] || LOOT_TABLES.mob, k = lootDepth(floor), out = {};
  for (const r of Object.keys(RARITY)) out[r] = t.shallow[r] + (t.deep[r] - t.shallow[r]) * k;
  return out;
}

export function rollRarity(rng, floor, source = "mob") {
  const odds = rarityOdds(floor, source);
  let roll = rng() * Object.values(odds).reduce((a, b) => a + b, 0);
  for (const [r, w] of Object.entries(odds)) { roll -= w; if (roll <= 0) return r; }
  return "rare";
}

// A random item for this depth. Deeper down, gear sometimes comes already reforged (+1 to +5).
export function makeLoot(rng, floor, source = "mob", rarity = rollRarity(rng, floor, source)) {
  const item = makeItem(rng, randomSlot(rng), rarity, floor);
  const forgedChance = rarity === "common" ? 0 : Math.min(0.45, (floor - 3) * 0.03 + (source === "mob" ? 0 : 0.1));
  if (floor >= 4 && rng() < forgedChance) {
    const plus = 1 + Math.floor(rng() * Math.min(5, 1 + Math.floor(floor / 6)));
    for (let i = 0; i < plus; i++) upgradeItem(item);
  }
  return item;
}

// Chance a regular enemy drops gear at all.
export function mobDropChance(floor) { return Math.min(0.16, 0.05 + floor * 0.004); }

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

// ---------------- Ember upgrades ----------------
// Embers drop from enemies and are spent at the trader to reforge gear, one level at a time.
// Each level adds 8% to the item's original stats. The price climbs steeply with the item's
// current level, its rarity and how deep it was found, so a +10 legendary is a real goal.
export const MAX_UPGRADE = 10;
const UPGRADE_STEP = 0.08;
const UPGRADE_RARITY = { common: 1, rare: 1.4, epic: 2, legendary: 3 };

export function upgradeLevel(item) { return item?.plus || 0; }

export function upgradeCost(item) {
  const lv = upgradeLevel(item);
  if (lv >= MAX_UPGRADE) return null;
  const base = 25 + (item.floor || 1) * 4;
  return Math.round(base * UPGRADE_RARITY[item.rarity] * Math.pow(lv + 1, 1.5));
}

// Raises the item one level. Returns false if it's maxed.
export function upgradeItem(item) {
  if (upgradeLevel(item) >= MAX_UPGRADE) return false;
  item.base ||= { ...item.stats };
  item.plus = upgradeLevel(item) + 1;
  item.stats = scaledStats(item.base, item.plus);
  item.value = Math.round(item.value * 1.1);
  return true;
}

// The stats the item will have after one more upgrade (for the preview).
export function nextUpgradeStats(item) {
  return scaledStats(item.base || item.stats, upgradeLevel(item) + 1);
}

function scaledStats(base, plus) {
  const out = {};
  for (const [k, v] of Object.entries(base)) out[k] = round(k, v * (1 + UPGRADE_STEP * plus));
  return out;
}

export function itemName(item) { return item.plus ? `${item.name} +${item.plus}` : item.name; }

// Extra line for a summon item, e.g. "Summons: Bone Hound (fast melee biter)".
export function traitText(item) {
  const s = item?.summon && SUMMONS[item.summon];
  return s ? `Summons${s.legendary ? " (legendary)" : ""}: ${s.name} (${s.desc})` : "";
}

export function statText(stats) {
  return Object.entries(stats).map(([k, v]) => `+${k === "crit" ? v + "%" : v} ${LABEL[k]}`).join("  ");
}
const LABEL = { atk: "ATK", def: "DEF", hp: "HP", mp: "MP", crit: "CRIT", speed: "SPD" };

function round(s, v) { return s === "speed" ? Math.round(v * 100) / 100 : s === "crit" ? Math.round(v * 10) / 10 : Math.round(v); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
