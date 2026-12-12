import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ABILITIES } from "../data/abilities.js";
import { CLASSES } from "../data/classes.js";
import { MOBS, MINIBOSSES, BOSSES, BOSS_ORDER, scaleFor, pickMob, bossDepth } from "../data/enemies.js";
import { difficulty } from "../data/difficulty.js";
import { makeItem, randomSlot, traderStock, POTIONS, SUMMONS, SUMMON_POWER, makeLoot, mobDropChance, statText, makeMythic, rollMythic, rollBonusRarity, GOLDEN_LEGENDARY_CHANCE } from "../data/items.js";
import { JESTER_CARDS, CARD_ORDER } from "../data/classes.js";
import { generateFloor, isRestFloor, vaultFloors, sanctumFloors } from "../world/dungeon.js";
import { computeStats, gainXp, abilityPower, xpToNext, newRunStats } from "./progression.js";
import { SHRINES, SHRINE_ORDER, OFFERINGS, shrineDef } from "../data/shrines.js";
import { ELITE_AFFIXES, ELITE_IDS, ELITE_STATS, eliteChance } from "../data/elites.js";
import { RELICS, relicChoices } from "../data/relics.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { LORE } from "../data/lore.js";
import { POKE_LINES } from "../data/trader.js";
import { music } from "./music.js";
import { ascensionMods, clearAscension, ASCENSION_GOAL } from "../data/ascension.js";
import { recordKill, recordBest } from "../data/codex.js";
import { saveGame, loadSave, loadLostEmbers, saveLostEmbers, clearLostEmbers } from "./save.js";
import { recordFeat, trackStat, loreFound, collectLore, setFlag } from "./feats.js";
import { Level, TILE } from "./world.js";
import { Avatar, setMetalEnv, applyMetalEnv } from "./models.js";
import { Fx } from "./fx.js";
import { disposeObject } from "./dispose.js";
import { setTextureSharpness } from "./textures.js";
import { Hazards } from "./hazards.js";
import { SecretVault } from "./secret.js";
import { Sanctum } from "./sanctum.js";
import { makeRng, randInt, pick } from "./rng.js";
import { sfx, ABILITY_SFX, DEFAULT_SFX, IMPACT_SFX, clipFor } from "./sfx.js";
import { CURSES, rollCurse, curseText, KINDLINGS, activeKindle, ashLimit, ASH_REPEAT, SOUL_WEAPONS, addSoul, SOUL_BOONS, grantTriumph, boonText, TRIUMPH_STACKS, shadyStock, emberDeal, dailySeed, recordDaily } from "./runmods.js";

const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const BAG_SIZE = 30;
// Summoned helpers: speed, damage (x player attack), look.
// ranged: shoots from this distance. taunt: enemies this close attack it instead of you.
// heal: heals you this share of max health every 3 seconds.
const ALLIES = {
  // Jester's Mirror Image card: stands still and pulls enemies onto itself.
  decoy: { speed: 0, dmg: 0, height: 1.85, color: 0xff6ad5, hpPct: 0.6, taunt: 9, model: "player_jester" },
  wolf: { speed: 7.5, dmg: 0.32, height: 1.1, color: 0x9fd8ff, hpPct: 0.35 },
  ghoul: { speed: 6, dmg: 0.32, height: 1.6, color: 0x6ad8ff, hpPct: 0.25 },
  // From the Summon item trait (armor and accessories).
  bonehound: { speed: 7.5, dmg: 0.28, height: 1.1, color: 0xe8dcc0, hpPct: 0.4 },
  emberwisp: { speed: 6.5, dmg: 0.22, height: 1.0, color: 0xff8a3a, hpPct: 0.25, ranged: 8, shootCd: 1.1 },
  sentinel: { speed: 4.4, dmg: 0.16, height: 1.6, color: 0xb8aa98, hpPct: 0.9, taunt: 7 },
  gravemoth: { speed: 6.5, dmg: 0.12, height: 0.9, color: 0xc8b8ff, hpPct: 0.3, heal: 0.015 },
  // shot: status its projectiles apply. atkCd: seconds between melee hits (default 0.7).
  frostsprite: { speed: 6.5, dmg: 0.2, height: 1.0, color: 0x9ae8ff, hpPct: 0.25, ranged: 8, shootCd: 1.2, shot: { slow: 2 } },
  spectralblade: { speed: 8, dmg: 0.17, height: 1.3, color: 0xc8b8ff, hpPct: 0.3, atkCd: 0.4 },
  miretoad: { speed: 5, dmg: 0.13, height: 0.6, color: 0x8aff5a, hpPct: 0.45, ranged: 6, shootCd: 1.5, shot: { poison: 3 } },
  // Legendary summons (4% of items). Medium-sized and much stronger.
  // dmgTaken: multiplier on damage it takes (above 1 = lower defense).
  // breath: fire cone that hits everything in front and sets it burning. cleave: extra enemies hit
  // next to the target. bite: a close-range strike that stuns, on its own cooldown.
  dragon: { speed: 7, dmg: 0.5, height: 1.8, r: 0.6, color: 0xff6a2a, hpPct: 0.95, breath: { range: 5.5, arc: 75, cd: 2.0, burn: 3 } },
  cerberus: { speed: 8, dmg: 0.34, height: 1.5, r: 0.6, color: 0xff4a2a, hpPct: 1.05, atkCd: 0.6, cleave: { n: 2, radius: 2.6 } },
  kingcobra: { speed: 6, dmg: 0.38, height: 1.6, r: 0.55, color: 0xb8ff3a, hpPct: 0.65, dmgTaken: 1.15, ranged: 7, shootCd: 1.3, shot: { poison: 4, slow: 1.5 }, bite: { stun: 0.9, cd: 3.5, mult: 1.6 } },
};
const SUMMON_RESPAWN = 12; // seconds before a fallen item summon comes back

// Embers each kind of enemy drops (scaled up with depth like gold). Summoned adds give none.
const EMBER_DROP = { mob: [1, 3], mini: [15, 25], boss: [40, 60] };
// Class mechanics.
const SOUL_LIFE = 5;          // Death Knight: seconds a fallen enemy's soul lingers
const RAISED_LIFE = 20;       // Death Knight: seconds a raised minion fights
const CARD_DRAW = 6;          // Jester: seconds between card draws
const HAND_SIZE = 3;          // Jester: most cards held at once
const MARK_TIME = 4;          // Ranger: seconds Hunter's Mark lasts
const MARK_BONUS = 1.2;       // Ranger: marked enemies take +20% damage
const STEADY_TIME = 0.8;      // Archer: seconds standing still to charge a shot
const WEAK_EVERY = 9, WEAK_OPEN = 3; // Archer: bosses show a weak point for 3s every 9s
const WARDEN_PULL_CD = 30;    // Iron Warden: seconds between chain pulls
const TAUNT_BUSY = new Set(["fuse", "windup", "aim", "lunge_wind", "lunging"]); // attacks a taunt won't interrupt
const WARDEN_PULL_RANGE = 7;  // Iron Warden: only pulls you if you're at least this far away
const WARDEN_LEAP_R = 4.4;    // Iron Warden phase 2: landing blast radius
const SIG_CHAIN_CD = 5;       // Wardenchain weapon: seconds between chain drags
const SIG_SHOCK_EVERY = 6;    // Hollowstone weapon: hits per shockwave

export class Game {
  constructor(canvas, ui) {
    this.ui = ui;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0908);
    this.scene.fog = new THREE.Fog(0x0b0908, 18, 38);
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    this.camOffset = new THREE.Vector3(0, 14, 9.5);

