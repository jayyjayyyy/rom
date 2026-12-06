import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { ABILITIES } from "../data/abilities.js";
import { CLASSES } from "../data/classes.js";
import { MOBS, MINIBOSSES, BOSSES, BOSS_ORDER, scaleFor, pickMob, bossForFloor, FINAL_FLOOR } from "../data/enemies.js";
import { makeItem, randomSlot, traderStock, POTIONS, SUMMONS, SUMMON_POWER } from "../data/items.js";
import { JESTER_CARDS, CARD_ORDER } from "../data/classes.js";
import { ELITE_AFFIXES, ELITE_STATS, eliteChance, ASH_MODS, ashModCount, SHRINES, SHRINE_CHANCE, mimicChance } from "../data/floor.js";
import { makeShrine, dimShrine, makeScroll } from "./props.js";
import { RELICS, relicChoices } from "../data/relics.js";
import { setCounts } from "../data/items.js";
import { generateFloor, isRestFloor } from "../world/dungeon.js";
import { computeStats, gainXp, abilityPower } from "./progression.js";
import { saveGame, loadSave, loadLostEmbers, saveLostEmbers, clearLostEmbers } from "./save.js";
import { recordFeat, trackStat, loreFound, collectLore, setFlag } from "./feats.js";
import { ACHIEVEMENTS } from "../data/achievements.js";
import { LORE } from "../data/lore.js";
import { POKE_LINES } from "../data/trader.js";
import { Level, TILE } from "./world.js";
import { Avatar } from "./models.js";
import { Fx } from "./fx.js";
import { SoundSystem } from "./audio.js";
import { disposeObject } from "./dispose.js";
import { makeRng, randInt, pick } from "./rng.js";

