import { makeRng, randInt, pick, shuffle } from "../game/rng.js";

// Pure floor layout (no 3D). Tiles: 0 = wall, 1 = floor.
// Rooms sit in a 5x5 grid of cells joined by 3-wide corridors.
// The boss room is always a dead end (one way in), so locking its doorway seals it.

export const GRID = 5;
export const CELL = 13;
export const WALL = 0, FLOOR = 1;

export function isRestFloor(floor) { return floor % 5 === 0; }

export function generateFloor(floor, seed, opts = {}) {
  const rng = makeRng(seed);
  if (isRestFloor(floor)) return restFloor();
  const size = GRID * CELL;
  const tiles = new Uint8Array(size * size);
  const roomOf = new Int16Array(size * size).fill(-1);
  const want = Math.min(8 + Math.floor(floor / 2), 14);

  // 1. Random walk over the cell grid to pick connected cells.
  const key = (cx, cy) => cy * GRID + cx;
  const chosen = new Map(); // key -> index
  const cells = [];
  const edges = [];
  let cur = { cx: randInt(rng, 0, GRID - 1), cy: randInt(rng, 0, GRID - 1) };
  chosen.set(key(cur.cx, cur.cy), 0); cells.push(cur);
  let guard = 0;
  while (cells.length < want && guard++ < 5000) {
    // Branch from a random existing cell so the map isn't one long snake.
    const from = rng() < 0.6 ? cells[cells.length - 1] : pick(rng, cells);
    const dirs = shuffle(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
    for (const [dx, dy] of dirs) {
      const nx = from.cx + dx, ny = from.cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || chosen.has(key(nx, ny))) continue;
      chosen.set(key(nx, ny), cells.length);
      edges.push([chosen.get(key(from.cx, from.cy)), cells.length]);
      cells.push({ cx: nx, cy: ny });
      break;
    }
  }

  const degree = () => { const d = new Array(cells.length).fill(0); for (const [a, b] of edges) { d[a]++; d[b]++; } return d; };
  const dist = bfs(cells.length, edges, 0);

  // 2. Boss room: a random dead end, weighted toward the far side of the map.
  let deg = degree();
  let leaves = cells.map((_, i) => i).filter((i) => i !== 0 && deg[i] === 1);
  if (!leaves.length) leaves = [cells.length - 1];
  leaves.sort((a, b) => dist[b] - dist[a]);
  const bossIdx = leaves[Math.floor(rng() * Math.min(leaves.length, 3))];

  // 3. A few extra connections for loops (never into the boss room).
  for (let i = 0; i < cells.length; i++) {
    for (let j = i + 1; j < cells.length; j++) {
      if (i === bossIdx || j === bossIdx) continue;
      const a = cells[i], b = cells[j];
      if (Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy) !== 1) continue;
      if (edges.some(([p, q]) => (p === i && q === j) || (p === j && q === i))) continue;
      if (rng() < 0.18) edges.push([i, j]);
    }
  }

  // 4. Rooms inside their cells.
  const rooms = cells.map((c, i) => {
    const big = i === bossIdx;
    const w = big ? randInt(rng, 10, 11) : randInt(rng, 6, 10);
    const h = big ? randInt(rng, 10, 11) : randInt(rng, 6, 10);
    const x = c.cx * CELL + randInt(rng, 1, CELL - w - 1);
    const y = c.cy * CELL + randInt(rng, 1, CELL - h - 1);
    return { index: i, x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2), kind: "normal" };
  });
  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { tiles[y * size + x] = FLOOR; roomOf[y * size + x] = r.index; }
  }

  // 5. Corridors (3 wide, L-shaped) along each edge.
  const carve = (x, y) => {
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const tx = x + ox, ty = y + oy;
      if (tx > 0 && ty > 0 && tx < size - 1 && ty < size - 1) tiles[ty * size + tx] = FLOOR;
    }
  };
  for (const [ai, bi] of edges) {
    const a = rooms[ai], b = rooms[bi];
    let x = a.cx, y = a.cy;
    const horizFirst = cells[ai].cy === cells[bi].cy;
    if (horizFirst) {
      while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); }
      while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); }
    } else {
      while (y !== b.cy) { carve(x, y); y += Math.sign(b.cy - y); }
      while (x !== b.cx) { carve(x, y); x += Math.sign(b.cx - x); }
    }
    carve(x, y);
  }

  // 6. Room roles.
  rooms[0].kind = "start";
  rooms[bossIdx].kind = "boss";
  const others = rooms.filter((r) => r.kind === "normal");
  // Mini-boss: a random room that isn't next to the start.
  const farEnough = others.filter((r) => dist[r.index] >= 2);
  const mini = pick(rng, farEnough.length ? farEnough : others);
  mini.kind = "miniboss";

  // Doorway tiles of the boss room: walkable tiles just outside its edge.
  const boss = rooms[bossIdx];
  const gates = [];
  for (let y = boss.y - 1; y <= boss.y + boss.h; y++) {
    for (let x = boss.x - 1; x <= boss.x + boss.w; x++) {
      const inside = x >= boss.x && x < boss.x + boss.w && y >= boss.y && y < boss.y + boss.h;
      if (!inside && tiles[y * size + x] === FLOOR) gates.push({ x, y });
    }
  }

  const map = { floor, seed, w: size, h: size, tiles, roomOf, rooms, edges, start: rooms[0], bossRoom: boss, miniRoom: mini, gates, rest: false, secret: null };
  // 7. A secret vault, sealed off behind a wall, on the floors the run picked for one (see vaultFloors).
  //    Or, on Mythic Sanctum floors (see sanctumFloors), the two-chamber sanctum instead.
  if (opts.sanctum) map.sanctum = placeSanctum(rng, map, cells, chosen, key);
  else if (opts.secret) map.secret = placeSecret(rng, map, cells, chosen, key);

  // 8. Challenge room (from floor 2): a normal room that locks while you fight waves.
  //    Never a vault/sanctum host, so its doors can't touch their seals.
  const spare = rooms.filter((r) => r.kind === "normal" && !r.secretHost);
  map.challengeRoom = null; map.challengeGates = [];
  if (floor >= 2 && spare.length >= 2 && rng() < 0.6) {
    map.challengeRoom = pick(rng, spare);
    map.challengeRoom.kind = "challenge";
    map.challengeGates = doorways(tiles, size, map.challengeRoom);
  }
  // 9. Shrine: sits in a normal room about half the time.
  const shrineRooms = rooms.filter((r) => r.kind === "normal" && !r.secretHost);
  map.shrineRoom = shrineRooms.length && rng() < 0.55 ? pick(rng, shrineRooms) : null;
  // 10. Cracked wall: a small hidden room in a still-empty grid cell (after the vault/sanctum took theirs).
  map.hidden = new Uint8Array(size * size);
  map.crack = rng() < 0.5 ? carveCrack(rng, tiles, roomOf, map.hidden, size, cells, rooms, chosen, key) : null;
  return map;
}

