import { FLOOR } from "./dungeon.js";
import { makeRng, randInt, pick, shuffle } from "../game/rng.js";

// Where traps, hazards and puzzle rooms go on a floor. Pure data (tile coordinates),
// so it can be tested without 3D. The game turns this into meshes in game/hazards.js.
//
// Hazards:  spikes (rows across rooms and corridors) · arrow plates in corridors (floor 2+)
//           flame vents (floor 4+) · saw blades that run across rooms (floor 7+)
// Puzzles:  rune memory plates · brazier trial · cursed chest ambush (floor 3+)
//           Each one guards a treasure chest. Deeper floors get more of everything.

export const HAZARD_FROM = { spikes: 1, arrows: 2, vents: 4, saw: 7 };
export const PUZZLE_FROM = { runes: 1, braziers: 1, cursed: 3 };

export function planHazards(map, floor, seed) {
  const plan = { hazards: [], puzzles: [] };
  if (map.rest) return plan;
  const rng = makeRng(seed);
  const W = map.w;
  const idx = (x, y) => y * W + x;
  const isFloor = (x, y) => x >= 0 && y >= 0 && x < W && y < map.h && map.tiles[idx(x, y)] === FLOOR;
  const used = new Set();
  const start = map.start, boss = map.bossRoom;
  // Keep the spawn point, the boss room and its doorway clear.
  const keepClear = (x, y) =>
    Math.abs(x - start.cx) + Math.abs(y - start.cy) < 6 ||
    (x >= boss.x - 2 && x < boss.x + boss.w + 2 && y >= boss.y - 2 && y < boss.y + boss.h + 2);
  // Secret vault: its dials and clue tablets are taken, and nothing goes in its host room or inside it.
  const sec = map.secret;
  if (sec) for (const t of [...sec.dials, ...sec.clues, ...sec.seal]) used.add(idx(t.x, t.y));
  const sanc = map.sanctum;
  const secretTiles = new Set([...(sec ? sec.tiles : []), ...(sanc ? sanc.tiles : []), ...(sanc ? sanc.pillars.map((t) => idx(t.x, t.y)) : [])]);
  const free = (x, y) => isFloor(x, y) && !used.has(idx(x, y)) && !keepClear(x, y) && !secretTiles.has(idx(x, y)) && !(sec && map.roomOf[idx(x, y)] === sec.host) && !(sanc && map.roomOf[idx(x, y)] === sanc.host);
  const take = (x, y) => used.add(idx(x, y));

  const normal = shuffle(rng, map.rooms.filter((r) => r.kind === "normal" && !r.secretHost));

  // ---------- puzzles ----------
  let puzzleCount = 1;
  if (floor >= 12) puzzleCount = 2;
  else if (floor >= 6 && rng() < 0.5) puzzleCount = 2;
  const kinds = Object.keys(PUZZLE_FROM).filter((k) => floor >= PUZZLE_FROM[k]);
  // Try rooms in turn until enough puzzles fit (a room can be too cramped for one).
  for (const room of normal) {
    if (plan.puzzles.length >= puzzleCount) break;
    const type = pick(rng, kinds);
    const p = placePuzzle(type, room, floor, free, take) || (floor >= PUZZLE_FROM.cursed ? placePuzzle("cursed", room, floor, free, take) : null);
    if (p) { room.puzzle = p.type; plan.puzzles.push(p); }
  }

  // ---------- room hazards ----------
  const roomChance = Math.min(0.5, 0.2 + floor * 0.02);
  const roomTypes = ["spikes", "vents", "saw"].filter((t) => floor >= HAZARD_FROM[t]);
  for (const room of normal) {
    if (room.puzzle || rng() > roomChance) continue;
    const n = floor >= 14 && rng() < 0.25 ? 2 : 1;
    for (const type of shuffle(rng, [...roomTypes]).slice(0, n)) {
      const h = placeRoomHazard(type, room, floor, rng, free, take);
      if (h) plan.hazards.push(h);
    }
  }

  // ---------- corridors ----------
  // A corridor tile in the middle of a 3-wide passage, and which way the passage runs.
  const corridors = [];
  for (let y = 2; y < map.h - 2; y++) for (let x = 2; x < W - 2; x++) {
    if (map.roomOf[idx(x, y)] !== -1 || !free(x, y)) continue;
    // Passage runs along z (walls left and right of it): arrows fly along x.
    if (isFloor(x - 1, y) && isFloor(x + 1, y) && !isFloor(x - 2, y) && !isFloor(x + 2, y) && isFloor(x, y - 1) && isFloor(x, y + 1) && map.roomOf[idx(x, y - 1)] === -1 && map.roomOf[idx(x, y + 1)] === -1) corridors.push({ x, y, axis: "x" });
    else if (isFloor(x, y - 1) && isFloor(x, y + 1) && !isFloor(x, y - 2) && !isFloor(x, y + 2) && isFloor(x - 1, y) && isFloor(x + 1, y) && map.roomOf[idx(x - 1, y)] === -1 && map.roomOf[idx(x + 1, y)] === -1) corridors.push({ x, y, axis: "z" });
  }
  shuffle(rng, corridors);
  const across = (c) => (c.axis === "x" ? [[c.x - 1, c.y], [c.x, c.y], [c.x + 1, c.y]] : [[c.x, c.y - 1], [c.x, c.y], [c.x, c.y + 1]]);
  // Keep corridor traps apart from each other.
  const spaced = (c) => !plan.hazards.some((h) => (h.type === "arrows" || h.type === "cspikes") && Math.abs(h.x - c.x) + Math.abs(h.y - c.y) < 6);

  let arrows = floor >= HAZARD_FROM.arrows ? Math.min(4, 1 + Math.floor(floor / 5)) : 0;
  let strips = Math.min(3, 1 + Math.floor(floor / 7));
  for (const c of corridors) {
    if (!arrows && !strips) break;
    if (!spaced(c) || !across(c).every(([x, y]) => free(x, y))) continue;
    if (arrows && (rng() < 0.5 || !strips)) {
      take(c.x, c.y);
      plan.hazards.push({ type: "arrows", x: c.x, y: c.y, axis: c.axis, side: rng() < 0.5 ? -1 : 1 });
      arrows--;
    } else if (strips) {
      // A row of spikes across the whole corridor: wait for it to drop, then go.
      const tiles = across(c).map(([x, y]) => { take(x, y); return { x, y, phase: 0 }; });
      plan.hazards.push({ type: "cspikes", x: c.x, y: c.y, tiles, period: spikePeriod(floor), offset: rng() * 3 });
      strips--;
    }
  }
  return plan;
}

