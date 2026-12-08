// Class balance model. Run `node tests/balance-sim.mjs` for a report.
//
// For each class it plays a simple rotation for 60s (abilities on cooldown when MP allows,
// basic attacks in between) and scores:
//   single — damage per second into one target (a boss)
//   pack   — damage per second into a cluster of 4 enemies
//   surv   — effective health over the fight: health plus healing, stretched by defense, life drain, how often enemies are stunned/rooted, invulnerable
//            dashes, and how far away the class fights from.
//   power  = sqrt(single × pack) × surv, shown relative to the class average.
// It's a model, not the game, but it catches classes that are clearly ahead or behind.
import { CLASSES, CLASS_ORDER, skillTree } from "../src/data/classes.js";
import { ABILITIES } from "../src/data/abilities.js";
import { computeStats, abilityPower } from "../src/game/progression.js";

const CRIT_MUL = 1.75;
const ALLY_RATE = 0.32 / 0.7;          // summon damage per second, × attack
// How much of the incoming damage each class actually takes because of the range it fights at.
const RANGE_TAKEN = { mage: 0.72, archer: 0.72, jester: 0.82, samurai: 1, knight: 1, deathknight: 1, ranger: 1 };
// Rough value of each class's built-in passive.
const PASSIVE = {
  archer: { single: 1.12, pack: 1.0 },          // steady aim + boss weak points
  jester: { single: 1.06, pack: 1.06, surv: 1.06 }, // chaos deck
  deathknight: { single: 1.0, pack: 1.1 },      // raised ghouls from kills
  ranger: { single: 1.0, pack: 1.0 },           // marks handled below
};

function shotsOnOne(e) { const c = e.count || 1; return c === 1 ? 1 : Math.min(c, Math.max(1, Math.round((c * 18) / (e.spread || 18)))); }
function targetsInPack(e) {
  switch (e.type) {
    case "melee": return e.arc >= 300 ? 4 : e.arc >= 120 ? 3 : 2;
    case "aoe": return 4;
    case "trap": return 3;
    case "dash": return e.mult ? 2 : 0;
    case "proj": { if (e.radius) return 3 * (e.count || 1) > 4 ? 4 : 3; const c = e.count || 1; if (c >= 5) return 4; if (c > 1) return Math.min(4, c); return e.pierce ? 2 : 1; }
    default: return 0;
  }
}

export function simulate(st, loadout) {
  const cls = CLASSES[st.classId];
  const base = computeStats(st);
  const T = 60, dt = 0.05;
  const kit = loadout.map((id) => ({ id, a: ABILITIES[id], pow: abilityPower(st, id), cd: 0 }));
  const basic = ABILITIES[cls.basic];
  let mp = base.mp, busy = 0, basicCd = 0, single = 0, pack = 0, heal = 0, cc = 0, invuln = 0, defBuffT = 0, defBuffAmt = 0;
  const buffs = [];
  let allyT = 0, allyN = 0, randomPick = 0;
  const tl = base.talents || {};
  const regen = (1 + base.mp * 0.01) * (cls.mpRegen ?? 1) * (1 + (tl.mpRegen || 0));
  for (let t = 0; t < T; t += dt) {
    mp = Math.min(base.mp, mp + regen * dt);
    for (const b of buffs) b.left -= dt;
    while (buffs.length && buffs[0].left <= 0) buffs.shift();
    const s = computeStats(st, buffs);
    // Talents: crit damage; +15% while moving (assume moving 40% of the time); Last Stand (+20% about a quarter of the time).
    const critF = (1 + (Math.min(80, s.crit) / 100) * (CRIT_MUL + (tl.critDmg || 0) - 1)) * (1 + 0.4 * (tl.moveDmg || 0)) * (tl.lastStand ? 1.05 : 1);
    if (defBuffT > 0) defBuffT -= dt;
    if (allyT > 0) { const k = Math.min(dt, allyT); single += ALLY_RATE * s.atk * allyN * k; pack += ALLY_RATE * s.atk * allyN * k; allyT -= dt; }
    kit.forEach((k) => { k.cd -= dt; });
    busy -= dt; basicCd -= dt;
    if (busy > 0) continue;
    // Use the first ready ability we can afford (buffs and summons before damage).
    const ready = kit.filter((k) => k.cd <= 0 && mp >= k.a.mp).sort((x, y) => rankOf(x.a) - rankOf(y.a));
    const k = ready[0];
    if (k) {
      mp -= k.a.mp * (1 - (tl.echo || 0)); k.cd = k.a.cd * k.pow.cdMul * (1 - 0.5 * (tl.echo || 0)); busy = 0.35;
      for (const e of k.a.effects) applyEffect(e, k.pow.dmgMul, s, critF);
      continue;
    }
    if (basicCd <= 0) {
      basicCd = basic.cd;
      for (const e of basic.effects) applyEffect(e, 1, s, critF);
    }
  }
  function applyEffect(e, dmgMul, s, critF) {
    const per = s.atk * (e.mult || 0) * dmgMul * critF * (st.classId === "ranger" ? 1.08 : 1);
    const hits = (e.hits || 1) * (e.ticks || 1);
    const poison = e.poison ? 0.35 * e.poison : 0;
    if (e.type === "buff") {
      buffs.push({ mods: e.mods, left: e.duration });
      if (e.mods.def) { defBuffT = e.duration; defBuffAmt = e.mods.def; }
      if (e.mods.hpRegen) heal += base.hp * e.mods.hpRegen * e.duration;
      if (e.invisible) invuln += e.duration * 0.6;
      return;
    }
    if (e.type === "heal") { heal += base.hp * e.pct; return; }
    if (e.type === "summon") { allyN = e.count; allyT = e.duration; return; }
    if (e.type === "random") { // cycle through the pool so every outcome comes up equally often
      randomPick = (randomPick + 1) % e.pool.length;
      for (const x of ABILITIES[e.pool[randomPick]].effects) applyEffect(x, dmgMul, s, critF);
      return;
    }
    if (e.type === "counter") { // assume the guard catches a hit 70% of the time
      const k = 0.7, dmg = s.atk * e.mult * dmgMul * critF * k;
      single += dmg; pack += dmg * 4; invuln += 1.0 * k; cc += e.stun * k;
      return;
    }
    if (e.type === "chain") {
      const dmg = s.atk * e.mult * dmgMul * critF;
      let tot = 0, m = 1; for (let i = 0; i < Math.min(4, e.jumps + 1); i++) { tot += m; m *= e.falloff; }
      single += dmg; pack += dmg * tot; cc += e.stun * 0.5;
      return;
    }
    if (e.type === "dash" && e.invuln) invuln += 0.3;
    const one = per * (hits * shotsOnOne(e) + poison);
    const many = per * (hits + poison) * targetsInPack(e);
    single += one; pack += many;
    if (e.drain) heal += (one + many) / 2 * e.drain;
    if (e.stun || e.root) cc += (e.stun || e.root) * Math.min(1, targetsInPack(e) / 4 + 0.25);
    if (e.slow) cc += e.slow * 0.3;
  }
  // Survival: effective health over the 60s fight (health plus healing, stretched by defense,
  // by how much of the time enemies are stunned, by invulnerable dashes and by fighting range).
  const avgDef = base.def + (defBuffAmt * 6 * countBuff(kit)) / T;
  const ccShare = Math.min(0.45, cc / T);
  const invShare = Math.min(0.25, invuln / T);
  let mitig = (50 / (50 + avgDef)) * RANGE_TAKEN[st.classId] * (1 - ccShare) * (1 - invShare);
  // Talents on the defensive side.
  mitig *= (1 - (tl.dodge || 0)) * (tl.lastStand ? 0.92 : 1) * (tl.bulwark ? 0.91 : 1);
  heal += base.hp * (tl.regen || 0) * T;
  if (tl.critHeal) heal += Math.min(4, 2.2 * base.crit / 100) * tl.critHeal * base.hp * T;
  const incoming = 9 + 1.6 * (st.level - 1);
  if (tl.thorns) { const r = incoming * tl.thorns * (RANGE_TAKEN[st.classId] < 1 ? 0.5 : 1); single += r * T * 0.5; pack += r * T; }
  const surv = (base.hp + heal) / mitig / 10; // ÷10 just to keep the numbers small
  const pv = PASSIVE[st.classId] || {};
  return { single: (single / T) * (pv.single || 1), pack: (pack / T) * (pv.pack || 1), surv: surv * (pv.surv || 1) };
}
function countBuff(kit) { let n = 0; for (const k of kit) for (const e of k.a.effects) if (e.type === "buff" && e.mods.def) n += 60 / (k.a.cd * k.pow.cdMul) / 6; return n; }
function rankOf(a) { const t = a.effects[0].type; return t === "buff" ? 0 : t === "summon" ? 1 : t === "heal" ? 3 : 2; }