// ---------------- Secret vault ----------------
// A hidden room in an unused grid cell next to an ordinary room (the "host"), joined by a short
// straight corridor whose mouth is sealed by a wall. Three dials stand in front of the seal;
// three clue tablets, in other rooms, say which symbol each dial must show.
// Four dials stand in front of the seal; four clue tablets elsewhere tell you how to set them.
// Two tablets name a dial's symbol outright, the other two only relate a dial to another one
// ("same as the red dial", "the symbol after the green dial's"), and one tablet sits in the
// mini-boss's room, sealed until it falls.
export const SECRET_SYMBOLS = ["Moon", "Sun", "Star", "Flame", "Skull", "Eye"];
export const DIAL_COLORS = ["red", "green", "blue", "gold"];

// Which floors of a run get a vault: candidates come every 5-10 floors, and each one has a 50%
// chance. A candidate that lands on a rest floor moves to the next floor.
export function vaultFloors(runSeed, upTo = 300) {
  const rng = makeRng((runSeed * 13 + 5) >>> 0), out = new Set();
  for (let f = randInt(rng, 5, 10); f <= upTo; f += randInt(rng, 5, 10)) {
    const at = isRestFloor(f) ? f + 1 : f;
    if (rng() < 0.5) out.add(at);
  }
  return out;
}

