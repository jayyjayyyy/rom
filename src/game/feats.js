import { ACHIEVEMENTS } from "../data/achievements.js";

// Some heroes are unlocked by feats rather than levels. Progress is kept separately from
// the save, so starting a new game never loses it.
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

// Lore notes found, kept across runs.
export function loreFound(s = store) { const l = loadFeats(s).lore; return Array.isArray(l) ? l : []; }
export function collectLore(id, s = store) {
  const f = loadFeats(s);
  if (!Array.isArray(f.lore)) f.lore = [];
  if (!f.lore.includes(id)) f.lore.push(id);
  s.set(f);
  return f.lore.length;
}
export function setFlag(flag, s = store) { const f = loadFeats(s); f[flag] = true; s.set(f); }
export function getFlag(flag, s = store) { return !!loadFeats(s)[flag]; }

export function unlockAll(s = store) {
  const f = loadFeats(s);
  for (const id of Object.keys(LOCKED)) f.unlocked[id] = true;
  s.set(f);
}
