import { CURSES, rollCurse, KINDLINGS, kindle, kindleCost, activeKindle, ashLimit, SOUL_WEAPONS, addSoul, forgeSoulWeapon, makeSoulWeapon, sigText, shadyStock, dailyKey, dailySeed, dailyScore, recordDaily, dailyBest } from "../src/game/runmods.js";
import { newCharacter, computeStats } from "../src/game/progression.js";
import { BOSSES } from "../src/data/enemies.js";
import { canEquip } from "../src/data/items.js";
import { CLASS_ORDER } from "../src/data/classes.js";
import { canAscend, tryAscend, ascendStats, ascendCost, upgradeItem, tryReforge, reforgeFailChance, upgradeLevel, makeItem as mk, makeMythic, rollMythic, mythicEmbers, mythicChance, upgradeCost, statText, rarityOdds } from "../src/data/items.js";
import { bossDepth, BOSS_HP_MULT } from "../src/data/enemies.js";
import { equipItem } from "../src/game/progression.js";
import { makeRng } from "../src/game/rng.js";

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; console.error("FAIL", msg); } };

// Curses: none on floor 1 or rest floors, always one otherwise, same seed → same curse.
{
  check(rollCurse(123, 1) === null && rollCurse(123, 5, true) === null, "no curse on floor 1 or rest floors");
  const seen = new Set();
  for (let f = 2; f < 60; f++) { const c = rollCurse(777, f); check(!!CURSES[c], `floor ${f} has a curse`); seen.add(c); check(rollCurse(777, f) === c, "curse is deterministic"); }
  check(seen.size === Object.keys(CURSES).length, `every curse shows up (${seen.size})`);
  for (const [id, c] of Object.entries(CURSES)) check(c.embers > 1, `${id} pays extra embers`);
}

// Kindling: costs embers, buffs stats, burns out at the next bonfire.
{
  const ch = newCharacter("knight");
  ch.floor = 5; ch.embers = kindleCost(5) - 1;
  check(!kindle(ch, "blaze", 5), "can't kindle without enough embers");
  ch.embers = 1000;
  const base = computeStats(ch);
  check(kindle(ch, "blaze", 5) && ch.embers === 1000 - kindleCost(5), "kindling spends embers");
  check(Math.abs(computeStats(ch).atk / base.atk - 1.2) < 0.01, "Blaze: +20% attack");
  kindle(ch, "hearth", 5);
  check(computeStats(ch).hp > base.hp * 1.2 && Math.abs(computeStats(ch).atk - base.atk) < 0.01, "Hearthfire replaces Blaze and raises health");
  kindle(ch, "ward", 5);
  check(computeStats(ch).def > base.def * 1.25, "Warding Fire raises defense");
  ch.floor = 9; check(!!activeKindle(ch), "still burning on floor 9");
  ch.floor = 10; check(!activeKindle(ch) && Math.abs(computeStats(ch).def - base.def) < 0.01, "burned out at the next bonfire");
  check(kindleCost(25) > kindleCost(5), "kindling costs more deeper down");
  for (const k of Object.values(KINDLINGS)) check(k.name && k.mods, "kindling has a name and mods");
}

// Ash meter: bigger floors give more time.
check(ashLimit(14) > ashLimit(8) && ashLimit(8) >= 200, "ash meter scales with floor size");

// Boss souls: every boss has a weapon; forging needs a soul + embers and makes usable gear.
{
  for (const id of Object.keys(BOSSES)) check(!!SOUL_WEAPONS[id], `${id} has a soul weapon`);
  for (const cls of CLASS_ORDER) for (const id of Object.keys(SOUL_WEAPONS)) {
    const it = makeSoulWeapon(id, cls, 7, makeRng(3));
    check(it.slot === "weapon" && it.rarity === "legendary" && it.sig === id && !it.summon, `${cls}/${id}: legendary sig weapon`);
    check(canEquip(cls, it), `${cls} can equip ${it.name}`);
    check(it.name.startsWith(SOUL_WEAPONS[id].title) && sigText(it).startsWith(SOUL_WEAPONS[id].sig), `${it.name} named and described`);
  }
  const ch = newCharacter("mage"); ch.embers = 9999;
  check(forgeSoulWeapon(ch, "warden", 4) === null, "no soul, no weapon");
  addSoul(ch, "warden"); addSoul(ch, "warden");
  const it = forgeSoulWeapon(ch, "warden", 4);
  check(it && ch.souls.warden === 1 && ch.embers < 9999, "forging uses one soul and embers");
  ch.embers = 0;
  check(forgeSoulWeapon(ch, "warden", 4) === null && ch.souls.warden === 1, "not enough embers keeps the soul");
}

