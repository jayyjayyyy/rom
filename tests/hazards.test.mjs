// Checks trap and puzzle placement on many generated floors.
import { generateFloor, isRestFloor, FLOOR, reachable } from "../src/world/dungeon.js";
import { planHazards } from "../src/world/hazards-plan.js";

let floors = 0, puzzles = 0, hazards = 0;
const kinds = {};
const fail = (msg) => { console.error("FAIL:", msg); process.exit(1); };
for (let floor = 1; floor <= 24; floor++) {
  if (isRestFloor(floor)) continue;
  for (let seed = 1; seed <= 120; seed++) {
    const map = generateFloor(floor, seed * 7919 + floor, { secret: floor >= 2 && seed % 2 === 0 });
    const plan = planHazards(map, floor, seed * 31 + floor);
    floors++;
    const tiles = [];
    const add = (t, what) => {
      if (map.tiles[t.y * map.w + t.x] !== FLOOR) fail(`${what} on a wall (floor ${floor}, seed ${seed})`);
      tiles.push(`${t.x},${t.y}`);
    };
    for (const h of plan.hazards) {
      hazards++; kinds[h.type] = (kinds[h.type] || 0) + 1;
      if (h.tiles) h.tiles.forEach((t) => add(t, h.type));
      if (h.vents) h.vents.forEach((t) => add(t, "vent"));
      if (h.type === "arrows") add(h, "arrow plate");
      if (h.type === "saw") { add(h.from, "saw"); add(h.to, "saw"); }
      const lock = { spikes: 1, cspikes: 1, arrows: 2, vents: 4, saw: 7 }[h.type];
      if (floor < lock) fail(`${h.type} too early on floor ${floor}`);
    }
    if (!plan.puzzles.length) fail(`no puzzle on floor ${floor} seed ${seed}`);
    for (const p of plan.puzzles) {
      puzzles++; kinds[p.type] = (kinds[p.type] || 0) + 1;
      add(p.chest, "chest");
      (p.plates || []).forEach((t) => add(t, "rune plate"));
      if (p.pedestal) add(p.pedestal, "pedestal");
      (p.braziers || []).forEach((t) => add(t, "brazier"));
      const room = map.rooms[p.room];
      if (room.kind !== "normal") fail(`puzzle in a ${room.kind} room`);
    }
    if (new Set(tiles).size !== tiles.length) fail(`two things on one tile (floor ${floor}, seed ${seed})`);
    // Nothing in the boss room, and the start stays clear.
    const b = map.bossRoom;
    for (const k of tiles) { const [x, y] = k.split(",").map(Number); if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) fail("trap in boss room"); if (Math.abs(x - map.start.cx) + Math.abs(y - map.start.cy) < 6) fail("trap at spawn"); }
    // Every chest can be reached from the start.
    const seen = reachable(map, map.start.cx, map.start.cy);
    for (const p of plan.puzzles) if (!seen[p.chest.y * map.w + p.chest.x]) fail("unreachable chest");
  }
}
const rest = planHazards(generateFloor(5, 1), 5, 1);
if (rest.hazards.length || rest.puzzles.length) fail("traps on a rest floor");
console.log(`hazards: all checks passed (${floors} floors, ${puzzles} puzzles, ${hazards} hazards: ${Object.entries(kinds).map(([k, v]) => `${k} ${v}`).join(", ")})`);
