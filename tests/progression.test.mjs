import { newCharacter, gainXp, computeStats, learn, xpToNext, equipAbility, availableAbilities, equipItem } from "../src/game/progression.js";
import { CLASS_ORDER, skillTree } from "../src/data/classes.js";
import { ABILITIES } from "../src/data/abilities.js";
import { makeItem, SUMMONS, traitText, upgradeCost, upgradeItem, MAX_UPGRADE, itemName } from "../src/data/items.js";
import { LOCKED, recordFeat, isUnlocked, featProgress, loadFeats } from "../src/game/feats.js";
import { JESTER_CARDS, CARD_ORDER, PASSIVES } from "../src/data/classes.js";
import { makeRng } from "../src/game/rng.js";

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error("FAIL", msg); } };

for (const id of CLASS_ORDER) {
  const st = newCharacter(id);
  check(st.slots.length === 3 && st.slots.every((a) => ABILITIES[a]), `${id}: 3 valid starting abilities`);
  const tree = skillTree(id);
  check(tree.length === 15, `${id}: tree has 15 nodes`);
  for (const n of tree) {
    if (n.unlock) check(!!ABILITIES[n.unlock], `${id}: unlock ${n.unlock} exists`);
    if (n.upgrade) check(!!ABILITIES[n.upgrade], `${id}: upgrade ${n.upgrade} exists`);
  }
  // Level-ups give one point each.
  const lv = gainXp(st, xpToNext(1) + xpToNext(2) + 1);
  check(lv === 2 && st.level === 3 && st.skillPoints === 2, `${id}: 2 levels -> 2 points (got ${lv}, ${st.skillPoints})`);
  // Must learn tiers in order.
  check(!learn(st, "0-2"), `${id}: can't skip tier 1`);
  const before = computeStats(st);
  check(learn(st, "0-1"), `${id}: learn tier 1`);
  const after = computeStats(st);
  const stat = Object.keys(tree[0].stats)[0];
  check(after[stat] > before[stat], `${id}: tier 1 raises ${stat}`);
  // Unlock a new attack and equip it.
  st.skillPoints = 20;
  for (const nid of ["0-1", "0-1", "0-2", "0-3", "0-4"]) learn(st, nid);
  const unlocked = tree.find((n) => n.id === "0-4").unlock;
  check(availableAbilities(st).includes(unlocked), `${id}: ${unlocked} unlocked`);
  check(equipAbility(st, 1, unlocked) && st.slots[1] === unlocked, `${id}: equip ${unlocked}`);
  // Gear raises stats.
  const item = makeItem(makeRng(5), "weapon", "legendary", 3);
  st.inventory.push(item);
  const pre = computeStats(st).atk;
  equipItem(st, item.id);
  check(computeStats(st).atk > pre, `${id}: weapon raises attack`);
}
// Summon trait: only armor/accessories, never common, more often on higher rarity.
{
  const rng = makeRng(42), count = {};
  for (const slot of ["weapon", "armor", "accessory"]) for (const r of ["common", "rare", "epic", "legendary"]) {
    count[slot + r] = 0;
    for (let i = 0; i < 2000; i++) { const it = makeItem(rng, slot, r, 4); if (it.summon) { count[slot + r]++; check(!!SUMMONS[it.summon] && traitText(it).startsWith("Summons:"), `valid summon ${it.summon}`); } }
  }
  check(count.weaponlegendary === 0, "weapons never summon");
  check(count.armorcommon === 0 && count.accessorycommon === 0, "common items never summon");
  check(count.accessorylegendary > count.accessoryrare && count.armorepic > 200, `summon odds rise with rarity (${JSON.stringify(count)})`);
}

