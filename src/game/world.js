import * as THREE from "three";
import { FLOOR } from "../world/dungeon.js";
import { makeRng } from "./rng.js";
import { disposeObject } from "./dispose.js";
import { textures } from "./textures.js";
import { buildWallDecor } from "./walldecor.js";

export const TILE = 2; // world units per tile

// Turns a generated floor layout into meshes, and answers collision / pathing questions.
export class Level {
  constructor(scene, map) {
    this.scene = scene;
    this.map = map;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.blocked = new Set(); // closed gate tiles
    this.flow = new Int16Array(map.w * map.h);
    this.flowFrom = -1;
    this.seen = new Uint8Array(map.w * map.h); // explored tiles, for the minimap
    this.torches = [];
    this.halos = [];
    this.barriers = {};
    this.crackOpen = !map.crack;
    this.build();
  }

  // ---------- coordinates ----------
  tileCenter(tx, ty) { return new THREE.Vector3(tx * TILE + TILE / 2, 0, ty * TILE + TILE / 2); }
  tileAt(x, z) { return { tx: Math.floor(x / TILE), ty: Math.floor(z / TILE) }; }
  isWallTile(tx, ty) {
    const m = this.map;
    if (tx < 0 || ty < 0 || tx >= m.w || ty >= m.h) return true;
    const i = ty * m.w + tx;
    return m.tiles[i] !== FLOOR || this.blocked.has(i);
  }
  isWall(x, z) { const { tx, ty } = this.tileAt(x, z); return this.isWallTile(tx, ty); }
  roomAt(x, z) { const { tx, ty } = this.tileAt(x, z); const i = ty * this.map.w + tx; return i >= 0 && i < this.map.roomOf.length ? this.map.roomOf[i] : -1; }

  // Moves a circle by (dx, dz), sliding along walls. Returns true if it bumped something.
  fits(x, z, r) { return !this.isWall(x - r, z - r) && !this.isWall(x + r, z - r) && !this.isWall(x - r, z + r) && !this.isWall(x + r, z + r); }

