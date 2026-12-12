import { newCharacter, gainXp, computeStats, learn, xpToNext, equipAbility, availableAbilities, equipItem } from "../src/game/progression.js";
import { CLASS_ORDER, skillTree, LEGENDARY_COST } from "../src/data/classes.js";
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
  check(tree.length === (id === "mage" ? 23 : 22), `${id}: tree node count`);
  for (const n of tree.filter((x) => x.tier === 6 || x.tier === 7)) check(n.talent && n.talent.value > 0 && n.desc && n.name, `${id}: talent ${n.id} is defined`);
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
  const item = makeItem(makeRng(5), "weapon", "legendary", 3, id);
  st.inventory.push(item);
  const pre = computeStats(st).atk;
  equipItem(st, item.id);
  check(computeStats(st).atk > pre, `${id}: weapon raises attack`);
  // Talents: learn branch 0 all the way to the keystone.
  st.skillPoints = 20;
  for (const nid of ["0-5", "0-6", "0-6", "0-7"]) check(learn(st, nid), `${id}: learn ${nid}`);
  const tl = computeStats(st).talents, t6 = tree.find((n) => n.id === "0-6").talent, t7 = tree.find((n) => n.id === "0-7").talent;
  check(Math.abs(tl[t6.key] - t6.value * 2) < 1e-9 && tl[t7.key] === t7.value, `${id}: talents add up (${JSON.stringify(tl)})`);
}
// Legendary skill: one per class, 3 points, needs a Mastery.
for (const id of CLASS_ORDER) {
  const L = skillTree(id).find((n) => n.legendary);
  check(L && ABILITIES[L.unlock]?.legendary && L.cost === LEGENDARY_COST && LEGENDARY_COST === 3, `${id}: has a 3-point legendary skill`);
  const st = newCharacter(id);
  st.skillPoints = 30;
  check(!learn(st, "L"), `${id}: legendary needs a Mastery first`);
  for (const nid of ["0-1", "0-2", "0-3", "0-4", "0-5"]) learn(st, nid);
  st.skillPoints = 2;
  check(!learn(st, "L"), `${id}: legendary needs 3 points`);
  st.skillPoints = 4;
  check(learn(st, "L") && st.skillPoints === 1 && availableAbilities(st).includes(L.unlock), `${id}: legendary costs 3 points and unlocks ${L.unlock}`);
  check(!learn(st, "L"), `${id}: legendary is learned once`);
  check(equipAbility(st, 0, L.unlock), `${id}: legendary equips`);
}
// Mage Arcana capstone: Astral Aegis comes after the keystone and equips like any other unlock.
{
  const tree = skillTree("mage");
  const node = tree.find((n) => n.unlock === "astral_aegis");
  check(node && node.id === "2-8" && node.tier === 8 && node.branch === 2, "mage: Astral Aegis sits at the bottom of Arcana");
  const st = newCharacter("mage");
  st.skillPoints = 30;
  check(!learn(st, "2-8"), "mage: can't learn Astral Aegis before the keystone");
  for (const n of tree.filter((x) => x.branch === 2 && x.tier < 8)) for (let r = 0; r < n.maxRank; r++) check(learn(st, n.id), `mage: learn ${n.id}`);
  check(learn(st, "2-8") && availableAbilities(st).includes("astral_aegis"), "mage: Astral Aegis unlocks");
  check(equipAbility(st, 2, "astral_aegis") && st.slots[2] === "astral_aegis", "mage: Astral Aegis equips");
  const buff = ABILITIES.astral_aegis.effects.find((e) => e.type === "buff");
  check(buff && buff.duration >= 5 && buff.duration <= 8 && buff.mods.def >= 30 && buff.mods.hpRegen > 0 && buff.aura && ABILITIES.astral_aegis.cd >= buff.duration * 2.5, "Astral Aegis is a short ward with defense, regen, and downtime");
  const meteorMult = ABILITIES.meteor.effects.reduce((s, e) => s + e.mult * (e.ticks || 1), 0);
  check(meteorMult >= 4 * 1.3 && meteorMult <= 4 * 1.5, `meteor effective damage is +30-50% (${meteorMult})`);
  check(ABILITIES.chain_lightning.effects[0].mult >= 2 * 1.3 && ABILITIES.chain_lightning.effects[0].mult <= 2 * 1.5, "chain lightning primary hit is +30-50%");
}
// Talent strength follows the class's base stat: a higher base crit gives a stronger crit talent.
{
  const critTalent = (c) => skillTree(c).find((n) => n.talent?.key === "critDmg").talent.value;
  check(critTalent("jester") > critTalent("samurai") && critTalent("samurai") > critTalent("knight"), "crit talent scales with base crit");
}
// Level cap: you can't out-level the floor you're on, but the XP is kept for later.
{
  const st = newCharacter("mage");
  const lots = xpToNext(1) + xpToNext(2) + xpToNext(3) + xpToNext(4) + 5;
  check(gainXp(st, lots, 2) === 1 && st.level === 2, `capped at floor 2 (level ${st.level})`);
  check(st.xp >= xpToNext(2), "XP is banked while capped");
  check(gainXp(st, 0, 3) === 1 && st.level === 3, "banked XP levels you up on the next floor");
  check(xpToNext(10) > 2000, `levels take more XP now (${xpToNext(10)} at level 10)`);
}
// Summon trait: ~20% of any item carries a regular summon, ~4% of epic items a legendary one (dragon, Cerberus, king cobra).
{
  const rng = makeRng(42), count = {}, legend = {};
  for (const slot of ["weapon", "armor", "accessory"]) for (const r of ["common", "rare", "epic", "legendary"]) {
    count[slot + r] = 0; legend[slot + r] = 0;
    for (let i = 0; i < 4000; i++) {
      const it = makeItem(rng, slot, r, 4);
      if (!it.summon) continue;
      check(!!SUMMONS[it.summon] && traitText(it).startsWith("Summons"), `valid summon ${it.summon}`);
      if (SUMMONS[it.summon].legendary) { legend[slot + r]++; check(traitText(it).includes("legendary"), "legendary summon is labelled"); }
      else count[slot + r]++;
    }
  }
  // Regular: ~20% (800 of 4000; 768 on epic, where 4% are legendary). Legendary: 4% of epic (160 of 4000).
  for (const [k, n] of Object.entries(count)) check(n > 650 && n < 940, `summon chance ~20% for ${k} (${n}/4000)`);
  // Legendary summons only on epic items.
  for (const [k, n] of Object.entries(legend)) {
    if (k.endsWith("epic")) check(n > 110 && n < 215, `legendary summon chance ~4% for ${k} (${n}/4000)`);
    else check(n === 0, `no legendary summons on ${k} (${n})`);
  }
  const kinds = new Set();
  for (let i = 0; i < 6000; i++) { const it = makeItem(rng, "weapon", "epic", 4); if (it.summon) kinds.add(it.summon); }
  check(kinds.size === Object.keys(SUMMONS).length && Object.keys(SUMMONS).length === 10, `all 10 summons can drop (${[...kinds]})`);
  check(["dragon", "cerberus", "kingcobra"].every((k) => SUMMONS[k]?.legendary), "dragon, Cerberus and king cobra are legendary");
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

// Class gear: drops only come in types the class can use; wrong types can't be equipped.
{
  const { CLASS_GEAR, canEquip, itemType } = await import("../src/data/items.js");
  const { newCharacter, equipItem } = await import("../src/game/progression.js");
  const rng = makeRng(5);
  for (const cls of Object.keys(CLASS_GEAR)) for (const slot of ["weapon", "armor"]) for (let i = 0; i < 200; i++) {
    const it = makeItem(rng, slot, "rare", 5, cls);
    if (!CLASS_GEAR[cls][slot].includes(it.type)) check(false, `${cls} got a ${it.type} ${slot}`);
  }
  for (const [cls, g] of Object.entries(CLASS_GEAR)) check(g.weapon.length >= 6 && g.armor.length >= 6, `${cls} has at least 6 weapon and 6 armor types`);
  const seen = new Set(); for (let i = 0; i < 3000; i++) seen.add(makeItem(rng, i % 2 ? "weapon" : "armor", "rare", 5, "jester").type);
  check(seen.size === CLASS_GEAR.jester.weapon.length + CLASS_GEAR.jester.armor.length, `every jester type drops (${seen.size})`);
  check(!CLASS_GEAR.mage.weapon.some((t) => ["longsword", "greatsword", "katana", "daggers", "runeblade", "twinblades"].includes(t)), "no blades for the mage");
  const mage = newCharacter("mage");
  const sword = { id: "x1", slot: "weapon", rarity: "rare", name: "Ashen Blade", stats: { atk: 5 }, value: 1, floor: 1 };
  const staff = { ...makeItem(rng, "weapon", "rare", 3, "mage"), id: "x2" };
  mage.inventory.push(sword, staff);
  check(itemType(sword) === "longsword" && !canEquip("mage", sword), "old blades are recognised and blocked for the mage");
  check(!equipItem(mage, "x1") && equipItem(mage, "x2"), "mage can't equip a blade but can equip a staff");
  check(canEquip("mage", { slot: "accessory", name: "Ember Ring" }), "accessories fit every class");
}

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

// Ported from the sound/elites branch: masteries, relics, achievements, elites, new bosses.
{
  const { learn, availableAbilities } = await import("../src/game/progression.js");
  const { JESTER_CARDS } = await import("../src/data/classes.js");
  const { RELIC_IDS, relicChoices } = await import("../src/data/relics.js");
  const { trackStat, achievementList } = await import("../src/game/feats.js");
  const { ACHIEVEMENTS } = await import("../src/data/achievements.js");
  const { BOSSES, BOSS_ORDER } = await import("../src/data/enemies.js");
  const { ELITE_IDS, eliteChance } = await import("../src/data/elites.js");
  const { SOUL_WEAPONS, SOUL_BOONS } = await import("../src/game/runmods.js");
  const { LORE } = await import("../src/data/lore.js");
  const r = newCharacter("ranger"); r.skillPoints = 40;
  for (const id of ["1-1", "1-2", "1-3", "1-4", "1-5", "2-1", "2-2", "2-3", "2-4", "2-5"]) learn(r, id);
  check(availableAbilities(r).includes("spike_trap") && availableAbilities(r).includes("smoke_bomb"), "Ranger masteries unlock Spike Trap and Smoke Bomb");
  const j = newCharacter("jester"); j.skillPoints = 40;
  for (const b of [0, 1, 2]) for (const t of [1, 2, 3, 4, 5]) learn(j, `${b}-${t}`);
  check(["ace", "mirror", "encore"].every((c) => j.cards?.includes(c) && JESTER_CARDS[c]), `Jester masteries add 3 cards (${j.cards})`);
  const c = relicChoices(["glass_crown"], makeRng(4));
  check(c.length === 3 && new Set(c).size === 3 && !c.includes("glass_crown"), "3 new relic choices");
  check(relicChoices(RELIC_IDS).length === 0, "no relic choices when all owned");
  let data = {};
  const mem = { get: () => JSON.parse(JSON.stringify(data)), set: (v) => { data = v; } };
  check(trackStat("bosses", 1, mem).achievements.includes("boss1"), "first boss unlocks an achievement");
  check(trackStat("deepest", 10, mem, { max: true }).achievements.includes("deep10") && !trackStat("deepest", 4, mem, { max: true }).achievements.length, "deepest floor uses the max");
  check(achievementList(mem).filter((a) => a.done).length === 2, "2 achievements done");
  check(new Set(ACHIEVEMENTS.map((a) => a.id)).size === ACHIEVEMENTS.length, "achievement ids are unique");
  {
    const { collectLore, loreFound } = await import("../src/game/feats.js");
    let d2 = {}; const m2 = { get: () => JSON.parse(JSON.stringify(d2)), set: (v) => { d2 = v; } };
    const n = collectLore("l1", m2);
    trackStat("loreCount", n, m2, { max: true });
    check(loreFound(m2).length === 1 && achievementList(m2).find((a) => a.id === "lore12").have === 1, "lore notes and the Historian counter don't clash");
  }
  check(LORE.length === 12 && ACHIEVEMENTS.find((a) => a.id === "lore12").need === LORE.length, "12 lore notes");
  check(["hierophant", "tyrant", "emberking"].every((id) => BOSS_ORDER.includes(id)) && !BOSS_ORDER.includes("hoarder") && BOSSES.hoarder.secret, "new bosses in the rotation, Mordecai stays secret");
  for (const id of Object.keys(BOSSES)) check(!!SOUL_BOONS[id], `${id} has a soul boon`);
  check(ELITE_IDS.length === 4 && eliteChance(1) > 0 && eliteChance(50) <= 0.2, "elite odds");
}

console.log(fails ? `progression: ${fails} failures` : `progression: all checks passed (${CLASS_ORDER.length} classes)`);
process.exit(fails ? 1 : 0);