// The combination and the four clues. order[0], order[1] are named outright; order[2] and
// order[3] are tied to a dial that comes before them.
function makeCode(rng) {
  const order = shuffle(rng, [0, 1, 2, 3]), code = [0, 0, 0, 0], clues = [];
  for (let k = 0; k < 4; k++) {
    const dial = order[k];
    if (k < 2) { code[dial] = randInt(rng, 0, SECRET_SYMBOLS.length - 1); clues.push({ dial, kind: "is" }); continue; }
    const ref = order[randInt(rng, 0, k - 1)], kind = rng() < 0.5 ? "same" : "next";
    code[dial] = kind === "same" ? code[ref] : (code[ref] + 1) % SECRET_SYMBOLS.length;
    clues.push({ dial, kind, ref });
  }
  return { code, clues };
}

function placeSecret(rng, map, cells, chosen, key) {
  const { w: size, tiles, roomOf, rooms } = map;
  const at = (x, y) => tiles[y * size + x];
  const hosts = shuffle(rng, rooms.filter((r) => r.kind === "normal"));
  for (const host of hosts) {
    const c = cells[host.index];
    for (const [dx, dy] of shuffle(rng, [[1, 0], [-1, 0], [0, 1], [0, -1]])) {
      const nx = c.cx + dx, ny = c.cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || chosen.has(key(nx, ny))) continue;
      const horiz = dx !== 0;
      const w = randInt(rng, 6, 7), h = randInt(rng, 6, 7);
      // Line the vault up with the host's centre row/column so the corridor runs straight.
      let x, y;
      if (horiz) { x = nx * CELL + randInt(rng, 2, CELL - w - 2); y = Math.max(ny * CELL + 1, Math.min(ny * CELL + CELL - h - 1, host.cy - randInt(rng, 2, h - 3))); }
      else { y = ny * CELL + randInt(rng, 2, CELL - h - 2); x = Math.max(nx * CELL + 1, Math.min(nx * CELL + CELL - w - 1, host.cx - randInt(rng, 2, w - 3))); }
      const line = horiz ? host.cy : host.cx;
      if (horiz ? line < y + 1 || line > y + h - 2 : line < x + 1 || line > x + w - 2) continue;
      // Corridor from just outside the host to just outside the vault.
      const from = horiz ? (dx > 0 ? host.x + host.w : host.x - 1) : (dy > 0 ? host.y + host.h : host.y - 1);
      const to = horiz ? (dx > 0 ? x - 1 : x + w) : (dy > 0 ? y - 1 : y + h);
      const corridor = [];
      for (let t = from; ; t += horiz ? dx : dy) {
        for (let o = -1; o <= 1; o++) corridor.push(horiz ? [t, line + o] : [line + o, t]);
        if (t === to) break;
        if (Math.abs(t - from) > CELL * 2) break;
      }
      const vault = [];
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) vault.push([xx, yy]);
      // Everything new (plus a one-tile margin) must be solid rock, except where the corridor meets the host.
      const fresh = new Set([...corridor, ...vault].map(([a, b]) => b * size + a));
      let ok = true;
      for (const [a, b] of [...corridor, ...vault]) {
        if (a < 2 || b < 2 || a >= size - 2 || b >= size - 2) { ok = false; break; }
        for (let oy = -1; oy <= 1 && ok; oy++) for (let ox = -1; ox <= 1 && ok; ox++) {
          const xx = a + ox, yy = b + oy, i = yy * size + xx;
          if (fresh.has(i) || at(xx, yy) !== FLOOR) continue;
          if (roomOf[i] === host.index) continue; // touching the host room is the whole point
          ok = false;
        }
      }
      if (!ok) continue;
      for (const [a, b] of [...corridor, ...vault]) { tiles[b * size + a] = FLOOR; roomOf[b * size + a] = -2; }
      // The seal: the corridor's first slice, right against the host room.
      const seal = corridor.slice(0, 3).map(([a, b]) => ({ x: a, y: b }));
      // Dials: a 2x2 block in front of the seal, inside the host, clear of the corridor mouth.
      const dials = [[3, -2], [3, 2], [5, -2], [5, 2]].map(([depth, o]) => (horiz ? { x: from - dx * depth, y: line + o } : { x: line + o, y: from - dy * depth }));
      // Clue tablets in four other rooms: always one in the mini-boss's room, never the boss room or the host.
      const others = shuffle(rng, rooms.filter((r) => r !== host && r.kind !== "boss" && r.kind !== "miniboss"));
      const mini = rooms.find((r) => r.kind === "miniboss");
      if (others.length < 3 || !mini || mini === host) continue;
      const { code, clues: told } = makeCode(rng);
      const clueRooms = shuffle(rng, [mini, ...others.slice(0, 3)]);
      const clues = told.map((t, k) => {
        const r = clueRooms[k], corner = randInt(rng, 0, 3);
        return { ...t, x: corner % 2 ? r.x + r.w - 2 : r.x + 1, y: corner < 2 ? r.y + 1 : r.y + r.h - 2, room: r.index, sealed: r === mini };
      });
      host.secretHost = true;
      const room = { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
      return { room, host: host.index, seal, dials, clues, code, side: [dx, dy], tiles: [...fresh] };
    }
  }
  return null;
}

