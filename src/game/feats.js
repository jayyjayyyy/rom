// Some heroes are unlocked by feats rather than levels. Progress is kept separately from
// the save, so starting a new game never loses it.
import { ACHIEVEMENTS } from "../data/achievements.js";

const KEY = "ashen-depths-feats-v1";

export const LOCKED = {
  deathknight: { stat: "bossDeaths", need: 10, text: "Die in a boss fight 10 times" },
  jester: { stat: "goldenKills", need: 1, text: "Defeat a golden enemy" },
  ranger: { stat: "flawlessBoss", need: 1, text: "Defeat a floor boss without taking a hit in the fight" },
};

const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } },
};

export function loadFeats(s = store) { const f = s.get(); f.unlocked ||= {}; return f; }

export function isUnlocked(classId, feats = loadFeats()) {
  return !LOCKED[classId] || !!feats.unlocked[classId];
}

export function featProgress(classId, feats = loadFeats()) {
  const L = LOCKED[classId];
  if (!L) return null;
  return { text: L.text, have: Math.min(feats[L.stat] || 0, L.need), need: L.need, done: isUnlocked(classId, feats) };
}

// Counts one feat event. Returns the class ids this just unlocked.
export function recordFeat(stat, s = store) { return trackStat(stat, 1, s).classes; }

// Adds to a counter (or, with max, raises it to at least `value`).
// Returns the hero classes and achievements that just unlocked.
export function trackStat(stat, value = 1, s = store, { max = false } = {}) {
  const f = loadFeats(s);
  f.ach ||= {};
  f[stat] = max ? Math.max(f[stat] || 0, value) : (f[stat] || 0) + value;
  const classes = [], achievements = [];
  for (const [id, L] of Object.entries(LOCKED)) {
    if (L.stat === stat && !f.unlocked[id] && f[stat] >= L.need) { f.unlocked[id] = true; classes.push(id); }
  }
  for (const a of ACHIEVEMENTS) {
    if (a.stat === stat && !f.ach[a.id] && f[stat] >= a.need) { f.ach[a.id] = true; achievements.push(a.id); }
  }
  s.set(f);
  return { classes, achievements };
}

export function achievementList(s = store) {
  const f = loadFeats(s);
  return ACHIEVEMENTS.map((a) => ({ ...a, have: Math.min(f[a.stat] || 0, a.need), done: !!f.ach?.[a.id] }));
}

export function unlockAll(s = store) {
  const f = loadFeats(s);
  for (const id of Object.keys(LOCKED)) f.unlocked[id] = true;
  s.set(f);
}

// Lore notes found, kept across runs.
export function loreFound(s = store) { return loadFeats(s).lore || []; }
export function collectLore(id, s = store) {
  const f = loadFeats(s);
  f.lore ||= [];
  if (!f.lore.includes(id)) f.lore.push(id);
  s.set(f);
  return f.lore.length;
}
export function setFlag(flag, s = store) { const f = loadFeats(s); f[flag] = true; s.set(f); }
export function getFlag(flag, s = store) { return !!loadFeats(s)[flag]; }

// ---------------- daily dungeon ----------------
const DAILY_KEY = "ashen-depths-daily";
export function todayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
export function dailySeed(key) { let h = 2166136261; for (const c of key) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
export function dailyScore(char, floor) { return Math.max(0, (floor - 1) * 100 + char.kills * 2 + char.level * 10 + (char.relics?.length || 0) * 25); }
export function dailyBest(key = todayKey()) { try { const d = JSON.parse(localStorage.getItem(DAILY_KEY) || "{}"); return d.date === key ? d : { date: key, best: 0, tries: 0 }; } catch { return { date: key, best: 0, tries: 0 }; } }
export function saveDailyScore(score, key = todayKey()) {
  const d = dailyBest(key);
  const out = { date: key, best: Math.max(d.best, score), tries: d.tries, record: score > d.best };
  try { localStorage.setItem(DAILY_KEY, JSON.stringify({ date: key, best: out.best, tries: d.tries })); } catch { /* ignore */ }
  return out;
}
export function countDailyTry(key = todayKey()) { const d = dailyBest(key); try { localStorage.setItem(DAILY_KEY, JSON.stringify({ ...d, tries: d.tries + 1 })); } catch { /* ignore */ } }