const spikePeriod = (floor) => Math.max(2.4, 3.2 - floor * 0.03);

function placeRoomHazard(type, r, floor, rng, free, take) {
  if (type === "spikes") {
    // One or two rows of spikes across the room that rise in a wave, so there's a moving gap.
    const rows = floor >= 14 && r.h >= 8 && rng() < 0.3 ? 2 : 1;
    const tiles = [];
    const horiz = rng() < 0.5;
    const span = horiz ? r.h : r.w;
    const lines = new Set();
    for (let k = 0; k < rows; k++) lines.add(randInt(rng, 1, span - 2));
    const offset = rng() * 3;
    for (const line of lines) {
      const len = horiz ? r.w : r.h;
      for (let i = 0; i < len; i++) {
        const x = horiz ? r.x + i : r.x + line, y = horiz ? r.y + line : r.y + i;
        if (!free(x, y)) continue;
        take(x, y); tiles.push({ x, y, phase: i * 0.22 });
      }
    }
    return tiles.length >= 3 ? { type: "spikes", tiles, period: spikePeriod(floor), offset } : null;
  }
  if (type === "vents") {
    const n = Math.min(4, 2 + Math.floor(floor / 8));
    const vents = [];
    for (let tries = 0; tries < 40 && vents.length < n; tries++) {
      const x = randInt(rng, r.x + 1, r.x + r.w - 2), y = randInt(rng, r.y + 1, r.y + r.h - 2);
      if (!free(x, y) || vents.some((v) => Math.abs(v.x - x) + Math.abs(v.y - y) < 2)) continue;
      take(x, y); vents.push({ x, y, phase: rng() * 4 });
    }
    return vents.length ? { type: "vents", vents, period: Math.max(3, 4.2 - floor * 0.04) } : null;
  }
  if (type === "saw") {
    // A blade that runs back and forth along a groove across the room.
    const horiz = r.w >= r.h;
    for (let tries = 0; tries < 8; tries++) {
      const line = horiz ? randInt(rng, r.y + 1, r.y + r.h - 2) : randInt(rng, r.x + 1, r.x + r.w - 2);
      const a = horiz ? { x: r.x, y: line } : { x: line, y: r.y };
      const b = horiz ? { x: r.x + r.w - 1, y: line } : { x: line, y: r.y + r.h - 1 };
      const tiles = [];
      for (let i = 0; ; i++) { const x = horiz ? a.x + i : a.x, y = horiz ? a.y : a.y + i; tiles.push([x, y]); if (x === b.x && y === b.y) break; }
      if (!tiles.every(([x, y]) => free(x, y))) continue;
      tiles.forEach(([x, y]) => take(x, y));
      return { type: "saw", from: a, to: b, speed: Math.min(6.5, 3.4 + floor * 0.1), phase: rng() };
    }
    return null;
  }
  return null;
}

function placePuzzle(type, r, floor, free, take) {
  const cx = r.cx, cy = r.cy;
  if (type === "runes") {
    const chest = { x: cx, y: r.y + 1 };
    // Four rune plates in a row near the far wall, a rune stone in the middle that shows the order.
    const row = Math.min(r.y + r.h - 2, cy + 2);
    const plates = [0, 1, 2, 3].map((i) => ({ x: Math.round(r.x + 1 + (i * (r.w - 3)) / 3), y: row }));
    const pedestal = { x: cx, y: cy };
    const all = [chest, pedestal, ...plates];
    if (new Set(all.map((t) => `${t.x},${t.y}`)).size !== all.length || !all.every((t) => free(t.x, t.y))) return null;
    all.forEach((t) => take(t.x, t.y));
    return { type, room: r.index, chest, pedestal, plates, length: Math.min(6, 3 + Math.floor(floor / 5)) };
  }
  if (type === "braziers") {
    // Light all four before the first one burns out.
    const braziers = [[r.x + 1, r.y + 1], [r.x + r.w - 2, r.y + 1], [r.x + 1, r.y + r.h - 2], [r.x + r.w - 2, r.y + r.h - 2]].map(([x, y]) => ({ x, y }));
    const c = { x: cx, y: cy };
    const all = [c, ...braziers];
    if (!all.every((t) => free(t.x, t.y))) return null;
    all.forEach((t) => take(t.x, t.y));
    return { type, room: r.index, chest: c, braziers, burn: Math.max(7, 16 - floor * 0.35) };
  }
  if (type === "cursed") {
    // Opening it calls two waves of monsters. Beat them and the chest is yours.
    const c = { x: cx, y: cy };
    if (!free(c.x, c.y)) return null;
    take(c.x, c.y);
    return { type, room: r.index, chest: c, waves: 2, waveSize: Math.min(7, 3 + Math.floor(floor / 4)) };
  }
  return null;
}