// The Ashmonger only stocks epic or legendary gear the class can use.
{
  const stock = shadyStock(makeRng(11), 6, "archer");
  check(stock.length === 4 && stock.every((i) => (i.rarity === "epic" || i.rarity === "legendary") && i.price > i.value && canEquip("archer", i)), "Ashmonger stock is rare and pricey");
}

// Daily dungeon: same seed all day, different tomorrow; best score kept.
{
  const k1 = dailyKey(new Date(2026, 11, 7, 9)), k2 = dailyKey(new Date(2026, 11, 7, 23)), k3 = dailyKey(new Date(2026, 11, 8, 1));
  check(k1 === "2026-12-07" && k1 === k2 && k1 !== k3, `daily keys (${k1}, ${k3})`);
  check(dailySeed(k1) === dailySeed(k2) && dailySeed(k1) !== dailySeed(k3), "daily seeds");
  check(dailyScore({ floor: 6, bossKills: 4, kills: 100 }) > dailyScore({ floor: 5, bossKills: 4, kills: 150 }), "deeper beats more kills");
  let data = {};
  const mem = { get: () => JSON.parse(JSON.stringify(data)), set: (v) => { data = v; } };
  const a = recordDaily(k1, { floor: 3, bossKills: 2, kills: 40 }, "samurai", mem);
  const b = recordDaily(k1, { floor: 2, bossKills: 1, kills: 10 }, "mage", mem);
  check(a.isBest && !b.isBest && dailyBest(k1, mem).score === a.score && dailyBest(k1, mem).classId === "samurai", "keeps the best daily score");
  for (let d = 1; d <= 20; d++) recordDaily(`2026-11-${String(d).padStart(2, "0")}`, { floor: 2 }, "mage", mem);
  check(Object.keys(data).length <= 14, "only the last 14 days are kept");
}

// Boss floors get harder with depth.
{
  const a = bossDepth(1), b = bossDepth(10), c = bossDepth(40);
  check(a.hp === BOSS_HP_MULT && a.atk === 1 && a.pace === 1 && a.enrageAt === 0.5, "floor 1 bosses are +15% health, no extra depth");
  check(b.hp > a.hp && b.atk > a.atk && b.pace < a.pace && b.enrageAt > a.enrageAt, "floor 10 boss is harder");
  check(c.pace >= 0.7 && c.enrageAt <= 0.65 && c.hp > b.hp, "deep bosses capped sensibly");
}

// Mythic weapon: any class, 3 big ups + 2 downs, surges, sells for embers, no reforging.
{
  const rng = makeRng(99);
  for (let i = 0; i < 300; i++) {
    const it = makeMythic(rng, 1 + (i % 30));
    const v = Object.values(it.stats);
    check(it.slot === "weapon" && it.mythic && v.filter((x) => x > 0).length === 3 && v.filter((x) => x < 0).length === 2 && it.stats.atk > 0, `mythic shape ${JSON.stringify(it.stats)}`);
    for (const cls of CLASS_ORDER) check(canEquip(cls, it), `${cls} can use ${it.name}`);
  }
  const it = makeMythic(makeRng(5), 8), before = JSON.stringify(it.stats);
  rollMythic(it, makeRng(6), 9);
  check(JSON.stringify(it.stats) !== before && it.floor === 9, "mythic surges to new stats");
  check(upgradeCost(it) === null, "mythic can't be reforged");
  check(mythicEmbers(it) > 300, "mythic sells for embers");
  check(statText({ atk: 5, def: -3 }).includes("−3 DEF"), "negative stats shown with a minus");
  check(mythicChance("boss", 30) <= 0.12 && mythicChance("boss", 30) > mythicChance("boss", 1) && mythicChance("mob", 5) === 0, "mythic drop odds");
  check(!(rarityOdds(10, "boss").mythic > 0), "mythic never rolls from normal loot");
  // Huge drawbacks never break a character.
  for (const cls of CLASS_ORDER) {
    const ch = newCharacter(cls), m = makeMythic(makeRng(1), 1);
    m.stats = { atk: 50, hp: -999, def: -999, speed: -99, crit: -99 };
    ch.inventory.push(m); equipItem(ch, m.id);
    const st = computeStats(ch);
    check(st.hp >= 30 && st.def >= -15 && st.speed > 2 && st.crit >= 0, `${cls}: stats stay sane with a mythic`);
  }
}