// Ember reforging: each level adds stats, costs climb steeply, stops at the max.
{
  const it = makeItem(makeRng(9), "weapon", "rare", 3);
  const atk0 = it.stats.atk, costs = [];
  check(newCharacter("samurai").embers === 0, "new characters start with 0 embers");
  while (upgradeCost(it) !== null) { costs.push(upgradeCost(it)); check(upgradeItem(it), "upgrade succeeds"); }
  check(costs.length === MAX_UPGRADE && it.plus === MAX_UPGRADE, `upgrades stop at +${MAX_UPGRADE}`);
  check(!upgradeItem(it) && upgradeCost(it) === null, "maxed item can't be upgraded");
  check(costs.every((c, i) => i === 0 || c > costs[i - 1]), `costs rise every level (${costs.join(",")})`);
  check(costs[9] > costs[0] * 25, "the last level costs far more than the first");
  check(it.stats.atk > atk0 * 1.7 && it.stats.atk < atk0 * 1.85, `+10 is about +80% (${atk0} -> ${it.stats.atk})`);
  check(itemName(it).endsWith("+10"), "name shows the level");
  const common = makeItem(makeRng(1), "armor", "common", 3), legend = makeItem(makeRng(1), "armor", "legendary", 3), deep = makeItem(makeRng(1), "armor", "common", 12);
  check(upgradeCost(legend) > upgradeCost(common) * 2.5, "legendary costs more to reforge");
  check(upgradeCost(deep) > upgradeCost(common), "deeper gear costs more to reforge");
}
// Feats unlock heroes; the store is passed in so this runs without a browser.
{
  let data = {};
  const mem = { get: () => JSON.parse(JSON.stringify(data)), set: (v) => { data = v; } };
  check(!isUnlocked("deathknight", loadFeats(mem)) && isUnlocked("samurai", loadFeats(mem)), "Death Knight starts locked, Samurai open");
  let got = [];
  for (let i = 0; i < 9; i++) got = got.concat(recordFeat("bossDeaths", mem));
  check(!got.length && featProgress("deathknight", loadFeats(mem)).have === 9, "9 boss deaths isn't enough");
  check(recordFeat("bossDeaths", mem)[0] === "deathknight" && isUnlocked("deathknight", loadFeats(mem)), "10th boss death unlocks Death Knight");
  check(recordFeat("goldenKills", mem)[0] === "jester", "golden kill unlocks Jester");
  check(recordFeat("flawlessBoss", mem)[0] === "ranger", "flawless boss unlocks Ranger");
  check(!recordFeat("flawlessBoss", mem).length, "unlocks only announce once");
  for (const id of Object.keys(LOCKED)) check(CLASS_ORDER.includes(id), `${id} is a real class`);
}
check(CARD_ORDER.length === 4 && CARD_ORDER.every((c) => JESTER_CARDS[c].icon), "4 Jester cards");
for (const id of ["deathknight", "jester", "ranger", "archer"]) check(!!PASSIVES[id], `${id} has a passive`);

// Difficulty: level-ups only partly heal, and harder modes start with fewer potions.
{
  const { DIFFICULTIES } = await import("../src/data/difficulty.js");
  const n = newCharacter("knight", "normal");
  n.hp = 1;
  gainXp(n, xpToNext(1));
  const max = computeStats(n).hp;
  check(n.hp < max && n.hp > 1, `normal level-up heals partly (hp ${n.hp}/${max})`);
  const nm = newCharacter("knight", "nightmare");
  nm.hp = 10;
  gainXp(nm, xpToNext(1));
  check(nm.hp === 10, `nightmare level-up gives no heal (hp ${nm.hp})`);
  check(nm.potions.hp === DIFFICULTIES.nightmare.startPotions, "nightmare start potions");
  check(newCharacter("knight").difficulty === "normal", "default difficulty is normal");
}

// Shrine pacts, gear sets and ascension.
{
  const { SETS, setCounts } = await import("../src/data/items.js");
  const { ascensionMods, MAX_ASCENSION } = await import("../src/data/ascension.js");
  const { charMods } = await import("../src/game/progression.js");
  const c = newCharacter("knight");
  const base = computeStats(c);
  c.pacts = ["blood"];
  const blood = computeStats(c);
  check(blood.hp < base.hp && blood.atk > base.atk, "blood pact: less health, more attack");
  c.pacts = ["glass", "glass"];
  check(Math.abs(computeStats(c).def - base.def * 0.25) < 0.01, "pacts stack multiplicatively");
  c.pacts = [];
  // Set bonuses switch on at 2 and 3 pieces.
  const rng = makeRng(5);
  for (const slot of ["weapon", "armor", "accessory"]) {
    const it = makeItem(rng, slot, "epic", 3); it.set = "ashen"; it.stats = {}; c.equipment[slot] = it;
    const n = setCounts(c.equipment).ashen, m = charMods(c);
    if (n === 1) check(m.defMul === 1 && !m.reflect, "1 set piece: no bonus");
    if (n === 2) check(m.defMul === 1.2 && !m.reflect, "2 set pieces: defense bonus");
    if (n === 3) check(m.defMul === 1.2 && m.reflect === 0.3, "3 set pieces: reflect");
  }
  check(Object.values(SETS).every((S) => Object.keys(S.pieces).length === 3 && S.bonus[2] && S.bonus[3]), "every set has 3 pieces and 2 bonuses");
  // Set items appear in drops.
  let sets = 0; const r2 = makeRng(9);
  for (let i = 0; i < 2000; i++) if (makeItem(r2, "armor", "legendary", 5).set) sets++;
  check(sets > 300 && sets < 700, `legendary set rate looks wrong (${sets}/2000)`);
  // Ascension stacks.
  const a0 = ascensionMods(0), aMax = ascensionMods(MAX_ASCENSION);
  check(a0.bossHp === 1 && !a0.noStartPotions, "ascension 0 changes nothing");
  check(aMax.bossHp === 1.25 && aMax.enemyHp === 1.25 && aMax.healMul === 0.75 && aMax.noStartPotions, "max ascension has every rule");
  check(newCharacter("knight", "normal", 6).potions.hp === 0, "ascension 6+: no starting potions");
}

console.log(fails ? `progression: ${fails} failures` : `progression: all checks passed (${CLASS_ORDER.length} classes)`);
process.exit(fails ? 1 : 0);
