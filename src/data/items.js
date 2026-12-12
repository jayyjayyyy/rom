// Equipment: weapon, armor, accessory. Rarity decides how many stats roll and how strong they are.
export const RARITY = {
  common: { name: "Common", color: "#c9c2b6", stats: 1, power: 1.0, price: 1.0 },
  rare: { name: "Rare", color: "#4fa3ff", stats: 2, power: 1.2, price: 2.2 },
  epic: { name: "Epic", color: "#b35cff", stats: 3, power: 1.5, price: 4.5 },
  legendary: { name: "Legendary", color: "#ffae2b", stats: 4, power: 2.5, price: 9 },
  // Only the Mythic weapon (see makeMythic). Never rolled from loot tables.
  mythic: { name: "Mythic", color: "#ff3d6e", stats: 5, power: 4, price: 14 },
};

export const SLOTS = { weapon: "Weapon", armor: "Armor", accessory: "Accessory" };

const NAMES = {
  weapon: { prefix: ["Rusted", "Tempered", "Ashen", "Runed", "Gravebound", "Ember", "Moonlit", "Vengeful"] },
  armor: { prefix: ["Patched", "Riveted", "Ashen", "Warded", "Bonecarved", "Cinder", "Hallowed", "Obsidian"] },
  accessory: { prefix: ["Cracked", "Polished", "Ashen", "Whispering", "Blood", "Starlit", "Kingslayer's", "Ember"], base: ["Ring", "Amulet", "Charm", "Talisman", "Band", "Sigil"] },
};

// Weapon and armor types. Each class can only equip its own (accessories fit everyone).
export const GEAR_TYPES = {
  katana: "Katana", odachi: "Odachi", naginata: "Naginata",
  staff: "Staff", wand: "Wand", orb: "Orb", tome: "Tome",
  greatsword: "Greatsword", longsword: "Longsword", warhammer: "Warhammer", mace: "Mace",
  bow: "Bow", longbow: "Longbow", crossbow: "Crossbow",
  daggers: "Daggers", knives: "Throwing Knives", scepter: "Jester's Scepter",
  runeblade: "Runeblade", scythe: "Scythe", cleaver: "Cleaver",
  twinblades: "Twin Blades", hatchets: "Hatchets", huntingknife: "Hunting Knife",
  lamellar: "Lamellar", mail: "Mail", plate: "Plate", cuirass: "Cuirass",
  robes: "Robes", vestments: "Vestments", cloak: "Cloak",
  leathers: "Leathers", coat: "Coat", jerkin: "Jerkin", hide: "Hide Armor", motley: "Motley",
  wakizashi: "Wakizashi", tachi: "Tachi", yari: "Yari", domaru: "Do-maru", haori: "Haori", kusari: "Kusari Mail",
  rod: "Rod", grimoire: "Grimoire", crystal: "Focus Crystal", mantle: "Mantle", gown: "Spellwoven Gown", shroud: "Shroud",
  halberd: "Halberd", flail: "Flail", bastardsword: "Bastard Sword", brigandine: "Brigandine", fullplate: "Full Plate", scalemail: "Scale Mail",
  shortbow: "Shortbow", recurve: "Recurve Bow", composite: "Composite Bow", studded: "Studded Leather", gambeson: "Gambeson", duster: "Duster",
  clubs: "Juggling Clubs", warfans: "War Fans", stiletto: "Stiletto", harlequin: "Harlequin Suit", doublet: "Doublet", patchwork: "Patchwork Vest",
  boneaxe: "Bone Axe", morningstar: "Morningstar", glaive: "Glaive", boneplate: "Bone Plate", dreadplate: "Dread Plate", gravemail: "Grave Mail",
  sickles: "Twin Sickles", spear: "Hunting Spear", machete: "Machete", furcloak: "Fur Cloak", scout: "Scout Leathers", bark: "Barkskin Armor",
};
export const CLASS_GEAR = {
  samurai: { weapon: ["katana", "odachi", "naginata", "wakizashi", "tachi", "yari"], armor: ["lamellar", "mail", "leathers", "domaru", "haori", "kusari"] },
  mage: { weapon: ["staff", "wand", "orb", "tome", "rod", "grimoire", "crystal"], armor: ["robes", "vestments", "cloak", "mantle", "gown", "shroud"] },
  knight: { weapon: ["greatsword", "longsword", "warhammer", "mace", "halberd", "flail", "bastardsword"], armor: ["plate", "mail", "cuirass", "brigandine", "fullplate", "scalemail"] },
  archer: { weapon: ["bow", "longbow", "crossbow", "shortbow", "recurve", "composite"], armor: ["leathers", "coat", "jerkin", "studded", "gambeson", "duster"] },
  jester: { weapon: ["daggers", "knives", "scepter", "clubs", "warfans", "stiletto"], armor: ["motley", "leathers", "coat", "harlequin", "doublet", "patchwork"] },
  deathknight: { weapon: ["runeblade", "greatsword", "scythe", "cleaver", "boneaxe", "morningstar", "glaive"], armor: ["plate", "mail", "cuirass", "boneplate", "dreadplate", "gravemail"] },
  ranger: { weapon: ["twinblades", "hatchets", "huntingknife", "sickles", "spear", "machete"], armor: ["leathers", "hide", "jerkin", "furcloak", "scout", "bark"] },
};
const ALL_TYPES = { weapon: [...new Set(Object.values(CLASS_GEAR).flatMap((c) => c.weapon))], armor: [...new Set(Object.values(CLASS_GEAR).flatMap((c) => c.armor))] };
// Items from before types existed: work the type out from the name.
const OLD_NAMES = { Edge: "longsword", Blade: "longsword", Staff: "staff", Bow: "bow", Cleaver: "cleaver", Daggers: "daggers", Fang: "daggers", Mail: "mail", Plate: "plate", Robes: "robes", Leathers: "leathers", Coat: "coat", Cuirass: "cuirass" };

