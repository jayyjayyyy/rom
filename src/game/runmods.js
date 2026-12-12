// Run modifiers, kept free of 3D code so they can be tested:
// floor curses, bonfire kindling, the ash meter, boss souls and their weapons,
// the Ashmonger's stock, and the daily dungeon.
import { makeItem, GEAR_TYPES, CLASS_GEAR, SHADY_LEGENDARY_CHANCE } from "../data/items.js";
import { makeRng, pick } from "./rng.js";

// ---------------- Floor curses ----------------
// Every regular floor after the first rolls one. Each makes the floor harder in one way
// and pays more embers for it (Ember Tide is the "nice" one: rich, but beefier enemies).
export const CURSES = {
  dark: { name: "Pitch Dark", icon: "☾", desc: "Your light barely reaches.", embers: 1.4, dark: true },
  bloodless: { name: "Bloodless", icon: "✚", desc: "No natural healing, and potions heal half.", embers: 1.5, noRegen: true, potionMul: 0.5 },
  volatile: { name: "Volatile Dead", icon: "✸", desc: "Enemies burst a moment after they die. Step away.", embers: 1.5, volatile: true },
  frenzied: { name: "Frenzied", icon: "»", desc: "Enemies move 20% faster.", embers: 1.3, enemySpeed: 1.2 },
  brittle: { name: "Brittle", icon: "◇", desc: "Everyone takes 25% more damage, you included.", embers: 1.4, playerTaken: 1.25, enemyTaken: 1.25 },
  embertide: { name: "Ember Tide", icon: "✹", desc: "Double embers, but enemies have 20% more health.", embers: 2, enemyHp: 1.2 },
};
export const CURSE_ORDER = Object.keys(CURSES);

// Same run seed and floor → same curse (so the daily dungeon is the same for everyone).
export function rollCurse(runSeed, floor, rest = false) {
  if (rest || floor <= 1) return null;
  return pick(makeRng(runSeed + floor * 53 + 7), CURSE_ORDER);
}

export function curseText(id) {
  const c = CURSES[id];
  if (!c) return "";
  const bonus = Math.round((c.embers - 1) * 100);
  return id === "embertide" ? c.desc : `${c.desc} Embers +${bonus}%.`;
}

// ---------------- Bonfire kindling ----------------
// Burn embers at a bonfire for one buff that lasts until the next bonfire (5 floors).
export const KINDLINGS = {
  blaze: { name: "Blaze", icon: "🔥", desc: "+20% attack", mods: { atkMul: 1.2 } },
  hearth: { name: "Hearthfire", icon: "❤", desc: "+25% max health", mods: { hpMul: 1.25 } },
  keen: { name: "Keen Flame", icon: "✦", desc: "+12% crit chance", mods: { crit: 12 } },
  ward: { name: "Warding Fire", icon: "⛨", desc: "+30% defense", mods: { defMul: 1.3 } },
};
export const KINDLE_ORDER = Object.keys(KINDLINGS);
export const KINDLE_FLOORS = 5;

export function kindleCost(floor) { return Math.round(40 + floor * 14); }

// The kindling still burning for a character, or null once they reach the next bonfire.
export function activeKindle(char) {
  const k = char?.kindle;
  return k && KINDLINGS[k.id] && (char.floor ?? 0) < k.until ? k : null;
}

// Spends embers on a kindling. Returns false if it can't be afforded.
export function kindle(char, id, floor) {
  const cost = kindleCost(floor);
  if (!KINDLINGS[id] || (char.embers || 0) < cost) return false;
  char.embers -= cost;
  char.kindle = { id, until: floor + KINDLE_FLOORS };
  return true;
}

// ---------------- Ash meter ----------------
// Fills while you're on a regular floor (paused in the boss fight). When it's full an
// Ash Hunter comes for you; after that, another follows every ASH_REPEAT seconds.
export const ASH_REPEAT = 75;
export function ashLimit(roomCount) { return 150 + roomCount * 12; }

