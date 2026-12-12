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

// Summon trait: armor and accessories can call a companion that fights beside you while equipped.
// It comes back a while after it dies. Stronger with higher rarity.
export const SUMMONS = {
  bonehound: { name: "Bone Hound", desc: "fast melee biter" },
  emberwisp: { name: "Ember Wisp", desc: "shoots fire from range" },
  sentinel: { name: "Stone Sentinel", desc: "tough; draws enemies to it" },
  gravemoth: { name: "Grave Moth", desc: "nibbles foes and slowly heals you" },
};
const SUMMON_CHANCE = { common: 0, rare: 0.12, epic: 0.25, legendary: 0.4 };
export const SUMMON_POWER = { common: 1, rare: 1, epic: 1.3, legendary: 1.7 };

// Gear sets: one weapon, one armor and one accessory. Wearing 2 or 3 pieces of the same set
// gives a bonus. Bonus mods use the same keys as shrine pacts (see shrines.js), plus
// reflect (share of damage taken sent back), mpCost (MP cost multiplier) and critBonus.
export const SETS = {
  ashen: {
    name: "Ashen Knight", color: "#ff8a3a",
    pieces: { weapon: "Ashen Knight's Greatsword", armor: "Ashen Knight's Plate", accessory: "Ashen Knight's Signet" },
    bonus: { 2: { text: "+20% defense", mods: { defMul: 1.2 } }, 3: { text: "Reflect 30% of damage taken back at the attacker", mods: { reflect: 0.3 } } },
  },
  seer: {
    name: "Ember Seer", color: "#ff5ad8",
    pieces: { weapon: "Ember Seer's Staff", armor: "Ember Seer's Vestments", accessory: "Ember Seer's Eye" },
    bonus: { 2: { text: "+25% max MP", mods: { mpMul: 1.25 } }, 3: { text: "Abilities cost 30% less MP", mods: { mpCost: 0.7 } } },
  },
  shadow: {
    name: "Shadowstep", color: "#9a7aff",
    pieces: { weapon: "Shadowstep Fangs", armor: "Shadowstep Wraps", accessory: "Shadowstep Ring" },
    bonus: { 2: { text: "+10% crit chance", mods: { crit: 10 } }, 3: { text: "Critical hits deal 50% more damage", mods: { critBonus: 0.5 } } },
  },
  grave: {
    name: "Gravewarden", color: "#7affb0",
    pieces: { weapon: "Gravewarden's Maul", armor: "Gravewarden's Shroud", accessory: "Gravewarden's Lantern" },
    bonus: { 2: { text: "+15% max health", mods: { hpMul: 1.15 } }, 3: { text: "Heal 5% of the damage you deal", mods: { drain: 0.05 } } },
  },
};
const SET_CHANCE = { common: 0, rare: 0.06, epic: 0.18, legendary: 0.25 };

// How many pieces of each set are equipped.
export function setCounts(equipment) {
  const n = {};
  for (const it of Object.values(equipment || {})) if (it?.set) n[it.set] = (n[it.set] || 0) + 1;
  return n;
}
// Mods from every active set bonus.
export function setMods(equipment) {
  const out = [];
  for (const [id, n] of Object.entries(setCounts(equipment))) {
    for (const k of [2, 3]) if (n >= k && SETS[id]?.bonus[k]) out.push(SETS[id].bonus[k].mods);
  }
  return out;
}
// "Ashen Knight set (2/3)" plus its bonus lines, marking the active ones.
export function setInfo(item, equipment) {
  const S = item?.set && SETS[item.set];
  if (!S) return null;
  const have = setCounts(equipment)[item.set] || 0;
  return { name: S.name, color: S.color, have, lines: [2, 3].map((k) => ({ need: k, text: S.bonus[k].text, on: have >= k })) };
}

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
  if (slot !== "weapon" && rng() < SUMMON_CHANCE[rarity]) {
    item.summon = pick(rng, Object.keys(SUMMONS));
    item.value = Math.round(value * 1.3);
  }
  if (rng() < SET_CHANCE[rarity]) {
    item.set = pick(rng, Object.keys(SETS));
    item.name = SETS[item.set].pieces[slot];
    item.value = Math.round(item.value * 1.25);
  }
  return item;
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
  return s ? `Summons: ${s.name} (${s.desc})` : "";
}

export function statText(stats) {
  return Object.entries(stats).map(([k, v]) => `+${k === "crit" ? v + "%" : v} ${LABEL[k]}`).join("  ");
}
const LABEL = { atk: "ATK", def: "DEF", hp: "HP", mp: "MP", crit: "CRIT", speed: "SPD" };

function round(s, v) { return s === "speed" ? Math.round(v * 100) / 100 : s === "crit" ? Math.round(v * 10) / 10 : Math.round(v); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