    this.scene.add(new THREE.HemisphereLight(0x9a8a7c, 0x140e0c, 0.7));
    const sun = new THREE.DirectionalLight(0xffd8b0, 0.5); sun.position.set(6, 20, 8); this.scene.add(sun);
    this.playerLight = new THREE.PointLight(0xffb878, 30, 20, 1.4); this.scene.add(this.playerLight);
    // Ultra: the light you carry casts real shadows from you, enemies, walls and pillars.
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.playerLight.shadow.mapSize.set(1024, 1024);
    this.playerLight.shadow.camera.near = 0.3; this.playerLight.shadow.camera.far = 20;
    this.playerLight.shadow.bias = -0.004; this.playerLight.shadow.normalBias = 0.03;
    // The 4 nearest torches light the room (8 on Ultra; the extra 4 are only in the scene on Ultra).
    this.torchLights = [];
    for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 14, 1.6); if (i < 4) this.scene.add(l); this.torchLights.push(l); }

    // Glow (bloom) on fire, magic, eyes and projectiles. Turned off on the Low graphics setting.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = loadQuality();
    this.applyQuality();

    this.fx = new Fx(this.scene);
    this.input = { x: 0, z: 0, attack: false };
    this.paused = true;
    this.time = 0;
    this.clock = new THREE.Clock();
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.renderer.setAnimationLoop(() => this.frame());
  }

  setQuality(q) {
    this.quality = q;
    try { localStorage.setItem("ashen-depths-gfx", q); } catch { /* ignore */ }
    this.applyQuality();
    this.resize();
  }

  // Ultra on top of High: real shadows, smoothed edges, metal reflections, 8 torch lights, sharper textures.
  applyQuality() {
    const ultra = this.quality === "ultra";
    if (this.renderer.shadowMap.enabled !== ultra) {
      this.renderer.shadowMap.enabled = ultra;
      // Materials compiled without shadows need rebuilding to pick them up (and the other way round).
      this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    }
    this.playerLight.castShadow = ultra;
    this.torchLights.forEach((l, i) => { if (i >= 4) { if (ultra) this.scene.add(l); else this.scene.remove(l); } });
    if (ultra && !this.envMap) {
      const pm = new THREE.PMREMGenerator(this.renderer);
      this.envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
      pm.dispose();
    }
    // Reflections only on metal (armor, blades, gates), so the stone keeps its dark dungeon look.
    setMetalEnv(ultra ? this.envMap : null);
    this.scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) applyMetalEnv(m); });
    // Anti-aliasing: the glow pass draws off-screen, so smooth edges have to be turned on there.
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      const n = ultra ? 4 : 0;
      if (rt.samples !== n) { rt.samples = n; rt.dispose(); }
    }
    setTextureSharpness(ultra ? this.renderer.capabilities.getMaxAnisotropy() : 4);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const high = this.quality !== "low", ultra = this.quality === "ultra";
    // Follow the screen's pixel ratio, capped so a DPR-3 phone does not draw the
    // whole dungeon at 3×. Slash ribbons and sparks stay smooth with soft textures
    // at this resolution rather than by lifting the cap.
    const pr = Math.min(window.devicePixelRatio || 1, ultra ? 2.5 : high ? 1.75 : 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    // Bloom works at half resolution; it's a soft glow, so that's plenty and much cheaper on phones.
    // (Ultra runs it at full resolution.)
    const bk = ultra ? 1 : 2;
    this.bloom.resolution.set(Math.round((w * pr) / bk), Math.round((h * pr) / bk));
    this.camera.aspect = w / h;
    // Portrait screens see less sideways, so pull the camera back a bit.
    const k = w < h ? 1.5 : 1;
    this.camOffset.set(0, 14 * k, 9.5 * k);
    this.applyDark(!!this.dark); // the fog band follows the camera distance
    this.camera.updateProjectionMatrix();
  }

  // ================= runs & floors =================
  startRun(char) {
    this.char = char;
    char.embers ||= 0;
    char.difficulty ||= "normal";
    char.ascension ||= 0;
    char.pacts ||= [];
    char.run ||= newRunStats();
    char.relics ||= [];
    if (this.player) this.player.hand = [];
    // Daily dungeon: everyone gets the same seed today. Otherwise a fresh random one.
    this.daily = char.daily || null;
    if (this.daily && char.floor === 1 && !char.dailyCounted) { char.dailyCounted = true; this.track("dailyRuns"); }
    this.runSeed = this.daily ? dailySeed(this.daily) : (Math.random() * 1e9) | 0;
    this.shadyNext = false;
    this.lastFloor = undefined;
    this.enterFloor(char.floor);
    this.paused = false;
  }

  enterFloor(n) {
    this.clearFloor();
    this.char.floor = n;
    this.floor = n;
    if (this.vaultSeed !== this.runSeed) { this.vaultSeed = this.runSeed; this.vaultFloors = vaultFloors(this.runSeed); this.sanctumFloors = sanctumFloors(this.runSeed); }
    const map = generateFloor(n, this.runSeed + n * 1013, { secret: this.vaultFloors.has(n), sanctum: this.sanctumFloors.has(n) });
    this.map = map;
    this.level = new Level(this.scene, map);
    this.rng = makeRng(this.runSeed + n * 7 + 3);
    this.enemies = []; this.projectiles = []; this.zones = []; this.traps = []; this.allies = []; this.pickups = []; this.timers = []; this.summonCd = {}; this.souls = []; this.emberPile = null;
    this.bossLocked = false; this.bossDead = false; this.boss = null; this.trader = null; this.shady = null; this.bossHitTaken = false;
    this.shrine = null; this.trial = null; this.lore = null;
    music.setMood("calm");
    if (!this.daily) this.trackMax("deepest", n);
    this.ui.setBoss(null);
    // Floor curse (none on floor 1 or rest floors) and the ash meter.
    this.curse = rollCurse(this.runSeed, n, map.rest);
    this.curseDef = CURSES[this.curse] || {};
    this.ash = map.rest ? null : { t: 0, limit: ashLimit(map.rooms.length), warned: false, hunters: 0 };
    this.restedHere = false;
    this.applyDark(!!this.curseDef.dark);
    // A kindling burns out when you reach the next bonfire.
    // Mythic weapons surge to new stats every floor you go down.
    if (this.lastFloor !== undefined && n > this.lastFloor) this.surgeMythics(n);
    this.lastFloor = n;
    if (this.char.kindle && !activeKindle(this.char)) { const name = KINDLINGS[this.char.kindle.id]?.name; delete this.char.kindle; if (name) this.later(3, () => this.ui.toast(`Your ${name} has burned out. Kindle the bonfire again.`, "#ff8a3a")); }

    const p = this.player = {
      pos: V(), r: 0.5, face: { x: 0, z: 1 }, cds: {}, buffs: [], invuln: 0, invisible: 0, potionCd: 0, dash: null, hurtT: 99, dead: false, stillT: 0, foolsLuck: 0,
      hand: this.player?.hand || [], drawT: CARD_DRAW,
      avatar: new Avatar(`player_${this.char.classId}`, 1.85),
    };
    this.scene.add(p.avatar.root);

    if (map.rest) {
      const s = map.spots;
      p.pos.copy(this.level.tileCenter(s.spawn.x, s.spawn.y));
      this.level.addBonfire(this.level.tileCenter(s.bonfire.x, s.bonfire.y));
      this.level.addTeleporter(this.level.tileCenter(s.teleporter.x, s.teleporter.y), true);
      const tpos = this.level.tileCenter(s.trader.x, s.trader.y);
      const av = new Avatar("trader", 1.9); av.root.position.copy(tpos); av.root.rotation.y = 0; this.scene.add(av.root);
      const stock = traderStock(this.rng, n, this.char.classId);
      for (const it of stock) it.price = Math.round(it.price * this.asc.tradePrice);
      this.trader = { pos: tpos, avatar: av, stock };
      this.ui.banner(`Floor ${n} · Rest Area`, "Rest at the bonfire to save. The trader buys and sells.");
    } else {
      p.pos.copy(this.level.tileCenter(map.start.cx, map.start.cy));
      this.level.addTeleporter(this.level.tileCenter(map.bossRoom.cx, map.bossRoom.cy), false);
      this.spawnFloorEnemies();
      this.placeLostEmbers();
      // Traps, hazards and a puzzle room or two (more, and nastier, the deeper you go).
      this.hazards = new Hazards(this);
      this.hazards.build(map, n, this.runSeed + n * 389 + 11);
      // Secret vault (some floors): a sealed wall, three dials and three clue tablets.
      if (map.secret) {
        this.secret = new SecretVault(this, map);
        this.later(4.5, () => this.ui.toast("You feel a faint draft... something on this floor is hidden behind a wall."));
      }
      // Mythic Sanctum (one floor in every 10-20 past floor 5): two sealed chambers, a Mythic at the end.
      if (map.sanctum) {
        this.sanctum = new Sanctum(this, map);
        this.later(4.5, () => this.ui.toast("Mythic power pulses somewhere on this floor. Find the sealed wall marked with four gems.", "#ff6a8e"));
      }
      this.setupShrine();
      this.setupTrial();
      this.placeLore();
      const deeper = n > 1 && (n - 1) % 5 === 0;
      const C = CURSES[this.curse];
      this.ui.banner(C ? `Floor ${n} · ${C.name}` : `Floor ${n}`, C ? curseText(this.curse) : n === 1 ? "Find the boss. Watch your step." : deeper ? "Deeper still: rarer loot, deadlier traps." : "Find the boss. Its room seals behind you.");
      // Skipped the last bonfire? The Ashmonger is waiting somewhere on this floor.
      if (this.shadyNext) { this.shadyNext = false; this.placeShady(); }
    }
    // XP saved up while capped on the last floor turns into levels now.
    const banked = gainXp(this.char, 0, n);
    if (banked) this.later(2.6, () => this.ui.banner(`Level ${this.char.level}!`, `+${banked} skill point${banked > 1 ? "s" : ""} · open the menu to spend`));
    this.level.reveal(p.pos);
    this.cam = null;
    this.ui.onFloor(this);
    if (n === ASCENSION_GOAL && !this.daily && !this.char.run?.goal) {
      if (this.char.run) this.char.run.goal = true;
      const lv = clearAscension(this.char.ascension || 0);
      if (lv) this.trackMax("ascension", lv);
      this.later(2.5, () => this.ui.banner(lv ? `Ascension ${lv} unlocked!` : "The Depths acknowledge you", lv ? "Pick it on the hero screen for your next run." : `You reached floor ${ASCENSION_GOAL}.`));
    }
  }

  clearFloor() {
    if (!this.level) return;
    for (const e of this.enemies) { e.avatar.dispose(); disposeObject(e.bar); }
    for (const a of this.allies) a.avatar.dispose();
    for (const pr of this.projectiles) disposeObject(pr.mesh);
    for (const t of this.traps) disposeObject(t.mesh);
    for (const pk of this.pickups) disposeObject(pk.mesh);
    for (const so of this.souls || []) disposeObject(so.mesh);
    for (const e of this.enemies) if (e.weakMesh) disposeObject(e.weakMesh);
    if (this.emberPile) disposeObject(this.emberPile.mesh);
    this.hazards?.dispose(); this.hazards = null;
    this.secret?.dispose(); this.secret = null;
    this.sanctum?.dispose(); this.sanctum = null;
    this.trader?.avatar.dispose();
    this.shady?.avatar.dispose(); this.shady = null;
    if (this.shrine) disposeObject(this.shrine.group);
    if (this.trial) disposeObject(this.trial.group);
    if (this.lore) disposeObject(this.lore.mesh);
    this.player?.avatar.dispose();
    this.fx.clear();
    this.level.dispose();
    this.level = null;
  }

  spawnFloorEnemies() {
    const map = this.map, rng = this.rng, n = this.floor;
    const spotIn = (r, margin = 1) => this.level.tileCenter(randInt(rng, r.x + margin, r.x + r.w - 1 - margin), randInt(rng, r.y + margin, r.y + r.h - 1 - margin));
    const normal = map.rooms.filter((r) => r.kind === "normal");
    for (const r of normal) {
      const extra = difficulty(this.char.difficulty).extraMobs;
      const count = Math.min(randInt(rng, 2, 4) + Math.floor(n / 3) + extra, 7 + extra);
      for (let i = 0; i < count; i++) {
        const id = pickMob(rng, n), at = spotIn(r);
        const elite = rng() < eliteChance(n) ? pick(rng, ELITE_IDS) : null;
        this.spawnMob(id, at, { affix: elite });
        // Some enemies (zombies) come in groups.
        const pack = MOBS[id].pack;
        if (pack) for (let k = randInt(rng, pack[0], pack[1]); k > 0 && i < count + 2; k--, i++) {
          const near = at.clone(); near.x += rand(-1.6, 1.6); near.z += rand(-1.6, 1.6);
          this.spawnMob(id, this.level.fits(near.x, near.z, 0.6) ? near : at);
        }
      }
    }
    // Mini-boss with a couple of guards.
    const miniId = pick(rng, Object.keys(MINIBOSSES));
    this.spawnBossLike("mini", miniId, this.level.tileCenter(map.miniRoom.cx, map.miniRoom.cy));
    for (let i = 0; i < 2 + this.asc.extraGuards; i++) this.spawnMob(MINIBOSSES[miniId].base, spotIn(map.miniRoom));
    // Floor boss, asleep until the doors lock.
    const bossIdx = (n - 1 - Math.floor(n / 5)) % BOSS_ORDER.length;
    this.boss = this.spawnBossLike("boss", BOSS_ORDER[bossIdx], this.level.tileCenter(map.bossRoom.cx, map.bossRoom.cy));
    // Golden enemy: 35% chance somewhere on the floor.
    if (rng() < 0.35 && normal.length) {
      const room = pick(rng, normal);
      this.spawnMob(pickMob(rng, n), spotIn(room), { golden: true });
      this.goldenOnFloor = true;
    } else this.goldenOnFloor = false;
  }

  makeBar(width, y) {
    const g = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false }));
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(width, 0.12), new THREE.MeshBasicMaterial({ color: 0xd8332a, depthTest: false }));
    fg.position.z = 0.01; bg.renderOrder = 10; fg.renderOrder = 11;
    g.add(bg, fg); g.userData = { fg, width, y }; g.visible = false;
    this.scene.add(g);
    return g;
  }

  spawnMob(type, pos, { golden = false, summoned = false, affix = null } = {}) {
    const d = MOBS[type], s = scaleFor(this.floor), D = difficulty(this.char.difficulty), A = this.asc;
    if (golden || summoned) affix = null;
    const gm = golden ? { hp: 3, atk: 1.3, xp: 4, gold: 6 } : affix ? ELITE_STATS : { hp: 1, atk: 1, xp: 1, gold: 1 };
    const e = {
      kind: "mob", type, def: d, name: golden ? `Golden ${d.name}` : affix ? `${ELITE_AFFIXES[affix].name} ${d.name}` : d.name, golden, summoned, affix,
      hp: d.hp * s.hp * gm.hp * D.enemyHp * A.enemyHp, atk: d.atk * s.atk * gm.atk * D.enemyAtk * A.enemyAtk, defn: d.def, speed: d.speed * (golden ? 1.1 : 1) * D.enemySpeed * A.enemySpeed, r: d.radius,
      xp: Math.round(d.xp * s.xp * gm.xp * (summoned ? 0.4 : 1) * D.reward), gold: [d.gold[0] * s.gold * gm.gold * D.reward, d.gold[1] * s.gold * gm.gold * D.reward].map(Math.round),
      pos: pos.clone(), aggro: summoned, cd: rand(0.3, 1.2), state: "idle", t: 0, stun: 0, slow: 0, root: 0, poison: 0, poisonDps: 0,
      avatar: new Avatar(d.model || type, d.height, { golden, tint: d.tint }), summonT: d.summonEvery || 0, wander: 0,
    };
    this.applyCurseTo(e);
    e.maxHp = e.hp;
    e.pos.x += rand(-0.3, 0.3); e.pos.z += rand(-0.3, 0.3);
    e.avatar.root.position.copy(e.pos);
    e.avatar.root.rotation.y = rand(0, Math.PI * 2);
    e.bar = this.makeBar(golden ? 1.4 : 1, d.height + 0.5);
    if (golden) { e.bar.userData.fg.material.color.set(0xffc83a); e.sparkleT = 0; }
    if (affix) this.makeElite(e, affix);
    if (d.ai === "stalker") this.fadeEnemy(e, 0.15, 1);
    this.scene.add(e.avatar.root);
    this.enemies.push(e);
    return e;
  }

  // opts (secret vault guardian): def (stats to use instead), hpMul, secret, name.
  spawnBossLike(kind, id, pos, opts = {}) {
    const d = opts.def || (kind === "boss" ? BOSSES[id] : MINIBOSSES[id]), s = scaleFor(this.floor), D = difficulty(this.char.difficulty), A = this.asc;
    const e = {
      kind, type: id, def: d, name: opts.name || d.name, secret: !!opts.secret, hp: d.hp * s.hp * (opts.hpMul || 1) * D.enemyHp * A.enemyHp * (kind === "boss" ? A.bossHp : 1), atk: d.atk * s.atk * D.enemyAtk * A.enemyAtk, defn: d.def, speed: d.speed, r: d.radius,
      xp: Math.round(d.xp * s.xp * D.reward), gold: d.gold.map((g) => Math.round(g * s.gold * D.reward)),
      pos: pos.clone(), aggro: false, cd: 1.5, state: "chase", t: 0, stun: 0, slow: 0, root: 0, poison: 0, poisonDps: 0,
      avatar: new Avatar(d.model, d.height), patternIdx: 0, actionCd: 2, enraged: false, asleep: kind === "boss",
    };
    this.applyCurseTo(e);
    // Floor bosses: a bit harder every floor down.
    if (kind === "boss" && !opts.secret) {
      const D = bossDepth(this.floor);
      e.hp *= D.hp; e.atk *= D.atk; e.paceMul = D.pace; e.enrageAt = D.enrageAt;
    }
    e.maxHp = e.hp;
    e.avatar.root.position.copy(e.pos);
    e.avatar.root.rotation.y = 0;
    if (kind === "mini") { e.bar = this.makeBar(2.2, d.height + 0.6); e.bar.userData.fg.material.color.set(opts.secret ? 0xb070ff : 0xff8a2a); }
    if (opts.secret) {
      // Spectral purple sheen so the guardian reads as an echo, not the real boss.
      for (const m of e.avatar.materials) if (m.ei <= 1) { m.m.emissive.set(0x4a1a7a); m.m.emissiveIntensity = 0.55; m.e = m.m.emissive.clone(); m.ei = 0.55; }
    }
    if (id === "warden") e.pullCd = 8; // first chain pull can come 8s into the fight, then every 30s
    if (this.char.classId === "archer") {
      // Archer only: a glowing weak point opens on big enemies now and then. Shots that land then always crit hard.
      e.weakT = WEAK_EVERY * 0.5; e.weakOpen = 0;
      e.weakMesh = this.fx.projectileMesh(0xffe060, 0.32); e.weakMesh.visible = false;
    }
    this.scene.add(e.avatar.root);
    this.enemies.push(e);
    return e;
  }

  // ================= frame =================
  frame() {
    const real = Math.min(this.clock.getDelta(), 0.05);
    // Hit-stop: the world holds for a few frames so the blow reads. The camera still shakes.
    let dt = real;
    if (this.hitStop > 0) {
      this.hitStop -= real;
      if (this.hitStop < 0) this.hitStop = 0;
      dt = 0;
    }
    this.frameNo = (this.frameNo || 0) + 1;
    if (this.level && this.char) this.ui.pollInput?.(); // read touches before moving, not a frame late
    if (!this.paused && this.level) this.update(dt);
    this.watchFrameRate(real);
    if (this.level) this.updateCamera(dt, real);
    if (this.quality !== "low") this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
    if (this.level) this.ui.frame(this, dt);
  }

  get stats() {
    const key = this.frameNo + ":" + this.player.buffs.length;
    if (this._statsKey !== key || this._statsChar !== this.char) { this._stats = computeStats(this.char, this.player.buffs); this._statsKey = key; this._statsChar = this.char; }
    return this._stats;
  }

  // Taps on attack/abilities are remembered briefly, so a press made just before the
  // cooldown ends still goes off instead of being swallowed.
  queueBasic() { this.basicBuffer = 0.25; }
  queueAbility(id) { if (!this.useAbility(id)) { const left = this.player?.cds[id] || 0; if (left > 0 && left < 0.35) { this.abilityBuffer = { id, t: 0.35 }; return true; } return false; } return true; }

  // If Ultra or High graphics can't keep up on this phone, step down once (and say so).
  watchFrameRate(dt) {
    if (this.quality === "low" || this.paused || !this.level || this.autoLowered) { this.slowFrames = 0; this.frameSamples = 0; return; }
    this.frameSamples = (this.frameSamples || 0) + 1;
    this.slowFrames = (this.slowFrames || 0) + (dt > 1 / 40 ? 1 : 0);
    if (this.frameSamples >= 240) {
      if (this.slowFrames > 150 && this.time > 6) {
        this.autoLowered = true;
        const down = this.quality === "ultra" ? "high" : "low";
        this.setQuality(down);
        this.ui.toast(`Switched to ${down === "high" ? "High" : "Low"} graphics for smoother play (Menu → Character)`);
      }
      this.frameSamples = 0; this.slowFrames = 0;
    }
  }

  // Ascension rules for the current run.
  get asc() { return ascensionMods(this.char?.ascension || 0); }

  update(dt) {
    this.time += dt;
    if (this.char?.run && !this.player?.dead) this.char.run.time += dt;
    this.frameNo = (this.frameNo || 0) + 1;
    const p = this.player, ch = this.char;
    const st = this.stats;

    // timers (multi-hit attacks, delayed effects)
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }

    if (!p.dead) {
      // buffs & cooldowns
      for (const k in p.cds) p.cds[k] = Math.max(0, p.cds[k] - dt);
      p.buffs = p.buffs.filter((b) => (b.t -= dt) > 0);
      p.invuln = Math.max(0, p.invuln - dt);
      p.slowT = Math.max(0, (p.slowT || 0) - dt);
      p.potionCd = Math.max(0, (p.potionCd || 0) - dt);
      p.hurtT += dt;
      p.foolsLuck = Math.max(0, p.foolsLuck - dt);
      this.updateClassPassives(dt);
      const tl = st.talents || {};
      ch.mp = Math.min(st.mp, ch.mp + (1 + st.mp * 0.01) * (CLASSES[ch.classId].mpRegen ?? 1) * (1 + (tl.mpRegen || 0)) * dt);
      // Talent regen, plus spells that grant hpRegen (a fraction of max health each second).
      const regenOk = !this.curseDef.noRegen; // Bloodless curse: no natural healing
      let regen = tl.regen || 0;
      for (const b of p.buffs) if (b.mods?.hpRegen) regen += b.mods.hpRegen;
      if (regen && regenOk) ch.hp = Math.min(st.hp, ch.hp + st.hp * regen * dt);
      if (p.bulwarkCd > 0) p.bulwarkCd -= dt;
      const D = difficulty(ch.difficulty);
      if (p.hurtT > D.regenDelay && regenOk && !st.mods.noRegen) ch.hp = Math.min(st.hp, ch.hp + st.hp * D.regenRate * this.asc.healMul * dt);
      ch.hp = Math.min(ch.hp, st.hp);

      // movement
      let moving = false;
      if (p.dash) {
        const d = p.dash, step = Math.min(d.t, dt);
        this.level.move(p.pos, d.dx * d.speed * step, d.dz * d.speed * step, p.r);
        d.t -= dt;
        if (d.mult) for (const e of this.enemies) if (!d.hit.has(e) && dist2(e.pos, p.pos) < e.r + 1.4) { d.hit.add(e); this.hitEnemy(e, st.atk * d.mult * d.pow, { stun: d.stun, from: p.pos }); }
        if (d.t <= 0) p.dash = null;
        moving = true;
      } else {
        const len = Math.hypot(this.input.x, this.input.z);
        if (len > 0.12) {
          const k = Math.min(1, (len - 0.12) / 0.6 + 0.35); // full speed at ~70% tilt
          const dx = this.input.x / len, dz = this.input.z / len;
          const sp = st.speed * k * (p.slowT > 0 ? 0.55 : 1);
          this.level.move(p.pos, dx * sp * dt, dz * sp * dt, p.r);
          p.face = { x: dx, z: dz };
          moving = true;
        }
      }
      p.stillT = moving ? 0 : p.stillT + dt;
      // Step into the swing. The model lunges further on top of this, in the avatar.
      if (p.swing) {
        const S = p.swing;
        S.t += dt;
        if (S.stepLeft > 0 && S.t <= S.strikeIn + dt) {
          const rate = S.step / Math.max(0.05, S.strikeIn);
          const step = Math.min(S.stepLeft, rate * dt);
          S.stepLeft -= step;
          this.level.move(p.pos, S.dx * step, S.dz * step, p.r);
        }
        if (S.t >= S.dur) p.swing = null;
      }
      p.avatar.root.position.copy(p.pos);
      p.aimT = Math.max(0, (p.aimT || 0) - dt);
      const look = p.aimT > 0 && p.aim ? p.aim : p.face;
      p.avatar.root.rotation.y = lerpAngle(p.avatar.root.rotation.y, Math.atan2(look.x, look.z), Math.min(1, dt * 22));
      p.avatar.update(dt, moving);
      p.avatar.root.visible = !(p.invisible > 0) || Math.sin(this.time * 30) > 0.3;
      p.invisible = Math.max(0, (p.invisible || 0) - dt);
      // Riposte guard that nothing hit: give back half the cooldown.
      if (p.counter && !p.counter.done) { p.counter.t -= dt; if (p.counter.t <= 0) { p.counter.done = true; const id = p.counter.id; if (p.cds[id] > 0) p.cds[id] *= 0.5; } }

      this.basicBuffer = Math.max(0, (this.basicBuffer || 0) - dt);
      if (this.input.attack || this.basicBuffer > 0) { if (this.useAbility(CLASSES[ch.classId].basic, true)) this.basicBuffer = 0; }
      if (this.abilityBuffer) { this.abilityBuffer.t -= dt; if (this.useAbility(this.abilityBuffer.id) || this.abilityBuffer.t <= 0) this.abilityBuffer = null; }
      this.level.updateFlow(p.pos);
      this.level.reveal(p.pos);
      this.checkRooms();
    }

    sfx.listen(p.pos);
    this.updateEnemies(dt, st);
    this.updateAllies(dt, st);
    this.syncSummons();
    this.updateProjectiles(dt, st);
    this.updateZones(dt);
    this.updateTraps(dt);
    this.hazards?.update(dt);
    this.secret?.update(dt);
    this.sanctum?.update(dt);
    this.updatePickups(dt);
    this.updateSouls(dt);
    this.updateFeatures(dt);
    this.level.update(dt, this.time);
    this.fx.update(dt, p.pos);
    this.updateLights();
    this.trader?.avatar.update(dt, false);
    this.shady?.avatar.update(dt, false);
    this.updateAsh(dt);
    this.ui.setInteract(this.interactable()?.label || null);
  }

  updateCamera(dt, real = dt) {
    const p = this.player;
    const target = p.pos.clone().add(this.camOffset);
    if (!this.cam) this.cam = target.clone();
    this.cam.lerp(target, Math.min(1, dt * 9));
    this.camera.position.copy(this.cam);
    if (this.shake > 0) { this.shake -= real; this.camera.position.x += rand(-0.25, 0.25); this.camera.position.z += rand(-0.25, 0.25); }
    if (this.hitShake > 0) {
      this.hitShake -= real;
      const m = this.hitShakeMag || 0.1;
      this.camera.position.x += rand(-m, m);
      this.camera.position.z += rand(-m, m);
    }
    this.camera.lookAt(this.cam.x - this.camOffset.x, 0.8, this.cam.z - this.camOffset.z);
  }

  updateLights() {
    const p = this.player.pos;
    this.playerLight.position.set(p.x, 5, p.z + 1);
    // Point the 4 torch lights at the nearest torches.
    if ((this.lightTick = (this.lightTick || 0) + 1) % 15 === 0 || !this.torchSorted) {
      this.torchSorted = [...this.level.torches].sort((a, b) => dist2(a, p) - dist2(b, p)).slice(0, 4);
    }
    this.torchLights.forEach((l, i) => {
      const t = this.torchSorted[i];
      if (!t) { l.intensity = 0; return; }
      l.position.copy(t); l.position.y = 2.3;
      l.intensity = 22 + Math.sin(this.time * 11 + i * 2) * 4;
    });
  }

  // ================= rooms, boss lock, interaction =================
  checkRooms() {
    const m = this.map, p = this.player;
    if (m.rest || this.bossDead) return;
    const b = m.bossRoom;
    const { tx, ty } = this.level.tileAt(p.pos.x, p.pos.z);
    if (!this.bossLocked && tx >= b.x + 1 && tx < b.x + b.w - 1 && ty >= b.y + 1 && ty < b.y + b.h - 1) {
      this.bossLocked = true;
      this.level.closeGates();
      // Anything standing in the doorway gets pushed into the room.
      const c = this.level.tileCenter(b.cx, b.cy);
      for (const e of this.enemies) {
        let guard = 0;
        while (this.level.isWall(e.pos.x, e.pos.z) && guard++ < 20) e.pos.lerp(c, 0.15);
      }
      this.boss.asleep = false; this.boss.aggro = true; this.boss.actionCd = 1.8;
      music.setMood("boss"); music.vibrate(150);
      this.ui.setBoss(this.boss);
      this.ui.banner(this.boss.name, "The doors slam shut behind you!");
      this.shake = 0.4;
    }
  }

  interactable() {
    const p = this.player;
    if (!p || p.dead) return null;
    const tp = this.level.teleporter;
    const fighting = this.bossLocked && !this.bossDead; // (Mordecai fights you on a rest floor)
    if (fighting && this.map.rest) return null;
    if (tp?.active && dist2(tp.pos, p.pos) < 2.2) return { label: isRestFloor(this.floor + 1) ? `To rest area (floor ${this.floor + 1})` : `Descend to floor ${this.floor + 1}`, act: () => this.descend() };
    if (this.level.bonfire && dist2(this.level.bonfire.pos, p.pos) < 3) return { label: "Bonfire", act: () => this.ui.openBonfire(this) };
    if (this.trader && dist2(this.trader.pos, p.pos) < 3.2) return { label: "Trade", act: () => this.ui.openTrader(this) };
    if (this.shady && dist2(this.shady.pos, p.pos) < 3.2) return { label: "The Ashmonger", act: () => this.ui.openTrader(this, "buy", true) };
    if (this.shrine && !this.shrine.used && dist2(this.shrine.pos, p.pos) < 2.6) return { label: `${shrineDef(this.shrine.id).name}`, act: () => this.ui.openShrine(this) };
    if (this.trial && this.trial.state === "ready" && dist2(this.trial.pos, p.pos) < 2.6) return { label: "Begin the trial", act: () => this.startTrial() };
    if (this.lore && !this.lore.used && dist2(this.lore.pos, p.pos) < 2.2) return { label: "Read the note", act: () => this.readLore() };
    return this.hazards?.interactable(p) || this.secret?.interactable(p) || this.sanctum?.interactable(p) || null;
  }
  interact() { this.interactable()?.act(); }

  descend() {
    // Walked past the bonfire without resting: the Ashmonger notices.
    if (this.map.rest && !this.restedHere) this.shadyNext = true;
    this.ui.fade(() => this.enterFloor(this.floor + 1));
  }

  rest() {
    const st = this.stats;
    this.char.hp = st.hp; this.char.mp = st.mp;
    this.char.floor = this.floor;
    this.restedHere = true;
    const hadPacts = this.char.pacts?.length;
    this.char.pacts = [];
    const fade = hadPacts ? " Your shrine pacts fade." : "";
    this.fx.ring(this.level.bonfire.pos, 4, 0xffa040, 0.8);
    // Daily runs never overwrite your real save.
    if (this.daily) { this.ui.toast(`Rested. Health and MP restored. (Daily runs aren't saved.)${fade}`); return true; }
    const ok = saveGame(this.char);
    this.ui.toast(ok ? `Rested. Health and MP restored. Progress saved.${fade}` : "Rested, but saving failed on this device.");
    return ok;
  }

  // ================= curses, ash, the Ashmonger =================
  applyCurseTo(e) {
    const C = this.curseDef || {};
    if (C.enemyHp) e.hp *= C.enemyHp;
    if (C.enemySpeed) e.speed *= C.enemySpeed;
  }

  surgeMythics(n) {
    const ch = this.char;
    for (const it of [...Object.values(ch.equipment), ...ch.inventory]) {
      if (!it?.mythic) continue;
      rollMythic(it, Math.random, n);
      if (ch.equipment.weapon === it) this.later(1.6, () => this.ui.toast(`${it.name} surges: ${statText(it.stats)}`, "#ff3d6e"));
    }
  }

  // A bonus drop from bosses, golden enemies and Ash Hunters: usually a mythic, sometimes an epic.
  tryMythic(source, pos) {
    const rolled = rollBonusRarity(Math.random, source, this.floor);
    if (rolled === "epic") { this.dropItem(pos, "epic"); return true; }
    if (rolled !== "mythic") return false;
    this.dropItem(pos, null, makeMythic(Math.random, this.floor));
    this.ui.banner("A MYTHIC weapon!", "Wild stats that surge every floor. Any class can use it.");
    this.fx.ring(pos, 4, 0xff3d6e, 1);
    return true;
  }

  // Pitch Dark curse: fog closes in and your light shrinks.
  // Fog is measured from the camera, which sits ~17 units back (~25 on portrait phones),
  // so the fog band is placed relative to that distance. That keeps your hero and a few
  // steps around them visible even in the dark, with everything beyond fading to black.
  applyDark(on) {
    this.dark = on;
    const d = this.camOffset.length();
    this.scene.fog.near = on ? d - 2 : d + 1;
    this.scene.fog.far = on ? d + 8 : d + 21;
    this.playerLight.distance = on ? 15 : 20;
    this.playerLight.intensity = on ? 26 : 30;
  }

  updateAsh(dt) {
    const a = this.ash, p = this.player;
    if (!a || p.dead || this.bossLocked || this.bossDead) return;
    a.t += dt;
    if (!a.warned && a.hunters === 0 && a.t > a.limit * 0.75) { a.warned = true; this.ui.toast("The ash grows thick. Something is hunting you. Find the boss!", "#ff8a3a"); }
    if (a.t >= a.limit) { a.t = 0; a.limit = ASH_REPEAT; a.hunters++; this.spawnAshHunter(); }
  }

  // Comes out of a room a little way off (out of sight, not right on top of you) and never stops chasing.
  spawnAshHunter() {
    const p = this.player, m = this.map;
    const rooms = m.rooms.filter((r) => r !== m.bossRoom && (r.kind !== "crack" || this.level.crackOpen)).map((r) => this.level.tileCenter(r.cx, r.cy))
      .filter((c) => dist2(c, p.pos) > 14 && !this.level.lineOfSight(c, p.pos))
      .sort((a, b) => Math.abs(dist2(a, p.pos) - 26) - Math.abs(dist2(b, p.pos) - 26));
    const at = rooms[0] || m.rooms.map((r) => this.level.tileCenter(r.cx, r.cy)).sort((a, b) => dist2(b, p.pos) - dist2(a, p.pos))[0] || p.pos.clone();
    const e = this.spawnMob("ashhunter", at);
    e.aggro = true;
    this.fx.ring(at, 2.5, 0xff7a2a, 0.6); this.fx.sparks(V(at.x, at.z), 0xff7a2a, 20, 6);
    this.ui.banner("An Ash Hunter has found you", "It won't stop chasing. Kill it, or reach the boss.");
    this.shake = 0.25;
  }

  // The Ashmonger sets up in a quiet room, away from the start and the bosses.
  placeShady() {
    const m = this.map;
    const rooms = m.rooms.filter((r) => r.kind === "normal" && r !== m.shrineRoom);
    if (!rooms.length) return;
    const r = pick(this.rng, rooms);
    const pos = this.level.tileCenter(r.cx, r.cy);
    // Clear the room so the shop isn't a fight.
    for (const e of [...this.enemies]) if (e.kind === "mob" && dist2(e.pos, pos) < 6) { e.exploded = true; e.avatar.dispose(); disposeObject(e.bar); this.enemies = this.enemies.filter((x) => x !== e); }
    const av = new Avatar("trader", 1.9, { tint: "shady" }); av.root.position.copy(pos); this.scene.add(av.root);
    this.shady = { pos, avatar: av, stock: shadyStock(this.rng, this.floor, this.char.classId), deal: emberDeal(this.floor), dealDone: false };
    this.later(4, () => this.ui.toast("You skipped the fire... someone is waiting for you in the dark (purple on the map).", "#c08aff"));
  }

  // ================= secret walls, shrines, trials =================
  // Any player attack that reaches the cracked wall chips it. Three hits and it falls.
  tryHitCrack(pos, reach, dir = null) {
    const lv = this.level, c = lv?.crack;
    if (!c || this.time - (this.crackHitT || -9) < 0.25) return;
    if (lv.crackDist(pos) > reach) return;
    if (dir) {
      const dx = c.center.x - pos.x, dz = c.center.z - pos.z, l = Math.hypot(dx, dz) || 1;
      if ((dx * dir.x + dz * dir.z) / l < 0.2) return; // must be swinging toward it
    }
    this.crackHitT = this.time;
    this.fx.sparks(V(c.center.x, c.center.z), 0xffa060, 10, 6);
    this.shake = Math.max(this.shake || 0, 0.12);
    const res = lv.hitCrack();
    if (res === "hit") this.ui.toast(c.hp === 2 ? "The wall cracks…" : "It's about to give way!");
    if (res === "broken") this.crackOpened();
  }

  crackOpened() {
    const sr = this.map.crack.room, center = this.level.tileCenter(sr.cx, sr.cy);
    this.shake = 0.35;
    this.fx.ring(center, 3, 0xffd040, 0.8);
    this.ui.banner("Secret room!", "The wall crumbles to reveal a hidden chamber");
    if (this.char.run) this.char.run.secrets++;
    this.track("cracks");
    this.dropItem(center, Math.random() < 0.35 ? "epic" : "rare");
    if (Math.random() < 0.3) this.dropItem(this.level.tileCenter(sr.cx + 1, sr.cy + 1), "rare");
    // A pile of embers and gold too.
    const k = scaleFor(this.floor).gold, embers = Math.round(randInt(Math.random, 18, 30) * k), gold = Math.round(randInt(Math.random, 30, 50) * k);
    this.char.embers = (this.char.embers || 0) + embers; this.char.gold += gold;
    this.later(0.6, () => { this.ui.floater(center, `+${embers} ✹`, "ember", 1.4); this.ui.floater(center, `+${gold}g`, "gold", 0.8); });
    if (Math.random() < 0.25) this.later(1.2, () => this.spawnMob(pickMob(Math.random, this.floor), this.level.tileCenter(sr.cx - 1, sr.cy - 1), { golden: true }));
  }

  // A shrine in a random room, offering one deal. See data/shrines.js.
  setupShrine() {
    const r = this.map.shrineRoom;
    if (!r) return;
    const id = pick(this.rng, SHRINE_ORDER);
    const pos = this.level.tileCenter(r.cx, r.cy);
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 0.4, 8), stone); base.position.y = 0.2; g.add(base);
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.6, 0.45), stone); pillar.position.y = 1.1; g.add(pillar);
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xff4a6a, emissive: 0xff2a4a, emissiveIntensity: 2 });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), glowMat); orb.position.y = 2.25; g.add(orb);
    const light = new THREE.PointLight(0xff3a5a, 10, 9, 1.6); light.position.y = 2.2; g.add(light);
    g.position.copy(pos);
    this.scene.add(g);
    this.shrine = { id, pos, group: g, orb, light, used: false };
  }

  acceptShrine() {
    const sh = this.shrine;
    if (!sh || sh.used) return;
    if (OFFERINGS[sh.id]) { if (this.useOffering(sh)) this.dimShrine(sh); return; }
    const before = this.stats;
    this.char.pacts.push(sh.id);
    this.dimShrine(sh);
    const after = computeStats(this.char, this.player.buffs);
    // Keep current health/MP in proportion when max values change.
    this.char.hp = Math.max(1, Math.min(after.hp, this.char.hp * (after.hp / before.hp)));
    this.char.mp = Math.min(after.mp, this.char.mp);
    this._statsKey = null;
    if (this.char.run) this.char.run.shrines++;
    this.fx.ring(sh.pos, 3, 0xff3a5a, 0.7);
    this.ui.banner(`${SHRINES[sh.id].name}`, "The pact is sealed until you next rest");
  }

  dimShrine(sh) {
    sh.used = true;
    sh.orb.material.emissiveIntensity = 0.1; sh.light.intensity = 0;
    this.track("shrines");
  }

  // One-time offerings (see OFFERINGS in data/shrines.js). Returns false if you can't pay.
  useOffering(sh) {
    const ch = this.char, st = this.stats;
    switch (sh.id) {
      case "bloodgift":
        if (ch.hp <= st.hp * 0.25) { this.ui.toast("You're too weak to give blood."); return false; }
        ch.hp -= st.hp * 0.2; ch.skillPoints++;
        this.ui.banner("Blood Shrine", "+1 skill point");
        return true;
      case "greedgift": {
        if (ch.gold < 30) { this.ui.toast("The shrine wants at least 30 gold."); return false; }
        ch.gold -= Math.floor(ch.gold / 2);
        const r = Math.random();
        this.dropItem(sh.pos.clone().add(V(1.4, 0)), r < 0.05 ? "legendary" : r < 0.3 ? "epic" : "rare");
        this.ui.banner("Greed Shrine", "Something glitters beside it");
        return true;
      }
      case "embergift": {
        if (!ch.potions.hp) { this.ui.toast("You need a health potion to offer."); return false; }
        ch.potions.hp--;
        const amt = Math.round(40 * scaleFor(this.floor).gold);
        ch.embers = (ch.embers || 0) + amt;
        this.ui.banner("Ember Shrine", `+${amt} ✹`);
        return true;
      }
      case "wrathgift":
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, pos = sh.pos.clone().add(V(Math.cos(a) * 3, Math.sin(a) * 3));
          if (!this.level.fits(pos.x, pos.z, 0.6)) pos.copy(sh.pos).add(V(i ? 1.5 : -1.5, 1.5));
          const e = this.spawnMob(pickMob(Math.random, this.floor), pos, { affix: pick(Math.random, ELITE_IDS) });
          e.aggro = true; e.shrineDrop = true;
          this.fx.ring(pos, 1.6, 0xb050ff, 0.5);
        }
        this.ui.banner("Wrath Shrine", "Defeat them for their treasure");
        return true;
    }
    return false;
  }

  // ================= elites, relics, achievements, lore, the trader =================
  makeElite(e, affix) {
    const A = ELITE_AFFIXES[affix];
    e.avatar.root.scale.multiplyScalar(1.15);
    for (const m of e.avatar.materials) { m.e.set(A.color); m.ei = Math.max(m.ei, 0.45); m.m.emissive?.set(A.color); m.m.emissiveIntensity = m.ei; }
    e.bar.userData.fg.material.color.set(A.color);
    if (affix === "shielded") e.shield = e.maxHp * 0.4;
    if (affix === "swift") { e.speed *= 1.45; e.fastCd = 0.7; }
  }

  hasRelic(id) { return !!this.char?.relics?.includes(id); }

  // After a floor boss: choose 1 of 3 relics. With every relic owned, take embers instead.
  offerRelic() {
    if (!this.player || this.player.dead) return;
    const choices = relicChoices(this.char.relics);
    if (!choices.length) { const a = Math.round(60 * scaleFor(this.floor).gold); this.char.embers += a; this.ui.banner("Every relic found", `+${a} ✹ instead`); return; }
    this.ui.openRelicPick?.(this, choices);
  }

  takeRelic(id) {
    if (!RELICS[id] || this.char.relics.includes(id)) return;
    this.char.relics.push(id);
    this.track("relics");
    this.ui.banner(`${RELICS[id].icon} ${RELICS[id].name}`, RELICS[id].desc);
  }

  // Counts toward achievements and hero unlocks (kept across runs).
  track(stat, n = 1) { this.announce(trackStat(stat, n)); }
  trackMax(stat, v) { this.announce(trackStat(stat, v, undefined, { max: true })); }
  announce({ classes, achievements }) {
    this.announceUnlocks(classes);
    for (const id of achievements) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      if (a) this.ui.toast(`🏆 Achievement: ${a.name}`, "#ffc64a");
    }
  }

  // Each boss room has a hazard of its own while the fight is on.
  updateArena(e, dt) {
    const room = this.map.bossRoom, p = this.player;
    const a = this.level.tileCenter(room.x, room.y), b = this.level.tileCenter(room.x + room.w - 1, room.y + room.h - 1), c = this.level.tileCenter(room.cx, room.cy);
    e.arenaT = (e.arenaT ?? 6) - dt;
    switch (e.def.arena) {
      case "rubble": // the ceiling comes down in chunks
        if (e.arenaT <= 0) {
          e.arenaT = e.enraged ? 5 : 7;
          for (let i = 0; i < (e.enraged ? 4 : 3); i++) {
            const pos = i === 0 ? p.pos.clone() : V(rand(a.x, b.x), rand(a.z, b.z));
            this.spawnZone({ owner: "enemy", pos, radius: 1.8, delay: 1.3, ticks: 1, dmg: e.atk * 1.1, status: {}, color: 0xa08060, src: e });
          }
        }
        break;
      case "spike_walls": // a row of spikes shoots across the room
        if (e.arenaT <= 0) {
          e.arenaT = e.enraged ? 6.5 : 9;
          const across = Math.random() < 0.5;
          const from = across ? V(a.x - 1, rand(a.z, b.z)) : V(rand(a.x, b.x), a.z - 1);
          if (Math.random() < 0.6) { if (across) from.z = p.pos.z; else from.x = p.pos.x; } // usually lined up with you
          const dir = across ? { x: 1, z: 0 } : { x: 0, z: 1 }, len = (across ? b.x - a.x : b.z - a.z) + 2;
          this.fx.lineTelegraph(from, dir.x, dir.z, len, 1.8, 1.1, 0xc8b8a0);
          this.later(1.1, () => {
            if (e.dying || !this.level) return;
            this.fx.beam(from, V(from.x + dir.x * len, from.z + dir.z * len), 0xe8d8c0);
            this.fx.sparks(V(from.x + dir.x * len / 2, from.z + dir.z * len / 2), 0xc8b8a0, 14, 6);
            if (!p.dead && this.onLine(p.pos, from, dir, len, 0.9 + p.r)) this.hurtPlayer(e.atk * 1.2, e);
          });
        }
        break;
      case "ash_tide": { // burning ash creeps in from the walls; stay near the middle
        const before = e.tideT || 0;
        e.tideT = before + dt;
        const half = Math.min(b.x - a.x, b.z - a.z) / 2 + 1;
        const r = Math.max(4.5, half - Math.max(0, e.tideT - 15) * (half - 4.5) / 60);
        if (before < 12 && e.tideT >= 12) this.ui.toast("Burning ash creeps in from the walls. Stay near the middle!");
        e.tideTick = (e.tideTick || 0) - dt;
        if (e.tideT > 12 && e.tideTick <= 0) {
          e.tideTick = 0.5;
          this.fx.ring(c, r, 0x8a8090, 0.5);
          if (e.tideT > 15 && !p.dead && dist2(p.pos, c) > r) { this.hurtPlayer(e.atk * 0.3, e); this.ui.floater(p.pos, "The ash burns!", "hurt"); }
        }
        break;
      }
    }
  }

  // Hitting the trader three times turns him into a secret boss.
  pokeTrader() {
    const t = this.trader, p = this.player;
    if (!t || this.bossLocked) return;
    const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 3.5 || (dx * p.face.x + dz * p.face.z) / (d || 1) < 0.5) return;
    if (this.time - (t.pokeT ?? -99) > 6) t.pokes = 0;
    t.pokeT = this.time;
    t.pokes = (t.pokes || 0) + 1;
    t.avatar.flash?.(0xffffff, 0.1);
    if (t.pokes < 3) { this.ui.toast(`Trader: "${POKE_LINES[t.pokes - 1]}"`, "#ffd84a"); return; }
    const pos = t.pos.clone();
    t.avatar.dispose(); this.trader = null;
    const e = this.spawnBossLike("boss", "hoarder", pos);
    e.asleep = false; e.aggro = true; e.actionCd = 1.5;
    this.boss = e; this.bossLocked = true; this.bossDead = false; this.bossHitTaken = false;
    this.ui.setBoss(e);
    this.ui.banner("Mordecai the Hoarder", "\"Everything's for sale. Including you.\"");
    music.setMood("boss"); music.vibrate(200); this.shake = 0.5;
    setFlag("secretSeen");
  }

  // A note from someone who came before, on some floors. Each one is found once, ever.
  placeLore() {
    if (this.daily || this.rng() > 0.4) return;
    const found = loreFound(), next = LORE.find((l) => !found.includes(l.id));
    const rooms = this.map.rooms.filter((r) => r.kind === "normal" && !r.secretHost && r !== this.map.shrineRoom);
    if (!next || !rooms.length) return;
    const r = pick(this.rng, rooms), pos = this.level.tileCenter(r.x + 1, r.y + 1);
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xe8d8b0, emissive: 0xffd890, emissiveIntensity: 0.6 }));
    paper.rotation.z = Math.PI / 2; paper.position.y = 0.9; g.add(paper);
    for (const sx of [-1, 1]) {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: 0x6a4426 }));
      knob.position.set(sx * 0.34, 0.9, 0); g.add(knob);
    }
    const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = 0.9; g.add(halo);
    g.position.copy(pos); this.scene.add(g);
    this.lore = { pos, mesh: g, paper, note: next, used: false };
  }

  readLore() {
    const L = this.lore;
    if (!L || L.used) return;
    L.used = true; L.mesh.visible = false;
    const n = collectLore(L.note.id);
    this.trackMax("loreCount", n);
    this.ui.openLore?.(L.note, n, LORE.length);
  }

  // Challenge room: a brazier in the middle. Light it to lock the doors and fight 3 waves.
  setupTrial() {
    const r = this.map.challengeRoom;
    if (!r) return;
    const pos = this.level.tileCenter(r.cx, r.cy);
    const g = new THREE.Group();
    const iron = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.8, roughness: 0.4 });
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.4, 0.5, 10), iron); bowl.position.y = 1.0; g.add(bowl);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.9, 6), iron); leg.position.y = 0.45; g.add(leg);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 7), new THREE.MeshStandardMaterial({ color: 0xb05aff, emissive: 0x8a3aff, emissiveIntensity: 2.4, transparent: true, opacity: 0.9 }));
    flame.position.y = 1.75; g.add(flame);
    const light = new THREE.PointLight(0x9a5aff, 12, 10, 1.6); light.position.y = 2; g.add(light);
    g.position.copy(pos);
    this.scene.add(g);
    this.trial = { pos, group: g, flame, light, room: r, state: "ready", wave: 0, waves: 3, alive: 0, waitT: 0 };
  }

  startTrial() {
    const t = this.trial;
    if (!t || t.state !== "ready") return;
    // You have to be inside the room (the doors close around you).
    if (this.level.roomAt(this.player.pos.x, this.player.pos.z) !== t.room.index) return;
    t.state = "fighting"; t.waitT = 1.2;
    this.level.closeBarrier("challenge");
    for (const e of this.enemies) { let guard = 0; while (this.level.isWall(e.pos.x, e.pos.z) && guard++ < 20) e.pos.lerp(t.pos, 0.15); }
    this.shake = 0.3;
    this.ui.banner("Trial of the Depths", `Survive ${t.waves} waves`);
  }

  spawnTrialWave() {
    const t = this.trial, r = t.room;
    t.wave++;
    const n = 3 + Math.floor(this.floor / 3) + difficulty(this.char.difficulty).extraMobs + (t.wave === t.waves ? 2 : 0);
    t.alive = 0;
    for (let i = 0; i < n; i++) {
      const pos = this.level.tileCenter(randInt(Math.random, r.x + 1, r.x + r.w - 2), randInt(Math.random, r.y + 1, r.y + r.h - 2));
      if (dist2(pos, this.player.pos) < 3) continue;
      const e = this.spawnMob(pickMob(Math.random, this.floor + 1), pos);
      e.trial = true; e.aggro = true;
      this.fx.ring(pos, 1.2, 0xb05aff, 0.4);
      t.alive++;
    }
    if (!t.alive) { const e = this.spawnMob(pickMob(Math.random, this.floor + 1), this.level.tileCenter(r.x + 1, r.y + 1)); e.trial = true; e.aggro = true; t.alive = 1; }
    this.ui.toast(`Wave ${t.wave} of ${t.waves}`);
  }

  trialKill() {
    const t = this.trial;
    if (!t || t.state !== "fighting") return;
    t.alive--;
    if (t.alive > 0) return;
    if (t.wave < t.waves) { t.waitT = 1.5; return; }
    // Cleared.
    t.state = "done";
    this.level.openBarrier("challenge");
    t.flame.visible = false; t.light.intensity = 0;
    this.dropItem(t.pos, Math.random() < 0.15 ? "legendary" : "epic");
    const embers = Math.round(randInt(Math.random, 25, 40) * scaleFor(this.floor).gold);
    this.char.embers = (this.char.embers || 0) + embers;
    this.ui.floater(t.pos, `+${embers} ✹`, "ember", 1.4);
    if (this.char.run) this.char.run.trials++;
    this.track("trials");
    this.fx.ring(t.pos, 4, 0xb05aff, 1);
    this.ui.banner("Trial complete!", "The doors open. Your reward waits by the brazier.");
  }

  updateFeatures(dt) {
    if (this.lore && !this.lore.used) this.lore.paper.position.y = 0.9 + Math.sin(this.time * 2.5) * 0.1;
    if (this.shrine && !this.shrine.used) { this.shrine.orb.rotation.y += dt * 1.5; this.shrine.orb.position.y = 2.25 + Math.sin(this.time * 2.5) * 0.1; }
    const t = this.trial;
    if (t) {
      if (t.state !== "done") t.flame.scale.y = 1 + Math.sin(this.time * 11) * 0.15;
      if (t.state === "fighting" && t.alive <= 0 && t.waitT > 0) { t.waitT -= dt; if (t.waitT <= 0) this.spawnTrialWave(); }
    }
  }

  // ================= player abilities =================
  abilityState(id) {
    const a = ABILITIES[id];
    const pow = abilityPower(this.char, id);
    const cdMax = a.cd * pow.cdMul;
    const mp = this.mpCost(a);
    return { id, icon: a.icon, name: a.name, cdLeft: this.player.cds[id] || 0, cdMax: cdMax * this.stats.mods.cdMul, mp, mpOk: this.char.mp >= mp };
  }
  mpCost(a) { return a.mp ? Math.round(a.mp * this.stats.mods.mpCost * (this.char.equipment.weapon?.sig === "hierophant" ? 0.8 : 1)) : 0;
  }

  // Nearest visible enemy within range, for auto-aim.
  autoTarget(range = 13) {
    const p = this.player;
    let best = null, bd = range;
    for (const e of this.enemies) {
      if (e.dying || e.asleep) continue;
      const d = dist2(e.pos, p.pos);
      if (d < bd && this.level.lineOfSight(p.pos, e.pos)) { bd = d; best = e; }
    }
    return best;
  }

  useAbility(id, basic = false) {
    const p = this.player, ch = this.char;
    if (!p || p.dead) return false;
    const a = ABILITIES[id];
    if ((p.cds[id] || 0) > 0 || p.dash) return false;
    const cost = this.mpCost(a);
    if (ch.mp < cost) {
      // Abilities (everything except the basic attack) need MP.
      if (!basic && this.time - (p.noMpT || -9) > 0.8) { p.noMpT = this.time; this.ui.floater(p.pos, "Not enough MP", "mana"); }
      return false;
    }
    const pow = abilityPower(ch, id);
    ch.mp -= cost;
    p.cds[id] = a.cd * pow.cdMul * this.stats.mods.cdMul;
    // Talent: Echo. Sometimes an ability refunds its MP and comes back twice as fast.
    const echo = this.stats.talents?.echo || 0;
    if (!basic && echo && Math.random() < echo) { ch.mp += cost; p.cds[id] *= 0.5; this.ui.floater(p.pos, "Echo!", "mana", 1.6); }
    // Aim at the nearest enemy, otherwise straight ahead.
    const tgt = this.autoTarget(basic ? 13 : 15);
    let dir = { x: p.face.x, z: p.face.z };
    if (tgt) { const dx = tgt.pos.x - p.pos.x, dz = tgt.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1; dir = { x: dx / l, z: dz / l }; }
    // Face the target for a moment (not permanently), so running while attacking stays smooth.
    p.aim = dir;
    if (!this.isMoving()) p.face = dir;
    const swing = p.avatar.attack(basic ? "attack" : "skill", basic ? 0.18 : 0.25, id, "hero") || { strikeIn: basic ? 0.2 : 0.32, dur: 0.5, big: !basic };
    p.aimT = swing.dur;
    // Don't start the next basic until this swing has landed, or the wind-up never shows.
    if (basic) p.cds[id] = Math.max(p.cds[id], swing.strikeIn + 0.14);
    const tint = CLASSES[ch.classId].accent;
    this.fx.weaponTrail(p.avatar, tint, swing.dur, swing.big ? 0.18 : 0.1);
    const step = swing.big ? 0.72 : 0.42;
    p.swing = { t: 0, strikeIn: swing.strikeIn, dur: swing.dur, step, stepLeft: step, dx: dir.x, dz: dir.z };
    let effects = a.effects;
    if (basic && ch.classId === "archer" && p.stillT >= STEADY_TIME) {
      // Steady Aim: stand still briefly and your next arrow is a heavy, piercing shot.
      effects = effects.map((e) => (e.type === "proj" ? { ...e, mult: e.mult * 1.8, pierce: true, size: 0.36, speed: e.speed * 1.3, color: 0xffd24a } : e));
      p.stillT = 0;
      this.fx.ring(p.pos, 1.2, 0xffd24a, 0.25);
    }
    this.runEffects(effects, dir, tgt, pow.dmgMul, id, swing.strikeIn, !!swing.big);
    if (!basic && this.hasRelic("echo_stone") && Math.random() < 0.15) { p.cds[id] = 0; this.ui.floater(p.pos, "Echo!", "info"); }
    if (basic && this.hasRelic("storm_sigil") && (this.stormCount = (this.stormCount || 0) + 1) % 8 === 0) {
      this.runEffects([{ type: "proj", speed: 24, mult: 0.7, count: 3, spread: 30, range: 14, size: 0.3, color: 0xfff27a }], dir, tgt, 1);
    }
    if (this.trader) this.pokeTrader();
    if (!basic) this.ui.abilityFired(id);
    return true;
  }

  runEffects(effects, dir, tgt, dmgMul, id, wind = 0, big = false) {
    const p = this.player;
    const atk = () => this.stats.atk * dmgMul;
    // One sound per use (melee plays it on every swing of a multi-hit attack).
    let cast = false;
    const castSound = (type) => {
      if (cast) return;
      cast = true;
      const synth = ABILITY_SFX[id] || DEFAULT_SFX[type] || "cast";
      const clip = clipFor(this.char.classId, id, type);
      sfx.variation(clip?.type, null, { fallback: synth, rate: clip?.rate });
    };
    const impact = IMPACT_SFX[id];
    for (const e of effects) {
      if (e.type !== "melee" && e.type !== "random") castSound(e.type);
      switch (e.type) {
        case "melee": {
          const hits = e.hits || 1;
          for (let h = 0; h < hits; h++) {
            this.later(wind + h * (e.interval || 0.1), () => {
              if (p.dead) return;
              cast = true;
              const synth = ABILITY_SFX[id] || "swing";
              const clip = clipFor(this.char.classId, id, "melee");
              sfx.variation(clip?.type, null, { fallback: synth, gap: 0.02, rate: clip?.rate });
              const color = e.color || 0xffe2c4;
              this.fx.arc(p.pos, Math.atan2(-dir.z, dir.x), e.range * (big ? 1.15 : 1), e.arc, color, 0.9, big ? 0.26 : 0.2, big ? 0.34 : 0.28);
              this.fx.slash(p.pos, Math.atan2(dir.x, dir.z), e.range * (big ? 1.05 : 0.85), color, big);
              this.tryHitCrack(p.pos, e.range + 0.3, dir);
              for (const en of this.enemies) {
                if (en.dying || en.asleep) continue;
                const dx = en.pos.x - p.pos.x, dz = en.pos.z - p.pos.z, d = Math.hypot(dx, dz);
                if (d > e.range + en.r) continue;
                if (e.arc < 360 && d > 0.5) {
                  const ang = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / d)));
                  if (ang > THREE.MathUtils.degToRad(e.arc / 2) + 0.15) continue;
                }
                this.hitEnemy(en, atk() * e.mult, { ...e, from: p.pos, juice: true, big });
              }
            });
          }
          break;
        }
        case "proj": {
          const n = e.count || 1;
          for (let i = 0; i < n; i++) {
            const off = n > 1 ? THREE.MathUtils.degToRad(-e.spread / 2 + (e.spread * i) / (n - 1)) : 0;
            const c = Math.cos(off), s = Math.sin(off);
            const dx = dir.x * c - dir.z * s, dz = dir.x * s + dir.z * c;
            this.later(wind, () => {
              if (p.dead) return;
              this.spawnProjectile({ owner: "player", pos: p.pos, dx, dz, speed: e.speed, range: e.range, dmg: atk() * e.mult, radius: e.radius, pierce: e.pierce, size: (e.size || 0.3) * (big ? 1.25 : 1), color: e.color, status: { ...e, juice: true, big }, sfx: impact });
            });
          }
          break;
        }
        case "aoe": {
          let pos = p.pos.clone();
          if (e.at === "target") pos = tgt ? tgt.pos.clone() : p.pos.clone().add(V(dir.x * 6, dir.z * 6));
          const delay = (e.delay || 0) + (e.delay ? 0 : wind);
          this.spawnZone({ owner: "player", pos, radius: e.radius, delay, ticks: e.ticks || 1, interval: e.interval || 0.3, dmg: atk() * e.mult, status: { ...e, juice: true, big }, color: e.color || 0xffffff, sfx: e.noImpact ? undefined : impact, linger: e.linger, juice: true });
          break;
        }
        case "dash": {
          const dx = e.back ? -dir.x : dir.x, dz = e.back ? -dir.z : dir.z;
          if (this.hasRelic("cinder_heart")) {
            const fire = (pos) => this.spawnZone({ owner: "player", pos: pos.clone(), radius: 2, delay: 0, ticks: 3, interval: 0.4, dmg: atk() * 0.5, status: {}, color: 0xff7a2a });
            fire(p.pos); this.later(0.22, () => fire(p.pos));
          }
          if (e.teleport) {
            const from = p.pos.clone();
            for (let i = 0; i < 20; i++) this.level.move(p.pos, (dx * e.dist) / 20, (dz * e.dist) / 20, p.r);
            this.fx.ring(from, 1.5, 0xa98bff, 0.3); this.fx.ring(p.pos, 1.5, 0xa98bff, 0.3);
          } else {
            p.dash = { dx, dz, speed: e.dist / 0.2, t: 0.2, mult: e.mult, stun: e.stun, hit: new Set(), pow: dmgMul };
          }
          if (!e.back) p.face = { x: dx, z: dz };
          if (e.invuln) p.invuln = Math.max(p.invuln, 0.3);
          break;
        }
        case "buff":
          p.buffs.push({ mods: e.mods, t: e.duration });
          if (e.invisible) { p.invisible = e.duration; for (const en of this.enemies) if (en.kind === "mob") en.aggro = false; }
          if (e.aura) {
            this.fx.wardAura(p, e.duration, e.aura);
            this.ui.floater(p.pos, ABILITIES[id].name, "heal", 1.4);
          } else this.fx.ring(p.pos, 2, 0xffe08a, 0.5);
          break;
        case "counter": {
          // Samurai Riposte: a guard window. hurtPlayer() checks it and strikes back.
          p.counter = { t: e.window, e, pow: dmgMul, id };
          const ring = new THREE.Mesh(new THREE.RingGeometry(1.05, 1.25, 40), new THREE.MeshBasicMaterial({ color: e.color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
          ring.rotation.x = -Math.PI / 2;
          const guard = p.counter;
          this.fx.add(ring, e.window, (it, k) => {
            ring.visible = p.counter === guard && guard.t > 0;
            ring.position.set(p.pos.x, 0.15, p.pos.z);
            ring.scale.setScalar(1 + Math.sin(this.time * 18) * 0.06);
            ring.material.opacity = 0.5 + 0.4 * k;
          });
          break;
        }
        case "chain": {
          // Chain Lightning: hits the enemy you're aiming at, then leaps to the nearest one it
          // hasn't hit yet, getting a little weaker each jump. Released with the cast.
          this.later(wind, () => {
            if (p.dead) return;
            const hit = new Set(), pts = [p.pos.clone()];
            let from = p.pos, dmg = atk() * e.mult;
            let target = tgt && dist2(tgt.pos, p.pos) <= e.range ? tgt : null;
            for (let j = 0; j <= e.jumps && target; j++) {
              hit.add(target); pts.push(target.pos.clone());
              this.hitEnemy(target, dmg, { stun: e.stun, from, juice: true, big, color: e.color });
              this.fx.sparks(V(target.pos.x, target.pos.z), e.color, 6, 6);
              from = target.pos; dmg *= e.falloff;
              let next = null, bd = e.jump;
              for (const en of this.enemies) {
                if (en.dying || en.asleep || hit.has(en)) continue;
                const d = dist2(en.pos, from);
                if (d < bd && this.level.lineOfSight(from, en.pos)) { bd = d; next = en; }
              }
              target = next;
            }
            // Nothing in reach: the bolt crackles out ahead of you.
            if (pts.length === 1) pts.push(V(p.pos.x + dir.x * e.range * 0.6, p.pos.z + dir.z * e.range * 0.6));
            this.fx.lightning(pts, e.color);
          });
          break;
        }
        case "heal": {
          const st = this.stats, amt = st.hp * e.pct;
          this.char.hp = Math.min(st.hp, this.char.hp + amt);
          this.ui.floater(p.pos, `+${Math.round(amt)}`, "heal");
          this.fx.ring(p.pos, 2, 0x6aff8a, 0.5);
          break;
        }
        case "summon":
          for (let i = 0; i < e.count; i++) this.spawnAlly(e.kind, e.duration);
          break;
        case "trap": {
          const pos = p.pos.clone().add(V(dir.x * 1.6, dir.z * 1.6));
          this.traps.push({ pos, radius: e.radius, arm: e.arm, life: e.life, dmg: atk() * e.mult, status: e, mesh: this.fx.trapMesh(e.root ? 0x9a7a3a : 0xff4ad0, e.radius), triggered: false, sfx: impact });
          this.traps.at(-1).mesh.position.copy(pos);
          break;
        }
        case "random": {
          sfx.play(ABILITY_SFX[id] || "card_flip");
          const pickId = e.pool[Math.floor(Math.random() * e.pool.length)];
          this.ui.floater(p.pos, ABILITIES[pickId].name + "!", "info");
          this.runEffects(ABILITIES[pickId].effects, dir, tgt, dmgMul, pickId, wind, big);
          break;
        }
      }
    }
  }

  isMoving() { return Math.hypot(this.input.x, this.input.z) > 0.12; }

  later(t, fn) { if (t <= 0) fn(); else this.timers.push({ t, fn }); }

  spawnAlly(kind, duration, power = 1) {
    const p = this.player;
    const cfg = ALLIES[kind] || ALLIES.wolf;
    const av = new Avatar(cfg.model || kind, cfg.height);
    const pos = p.pos.clone().add(V(rand(-1.2, 1.2), rand(-1.2, 1.2)));
    if (this.level.isWall(pos.x, pos.z)) pos.copy(p.pos);
    av.root.position.copy(pos); this.scene.add(av.root);
    const hp = this.stats.hp * cfg.hpPct * power;
    const ally = { pos, r: 0.45, avatar: av, life: duration, cd: 0, ...cfg, dmg: cfg.dmg * power, hp, maxHp: hp, kind };
    this.allies.push(ally);
    this.fx.ring(pos, 1.5, cfg.color, 0.4);
    return ally;
  }

  // Keeps one companion out for each equipped weapon/armor/accessory with the Summon trait.
  // Unequipping sends it away; if it dies it comes back after SUMMON_RESPAWN seconds.
  syncSummons() {
    const p = this.player;
    if (!p || p.dead) return;
    for (const slot of ["weapon", "armor", "accessory"]) {
      const it = this.char.equipment[slot];
      const mine = this.allies.filter((a) => a.slot === slot && a.life > 0);
      for (const a of mine) if (!it || a.itemId !== it.id) { a.unbound = true; a.life = 0; }
      if (!it?.summon || !ALLIES[it.summon]) continue;
      if (mine.some((a) => a.itemId === it.id)) continue;
      if ((this.summonCd[slot] || 0) > this.time) continue;
      const a = this.spawnAlly(it.summon, Infinity, SUMMON_POWER[it.rarity] || 1);
      a.slot = slot; a.itemId = it.id;
    }
  }

  usePotion(kind) {
    const p = this.player, ch = this.char, st = this.stats;
    if (!p || p.dead || p.potionCd > 0 || !ch.potions[kind]) return;
    if (kind === "hp" && ch.hp >= st.hp) return this.ui.toast("Health is already full");
    if (kind === "mp" && ch.mp >= st.mp) return this.ui.toast("MP is already full");
    ch.potions[kind]--;
    p.potionCd = 1;
    const pm = difficulty(ch.difficulty).potionMul * st.mods.potionMul * this.asc.healMul;
    if (ch.run) ch.run.potions++;
    if (kind === "hp") { const a = st.hp * POTIONS.hp.restore * (this.curseDef.potionMul || 1) * pm; ch.hp = Math.min(st.hp, ch.hp + a); this.ui.floater(p.pos, `+${Math.round(a)}`, "heal"); }
    else { const a = st.mp * POTIONS.mp.restore * pm; ch.mp = Math.min(st.mp, ch.mp + a); this.ui.floater(p.pos, `+${Math.round(a)} MP`, "mana"); }
  }

  // ================= class mechanics =================
  // The Jester's deck: the four basic cards plus any added by skill-tree masteries.
  drawCard() { const deck = [...CARD_ORDER, ...(this.char.cards || [])]; return deck[Math.floor(Math.random() * deck.length)]; }

  updateClassPassives(dt) {
    const p = this.player, cls = this.char.classId;
    if (cls === "jester") {
      // Chaos Deck: draw a card every few seconds, up to a full hand.
      if (p.hand.length < HAND_SIZE) {
        p.drawT -= dt;
        if (p.drawT <= 0) { p.drawT = CARD_DRAW; p.hand.push(this.drawCard()); }
      } else p.drawT = CARD_DRAW;
    }
  }

  // Jester: play the oldest card in hand.
  playCard() {
    const p = this.player;
    if (!p || p.dead || this.char.classId !== "jester" || !p.hand.length) return false;
    const card = p.hand[0], C = JESTER_CARDS[card];
    if (card === "swap") {
      const t = this.autoTarget(12);
      if (!t || t.kind === "boss") { this.ui.floater(p.pos, t ? "Too heavy to swap!" : "No one to swap with", "info"); return false; }
      const from = p.pos.clone();
      if (!this.level.fits(t.pos.x, t.pos.z, p.r) || !this.level.fits(from.x, from.z, t.r)) { this.ui.floater(p.pos, "No room to swap", "info"); return false; }
      p.pos.copy(t.pos); t.pos.copy(from);
      this.fx.ring(from, 1.5, 0xff6ad5, 0.35); this.fx.ring(p.pos, 1.5, 0xff6ad5, 0.35);
      this.hitEnemy(t, this.stats.atk * 0.8, { stun: 1.4 });
      p.invuln = Math.max(p.invuln, 0.3);
    } else if (card === "wild") {
      const r = Math.random();
      if (r < 0.7) {
        const boons = [["Lucky Hand: +40% damage", { atkMul: 1.4 }], ["Sharp Eyes: +50% crit", { crit: 50 }], ["Quick Feet: faster", { speed: 2 }]];
        const [label, mods] = boons[Math.floor(Math.random() * boons.length)];
        p.buffs.push({ mods, t: 6 });
        this.ui.floater(p.pos, label, "info");
        this.fx.ring(p.pos, 2, 0xffe14a, 0.5);
      } else if (r < 0.85) {
        p.slowT = 3;
        this.ui.floater(p.pos, "Bad draw: slowed!", "hurt");
      } else {
        const st = this.stats, loss = Math.min(this.char.hp - 1, st.hp * 0.08);
        this.char.hp -= Math.max(0, loss);
        this.ui.floater(p.pos, "Bad draw: -8% health", "hurt");
      }
    } else if (card === "joker") {
      // Nearby enemies turn on each other. Bosses are only dazed.
      let n = 0;
      for (const e of this.enemies) {
        if (e.dying || e.asleep || dist2(e.pos, p.pos) > 9) continue;
        if (e.kind === "boss") { e.stun = Math.max(e.stun, 0.6); continue; }
        e.confused = e.kind === "mini" ? 2 : 3.5; e.cd = 0.3; n++;
        e.avatar.flash(0xff6ad5, 0.3);
      }
      this.fx.ring(p.pos, 9, 0xff6ad5, 0.6);
      this.ui.floater(p.pos, n ? "Joker! They fight each other" : "Joker! (no one nearby)", "info");
    } else if (card === "ace") {
      this.runEffects([{ type: "proj", speed: 19, mult: 1.2, count: 12, spread: 330, range: 11, size: 0.3, pierce: true, color: 0xffe14a }], { x: p.face.x, z: p.face.z }, null, 1);
      this.ui.floater(p.pos, "Ace of Blades!", "info");
    } else if (card === "mirror") {
      const d = this.spawnAlly("decoy", 6, 1);
      if (d) {
        d.pos.copy(p.pos); d.avatar.root.position.copy(p.pos);
        for (const s2 of d.avatar.materials) { s2.m.transparent = true; s2.m.opacity = 0.6; }
      }
      p.invisible = 1; for (const en of this.enemies) if (en.kind === "mob") en.aggro = false;
      this.ui.floater(p.pos, "Mirror Image!", "info");
    } else if (card === "encore") {
      p.hand.shift();
      for (let i = 0; i < 2; i++) p.hand.push(this.drawCard());
      if (p.hand.length > HAND_SIZE + 1) p.hand.length = HAND_SIZE + 1;
      this.ui.floater(p.pos, "Encore!", "info");
      if (C) this.ui.cardPlayed?.(card);
      return true;
    } else if (card === "luck") {
      p.foolsLuck = 20;
      this.ui.floater(p.pos, "Fool's Luck: cheat death for 20s", "info");
      this.fx.ring(p.pos, 2, 0xffe14a, 0.5);
    }
    p.hand.shift();
    if (C) this.ui.cardPlayed?.(card);
    return true;
  }

  // Joker card: a confused enemy attacks whichever other enemy is closest.
  confusedAI(e, dt, speed) {
    e.confused -= dt; e.cd -= dt;
    let t = null, bd = 9;
    for (const o of this.enemies) { if (o === e || o.dying || o.asleep) continue; const d = dist2(o.pos, e.pos); if (d < bd) { bd = d; t = o; } }
    if (!t) return false;
    const dx = t.pos.x - e.pos.x, dz = t.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
    e.avatar.root.rotation.y = Math.atan2(dx, dz);
    if (l > e.r + t.r + 0.6) { this.level.move(e.pos, (dx / l) * speed * dt, (dz / l) * speed * dt, e.r); return true; }
    if (e.cd <= 0) {
      e.cd = 0.9; e.avatar.attack("attack", 0.2);
      t.hp -= e.atk * 1.5; t.aggro = true; t.avatar.flash(0xff6ad5, 0.12);
      this.ui.floater(t.pos, Math.round(e.atk * 1.5), "dmg", t.def.height);
      if (t.hp <= 0) this.killEnemy(t);
    }
    return false;
  }

  // Death Knight: fallen enemies leave a soul for a few seconds. Walk over it to raise a minion.
  dropSoul(pos) {
    const mesh = this.fx.projectileMesh(0x6ad8ff, 0.32);
    mesh.position.set(pos.x, 0.9, pos.z);
    this.souls.push({ pos: V(pos.x, pos.z), mesh, t: SOUL_LIFE });
  }

  maxRaised() { return (this.char.ranks["1-4"] || 0) ? 3 : 2; } // Unholy: one more after Army of the Dead

  updateSouls(dt) {
    const p = this.player;
    for (let i = this.souls.length - 1; i >= 0; i--) {
      const so = this.souls[i];
      so.t -= dt;
      so.mesh.position.y = 0.9 + Math.sin(this.time * 5 + i) * 0.15;
      so.mesh.scale.setScalar(0.32 * Math.min(1, so.t / 1.2 + 0.3));
      let used = false;
      if (!p.dead && dist2(so.pos, p.pos) < 1.6) {
        const raised = this.allies.filter((a) => a.raised && a.life > 0);
        if (raised.length >= this.maxRaised()) {
          // At the limit: the oldest one crumbles to make room.
          const oldest = raised.reduce((a, b) => (a.life < b.life ? a : b));
          oldest.life = 0;
        }
        const a = this.spawnAlly("ghoul", RAISED_LIFE, 0.9);
        a.raised = true; a.pos.copy(so.pos); a.avatar.root.position.copy(so.pos);
        this.fx.beam(so.pos, p.pos, 0x6ad8ff); this.fx.sparks(V(so.pos.x, so.pos.z), 0x6ad8ff, 10, 5);
        this.ui.floater(so.pos, "Risen!", "info");
        used = true;
      }
      if (used || so.t <= 0) { disposeObject(so.mesh); this.souls.splice(i, 1); }
    }
  }

  // Ranger: wolf bites and trap hits mark enemies; marked enemies take extra damage.
  markEnemy(e) {
    if (e.dying) return;
    if (!(e.mark > 0)) { this.ui.floater(e.pos, "Marked", "info", e.def.height); e.avatar.flash(0xb8ff8a, 0.15); }
    e.mark = MARK_TIME;
  }

  // Archer: big enemies show a glowing weak point for a few seconds now and then.
  updateWeakPoint(e, dt) {
    if (e.aggro && !e.asleep) {
      e.weakT -= dt;
      if (e.weakOpen > 0) e.weakOpen -= dt;
      else if (e.weakT <= 0) { e.weakT = WEAK_EVERY; e.weakOpen = WEAK_OPEN; this.ui.floater(e.pos, "Weak point!", "info", e.def.height + 0.4); }
    }
    const show = e.weakOpen > 0;
    e.weakMesh.visible = show;
    if (show) e.weakMesh.position.set(e.pos.x, e.def.height * 0.8 + Math.sin(this.time * 8) * 0.1, e.pos.z + e.r * 0.5);
  }

  // ================= embers =================
  emberDrop(e) {
    if (e.summoned) return 0;
    const [lo, hi] = e.def?.embers || EMBER_DROP[e.kind] || EMBER_DROP.mob;
    const k = scaleFor(this.floor).gold * (e.golden ? 4 : 1) * (this.curseDef.embers || 1) * (e.affix ? ELITE_STATS.embers : 1)
      * (this.hasRelic("ember_magnet") ? 1.3 : 1) * (this.char.equipment.weapon?.sig === "emberking" ? 1.4 : 1);
    return Math.round(randInt(Math.random, lo, hi) * k);
  }

  // Embers dropped on death wait near the start of the floor you died on.
  placeLostEmbers() {
    const lost = loadLostEmbers();
    if (!lost || lost.floor !== this.floor || !(lost.amount > 0)) return;
    const p = this.player.pos;
    let pos = V(p.x, p.z);
    for (const [ox, oz] of [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]]) if (this.level.fits(p.x + ox, p.z + oz, 0.6)) { pos = V(p.x + ox, p.z + oz); break; }
    const mesh = this.fx.projectileMesh(0xff7a2a, 0.5);
    mesh.position.set(pos.x, 0.8, pos.z);
    this.emberPile = { pos, mesh, amount: lost.amount };
    this.later(1.2, () => this.ui.toast(`Your lost embers (${lost.amount} ✹) are here. Grab them!`, "#ff8a3a"));
  }

  updateEmberPile() {
    const pile = this.emberPile, p = this.player;
    if (!pile) return;
    pile.mesh.position.y = 0.8 + Math.sin(this.time * 3) * 0.15;
    if (p.dead || dist2(pile.pos, p.pos) > 1.6) return;
    this.char.embers = (this.char.embers || 0) + pile.amount;
    this.ui.banner("Embers recovered", `+${pile.amount} ✹`);
    this.fx.sparks(V(pile.pos.x, pile.pos.z), 0xff8a3a, 16, 6);
    disposeObject(pile.mesh);
    this.emberPile = null;
    clearLostEmbers();
  }

  announceUnlocks(ids) {
    for (const id of ids || []) this.ui.banner(`${CLASSES[id].name} unlocked!`, "Pick them on your next new game");
  }

  // ================= damage =================
  hitEnemy(e, base, o = {}) {
    if (e.dying) return;
    const st = this.stats;
    const weak = o.proj && e.weakOpen > 0; // Archer weak point: guaranteed, heavier crit
    const crit = weak || Math.random() * 100 < st.crit;
    const marked = (e.mark > 0 ? MARK_BONUS : 1) * (this.hasRelic("glass_crown") ? 1.3 : 1) * (this.hasRelic("executioner") && e.hp < e.maxHp * 0.25 ? 1.4 : 1);
    const tl = st.talents || {};
    // Talents: extra crit damage, damage while moving, Last Stand at low health. (Summons don't get these.)
    const own = !o.ally;
    let talentMul = 1;
    if (own && tl.moveDmg && this.isMoving()) talentMul *= 1 + tl.moveDmg;
    if (own && tl.lastStand && this.char.hp < st.hp * 0.35) talentMul *= 1.2;
    const mods = st.mods;
    const critMul = 1.75 + (own ? (tl.critDmg || 0) + mods.critBonus : 0);
    const dmg = Math.max(1, base * rand(0.9, 1.1) * (weak ? 2.2 + (tl.critDmg || 0) + (own ? mods.critBonus : 0) : crit ? critMul : 1) * marked * talentMul * (this.curseDef.enemyTaken || 1) * (50 / (50 + e.defn)));
    if (own && crit && tl.critHeal && (this.time - (this.lastCritHeal || -9)) > 0.25) {
      this.lastCritHeal = this.time;
      this.char.hp = Math.min(st.hp, this.char.hp + st.hp * tl.critHeal);
    }
    e.hitT = this.time;
    const run = this.char.run;
    if (run && own) { run.dmgDealt += Math.min(dmg, Math.max(0, e.hp)); run.biggestHit = Math.max(run.biggestHit, Math.round(dmg)); }
    if (weak) this.fx.sparks(V(e.pos.x, e.pos.z), 0xffe060, 8, 6);
    if (own && crit && this.hasRelic("vampire_tooth") && !this.player.dead) this.char.hp = Math.min(st.hp, this.char.hp + st.hp * 0.02 * this.asc.healMul);
    if (own && crit && this.char.equipment.weapon?.sig === "hoarder") { this.char.gold += 2; }
    if (own && this.char.equipment.weapon?.sig === "tyrant" && Math.random() < 0.25) { e.poison = Math.max(e.poison, 3); e.poisonDps = Math.max(e.poisonDps, st.atk * 0.3); }
    if (e.shield > 0) {
      // Shielded elites: the shield soaks damage first. Breaking it stuns them briefly.
      e.shield -= dmg;
      if (e.shield <= 0) { e.shield = 0; e.stun = Math.max(e.stun, 1); this.ui.floater(e.pos, "Shield broken!", "info", e.def.height); this.fx.ring(e.pos, 1.6, 0x6ab4ff, 0.3); }
    } else e.hp -= dmg;
    e.aggro = true; e.asleep = false;
    e.avatar.flash(crit ? 0xffe060 : 0xffffff);
    sfx.variation("hit_impact", e.pos, { pitch: (e.kind === "mob" ? 1 : 0.8) * (0.9 + Math.random() * 0.2), gap: crit ? 0.06 : 0.05, fallback: crit ? "crit" : "hit" });
    this.ui.floater(e.pos, Math.round(dmg) + (crit ? "!" : ""), crit ? "crit" : "dmg", e.def.height);
    const resist = e.kind === "boss" ? 0.3 : e.kind === "mini" ? 0.5 : 1;
    if (o.stun) e.stun = Math.max(e.stun, o.stun * resist);
    if (o.root) e.root = Math.max(e.root, o.root * resist);
    if (o.slow) e.slow = Math.max(e.slow, o.slow);
    if (o.poison) { e.poison = o.poison; e.poisonDps = Math.max(e.poisonDps, base * 0.35); }
    const drain = (o.drain || 0) + mods.drain;
    if (drain && !this.player.dead) {
      const st2 = this.stats, heal = dmg * drain * this.asc.healMul;
      this.char.hp = Math.min(st2.hp, this.char.hp + heal);
      this.drainAcc = (this.drainAcc || 0) + heal;
      if (this.drainAcc >= 3) { this.ui.floater(this.player.pos, `+${Math.round(this.drainAcc)}`, "heal"); this.drainAcc = 0; }
    }
    if (o.pull && e.kind !== "boss") {
      const p = this.player.pos, dx = p.x - e.pos.x, dz = p.z - e.pos.z, l = Math.hypot(dx, dz);
      const go = Math.max(0, l - (this.player.r + e.r + 0.6));
      if (go > 0) for (let i = 0; i < 10; i++) this.level.move(e.pos, (dx / l) * go / 10, (dz / l) * go / 10, e.r);
      this.fx.beam(e.pos, p, 0x6ad8ff);
    }
    if (o.knock && e.kind === "mob" && o.from && !o.juice) {
      const dx = e.pos.x - o.from.x, dz = e.pos.z - o.from.z, l = Math.hypot(dx, dz) || 1;
      this.level.move(e.pos, (dx / l) * o.knock, (dz / l) * o.knock, e.r);
    }
    if (o.juice && !o.ally) this.landBlow(e, o);
    // Hitting one member of a group wakes up its friends.
    if (e.kind === "mob") for (const o2 of this.enemies) if (!o2.asleep && dist2(o2.pos, e.pos) < 7) o2.aggro = true;
    if (own && !o.noSig) this.weaponSig(e, dmg, crit);
    if (e.hp <= 0 && !e.dying) this.killEnemy(e);
  }

  // The moment a hero's attack connects: flash, sparks, a shove, a short freeze and a shake.
  // One freeze per swing, so a six-hit flurry doesn't lock the phone.
  landBlow(e, o) {
    const color = o.color || 0xffe2c4;
    const big = !!o.big;
    // A hot tint, not a white-out: the impact disc is the bright flash, the body stays readable.
    e.avatar.flash(color, big ? 0.16 : 0.12, big ? 0.7 : 0.5);
    this.fx.impact(e.pos, color, big);
    this.fx.sparks(V(e.pos.x, e.pos.z), color, big ? 11 : 7, big ? 8 : 6);
    if (e.kind !== "boss" && o.from) {
      const base = o.knock != null ? o.knock : (big ? 1.7 : 1.05);
      const knock = base * (e.kind === "mini" ? 0.4 : 1);
      const dx = e.pos.x - o.from.x, dz = e.pos.z - o.from.z, l = Math.hypot(dx, dz) || 1;
      this.level.move(e.pos, (dx / l) * knock, (dz / l) * knock, e.r);
    }
    if (this.time - (this.lastStop || -1) > 0.12) {
      this.lastStop = this.time;
      this.hitStop = big ? 0.09 : 0.07;
      this.hitShake = big ? 0.18 : 0.11;
      this.hitShakeMag = big ? 0.22 : 0.1;
    }
  }

  // Boss-soul weapons: each has its own on-hit effect.
  weaponSig(e, dmg, crit) {
    const sig = this.char.equipment.weapon?.sig;
    if (!sig || e.dying) return;
    const p = this.player, st = this.stats, T = this.time;
    const boss = e.kind === "boss";
    if (sig === "warden" && T - (this.sigT || -99) > SIG_CHAIN_CD) {
      this.sigT = T;
      if (!boss) {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1, go = Math.max(0, l - (p.r + e.r + 0.6));
        for (let i = 0; i < 10; i++) this.level.move(e.pos, (dx / l) * go / 10, (dz / l) * go / 10, e.r);
      }
      e.stun = Math.max(e.stun, boss ? 0.5 : 1.0);
      this.fx.beam(e.pos, p.pos, 0x9aa4b8);
      this.ui.floater(e.pos, "Chained!", "info", e.def.height);
    } else if (sig === "gaoler" && Math.random() < 0.2) {
      e.root = Math.max(e.root, boss ? 0.4 : 1.2); e.avatar.flash(0xc8a050, 0.2);
    } else if (sig === "drake" && crit && T - (this.sigT || -99) > 0.4) {
      this.sigT = T;
      this.fx.ring(e.pos, 2.5, 0xff7a1a, 0.35); this.fx.sparks(V(e.pos.x, e.pos.z), 0xff7a1a, 12, 7);
      for (const o of [...this.enemies]) if (o !== e && !o.dying && !o.asleep && dist2(o.pos, e.pos) < 2.5 + o.r) this.hitEnemy(o, dmg * 0.6, { noSig: true, from: e.pos });
    } else if (sig === "spiderqueen") {
      e.slow = Math.max(e.slow, 2);
    } else if (sig === "plaguemother") {
      e.poison = Math.max(e.poison, 3); e.poisonDps = Math.max(e.poisonDps, st.atk * 0.3);
    } else if (sig === "fallen") {
      this.char.hp = Math.min(st.hp, this.char.hp + dmg * 0.05);
    } else if (sig === "revenant" && Math.random() < 0.15 && T - (this.sigT || -99) > 1) {
      this.sigT = T;
      e.stun = Math.max(e.stun, boss ? 0.4 : 1.2); e.avatar.flash(0x9ae8ff, 0.4);
      this.ui.floater(e.pos, "Frozen!", "info", e.def.height);
    } else if (sig === "colossus") {
      this.sigHits = (this.sigHits || 0) + 1;
      if (this.sigHits >= SIG_SHOCK_EVERY) {
        this.sigHits = 0;
        this.fx.ring(p.pos, 3.5, 0xc8a070, 0.4); this.shake = Math.max(this.shake || 0, 0.15);
        for (const o of [...this.enemies]) if (!o.dying && !o.asleep && dist2(o.pos, p.pos) < 3.5 + o.r) this.hitEnemy(o, st.atk * 0.8, { noSig: true, stun: 0.6, from: p.pos });
      }
    }
  }

  // Samurai Riposte: the hit is blocked and you cut everything around you.
  riposte() {
    const p = this.player, c = p.counter, e = c.e;
    c.t = 0; c.done = true;
    p.invuln = Math.max(p.invuln, 0.5);
    sfx.play("parry");
    this.ui.floater(p.pos, "Parry!", "crit", 1.6);
    this.fx.ring(p.pos, e.range, e.color, 0.35);
    this.fx.arc(p.pos, 0, e.range, 360, e.color);
    this.fx.sparks(V(p.pos.x, p.pos.z), 0xffffff, 14, 9);
    this.shake = Math.max(this.shake || 0, 0.18);
    for (const en of [...this.enemies]) if (!en.dying && !en.asleep && dist2(en.pos, p.pos) < e.range + en.r) this.hitEnemy(en, this.stats.atk * e.mult * c.pow, { stun: e.stun, knock: 2.2, from: p.pos });
  }

  // Traps hurt monsters too (no crits, no XP bonus, but a kill still counts).
  trapHurtEnemy(e, dmg) {
    if (e.dying || e.asleep) return;
    e.hp -= dmg; e.aggro = true;
    e.avatar.flash(0xff7040);
    this.ui.floater(e.pos, Math.round(dmg), "dmg", e.def.height);
    if (e.hp <= 0) this.killEnemy(e);
  }

  hurtPlayer(raw, src) {
    const p = this.player;
    if (p.dead || p.invuln > 0) return;
    if (p.counter && p.counter.t > 0) { this.riposte(); return; }
    const st = this.stats, tl = st.talents || {};
    // Talent: dodge.
    if (tl.dodge && Math.random() < tl.dodge) { p.invuln = 0.15; this.ui.floater(p.pos, "Dodge!", "info", 1.4); return; }
    let mul = 1;
    if (tl.lastStand && this.char.hp < st.hp * 0.35) mul *= 0.7;
    // Talent: Bulwark halves one hit every 6s.
    if (tl.bulwark && !(p.bulwarkCd > 0)) { mul *= 0.5; p.bulwarkCd = 6; this.fx.ring(p.pos, 1.6, 0x9fc8ff, 0.35); }
    // Talent: thorns hurt melee attackers back.
    if (tl.thorns && src && src.pos && !src.dying && this.enemies.includes(src) && dist2(src.pos, p.pos) < 4.5) this.trapHurtEnemy(src, raw * tl.thorns);
    if (this.hasRelic("glass_crown")) mul *= 1.2;
    if (this.hasRelic("iron_will") && this.char.hp < st.hp * 0.3) mul *= 0.75;
    const dmg = Math.max(1, raw * rand(0.9, 1.1) * mul * (this.curseDef.playerTaken || 1) * (50 / (50 + st.def)) * st.mods.dmgTaken * this.asc.dmgTaken);
    if (this.char.run) this.char.run.dmgTaken += Math.min(dmg, Math.max(0, this.char.hp));
    this.char.hp -= dmg;
    if (src?.name) this.lastHitBy = src.name;
    // Ashen Knight set: send part of the hit back.
    if (st.mods.reflect && src && !src.dying && this.enemies.includes(src)) {
      const back = dmg * st.mods.reflect;
      src.hp -= back; src.hitT = this.time;
      this.ui.floater(src.pos, Math.round(back), "dmg", src.def.height);
      if (src.hp <= 0) this.killEnemy(src);
    }
    if (this.bossLocked && !this.bossDead) this.bossHitTaken = true;
    if (src?.affix === "vampiric" && !src.dying) { src.hp = Math.min(src.maxHp, src.hp + dmg * 1.5); src.avatar.flash(0xff3a5a, 0.12); }
    p.hurtT = 0; p.invuln = 0.12;
    if (this.hasRelic("wraith_cloak") && this.time > (p.cloakCd || 0)) { p.invuln = 0.8; p.cloakCd = this.time + 6; this.fx.ring(p.pos, 1.5, 0xc8c8ff, 0.4); }
    music.vibrate(dmg > st.hp * 0.15 ? 90 : 35);
    sfx.play("hurt");
    if (this.char.hp <= 0 && p.foolsLuck > 0) {
      // Jester's Fool's Luck card: cheat death once.
      p.foolsLuck = 0; this.char.hp = st.hp * 0.25; p.invuln = 1.2;
      this.fx.ring(p.pos, 3, 0xffe14a, 0.6);
      this.ui.banner("Fool's Luck!", "Death missed you this time");
    }
    if (this.char.hp <= 0 && this.hasRelic("phoenix_ash") && !p.phoenixUsed) {
      p.phoenixUsed = true; this.char.hp = st.hp * 0.3; p.invuln = 1.5;
      this.fx.ring(p.pos, 4, 0xff8a2a, 0.8); this.fx.sparks(V(p.pos.x, p.pos.z), 0xff8a2a, 24, 9);
      this.ui.banner("Phoenix Ash!", "You rise from the flames");
    }
    p.avatar.flash(0xff2020, 0.15);
    this.ui.floater(p.pos, Math.round(dmg), "hurt");
    this.ui.hurt();
    if (p.invisible > 0) p.invisible = 0;
    if (this.char.hp <= 0) this.die();
  }

  die() {
    const p = this.player;
    this.char.hp = 0; p.dead = true;
    if (this.char.run) this.char.run.killer = this.lastHitBy || "the Depths";
    this.newBest = !this.daily && recordBest(this.char.classId, this.char.difficulty, this.floor);
    if (this.bossLocked && !this.bossDead) this.track("bossDeaths");
    music.setMood("calm"); music.vibrate([80, 60, 220]);
    // Embers you were carrying since your last rest stay on this floor. Reach it again to get them back.
    // Die again first and they're gone for good.
    if (this.daily) this.dailyResult = recordDaily(this.daily, { floor: this.floor, bossKills: this.char.bossKills || 0, kills: this.char.kills }, this.char.classId);
    const lost = (this.char.embers || 0) - (loadSave()?.char.embers || 0);
    if (!this.daily && lost > 0 && loadSave()) saveLostEmbers({ floor: this.floor, amount: lost });
    p.avatar.root.rotation.x = -Math.PI / 2; p.avatar.root.position.y = 0.3;
    this.timers.push({ t: 1.4, fn: () => this.ui.onDeath(this) });
  }

  killEnemy(e) {
    // Zombies sometimes get back up once. Hit it while it's down to finish it for good.
    if (e.def?.rise && e.kind === "mob" && !e.rose && !e.summoned && !e.golden && !e.exploded && Math.random() < e.def.rise) {
      e.rose = true; e.down = 2.6; e.hp = 1; e.poison = 0; e.state = "idle";
      sfx.mob(e.type, "die", e.pos, "enemy_die");
      return;
    }
    e.dying = true;
    this.fx.sparks(V(e.pos.x, e.pos.z), e.golden ? 0xffd040 : 0xbfb6a8, e.kind === "mob" ? 10 : 30, e.kind === "mob" ? 6 : 10);
    e.avatar.dispose(); disposeObject(e.bar);
    if (e.weakMesh) disposeObject(e.weakMesh);
    this.enemies = this.enemies.filter((x) => x !== e);
    if (e.kind === "boss") bossSound("boss_die", e, { vol: 1.2 });
    else if (e.kind === "mini") bossSound("boss_die", e, { vol: 0.8 });
    else if (!e.exploded) sfx.mob(e.type, "die", e.pos, "enemy_die");
    if (e.trial) this.trialKill(e); // counts even for imps that blow themselves up
    if (e.exploded) return; // blast imps that blow themselves up give nothing
    const ch = this.char;
    this.char.kills++;
    const mods = this.stats.mods, run = ch.run;
    if (!e.summoned && e.type) {
      if (recordKill(e.type) && e.kind === "mob") this.ui.toast(`New Codex entry: ${MOBS[e.type]?.name || e.name}`);
    }
    const plunder = ch.equipment.weapon?.sig === "goblinking" ? 1.6 : 1; // Kingsplunder weapon
    const gold = Math.round(randInt(Math.random, e.gold[0], e.gold[1]) * plunder * (this.stats.goldMul || 1) * mods.goldMul);
    ch.gold += gold;
    this.ui.floater(e.pos, `+${gold}g`, "gold", 0.6);
    const embers = Math.round(this.emberDrop(e) * mods.emberMul);
    if (run) { run.kills++; run.gold += gold; run.embers += embers; if (e.kind === "mini") run.minis++; if (e.kind === "boss") run.bosses++; }
    if (embers) { ch.embers = (ch.embers || 0) + embers; this.ui.floater(e.pos, `+${embers} ✹`, "ember", 1.2); }
    if (e.golden) this.track("goldenKills");
    if (e.affix) {
      this.track("elites");
      if (e.affix === "explosive") this.spawnZone({ owner: "enemy", pos: e.pos.clone(), radius: 3, delay: 0.9, ticks: 1, dmg: e.atk * 1.6, status: {}, color: 0xff8a2a });
    }
    if (e.shrineDrop) this.dropItem(e.pos, "epic");
    if (this.hasRelic("bone_charm") && Math.random() < 0.12 && !this.player.dead) {
      const st = this.stats, a = st.hp * 0.05 * this.asc.healMul;
      ch.hp = Math.min(st.hp, ch.hp + a); this.ui.floater(this.player.pos, `+${Math.round(a)}`, "heal");
    }
    if (ch.classId === "deathknight" && e.kind !== "boss") this.dropSoul(e.pos);
    // Gravecaller weapon: some kills rise again on your side.
    if (ch.equipment.weapon?.sig === "lichlord" && e.kind !== "boss" && Math.random() < 0.2 && !this.player.dead) {
      const a = this.spawnAlly("ghoul", 12, 0.9); a.pos.copy(e.pos); a.avatar.root.position.copy(e.pos);
      this.ui.floater(e.pos, "Risen!", "info");
    }
    // Volatile Dead curse: the body bursts a moment later.
    if (this.curseDef.volatile && e.kind === "mob") this.volatileBurst(e);
    if (e.def?.relentless) { this.ui.toast("The Ash Hunter falls. The ash settles... for now.", "#ff8a3a"); this.tryMythic("hunter", e.pos); }
    if (e.golden) this.tryMythic("golden", e.pos);
    const lv = gainXp(ch, e.xp, this.floor);
    // Your level can't pass the floor you're on; tell the player once per floor.
    if (!lv && ch.level >= this.floor && ch.xp >= xpToNext(ch.level) && this.capNoticeFloor !== this.floor) {
      this.capNoticeFloor = this.floor;
      this.ui.toast(`Level ${ch.level} is the most you can reach on floor ${this.floor}. Your XP is saved; go deeper to level up.`);
    }
    if (lv) {
      this.ui.banner(`Level ${ch.level}!`, `+${lv} skill point${lv > 1 ? "s" : ""} · open the menu to spend`);
      this.fx.ring(this.player.pos, 3, 0xffd040, 0.8);
    }
    if (e.golden) this.goldenReward(e);
    else if (e.sanctum) this.sanctum?.reward(e);
    else if (e.secret) this.secret?.reward(e);
    else if (e.kind === "mini") this.dropItem(e.pos, null, makeLoot(Math.random, this.floor, "mini", undefined, this.char.classId));
    else if (e.kind === "boss") this.bossDefeated(e);
    else if (Math.random() < mobDropChance(this.floor)) this.dropItem(e.pos, null, makeLoot(Math.random, this.floor, "mob", undefined, this.char.classId));
  }

  volatileBurst(e) {
    const pos = V(e.pos.x, e.pos.z), R = 2.2, dmg = e.atk * 1.1;
    this.fx.telegraph(pos, R, 0.7, 0xff6a1a);
    this.later(0.7, () => {
      if (!this.level) return;
      this.fx.ring(pos, R, 0xff6a1a, 0.35); this.fx.sparks(pos, 0xff8a2a, 12, 8);
      if (!this.player.dead && dist2(pos, this.player.pos) < R + this.player.r) this.hurtPlayer(dmg);
      this.hurtAlliesNear(pos, R, dmg);
    });
  }

  // A zombie lying on the floor: falls, twitches, then hauls itself back up.
  updateDowned(e, dt) {
    const body = e.avatar.body, total = 2.6;
    e.down -= dt;
    const t = total - e.down;
    let lie = Math.min(1, t / 0.35);                      // topple over
    if (e.down < 0.7) lie = Math.max(0, e.down / 0.7);   // climb back up
    body.rotation.x = -1.45 * lie * lie;
    if (lie === 1 && Math.random() < 0.08) body.rotation.z = (Math.random() - 0.5) * 0.15; // twitch
    if (e.bar) e.bar.visible = false;
    if (e.down <= 0) {
      e.down = 0; body.rotation.set(0, body.rotation.y, 0);
      e.hp = e.maxHp * 0.45; e.aggro = true; e.cd = 0.6;
      this.fx.sparks(V(e.pos.x, e.pos.z), 0x8a9a5a, 8, 4);
      this.ui.floater(e.pos, "It rises!", "info", e.def.height);
      sfx.mob(e.type, "rise", e.pos, "zombie_aggro");
    }
  }

  goldenReward(e) {
    if (Math.random() < 0.5) {
      const rarity = Math.random() < GOLDEN_LEGENDARY_CHANCE ? "legendary" : "epic";
      this.dropItem(e.pos, rarity);
      this.ui.banner("Golden treasure!", `An ${rarity === "epic" ? "epic" : "legendary"} item dropped`);
    } else {
      const sp = Math.random() < 0.5 ? 1 : 2;
      this.char.skillPoints += sp;
      this.ui.banner("Golden treasure!", `+${sp} skill point${sp > 1 ? "s" : ""}`);
    }
    this.fx.ring(e.pos, 4, 0xffd040, 1);
  }

  bossDefeated(e) {
    this.bossDead = true;
    this.track("bosses");
    if (e.type === "emberking") this.track("emberking");
    if (e.def.secret) { this.track("secretBoss"); this.dropItem(e.pos.clone().add(V(2, 0)), "legendary"); }
    if (!this.bossHitTaken) this.track("flawlessBoss");
    music.setMood("calm");
    this.later(1.6, () => this.offerRelic());
    this.ui.setBoss(null);
    this.level.openGates();
    this.level.setTeleporterActive(true);
    // Drop the loot beside the teleporter (not on it), on open floor.
    const tp = this.level.teleporter.pos;
    let spot = e.pos.clone();
    for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const c = V(tp.x + ox, tp.z + oz); if (this.level.fits(c.x, c.z, 0.5)) { spot = c; break; } }
    this.dropItem(spot, null, makeLoot(Math.random, this.floor, "boss", undefined, this.char.classId));
    const spot2 = V(spot.x, spot.z); spot2.x += this.level.fits(spot.x + 1.5, spot.z, 0.5) ? 1.5 : 0;
    this.tryMythic("boss", spot2);
    if (difficulty(this.char.difficulty).bossPotion) this.char.potions.hp++;
    this.char.bossKills = (this.char.bossKills || 0) + 1;
    // Its soul: trade it (plus embers) at the trader for the boss's own weapon.
    if (SOUL_WEAPONS[e.type]) {
      addSoul(this.char, e.type);
      this.later(2.8, () => this.ui.toast(`+1 soul of ${e.name}. Forge its weapon or absorb its boon at the trader (Souls tab).`, "#c8b8ff"));
    }
    // Triumph: the boss's boon at full strength through the next floor.
    if (grantTriumph(this.char, e.type, this.floor)) {
      const B = SOUL_BOONS[e.type];
      this.later(5.2, () => this.ui.toast(`Triumph! ${B.icon} ${B.name}: ${boonText(e.type, TRIUMPH_STACKS)} through the next floor.`, "#ffd27a"));
    }
    this.ui.banner(`${e.name} defeated!`, "The teleporter to the next floor is open.");
    // Clear out leftover summons.
    for (const x of [...this.enemies]) if (x.summoned) { x.exploded = true; this.killEnemy(x); }
  }

  // Drops gear on the floor: a given item, or a fresh one of the given rarity.
  dropItem(pos, rarity, item = makeItem(Math.random, randomSlot(Math.random), rarity, this.floor, this.char.classId)) {
    rarity = item.rarity;
    const color = { common: 0xc9c2b6, rare: 0x4fa3ff, epic: 0xb35cff, legendary: 0xffae2b, mythic: 0xff3d6e }[rarity];
    const g = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }));
    gem.position.y = 0.8; g.add(gem);
    if (rarity === "epic" || rarity === "legendary" || rarity === "mythic") {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 6, 10, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
      beam.position.y = 3; g.add(beam);
    }
    g.position.set(pos.x, 0, pos.z);
    this.scene.add(g);
    this.pickups.push({ pos: g.position, item, mesh: g, gem, t: 0.6 });
  }

  updatePickups(dt) {
    const p = this.player;
    this.updateEmberPile();
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.gem.rotation.y += dt * 2; pk.gem.position.y = 0.8 + Math.sin(this.time * 3) * 0.12;
      pk.t -= dt;
      if (pk.t > 0 || p.dead || dist2(pk.pos, p.pos) > 1.5) continue;
      if (this.char.inventory.length >= BAG_SIZE) { if (!pk.warned) { this.ui.toast("Bag is full. Sell or equip something."); pk.warned = true; } continue; }
      this.char.inventory.push(pk.item);
      disposeObject(pk.mesh);
      this.pickups.splice(i, 1);
      this.ui.itemToast(pk.item);
    }
  }

  // ================= enemies =================
  updateEnemies(dt, st) {
    const p = this.player;
    for (const e of [...this.enemies]) {
      if (e.dying) continue;
      e.stun = Math.max(0, e.stun - dt); e.root = Math.max(0, e.root - dt); e.slow = Math.max(0, e.slow - dt);
      e.mark = Math.max(0, (e.mark || 0) - dt);
      if (e.weakMesh) this.updateWeakPoint(e, dt);
      if (e.poison > 0) { e.poison -= dt; e.hp -= e.poisonDps * dt; e.poisonTick = (e.poisonTick || 0) + dt; if (e.poisonTick > 0.5) { e.poisonTick = 0; e.avatar.flash(0x5aff3a, 0.08); } if (e.hp <= 0) { this.killEnemy(e); continue; } }
      if (e.down > 0) { this.updateDowned(e, dt); continue; }
      const regen = this.asc.enemyRegen;
      if (regen && e.hp < e.maxHp && this.time - (e.hitT ?? -99) > 4) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * regen * dt);
      if (e.golden && (e.sparkleT += dt) > 0.4) { e.sparkleT = 0; this.fx.sparks(V(e.pos.x, e.pos.z), 0xffd040, 2, 2); }

      let moving = false;
      if (!e.asleep && e.stun <= 0 && !p.dead) {
        const d = dist2(e.pos, p.pos);
        if (!e.aggro && p.invisible <= 0 && d < 12 && this.level.lineOfSight(e.pos, p.pos)) e.aggro = true;
        if (e.aggro && p.invisible > 0 && e.kind === "mob" && !e.def.relentless) e.aggro = false;
        // Growl, rattle or hiss the moment it notices you.
        if (e.aggro && !e.voiced) { e.voiced = true; if (e.kind === "mob") sfx.mob(e.type, "aggro", e.pos); else bossSound("boss_roar", e, { vol: e.kind === "boss" ? 1.1 : 0.75 }); }
        else if (!e.aggro) e.voiced = false;
        // Stone Sentinel: regular enemies near it (and able to see it) go after it instead of you.
        e.taunted = e.kind === "mob" ? this.tauntTarget(e) : null;
        if (e.taunted) e.aggro = true;
        const speed = e.speed * (e.slow > 0 ? 0.5 : 1) * (e.root > 0 ? 0 : 1);
        this.acting = e; // so projectiles and zones know who fired them
        if (e.confused > 0) moving = this.confusedAI(e, dt, speed);
        else if (e.kind === "mob") moving = this.mobAI(e, dt, d, speed);
        else moving = this.bossAI(e, dt, d, speed);
        this.acting = null;
      }
      // keep enemies from stacking on each other or on the player
      for (const o of this.enemies) {
        if (o === e || o.down > 0) continue;
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, dd = Math.hypot(dx, dz), min = e.r + o.r;
        if (dd < min && dd > 0.001) { const push = ((min - dd) / dd) * 0.5; this.level.move(e.pos, dx * push, dz * push, e.r); }
      }
      const pdx = e.pos.x - p.pos.x, pdz = e.pos.z - p.pos.z, pd = Math.hypot(pdx, pdz), pmin = e.r + p.r;
      if (pd < pmin && pd > 0.001 && !p.dead) this.level.move(e.pos, (pdx / pd) * (pmin - pd), (pdz / pd) * (pmin - pd), e.r);

      e.avatar.root.position.set(e.pos.x, (e.def.float ? 0.3 : 0) + (e.liftY || 0), e.pos.z);
      if (e.aggro && !(e.confused > 0) && e.state !== "charging" && e.state !== "spin") {
        const foe = this.liveAlly(e.taunted) || (e.kind === "mob" && this.liveAlly(e.ally)) || p;
        e.avatar.root.rotation.y = lerpAngle(e.avatar.root.rotation.y, Math.atan2(foe.pos.x - e.pos.x, foe.pos.z - e.pos.z), Math.min(1, dt * 8));
      }
      e.avatar.update(dt, moving);
      if (e.bar) {
        e.bar.visible = e.hp < e.maxHp || e.kind === "mini" && e.aggro;
        e.bar.position.set(e.pos.x, e.bar.userData.y, e.pos.z);
        e.bar.quaternion.copy(this.camera.quaternion);
        const k = Math.max(0, e.hp / e.maxHp);
        e.bar.userData.fg.scale.x = Math.max(0.001, k);
        e.bar.userData.fg.position.x = -(1 - k) * e.bar.userData.width / 2;
      }
    }
  }

  chase(e, dt, speed, d) {
    const p = this.player;
    let dir = null;
    if (d < 9 && this.level.lineOfSight(e.pos, p.pos)) { const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z; dir = { x: dx / d, z: dz / d }; }
    else dir = this.level.flowDir(e.pos);
    if (!dir) return false;
    this.level.move(e.pos, dir.x * speed * dt, dir.z * speed * dt, e.r);
    return true;
  }

  mobAI(e, dt, d, speed) {
    const def = e.def, p = this.player;
    if (!e.aggro) {
      // idle shuffle
      e.wander -= dt;
      if (e.wander <= 0) { e.wander = rand(1.5, 4); e.wdir = Math.random() < 0.5 ? null : { x: rand(-1, 1), z: rand(-1, 1) }; }
      if (e.wdir) { this.level.move(e.pos, e.wdir.x * 0.8 * dt, e.wdir.z * 0.8 * dt, e.r); e.avatar.root.rotation.y = Math.atan2(e.wdir.x, e.wdir.z); return true; }
      return false;
    }
    e.cd -= dt * difficulty(this.char.difficulty).tempo * (e.fastCd ? 1 / e.fastCd : 1);
    // Taunted by a Stone Sentinel: walk over and attack it. (Melee is handled below; a wind-up,
    // fuse or lunge that has already started still finishes.)
    if (def.ai !== "melee" && this.liveAlly(e.taunted) && !TAUNT_BUSY.has(e.state)) return this.tauntedAI(e, dt, speed);
    if (def.ai === "melee") {
      // A summoned wolf or ghoul that's closer than the player draws the attack.
      if (e.state !== "windup") e.ally = this.liveAlly(e.taunted) || this.allyInTheWay(e, d);
      const ally = e.ally && this.allies.includes(e.ally) ? e.ally : null;
      const td = ally ? dist2(e.pos, ally.pos) : d;
      if (e.state === "windup") {
        e.t -= dt;
        if (e.t <= 0) {
          e.state = "idle";
          if (ally) { if (td < def.range + e.r + 0.8) this.hurtAlly(ally, e.atk); }
          else if (d < def.range + e.r + 0.6) {
            this.hurtPlayer(e.atk, e);
            // Zombies grab hold: a hit that lands slows you for a moment.
            if (def.grab && this.player.hurtT === 0 && !this.player.dead) { this.player.slowT = Math.max(this.player.slowT || 0, def.grab); this.ui.floater(this.player.pos, "Grabbed!", "info", 1.4); }
          }
        }
        return false;
      }
      if (ally && td > def.range + e.r) {
        const dx = (ally.pos.x - e.pos.x) / td, dz = (ally.pos.z - e.pos.z) / td;
        this.level.move(e.pos, dx * speed * dt, dz * speed * dt, e.r);
        e.avatar.root.rotation.y = Math.atan2(dx, dz);
        return true;
      }
      if (ally) { if (e.cd <= 0) { e.state = "windup"; e.t = 0.35; e.cd = def.cd; e.avatar.attack("attack", 0.35); mobSwing(e, "attack", "swing"); } return false; }
      if (d > def.range + e.r) return this.chase(e, dt, speed, d);
      if (e.cd <= 0) { e.state = "windup"; e.t = 0.35; e.cd = def.cd; e.avatar.attack("attack", 0.35); mobSwing(e, "attack", "swing"); }
      return false;
    }
    if (def.ai === "bomber") {
      if (e.state === "fuse") {
        e.t -= dt;
        e.avatar.flash(0xffaa00, 0.05);
        if (e.t <= 0) {
          this.fx.ring(e.pos, def.blast, 0xff6a1a, 0.4); this.fx.sparks(V(e.pos.x, e.pos.z), 0xff8a2a, 16, 9); this.shake = 0.2;
          sfx.play("explosion", e.pos, { pitch: 1.15 });
          if (dist2(e.pos, p.pos) < def.blast + p.r) this.hurtPlayer(e.atk, e);
          this.hurtAlliesNear(e.pos, def.blast, e.atk);
          e.exploded = true; this.killEnemy(e);
        }
        return false;
      }
      if (d < def.range) { e.state = "fuse"; e.t = def.fuse; sfx.mob(e.type, "fuse", e.pos); this.fx.telegraph(e.pos, def.blast, def.fuse, 0xff6a1a); return false; }
      return this.chase(e, dt, speed, d);
    }
    if (def.ai === "caster") {
      e.summonT -= dt;
      const los = this.level.lineOfSight(e.pos, p.pos);
      if (e.summonT <= 0 && los) {
        e.summonT = def.summonEvery;
        const mine = this.enemies.filter((x) => x.summoner === e).length;
        const spot = e.pos.clone().add(V(rand(-1.5, 1.5), rand(-1.5, 1.5)));
        if (mine < 2 && !this.level.isWall(spot.x, spot.z)) { const s = this.spawnMob("skeleton", spot, { summoned: true }); s.summoner = e; this.fx.ring(s.pos, 1.2, 0x6aff8a, 0.5); e.avatar.attack("skill", 0.3, "summon"); sfx.mob(e.type, "summon", e.pos, "raise_dead"); }
      }
      if (d > def.range || !los) return this.chase(e, dt, speed, d);
      if (d < def.keep - 1.5) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        this.level.move(e.pos, (dx / d) * speed * dt, (dz / d) * speed * dt, e.r);
      }
      if (e.cd <= 0) {
        e.cd = def.cd; e.avatar.attack("attack", 0.2); mobSwing(e, "cast", "arcane");
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
        this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: dx / d, dz: dz / d, speed: 10, range: 14, dmg: e.atk, size: 0.35, color: 0x6aff8a });
      }
      return d < def.keep - 1.5;
    }
    if (def.ai === "archer") {
      // Keeps its distance, then shows a red line and fires one fast arrow down it. Step aside.
      if (e.state === "aim") {
        e.t -= dt;
        if (e.t <= 0) { e.state = "idle"; mobSwing(e, "shoot", "bow"); this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: e.adir.x, dz: e.adir.z, speed: 17, range: 15, dmg: e.atk, size: 0.22, color: 0xf0d890 }); }
        return false;
      }
      const los = this.level.lineOfSight(e.pos, p.pos);
      if (d > def.range || !los) return this.chase(e, dt, speed, d);
      let moved = false;
      if (d < def.keep - 1.5) {
        this.level.move(e.pos, ((e.pos.x - p.pos.x) / d) * speed * dt, ((e.pos.z - p.pos.z) / d) * speed * dt, e.r);
        moved = true;
      }
      if (e.cd <= 0) {
        e.cd = def.cd; e.state = "aim"; e.t = def.aim; mobSwing(e, "attack");
        e.adir = { x: (p.pos.x - e.pos.x) / d, z: (p.pos.z - e.pos.z) / d };
        this.fx.lineTelegraph(e.pos, e.adir.x, e.adir.z, 13, 0.45, def.aim, 0xffd070);
        e.avatar.attack("attack", def.aim);
      }
      return moved;
    }
    if (def.ai === "heavy") {
      // Slow, big wind-up ground slam that hits everything around it.
      if (e.state === "windup") {
        e.t -= dt;
        if (e.t <= 0) {
          e.state = "idle";
          this.fx.ring(e.pos, def.range, 0xc8a070, 0.35); this.fx.sparks(V(e.pos.x, e.pos.z), 0xa08060, 12, 7); this.shake = Math.max(this.shake || 0, 0.15);
          sfx.mob(e.type, "slam", e.pos, "slam");
          if (dist2(e.pos, p.pos) < def.range + p.r) this.hurtPlayer(e.atk, e);
          this.hurtAlliesNear(e.pos, def.range, e.atk);
        }
        return false;
      }
      const allyNear = this.allies.some((a) => dist2(a.pos, e.pos) < def.range - 0.3);
      if (e.cd <= 0 && (d < def.range - 0.3 || allyNear)) {
        e.state = "windup"; e.t = def.windup; e.cd = def.cd;
        mobSwing(e, "attack", "slam_wind");
        this.fx.telegraph(e.pos, def.range, def.windup);
        e.avatar.attack("attack", def.windup, "slam");
        return false;
      }
      if (d > def.range - 0.5) return this.chase(e, dt, speed, d);
      return false;
    }
    if (def.ai === "stalker") {
      // Nearly invisible until it's close or hurt, then lunges at you in a straight line.
      const seen = d < 7 || e.hp < e.maxHp || e.state !== "idle";
      this.fadeEnemy(e, seen ? 1 : 0.15, dt);
      if (e.state === "lunge_wind") { e.t -= dt; if (e.t <= 0) { e.state = "lunging"; e.t = 0.32; e.hitPlayer = false; } return false; }
      if (e.state === "lunging") {
        e.t -= dt;
        const bumped = this.level.move(e.pos, e.ldir.x * 20 * dt, e.ldir.z * 20 * dt, e.r);
        if (!e.hitPlayer && dist2(e.pos, p.pos) < e.r + p.r + 0.4) { e.hitPlayer = true; this.hurtPlayer(e.atk * 1.4, e); }
        if (e.t <= 0 || bumped) { e.state = "idle"; e.stun = 0.5; }
        return true;
      }
      if (e.state === "windup") {
        e.t -= dt;
        if (e.t <= 0) { e.state = "idle"; if (d < def.range + e.r + 0.6) this.hurtPlayer(e.atk * 0.7, e); }
        return false;
      }
      if (e.cd <= 0 && d > 2.2 && d < def.lunge && this.level.lineOfSight(e.pos, p.pos)) {
        e.cd = def.cd; e.state = "lunge_wind"; e.t = 0.45; sfx.mob(e.type, "lunge", e.pos); e.avatar.attack("skill", 0.55, "lunge");
        e.ldir = { x: (p.pos.x - e.pos.x) / d, z: (p.pos.z - e.pos.z) / d };
        this.fx.lineTelegraph(e.pos, e.ldir.x, e.ldir.z, 7, e.r * 2 + 0.4, 0.45, 0xb050ff);
        e.avatar.flash(0xb050ff, 0.45);
        return false;
      }
      if (d > def.range + e.r) return this.chase(e, dt, speed, d);
      e.swing = (e.swing ?? 0) - dt;
      if (e.swing <= 0) { e.state = "windup"; e.t = 0.3; e.swing = 1.1; e.avatar.attack("attack", 0.3); mobSwing(e, "attack", "swing"); }
      return false;
    }
    return false;
  }

  // Shadow Stalkers fade in and out.
  fadeEnemy(e, target, dt) {
    const f = e.fade ?? target;
    e.fade = f + (target - f) * Math.min(1, dt * 5);
    for (const s of e.avatar.materials) { s.m.transparent = e.fade < 0.99; s.m.opacity = e.fade; }
  }

  bossAI(e, dt, d, speed) {
    const p = this.player, def = e.def, boss = e.kind === "boss" || e.secret;
    if (!e.aggro) return false;
    const D = difficulty(this.char.difficulty);
    if (boss && !e.enraged && e.hp < e.maxHp * Math.max(e.enrageAt || 0.5, D.enrageAt, this.asc.enrageAt)) {
      e.enraged = true; this.ui.toast(`${e.name} is enraged!`); this.shake = 0.3;
      bossSound("boss_roar", e, { vol: 1.2 });
      e.speed *= 1.2;
      if (e === this.boss) music.setMood("enraged");
      if (e.type === "warden") this.breakWardenChains(e);
      if (def.armorBreak && boss) {
        // Armor-break phase: defense crumbles, but it gets much faster and angrier.
        e.defn *= 0.4; e.speed *= 1.25;
        for (const m of e.avatar.materials) { m.e.set(0x8a1a0a); m.ei = Math.max(m.ei, 0.5); }
        this.fx.sparks(V(e.pos.x, e.pos.z), 0xc0c8d8, 40, 12); this.fx.ring(e.pos, 4, 0xff5a2a, 0.6);
        this.ui.banner("Armor shattered!", `${e.name} is exposed and furious`);
      }
    }
    if (e === this.boss && def.arena && this.bossLocked && !this.bossDead && this.map.bossRoom) this.updateArena(e, dt);
    const pace = (boss ? 1.3 : 1.8) * (e.enraged ? D.enrageTempo : 1) * (e.paceMul || 1) / D.tempo;
    switch (e.state) {
      case "chase": {
        e.actionCd -= dt;
        if (e.type === "warden" && !e.chainsBroken) {
          // Kiting the Warden doesn't work: every 30s it chains you and drags you back in.
          e.pullCd -= dt;
          if (e.pullCd <= 0 && d > WARDEN_PULL_RANGE && this.level.lineOfSight(e.pos, p.pos)) { this.startPattern(e, "pull", d); return false; }
        }
        const moved = d > e.r + 1.6 ? this.chase(e, dt, speed, d) : false;
        if (e.actionCd <= 0) {
          const pats = e.phasePatterns || def.patterns;
          const pat = pats[e.patternIdx++ % pats.length];
          this.startPattern(e, pat, d);
        }
        return moved;
      }
      case "leap_wind": {
        // Iron Warden phase 2: crouches, then leaps to where you were standing.
        e.t -= dt;
        if (e.t <= 0) { e.state = "leaping"; e.t = 0.6; }
        return false;
      }
      case "leaping": {
        e.t -= dt;
        const k = Math.min(1, 1 - e.t / 0.6), L = e.leap;
        e.pos.set(L.from.x + (L.to.x - L.from.x) * k, 0, L.from.z + (L.to.z - L.from.z) * k);
        e.liftY = Math.sin(k * Math.PI) * 3.2;
        if (e.t <= 0) {
          e.liftY = 0;
          this.fx.ring(e.pos, WARDEN_LEAP_R, 0xffa060, 0.5); this.fx.sparks(V(e.pos.x, e.pos.z), 0xc8a070, 26, 10); this.shake = 0.45;
          bossSound("slam", e, { vol: 1.2 });
          if (dist2(e.pos, p.pos) < WARDEN_LEAP_R + p.r) this.hurtPlayer(e.atk * 1.8, e);
          this.hurtAlliesNear(e.pos, WARDEN_LEAP_R, e.atk * 1.8);
          e.state = "chase"; e.actionCd = pace;
        }
        return true;
      }
      case "melee_chase": {
        e.t -= dt;
        if (d < e.r + 2.2 || e.t <= 0) { e.state = "melee_wind"; e.t = 0.5; e.avatar.attack("attack", 0.5); this.fx.telegraph(e.pos, e.r + 2.8, 0.5); bossSound("boss_swing", e); }
        return this.chase(e, dt, speed * 1.1, d);
      }
      case "melee_wind": {
        e.t -= dt;
        if (e.t <= 0) { bossSound("boss_hit", e); if (dist2(e.pos, p.pos) < e.r + 2.8) this.hurtPlayer(e.atk * 1.2, e); this.hurtAlliesNear(e.pos, e.r + 2.8, e.atk * 1.2); this.fx.ring(e.pos, e.r + 2.8, 0xff5030, 0.25); e.state = "chase"; e.actionCd = pace; }
        return false;
      }
      case "slam_wind": {
        e.t -= dt;
        if (e.t <= 0) {
          const R = boss ? 5 : 4;
          this.fx.ring(e.pos, R, 0xffa060, 0.45); this.fx.sparks(V(e.pos.x, e.pos.z), 0xc8a070, 20, 9); this.shake = 0.35;
          bossSound("slam", e);
          if (dist2(e.pos, p.pos) < R + p.r) this.hurtPlayer(e.atk * 1.7, e);
          this.hurtAlliesNear(e.pos, R, e.atk * 1.7);
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
      case "charge_wind": {
        e.t -= dt;
        e.avatar.flash(0xff4020, 0.05);
        if (e.t <= 0) { e.state = "charging"; e.t = 0.65; e.hitPlayer = false; bossSound("charge_rush", e); }
        return false;
      }
      case "charging": {
        e.t -= dt;
        const bumped = this.level.move(e.pos, e.cdir.x * 17 * dt, e.cdir.z * 17 * dt, e.r);
        if (!e.hitPlayer && dist2(e.pos, p.pos) < e.r + p.r + 0.5) { e.hitPlayer = true; this.hurtPlayer(e.atk * 1.5, e); this.shake = 0.25; }
        if (e.t <= 0 || bumped) { e.state = "chase"; e.actionCd = pace; if (bumped) { this.shake = 0.2; e.stun = 0.6; bossSound("thud", e); } }
        return true;
      }
      case "breath_wind": {
        e.t -= dt;
        if (e.t <= 0) {
          const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
          const ang = Math.acos(Math.max(-1, Math.min(1, (dx * e.cdir.x + dz * e.cdir.z) / l)));
          const mouth = e.avatar.mouth?.();
          const from = mouth || e.pos;
          this.fx.arc(from, Math.atan2(-e.cdir.z, e.cdir.x), 10, 70, 0xff7a1a, mouth ? mouth.y : 0.9);
          bossSound("fire_breath", e);
          this.fx.sparks(mouth || V(e.pos.x + e.cdir.x * 4, e.pos.z + e.cdir.z * 4), 0xff7a1a, 18, 8);
          if (l < 10 + p.r && ang < THREE.MathUtils.degToRad(37)) this.hurtPlayer(e.atk * 1.5, e);
          this.hurtAlliesNear(V(e.pos.x + e.cdir.x * 5, e.pos.z + e.cdir.z * 5), 4.5, e.atk * 1.5);
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
      case "spin": {
        e.t -= dt; e.tick = (e.tick || 0) - dt;
        e.avatar.root.rotation.y += dt * 18;
        const moved = this.chase(e, dt, speed * 0.75, d);
        if (e.tick <= 0) {
          e.tick = 0.4;
          bossSound("swing_heavy", e);
          this.fx.ring(e.pos, e.r + 2.2, 0xff4040, 0.25);
          if (dist2(e.pos, p.pos) < e.r + 2.2 + p.r) this.hurtPlayer(e.atk * 0.6, e);
          this.hurtAlliesNear(e.pos, e.r + 2.2, e.atk * 0.6);
        }
        if (e.t <= 0) { e.state = "chase"; e.actionCd = pace; }
        return moved;
      }
      case "nova_wind": {
        e.t -= dt;
        if (e.t <= 0) {
          this.fx.ring(e.pos, 7.5, e.frost ? 0x9ae8ff : 0x8a5aff, 0.5);
          bossSound(e.frost ? "frost_nova" : "nova", e);
          if (dist2(e.pos, p.pos) < 7.5) {
            this.hurtPlayer(e.atk * 1.4, e);
            if (e.frost && !p.dead) { p.slowT = 2.5; this.ui.toast("Frozen! You're slowed."); }
          }
          this.hurtAlliesNear(e.pos, 7.5, e.atk * 1.4);
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
      case "hook_wind": {
        // Chain hook: if it catches you, you're dragged in and slammed.
        e.t -= dt;
        if (e.t <= 0) {
          const end = V(e.pos.x + e.cdir.x * 12, e.pos.z + e.cdir.z * 12);
          this.fx.beam(e.pos, end, 0xb0a090);
          bossSound("chain", e);
          if (this.onLine(p.pos, e.pos, e.cdir, 12, 0.7 + p.r)) {
            this.hurtPlayer(e.atk * 0.8, e);
            const tx = e.pos.x + e.cdir.x * (e.r + 1.4), tz = e.pos.z + e.cdir.z * (e.r + 1.4);
            for (let i = 0; i < 12; i++) this.level.move(p.pos, (tx - p.pos.x) / (12 - i), (tz - p.pos.z) / (12 - i), p.r);
            this.fx.beam(e.pos, p.pos, 0xd8c8b0);
            this.ui.toast("Hooked!");
            e.state = "slam_wind"; e.t = 0.85; e.avatar.attack("skill", 0.85, "slam"); this.fx.telegraph(e.pos, 5, 0.85);
          } else { e.state = "chase"; e.actionCd = pace; }
        }
        return false;
      }
      case "pull_wind": {
        // The chain follows you during the wind-up; a dodge with i-frames (roll, blink, dash) slips it.
        e.t -= dt; e.beamT = (e.beamT || 0) - dt;
        if (e.beamT <= 0) { e.beamT = 0.08; this.fx.beam(e.pos, p.pos, 0x9aa4b8); }
        if (e.t <= 0) {
          e.pullCd = WARDEN_PULL_CD;
          if (p.invuln > 0.15 || p.dead) { this.ui.toast("You slipped the chain!"); e.state = "chase"; e.actionCd = pace; return false; }
          const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
          const tx = e.pos.x - (dx / l) * (e.r + 1.4), tz = e.pos.z - (dz / l) * (e.r + 1.4);
          for (let i = 0; i < 12; i++) this.level.move(p.pos, (tx - p.pos.x) / (12 - i), (tz - p.pos.z) / (12 - i), p.r);
          p.dash = null; p.slowT = Math.max(p.slowT || 0, 1);
          bossSound("chain", e, { gap: 0 });
          this.fx.beam(e.pos, p.pos, 0xd8e0f0); this.fx.sparks(V(p.pos.x, p.pos.z), 0xc0c8d8, 12, 6); this.shake = 0.3;
          this.hurtPlayer(e.atk * 0.5, e);
          this.ui.toast("Chained! The Warden drags you in.");
          e.state = "slam_wind"; e.t = 0.9; e.avatar.attack("skill", 0.9, "slam"); this.fx.telegraph(e.pos, 5, 0.9);
        }
        return false;
      }
      case "lines_wind": {
        // Frost lines shoot out from the boss; standing on one hurts and slows.
        e.t -= dt;
        if (e.t <= 0) {
          let hit = false;
          for (const a of e.lines) {
            const dir = { x: Math.cos(a), z: Math.sin(a) };
            const end = V(e.pos.x + dir.x * 13, e.pos.z + dir.z * 13);
            this.fx.beam(e.pos, end, 0x9ae8ff);
            this.fx.sparks(V((e.pos.x + end.x) / 2, (e.pos.z + end.z) / 2), 0xc8f4ff, 6, 5);
            if (!hit && this.onLine(p.pos, e.pos, dir, 13, 0.8 + p.r)) hit = true;
            for (const al of this.allies) if (this.onLine(al.pos, e.pos, dir, 13, 0.8 + al.r)) this.hurtAlly(al, e.atk * 1.3);
          }
          bossSound("ice_crack", e);
          if (hit && !p.dead) { this.hurtPlayer(e.atk * 1.3, e); p.slowT = 1.5; }
          this.shake = 0.2;
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
    }
    return false;
  }

  // Iron Warden at half health: the chains snap. No more pulls; it leaps onto you instead.
  breakWardenChains(e) {
    e.chainsBroken = true;
    if (e.state === "pull_wind") e.state = "chase";
    e.phasePatterns = ["leap", "slam", "charge", "leap", "melee"];
    e.patternIdx = 0; e.actionCd = 0.8;
    this.fx.sparks(V(e.pos.x, e.pos.z), 0xc0c8d8, 30, 9);
    this.ui.banner("The chains snap!", "The Iron Warden leaps. Watch for the red circle.");
  }

  // Is point q within `width` of the line from `from` going `len` along dir?
  onLine(q, from, dir, len, width) {
    const dx = q.x - from.x, dz = q.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    if (along < 0 || along > len) return false;
    return Math.abs(dx * dir.z - dz * dir.x) < width;
  }

  startPattern(e, pat, d) {
    const p = this.player, boss = e.kind === "boss" || e.secret;
    const pace = (boss ? 1.3 : 1.8) * (e.enraged ? 0.65 : 1) * (e.paceMul || 1);
    switch (pat) {
      case "melee": e.state = "melee_chase"; e.t = 2; break;
      case "slam": e.state = "slam_wind"; e.t = 1.05; e.avatar.attack("skill", 1.05, "slam"); this.fx.telegraph(e.pos, boss ? 5 : 4, 1.05); bossSound("slam_wind", e); break;
      case "charge": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "charge_wind"; e.t = 0.75; bossSound("charge_wind", e); e.avatar.attack("skill", 0.75, "charge");
        this.fx.lineTelegraph(e.pos, e.cdir.x, e.cdir.z, 11, e.r * 2 + 0.6, 0.75);
        break;
      }
      case "volley": {
        // Fewer, deadlier shots. Bosses: a short wind-up with a line showing the aimed shot, then one
        // ring of big fast orbs with one aimed right at you; roll through it on the release.
        // Mini-bosses: a tight, fast 3-shot burst aimed at you.
        const aim = () => Math.atan2(p.pos.z - e.pos.z, p.pos.x - e.pos.x);
        if (boss) {
          const windup = 0.55, a0 = aim();
          e.avatar.attack("skill", windup, "volley");
          this.fx.lineTelegraph(e.pos, Math.cos(a0), Math.sin(a0), 12, 0.9, windup, 0xb070ff);
          this.later(windup, () => {
            if (e.dying) return;
            bossSound("volley", e);
            const n = e.enraged ? 10 : 8, base = aim();
            for (let i = 0; i < n; i++) { const a = base + (i / n) * Math.PI * 2; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 12, range: 18, dmg: e.atk * 0.8, size: 0.55, color: 0xb070ff }); }
          });
        } else {
          e.avatar.attack("skill", 0.2, "volley");
          bossSound("volley", e);
          const base = aim();
          for (let i = -1; i <= 1; i++) { const a = base + i * 0.14; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 12, range: 15, dmg: e.atk * 0.8, size: 0.45, color: 0xff6a2a }); }
        }
        e.state = "chase"; e.actionCd = pace + 0.4;
        break;
      }
      case "nova": e.frost = false; e.state = "nova_wind"; e.t = 1.3; e.avatar.attack("skill", 1.3, "nova"); this.fx.telegraph(e.pos, 7.5, 1.3, 0x8a5aff); bossSound("nova_wind", e); break;
      case "frost_nova": e.frost = true; e.state = "nova_wind"; e.t = 1.3; e.avatar.attack("skill", 1.3, "frost_nova"); this.fx.telegraph(e.pos, 7.5, 1.3, 0x9ae8ff); bossSound("nova_wind", e); break;
      case "hook": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "hook_wind"; e.t = 0.8; bossSound("slam_wind", e);
        this.fx.lineTelegraph(e.pos, e.cdir.x, e.cdir.z, 12, 1.4, 0.8, 0xd8a060);
        e.avatar.attack("skill", 0.8, "hook");
        break;
      }
      case "frost_lines": {
        const n = e.enraged ? 8 : 6, base = Math.atan2(p.pos.z - e.pos.z, p.pos.x - e.pos.x);
        e.lines = [];
        for (let i = 0; i < n; i++) {
          const a = base + (i / n) * Math.PI * 2;
          e.lines.push(a);
          this.fx.lineTelegraph(e.pos, Math.cos(a), Math.sin(a), 13, 1.6, 1.0, 0x6ac8ff);
        }
        e.state = "lines_wind"; e.t = 1.0; e.avatar.attack("skill", 1.0, "frost_lines"); bossSound("nova_wind", e, { vol: 0.7 });
        break;
      }
      case "poison_pools": {
        // Toxic puddles land on and around you and keep hurting for a few seconds.
        // Fewer puddles, but each one lands on where you are when it's thrown. Keep moving.
        const n = e.enraged ? 3 : 2;
        for (let i = 0; i < n; i++) {
          this.later(i * 0.6, () => { if (!e.dying) this.spawnZone({ owner: "enemy", pos: V(p.pos.x, p.pos.z), radius: 2.4, delay: 0.9, ticks: 7, interval: 0.5, dmg: e.atk * 0.35, status: {}, color: 0x8aff3a, sfx: "bubble" }); });
        }
        e.avatar.attack("skill", 0.3, "poison_pools"); bossSound("spit", e);
        e.state = "chase"; e.actionCd = pace + 0.6;
        break;
      }
      case "spit": {
        e.avatar.attack("attack", 0.2, "spit"); bossSound("spit", e);
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, base = Math.atan2(dz, dx), k = e.enraged ? 2 : 1;
        for (let i = -k; i <= k; i++) { const a = base + i * 0.17; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 11.5, range: 16, dmg: e.atk * 0.75, size: 0.5, color: 0x9aff4a }); }
        e.state = "chase"; e.actionCd = pace;
        break;
      }
      case "breath": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "breath_wind"; e.t = 0.9; e.avatar.attack("skill", 0.9, "breath"); bossSound("inhale", e);
        this.fx.coneTelegraph(e.pos, Math.atan2(-e.cdir.z, e.cdir.x), 10, 70, 0.9);
        break;
      }
      case "meteor_rain": {
        // Several warning circles land around the player one after another.
        // Fewer, bigger meteors, each one called down on where you're standing at that moment.
        // Roll out of the circle just before it lands.
        const n = e.enraged ? 4 : 3;
        for (let i = 0; i < n; i++) {
          this.later(i * 0.55, () => { if (!e.dying) this.spawnZone({ owner: "enemy", pos: V(p.pos.x, p.pos.z), radius: 2.7, delay: 1.0, ticks: 1, dmg: e.atk * 1.5, status: {}, color: 0xff5a1a, sfx: "explosion" }); });
        }
        e.avatar.attack("skill", 0.4, "meteor_rain"); bossSound("meteor_call", e);
        e.state = "chase"; e.actionCd = pace + 0.8;
        break;
      }
      case "teleport": {
        // Vanish and reappear behind the player, then swing.
        const bx = p.pos.x - p.face.x * 3, bz = p.pos.z - p.face.z * 3;
        bossSound("warp", e);
        this.fx.ring(e.pos, 2, 0xff2a2a, 0.35); this.fx.sparks(V(e.pos.x, e.pos.z), 0x2a0a10, 14, 5);
        if (this.level.fits(bx, bz, e.r)) e.pos.set(bx, 0, bz);
        this.fx.ring(e.pos, 2, 0xff2a2a, 0.35);
        e.state = "melee_wind"; e.t = 0.65; e.avatar.attack("attack", 0.65); this.fx.telegraph(e.pos, e.r + 2.8, 0.65);
        break;
      }
      case "spin": e.state = "spin"; e.t = 1.8; e.tick = 0.3; e.avatar.attack("skill", 0.25, "spin"); break;
      case "leap": {
        // Lands where you're standing now; the circle shows where. Move!
        let to = V(p.pos.x, p.pos.z);
        if (!this.level.fits(to.x, to.z, e.r)) { e.state = "slam_wind"; e.t = 1.05; e.avatar.attack("skill", 1.05, "slam"); this.fx.telegraph(e.pos, 5, 1.05); break; }
        e.leap = { from: e.pos.clone(), to };
        e.state = "leap_wind"; e.t = 0.55;
        this.fx.telegraph(to, WARDEN_LEAP_R, 1.15, 0xff5030);
        e.avatar.attack("skill", 1.15, "leap");
        bossSound("boss_swing", e);
        break;
      }
      case "pull": {
        e.state = "pull_wind"; e.t = 0.9; e.beamT = 0; bossSound("chain", e);
        e.avatar.flash(0x9aa4b8, 0.9);
        this.ui.toast("The Warden readies its chain. Dodge!");
        e.avatar.attack("skill", 0.9, "pull");
        break;
      }
      case "web": {
        e.avatar.attack("skill", 0.2, "web"); bossSound("web", e);
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, base = Math.atan2(dz, dx);
        for (let i = -1; i <= 1; i++) { const a = base + i * 0.2; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 12, range: 16, dmg: e.atk * 0.6, size: 0.5, color: 0xe8e0f0, slowPlayer: 2.5 }); }
        e.state = "chase"; e.actionCd = pace;
        break;
      }
      default: {
        // summon_skeletons / summon_goblins / summon_imps / summon_spiders / summon_ogres
        const type = { summon_skeletons: "skeleton", summon_goblins: "goblin", summon_imps: "imp", summon_spiders: "spider", summon_ogres: "ogre" }[pat];
        if (!type) { e.state = "chase"; e.actionCd = pace; break; }
        const alive = this.enemies.filter((x) => x.summoned).length;
        bossSound("raise_dead", e);
        const n = Math.min(type === "ogre" ? 1 : boss ? 3 : 2, 6 - alive);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const pos = e.pos.clone().add(V(Math.cos(a) * 2.5, Math.sin(a) * 2.5));
          if (this.level.isWall(pos.x, pos.z)) continue;
          const s = this.spawnMob(type, pos, { summoned: true }); this.fx.ring(pos, 1.3, 0xb070ff, 0.5); s.aggro = true;
        }
        e.avatar.attack("skill", 0.4, pat);
        e.state = "chase"; e.actionCd = pace;
      }
    }
  }

  // ================= allies =================
  liveAlly(a) { return a && a.life > 0 && a.hp > 0 && this.allies.includes(a) ? a : null; }

  // The nearest taunting ally (Stone Sentinel) this enemy is inside the taunt radius of and can see.
  tauntTarget(e) {
    let best = null, bd = Infinity;
    for (const a of this.allies) {
      if (!a.taunt || !this.liveAlly(a)) continue;
      const d = dist2(a.pos, e.pos);
      if (d < a.taunt && d < bd && this.level.lineOfSight(e.pos, a.pos)) { bd = d; best = a; }
    }
    return best;
  }

  // Non-melee enemies drawn in by a taunt: close in and hit the sentinel with their own attack.
  tauntedAI(e, dt, speed) {
    const def = e.def, a = e.taunted, td = dist2(e.pos, a.pos);
    const dx = (a.pos.x - e.pos.x) / (td || 1), dz = (a.pos.z - e.pos.z) / (td || 1);
    const ranged = def.ai === "archer" || def.ai === "caster";
    const reach = ranged ? Math.min(def.range, 6) : def.ai === "heavy" ? def.range - 0.3 : def.ai === "bomber" ? def.range : def.range + e.r + a.r;
    if (td > reach) { this.level.move(e.pos, dx * speed * dt, dz * speed * dt, e.r); return true; }
    if (def.ai === "bomber") { e.state = "fuse"; e.t = def.fuse; sfx.mob(e.type, "fuse", e.pos); this.fx.telegraph(e.pos, def.blast, def.fuse, 0xff6a1a); return false; }
    if (e.cd > 0) return false;
    e.cd = def.cd;
    if (def.ai === "heavy") {
      e.state = "windup"; e.t = def.windup;
      mobSwing(e, "attack", "slam_wind"); this.fx.telegraph(e.pos, def.range, def.windup); e.avatar.attack("attack", def.windup, "slam");
    } else if (ranged) {
      e.avatar.attack("attack", 0.2);
      if (def.ai === "caster") mobSwing(e, "cast", "arcane"); else mobSwing(e, "shoot", "bow");
      this.spawnProjectile({ owner: "enemy", pos: e.pos, dx, dz, speed: def.ai === "caster" ? 10 : 17, range: 14, dmg: e.atk, size: def.ai === "caster" ? 0.35 : 0.22, color: def.ai === "caster" ? 0x6aff8a : 0xf0d890 });
    } else {
      // Stalker and anything else: a plain strike.
      e.avatar.attack("attack", 0.3); mobSwing(e, "attack", "swing");
      this.later(0.3, () => { if (!e.dying && this.liveAlly(a) && dist2(e.pos, a.pos) < reach + 0.8) this.hurtAlly(a, e.atk); });
    }
    return false;
  }

  allyInTheWay(e, dPlayer) {
    let best = null, bd = Infinity;
    const near = Math.min(dPlayer - 1.5, 8);
    for (const a of this.allies) {
      if (a.life <= 0) continue;
      const d = dist2(a.pos, e.pos);
      if (d < (a.taunt || near) && d < bd) { bd = d; best = a; }
    }
    return best;
  }

  hurtAlly(a, raw) {
    a.hp -= raw * (a.dmgTaken || 1) * rand(0.9, 1.1);
    a.avatar.flash(0xff4040, 0.12);
    if (a.hp <= 0) a.life = 0; // removed (with a puff) on the next update
  }

  hurtAlliesNear(pos, radius, raw) {
    for (const a of this.allies) if (dist2(a.pos, pos) < radius + a.r) this.hurtAlly(a, raw);
  }

  updateAllies(dt, st) {
    const p = this.player;
    for (let i = this.allies.length - 1; i >= 0; i--) {
      const w = this.allies[i];
      w.life -= dt; w.cd -= dt;
      if (w.life <= 0 || p.dead) {
        if (w.slot && !w.unbound && !p.dead) {
          this.summonCd[w.slot] = this.time + SUMMON_RESPAWN;
          this.ui.toast(`${SUMMONS[w.kind].name} fell. It returns in ${SUMMON_RESPAWN}s.`);
        }
        this.fx.ring(w.pos, 1.2, w.color, 0.3); w.avatar.dispose(); this.allies.splice(i, 1); continue;
      }
      if (w.heal) {
        w.healT = (w.healT ?? 3) - dt;
        if (w.healT <= 0) {
          w.healT = 3;
          if (this.char.hp < st.hp) {
            const amt = st.hp * w.heal;
            this.char.hp = Math.min(st.hp, this.char.hp + amt);
            this.ui.floater(p.pos, `+${Math.round(amt)}`, "heal");
            this.fx.beam(w.pos, p.pos, w.color);
          }
        }
      }
      let target = null, bd = 11;
      for (const e of this.enemies) { if (e.dying || e.asleep) continue; const d = dist2(e.pos, w.pos); if (d < bd) { bd = d; target = e; } }
      let moving = false;
      const goal = target ? target.pos : p.pos;
      const d = dist2(goal, w.pos);
      const shoot = target && w.ranged && this.level.lineOfSight(w.pos, target.pos);
      let stop = target ? (shoot ? w.ranged : target.r + 0.9) : 2.2;
      if (target && w.breath && this.level.lineOfSight(w.pos, target.pos)) stop = w.breath.range - 1.5;
      if (w.bite) w.biteCd = (w.biteCd || 0) - dt;
      if (target && w.bite && w.biteCd <= 0 && d < target.r + 1.6) {
        // King cobra: lunging bite that stuns, then back to spitting.
        w.biteCd = w.bite.cd; w.cd = Math.max(w.cd, 0.5); w.avatar.attack();
        mobSwing(w, "attack", "swing");
        w.avatar.root.rotation.y = Math.atan2(target.pos.x - w.pos.x, target.pos.z - w.pos.z);
        this.hitEnemy(target, st.atk * w.dmg * w.bite.mult, { ally: true, stun: w.bite.stun, poison: 3 });
        this.fx.sparks(V(target.pos.x, target.pos.z), w.color, 6, 4);
      } else if (target && w.breath && d <= w.breath.range - 1 && w.cd <= 0 && this.level.lineOfSight(w.pos, target.pos)) {
        // Dragon: a cone of fire over everything in front of it.
        const b = w.breath;
        w.cd = b.cd; w.avatar.attack("attack", 0.2, "breath");
        const ang = Math.atan2(target.pos.x - w.pos.x, target.pos.z - w.pos.z);
        w.avatar.root.rotation.y = ang;
        const fx = Math.sin(ang), fz = Math.cos(ang), half = (b.arc / 2) * Math.PI / 180;
        const mouth = w.avatar.mouth();
        const from = mouth || w.pos;
        this.fx.arc(from, Math.atan2(-fz, fx), b.range, b.arc, 0xff7a1a, mouth ? mouth.y : 0.9);
        this.fx.sparks(mouth || V(w.pos.x + fx * 1.5, w.pos.z + fz * 1.5), 0xffa040, 10, 7);
        sfx.variation("fire_breath", w.pos, { pitch: 1.25, vol: 0.6, fallback: "fire_breath" });
        for (const e of this.enemies) {
          if (e.dying || e.asleep) continue;
          const ex = e.pos.x - w.pos.x, ez = e.pos.z - w.pos.z, l = Math.hypot(ex, ez);
          if (l > b.range + e.r) continue;
          if (l > 0.5 && Math.acos(Math.max(-1, Math.min(1, (ex * fx + ez * fz) / l))) > half) continue;
          this.hitEnemy(e, st.atk * w.dmg, { ally: true, poison: b.burn });
        }
      } else if (d > stop) {
        const dx = (goal.x - w.pos.x) / d, dz = (goal.z - w.pos.z) / d;
        this.level.move(w.pos, dx * w.speed * dt, dz * w.speed * dt, w.r);
        w.avatar.root.rotation.y = Math.atan2(dx, dz); moving = true;
      } else if (target && w.cd <= 0 && shoot) {
        w.cd = w.shootCd; w.avatar.attack();
        if (clipFor(w.kind)?.type !== "bite") mobSwing(w, "attack", "shot");
        const dx = target.pos.x - w.pos.x, dz = target.pos.z - w.pos.z, l = Math.hypot(dx, dz) || 1;
        const mouth = w.avatar.mouth();
        this.spawnProjectile({ owner: "player", ally: true, pos: mouth || w.pos, y: mouth?.y, dx: dx / l, dz: dz / l, speed: 14, range: w.ranged + 4, dmg: st.atk * w.dmg, size: 0.25, color: w.color, status: w.shot || {} });
      } else if (target && w.cd <= 0) {
        w.cd = w.atkCd || 0.7; w.avatar.attack();
        mobSwing(w, "attack", "swing");
        this.hitEnemy(target, st.atk * w.dmg, { ally: true });
        if (w.kind === "wolf") this.markEnemy(target);
        if (w.cleave) {
          // Cerberus: the other two heads snap at the nearest enemies beside the target.
          const near = this.enemies.filter((e) => e !== target && !e.dying && !e.asleep && dist2(e.pos, target.pos) < w.cleave.radius)
            .sort((a, b) => dist2(a.pos, target.pos) - dist2(b.pos, target.pos)).slice(0, w.cleave.n);
          for (const e of near) { this.hitEnemy(e, st.atk * w.dmg, { ally: true }); this.fx.sparks(V(e.pos.x, e.pos.z), w.color, 4, 3); }
        }
      }
      w.avatar.root.position.copy(w.pos);
      w.avatar.update(dt, moving);
    }
  }

  // ================= projectiles, zones, traps =================
  spawnProjectile(o) {
    if (o.owner === "enemy" && !o.src) o.src = this.acting;
    const mesh = this.fx.projectileMesh(o.color, o.size);
    const pos = V(o.pos.x + o.dx * 0.6, o.pos.z + o.dz * 0.6);
    const y = o.y || 1.1;
    mesh.position.set(pos.x, y, pos.z);
    this.projectiles.push({ ...o, pos, y, mesh, left: o.range, hit: new Set() });
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const step = pr.speed * dt;
      pr.pos.x += pr.dx * step; pr.pos.z += pr.dz * step; pr.left -= step;
      pr.mesh.position.set(pr.pos.x, pr.y || 1.1, pr.pos.z);
      let done = pr.left <= 0 || this.level.isWall(pr.pos.x, pr.pos.z);
      if (done && pr.owner === "player" && !pr.ally) this.tryHitCrack(pr.pos, 0.6 + (pr.radius || 0));
      if (!done && pr.owner === "player") {
        for (const e of this.enemies) {
          if (e.dying || e.asleep || pr.hit.has(e)) continue;
          if (dist2(e.pos, pr.pos) < e.r + pr.size + 0.25) {
            pr.hit.add(e);
            if (pr.radius) { done = true; break; }
            this.hitEnemy(e, pr.dmg, { ...pr.status, from: pr.pos, proj: !pr.ally, ally: pr.ally });
            if (!pr.pierce) { done = true; break; }
          }
        }
      } else if (!done && pr.owner === "enemy" && !p.dead) {
        const al = this.allies.find((a) => this.liveAlly(a) && dist2(a.pos, pr.pos) < a.r + pr.size + 0.1);
        if (al) { this.hurtAlly(al, pr.dmg); done = true; }
        else if (dist2(p.pos, pr.pos) < p.r + pr.size + 0.1) { this.hurtPlayer(pr.dmg, pr.src); if (pr.slowPlayer && p.invuln <= 0.12) { p.slowT = pr.slowPlayer; this.ui.toast("Webbed! You're slowed."); } done = true; }
      }
      if (done) {
        if (pr.radius && pr.owner === "player") {
          sfx.play(pr.sfx || "explosion", pr.pos);
          this.fx.ring(pr.pos, pr.radius, pr.color, 0.35); this.fx.sparks(V(pr.pos.x, pr.pos.z), pr.color, 10, 7);
          if (pr.status?.juice) this.fx.impact(pr.pos, pr.color, !!pr.status.big);
          for (const e of this.enemies) if (!e.asleep && dist2(e.pos, pr.pos) < pr.radius + e.r) this.hitEnemy(e, pr.dmg, { ...pr.status, from: pr.pos, proj: true });
        } else this.fx.sparks(V(pr.pos.x, pr.pos.z), pr.color, 4, 3);
        disposeObject(pr.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  spawnZone(z) {
    if (z.delay > 0) this.fx.telegraph(z.pos, z.radius, z.delay, z.owner === "player" ? z.color : 0xff3020);
    // Lingering enemy hazards (poison pools) stay visible on the ground while they hurt.
    if (z.owner === "enemy" && (z.ticks || 1) > 1) this.later(z.delay || 0, () => this.fx.telegraph(z.pos, z.radius, z.ticks * (z.interval || 0.3), z.color));
    if (z.linger) {
      const dur = (z.ticks || 1) * (z.interval || 0.3);
      this.later(z.delay || 0, () => { if (this.level) this.fx.scorch(z.pos, z.radius, z.color, dur); });
    }
    if (z.owner === "enemy" && !z.src) z.src = this.acting;
    this.zones.push({ ...z, t: z.delay, left: z.ticks });
  }

  updateZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t > 0) continue;
      this.fx.ring(z.pos, z.radius, z.color, 0.35);
      if (z.status?.crater) { this.fx.sparks(V(z.pos.x, z.pos.z), z.color, 18, 9); this.shake = Math.max(this.shake || 0, 0.28); }
      if (z.sfx) sfx.play(z.sfx, z.pos);
      if (z.radius > 3) this.shake = Math.max(this.shake || 0, 0.15);
      if (z.owner === "enemy") { if (!this.player.dead && dist2(this.player.pos, z.pos) < z.radius + this.player.r) this.hurtPlayer(z.dmg, z.src); this.hurtAlliesNear(z.pos, z.radius, z.dmg); }
      else { this.tryHitCrack(z.pos, z.radius); for (const e of this.enemies) if (!e.asleep && dist2(e.pos, z.pos) < z.radius + e.r) this.hitEnemy(e, z.dmg, { ...z.status, from: z.pos }); }
      z.left--;
      if (z.left <= 0) this.zones.splice(i, 1); else z.t = z.interval;
    }
  }

  updateTraps(dt) {
    for (let i = this.traps.length - 1; i >= 0; i--) {
      const t = this.traps[i];
      t.arm -= dt; t.life -= dt;
      t.mesh.children[1].rotation.y += dt * 2;
      let fire = false;
      if (t.arm <= 0) for (const e of this.enemies) if (!e.asleep && !e.dying && dist2(e.pos, t.pos) < t.radius * 0.6 + e.r) { fire = true; break; }
      if (fire) {
        sfx.play(t.sfx || "snare", t.pos);
        this.fx.ring(t.pos, t.radius, t.status.root ? 0xc8a050 : 0xff4ad0, 0.4);
        this.fx.sparks(V(t.pos.x, t.pos.z), t.status.root ? 0xc8a050 : 0xffe14a, 14, 7);
        for (const e of [...this.enemies]) if (!e.asleep && dist2(e.pos, t.pos) < t.radius + e.r) { this.hitEnemy(e, t.dmg, { ...t.status, from: t.pos }); if (this.char.classId === "ranger") this.markEnemy(e); }
      }
      if (fire || t.life <= 0) { disposeObject(t.mesh); this.traps.splice(i, 1); }
    }
  }
}

