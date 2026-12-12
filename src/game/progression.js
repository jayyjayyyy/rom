import { CLASSES, skillTree } from "../data/classes.js";
import { KINDLINGS, activeKindle, soulBuffs } from "./runmods.js";
import { canEquip } from "../data/items.js";
import { difficulty } from "../data/difficulty.js";
import { SHRINES } from "../data/shrines.js";
import { setMods } from "../data/items.js";
import { ascensionMods } from "../data/ascension.js";

// All character progression rules, kept free of 3D code so they can be tested.

export function newCharacter(classId, difficultyId = "normal", ascension = 0) {
  const c = CLASSES[classId];
  const st = {
    classId, level: 1, xp: 0, gold: 0, embers: 0, skillPoints: 0,
    ranks: {}, slots: [...c.abilities], unlocked: [],
    inventory: [], equipment: { weapon: null, armor: null, accessory: null },
    potions: { hp: ascensionMods(ascension).noStartPotions ? 0 : difficulty(difficultyId).startPotions, mp: 1 }, floor: 1, kills: 0,
    difficulty: difficultyId, ascension, pacts: [], run: newRunStats(),
  };
  const s = computeStats(st);
  st.hp = s.hp; st.mp = s.mp;
  return st;
}

// Numbers for the end-of-run summary.
export function newRunStats() {
  return { time: 0, dmgDealt: 0, dmgTaken: 0, biggestHit: 0, kills: 0, minis: 0, bosses: 0, gold: 0, embers: 0, secrets: 0, shrines: 0, trials: 0, potions: 0, killer: null };
}

// Every special modifier on the character: shrine pacts and gear set bonuses, merged.
// Multipliers (…Mul, dmgTaken, mpCost) multiply; everything else adds; noRegen is an "or".
export function charMods(st) {
  const out = { hpMul: 1, mpMul: 1, atkMul: 1, defMul: 1, speedMul: 1, crit: 0, emberMul: 1, goldMul: 1, potionMul: 1, dmgTaken: 1, cdMul: 1, mpCost: 1, drain: 0, reflect: 0, critBonus: 0, noRegen: false };
  const list = [...(st.pacts || []).map((id) => SHRINES[id]?.mods).filter(Boolean), ...setMods(st.equipment)];
  for (const m of list) for (const [k, v] of Object.entries(m)) {
    if (k === "noRegen") out.noRegen ||= v;
    else if (k.endsWith("Mul") || k === "dmgTaken" || k === "mpCost") out[k] *= v;
    else out[k] += v;
  }
  return out;
}

export function xpToNext(level) { return Math.round(55 * Math.pow(level, 1.6)); }

// Adds XP; every level-up grants 1 skill point and restores part of health/MP (set by difficulty). Returns levels gained.
// cap: your level can't go past it (the game passes the floor you're on). XP keeps building
// up while you're capped, so you level up as soon as you go deeper.
export function gainXp(st, amount, cap = Infinity) {
  st.xp += amount;
  let gained = 0;
  while (st.level < cap && st.xp >= xpToNext(st.level)) {
    st.xp -= xpToNext(st.level);
    st.level++; st.skillPoints++; gained++;
  }
  if (gained) {
    const s = computeStats(st), heal = difficulty(st.difficulty).levelUpHeal * ascensionMods(st.ascension).healMul;
    st.hp = Math.min(s.hp, (st.hp ?? s.hp) + s.hp * heal);
    st.mp = Math.min(s.mp, (st.mp ?? s.mp) + s.mp * heal);
  }
  return gained;
}

