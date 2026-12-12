import { generateFloor, reachable, FLOOR } from "../src/world/dungeon.js";

let fails = 0, secrets = 0, challenges = 0;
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
    // Secret room: hidden behind its plug, reachable once the wall breaks.
    if (m.secret) {
      secrets++;
      const sr = m.secret.room, plug = new Set(m.secret.plug.map((t) => t.y * m.w + t.x));
      check(m.secret.plug.length === 3, `${tag}: secret plug should be 3 tiles`);
      const shut = reachable(m, start.cx, start.cy, plug);
      check(!shut[sr.cy * m.w + sr.cx], `${tag}: secret room reachable without breaking the wall`);
      for (let i = 0; i < m.tiles.length; i++) if (m.hidden[i]) check(!shut[i] || plug.has(i), `${tag}: hidden tile ${i} reachable`);
      check(!m.rooms.some((r) => r.kind === "boss" && r.index === m.secret.from), `${tag}: secret next to boss room`);
    }
    if (m.challengeRoom) {
      challenges++;
      check(m.challengeRoom.kind === "challenge" && m.challengeGates.length > 0, `${tag}: challenge room has no doors`);
      const shut = reachable(m, m.challengeRoom.cx, m.challengeRoom.cy, new Set(m.challengeGates.map((g) => g.y * m.w + g.x)));
      check(!shut[start.cy * m.w + start.cx], `${tag}: challenge room not sealed by its gates`);
    }
  }
}
check(secrets > 1200, `secret rooms too rare (${secrets})`);
check(challenges > 1000, `challenge rooms too rare (${challenges})`);
console.log(fails ? `dungeon: ${fails} failures` : "dungeon: all checks passed (24 floors x 150 seeds)");
process.exit(fails ? 1 : 0);