// Bigger bosses sound deeper.
function bossPitch(e) { return Math.max(0.8, Math.min(1.4, 1.65 - e.def.height * 0.16)) * (e.enraged ? 1.06 : 1); }

// Recorded clip for a boss attack, or null to keep the synth (roars, windups, chains).
function bossSample(e, name) {
  const clip = clipFor(e.type);
  if (name === "boss_swing" || name === "swing_heavy" || name === "slam") return clip;
  if (name === "fire_breath") return { type: "fire_breath" };
  if (name === "nova" || name === "frost_nova" || name === "meteor_call") return clip?.type === "wing_buffet" ? clip : { type: "magic_nova" };
  if (name === "volley" || name === "spit") {
    if (clip && (clip.type === "wing_buffet" || clip.type === "fire_breath" || clip.type === "stab" || clip.type === "fist_smash")) return clip;
    return clip?.type === "spell_cast" || clip?.type === "magic_nova" ? clip : { type: "spell_cast" };
  }
  if (name === "boss_hit" || name === "thud") return { type: "hit_impact" };
  if (name === "charge_rush") return { type: "whoosh" };
  return null;
}

const bossSound = (name, e, o = {}) => {
  const opts = { pitch: bossPitch(e) * (0.97 + Math.random() * 0.06), ...o };
  const clip = bossSample(e, name);
  if (!clip) { sfx.play(name, e.pos, opts); return; }
  sfx.variation(clip.type, e.pos, { ...opts, rate: clip.rate, fallback: name });
};

// Enemy and ally attacks. A bow's release is the shot, so the aim wind-up keeps the draw synth.
function mobSwing(e, what, fallback) {
  const id = e.type || e.kind;
  const clip = clipFor(id);
  const use = clip && !(clip.type === "bow_shot" && what === "attack");
  const fb = () => (e.type ? sfx.mob(e.type, what, e.pos, fallback) : sfx.play(fallback, e.pos, { gap: 0.09 }));
  if (!use) { fb(); return; }
  sfx.variation(clip.type, e.pos, { rate: clip.rate, gap: 0.09, fallback: fb });
}

function loadQuality() {
  try { return localStorage.getItem("ashen-depths-gfx") || "high"; } catch { return "high"; }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export { TILE };