  move(pos, dx, dz, r) {
    let hit = false;
    // Something overlapping a wall (e.g. a big boss next to a gate) is allowed to slide
    // out freely as long as its centre stays on the floor, so nothing gets stuck.
    if (!this.fits(pos.x, pos.z, r)) {
      if (!this.isWall(pos.x + dx, pos.z + dz)) { pos.x += dx; pos.z += dz; return false; }
      return true;
    }
    const free = (x, z) => this.fits(x, z, r);
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dz)) / 0.4) || 1;
    for (let s = 0; s < steps; s++) {
      const sx = dx / steps, sz = dz / steps;
      if (free(pos.x + sx, pos.z)) pos.x += sx; else hit = true;
      if (free(pos.x, pos.z + sz)) pos.z += sz; else hit = true;
    }
    return hit;
  }

  lineOfSight(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx, dz);
    const n = Math.ceil(d / 0.6);
    for (let i = 1; i < n; i++) if (this.isWall(a.x + (dx * i) / n, a.z + (dz * i) / n)) return false;
    return true;
  }

  // Breadth-first distance field from the player's tile; enemies walk downhill on it.
  updateFlow(pos) {
    const { tx, ty } = this.tileAt(pos.x, pos.z);
    const m = this.map, start = ty * m.w + tx;
    if (start === this.flowFrom) return;
    this.flowFrom = start;
    this.flow.fill(-1);
    if (this.isWallTile(tx, ty)) return;
    const q = new Int32Array(m.w * m.h); let h = 0, t = 0;
    q[t++] = start; this.flow[start] = 0;
    while (h < t) {
      const i = q[h++], x = i % m.w, y = (i / m.w) | 0, d = this.flow[i];
      if (d > 60) continue;
      for (const [ox, oy] of DIRS4) {
        const nx = x + ox, ny = y + oy, ni = ny * m.w + nx;
        if (this.isWallTile(nx, ny) || this.flow[ni] >= 0) continue;
        this.flow[ni] = d + 1; q[t++] = ni;
      }
    }
  }
  flowDist(pos) { const { tx, ty } = this.tileAt(pos.x, pos.z); return this.flow[ty * this.map.w + tx]; }
  // Direction (unit x,z) an enemy at pos should walk to approach the player.
  flowDir(pos) {
    const { tx, ty } = this.tileAt(pos.x, pos.z), m = this.map;
    const here = this.flow[ty * m.w + tx];
    let best = null, bestD = here < 0 ? 9999 : here;
    for (const [ox, oy] of DIRS8) {
      const nx = tx + ox, ny = ty + oy;
      if (this.isWallTile(nx, ny)) continue;
      if (ox && oy && (this.isWallTile(tx + ox, ty) || this.isWallTile(tx, ty + oy))) continue;
      const d = this.flow[ny * m.w + nx];
      if (d >= 0 && d < bestD) { bestD = d; best = [nx, ny]; }
    }
    if (!best) return null;
    const c = this.tileCenter(best[0], best[1]);
    const dx = c.x - pos.x, dz = c.z - pos.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l };
  }

  reveal(pos, radius = 6) {
    const { tx, ty } = this.tileAt(pos.x, pos.z), m = this.map;
    // The secret vault stays off the minimap until its seal opens.
    if (m.secret && !this.secretMask) this.secretMask = new Set(m.secret.tiles);
    // Mythic Sanctum chambers stay hidden until their seals open.
    const sc = m.sanctum;
    if (sc && !this.sancA) { this.sancA = new Set(sc.outer.tiles); this.sancB = new Set(sc.inner.tiles); }
    const hidden = (i) => (this.secretMask && !m.secret.open && this.secretMask.has(i)) || (sc && ((!sc.outer.open && this.sancA.has(i)) || (!sc.inner.open && this.sancB.has(i))));
    for (let y = ty - radius; y <= ty + radius; y++) for (let x = tx - radius; x <= tx + radius; x++) {
      if (x < 0 || y < 0 || x >= m.w || y >= m.h) continue;
      if ((x - tx) ** 2 + (y - ty) ** 2 <= radius * radius && !this.seen[y * m.w + x] && !hidden(y * m.w + x) && !(!this.crackOpen && m.hidden?.[y * m.w + x])) { this.seen[y * m.w + x] = 1; this.seenCount = (this.seenCount || 0) + 1; }
    }
    const room = m.roomOf[ty * m.w + tx];
    if (room >= 0 && !m.rooms[room].seen) {
      const r = m.rooms[room]; r.seen = true;
      for (let y = r.y - 1; y <= r.y + r.h; y++) for (let x = r.x - 1; x <= r.x + r.w; x++) if (!hidden(y * m.w + x)) this.seen[y * m.w + x] = 1;
      this.seenCount = (this.seenCount || 0) + 1000;
    }
  }

  // ---------- meshes ----------
  build() {
    const m = this.map;
    const rng = makeRng((m.seed || 7) * 31 + 1);
    const tex = textures();
    // Tiles of the secret room (and its corridor) are built into their own group, hidden
    // until the cracked wall breaks, so the room can't be spotted through the walls.
    const hid = (x, y) => !!m.hidden?.[y * m.w + x];
    const floors = [], walls = [], hFloors = [], hWalls = [];
    for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
      const i = y * m.w + x;
      if (m.tiles[i] === FLOOR) (hid(x, y) ? hFloors : floors).push([x, y]);
      else {
        let edge = false, open = false;
        for (const [ox, oy] of DIRS8) {
          const nx = x + ox, ny = y + oy;
          if (nx >= 0 && ny >= 0 && nx < m.w && ny < m.h && m.tiles[ny * m.w + nx] === FLOOR) { edge = true; if (!hid(nx, ny)) open = true; }
        }
        if (edge) (open ? walls : hWalls).push([x, y]);
      }
    }
    this.crackGroup = new THREE.Group();
    this.crackGroup.visible = this.crackOpen;
    this.group.add(this.crackGroup);
    const dummy = new THREE.Object3D(), col = new THREE.Color();
    const boss = m.bossRoom;
    const inBoss = (x, y) => boss && x >= boss.x && x < boss.x + boss.w && y >= boss.y && y < boss.y + boss.h;

    const isFloor = (x, y) => x >= 0 && y >= 0 && x < m.w && y < m.h && m.tiles[y * m.w + x] === FLOOR;
    const floorGeo = new THREE.BoxGeometry(TILE, 0.2, TILE);
    const floorMat = new THREE.MeshStandardMaterial({ map: tex.floor.map, normalMap: tex.floor.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.88 });
    if (hFloors.length) {
      const sm = new THREE.InstancedMesh(floorGeo, floorMat, hFloors.length);
      hFloors.forEach(([x, y], k) => {
        dummy.position.set(x * TILE + 1, -0.1, y * TILE + 1); dummy.updateMatrix(); sm.setMatrixAt(k, dummy.matrix);
        const v = 0.85 + rng() * 0.15; col.setRGB(1.0 * v, 0.86 * v, 0.6 * v); sm.setColorAt(k, col);
      });
      this.crackGroup.add(sm);
    }
    const floorMesh = new THREE.InstancedMesh(floorGeo, floorMat, floors.length);
    floors.forEach(([x, y], k) => {
      dummy.position.set(x * TILE + 1, -0.1, y * TILE + 1);
      dummy.rotation.y = Math.floor(rng() * 4) * (Math.PI / 2); // 4 orientations so the slabs don't visibly repeat
      dummy.updateMatrix(); dummy.rotation.y = 0;
      floorMesh.setMatrixAt(k, dummy.matrix);
      // Darker next to walls (cheap ambient occlusion), lighter out in the open.
      let walls = 0;
      for (const [ox, oy] of DIRS8) if (!isFloor(x + ox, y + oy)) walls += ox && oy ? 0.5 : 1;
      const v = (0.88 + rng() * 0.12) * (1 - Math.min(walls, 3) * 0.1);
      if (inBoss(x, y)) col.setRGB(0.95 * v, 0.5 * v, 0.44 * v);
      else if (m.rest) col.setRGB(1.0 * v, 0.88 * v, 0.72 * v);
      else col.setRGB(0.82 * v, 0.8 * v, 0.78 * v);
      floorMesh.setColorAt(k, col);
    });
    floorMesh.receiveShadow = true;
    this.group.add(floorMesh);
    const grout = new THREE.Mesh(new THREE.PlaneGeometry(m.w * TILE, m.h * TILE), new THREE.MeshBasicMaterial({ color: 0x050403 }));
    grout.rotation.x = -Math.PI / 2; grout.position.set((m.w * TILE) / 2, -0.15, (m.h * TILE) / 2);
    this.group.add(grout);

    // Walls: cut-stone faces, dark capstones on top (what the overhead camera mostly sees).
    const faceMat = new THREE.MeshStandardMaterial({ map: tex.wall.map, normalMap: tex.wall.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.92 });
    const capMat = new THREE.MeshStandardMaterial({ map: tex.cap.map, normalMap: tex.cap.normalMap, roughness: 0.95 });
    const wallMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE, 3.2, TILE), [faceMat, faceMat, capMat, capMat, faceMat, faceMat], walls.length);
    walls.forEach(([x, y], k) => {
      dummy.position.set(x * TILE + 1, 1.6, y * TILE + 1); dummy.updateMatrix();
      wallMesh.setMatrixAt(k, dummy.matrix);
      const v = 0.82 + rng() * 0.18;
      if (inBoss(x, y) || inBoss(x + 1, y) || inBoss(x - 1, y) || inBoss(x, y + 1) || inBoss(x, y - 1)) col.setRGB(0.95 * v, 0.72 * v, 0.68 * v);
      else col.setRGB(1.0 * v, 0.97 * v, 0.95 * v);
      wallMesh.setColorAt(k, col);
    });
    wallMesh.castShadow = wallMesh.receiveShadow = true;
    this.group.add(wallMesh);
    if (hWalls.length) {
      const hw = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE, 3.2, TILE), [faceMat, faceMat, capMat, capMat, faceMat, faceMat], hWalls.length);
      hWalls.forEach(([x, y], k) => {
        dummy.position.set(x * TILE + 1, 1.6, y * TILE + 1); dummy.updateMatrix(); hw.setMatrixAt(k, dummy.matrix);
        const v = 0.82 + rng() * 0.18; col.setRGB(v, 0.94 * v, 0.86 * v); hw.setColorAt(k, col);
      });
      this.crackGroup.add(hw);
    }
    if (m.crack && !this.crackOpen) this.buildCrack(faceMat, capMat);

    // Stone pillars every few tiles along straight wall runs, half set into the wall, for some architecture.
    const pillarSpots = [];
    for (const [x, y] of walls) {
      for (const [ox, oy] of DIRS4) {
        if (!isFloor(x + ox, y + oy) || hid(x + ox, y + oy)) continue;
        // Only on straight runs (wall continues both ways along the face).
        const ax = oy, ay = ox;
        if (isFloor(x + ax, y + ay) || isFloor(x - ax, y - ay)) continue;
        if (((x * 7 + y * 13) % 4) !== 0) continue;
        // Keep clear of torch spots (the middle of each room wall).
        if (m.rooms.some((r) => (x === r.cx && (y === r.y - 1 || y === r.y + r.h)) || (y === r.cy && (x === r.x - 1 || x === r.x + r.w)))) continue;
        pillarSpots.push([x * TILE + 1 + ox * (TILE / 2), y * TILE + 1 + oy * (TILE / 2)]);
      }
    }
    if (pillarSpots.length) {
      const pillarGeo = new THREE.BoxGeometry(0.62, 3.25, 0.62);
      const pillars = new THREE.InstancedMesh(pillarGeo, [faceMat, faceMat, capMat, capMat, faceMat, faceMat], pillarSpots.length);
      const plinth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 0.35, 0.82), capMat, pillarSpots.length * 2);
      pillarSpots.forEach(([px, pz], k) => {
        dummy.position.set(px, 1.62, pz); dummy.updateMatrix(); pillars.setMatrixAt(k, dummy.matrix);
        col.setRGB(0.85, 0.82, 0.8); pillars.setColorAt(k, col);
        dummy.position.set(px, 0.17, pz); dummy.updateMatrix(); plinth.setMatrixAt(k * 2, dummy.matrix);
        dummy.position.set(px, 3.1, pz); dummy.updateMatrix(); plinth.setMatrixAt(k * 2 + 1, dummy.matrix);
      });
      pillars.castShadow = plinth.castShadow = true;
      this.group.add(pillars, plinth);
    }

    const rubbleMat = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 1 });
    // Torches on room walls.
    const torchGeo = new THREE.ConeGeometry(0.18, 0.5, 6);
    const flameMat = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff7a1a, emissiveIntensity: 2.5 });
    for (const r of m.rooms) {
      if (r.kind === "secret") continue;
      const spots = [[r.cx, r.y - 1, 0, 1], [r.cx, r.y + r.h, 0, -1], [r.x - 1, r.cy, 1, 0], [r.x + r.w, r.cy, -1, 0]];
      for (const [tx, ty, nx, nz] of spots) {
        if (m.tiles[ty * m.w + tx] === FLOOR) continue;
        if (rng() < 0.35 && r.kind !== "boss" && r.kind !== "rest") continue;
        const p = this.tileCenter(tx, ty); p.x += nx * 1.05; p.z += nz * 1.05; p.y = 2.1;
        const flame = new THREE.Mesh(torchGeo, flameMat); flame.position.copy(p);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffa050, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
        halo.position.copy(p); halo.position.y += 0.1; halo.scale.setScalar(2.4); this.group.add(halo); this.halos.push(halo);
        const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.5, 0.12), rubbleMat); bracket.position.set(p.x, p.y - 0.4, p.z);
        this.group.add(flame, bracket);
        this.torches.push(p);
      }
    }

    // Rubble and bones for texture.
    const rubbleGeo = new THREE.DodecahedronGeometry(0.25, 0);
    for (let k = 0; k < floors.length / 25; k++) {
      const [x, y] = floors[Math.floor(rng() * floors.length)];
      const r = new THREE.Mesh(rubbleGeo, rubbleMat);
      r.position.set(x * TILE + 0.3 + rng() * 1.4, 0.05, y * TILE + 0.3 + rng() * 1.4);
      r.scale.setScalar(0.5 + rng()); r.rotation.set(rng() * 3, rng() * 3, 0);
      this.group.add(r);
    }

    // Moss, ivy, hanging strands, damp streaks, mushrooms and cobwebs on the walls.
    let density = 1;
    try { if (localStorage.getItem("ashen-depths-gfx") === "low") density = 0.55; } catch { /* ignore */ }
    this.decor = buildWallDecor(this.group, { walls, isFloor, rng: makeRng((m.seed || 7) * 7 + 3), torches: this.torches, floor: m.floor || 1, TILE, density });

    // Boss gates (raised once you enter the boss room); the challenge room gets its own set.
    if (m.gates.length) this.addBarrier("boss", m.gates, 0x330800);
    if (m.challengeGates?.length) this.addBarrier("challenge", m.challengeGates, 0x2a0840);
  }

  // Iron bars over a set of doorway tiles. Hidden under the floor until closed.
  addBarrier(name, tiles, glow) {
    const bars = new THREE.Group();
    const barMat = new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.9, roughness: 0.4, emissive: glow, emissiveIntensity: 0.6 });
    const barGeo = new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6);
    for (const g of tiles) {
      const c = this.tileCenter(g.x, g.y);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        if ((i + j) % 2) continue;
        const b = new THREE.Mesh(barGeo, barMat); b.position.set(c.x + i * 0.4, 1.6, c.z + j * 0.4); bars.add(b);
      }
    }
    bars.position.y = -3.4; bars.visible = false;
    this.group.add(bars);
    this.barriers[name] = { tiles, mesh: bars, target: -3.4 };
  }
  closeBarrier(name) {
    const b = this.barriers[name]; if (!b) return;
    for (const g of b.tiles) this.blocked.add(g.y * this.map.w + g.x);
    this.flowFrom = -1; b.mesh.visible = true; b.target = 0;
  }
  openBarrier(name) {
    const b = this.barriers[name]; if (!b) return;
    for (const g of b.tiles) this.blocked.delete(g.y * this.map.w + g.x);
    this.flowFrom = -1; b.target = -3.4;
  }
  closeGates() { this.closeBarrier("boss"); }
  openGates() { this.openBarrier("boss"); }

  // ---------- secret wall ----------
  // A slightly paler, glowing-cracked wall over the plug tiles. Blocks movement until broken.
  buildCrack(faceMat, capMat) {
    const s = this.map.crack, g = new THREE.Group();
    const crackMat = new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff5a10, emissiveIntensity: 1.6 });
    const tint = (m) => { const c = m.clone(); c.color = new THREE.Color(0xb8a898); return c; };
    const fm = tint(faceMat), cm = tint(capMat);
    for (const t of s.plug) {
      this.blocked.add(t.y * this.map.w + t.x);
      const c = this.tileCenter(t.x, t.y);
      const box = new THREE.Mesh(new THREE.BoxGeometry(TILE, 3.2, TILE), [fm, fm, cm, cm, fm, fm]);
      box.position.set(c.x, 1.6, c.z); g.add(box);
    }
    // Zigzag cracks on the face that points into the neighbour room, and across the top.
    const mid = this.tileCenter(s.plug[1].x, s.plug[1].y);
    const nx = -s.dir.x, nz = -s.dir.y; // outward normal (toward the room you're standing in)
    const side = { x: nz, z: nx };
    for (let k = 0; k < 7; k++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.75, 0.09), crackMat);
      const along = (k - 3) * 0.55;
      seg.position.set(mid.x + nx * (TILE / 2 + 0.02) + side.x * along, 0.5 + (k % 3) * 0.75, mid.z + nz * (TILE / 2 + 0.02) + side.z * along);
      seg.rotation.set(side.z * (k % 2 ? 0.6 : -0.6), 0, side.x * (k % 2 ? 0.6 : -0.6));
      g.add(seg);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.9), crackMat);
      top.position.set(mid.x + side.x * along * 1.6, 3.22, mid.z + side.z * along * 1.6);
      top.rotation.y = k * 0.9;
      g.add(top);
    }
    const light = new THREE.PointLight(0xff7a2a, 6, 7, 1.8);
    light.position.set(mid.x + nx * 1.6, 1.4, mid.z + nz * 1.6); g.add(light);
    this.group.add(g);
    this.crack = { group: g, hp: 3, light, center: mid };
  }
  // Distance from a point to the cracked wall (in world units), or Infinity if there isn't one.
  crackDist(pos) {
    if (!this.crack) return Infinity;
    let best = Infinity;
    for (const t of this.map.crack.plug) { const c = this.tileCenter(t.x, t.y); best = Math.min(best, Math.hypot(c.x - pos.x, c.z - pos.z) - TILE / 2); }
    return Math.max(0, best);
  }
  // One hit on the cracked wall. Returns "hit", "broken" or null.
  hitCrack() {
    if (!this.crack) return null;
    this.crack.hp--;
    if (this.crack.hp > 0) { this.crack.light.intensity += 6; return "hit"; }
    for (const t of this.map.crack.plug) this.blocked.delete(t.y * this.map.w + t.x);
    disposeObject(this.crack.group); this.crack = null;
    this.crackOpen = true; this.crackGroup.visible = true; this.flowFrom = -1;
    return "broken";
  }

  addTeleporter(pos, active) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.25, 24), new THREE.MeshStandardMaterial({ color: 0x2a2638, roughness: 0.6 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 8, 32), new THREE.MeshStandardMaterial({ color: 0x7a5cff, emissive: 0x6a4aff, emissiveIntensity: 2 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; g.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 5, 24, 1, true), new THREE.MeshBasicMaterial({ color: 0x9a7cff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 2.6; g.add(beam);
    g.position.copy(pos);
    this.group.add(g);
    this.teleporter = { group: g, ring, beam, pos: pos.clone(), active };
    this.setTeleporterActive(active);
  }
  setTeleporterActive(on) {
    if (!this.teleporter) return;
    this.teleporter.active = on;
    this.teleporter.beam.visible = on;
    this.teleporter.ring.material.emissiveIntensity = on ? 2.4 : 0.15;
  }

  addBonfire(pos) {
    const g = new THREE.Group();
    const logMat = new THREE.MeshStandardMaterial({ color: 0x3a2618 });
    for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 6), logMat); l.rotation.set(Math.PI / 2, 0, (i * Math.PI) / 4); l.position.y = 0.15; g.add(l); }
    const flames = [];
    for (let i = 0; i < 3; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.4 - i * 0.1, 1.2 - i * 0.2, 7), new THREE.MeshStandardMaterial({ color: [0xff5a1a, 0xff9a2a, 0xffe07a][i], emissive: [0xff3a00, 0xff7a10, 0xffc040][i], emissiveIntensity: 2.2, transparent: true, opacity: 0.9 }));
      f.position.y = 0.6; g.add(f); flames.push(f);
    }
    const sword = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.6, 0.16), new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.8, roughness: 0.4 }));
    sword.position.set(0, 0.9, 0); sword.rotation.z = 0.12; g.add(sword);
    const light = new THREE.PointLight(0xff8a3a, 30, 18, 1.6); light.position.y = 1.4; g.add(light);
    g.position.copy(pos);
    this.group.add(g);
    this.bonfire = { group: g, flames, light, pos: pos.clone() };
  }

  update(dt, time) {
    this.halos.forEach((h, i) => { h.scale.setScalar(2.3 + Math.sin(time * 9 + i * 1.7) * 0.18 + Math.sin(time * 23 + i) * 0.08); });
    for (const b of Object.values(this.barriers)) {
      if (!b.mesh.visible) continue;
      const y = b.mesh.position.y;
      b.mesh.position.y += (b.target - y) * Math.min(1, dt * 8);
      if (b.target < -3 && y < -3.3) b.mesh.visible = false;
    }
    if (this.teleporter) {
      this.teleporter.ring.rotation.z += dt * 1.5;
      this.teleporter.beam.material.opacity = 0.16 + Math.sin(time * 3) * 0.06;
    }
    if (this.bonfire) {
      this.bonfire.flames.forEach((f, i) => { f.scale.y = 1 + Math.sin(time * (9 + i * 3)) * 0.15; f.rotation.y += dt * (1 + i); });
      this.bonfire.light.intensity = 26 + Math.sin(time * 13) * 4 + Math.sin(time * 7.3) * 3;
    }
  }

  dispose() { disposeObject(this.group); }
}

const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIRS8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
