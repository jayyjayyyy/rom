import { generateFloor, reachable, FLOOR } from "../src/world/dungeon.js";

let fails = 0, secrets = 0, eligible = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.error("FAIL", msg); } };

for (let floor = 1; floor <= 24; floor++) {
  for (let seed = 1; seed <= 150; seed++) {
    const m = generateFloor(floor, seed * 7919 + floor);
    const tag = `floor ${floor} seed ${seed}`;
    if (floor % 5 === 0) { check(m.rest && m.spots.trader && m.spots.bonfire && m.spots.teleporter, `${tag} rest floor`); continue; }
    const start = m.start;
    if (floor >= 2) eligible++;
    const seen = reachable(m, start.cx, start.cy);
    let floorTiles = 0, reached = 0;
    for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === FLOOR) { floorTiles++; if (seen[i]) reached++; }
    check(floorTiles === reached, `${tag}: ${floorTiles - reached} tiles unreachable`);
    check(m.bossRoom && m.bossRoom !== start, `${tag}: boss room missing or is start`);
    check(m.miniRoom && m.miniRoom !== m.bossRoom && m.miniRoom !== start, `${tag}: bad mini-boss room`);
    check(m.gates.length > 0, `${tag}: no boss gates`);
    // With the gates closed, the boss room is cut off from the rest of the floor.
    const blocked = new Set(m.gates.map((g) => g.y * m.w + g.x));
    const sealed = reachable(m, start.cx, start.cy, blocked);
    const b = m.bossRoom;
    check(!sealed[b.cy * m.w + b.cx], `${tag}: boss room reachable with gates closed`);
    // ...and every other room is still reachable (gates only seal the boss room).
    for (const r of m.rooms) if (r !== b) check(sealed[r.cy * m.w + r.cx], `${tag}: room ${r.index} cut off by gates`);
    check(m.rooms.length >= 8, `${tag}: only ${m.rooms.length} rooms`);
    // Secret vault: sealed off until the seal opens, then reachable; dials and clues on walkable tiles.
    if (m.secret) {
      secrets++;
      const sec = m.secret, w = m.w, seal = new Set(sec.seal.map((t) => t.y * w + t.x));
      const closed = reachable(m, start.cx, start.cy, seal);
      check(!closed[sec.room.cy * w + sec.room.cx], `${tag}: vault reachable without opening the seal`);
      check(seen[sec.room.cy * w + sec.room.cx], `${tag}: vault unreachable after opening`);
      for (const t of [...sec.dials, ...sec.clues]) check(m.tiles[t.y * w + t.x] === FLOOR && closed[t.y * w + t.x], `${tag}: dial/clue not reachable`);
      check(new Set(sec.clues.map((c) => c.room)).size === 3 && !sec.clues.some((c) => c.room === sec.host || c.room === m.bossRoom.index), `${tag}: clues must be in 3 other rooms`);
      check(sec.code.length === 3, `${tag}: code`);
      for (const r of m.rooms) if (r !== b) check(closed[r.cy * w + r.cx], `${tag}: seal cuts off room ${r.index}`);
    }
  }
}
check(secrets / eligible > 0.25, `secret vaults too rare: ${secrets}/${eligible}`);
console.log(fails ? `dungeon: ${fails} failures` : `dungeon: all checks passed (24 floors x 150 seeds, ${secrets} secret vaults on ${eligible} eligible floors)`);
process.exit(fails ? 1 : 0);