// ---------------- Mythic Sanctum ----------------
// Two hidden chambers chained off an ordinary room: host → seal 1 → Antechamber → seal 2 → Inner
// Sanctum. Seal 1 opens when four soul pillars (in four other rooms) are lit in the order shown
// on the seal. The Antechamber holds a three-way swarm; then four rune plates there must repeat
// the sequence the inner seal flashes. The Inner Sanctum holds three mini-bosses, then a Keeper
// (a boss) that drops a Mythic weapon attuned to your class.
export const PILLAR_COLORS = ["red", "green", "blue", "gold"];

// Which floors of a run have a sanctum: the first on a random floor from 6 to 14, then one every
// 10-20 floors. Never a rest floor (it moves to the next floor).
export function sanctumFloors(runSeed, upTo = 300) {
  const rng = makeRng((runSeed * 31 + 17) >>> 0), out = new Set();
  for (let f = randInt(rng, 6, 14); f <= upTo; f += randInt(rng, 10, 20)) out.add(isRestFloor(f) ? f + 1 : f);
  return out;
}

// Plans a room in grid cell (nx, ny), lined up with `host` along direction (dx, dy), and the
// straight 3-wide corridor joining them. Nothing is written; returns null if it doesn't fit.
// isHostTile(i): floor tiles the new area may touch (the host's own tiles).
function planAnnex(rng, map, host, isHostTile, nx, ny, dx, dy, wr, hr) {
  const { w: size, tiles } = map;
  const at = (x, y) => tiles[y * size + x];
  if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) return null;
  const horiz = dx !== 0;
  const w = randInt(rng, wr[0], wr[1]), h = randInt(rng, hr[0], hr[1]);
  let x, y;
  if (horiz) { x = nx * CELL + randInt(rng, 2, CELL - w - 2); y = Math.max(ny * CELL + 1, Math.min(ny * CELL + CELL - h - 1, host.cy - randInt(rng, 2, h - 3))); }
  else { y = ny * CELL + randInt(rng, 2, CELL - h - 2); x = Math.max(nx * CELL + 1, Math.min(nx * CELL + CELL - w - 1, host.cx - randInt(rng, 2, w - 3))); }
  const line = horiz ? host.cy : host.cx;
  if (horiz ? line < y + 1 || line > y + h - 2 : line < x + 1 || line > x + w - 2) return null;
  const from = horiz ? (dx > 0 ? host.x + host.w : host.x - 1) : (dy > 0 ? host.y + host.h : host.y - 1);
  const to = horiz ? (dx > 0 ? x - 1 : x + w) : (dy > 0 ? y - 1 : y + h);
  if ((to - from) * (horiz ? dx : dy) < 0) return null;
  const corridor = [];
  for (let t = from; ; t += horiz ? dx : dy) {
    for (let o = -1; o <= 1; o++) corridor.push(horiz ? [t, line + o] : [line + o, t]);
    if (t === to) break;
    if (Math.abs(t - from) > CELL * 2) return null;
  }
  const area = [];
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) area.push([xx, yy]);
  const fresh = new Set([...corridor, ...area].map(([a, b]) => b * size + a));
  for (const [a, b] of [...corridor, ...area]) {
    if (a < 2 || b < 2 || a >= size - 2 || b >= size - 2) return null;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const xx = a + ox, yy = b + oy, i = yy * size + xx;
      if (fresh.has(i) || at(xx, yy) !== FLOOR || isHostTile(i)) continue;
      return null;
    }
  }
  const room = { x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) };
  return { room, corridor, fresh, seal: corridor.slice(0, 3).map(([a, b]) => ({ x: a, y: b })), side: [dx, dy], from, line };
}

