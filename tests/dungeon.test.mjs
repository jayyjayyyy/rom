import { generateFloor, reachable, FLOOR, vaultFloors, sanctumFloors, isRestFloor, SECRET_SYMBOLS } from "../src/world/dungeon.js";

let fails = 0, secrets = 0, eligible = 0, cracks = 0, challenges = 0;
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
    // Cracked wall: its hidden room is cut off until the wall breaks.
    if (m.crack) {
      cracks++;
      const sr = m.crack.room, plug = new Set(m.crack.plug.map((t) => t.y * m.w + t.x));
      check(m.crack.plug.length === 3, `${tag}: crack plug should be 3 tiles`);
      const shut = reachable(m, start.cx, start.cy, plug);
      check(!shut[sr.cy * m.w + sr.cx], `${tag}: crack room reachable without breaking the wall`);
      for (let i = 0; i < m.tiles.length; i++) if (m.hidden[i]) check(!shut[i] || plug.has(i), `${tag}: hidden tile ${i} reachable`);
      check(!m.rooms[m.crack.from].secretHost, `${tag}: crack off a vault host`);
    }
    if (m.challengeRoom) {
      challenges++;
      check(m.challengeRoom.kind === "challenge" && m.challengeGates.length > 0, `${tag}: challenge room has no doors`);
      const gates = new Set(m.challengeGates.map((g) => g.y * m.w + g.x));
      const shut = reachable(m, m.challengeRoom.cx, m.challengeRoom.cy, gates);
      check(!shut[start.cy * m.w + start.cx], `${tag}: challenge room not sealed by its gates`);
      check(!m.challengeRoom.secretHost && !(m.secret?.seal || []).some((t) => gates.has(t.y * m.w + t.x)), `${tag}: challenge gates touch the vault seal`);
    }
  }
}
check(cracks > 900, `cracked walls too rare (${cracks})`);
check(challenges > 1000, `challenge rooms too rare (${challenges})`);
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
// Mythic Sanctum: two chambers behind two seals, both cut off until opened, pillars reachable.
let sanctums = 0, sanctumTries = 0;
for (let floor = 6; floor <= 30; floor++) {
  if (isRestFloor(floor)) continue;
  for (let seed = 1; seed <= 80; seed++) {
    sanctumTries++;
    const m = generateFloor(floor, seed * 104729 + floor, { sanctum: true, secret: true });
    const tag = `sanctum floor ${floor} seed ${seed}`;
    check(!m.secret, `${tag}: no vault on a sanctum floor`);
    const sc = m.sanctum;
    if (!sc) continue;
    sanctums++;
    const w = m.w, idx = (t) => t.y * w + t.x, s1 = new Set(sc.outer.seal.map(idx)), s2 = new Set(sc.inner.seal.map(idx));
    const all = reachable(m, m.start.cx, m.start.cy);
    let floorTiles = 0, reached = 0;
    for (let i = 0; i < m.tiles.length; i++) if (m.tiles[i] === FLOOR) { floorTiles++; if (all[i]) reached++; }
    check(floorTiles === reached, `${tag}: ${floorTiles - reached} tiles unreachable with seals open`);
    const A = sc.outer.room, B = sc.inner.room;
    const closed = reachable(m, m.start.cx, m.start.cy, new Set([...s1, ...s2]));
    check(!closed[A.cy * w + A.cx] && !closed[B.cy * w + B.cx], `${tag}: chambers reachable with seals shut`);
    const half = reachable(m, m.start.cx, m.start.cy, s2);
    check(half[A.cy * w + A.cx] && !half[B.cy * w + B.cx], `${tag}: outer seal alone should open only the antechamber`);
    for (const r of m.rooms) check(closed[r.cy * w + r.cx], `${tag}: seals cut off room ${r.index}`);
    check(sc.pillars.length === 4 && new Set(sc.pillars.map((p) => p.room)).size === 4 && sc.pillars.every((p) => p.room !== sc.host && p.room !== m.bossRoom.index && closed[idx(p)]), `${tag}: 4 reachable pillars in 4 other rooms`);
    check(sc.plates.every((p) => m.tiles[idx(p)] === FLOOR && m.roomOf[idx(p)] === -3), `${tag}: plates inside the antechamber`);
    check([...sc.order].sort().join() === "0,1,2,3" && sc.sequence.length === 5, `${tag}: puzzle data`);
  }
}
check(sanctums / sanctumTries > 0.8, `sanctum placement failed too often: ${sanctums}/${sanctumTries}`);
{
  for (let s = 1; s <= 200; s++) {
    const f = [...sanctumFloors(s, 100)].sort((a, b) => a - b);
    check(f.length >= 4 && f[0] >= 6 && f[0] <= 15 && f.every((x) => !isRestFloor(x) && x > 5), `run ${s}: sanctum floors ${f}`);
  }
}
console.log(`sanctum: placed on ${sanctums}/${sanctumTries} floors`);
console.log(fails ? `dungeon: ${fails} failures` : `dungeon: all checks passed (24 floors x 150 seeds, ${secrets} secret vaults on ${eligible} eligible floors)`);
process.exit(fails ? 1 : 0);
