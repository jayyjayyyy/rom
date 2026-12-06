import { newCharacter, gainXp, computeStats, learn, xpToNext, equipAbility, availableAbilities, equipItem } from "../src/game/progression.js";
import { CLASS_ORDER, skillTree } from "../src/data/classes.js";
import { ABILITIES } from "../src/data/abilities.js";
import { makeItem, SUMMONS, traitText } from "../src/data/items.js";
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

console.log(fails ? `progression: ${fails} failures` : `progression: all checks passed (${CLASS_ORDER.length} classes)`);
process.exit(fails ? 1 : 0);