function placeSanctum(rng, map, cells, chosen, key) {
  const { w: size, tiles, roomOf, rooms } = map;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const hosts = shuffle(rng, rooms.filter((r) => r.kind === "normal"));
  for (const host of hosts) {
    const c = cells[host.index];
    for (const [dx, dy] of shuffle(rng, DIRS)) {
      const n1x = c.cx + dx, n1y = c.cy + dy;
      if (chosen.has(key(n1x, n1y))) continue;
      const A = planAnnex(rng, map, host, (i) => roomOf[i] === host.index, n1x, n1y, dx, dy, [8, 9], [8, 9]);
      if (!A) continue;
      for (const [ex, ey] of shuffle(rng, DIRS)) {
        if (ex === -dx && ey === -dy) continue;
        const n2x = n1x + ex, n2y = n1y + ey;
        if (n2x < 0 || n2y < 0 || n2x >= GRID || n2y >= GRID || chosen.has(key(n2x, n2y))) continue;
        // Temporarily carve A so B's check sees it as floor it is allowed to touch.
        for (const i of A.fresh) tiles[i] = FLOOR;
        const B = planAnnex(rng, map, A.room, (i) => A.fresh.has(i), n2x, n2y, ex, ey, [9, 9], [9, 9]);
        if (!B) { for (const i of A.fresh) tiles[i] = 0; continue; }
        // Four soul pillars in four other rooms (not the host, the boss room or the start room).
        const others = shuffle(rng, rooms.filter((r) => r !== host && r.kind !== "boss" && r !== rooms[0]));
        if (others.length < 4) { for (const i of A.fresh) tiles[i] = 0; continue; }
        for (const i of B.fresh) tiles[i] = FLOOR;
        for (const i of A.fresh) roomOf[i] = -3;
        for (const i of B.fresh) roomOf[i] = -4;
        const pillars = others.slice(0, 4).map((r, k) => {
          const corner = randInt(rng, 0, 3);
          return { color: k, x: corner % 2 ? r.x + r.w - 2 : r.x + 1, y: corner < 2 ? r.y + 1 : r.y + r.h - 2, room: r.index };
        });
        const order = shuffle(rng, [0, 1, 2, 3]);
        // Rune plates: a 2x2 block in the Antechamber, clear of both doorways.
        const a = A.room, plates = [[-2, -2], [2, -2], [-2, 2], [2, 2]].map(([ox, oy], k) => ({ color: k, x: a.cx + ox, y: a.cy + oy }));
        const sequence = Array.from({ length: 5 }, () => randInt(rng, 0, 3));
        host.secretHost = true;
        return {
          host: host.index, pillars, order, plates, sequence,
          outer: { seal: A.seal, side: A.side, room: A.room, tiles: [...A.fresh] },
          inner: { seal: B.seal, side: B.side, room: B.room, tiles: [...B.fresh] },
          tiles: [...A.fresh, ...B.fresh],
        };
      }
    }
  }
  return null;
}

// Walkable tiles just outside a room's edge (its doorways).
function doorways(tiles, size, r) {
  const out = [];
  for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) {
    const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    if (!inside && tiles[y * size + x] === FLOOR) out.push({ x, y });
  }
  return out;
}

