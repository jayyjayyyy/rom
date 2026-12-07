import { generateFloor, reachable, FLOOR, vaultFloors, isRestFloor, SECRET_SYMBOLS } from "../src/world/dungeon.js";

let fails = 0, secrets = 0, eligible = 0;
const check = (ok, msg) => { if (!ok) { fails++; if (fails < 20) console.error("FAIL", msg); } };

for (let floor = 1; floor <= 24; floor++) {
  for (let seed = 1; seed <= 150; seed++) {
    const m = generateFloor(floor, seed * 7919 + floor, { secret: floor >= 2 });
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
      check(sec.dials.length === 4 && sec.clues.length === 4 && sec.code.length === 4, `${tag}: 4 dials, 4 clues`);
      check(new Set(sec.clues.map((c) => c.room)).size === 4 && !sec.clues.some((c) => c.room === sec.host || c.room === m.bossRoom.index), `${tag}: clues must be in 4 other rooms`);
      check(sec.clues.filter((c) => c.sealed).length === 1 && sec.clues.find((c) => c.sealed).room === m.miniRoom.index, `${tag}: one clue sealed in the mini-boss room`);
      // The clues pin down exactly the code: solve them in order.
      const got = [null, null, null, null];
      for (let pass = 0; pass < 4; pass++) for (const c of sec.clues) {
        if (c.kind === "is") got[c.dial] = sec.code[c.dial];
        else if (got[c.ref] !== null) got[c.dial] = c.kind === "same" ? got[c.ref] : (got[c.ref] + 1) % SECRET_SYMBOLS.length;
      }
      check(got.every((v, i) => v === sec.code[i]), `${tag}: clues don't solve the code`);
      check(sec.clues.filter((c) => c.kind === "is").length === 2, `${tag}: exactly two direct clues`);
      for (const r of m.rooms) if (r !== b) check(closed[r.cy * w + r.cx], `${tag}: seal cuts off room ${r.index}`);
    }
  }
}
check(secrets / eligible > 0.85, `vault placement failed too often: ${secrets}/${eligible}`);
// Vault floors: candidates every 5-10 floors, about half of them used, never a rest floor.
{
  let total = 0, runs = 300;
  for (let s = 1; s <= runs; s++) {
    const v = [...vaultFloors(s, 100)].sort((a, b) => a - b);
    total += v.length;
    check(v.every((f) => !isRestFloor(f) && f >= 5), `run ${s}: vault on a rest floor or too early (${v})`);
    for (let i = 1; i < v.length; i++) check(v[i] - v[i - 1] >= 4, `run ${s}: vaults too close (${v})`);
  }
  const per = total / runs; // ~7.5 floors per candidate, half used -> ~6.7 vaults per 100 floors
  check(per > 4.5 && per < 9, `vault frequency off: ${per.toFixed(1)} per 100 floors`);
}
console.log(fails ? `dungeon: ${fails} failures` : `dungeon: all checks passed (24 floors x 150 seeds, ${secrets} secret vaults on ${eligible} eligible floors)`);
process.exit(fails ? 1 : 0);