// ---------------- Boss souls ----------------
// Each floor boss drops its soul. At the trader, a soul plus embers forges that boss's
// signature weapon (a type your class can use) with a special effect.
export const SOUL_WEAPONS = {
  warden: { title: "Wardenchain", sig: "Chainbound", desc: "Every 5s, your next hit drags the enemy to you and stuns it." },
  goblinking: { title: "Kingsplunder", sig: "Plunder", desc: "Enemies you kill drop 60% more gold." },
  lichlord: { title: "Gravecaller", sig: "Gravecall", desc: "Kills have a 20% chance to raise a ghoul for 12s." },
  gaoler: { title: "Gaoler's", sig: "Shackles", desc: "Hits have a 20% chance to root the enemy in place." },
  drake: { title: "Cindermaw", sig: "Cinderburst", desc: "Critical hits explode, hurting enemies around the target." },
  spiderqueen: { title: "Webweaver", sig: "Webbing", desc: "Hits slow enemies for 2s." },
  plaguemother: { title: "Plaguebound", sig: "Blight", desc: "Hits poison enemies." },
  fallen: { title: "Malgrave's", sig: "Bloodthirst", desc: "Heals you for 5% of the damage you deal." },
  revenant: { title: "Frostbound", sig: "Frostbite", desc: "Hits have a 15% chance to freeze the enemy solid." },
  colossus: { title: "Hollowstone", sig: "Earthshaker", desc: "Every 6th hit sends out a stunning shockwave." },
  hierophant: { title: "Liturgical", sig: "Ash Rite", desc: "Abilities cost 20% less MP." },
  tyrant: { title: "Broodfang", sig: "Brood Bite", desc: "Hits have a 25% chance to make the enemy bleed." },
  emberking: { title: "Ember-Crowned", sig: "Kingly Tithe", desc: "Enemies you kill drop 40% more embers." },
  hoarder: { title: "Mordecai's", sig: "Golden Touch", desc: "Critical hits knock 2 gold loose." },
};

export function soulForgeCost(floor) { return Math.round(60 + floor * 10); }

export function addSoul(char, bossId) {
  char.souls ||= {};
  char.souls[bossId] = (char.souls[bossId] || 0) + 1;
}

// A legendary weapon of a type the class can use, named after the boss, with its effect.
export function makeSoulWeapon(bossId, classId, floor, rng = Math.random) {
  const S = SOUL_WEAPONS[bossId];
  if (!S) return null;
  const it = makeItem(rng, "weapon", "legendary", floor, classId);
  const type = pick(rng, CLASS_GEAR[classId]?.weapon || [it.type]);
  it.type = type;
  it.name = `${S.title} ${GEAR_TYPES[type]}`;
  delete it.summon;
  it.sig = bossId;
  it.value = Math.round(it.value * 1.5);
  return it;
}

// Spends a soul and embers on the boss's weapon. Returns the item, or null.
export function forgeSoulWeapon(char, bossId, floor, rng = Math.random) {
  const cost = soulForgeCost(floor);
  if (!(char.souls?.[bossId] > 0) || (char.embers || 0) < cost) return null;
  const it = makeSoulWeapon(bossId, char.classId, floor, rng);
  if (!it) return null;
  char.souls[bossId]--;
  if (!char.souls[bossId]) delete char.souls[bossId];
  char.embers -= cost;
  return it;
}

