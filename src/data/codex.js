import { MOBS, MINIBOSSES, BOSSES } from "./enemies.js";

// Codex: every enemy you've killed, with lore. Stats and a tip unlock after enough kills.
// Kill counts are kept outside the save, so they survive new runs.
const KEY = "ashen-depths-codex-v1";

export const LORE = {
  zombie: { lore: "Miners who dug too deep. They still shamble toward the sound of a pick.", tip: "Their hits slow you down, and some get back up once. Keep moving." },
  ashhunter: { lore: "The Depths' answer to anyone who lingers. It follows the ash you breathe out.", tip: "It never gives up. Kill it, or get to the boss room fast." },
  skeleton: { lore: "The first to fall in the Depths, and the first to rise again. They remember swordplay, but not why.", tip: "Slow wind-up. Strike after it swings." },
  goblin: { lore: "Scavengers who followed the ash down and never found the way back up.", tip: "Fast and fragile. Wide swings catch whole packs." },
  imp: { lore: "Little furnaces with legs. They burn so hot they can't stop themselves from bursting.", tip: "Back off when one starts to glow, or kill it at range." },
  spider: { lore: "Bred in the dark under the third floor. They hunt by the tremor of footsteps.", tip: "Quick bites with short cooldowns. Don't let them surround you." },
  archer: { lore: "Husks of the old garrison, still guarding walls that collapsed centuries ago.", tip: "Watch for the red line, then step sideways." },
  ogre: { lore: "Prisoners too large to kill, so the gaolers chained them and threw them deeper.", tip: "Leave the ring before the slam lands." },
  stalker: { lore: "A shadow that learned to want. It only becomes real right before it strikes.", tip: "The purple line shows its lunge. Dodge across it." },
  lich: { lore: "Scholars who studied the ash for too long and became part of it.", tip: "Kill it first, or it keeps raising skeletons." },
  brute: { lore: "Bones of a dozen soldiers, fused around a single grudge.", tip: "Its slam has a long wind-up. Punish it afterward." },
  warchief: { lore: "Every goblin tribe in the Depths answers to one, until someone stronger takes the axe.", tip: "Charges in a straight line. Step aside and hit its back." },
  matriarch: { lore: "Mother of a thousand small explosions.", tip: "Clear her imps fast, before they reach you." },
  warden: { lore: "Forged to keep the Depths sealed. It still thinks it is doing its job.", tip: "Running doesn't work. Its chain drags you back, so fight up close." },
  goblinking: { lore: "Grukk crowned himself with a cooking pot and nobody has dared to laugh since.", tip: "Kill the goblins he calls in before they swarm you." },
  lichlord: { lore: "Morvane opened the first door into the Depths. He's been trying to close it from the inside ever since.", tip: "Keep moving through his volleys. The nova hits everything close." },
  gaoler: { lore: "Ugrath has kept every key in the Depths. He has never once opened a lock.", tip: "The hook pulls you in. Be ready to dodge the slam that follows." },
  drake: { lore: "Cindermaw nests in the ash. Some say she is where it comes from.", tip: "Circle away from the breath, and watch the floor for meteor markers." },
  spiderqueen: { lore: "Vexira weaves the dark between floors into webs that catch more than flies.", tip: "Webs slow you down. Dodge the strands and burn down her brood." },
  plaguemother: { lore: "She loves her children. All of them. Even the ones that melt.", tip: "Never stand in the green pools." },
  fallen: { lore: "Sir Malgrave swore to guard the deep. He kept the vow, and the vow kept him.", tip: "He teleports behind you, so turn as soon as he vanishes." },
  revenant: { lore: "Kael froze himself to stop the ash spreading. It didn't work, and now he can't thaw.", tip: "The frost lines show where ice will rise. Stay between them." },
  hierophant: { lore: "It preaches to the ash, and the ash listens. The imps are its congregation.", tip: "Keep away from the walls when the ash tide rolls in, and kill the imps it calls." },
  tyrant: { lore: "Gorvash ate the old spider queen's eggs and kept her brood for itself.", tip: "Its armor breaks at half health. Then it hits harder but takes much more damage." },
  emberking: { lore: "The kingdom didn't burn. It became him.", tip: "Spike rows shoot across his room. Watch the floor lines and never stand still for long." },
  hoarder: { lore: "Mordecai always gets paid. Usually in gold.", tip: "There's a reason they say not to hit the shopkeeper." },
  colossus: { lore: "Hollow, ancient, and still walking. Nobody knows who built it, or what it's searching for.", tip: "Slow but hits incredibly hard. Spend its long recoveries attacking." },
};

// Kills needed before stats and the tip show up.
export const STAT_KILLS = { mob: 10, mini: 3, boss: 1 };

export function codexEntries() {
  const row = (id, d, kind) => ({ id, kind, name: d.name, hp: d.hp, atk: d.atk, def: d.def, speed: d.speed, ...(LORE[id] || {}) });
  return {
    mob: Object.entries(MOBS).map(([id, d]) => row(id, d, "mob")),
    mini: Object.entries(MINIBOSSES).map(([id, d]) => row(id, d, "mini")),
    boss: Object.entries(BOSSES).map(([id, d]) => row(id, d, "boss")),
  };
}

const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* ignore */ } },
};

export function codexKills(s = store) { return s.get().kills || {}; }

// Counts a kill. Returns true the first time this enemy is ever killed.
export function recordKill(id, s = store) {
  const d = s.get(); d.kills ||= {};
  const first = !d.kills[id];
  d.kills[id] = (d.kills[id] || 0) + 1;
  s.set(d);
  return first;
}

// Best runs: deepest floor per class and difficulty.
const BEST_KEY = "ashen-depths-best-v1";
export function bestFloor(classId, diff) {
  try { return (JSON.parse(localStorage.getItem(BEST_KEY) || "{}"))[`${classId}:${diff}`] || 0; } catch { return 0; }
}
export function recordBest(classId, diff, floor) {
  try {
    const d = JSON.parse(localStorage.getItem(BEST_KEY) || "{}"), k = `${classId}:${diff}`;
    if ((d[k] || 0) >= floor) return false;
    d[k] = floor; localStorage.setItem(BEST_KEY, JSON.stringify(d)); return true;
  } catch { return false; }
}
