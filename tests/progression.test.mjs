import { newCharacter, gainXp, computeStats, learn, xpToNext, equipAbility, availableAbilities, equipItem } from "../src/game/progression.js";
import { CLASS_ORDER, skillTree } from "../src/data/classes.js";
import { ABILITIES } from "../src/data/abilities.js";
import { makeItem, SUMMONS, traitText, upgradeCost, upgradeItem, MAX_UPGRADE, itemName } from "../src/data/items.js";
import { LOCKED, recordFeat, isUnlocked, featProgress, loadFeats, trackStat, achievementList, dailySeed } from "../src/game/feats.js";
import { RELIC_IDS, relicChoices } from "../src/data/relics.js";
import { SETS, setCounts } from "../src/data/items.js";
import { BOSSES, bossForFloor, FINAL_FLOOR } from "../src/data/enemies.js";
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
// Mastery nodes add extra abilities (Ranger) and cards (Jester).
{
  const r = newCharacter("ranger"); r.skillPoints = 40;
  for (const id of ["1-1", "1-2", "1-3", "1-4", "1-5", "2-1", "2-2", "2-3", "2-4", "2-5"]) learn(r, id);
  check(availableAbilities(r).includes("spike_trap") && availableAbilities(r).includes("smoke_bomb"), "Ranger masteries unlock Spike Trap and Smoke Bomb");
  const j = newCharacter("jester"); j.skillPoints = 40;
  for (const b of [0, 1, 2]) for (const t of [1, 2, 3, 4, 5]) learn(j, `${b}-${t}`);
  check(["ace", "mirror", "encore"].every((c) => j.cards?.includes(c) && JESTER_CARDS[c]), `Jester masteries add 3 cards (${j.cards})`);
}
// Relics: 3 distinct choices you don't own; none left when all are owned.
{
  const c = relicChoices(["glass_crown"], makeRng(4));
  check(c.length === 3 && new Set(c).size === 3 && !c.includes("glass_crown"), "3 new relic choices");
  check(relicChoices(RELIC_IDS).length === 0, "no relic choices when all owned");
}
// Sets: only epic+ roll them; 3 pieces count; set bonuses raise stats.
{
  const rng = makeRng(8); let rareSets = 0, epicSets = 0;
  for (let i = 0; i < 1000; i++) { if (makeItem(rng, "armor", "rare", 3).set) rareSets++; if (makeItem(rng, "armor", "epic", 3).set) epicSets++; }
  check(rareSets === 0 && epicSets > 200 && epicSets < 400, `set odds (${rareSets} rare, ${epicSets} epic)`);
  const st = newCharacter("knight");
  const base = computeStats(st);
  for (const slot of ["weapon", "armor", "accessory"]) { const it = makeItem(makeRng(slot.length), slot, "epic", 1); it.set = "warden"; it.stats = { [slot === "weapon" ? "atk" : "mp"]: 1 }; st.equipment[slot] = it; }
  check(setCounts(st.equipment).warden === 3, "3 warden pieces counted");
  const withSet = computeStats(st);
  check(withSet.def > base.def * 1.1 && withSet.hp > base.hp * 1.15, "warden set bonuses apply");
}
// Achievements, bosses and the daily seed.
{
  let data = {};
  const mem = { get: () => JSON.parse(JSON.stringify(data)), set: (v) => { data = v; } };
  check(trackStat("mimics", 1, mem).achievements.includes("mimic1"), "first mimic unlocks an achievement");
  check(trackStat("deepest", 10, mem, { max: true }).achievements.includes("deep10") && !trackStat("deepest", 4, mem, { max: true }).achievements.length, "deepest floor uses the max");
  check(achievementList(mem).filter((a) => a.done).length === 2, "2 achievements done");
  check(dailySeed("2026-12-06") === dailySeed("2026-12-06") && dailySeed("2026-12-06") !== dailySeed("2026-12-07"), "daily seed is stable per day");
  check(bossForFloor(1) === "warden" && bossForFloor(FINAL_FLOOR) === "emberking" && BOSSES.emberking.final, `Ember King guards floor ${FINAL_FLOOR}`);
}
check(CARD_ORDER.length === 4 && CARD_ORDER.every((c) => JESTER_CARDS[c].icon), "4 Jester cards");
for (const id of ["deathknight", "jester", "ranger", "archer"]) check(!!PASSIVES[id], `${id} has a passive`);

console.log(fails ? `progression: ${fails} failures` : `progression: all checks passed (${CLASS_ORDER.length} classes)`);
process.exit(fails ? 1 : 0);