export function computeStats(st, buffs = []) {
  const c = CLASSES[st.classId];
  const L = st.level - 1;
  const s = {
    hp: c.base.hp + 9 * L, mp: c.base.mp + 5 * L, atk: c.base.atk + 1.4 * L,
    def: c.base.def + 0.6 * L, crit: c.base.crit, speed: c.base.speed,
  };
  let atkPct = 0;
  s.talents = {};
  for (const n of skillTree(st.classId)) {
    const r = st.ranks[n.id] || 0;
    if (!r) continue;
    for (const [k, v] of Object.entries(n.stats)) s[k] += v * r;
    if (n.atkPct) atkPct += n.atkPct * r;
    if (n.talent) s.talents[n.talent.key] = (s.talents[n.talent.key] || 0) + n.talent.value * r;
  }
  for (const it of Object.values(st.equipment)) if (it) for (const [k, v] of Object.entries(it.stats)) s[k] += v;
  s.atk *= 1 + atkPct / 100;
  let atkMul = 1, hpMul = 1, defMul = 1;
  // A kindled bonfire buff lasts until the next bonfire.
  const k = activeKindle(st);
  if (k) buffs = [...buffs, { mods: KINDLINGS[k.id].mods }];
  // Boss-soul boons (absorbed at the trader) and Triumph from the last boss you beat.
  buffs = [...buffs, ...soulBuffs(st)];
  let mpMul = 1;
  s.goldMul = 1;
  for (const b of buffs) {
    const m = b.mods || {};
    if (m.crit) s.crit += m.crit;
    if (m.def) s.def += m.def;
    if (m.speed) s.speed += m.speed;
    if (m.atkMul) atkMul *= m.atkMul;
    if (m.hpMul) hpMul *= m.hpMul;
    if (m.defMul) defMul *= m.defMul;
    if (m.mpMul) mpMul *= m.mpMul;
    if (m.goldMul) s.goldMul *= m.goldMul;
  }
  s.atk *= atkMul; s.hp *= hpMul; s.def *= defMul; s.mp *= mpMul;
  // Shrine pacts and gear set bonuses.
  const mods = charMods(st);
  s.hp *= mods.hpMul; s.mp *= mods.mpMul; s.atk *= mods.atkMul; s.def *= mods.defMul; s.speed *= mods.speedMul; s.crit += mods.crit;
  s.mods = mods;
  s.crit = Math.max(0, Math.min(s.crit, 80));
  s.speed = Math.max(c.base.speed * 0.6, Math.min(s.speed, c.base.speed + 4.5));
  // Mythic drawbacks can push stats down, but never to nothing.
  s.hp = Math.max(30, s.hp); s.mp = Math.max(10, s.mp); s.def = Math.max(-15, s.def); s.atk = Math.max(3, s.atk);
  s.hp = Math.round(s.hp); s.mp = Math.round(s.mp);
  return s;
}

// Damage/cooldown bonus on an ability from "Empowered" skill nodes.
export function abilityPower(st, abilityId) {
  let rank = 0;
  for (const n of skillTree(st.classId)) if (n.upgrade === abilityId) rank += st.ranks[n.id] || 0;
  return { dmgMul: 1 + 0.3 * rank, cdMul: Math.pow(0.88, rank) };
}

export function canLearn(st, node) {
  const r = st.ranks[node.id] || 0;
  if (r >= node.maxRank) return { ok: false, why: "Maxed" };
  if (node.legendary) {
    if (![0, 1, 2].some((b) => st.ranks[`${b}-5`] > 0)) return { ok: false, why: "Learn a Mastery first" };
    if (st.skillPoints < node.cost) return { ok: false, why: `Needs ${node.cost} points` };
    return { ok: true };
  }
  if (st.skillPoints <= 0) return { ok: false, why: "No skill points" };
  if (node.tier > 1 && !(st.ranks[`${node.branch}-${node.tier - 1}`] > 0)) return { ok: false, why: "Learn the skill above first" };
  return { ok: true };
}

export function learn(st, nodeId) {
  const node = skillTree(st.classId).find((n) => n.id === nodeId);
  if (!node || !canLearn(st, node).ok) return false;
  const before = computeStats(st);
  st.ranks[nodeId] = (st.ranks[nodeId] || 0) + 1;
  st.skillPoints -= node.cost || 1;
  if (node.unlock && !st.unlocked.includes(node.unlock)) st.unlocked.push(node.unlock);
  if (node.unlock2 && !st.unlocked.includes(node.unlock2)) st.unlocked.push(node.unlock2);
  if (node.card) { st.cards ||= []; if (!st.cards.includes(node.card)) st.cards.push(node.card); }
  // Keep the same amount of missing health/MP after a max increase.
  const after = computeStats(st);
  st.hp += after.hp - before.hp; st.mp += after.mp - before.mp;
  return true;
}

export function availableAbilities(st) {
  return [...CLASSES[st.classId].abilities, ...st.unlocked];
}

export function equipAbility(st, slot, abilityId) {
  if (!availableAbilities(st).includes(abilityId)) return false;
  const other = st.slots.indexOf(abilityId);
  if (other >= 0) st.slots[other] = st.slots[slot];
  st.slots[slot] = abilityId;
  return true;
}

export function equipItem(st, itemId) {
  const idx = st.inventory.findIndex((i) => i.id === itemId);
  if (idx < 0) return false;
  const before = computeStats(st);
  if (!canEquip(st.classId, st.inventory[idx])) return false;
  const item = st.inventory.splice(idx, 1)[0];
  const old = st.equipment[item.slot];
  if (old) st.inventory.push(old);
  st.equipment[item.slot] = item;
  const after = computeStats(st);
  st.hp = Math.max(1, Math.min(after.hp, st.hp + after.hp - before.hp));
  st.mp = Math.max(0, Math.min(after.mp, st.mp + after.mp - before.mp));
  return true;
}