// A small room in an unused cell, joined to a neighbouring normal room by a straight 3-wide
// corridor. The 3 corridor tiles touching the neighbour are the cracked wall ("plug"):
// they're floor in the layout, but the level blocks them until the wall is broken.
function carveCrack(rng, tiles, roomOf, hidden, size, cells, rooms, chosen, key) {
  const options = [];
  for (const r of rooms) {
    if (r.kind !== "normal" || r.secretHost) continue;
    const c = cells[r.index];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = c.cx + dx, ny = c.cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID || chosen.has(key(nx, ny))) continue;
      options.push({ r, nx, ny, dx, dy });
    }
  }
  for (const o of shuffle(rng, options)) {
    const { r, nx, ny, dx, dy } = o;
    const w = 5, h = 5, cellX = nx * CELL, cellY = ny * CELL;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    // Line the room up with the neighbour's centre so the corridor is straight.
    const x = dx ? cellX + (dx > 0 ? 2 : CELL - w - 2) : clamp(r.cx - 2, cellX + 1, cellX + CELL - w - 1);
    const y = dy ? cellY + (dy > 0 ? 2 : CELL - h - 2) : clamp(r.cy - 2, cellY + 1, cellY + CELL - h - 1);
    const room = { index: rooms.length, x, y, w, h, cx: x + 2, cy: y + 2, kind: "crack" };
    // Corridor tiles from the neighbour's edge to the secret room's edge.
    const path = [];
    if (dx) {
      const cy = r.cy;
      if (cy < y + 1 || cy > y + h - 2) continue;
      const from = dx > 0 ? r.x + r.w : x + w, to = dx > 0 ? x - 1 : r.x - 1;
      for (let tx = from; tx <= to; tx++) for (let oy = -1; oy <= 1; oy++) path.push([tx, cy + oy]);
    } else {
      const cx = r.cx;
      if (cx < x + 1 || cx > x + w - 2) continue;
      const from = dy > 0 ? r.y + r.h : y + h, to = dy > 0 ? y - 1 : r.y - 1;
      for (let ty = from; ty <= to; ty++) for (let ox = -1; ox <= 1; ox++) path.push([cx + ox, ty]);
    }
    if (!path.length) continue;
    // Everything we carve must be solid rock right now (and not on the map's border).
    const area = [...path];
    for (let ty = y - 1; ty <= y + h; ty++) for (let tx = x - 1; tx <= x + w; tx++) area.push([tx, ty]);
    // The plug: the corridor row/column touching the neighbour room.
    const edge = dx ? (dx > 0 ? r.x + r.w : r.x - 1) : (dy > 0 ? r.y + r.h : r.y - 1);
    // Past the plug, the corridor's sides must be rock too, or it would leak into another corridor.
    for (const [tx, ty] of path) {
      if (dx ? tx === edge : ty === edge) continue;
      if (dx) area.push([tx, ty - 1], [tx, ty + 1]); else area.push([tx - 1, ty], [tx + 1, ty]);
    }
    if (area.some(([tx, ty]) => tx <= 0 || ty <= 0 || tx >= size - 1 || ty >= size - 1 || tiles[ty * size + tx] === FLOOR)) continue;
    const plug = path.filter(([tx, ty]) => (dx ? tx === edge : ty === edge)).map(([tx, ty]) => ({ x: tx, y: ty }));
    for (const [tx, ty] of path) { tiles[ty * size + tx] = FLOOR; roomOf[ty * size + tx] = -5; hidden[ty * size + tx] = 1; } // -5: not a corridor for traps
    for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) { tiles[ty * size + tx] = FLOOR; roomOf[ty * size + tx] = room.index; hidden[ty * size + tx] = 1; }
    rooms.push(room);
    return { room, plug, from: r.index, dir: { x: dx, y: dy } };
  }
  return null;
}

function restFloor() {
  const size = 24;
  const tiles = new Uint8Array(size * size);
  const roomOf = new Int16Array(size * size).fill(-1);
  const room = { index: 0, x: 3, y: 4, w: 18, h: 14, kind: "rest" };
  room.cx = room.x + 9; room.cy = room.y + 7;
  for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) { tiles[y * size + x] = FLOOR; roomOf[y * size + x] = 0; }
  return {
    w: size, h: size, tiles, roomOf, rooms: [room], edges: [], start: room, bossRoom: null, miniRoom: null, gates: [], rest: true,
    spots: { spawn: { x: room.x + 3, y: room.cy }, bonfire: { x: room.cx, y: room.cy }, trader: { x: room.cx + 1, y: room.y + 2 }, teleporter: { x: room.x + room.w - 3, y: room.cy } },
  };
}

function bfs(n, edges, from) {
  const adj = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) { adj[a].push(b); adj[b].push(a); }
  const d = new Array(n).fill(Infinity); d[from] = 0;
  const q = [from];
  while (q.length) { const c = q.shift(); for (const nb of adj[c]) if (d[nb] === Infinity) { d[nb] = d[c] + 1; q.push(nb); } }
  return d;
}

// Tile-level flood fill: which floor tiles can be reached from (sx, sy)?
export function reachable(map, sx, sy, blocked = new Set()) {
  const seen = new Uint8Array(map.w * map.h);
  const q = [sy * map.w + sx]; seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop();
    const x = i % map.w, y = (i / map.w) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, ni = ny * map.w + nx;
      if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h || seen[ni] || map.tiles[ni] !== FLOOR || blocked.has(ni)) continue;
      seen[ni] = 1; q.push(ni);
    }
  }
  return seen;
}