// Reforging can fail: item unchanged, 30% of the embers back. Fails more at higher levels.
{
  const it = mk(makeRng(4), "weapon", "rare", 5), ch = { embers: 10000 };
  const cost = upgradeCost(it), stats = JSON.stringify(it.stats);
  const fail = tryReforge(ch, it, () => 0);
  check(!fail.ok && fail.refund === Math.round(cost * 0.3) && ch.embers === 10000 - cost + fail.refund && JSON.stringify(it.stats) === stats && upgradeLevel(it) === 0, "failed reforge refunds 30%, item unchanged");
  const win = tryReforge(ch, it, () => 0.99);
  check(win.ok && upgradeLevel(it) === 1, "successful reforge levels up");
  check(tryReforge({ embers: 0 }, it) === null, "can't reforge without embers");
  const hi = mk(makeRng(4), "weapon", "rare", 5); hi.plus = 9;
  check(reforgeFailChance(hi) > reforgeFailChance(it) && reforgeFailChance(hi) <= 0.45, "higher levels fail more often");
  let ok = 0; const r = makeRng(8);
  for (let i = 0; i < 4000; i++) { const t = mk(makeRng(4), "weapon", "rare", 5); if (tryReforge({ embers: 1e9 }, t, r).ok) ok++; }
  check(Math.abs(ok / 4000 - 0.95) < 0.02, `+1 reforge succeeds ~95% (${ok / 40}%)`);
}

// Ascending: +5 gear can move up a rarity tier, keeps its gains, gains a stat, restarts at +0.
{
  const it = mk(makeRng(12), "armor", "epic", 6);
  check(!canAscend(it), "+0 can't ascend");
  for (let i = 0; i < 5; i++) upgradeItem(it);
  check(canAscend(it), "+5 can ascend");
  const pre = { ...it.stats }, n0 = Object.keys(pre).length, preview = ascendStats(it), ch = { embers: 1e6 };
  const fail = tryAscend(ch, it, () => 0);
  check(!fail.ok && it.rarity === "epic" && fail.refund === Math.round(ascendCost(it) * 0.3), "failed ascension refunds 30%, item unchanged");
  const win = tryAscend(ch, it, () => 0.99);
  check(win.ok && it.rarity === "legendary" && it.plus === 0 && Object.keys(it.stats).length === n0 + 1 && JSON.stringify(it.stats) === JSON.stringify(preview), "epic +5 → legendary +0 with an extra stat");
  for (const k of Object.keys(pre)) check(it.stats[k] > pre[k], `${k} went up on ascension`);
  check(upgradeCost(it) !== null && !canAscend(it), "legendary can still reforge but not ascend further");
  for (let i = 0; i < 5; i++) upgradeItem(it);
  check(!canAscend(it), "legendary +5 can't ascend");
  const c = mk(makeRng(1), "weapon", "common", 3); for (let i = 0; i < 5; i++) upgradeItem(c);
  check(tryAscend({ embers: 1e6 }, c, () => 0.99).ok && c.rarity === "rare", "common → rare");
  check(!canAscend(makeMythic(makeRng(1), 3)), "mythic can't ascend");
}

console.log(fails ? `runmods: ${fails} failures` : "runmods: all checks passed");
process.exit(fails ? 1 : 0);