const V = (x = 0, z = 0) => new THREE.Vector3(x, 0, z);
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const BAG_SIZE = 30;
// Summoned helpers: speed, damage (x player attack), look.
// ranged: shoots from this distance. taunt: enemies this close attack it instead of you.
// heal: heals you this share of max health every 3 seconds.
const ALLIES = {
  wolf: { speed: 7.5, dmg: 0.32, height: 1.1, color: 0x9fd8ff, hpPct: 0.35 },
  ghoul: { speed: 6, dmg: 0.32, height: 1.6, color: 0x6ad8ff, hpPct: 0.25 },
  // From the Summon item trait (armor and accessories).
  bonehound: { speed: 7.5, dmg: 0.28, height: 1.1, color: 0xe8dcc0, hpPct: 0.4 },
  emberwisp: { speed: 6.5, dmg: 0.22, height: 1.0, color: 0xff8a3a, hpPct: 0.25, ranged: 8, shootCd: 1.1 },
  sentinel: { speed: 4.4, dmg: 0.16, height: 1.6, color: 0xb8aa98, hpPct: 0.9, taunt: 7 },
  gravemoth: { speed: 6.5, dmg: 0.12, height: 0.9, color: 0xc8b8ff, hpPct: 0.3, heal: 0.015 },
  // Jester's Mirror Image card: stands still and pulls enemies onto itself.
  decoy: { speed: 0, dmg: 0, height: 1.85, color: 0xff6ad5, hpPct: 0.6, taunt: 9, model: "player_jester" },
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
const WARDEN_PULL_RANGE = 7;  // Iron Warden: only pulls you if you're at least this far away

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
    this.torchLights = [];
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff8a3a, 0, 14, 1.6); this.scene.add(l); this.torchLights.push(l); }

    // Glow (bloom) on fire, magic, eyes and projectiles. Turned off on the Low graphics setting.
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.55, 0.45, 0.82);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.quality = loadQuality();

    this.fx = new Fx(this.scene);
    this.sfx = new SoundSystem();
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
    this.resize();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const high = this.quality === "high";
    const pr = Math.min(window.devicePixelRatio || 1, high ? 1.75 : 1);
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    // Bloom works at half resolution; it's a soft glow, so that's plenty and much cheaper on phones.
    this.bloom.resolution.set(Math.round((w * pr) / 2), Math.round((h * pr) / 2));
    this.camera.aspect = w / h;
    // Portrait screens see less sideways, so pull the camera back a bit.
    const k = w < h ? 1.5 : 1;
    this.camOffset.set(0, 14 * k, 9.5 * k);
    this.camera.updateProjectionMatrix();
  }

  // ================= runs & floors =================
  startRun(char, seed = null) {
    this.char = char;
    char.embers ||= 0; char.relics ||= []; char.ash ||= 0;
    if (this.player) this.player.hand = [];
    this.runSeed = seed ?? ((Math.random() * 1e9) | 0);
    this.enterFloor(char.floor);
    this.paused = false;
    this.sfx.start();
  }

  enterFloor(n) {
    this.clearFloor();
    this.char.floor = n;
    this.floor = n;
    if (!this.char.ngPlus) this.trackMax("deepest", n);
    const map = generateFloor(n, this.runSeed + n * 1013);
    this.map = map;
    this.level = new Level(this.scene, map);
    this.rng = makeRng(this.runSeed + n * 7 + 3);
    this.enemies = []; this.projectiles = []; this.zones = []; this.traps = []; this.allies = []; this.pickups = []; this.timers = []; this.summonCd = {}; this.souls = []; this.emberPile = null;
    this.bossLocked = false; this.bossDead = false; this.boss = null; this.trader = null; this.bossHitTaken = false;
    this.props = [];
    // Ash Corruption: rises by 1 for every floor since your last rest; every 2 levels adds a modifier.
    this.ashMods = [];
    if (!map.rest) {
      this.char.ash = (this.char.ash || 0) + 1;
      const pool = Object.keys(ASH_MODS);
      for (let i = 0; i < ashModCount(this.char.ash); i++) this.ashMods.push(pool.splice(Math.floor(this.rng() * pool.length), 1)[0]);
    }
    this.scene.fog.near = this.hasAsh("thick_ash") ? 9 : 18;
    this.scene.fog.far = this.hasAsh("thick_ash") ? 21 : 38;
    this.sfx?.setMood("calm");
    this.ui.setBoss(null);

    const p = this.player = {
      pos: V(), r: 0.5, face: { x: 0, z: 1 }, cds: {}, buffs: [], invuln: 0, invisible: 0, potionCd: 0, dash: null, hurtT: 99, dead: false, stillT: 0, foolsLuck: 0, basicCount: 0, cloakCd: 0, phoenixUsed: false,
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
      this.trader = { pos: tpos, avatar: av, stock: traderStock(this.rng, this.lootFloor()) };
      this.ui.banner(`Floor ${n} · Rest Area`, "Rest at the bonfire to save. The trader buys and sells.");
    } else {
      p.pos.copy(this.level.tileCenter(map.start.cx, map.start.cy));
      this.level.addTeleporter(this.level.tileCenter(map.bossRoom.cx, map.bossRoom.cy), false);
      this.spawnFloorEnemies();
      this.placeLostEmbers();
      this.ui.banner(`Floor ${n}`, this.ashMods.length ? `Ash: ${this.ashMods.map((m) => ASH_MODS[m].name).join(", ")} (+${this.ashMods.length * 25}% embers)` : "Find the boss. Its room seals behind you.");
    }
    this.level.reveal(p.pos);
    this.cam = null;
    this.ui.onFloor(this);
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
    for (const pr of this.props || []) { if (pr.avatar) pr.avatar.dispose(); else disposeObject(pr.mesh); }
    this.trader?.avatar.dispose();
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
      const count = Math.min(randInt(rng, 2, 4) + Math.floor(n / 3), 7);
      for (let i = 0; i < count; i++) {
        const elite = rng() < eliteChance(n) ? pick(rng, Object.keys(ELITE_AFFIXES)) : null;
        this.spawnMob(pickMob(rng, n), spotIn(r), { affix: elite });
      }
    }
    // Mini-boss with a couple of guards.
    const miniId = pick(rng, Object.keys(MINIBOSSES));
    this.spawnBossLike("mini", miniId, this.level.tileCenter(map.miniRoom.cx, map.miniRoom.cy));
    for (let i = 0; i < 2; i++) this.spawnMob(MINIBOSSES[miniId].base, spotIn(map.miniRoom));
    // Floor boss, asleep until the doors lock.
    this.boss = this.spawnBossLike("boss", bossForFloor(n), this.level.tileCenter(map.bossRoom.cx, map.bossRoom.cy));
    // Golden enemy: 35% chance somewhere on the floor.
    if (rng() < 0.35 && normal.length) {
      const room = pick(rng, normal);
      this.spawnMob(pickMob(rng, n), spotIn(room), { golden: true });
      this.goldenOnFloor = true;
    } else this.goldenOnFloor = false;
    this.placeProps(normal, spotIn);
  }

  // Shrines, chests and lore notes in random normal rooms.
  placeProps(normal, spotIn) {
    const rng = this.rng;
    const rooms = [...normal];
    const take = () => rooms.length ? rooms.splice(Math.floor(rng() * rooms.length), 1)[0] : null;
    if (rng() < SHRINE_CHANCE) {
      const r = take();
      if (r) {
        const kind = pick(rng, Object.keys(SHRINES));
        const mesh = makeShrine(SHRINES[kind].color), pos = this.level.tileCenter(r.cx, r.cy);
        mesh.position.copy(pos); this.scene.add(mesh);
        this.props.push({ type: "shrine", kind, pos, mesh });
      }
    }
    const chests = 1 + (rng() < 0.5 ? 1 : 0);
    for (let i = 0; i < chests; i++) {
      const r = take() || pick(rng, normal);
      if (!r) break;
      const pos = spotIn(r), av = new Avatar("chest", 0.75);
      av.root.position.copy(pos); av.root.rotation.y = rng() * Math.PI * 2; this.scene.add(av.root);
      this.props.push({ type: "chest", pos, avatar: av, mimic: rng() < mimicChance(this.floor) });
    }
    this.placeLore?.(take, spotIn);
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
    const d = MOBS[type], s = this.scale();
    const gm = golden ? { hp: 3, atk: 1.3, xp: 4, gold: 6 } : affix ? ELITE_STATS : { hp: 1, atk: 1, xp: 1, gold: 1 };
    const e = {
      kind: "mob", type, def: d, name: golden ? `Golden ${d.name}` : affix ? `${ELITE_AFFIXES[affix].name} ${d.name}` : d.name, golden, summoned, affix,
      hp: d.hp * s.hp * gm.hp, atk: d.atk * s.atk * gm.atk, defn: d.def, speed: d.speed * (golden ? 1.1 : 1), r: d.radius,
      xp: Math.round(d.xp * s.xp * gm.xp * (summoned ? 0.4 : 1)), gold: [d.gold[0] * s.gold * gm.gold, d.gold[1] * s.gold * gm.gold].map(Math.round),
      pos: pos.clone(), aggro: summoned, cd: rand(0.3, 1.2), state: "idle", t: 0, stun: 0, slow: 0, root: 0, poison: 0, poisonDps: 0,
      avatar: new Avatar(type, d.height, { golden }), summonT: d.summonEvery || 0, wander: 0,
    };
    e.maxHp = e.hp;
    e.pos.x += rand(-0.3, 0.3); e.pos.z += rand(-0.3, 0.3);
    e.avatar.root.position.copy(e.pos);
    e.avatar.root.rotation.y = rand(0, Math.PI * 2);
    e.bar = this.makeBar(golden ? 1.4 : 1, d.height + 0.5);
    if (golden) { e.bar.userData.fg.material.color.set(0xffc83a); e.sparkleT = 0; }
    if (affix) this.makeElite(e, affix);
    if (this.hasAsh("restless")) e.speed *= 1.15;
    if (d.ai === "stalker") this.fadeEnemy(e, 0.15, 1);
    this.scene.add(e.avatar.root);
    this.enemies.push(e);
    return e;
  }

  // Enemy strength for this floor (Ash and New Game+ make it stronger).
  scale() {
    const s = { ...scaleFor(this.floor) };
    const ng = this.char?.ngPlus || 0;
    if (ng) { s.hp *= 1 + 0.8 * ng; s.atk *= 1 + 0.5 * ng; s.xp *= 1 + 0.5 * ng; s.gold *= 1 + 0.5 * ng; }
    if (this.hasAsh("hardened")) s.hp *= 1.2;
    return s;
  }

  hasAsh(mod) { return this.ashMods?.includes(mod); }

  // Healing is weaker on Ember Rot floors (and changed by relics).
  healMul() { return (this.hasAsh("ember_rot") ? 0.6 : 1) * (this.relicHealMul?.() ?? 1); }

  makeElite(e, affix) {
    const A = ELITE_AFFIXES[affix];
    e.avatar.root.scale.setScalar(1.15);
    for (const m of e.avatar.materials) { m.e.set(A.color); m.ei = Math.max(m.ei, 0.45); m.m.emissive.set(A.color); m.m.emissiveIntensity = m.ei; }
    e.bar.userData.fg.material.color.set(A.color);
    if (affix === "shielded") e.shield = e.maxHp * 0.4;
    if (affix === "swift") { e.speed *= 1.45; e.fastCd = 0.7; }
  }

  spawnBossLike(kind, id, pos) {
    const d = kind === "boss" ? BOSSES[id] : MINIBOSSES[id], s = this.scale();
    const e = {
      kind, type: id, def: d, name: d.name, hp: d.hp * s.hp, atk: d.atk * s.atk, defn: d.def, speed: d.speed, r: d.radius,
      xp: Math.round(d.xp * s.xp), gold: d.gold.map((g) => Math.round(g * s.gold)),
      pos: pos.clone(), aggro: false, cd: 1.5, state: "chase", t: 0, stun: 0, slow: 0, root: 0, poison: 0, poisonDps: 0,
      avatar: new Avatar(d.model, d.height), patternIdx: 0, actionCd: 2, enraged: false, asleep: kind === "boss",
    };
    e.maxHp = e.hp;
    e.avatar.root.position.copy(e.pos);
    e.avatar.root.rotation.y = 0;
    if (kind === "mini") { e.bar = this.makeBar(2.2, d.height + 0.6); e.bar.userData.fg.material.color.set(0xff8a2a); }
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
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.frameNo = (this.frameNo || 0) + 1;
    if (this.level && this.char) this.ui.pollInput?.(); // read touches before moving, not a frame late
    if (!this.paused && this.level) this.update(dt);
    this.watchFrameRate(dt);
    if (this.level) this.updateCamera(dt);
    if (this.quality === "high") this.composer.render(dt);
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

  // If High graphics can't keep up on this phone, drop to Low once (and say so).
  watchFrameRate(dt) {
    if (this.quality !== "high" || this.paused || !this.level || this.autoLowered) { this.slowFrames = 0; this.frameSamples = 0; return; }
    this.frameSamples = (this.frameSamples || 0) + 1;
    this.slowFrames = (this.slowFrames || 0) + (dt > 1 / 40 ? 1 : 0);
    if (this.frameSamples >= 240) {
      if (this.slowFrames > 150 && this.time > 6) {
        this.autoLowered = true;
        this.setQuality("low");
        this.ui.toast("Switched to Low graphics for smoother play (Menu → Character)");
      }
      this.frameSamples = 0; this.slowFrames = 0;
    }
  }

  update(dt) {
    this.time += dt;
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
      ch.mp = Math.min(st.mp, ch.mp + (1 + st.mp * 0.01) * (CLASSES[ch.classId].mpRegen ?? 1) * dt);
      if (p.hurtT > 6) ch.hp = Math.min(st.hp, ch.hp + st.hp * 0.006 * this.healMul() * dt);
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
      p.avatar.root.position.copy(p.pos);
      p.aimT = Math.max(0, (p.aimT || 0) - dt);
      const look = p.aimT > 0 && p.aim ? p.aim : p.face;
      p.avatar.root.rotation.y = lerpAngle(p.avatar.root.rotation.y, Math.atan2(look.x, look.z), Math.min(1, dt * 22));
      p.avatar.update(dt, moving);
      p.avatar.root.visible = !(p.invisible > 0) || Math.sin(this.time * 30) > 0.3;
      p.invisible = Math.max(0, (p.invisible || 0) - dt);

      this.basicBuffer = Math.max(0, (this.basicBuffer || 0) - dt);
      if (this.input.attack || this.basicBuffer > 0) { if (this.useAbility(CLASSES[ch.classId].basic, true)) this.basicBuffer = 0; }
      if (this.abilityBuffer) { this.abilityBuffer.t -= dt; if (this.useAbility(this.abilityBuffer.id) || this.abilityBuffer.t <= 0) this.abilityBuffer = null; }
      this.level.updateFlow(p.pos);
      this.level.reveal(p.pos);
      this.checkRooms();
    }

    this.updateEnemies(dt, st);
    this.updateAllies(dt, st);
    this.syncSummons();
    this.updateProjectiles(dt, st);
    this.updateZones(dt);
    this.updateTraps(dt);
    this.updatePickups(dt);
    this.updateSouls(dt);
    this.level.update(dt, this.time);
    this.fx.update(dt, p.pos);
    this.updateLights();
    this.trader?.avatar.update(dt, false);
    this.ui.setInteract(this.interactable()?.label || null);
  }

  updateCamera(dt) {
    const p = this.player;
    const target = p.pos.clone().add(this.camOffset);
    if (!this.cam) this.cam = target.clone();
    this.cam.lerp(target, Math.min(1, dt * 9));
    this.camera.position.copy(this.cam);
    if (this.shake > 0) { this.shake -= dt; this.camera.position.x += rand(-0.25, 0.25); this.camera.position.z += rand(-0.25, 0.25); }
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
      this.ui.setBoss(this.boss);
      this.ui.banner(this.boss.name, "The doors slam shut behind you!");
      this.sfx.play("door"); this.sfx.play("roar"); this.sfx.setMood("boss"); this.sfx.vibrate(150);
      this.shake = 0.4;
    }
  }

  interactable() {
    const p = this.player;
    if (!p || p.dead) return null;
    const fighting = this.bossLocked && !this.bossDead;
    const tp = this.level.teleporter;
    if (!fighting && tp?.active && dist2(tp.pos, p.pos) < 2.2) return { label: isRestFloor(this.floor + 1) ? `To rest area (floor ${this.floor + 1})` : `Descend to floor ${this.floor + 1}`, act: () => this.descend() };
    if (!fighting && this.level.bonfire && dist2(this.level.bonfire.pos, p.pos) < 3) return { label: "Rest & save", act: () => this.rest() };
    if (this.trader && dist2(this.trader.pos, p.pos) < 3.2) return { label: "Trade", act: () => this.ui.openTrader(this) };
    for (const pr of this.props || []) {
      if (pr.used || dist2(pr.pos, p.pos) > 2.4) continue;
      if (pr.type === "chest") return { label: "Open chest", act: () => this.openChest(pr) };
      if (pr.type === "shrine") return { label: `${SHRINES[pr.kind].name}: ${SHRINES[pr.kind].offer}`, act: () => this.useShrine(pr) };
      if (pr.type === "lore") return { label: "Read the note", act: () => this.readLore?.(pr) };
    }
    return null;
  }
  interact() { this.interactable()?.act(); }

  descend() {
    this.ui.fade(() => this.enterFloor(this.floor + 1));
  }

  rest() {
    const st = this.stats;
    this.char.hp = st.hp; this.char.mp = st.mp;
    this.char.floor = this.floor;
    if (this.char.ash) { this.char.ash = 0; this.ui.toast("The fire burns away your Ash Corruption."); }
    if (this.char.daily) { this.fx.ring(this.level.bonfire.pos, 4, 0xffa040, 0.8); this.sfx.play("fire"); return this.ui.toast("Rested. Daily runs aren't saved."); }
    const ok = saveGame(this.char);
    this.fx.ring(this.level.bonfire.pos, 4, 0xffa040, 0.8);
    this.sfx.play("fire");
    this.ui.toast(ok ? "Rested. Health and MP restored. Progress saved." : "Rested, but saving failed on this device.");
  }

  // ================= player abilities =================
  abilityState(id) {
    const a = ABILITIES[id];
    const pow = abilityPower(this.char, id);
    const cdMax = a.cd * pow.cdMul;
    return { id, icon: a.icon, name: a.name, cdLeft: this.player.cds[id] || 0, cdMax, mp: a.mp, mpOk: this.char.mp >= a.mp };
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
    if (ch.mp < a.mp) {
      // Abilities (everything except the basic attack) need MP.
      if (!basic && this.time - (p.noMpT || -9) > 0.8) { p.noMpT = this.time; this.ui.floater(p.pos, "Not enough MP", "mana"); }
      return false;
    }
    const pow = abilityPower(ch, id);
    ch.mp -= a.mp;
    const dashy = a.effects.some((x) => x.type === "dash");
    p.cds[id] = a.cd * pow.cdMul * (dashy && this.setCount("wind") >= 3 ? 0.75 : 1);
    if (!basic && this.hasRelic("echo_stone") && Math.random() < 0.15) { p.cds[id] = 0; this.ui.floater(p.pos, "Echo!", "info"); }
    // Aim at the nearest enemy, otherwise straight ahead.
    const tgt = this.autoTarget(basic ? 13 : 15);
    let dir = { x: p.face.x, z: p.face.z };
    if (tgt) { const dx = tgt.pos.x - p.pos.x, dz = tgt.pos.z - p.pos.z, l = Math.hypot(dx, dz) || 1; dir = { x: dx / l, z: dz / l }; }
    // Face the target for a moment (not permanently), so running while attacking stays smooth.
    p.aim = dir; p.aimT = basic ? 0.22 : 0.35;
    if (!this.isMoving()) p.face = dir;
    p.avatar.attack();
    let effects = a.effects;
    if (basic && ch.classId === "archer" && p.stillT >= STEADY_TIME) {
      // Steady Aim: stand still briefly and your next arrow is a heavy, piercing shot.
      effects = effects.map((e) => (e.type === "proj" ? { ...e, mult: e.mult * 1.8, pierce: true, size: 0.36, speed: e.speed * 1.3, color: 0xffd24a } : e));
      p.stillT = 0;
      this.fx.ring(p.pos, 1.2, 0xffd24a, 0.25);
    }
    this.runEffects(effects, dir, tgt, pow.dmgMul);
    if (this.trader) this.pokeTrader();
    if (basic && this.hasRelic("storm_sigil") && ++p.basicCount % 8 === 0) {
      this.runEffects([{ type: "proj", speed: 24, mult: 0.7, count: 3, spread: 30, range: 14, size: 0.3, color: 0xfff27a }], dir, tgt, 1);
    }
    if (!basic) this.ui.abilityFired(id);
    return true;
  }

  runEffects(effects, dir, tgt, dmgMul) {
    const p = this.player;
    const atk = () => this.stats.atk * dmgMul;
    for (const e of effects) {
      switch (e.type) {
        case "melee": {
          const hits = e.hits || 1;
          this.sfx.play("swing");
          for (let h = 0; h < hits; h++) {
            this.later(h * (e.interval || 0.1), () => {
              if (p.dead) return;
              this.fx.arc(p.pos, Math.atan2(-dir.z, dir.x), e.range, e.arc, e.color || 0xffffff);
              for (const en of this.enemies) {
                if (en.dying || en.asleep) continue;
                const dx = en.pos.x - p.pos.x, dz = en.pos.z - p.pos.z, d = Math.hypot(dx, dz);
                if (d > e.range + en.r) continue;
                if (e.arc < 360 && d > 0.5) {
                  const ang = Math.acos(Math.max(-1, Math.min(1, (dx * dir.x + dz * dir.z) / d)));
                  if (ang > THREE.MathUtils.degToRad(e.arc / 2) + 0.15) continue;
                }
                this.hitEnemy(en, atk() * e.mult, { ...e, from: p.pos });
              }
            });
          }
          break;
        }
        case "proj": {
          const n = e.count || 1;
          this.sfx.play(e.radius ? "magic" : "shoot");
          for (let i = 0; i < n; i++) {
            const off = n > 1 ? THREE.MathUtils.degToRad(-e.spread / 2 + (e.spread * i) / (n - 1)) : 0;
            const c = Math.cos(off), s = Math.sin(off);
            const dx = dir.x * c - dir.z * s, dz = dir.x * s + dir.z * c;
            this.spawnProjectile({ owner: "player", pos: p.pos, dx, dz, speed: e.speed, range: e.range, dmg: atk() * e.mult, radius: e.radius, pierce: e.pierce, size: e.size || 0.3, color: e.color, status: e });
          }
          break;
        }
        case "aoe": {
          this.sfx.play("magic");
          let pos = p.pos.clone();
          if (e.at === "target") pos = tgt ? tgt.pos.clone() : p.pos.clone().add(V(dir.x * 6, dir.z * 6));
          this.spawnZone({ owner: "player", pos, radius: e.radius, delay: e.delay || 0, ticks: e.ticks || 1, interval: e.interval || 0.3, dmg: atk() * e.mult, status: e, color: e.color || 0xffffff });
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
          this.fx.ring(p.pos, 2, 0xffe08a, 0.5);
          break;
        case "heal": {
          const st = this.stats, amt = st.hp * e.pct * this.healMul();
          this.char.hp = Math.min(st.hp, this.char.hp + amt);
          this.ui.floater(p.pos, `+${Math.round(amt)}`, "heal");
          this.fx.ring(p.pos, 2, 0x6aff8a, 0.5);
          this.sfx.play("heal");
          break;
        }
        case "summon":
          this.sfx.play("magic");
          for (let i = 0; i < e.count; i++) this.spawnAlly(e.kind, e.duration);
          break;
        case "trap": {
          const pos = p.pos.clone().add(V(dir.x * 1.6, dir.z * 1.6));
          this.traps.push({ pos, radius: e.radius, arm: e.arm, life: e.life, dmg: atk() * e.mult, status: e, mesh: this.fx.trapMesh(e.root ? 0x9a7a3a : 0xff4ad0, e.radius), triggered: false });
          this.traps.at(-1).mesh.position.copy(pos);
          break;
        }
        case "random": {
          const id = e.pool[Math.floor(Math.random() * e.pool.length)];
          this.ui.floater(p.pos, ABILITIES[id].name + "!", "info");
          this.runEffects(ABILITIES[id].effects, dir, tgt, dmgMul);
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

  // Keeps one companion out for each equipped armor/accessory with the Summon trait.
  // Unequipping sends it away; if it dies it comes back after SUMMON_RESPAWN seconds.
  syncSummons() {
    const p = this.player;
    if (!p || p.dead) return;
    for (const slot of ["armor", "accessory"]) {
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
    this.sfx.play("heal");
    if (kind === "hp") { const a = st.hp * POTIONS.hp.restore * this.healMul(); ch.hp = Math.min(st.hp, ch.hp + a); this.ui.floater(p.pos, `+${Math.round(a)}`, "heal"); }
    else { const a = st.mp * POTIONS.mp.restore; ch.mp = Math.min(st.mp, ch.mp + a); this.ui.floater(p.pos, `+${Math.round(a)} MP`, "mana"); }
  }

  // ================= boss arenas =================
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
            this.spawnZone({ owner: "enemy", pos, radius: 1.8, delay: 1.3, ticks: 1, dmg: e.atk * 1.1, status: {}, color: 0xa08060, boom: true });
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
            if (e.dying) return;
            this.fx.beam(from, V(from.x + dir.x * len, from.z + dir.z * len), 0xe8d8c0);
            this.fx.sparks(V(from.x + dir.x * len / 2, from.z + dir.z * len / 2), 0xc8b8a0, 14, 6);
            this.sfx.play("slam");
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

  // ================= the trader =================
  // Hitting the trader three times turns him into a secret boss.
  pokeTrader() {
    const t = this.trader, p = this.player;
    if (!t || this.bossLocked) return;
    const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d > 3.5 || (dx * p.face.x + dz * p.face.z) / (d || 1) < 0.5) return;
    if (this.time - (t.pokeT ?? -99) > 6) t.pokes = 0;
    t.pokeT = this.time;
    t.pokes = (t.pokes || 0) + 1;
    t.avatar.flash(0xffffff, 0.1);
    if (t.pokes < 3) { this.ui.toast(`Trader: "${POKE_LINES[t.pokes - 1]}"`, "#ffd84a"); return; }
    const pos = t.pos.clone();
    t.avatar.dispose(); this.trader = null;
    const e = this.spawnBossLike("boss", "hoarder", pos);
    e.asleep = false; e.aggro = true; e.actionCd = 1.5;
    this.boss = e; this.bossLocked = true; this.bossHitTaken = false;
    this.ui.setBoss(e);
    this.ui.banner("Mordecai the Hoarder", "\"Everything's for sale. Including you.\"");
    this.sfx.play("roar"); this.sfx.setMood("boss"); this.sfx.vibrate(200); this.shake = 0.5;
    setFlag("secretSeen");
  }

  // ================= lore =================
  placeLore(take, spotIn) {
    if (this.rng() > 0.4) return;
    const found = loreFound(), next = LORE.find((l) => !found.includes(l.id));
    const r = take();
    if (!next || !r) return;
    const mesh = makeScroll(), pos = spotIn(r);
    mesh.position.copy(pos); this.scene.add(mesh);
    this.props.push({ type: "lore", pos, mesh, lore: next });
  }

  readLore(pr) {
    pr.used = true; disposeObject(pr.mesh);
    const n = collectLore(pr.lore.id);
    this.track("lore");
    this.sfx.play("item");
    this.ui.openLore?.(pr.lore, n, LORE.length);
  }

  // ================= shrines & chests =================
  useShrine(pr) {
    const ch = this.char, st = this.stats, p = this.player;
    switch (pr.kind) {
      case "blood":
        if (ch.hp <= st.hp * 0.25) return this.ui.toast("You're too weak to give blood.");
        ch.hp -= st.hp * 0.2; ch.skillPoints++;
        this.ui.banner("Blood Shrine", "+1 skill point");
        break;
      case "greed": {
        if (ch.gold < 30) return this.ui.toast("The shrine wants at least 30 gold.");
        ch.gold -= Math.floor(ch.gold / 2);
        const r = Math.random();
        this.dropItem(pr.pos.clone().add(V(1.4, 0)), r < 0.05 ? "legendary" : r < 0.3 ? "epic" : "rare");
        this.ui.banner("Greed Shrine", "Something glitters beside it");
        break;
      }
      case "ember": {
        if (!ch.potions.hp) return this.ui.toast("You need a health potion to offer.");
        ch.potions.hp--;
        const amt = Math.round(40 * this.scale().gold);
        ch.embers = (ch.embers || 0) + amt;
        this.ui.banner("Ember Shrine", `+${amt} ✹`);
        break;
      }
      case "wrath":
        for (let i = 0; i < 2; i++) {
          const a = Math.random() * Math.PI * 2, pos = pr.pos.clone().add(V(Math.cos(a) * 3, Math.sin(a) * 3));
          if (!this.level.fits(pos.x, pos.z, 0.6)) pos.copy(pr.pos).add(V(i ? 1.5 : -1.5, 1.5));
          const e = this.spawnMob(pickMob(Math.random, this.floor), pos, { affix: pick(Math.random, Object.keys(ELITE_AFFIXES)) });
          e.aggro = true; e.shrineDrop = true;
          this.fx.ring(pos, 1.6, 0xb050ff, 0.5);
        }
        this.ui.banner("Wrath Shrine", "Defeat them for their treasure");
        break;
    }
    pr.used = true; dimShrine(pr.mesh);
    this.sfx.play("shrine");
    this.track("shrines");
  }

  openChest(pr) {
    pr.used = true;
    this.track("chests");
    if (pr.mimic) {
      pr.avatar.dispose();
      const e = this.spawnMob("mimic", pr.pos);
      e.mimic = true; e.aggro = true; e.cd = 0.6;
      this.ui.banner("It's a Mimic!", "Kill it for its treasure");
      this.sfx.play("roar"); this.sfx.vibrate(100); this.shake = 0.3;
      return;
    }
    pr.avatar.parts.jaw.rotation.x = 1.1;
    const ch = this.char, k = this.scale().gold;
    const gold = Math.round(randInt(Math.random, 20, 40) * k), embers = Math.round(randInt(Math.random, 8, 16) * k);
    ch.gold += gold; ch.embers = (ch.embers || 0) + embers;
    this.ui.floater(pr.pos, `+${gold}g  +${embers} ✹`, "gold", 1.4);
    if (Math.random() < 0.35) this.dropItem(pr.pos.clone().add(V(0, 1.3)), Math.random() < 0.3 ? "rare" : "common");
    if (Math.random() < 0.15) { ch.potions.hp++; this.ui.toast("Found a health potion"); }
    this.fx.sparks(V(pr.pos.x, pr.pos.z), 0xffd040, 14, 5);
    this.sfx.play("chest"); this.sfx.play("gold");
  }

  hasRelic(id) { return !!this.char?.relics?.includes(id); }
  relicEmberMul() { return this.hasRelic("ember_magnet") ? 1.3 : 1; }
  setCount(id) { return setCounts(this.char?.equipment)[id] || 0; }

  // After a boss: choose 1 of 3 relics. With every relic owned, take embers instead.
  offerRelic() {
    if (this.player.dead) return;
    const choices = relicChoices(this.char.relics);
    if (!choices.length) { const a = Math.round(60 * this.scale().gold); this.char.embers += a; this.ui.banner("Every relic found", `+${a} ✹ instead`); return; }
    this.ui.openRelicPick?.(this, choices);
  }

  takeRelic(id) {
    if (!RELICS[id] || this.char.relics.includes(id)) return;
    this.char.relics.push(id);
    this.track("relics");
    this.ui.banner(`${RELICS[id].icon} ${RELICS[id].name}`, RELICS[id].desc);
    this.sfx.play("rare");
  }

  // Counts toward achievements and hero unlocks.
  track(stat, n = 1) { this.announce(trackStat(stat, n)); }
  trackMax(stat, v) { this.announce(trackStat(stat, v, undefined, { max: true })); }
  announce({ classes, achievements }) {
    this.announceUnlocks(classes);
    for (const id of achievements) {
      const a = ACHIEVEMENTS.find((x) => x.id === id);
      this.ui.toast(`🏆 Achievement: ${a.name}`, "#ffc64a");
      this.sfx?.play("rare");
    }
  }

  // Item power for drops and the trader: deeper in New Game+.
  lootFloor() { return this.floor + 10 * (this.char?.ngPlus || 0); }

  // After the Ember King: start over at floor 1 with everything you've got, against much stronger enemies.
  startNewGamePlus() {
    const ch = this.char;
    ch.ngPlus = (ch.ngPlus || 0) + 1;
    ch.ash = 0;
    const st = this.stats; ch.hp = st.hp; ch.mp = st.mp;
    this.track("ngClears");
    this.ui.fade(() => {
      this.enterFloor(1);
      if (!ch.daily) saveGame({ ...ch, floor: 1 });
      this.ui.banner(`New Game+${ch.ngPlus > 1 ? " " + ch.ngPlus : ""}`, "The depths remember you. Everything hits harder.");
    });
  }

  // ================= class mechanics =================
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

  drawCard() { const deck = [...CARD_ORDER, ...(this.char.cards || [])]; return deck[Math.floor(Math.random() * deck.length)]; }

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
      d.pos.copy(p.pos); d.avatar.root.position.copy(p.pos);
      for (const s2 of d.avatar.materials) { s2.m.transparent = true; s2.m.opacity = 0.6; }
      p.invisible = 1; for (const en of this.enemies) if (en.kind === "mob") en.aggro = false;
      this.ui.floater(p.pos, "Mirror Image!", "info");
    } else if (card === "encore") {
      for (let i = 0; i < 2; i++) p.hand.push(this.drawCard());
      if (p.hand.length > HAND_SIZE + 1) p.hand.length = HAND_SIZE + 1;
      this.ui.floater(p.pos, "Encore!", "info");
    } else if (card === "luck") {
      p.foolsLuck = 20;
      this.ui.floater(p.pos, "Fool's Luck: cheat death for 20s", "info");
      this.fx.ring(p.pos, 2, 0xffe14a, 0.5);
    }
    p.hand.shift();
    this.sfx.play("card");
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
      e.cd = 0.9; e.avatar.attack();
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
    const [lo, hi] = EMBER_DROP[e.kind] || EMBER_DROP.mob;
    const k = this.scale().gold * (e.golden ? 4 : 1) * (e.affix ? ELITE_STATS.embers : 1) * (e.mimic ? 3 : 1) * (1 + 0.25 * (this.ashMods?.length || 0)) * (this.relicEmberMul?.() ?? 1);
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
    if (crit && this.setCount("pyre") >= 3) o = { ...o, poison: Math.max(o.poison || 0, 3) };
    if (this.setCount("grave") >= 2) o = { ...o, drain: Math.max(o.drain || 0, 0.03) };
    if (crit && this.hasRelic("vampire_tooth") && !this.player.dead) this.char.hp = Math.min(st.hp, this.char.hp + st.hp * 0.02 * this.healMul());
    const dmg = Math.max(1, base * rand(0.9, 1.1) * (weak ? 2.2 : crit ? 1.75 : 1) * marked * (50 / (50 + e.defn)));
    if (weak) this.fx.sparks(V(e.pos.x, e.pos.z), 0xffe060, 8, 6);
    this.sfx.play(crit ? "crit" : "hit");
    if (e.shield > 0) {
      // Shielded elites: the shield soaks damage first. Breaking it stuns them briefly.
      e.shield -= dmg;
      if (e.shield <= 0) { e.shield = 0; e.stun = Math.max(e.stun, 1); this.ui.floater(e.pos, "Shield broken!", "info", e.def.height); this.fx.ring(e.pos, 1.6, 0x6ab4ff, 0.3); }
    } else e.hp -= dmg;
    e.aggro = true; e.asleep = false;
    e.avatar.flash(crit ? 0xffe060 : 0xffffff);
    this.ui.floater(e.pos, Math.round(dmg) + (crit ? "!" : ""), crit ? "crit" : "dmg", e.def.height);
    const resist = e.kind === "boss" ? 0.3 : e.kind === "mini" ? 0.5 : 1;
    if (o.stun) e.stun = Math.max(e.stun, o.stun * resist);
    if (o.root) e.root = Math.max(e.root, o.root * resist);
    if (o.slow) e.slow = Math.max(e.slow, o.slow);
    if (o.poison) { e.poison = o.poison; e.poisonDps = Math.max(e.poisonDps, base * 0.35); }
    if (o.drain && !this.player.dead) {
      const st2 = this.stats, heal = dmg * o.drain * this.healMul();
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
    if (o.knock && e.kind === "mob" && o.from) {
      const dx = e.pos.x - o.from.x, dz = e.pos.z - o.from.z, l = Math.hypot(dx, dz) || 1;
      this.level.move(e.pos, (dx / l) * o.knock, (dz / l) * o.knock, e.r);
    }
    // Hitting one member of a group wakes up its friends.
    if (e.kind === "mob") for (const o2 of this.enemies) if (!o2.asleep && dist2(o2.pos, e.pos) < 7) o2.aggro = true;
    if (e.hp <= 0) this.killEnemy(e);
  }

  hurtPlayer(raw, src) {
    const p = this.player;
    if (p.dead || p.invuln > 0) return;
    const st = this.stats;
    let taken = this.hasRelic("glass_crown") ? 1.2 : 1;
    if (this.hasRelic("iron_will") && this.char.hp < st.hp * 0.3) taken *= 0.75;
    const dmg = Math.max(1, raw * rand(0.9, 1.1) * taken * (50 / (50 + st.def)));
    this.char.hp -= dmg;
    if (this.bossLocked && !this.bossDead) this.bossHitTaken = true;
    if (src?.affix === "vampiric" && !src.dying) { src.hp = Math.min(src.maxHp, src.hp + dmg * 1.5); src.avatar.flash(0xff3a5a, 0.12); }
    p.hurtT = 0; p.invuln = 0.12;
    if (this.hasRelic("wraith_cloak") && this.time > p.cloakCd) { p.invuln = 0.8; p.cloakCd = this.time + 6; this.fx.ring(p.pos, 1.5, 0xc8c8ff, 0.4); }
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
      this.sfx.play("fire");
    }
    p.avatar.flash(0xff2020, 0.15);
    this.ui.floater(p.pos, Math.round(dmg), "hurt");
    this.ui.hurt();
    this.sfx.play("hurt", 0.1); this.sfx.vibrate(dmg > this.stats.hp * 0.15 ? 90 : 35);
    if (p.invisible > 0) p.invisible = 0;
    if (this.char.hp <= 0) this.die();
  }

  die() {
    const p = this.player;
    this.char.hp = 0; p.dead = true;
    this.sfx.play("death"); this.sfx.vibrate([80, 60, 220]); this.sfx.setMood("calm");
    if (this.bossLocked && !this.bossDead) this.track("bossDeaths");
    // Embers you were carrying since your last rest stay on this floor. Reach it again to get them back.
    // Die again first and they're gone for good.
    const lost = (this.char.embers || 0) - (loadSave()?.char.embers || 0);
    if (lost > 0 && loadSave() && !this.char.daily) saveLostEmbers({ floor: this.floor, amount: lost });
    p.avatar.root.rotation.x = -Math.PI / 2; p.avatar.root.position.y = 0.3;
    this.timers.push({ t: 1.4, fn: () => this.ui.onDeath(this) });
  }

  killEnemy(e) {
    e.dying = true;
    this.sfx.play(e.kind === "mob" ? "kill" : "boom");
    this.fx.sparks(V(e.pos.x, e.pos.z), e.golden ? 0xffd040 : 0xbfb6a8, e.kind === "mob" ? 10 : 30, e.kind === "mob" ? 6 : 10);
    e.avatar.dispose(); disposeObject(e.bar);
    if (e.weakMesh) disposeObject(e.weakMesh);
    this.enemies = this.enemies.filter((x) => x !== e);
    if (e.exploded) return; // blast imps that blow themselves up give nothing
    const ch = this.char;
    this.char.kills++;
    const gold = randInt(Math.random, e.gold[0], e.gold[1]);
    ch.gold += gold;
    this.ui.floater(e.pos, `+${gold}g`, "gold", 0.6);
    const embers = this.emberDrop(e);
    if (embers) { ch.embers = (ch.embers || 0) + embers; this.ui.floater(e.pos, `+${embers} ✹`, "ember", 1.2); this.sfx.play("ember", 0.08); }
    if (e.golden) this.track("goldenKills");
    if (ch.classId === "deathknight" && e.kind !== "boss") this.dropSoul(e.pos);
    if (e.affix) {
      this.track("elites");
      if (e.affix === "explosive") this.spawnZone({ owner: "enemy", pos: e.pos.clone(), radius: 3, delay: 0.9, ticks: 1, dmg: e.atk * 1.6, status: {}, color: 0xff8a2a, boom: true });
    } else if (e.kind === "mob" && this.hasAsh("volatile") && Math.random() < 0.35) {
      this.spawnZone({ owner: "enemy", pos: e.pos.clone(), radius: 2.2, delay: 0.8, ticks: 1, dmg: e.atk, status: {}, color: 0xff6a1a, boom: true });
    }
    if (e.shrineDrop) this.dropItem(e.pos, "epic");
    const kHeal = (this.setCount("grave") >= 3 ? 0.03 : 0) + (this.hasRelic("bone_charm") && Math.random() < 0.12 ? 0.05 : 0);
    if (kHeal && !this.player.dead) { const st = this.stats, a = st.hp * kHeal * this.healMul(); ch.hp = Math.min(st.hp, ch.hp + a); this.ui.floater(this.player.pos, `+${Math.round(a)}`, "heal"); }
    if (e.mimic) { this.track("mimics"); this.dropItem(e.pos, Math.random() < 0.4 ? "epic" : "rare"); }
    const lv = gainXp(ch, e.xp);
    if (lv) {
      this.sfx.play("level");
      this.ui.banner(`Level ${ch.level}!`, `+${lv} skill point${lv > 1 ? "s" : ""} · open the menu to spend`);
      this.fx.ring(this.player.pos, 3, 0xffd040, 0.8);
    }
    if (e.golden) this.goldenReward(e);
    else if (e.kind === "mini") this.dropItem(e.pos, Math.random() < 0.25 ? "epic" : "rare");
    else if (e.kind === "boss") this.bossDefeated(e);
    else if (Math.random() < 0.05 + this.floor * 0.004) this.dropItem(e.pos, Math.random() < 0.3 ? "rare" : "common");
  }

  goldenReward(e) {
    if (Math.random() < 0.5) {
      const rarity = Math.random() < 0.3 ? "legendary" : "epic";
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
    if (e.def.secret) { this.track("secretBoss"); this.dropItem(e.pos.clone().add(V(2, 0)), "legendary"); }
    if (e.def.final) this.later(3.5, () => !this.player.dead && this.ui.openClear?.(this));
    if (!this.bossHitTaken) this.track("flawlessBoss");
    this.ui.setBoss(null);
    this.level.openGates();
    this.level.setTeleporterActive(true);
    // Drop the loot beside the teleporter (not on it), on open floor.
    const tp = this.level.teleporter.pos;
    let spot = e.pos.clone();
    for (const [ox, oz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const c = V(tp.x + ox, tp.z + oz); if (this.level.fits(c.x, c.z, 0.5)) { spot = c; break; } }
    this.dropItem(spot, Math.random() < 0.12 ? "legendary" : Math.random() < 0.5 ? "epic" : "rare");
    this.char.potions.hp++;
    this.ui.banner(`${e.name} defeated!`, "The teleporter to the next floor is open.");
    this.sfx.play("victory"); this.sfx.setMood("calm");
    this.later(1.6, () => this.offerRelic());
    // Clear out leftover summons.
    for (const x of [...this.enemies]) if (x.summoned) { x.exploded = true; this.killEnemy(x); }
  }

  dropItem(pos, rarity) {
    const item = makeItem(Math.random, randomSlot(Math.random), rarity, this.lootFloor());
    const color = { common: 0xc9c2b6, rare: 0x4fa3ff, epic: 0xb35cff, legendary: 0xffae2b }[rarity];
    const g = new THREE.Group();
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.2 }));
    gem.position.y = 0.8; g.add(gem);
    if (rarity === "epic" || rarity === "legendary") {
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
    for (const pr of this.props) if (pr.type === "lore" && !pr.used) pr.mesh.userData.paper.position.y = 0.9 + Math.sin(this.time * 2.5) * 0.1;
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
      this.sfx.play(pk.item.rarity === "epic" || pk.item.rarity === "legendary" ? "rare" : "item");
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
      if (e.golden && (e.sparkleT += dt) > 0.4) { e.sparkleT = 0; this.fx.sparks(V(e.pos.x, e.pos.z), 0xffd040, 2, 2); }

      let moving = false;
      if (!e.asleep && e.stun <= 0 && !p.dead) {
        const d = dist2(e.pos, p.pos);
        if (!e.aggro && p.invisible <= 0 && d < 12 && this.level.lineOfSight(e.pos, p.pos)) e.aggro = true;
        if (e.aggro && p.invisible > 0 && e.kind === "mob") e.aggro = false;
        const speed = e.speed * (e.slow > 0 ? 0.5 : 1) * (e.root > 0 ? 0 : 1);
        if (e.confused > 0) moving = this.confusedAI(e, dt, speed);
        else if (e.kind === "mob") moving = this.mobAI(e, dt, d, speed);
        else moving = this.bossAI(e, dt, d, speed);
      }
      // keep enemies from stacking on each other or on the player
      for (const o of this.enemies) {
        if (o === e) continue;
        const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, dd = Math.hypot(dx, dz), min = e.r + o.r;
        if (dd < min && dd > 0.001) { const push = ((min - dd) / dd) * 0.5; this.level.move(e.pos, dx * push, dz * push, e.r); }
      }
      const pdx = e.pos.x - p.pos.x, pdz = e.pos.z - p.pos.z, pd = Math.hypot(pdx, pdz), pmin = e.r + p.r;
      if (pd < pmin && pd > 0.001 && !p.dead) this.level.move(e.pos, (pdx / pd) * (pmin - pd), (pdz / pd) * (pmin - pd), e.r);

      e.avatar.root.position.set(e.pos.x, e.def.float ? 0.3 : 0, e.pos.z);
      if (e.aggro && !(e.confused > 0) && e.state !== "charging" && e.state !== "spin") e.avatar.root.rotation.y = lerpAngle(e.avatar.root.rotation.y, Math.atan2(p.pos.x - e.pos.x, p.pos.z - e.pos.z), Math.min(1, dt * 8));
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
    e.cd -= dt;
    if (def.ai === "melee") {
      // A summoned wolf or ghoul that's closer than the player draws the attack.
      if (e.state !== "windup") e.ally = this.allyInTheWay(e, d);
      const ally = e.ally && this.allies.includes(e.ally) ? e.ally : null;
      const td = ally ? dist2(e.pos, ally.pos) : d;
      if (e.state === "windup") {
        e.t -= dt;
        if (e.t <= 0) {
          e.state = "idle";
          if (ally) { if (td < def.range + e.r + 0.8) this.hurtAlly(ally, e.atk); }
          else if (d < def.range + e.r + 0.6) this.hurtPlayer(e.atk, e);
        }
        return false;
      }
      if (ally && td > def.range + e.r) {
        const dx = (ally.pos.x - e.pos.x) / td, dz = (ally.pos.z - e.pos.z) / td;
        this.level.move(e.pos, dx * speed * dt, dz * speed * dt, e.r);
        e.avatar.root.rotation.y = Math.atan2(dx, dz);
        return true;
      }
      if (ally) { if (e.cd <= 0) { e.state = "windup"; e.t = 0.35; e.cd = def.cd * (e.fastCd || 1); e.avatar.attack(); } return false; }
      if (d > def.range + e.r) return this.chase(e, dt, speed, d);
      if (e.cd <= 0) { e.state = "windup"; e.t = 0.35; e.cd = def.cd * (e.fastCd || 1); e.avatar.attack(); }
      return false;
    }
    if (def.ai === "bomber") {
      if (e.state === "fuse") {
        e.t -= dt;
        e.avatar.flash(0xffaa00, 0.05);
        if (e.t <= 0) {
          this.fx.ring(e.pos, def.blast, 0xff6a1a, 0.4); this.fx.sparks(V(e.pos.x, e.pos.z), 0xff8a2a, 16, 9); this.shake = 0.2; this.sfx.play("boom");
          if (dist2(e.pos, p.pos) < def.blast + p.r) this.hurtPlayer(e.atk, e);
          this.hurtAlliesNear(e.pos, def.blast, e.atk);
          e.exploded = true; this.killEnemy(e);
        }
        return false;
      }
      if (d < def.range) { e.state = "fuse"; e.t = def.fuse; this.fx.telegraph(e.pos, def.blast, def.fuse, 0xff6a1a); return false; }
      return this.chase(e, dt, speed, d);
    }
    if (def.ai === "caster") {
      e.summonT -= dt;
      const los = this.level.lineOfSight(e.pos, p.pos);
      if (e.summonT <= 0 && los) {
        e.summonT = def.summonEvery;
        const mine = this.enemies.filter((x) => x.summoner === e).length;
        const spot = e.pos.clone().add(V(rand(-1.5, 1.5), rand(-1.5, 1.5)));
        if (mine < 2 && !this.level.isWall(spot.x, spot.z)) { const s = this.spawnMob("skeleton", spot, { summoned: true }); s.summoner = e; this.fx.ring(s.pos, 1.2, 0x6aff8a, 0.5); }
      }
      if (d > def.range || !los) return this.chase(e, dt, speed, d);
      if (d < def.keep - 1.5) {
        const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
        this.level.move(e.pos, (dx / d) * speed * dt, (dz / d) * speed * dt, e.r);
      }
      if (e.cd <= 0) {
        e.cd = def.cd * (e.fastCd || 1); e.avatar.attack();
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
        this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: dx / d, dz: dz / d, speed: 10, range: 14, dmg: e.atk, size: 0.35, color: 0x6aff8a });
      }
      return d < def.keep - 1.5;
    }
    if (def.ai === "archer") {
      // Keeps its distance, then shows a red line and fires one fast arrow down it. Step aside.
      if (e.state === "aim") {
        e.t -= dt;
        if (e.t <= 0) { e.state = "idle"; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: e.adir.x, dz: e.adir.z, speed: 17, range: 15, dmg: e.atk, size: 0.22, color: 0xf0d890 }); }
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
        e.cd = def.cd * (e.fastCd || 1); e.state = "aim"; e.t = def.aim;
        e.adir = { x: (p.pos.x - e.pos.x) / d, z: (p.pos.z - e.pos.z) / d };
        this.fx.lineTelegraph(e.pos, e.adir.x, e.adir.z, 13, 0.45, def.aim, 0xffd070);
        this.later(def.aim - 0.25, () => !e.dying && e.avatar.attack());
      }
      return moved;
    }
    if (def.ai === "heavy") {
      // Slow, big wind-up ground slam that hits everything around it.
      if (e.state === "windup") {
        e.t -= dt;
        if (e.t <= 0) {
          e.state = "idle";
          this.fx.ring(e.pos, def.range, 0xc8a070, 0.35); this.fx.sparks(V(e.pos.x, e.pos.z), 0xa08060, 12, 7); this.shake = Math.max(this.shake || 0, 0.15); this.sfx.play("slam");
          if (dist2(e.pos, p.pos) < def.range + p.r) this.hurtPlayer(e.atk, e);
          this.hurtAlliesNear(e.pos, def.range, e.atk);
        }
        return false;
      }
      const allyNear = this.allies.some((a) => dist2(a.pos, e.pos) < def.range - 0.3);
      if (e.cd <= 0 && (d < def.range - 0.3 || allyNear)) {
        e.state = "windup"; e.t = def.windup; e.cd = def.cd * (e.fastCd || 1);
        this.fx.telegraph(e.pos, def.range, def.windup);
        this.later(def.windup - 0.3, () => !e.dying && e.avatar.attack());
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
        e.cd = def.cd * (e.fastCd || 1); e.state = "lunge_wind"; e.t = 0.45;
        e.ldir = { x: (p.pos.x - e.pos.x) / d, z: (p.pos.z - e.pos.z) / d };
        this.fx.lineTelegraph(e.pos, e.ldir.x, e.ldir.z, 7, e.r * 2 + 0.4, 0.45, 0xb050ff);
        e.avatar.flash(0xb050ff, 0.45);
        return false;
      }
      if (d > def.range + e.r) return this.chase(e, dt, speed, d);
      e.swing = (e.swing ?? 0) - dt;
      if (e.swing <= 0) { e.state = "windup"; e.t = 0.3; e.swing = 1.1; e.avatar.attack(); }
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
    const p = this.player, def = e.def, boss = e.kind === "boss";
    if (!e.aggro) return false;
    if (boss && !e.enraged && e.hp < e.maxHp * 0.5) {
      e.enraged = true; this.shake = 0.3;
      this.sfx.play("roar"); this.sfx.setMood("enraged");
      e.speed *= 1.2;
      if (def.armorBreak) {
        // Armor-break phase: defense crumbles, but it gets much faster and angrier.
        e.defn *= 0.4; e.speed *= 1.25;
        for (const m of e.avatar.materials) { m.e.set(0x8a1a0a); m.ei = Math.max(m.ei, 0.5); }
        this.fx.sparks(V(e.pos.x, e.pos.z), 0xc0c8d8, 40, 12); this.fx.ring(e.pos, 4, 0xff5a2a, 0.6);
        this.ui.banner("Armor shattered!", `${e.name} is exposed and furious`);
        this.sfx.play("slam");
      } else this.ui.toast(`${e.name} is enraged!`);
    }
    const pace = (boss ? 1.3 : 1.8) * (e.enraged ? 0.65 : 1);
    if (boss && def.arena && this.bossLocked) this.updateArena(e, dt);
    switch (e.state) {
      case "chase": {
        e.actionCd -= dt;
        if (e.type === "warden") {
          // Kiting the Warden doesn't work: every 30s it chains you and drags you back in.
          e.pullCd -= dt;
          if (e.pullCd <= 0 && d > WARDEN_PULL_RANGE && this.level.lineOfSight(e.pos, p.pos)) { this.startPattern(e, "pull", d); return false; }
        }
        const moved = d > e.r + 1.6 ? this.chase(e, dt, speed, d) : false;
        if (e.actionCd <= 0) {
          const pat = def.patterns[e.patternIdx++ % def.patterns.length];
          this.startPattern(e, pat, d);
        }
        return moved;
      }
      case "melee_chase": {
        e.t -= dt;
        if (d < e.r + 2.2 || e.t <= 0) { e.state = "melee_wind"; e.t = 0.5; e.avatar.attack(); this.fx.telegraph(e.pos, e.r + 2.8, 0.5); }
        return this.chase(e, dt, speed * 1.1, d);
      }
      case "melee_wind": {
        e.t -= dt;
        if (e.t <= 0) { if (dist2(e.pos, p.pos) < e.r + 2.8) this.hurtPlayer(e.atk * 1.2, e); this.hurtAlliesNear(e.pos, e.r + 2.8, e.atk * 1.2); this.fx.ring(e.pos, e.r + 2.8, 0xff5030, 0.25); e.state = "chase"; e.actionCd = pace; }
        return false;
      }
      case "slam_wind": {
        e.t -= dt;
        if (e.t <= 0) {
          const R = boss ? 5 : 4;
          this.fx.ring(e.pos, R, 0xffa060, 0.45); this.fx.sparks(V(e.pos.x, e.pos.z), 0xc8a070, 20, 9); this.shake = 0.35; this.sfx.play("slam");
          if (dist2(e.pos, p.pos) < R + p.r) this.hurtPlayer(e.atk * 1.7, e);
          this.hurtAlliesNear(e.pos, R, e.atk * 1.7);
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
      case "charge_wind": {
        e.t -= dt;
        e.avatar.flash(0xff4020, 0.05);
        if (e.t <= 0) { e.state = "charging"; e.t = 0.65; e.hitPlayer = false; }
        return false;
      }
      case "charging": {
        e.t -= dt;
        const bumped = this.level.move(e.pos, e.cdir.x * 17 * dt, e.cdir.z * 17 * dt, e.r);
        if (!e.hitPlayer && dist2(e.pos, p.pos) < e.r + p.r + 0.5) { e.hitPlayer = true; this.hurtPlayer(e.atk * 1.5, e); this.shake = 0.25; }
        if (e.t <= 0 || bumped) { e.state = "chase"; e.actionCd = pace; if (bumped) { this.shake = 0.2; e.stun = 0.6; } }
        return true;
      }
      case "breath_wind": {
        e.t -= dt;
        if (e.t <= 0) {
          const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
          const ang = Math.acos(Math.max(-1, Math.min(1, (dx * e.cdir.x + dz * e.cdir.z) / l)));
          this.fx.arc(e.pos, Math.atan2(-e.cdir.z, e.cdir.x), 10, 70, 0xff7a1a);
          this.fx.sparks(V(e.pos.x + e.cdir.x * 4, e.pos.z + e.cdir.z * 4), 0xff7a1a, 18, 8);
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
          if (this.onLine(p.pos, e.pos, e.cdir, 12, 0.7 + p.r)) {
            this.hurtPlayer(e.atk * 0.8, e);
            const tx = e.pos.x + e.cdir.x * (e.r + 1.4), tz = e.pos.z + e.cdir.z * (e.r + 1.4);
            for (let i = 0; i < 12; i++) this.level.move(p.pos, (tx - p.pos.x) / (12 - i), (tz - p.pos.z) / (12 - i), p.r);
            this.fx.beam(e.pos, p.pos, 0xd8c8b0);
            this.ui.toast("Hooked!");
            e.state = "slam_wind"; e.t = 0.85; this.later(0.55, () => !e.dying && e.avatar.attack()); this.fx.telegraph(e.pos, 5, 0.85);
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
          this.fx.beam(e.pos, p.pos, 0xd8e0f0); this.fx.sparks(V(p.pos.x, p.pos.z), 0xc0c8d8, 12, 6); this.shake = 0.3;
          this.hurtPlayer(e.atk * 0.5, e);
          this.ui.toast("Chained! The Warden drags you in.");
          this.sfx.play("chain"); this.sfx.vibrate(120);
          e.state = "slam_wind"; e.t = 0.9; this.later(0.6, () => !e.dying && e.avatar.attack()); this.fx.telegraph(e.pos, 5, 0.9);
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
          if (hit && !p.dead) { this.hurtPlayer(e.atk * 1.3, e); p.slowT = 1.5; }
          this.shake = 0.2;
          e.state = "chase"; e.actionCd = pace;
        }
        return false;
      }
    }
    return false;
  }

  // Is point q within `width` of the line from `from` going `len` along dir?
  onLine(q, from, dir, len, width) {
    const dx = q.x - from.x, dz = q.z - from.z;
    const along = dx * dir.x + dz * dir.z;
    if (along < 0 || along > len) return false;
    return Math.abs(dx * dir.z - dz * dir.x) < width;
  }

  startPattern(e, pat, d) {
    const p = this.player, boss = e.kind === "boss";
    const pace = (boss ? 1.3 : 1.8) * (e.enraged ? 0.65 : 1);
    switch (pat) {
      case "melee": e.state = "melee_chase"; e.t = 2; break;
      case "slam": e.state = "slam_wind"; e.t = 1.05; e.avatar.attack(); this.fx.telegraph(e.pos, boss ? 5 : 4, 1.05); break;
      case "charge": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "charge_wind"; e.t = 0.75;
        this.fx.lineTelegraph(e.pos, e.cdir.x, e.cdir.z, 11, e.r * 2 + 0.6, 0.75);
        break;
      }
      case "volley": {
        e.avatar.attack();
        const waves = boss ? 2 : 1;
        for (let w = 0; w < waves; w++) this.later(w * 0.45, () => {
          if (e.dying) return;
          if (boss) {
            const n = e.enraged ? 18 : 14;
            for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + w * 0.2; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 8, range: 18, dmg: e.atk * 0.6, size: 0.4, color: 0xb070ff }); }
          } else {
            const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, base = Math.atan2(dz, dx);
            for (let i = -3; i <= 3; i++) { const a = base + i * 0.18; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 9, range: 15, dmg: e.atk * 0.7, size: 0.35, color: 0xff6a2a }); }
          }
        });
        e.state = "chase"; e.actionCd = pace + 0.4;
        break;
      }
      case "nova": e.frost = false; e.state = "nova_wind"; e.t = 1.3; this.fx.telegraph(e.pos, 7.5, 1.3, 0x8a5aff); break;
      case "frost_nova": e.frost = true; e.state = "nova_wind"; e.t = 1.3; this.fx.telegraph(e.pos, 7.5, 1.3, 0x9ae8ff); break;
      case "hook": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "hook_wind"; e.t = 0.8;
        this.fx.lineTelegraph(e.pos, e.cdir.x, e.cdir.z, 12, 1.4, 0.8, 0xd8a060);
        this.later(0.5, () => !e.dying && e.avatar.attack());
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
        e.state = "lines_wind"; e.t = 1.0; e.avatar.attack();
        break;
      }
      case "poison_pools": {
        // Toxic puddles land on and around you and keep hurting for a few seconds.
        const n = e.enraged ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : rand(2, 5);
          const pos = V(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r);
          this.later(i * 0.2, () => this.spawnZone({ owner: "enemy", pos, radius: 2.1, delay: 1.0, ticks: 7, interval: 0.5, dmg: e.atk * 0.3, status: {}, color: 0x8aff3a }));
        }
        e.avatar.attack();
        e.state = "chase"; e.actionCd = pace + 0.6;
        break;
      }
      case "spit": {
        e.avatar.attack();
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, base = Math.atan2(dz, dx), k = e.enraged ? 4 : 3;
        for (let i = -k; i <= k; i++) { const a = base + i * 0.16; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 9, range: 16, dmg: e.atk * 0.6, size: 0.4, color: 0x9aff4a }); }
        e.state = "chase"; e.actionCd = pace;
        break;
      }
      case "breath": {
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, l = Math.hypot(dx, dz) || 1;
        e.cdir = { x: dx / l, z: dz / l };
        e.state = "breath_wind"; e.t = 0.9; e.avatar.attack();
        this.fx.coneTelegraph(e.pos, Math.atan2(-e.cdir.z, e.cdir.x), 10, 70, 0.9);
        break;
      }
      case "meteor_rain": {
        // Several warning circles land around the player one after another.
        const n = e.enraged ? 8 : 5;
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2, r = i === 0 ? 0 : rand(1.5, 5.5);
          const pos = V(p.pos.x + Math.cos(a) * r, p.pos.z + Math.sin(a) * r);
          this.later(i * 0.25, () => this.spawnZone({ owner: "enemy", pos, radius: 2.2, delay: 1.2, ticks: 1, dmg: e.atk * 1.3, status: {}, color: 0xff5a1a }));
        }
        e.avatar.attack();
        e.state = "chase"; e.actionCd = pace + 0.8;
        break;
      }
      case "teleport": {
        // Vanish and reappear behind the player, then swing.
        const bx = p.pos.x - p.face.x * 3, bz = p.pos.z - p.face.z * 3;
        this.fx.ring(e.pos, 2, 0xff2a2a, 0.35); this.fx.sparks(V(e.pos.x, e.pos.z), 0x2a0a10, 14, 5);
        if (this.level.fits(bx, bz, e.r)) e.pos.set(bx, 0, bz);
        this.fx.ring(e.pos, 2, 0xff2a2a, 0.35);
        e.state = "melee_wind"; e.t = 0.65; e.avatar.attack(); this.fx.telegraph(e.pos, e.r + 2.8, 0.65);
        break;
      }
      case "spin": e.state = "spin"; e.t = 1.8; e.tick = 0.3; break;
      case "pull": {
        e.state = "pull_wind"; e.t = 0.9; e.beamT = 0;
        e.avatar.flash(0x9aa4b8, 0.9);
        this.ui.toast("The Warden readies its chain. Dodge!");
        this.sfx.play("chain");
        this.later(0.55, () => !e.dying && e.avatar.attack());
        break;
      }
      case "web": {
        e.avatar.attack();
        const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, base = Math.atan2(dz, dx);
        for (let i = -2; i <= 2; i++) { const a = base + i * 0.22; this.spawnProjectile({ owner: "enemy", pos: e.pos, dx: Math.cos(a), dz: Math.sin(a), speed: 10, range: 16, dmg: e.atk * 0.5, size: 0.4, color: 0xe8e0f0, slowPlayer: 2.5 }); }
        e.state = "chase"; e.actionCd = pace;
        break;
      }
      default: {
        // summon_skeletons / summon_goblins / summon_imps / summon_spiders / summon_ogres
        const type = { summon_skeletons: "skeleton", summon_goblins: "goblin", summon_imps: "imp", summon_spiders: "spider", summon_ogres: "ogre" }[pat];
        if (!type) { e.state = "chase"; e.actionCd = pace; break; }
        const alive = this.enemies.filter((x) => x.summoned).length;
        const n = Math.min(type === "ogre" ? 1 : boss ? 3 : 2, 6 - alive);
        for (let i = 0; i < n; i++) {
          const a = Math.random() * Math.PI * 2;
          const pos = e.pos.clone().add(V(Math.cos(a) * 2.5, Math.sin(a) * 2.5));
          if (this.level.isWall(pos.x, pos.z)) continue;
          const s = this.spawnMob(type, pos, { summoned: true }); this.fx.ring(pos, 1.3, 0xb070ff, 0.5); s.aggro = true;
        }
        e.avatar.attack();
        e.state = "chase"; e.actionCd = pace;
      }
    }
  }

  // ================= allies =================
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
    a.hp -= raw * rand(0.9, 1.1);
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
            const amt = st.hp * w.heal * this.healMul();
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
      const stop = target ? (shoot ? w.ranged : target.r + 0.9) : 2.2;
      if (d > stop) {
        const dx = (goal.x - w.pos.x) / d, dz = (goal.z - w.pos.z) / d;
        this.level.move(w.pos, dx * w.speed * dt, dz * w.speed * dt, w.r);
        w.avatar.root.rotation.y = Math.atan2(dx, dz); moving = true;
      } else if (target && w.cd <= 0 && shoot) {
        w.cd = w.shootCd; w.avatar.attack();
        const dx = target.pos.x - w.pos.x, dz = target.pos.z - w.pos.z, l = Math.hypot(dx, dz) || 1;
        this.spawnProjectile({ owner: "player", ally: true, pos: w.pos, dx: dx / l, dz: dz / l, speed: 14, range: w.ranged + 4, dmg: st.atk * w.dmg, size: 0.25, color: w.color, status: {} });
      } else if (target && w.cd <= 0 && w.dmg > 0) {
        w.cd = 0.7; w.avatar.attack();
        this.hitEnemy(target, st.atk * w.dmg, {});
        if (w.kind === "wolf") this.markEnemy(target);
      }
      w.avatar.root.position.copy(w.pos);
      w.avatar.update(dt, moving);
    }
  }

  // ================= projectiles, zones, traps =================
  spawnProjectile(o) {
    const mesh = this.fx.projectileMesh(o.color, o.size);
    const pos = V(o.pos.x + o.dx * 0.6, o.pos.z + o.dz * 0.6);
    mesh.position.set(pos.x, 1.1, pos.z);
    this.projectiles.push({ ...o, pos, mesh, left: o.range, hit: new Set() });
  }

  updateProjectiles(dt) {
    const p = this.player;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const step = pr.speed * dt;
      pr.pos.x += pr.dx * step; pr.pos.z += pr.dz * step; pr.left -= step;
      pr.mesh.position.set(pr.pos.x, 1.1, pr.pos.z);
      let done = pr.left <= 0 || this.level.isWall(pr.pos.x, pr.pos.z);
      if (!done && pr.owner === "player") {
        for (const e of this.enemies) {
          if (e.dying || e.asleep || pr.hit.has(e)) continue;
          if (dist2(e.pos, pr.pos) < e.r + pr.size + 0.25) {
            pr.hit.add(e);
            if (pr.radius) { done = true; break; }
            this.hitEnemy(e, pr.dmg, { ...pr.status, from: pr.pos, proj: !pr.ally });
            if (!pr.pierce) { done = true; break; }
          }
        }
      } else if (!done && pr.owner === "enemy" && !p.dead) {
        if (dist2(p.pos, pr.pos) < p.r + pr.size + 0.1) { this.hurtPlayer(pr.dmg); if (pr.slowPlayer && p.invuln <= 0.12) { p.slowT = pr.slowPlayer; this.ui.toast("Webbed! You're slowed."); } done = true; }
      }
      if (done) {
        if (pr.radius && pr.owner === "player") {
          this.fx.ring(pr.pos, pr.radius, pr.color, 0.35); this.fx.sparks(V(pr.pos.x, pr.pos.z), pr.color, 10, 7);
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
    this.zones.push({ ...z, t: z.delay, left: z.ticks });
  }

  updateZones(dt) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t > 0) continue;
      this.fx.ring(z.pos, z.radius, z.color, 0.35);
      if (z.radius > 3) this.shake = Math.max(this.shake || 0, 0.15);
      if (z.boom) this.sfx.play("boom");
      if (z.owner === "enemy") { if (!this.player.dead && dist2(this.player.pos, z.pos) < z.radius + this.player.r) this.hurtPlayer(z.dmg); this.hurtAlliesNear(z.pos, z.radius, z.dmg); }
      else for (const e of this.enemies) if (!e.asleep && dist2(e.pos, z.pos) < z.radius + e.r) this.hitEnemy(e, z.dmg, { ...z.status, from: z.pos });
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
        this.fx.ring(t.pos, t.radius, t.status.root ? 0xc8a050 : 0xff4ad0, 0.4);
        this.fx.sparks(V(t.pos.x, t.pos.z), t.status.root ? 0xc8a050 : 0xffe14a, 14, 7);
        for (const e of [...this.enemies]) if (!e.asleep && dist2(e.pos, t.pos) < t.radius + e.r) { this.hitEnemy(e, t.dmg, { ...t.status, from: t.pos }); if (this.char.classId === "ranger") this.markEnemy(e); }
      }
      if (fire || t.life <= 0) { disposeObject(t.mesh); this.traps.splice(i, 1); }
    }
  }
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