// A character at a level: all points spent, two branches taken deep.
function buildAt(classId, level, deep = [0, 1]) {
  const st = { classId, level, ranks: {}, equipment: {}, unlocked: [], skillPoints: 0 };
  let pts = level - 1;
  const tree = skillTree(classId);
  const order = [];
  for (const b of deep) for (let tier = 1; tier <= 8; tier++) order.push([b, tier]);
  for (let b = 0; b < 3; b++) if (!deep.includes(b)) for (let tier = 1; tier <= 8; tier++) order.push([b, tier]);
  for (const [b, tier] of order) {
    const n = tree.find((x) => x.branch === b && x.tier === tier);
    if (!n) continue;
    while (pts > 0 && (st.ranks[n.id] || 0) < n.maxRank) { st.ranks[n.id] = (st.ranks[n.id] || 0) + 1; pts--; if (n.unlock) st.unlocked.push(n.unlock); }
  }
  return st;
}

function best(classId, level) {
  const cls = CLASSES[classId];
  let top = null;
  for (const deep of [[0, 1], [0, 2], [1, 2]]) {
    const st = buildAt(classId, level, deep);
    const pool = [...cls.abilities, ...st.unlocked];
    for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) for (let k = j + 1; k < pool.length; k++) {
      const r = simulate(st, [pool[i], pool[j], pool[k]]);
      r.power = Math.sqrt(r.single * r.pack) * r.surv;
      r.loadout = [pool[i], pool[j], pool[k]];
      if (!top || r.power > top.power) top = r;
    }
  }
  return top;
}

export function report(levels = [1, 10, 20, 30]) {
  const out = {};
  for (const L of levels) {
    const rows = CLASS_ORDER.map((c) => [c, best(c, L)]);
    const avg = rows.reduce((a, [, r]) => a + r.power, 0) / rows.length;
    out[L] = rows.map(([c, r]) => ({ c, single: r.single, pack: r.pack, surv: r.surv, rel: r.power / avg, loadout: r.loadout }));
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = report();
  for (const [L, rows] of Object.entries(r)) {
    console.log(`\nLevel ${L}`);
    console.log("class        single   pack   surv(s)  power");
    for (const x of rows) console.log(`${x.c.padEnd(12)} ${x.single.toFixed(1).padStart(6)} ${x.pack.toFixed(1).padStart(6)} ${x.surv.toFixed(1).padStart(8)}  ${(x.rel * 100).toFixed(0).padStart(4)}%   ${x.loadout.join(", ")}`);
  }
}