// ---------------- Soul boons and Triumph ----------------
// Each boss also has a boon: a small stat buff.
// - Absorb a soul at the trader (Souls tab) for one permanent stack of its boon (up to 3 per boss).
// - Beat a floor boss and you get its boon as Triumph, 3 stacks' worth, for the whole next floor.
// mods: multipliers (…Mul) add their extra per stack; plain values add per stack.
export const SOUL_BOONS = {
  warden: { name: "Iron Hide", icon: "⛨", mods: { defMul: 1.06 }, desc: "+6% defense" },
  goblinking: { name: "Hoarder's Greed", icon: "¤", mods: { goldMul: 1.1 }, desc: "+10% gold" },
  lichlord: { name: "Grave Wisdom", icon: "✧", mods: { mpMul: 1.08 }, desc: "+8% max MP" },
  gaoler: { name: "Gaoler's Bulk", icon: "❤", mods: { hpMul: 1.05 }, desc: "+5% max health" },
  drake: { name: "Dragonheart", icon: "🔥", mods: { atkMul: 1.04 }, desc: "+4% attack" },
  spiderqueen: { name: "Skittering Step", icon: "»", mods: { speed: 0.15 }, desc: "+0.15 speed" },
  plaguemother: { name: "Plague Ward", icon: "☣", mods: { defMul: 1.04, hpMul: 1.02 }, desc: "+4% defense, +2% max health" },
  fallen: { name: "Bloodlust", icon: "✦", mods: { crit: 2.5 }, desc: "+2.5% crit chance" },
  revenant: { name: "Frozen Calm", icon: "❄", mods: { mpMul: 1.05, crit: 1 }, desc: "+5% max MP, +1% crit chance" },
  colossus: { name: "Stoneblood", icon: "◆", mods: { hpMul: 1.07 }, desc: "+7% max health" },
  hierophant: { name: "Ash Sermon", icon: "☀", mods: { mpMul: 1.06, atkMul: 1.02 }, desc: "+6% max MP, +2% attack" },
  tyrant: { name: "Brood Hide", icon: "⬢", mods: { hpMul: 1.04, defMul: 1.04 }, desc: "+4% max health, +4% defense" },
  emberking: { name: "Ember Crown", icon: "♛", mods: { atkMul: 1.05 }, desc: "+5% attack" },
  hoarder: { name: "Miser's Luck", icon: "¤", mods: { goldMul: 1.12 }, desc: "+12% gold" },
};
export const MAX_BOON_STACKS = 3;
export const TRIUMPH_STACKS = 3;

// A boon's mods at a number of stacks.
export function boonMods(bossId, stacks) {
  const B = SOUL_BOONS[bossId], out = {};
  if (!B || stacks <= 0) return out;
  for (const [k, v] of Object.entries(B.mods)) out[k] = k.endsWith("Mul") ? 1 + (v - 1) * stacks : v * stacks;
  return out;
}

// Text for a boon at a number of stacks, e.g. "+12% defense".
export function boonText(bossId, stacks = 1) {
  const m = boonMods(bossId, stacks), label = { defMul: "defense", goldMul: "gold", mpMul: "max MP", hpMul: "max health", atkMul: "attack", speed: "speed", crit: "crit chance" };
  return Object.entries(m).map(([k, v]) => k.endsWith("Mul") ? `+${Math.round((v - 1) * 100)}% ${label[k]}` : k === "crit" ? `+${+v.toFixed(1)}% ${label[k]}` : `+${+v.toFixed(2)} ${label[k]}`).join(", ");
}

// Spends one soul for one permanent stack of its boon. Returns false if not possible.
export function absorbSoul(char, bossId) {
  if (!SOUL_BOONS[bossId] || !(char.souls?.[bossId] > 0)) return false;
  char.boons ||= {};
  if ((char.boons[bossId] || 0) >= MAX_BOON_STACKS) return false;
  char.boons[bossId] = (char.boons[bossId] || 0) + 1;
  char.souls[bossId]--;
  if (!char.souls[bossId]) delete char.souls[bossId];
  return true;
}

// Beating a boss on floor n: its boon (Triumph) lasts through floor n + 1.
export function grantTriumph(char, bossId, floor) {
  if (!SOUL_BOONS[bossId]) return false;
  char.triumph = { id: bossId, until: floor + 2 };
  return true;
}
export function activeTriumph(char) {
  const t = char?.triumph;
  return t && SOUL_BOONS[t.id] && (char.floor ?? 0) < t.until ? t : null;
}