export function itemType(item) {
  if (!item || item.slot === "accessory") return null;
  if (item.type) return item.type;
  const last = (item.name || "").split(" ").pop();
  return OLD_NAMES[last] || null;
}
// Can this class equip the item? Accessories, and old legendaries with no known type, fit anyone.
export function canEquip(classId, item) {
  const t = itemType(item), allowed = CLASS_GEAR[classId]?.[item?.slot];
  return !t || !allowed || allowed.includes(t);
}
// What kind of item it is, e.g. "Staff", "Plate", "Accessory".
export function gearLabel(item) {
  const t = itemType(item);
  return t ? GEAR_TYPES[t] : item.slot === "accessory" ? "Accessory" : item.slot === "weapon" ? "Weapon" : "Armor";
}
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

// Gear sets: one weapon, one armor and one accessory. Wearing 2 or 3 pieces of the same set
// gives a bonus. Bonus mods use the same keys as shrine pacts (see shrines.js), plus
// reflect (share of damage taken sent back), mpCost (MP cost multiplier) and critBonus.
export const SETS = {
  ashen: {
    owner: "Ashen Knight's", name: "Ashen Knight", color: "#ff8a3a",
    pieces: { weapon: "Ashen Knight's Greatsword", armor: "Ashen Knight's Plate", accessory: "Ashen Knight's Signet" },
    bonus: { 2: { text: "+20% defense", mods: { defMul: 1.2 } }, 3: { text: "Reflect 30% of damage taken back at the attacker", mods: { reflect: 0.3 } } },
  },
  seer: {
    owner: "Ember Seer's", name: "Ember Seer", color: "#ff5ad8",
    pieces: { weapon: "Ember Seer's Staff", armor: "Ember Seer's Vestments", accessory: "Ember Seer's Eye" },
    bonus: { 2: { text: "+25% max MP", mods: { mpMul: 1.25 } }, 3: { text: "Abilities cost 30% less MP", mods: { mpCost: 0.7 } } },
  },
  shadow: {
    owner: "Shadowstep", name: "Shadowstep", color: "#9a7aff",
    pieces: { weapon: "Shadowstep Fangs", armor: "Shadowstep Wraps", accessory: "Shadowstep Ring" },
    bonus: { 2: { text: "+10% crit chance", mods: { crit: 10 } }, 3: { text: "Critical hits deal 50% more damage", mods: { critBonus: 0.5 } } },
  },
  grave: {
    owner: "Gravewarden's", name: "Gravewarden", color: "#7affb0",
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

// classId: make a weapon/armor type that class can use (any class if left out).
export function makeItem(rng, slot, rarity, floor, classId = null) {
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
  const type = slot === "accessory" ? null : pick(rng, CLASS_GEAR[classId]?.[slot] || ALL_TYPES[slot]);
  const name = rarity === "legendary"
    ? pick(rng, LEGENDARY_NAMES[slot])
    : `${pick(rng, NAMES[slot].prefix)} ${type ? GEAR_TYPES[type] : pick(rng, NAMES[slot].base)}`;
  let value = Math.round((18 + floor * 7) * R.price);
  const item = { id: `i${Date.now().toString(36)}${nextId++}`, slot, rarity, name, stats, value, floor };
  if (type) item.type = type;
  if (rarity === "epic" && rng() < LEGENDARY_SUMMON_CHANCE) {
    item.summon = pick(rng, LEGENDARY_SUMMONS);
    item.value = Math.round(value * 2);
  } else if (rng() < SUMMON_CHANCE[rarity]) {
    item.summon = pick(rng, COMMON_SUMMONS);
    item.value = Math.round(value * 1.3);
  }
  if (rng() < SET_CHANCE[rarity]) {
    item.set = pick(rng, Object.keys(SETS));
    // Keep the item's class-specific type in its name (e.g. "Ember Seer's Staff").
    item.name = type ? `${SETS[item.set].owner} ${GEAR_TYPES[type]}` : SETS[item.set].pieces[slot];
    item.value = Math.round(item.value * 1.25);
  }
  return item;
}

// ---------------- Loot by depth ----------------
// Rarity odds for each kind of drop, shallow (floor 1) and deep (floor 25 and below).
// Floors in between blend the two, so every floor down is a little richer than the last.
// Legendary is 75% of the previous weight. The removed weight was added to epic, so a
// drop is still just as likely and only the top tier is thinner. Common and rare are unchanged.
// Previous legendary — mob 0.5/8, chest 4/28, mini 3/23, boss 10/40 (shallow/deep).
const LOOT_TABLES = {
  mob:   { shallow: { common: 70, rare: 26, epic: 3.625, legendary: 0.375 }, deep: { common: 22, rare: 44, epic: 28, legendary: 6 } },
  chest: { shallow: { common: 15, rare: 60, epic: 22, legendary: 3 },        deep: { common: 0, rare: 22, epic: 57, legendary: 21 } },
  mini:  { shallow: { common: 0, rare: 75, epic: 22.75, legendary: 2.25 },   deep: { common: 0, rare: 25, epic: 57.75, legendary: 17.25 } },
  boss:  { shallow: { common: 0, rare: 50, epic: 42.5, legendary: 7.5 },     deep: { common: 0, rare: 8, epic: 62, legendary: 30 } },
};
export const DEEPEST_LOOT_FLOOR = 25;

// How far along the shallow → deep blend a floor is (0 to 1).
export function lootDepth(floor) { return Math.max(0, Math.min(1, (floor - 1) / (DEEPEST_LOOT_FLOOR - 1))); }

export function rarityOdds(floor, source = "mob") {
  const t = LOOT_TABLES[source] || LOOT_TABLES.mob, k = lootDepth(floor), out = {};
  for (const r of Object.keys(RARITY)) out[r] = (t.shallow[r] || 0) + ((t.deep[r] || 0) - (t.shallow[r] || 0)) * k;
  return out;
}

export function rollRarity(rng, floor, source = "mob") {
  const odds = rarityOdds(floor, source);
  let roll = rng() * Object.values(odds).reduce((a, b) => a + b, 0);
  for (const [r, w] of Object.entries(odds)) { roll -= w; if (roll <= 0) return r; }
  return "rare";
}

// A random item for this depth. Deeper down, gear sometimes comes already reforged (+1 to +5).
export function makeLoot(rng, floor, source = "mob", rarity = rollRarity(rng, floor, source), classId = null) {
  const item = makeItem(rng, randomSlot(rng), rarity, floor, classId);
  const forgedChance = rarity === "common" ? 0 : Math.min(0.45, (floor - 3) * 0.03 + (source === "mob" ? 0 : 0.1));
  if (floor >= 4 && rng() < forgedChance) {
    const plus = 1 + Math.floor(rng() * Math.min(5, 1 + Math.floor(floor / 6)));
    for (let i = 0; i < plus; i++) upgradeItem(item);
  }
  return item;
}

// Overall loot rate: every chance-based gear drop (regular enemies and the bonus mythic/epic
// rolls) is multiplied by this. 0.97 = 3% less loot than before.
export const LOOT_RATE = 0.97;

// Chance a regular enemy drops gear at all.
export function mobDropChance(floor) { return Math.min(0.16, 0.05 + floor * 0.004) * LOOT_RATE; }

export function randomSlot(rng) {
  return pick(rng, ["weapon", "armor", "accessory"]);
}

// Trader stock: mostly common/rare gear for the current depth, sometimes an epic.
export function traderStock(rng, floor, classId = null) {
  const items = [];
  for (let i = 0; i < 6; i++) {
    const r = rng();
    const rarity = r < 0.08 ? "epic" : r < 0.45 ? "rare" : "common";
    const it = makeItem(rng, i < 2 ? ["weapon", "armor", "accessory"][i % 3] : randomSlot(rng), rarity, floor, classId);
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

// ---------------- Mythic weapon ----------------
// One weapon any class can use. Its stats swing wildly: three huge boosts and two
// painful drawbacks, and they reroll every time you go down a floor ("surge").
// It can't be reforged, but the trader buys it for embers instead of gold.
const MYTHIC_NAMES = ["Chaosbringer", "Fate's Coinflip", "The Madcap Relic", "Worldsplitter", "Gambler's Ruin"];
const NEG_BASE = { atk: [2, 0.4], def: [3, 0.3], hp: [18, 4], mp: [15, 2], crit: [4, 0.2], speed: [0.35, 0.02] };

// attunedTo (a class id): a Sanctum mythic, whose stats always lean into that class's strengths.
export function makeMythic(rng, floor, attunedTo = null) {
  const item = { id: `i${Date.now().toString(36)}${nextId++}`, slot: "weapon", rarity: "mythic", mythic: true, name: pick(rng, MYTHIC_NAMES), stats: {}, value: 0, floor };
  if (attunedTo && CLASS_STRENGTHS[attunedTo]) { item.attuned = attunedTo; item.name = `Attuned ${item.name}`; }
  rollMythic(item, rng, floor);
  return item;
}

// What each class leans on, most important first. Attuned mythics roll these up.
export const CLASS_STRENGTHS = {
  samurai: ["crit", "speed", "hp"], mage: ["mp", "crit", "def"], knight: ["def", "hp", "crit"], archer: ["crit", "mp", "def"],
  jester: ["crit", "speed", "hp"], deathknight: ["hp", "def", "crit"], ranger: ["speed", "hp", "def"],
};

// New wild stats for a mythic at this depth.
export function rollMythic(item, rng, floor = item.floor || 1) {
  if (item.attuned && CLASS_STRENGTHS[item.attuned]) return rollAttuned(item, rng, floor);
  const keys = ["atk", "def", "hp", "mp", "crit", "speed"];
  for (let i = keys.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [keys[i], keys[j]] = [keys[j], keys[i]]; }
  // Attack is always one of the ups: it's a weapon.
  keys.splice(keys.indexOf("atk"), 1); keys.unshift("atk");
  const stats = {};
  for (const k of keys.slice(0, 3)) stats[k] = round(k, (STAT_BASE[k] + STAT_GROWTH[k] * floor) * RARITY.mythic.power * (0.7 + rng() * 1.5));
  for (const k of keys.slice(3, 5)) { const [b, g] = NEG_BASE[k]; stats[k] = -round(k, (b + g * floor) * (0.7 + rng() * 0.8)); }
  item.stats = stats;
  item.floor = Math.max(item.floor || 1, floor);
  return item;
}

// Attuned (Sanctum) mythic: attack plus all three of the class's strengths go up (the first one
// most), and only one stat the class doesn't lean on takes a small hit. Still surges every floor.
function rollAttuned(item, rng, floor) {
  const strong = CLASS_STRENGTHS[item.attuned], up = ["atk", ...strong];
  const weak = ["atk", "def", "hp", "mp", "crit", "speed"].filter((k) => !up.includes(k));
  const stats = {};
  up.forEach((k, i) => { stats[k] = round(k, (STAT_BASE[k] + STAT_GROWTH[k] * floor) * RARITY.mythic.power * (i === 1 ? 1.25 : 1) * (1.0 + rng() * 0.8)); });
  const k = weak[Math.floor(rng() * weak.length)], [b, g] = NEG_BASE[k];
  stats[k] = -round(k, (b + g * floor) * (0.4 + rng() * 0.4));
  item.stats = stats;
  item.floor = Math.max(item.floor || 1, floor);
  return item;
}

// What the trader pays (in embers) for a mythic.
export function mythicEmbers(item) { return Math.round(300 + (item.floor || 1) * 40); }

// Old bonus-drop rate (mythic or nothing) for floor bosses, golden enemies and Ash Hunters.
function bonusDropChance(source, floor) {
  if (source === "boss") return Math.min(0.12, 0.03 + floor * 0.003) * LOOT_RATE;
  if (source === "golden") return 0.05 * LOOT_RATE;
  if (source === "hunter") return 0.08 * LOOT_RATE;
  return 0;
}

// Chance the bonus drop is a mythic: 75% of the old rate. The freed quarter is an epic
// (see rollBonusRarity), so a bonus item still drops just as often.
export function mythicChance(source, floor) { return bonusDropChance(source, floor) * 0.75; }

// One roll for that bonus item: "mythic", "epic" (the cut share), or null.
export function rollBonusRarity(rng, source, floor) {
  const full = bonusDropChance(source, floor);
  const roll = rng();
  if (roll < full * 0.75) return "mythic";
  if (roll < full) return "epic";
  return null;
}

// When a golden enemy drops gear, chance it is legendary. The rest of that gear is epic.
// 75% of the previous 30%; the freed share stays epic. (The kill is still 50% gear / 50% skill points.)
export const GOLDEN_LEGENDARY_CHANCE = 0.3 * 0.75;

// Each Ashmonger offer: chance it is legendary. The rest is epic.
// 75% of the previous 35%; the freed share stays epic.
export const SHADY_LEGENDARY_CHANCE = 0.35 * 0.75;

// ---------------- Ember upgrades ----------------
// Embers drop from enemies and are spent at the trader to reforge gear, one level at a time.
// Each level adds 8% to the item's original stats. The price climbs steeply with the item's
// current level, its rarity and how deep it was found, so a +10 legendary is a real goal.
export const MAX_UPGRADE = 10;
const UPGRADE_STEP = 0.08;
const UPGRADE_RARITY = { common: 1, rare: 1.4, epic: 2, legendary: 3 };

export function upgradeLevel(item) { return item?.plus || 0; }

export function upgradeCost(item) {
  if (item?.mythic) return null; // mythics can't be reforged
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

// Reforging can fail, more often the higher the item already is: 5% going to +1,
// rising 4% per level (41% going from +9 to +10). A failed reforge leaves the item
// as it was and gives back 30% of the embers.
export const REFORGE_REFUND = 0.3;
export function reforgeFailChance(item) { return Math.min(0.45, 0.05 + 0.04 * upgradeLevel(item)); }

// Pays for one reforge attempt from char.embers. Returns { ok, cost, refund } or null if it can't be tried.
export function tryReforge(char, item, rng = Math.random) {
  const cost = upgradeCost(item);
  if (cost === null || (char.embers || 0) < cost) return null;
  char.embers -= cost;
  if (rng() < reforgeFailChance(item)) {
    const refund = Math.round(cost * REFORGE_REFUND);
    char.embers += refund;
    return { ok: false, cost, refund };
  }
  upgradeItem(item);
  return { ok: true, cost, refund: 0 };
}

// ---------------- Ascending to the next tier ----------------
// Gear at +5 or higher can be reforged up a rarity tier: common → rare → epic → legendary.
// It keeps everything it gained (its current stats become the new base, scaled up to the new
// rarity), gains one extra stat, and its reforge level starts again at +0 so it can climb again.
// Like a reforge it can fail (same odds as its next reforge) and refunds 30% when it does.
export const ASCEND_AT = 5;
const TIER_ORDER = ["common", "rare", "epic", "legendary"];

export function nextRarity(item) {
  const i = TIER_ORDER.indexOf(item?.rarity);
  return i >= 0 && i < TIER_ORDER.length - 1 ? TIER_ORDER[i + 1] : null;
}

export function canAscend(item) { return !!item && !item.mythic && !item.sig && !!nextRarity(item) && upgradeLevel(item) >= ASCEND_AT; }

export function ascendCost(item) {
  const next = nextRarity(item);
  if (!next) return null;
  return Math.round((25 + (item.floor || 1) * 4) * UPGRADE_RARITY[next] * 14);
}

// The stats the item would have after ascending (the extra stat is the first missing one its slot favours).
export function ascendStats(item) {
  const next = nextRarity(item);
  if (!next) return null;
  const k = RARITY[next].power / RARITY[item.rarity].power, out = {};
  for (const [s, v] of Object.entries(item.stats)) out[s] = round(s, v * k);
  const extra = [...SLOT_STATS[item.slot], "hp", "def", "crit", "mp", "atk", "speed"].find((s) => !(s in out));
  if (extra) out[extra] = round(extra, (STAT_BASE[extra] + STAT_GROWTH[extra] * (item.floor || 1)) * RARITY[next].power);
  return out;
}

export function ascendItem(item) {
  if (!canAscend(item)) return false;
  const next = nextRarity(item);
  item.stats = ascendStats(item);
  item.value = Math.round(item.value * RARITY[next].price / RARITY[item.rarity].price);
  item.rarity = next;
  item.base = { ...item.stats };
  item.plus = 0;
  item.ascended = (item.ascended || 0) + 1;
  return true;
}

// Pays for one ascension attempt from char.embers. Returns { ok, cost, refund } or null if it can't be tried.
export function tryAscend(char, item, rng = Math.random) {
  if (!canAscend(item)) return null;
  const cost = ascendCost(item);
  if ((char.embers || 0) < cost) return null;
  char.embers -= cost;
  if (rng() < reforgeFailChance(item)) {
    const refund = Math.round(cost * REFORGE_REFUND);
    char.embers += refund;
    return { ok: false, cost, refund };
  }
  ascendItem(item);
  return { ok: true, cost, refund: 0 };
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
  return Object.entries(stats).map(([k, v]) => `${v < 0 ? "−" : "+"}${k === "crit" ? Math.abs(v) + "%" : Math.abs(v)} ${LABEL[k]}`).join("  ");
}
const LABEL = { atk: "ATK", def: "DEF", hp: "HP", mp: "MP", crit: "CRIT", speed: "SPD" };

function round(s, v) { return s === "speed" ? Math.round(v * 100) / 100 : s === "crit" ? Math.round(v * 10) / 10 : Math.round(v); }
function pick(rng, arr) { return arr[Math.floor(rng() * arr.length)]; }
