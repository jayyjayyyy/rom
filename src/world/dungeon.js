import { makeRng, randInt, pick, shuffle } from "../game/rng.js";

// Pure floor layout (no 3D). Tiles: 0 = wall, 1 = floor.
// Rooms sit in a 5x5 grid of cells joined by 3-wide corridors.
// The boss room is always a dead end (one way in), so locking its doorway seals it.

export const GRID = 5;
export const CELL = 13;
export const WALL = 0, FLOOR = 1;

export function isRestFloor(floor) { return floor % 5 === 0; }

export function generateFloor(floor, seed) {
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

  // 7. Challenge room (from floor 2): a normal room that locks while you fight waves.
  let challengeRoom = null, challengeGates = [];
  const spare = rooms.filter((r) => r.kind === "normal");
  if (floor >= 2 && spare.length >= 2 && rng() < 0.6) {
    challengeRoom = pick(rng, spare);
    challengeRoom.kind = "challenge";
    challengeGates = doorways(tiles, size, challengeRoom);
  }

  // 8. Shrine: sits in a normal room about half the time.
  const shrineRooms = rooms.filter((r) => r.kind === "normal");
  const shrineRoom = shrineRooms.length && rng() < 0.55 ? pick(rng, shrineRooms) : null;

  // 9. Secret room behind a cracked wall, in an empty grid cell next to a normal room.
  const hidden = new Uint8Array(size * size);
  const secret = rng() < 0.5 ? carveSecret(rng, tiles, roomOf, hidden, size, cells, rooms, chosen, key) : null;

  return { floor, seed, w: size, h: size, tiles, roomOf, rooms, edges, start: rooms[0], bossRoom: boss, miniRoom: mini, gates, rest: false,
    challengeRoom, challengeGates, shrineRoom, secret, hidden };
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
function carveSecret(rng, tiles, roomOf, hidden, size, cells, rooms, chosen, key) {
  const options = [];
  for (const r of rooms) {
    if (r.kind !== "normal") continue;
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
    const room = { index: rooms.length, x, y, w, h, cx: x + 2, cy: y + 2, kind: "secret" };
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
    for (const [tx, ty] of path) { tiles[ty * size + tx] = FLOOR; hidden[ty * size + tx] = 1; }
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
