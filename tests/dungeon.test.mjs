import { generateFloor, reachable, FLOOR } from "../src/world/dungeon.js";

let fails = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.error("FAIL", msg); } };

for (let floor = 1; floor <= 24; floor++) {
  for (let seed = 1; seed <= 150; seed++) {
    const m = generateFloor(floor, seed * 7919 + floor);
    const tag = `floor ${floor} seed ${seed}`;
    if (floor % 5 === 0) { check(m.rest && m.spots.trader && m.spots.bonfire && m.spots.teleporter, `${tag} rest floor`); continue; }
    const start = m.start;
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
  }
}
console.log(fails ? `dungeon: ${fails} failures` : "dungeon: all checks passed (24 floors x 150 seeds)");
process.exit(fails ? 1 : 0);