// Every boon buff a character has right now (permanent stacks + Triumph), as computeStats buffs.
export function soulBuffs(char) {
  const out = [];
  for (const [id, n] of Object.entries(char?.boons || {})) if (n > 0) out.push({ mods: boonMods(id, n) });
  const t = activeTriumph(char);
  if (t) out.push({ mods: boonMods(t.id, TRIUMPH_STACKS) });
  return out;
}

// ---------------- Lost souls ----------------
// Breaking down a legendary at the trader frees the souls bound in it. Three lost souls
// bind into one boss soul (a random boss), which can be absorbed or forged like any other.
export const LOST_PER_SOUL = 3;
export function breakdownSouls(item) {
  if (!item || item.rarity !== "legendary" || item.mythic) return 0;
  return 1 + ((item.plus || 0) >= 3 ? 1 : 0) + (item.sig ? 1 : 0);
}
export function breakDown(char, itemId) {
  const it = char.inventory.find((i) => i.id === itemId), n = breakdownSouls(it);
  if (!n) return 0;
  char.inventory = char.inventory.filter((i) => i !== it);
  char.lostSouls = (char.lostSouls || 0) + n;
  return n;
}
export function bindLostSouls(char, rng = Math.random) {
  if ((char.lostSouls || 0) < LOST_PER_SOUL) return null;
  char.lostSouls -= LOST_PER_SOUL;
  const id = pick(rng, Object.keys(SOUL_WEAPONS));
  addSoul(char, id);
  return id;
}

export function sigText(item) {
  const S = item?.sig && SOUL_WEAPONS[item.sig];
  return S ? `${S.sig}: ${S.desc}` : "";
}

// ---------------- The Ashmonger ----------------
// A shady trader who only shows up on the floor after you skip a bonfire.
// Rarer gear than the normal trader, at a steep price, and embers for gold.
export function shadyStock(rng, floor, classId) {
  const items = [];
  for (let i = 0; i < 4; i++) {
    const it = makeItem(rng, ["weapon", "armor", "accessory", "weapon"][i], rng() < SHADY_LEGENDARY_CHANCE ? "legendary" : "epic", floor, classId);
    it.price = Math.round(it.value * 2.2);
    items.push(it);
  }
  return items;
}
export function emberDeal(floor) { return { embers: 50, price: Math.round(150 + floor * 12) }; }

// ---------------- Daily dungeon ----------------
// One seeded dungeon per day: same layouts, enemies, bosses, curses and traps for everyone.
// Daily runs never touch your saved game. Best scores are kept on this device.
const DAILY_KEY = "ashen-depths-daily-v1";
const store = {
  get() { try { return JSON.parse(localStorage.getItem(DAILY_KEY) || "{}"); } catch { return {}; } },
  set(v) { try { localStorage.setItem(DAILY_KEY, JSON.stringify(v)); } catch { /* ignore */ } },
};

export function dailyKey(date = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function dailySeed(key) {
  let h = 2166136261;
  for (const c of `ashen-daily:${key}`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 1e9;
}

// Deeper floors count most, then bosses beaten, then kills.
export function dailyScore({ floor = 1, bossKills = 0, kills = 0 }) {
  return Math.max(0, floor - 1) * 1000 + bossKills * 400 + kills * 5;
}

export function dailyBest(key = dailyKey(), s = store) { return s.get()[key] || null; }

// Saves the run if it beats today's best. Returns { score, best, isBest }.
export function recordDaily(key, run, classId, s = store) {
  const all = s.get();
  const score = dailyScore(run);
  const prev = all[key];
  const isBest = !prev || score > prev.score;
  if (isBest) all[key] = { score, floor: run.floor, classId };
  // Keep the last 14 days.
  const keys = Object.keys(all).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 14))) delete all[k];
  s.set(all);
  return { score, best: all[key].score, isBest };
}
