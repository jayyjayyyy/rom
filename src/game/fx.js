import * as THREE from "three";
import { share, disposeObject } from "./dispose.js";

// Short-lived visual effects: slash arcs, shockwaves, warning circles, sparks, embers.
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.projGeo = share(new THREE.SphereGeometry(1, 12, 10));
    this.embers = this.makeEmbers();
  }

  add(mesh, life, update) { this.scene.add(mesh); this.items.push({ mesh, life, max: life, update }); return mesh; }

  arc(pos, angle, range, arcDeg, color, y = 0.9, life = 0.18, opacity = 0.55) {
    const arc = THREE.MathUtils.degToRad(Math.min(arcDeg, 359.9));
    const key = `${range}|${arcDeg}`;
    this.arcGeos ||= new Map();
    if (!this.arcGeos.has(key)) this.arcGeos.set(key, share(new THREE.RingGeometry(range * 0.35, range, 48, 1, -arc / 2, arc)));
    const geo = this.arcGeos.get(key);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = angle; // angle measured from +x toward +z
    m.position.set(pos.x, y, pos.z);
    this.add(m, life, (it, k) => { m.material.opacity = opacity * k; m.scale.setScalar(1 + (1 - k) * 0.15); });
  }

  // A crescent stood up in front of the swing, tilted toward the overhead camera.
  // A soft ribbon (not a low-segment ring) so the edge doesn't stair-step.
  slash(pos, yaw, range, color, big = false) {
    const arc = big ? Math.PI * 0.98 : Math.PI * 0.72;
    const segs = 42;
    const N = segs + 1;
    const mid = range * (big ? 0.64 : 0.6);
    const thick = range * (big ? 0.4 : 0.28);
    const posA = new Float32Array(N * 6);
    const uvA = new Float32Array(N * 4);
    const idx = [];
    for (let i = 0; i < N; i++) {
      const t = i / segs;
      const a = -arc / 2 + arc * t;
      const c = Math.cos(a), s = Math.sin(a);
      const half = thick * Math.pow(Math.sin(Math.PI * t), 0.85);
      const o = i * 6;
      posA[o] = c * (mid - half); posA[o + 1] = s * (mid - half); posA[o + 2] = 0;
      posA[o + 3] = c * (mid + half); posA[o + 4] = s * (mid + half); posA[o + 5] = 0;
      uvA[i * 4] = t; uvA[i * 4 + 1] = 0;
      uvA[i * 4 + 2] = t; uvA[i * 4 + 3] = 1;
      if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(posA, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvA, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      color, map: this.bandMap(), transparent: true, opacity: 0.95, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, premultipliedAlpha: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, big ? 1.25 : 1.05, pos.z);
    m.rotation.order = "YXZ";
    m.rotation.y = yaw;
    m.rotation.x = -0.95;
    this.add(m, big ? 0.24 : 0.18, (it, k) => { mat.opacity = 0.95 * k; m.scale.setScalar(1 + (1 - k) * 0.12); });
  }

  // Bright disc where a blow lands, plus a white core. One shared disc, a material each.
  impact(pos, color, big = false) {
    this._impactGeo ||= share(new THREE.CircleGeometry(1, 28));
    const burst = (c, size, life) => {
      const mat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
      const m = new THREE.Mesh(this._impactGeo, mat);
      m.position.set(pos.x, 1.15, pos.z);
      m.rotation.x = -1.05;
      this.add(m, life, (it, k) => { m.scale.setScalar(size * (0.3 + (1 - k) * 1.2)); mat.opacity = k; });
    };
    burst(0xfff6ea, big ? 0.72 : 0.48, 0.09);
    burst(color, big ? 1.05 : 0.72, 0.14);
  }

  // Short ribbon behind each of this avatar's own weapons. A handful of segments, no lights.
  weaponTrail(avatar, color, life, width = 0.11) {
    const sockets = [];
    avatar.body?.traverse((o) => { if (o.userData?.trail) sockets.push(o); });
    if (!sockets.length) {
      const hand = avatar.body?.getObjectByName("RightHand") || avatar.body?.getObjectByName("RightForeArm");
      if (hand) sockets.push(hand);
    }
    for (const node of sockets.slice(0, 2)) this._ribbon(node, color, life, width);
  }

  _ribbon(node, color, life, width) {
    const MAX = 12;
    const SUB = 3;
    const N = (MAX - 1) * SUB + 1;
    const hist = [];
    const curve = Array.from({ length: N }, () => new THREE.Vector3());
    const pos = new Float32Array(N * 6);
    const uv = new Float32Array(N * 4);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({
      color, map: this.streakMap(), transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, premultipliedAlpha: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    const tip = new THREE.Vector3();
    const view = new THREE.Vector3(0, 0.82, 0.55).normalize();
    const side = new THREE.Vector3();
    const prevSide = new THREE.Vector3(1, 0, 0);
    this.add(mesh, life, (it, k) => {
      const len = node.userData.tip || (node.userData.trail ? 0.85 : 0.15);
      tip.set(0, len, 0);
      if (!node.parent) return;
      node.updateWorldMatrix(true, false);
      node.localToWorld(tip);
      const last = hist[hist.length - 1];
      if (!last) hist.push(tip.clone());
      else {
        const d = last.distanceTo(tip);
        if (d > 1.5) hist.length = 0;
        if (!hist.length || d > 0.035) hist.push(tip.clone());
        else last.copy(tip);
        if (hist.length > MAX) hist.shift();
      }
      const n = fillRibbon(hist, curve);
      if (n < 2) { mesh.visible = false; return; }
      mesh.visible = true;
      prevSide.set(0, 1, 0);
      for (let i = 0; i < N; i++) {
        const p = curve[Math.min(i, n - 1)];
        const q = curve[Math.min(Math.min(i, n - 1) + 1, n - 1)];
        const r = curve[Math.max(0, Math.min(i, n - 1) - 1)];
        const tx = q.x - r.x, ty = q.y - r.y, tz = q.z - r.z;
        side.set(ty * view.z - tz * view.y, tz * view.x - tx * view.z, tx * view.y - ty * view.x);
        if (side.lengthSq() < 1e-8) side.copy(prevSide);
        else side.normalize();
        if (side.dot(prevSide) < 0) side.negate();
        side.lerp(prevSide, 0.45).normalize();
        prevSide.copy(side);
        const t = (n < 2 ? 1 : Math.min(i, n - 1) / (n - 1));
        const w = width * (0.2 + 0.8 * t) * (i < n ? 1 : 0);
        const o = i * 6;
        pos[o] = p.x + side.x * w; pos[o + 1] = p.y + side.y * w; pos[o + 2] = p.z + side.z * w;
        pos[o + 3] = p.x - side.x * w; pos[o + 4] = p.y - side.y * w; pos[o + 5] = p.z - side.z * w;
        uv[i * 4] = t; uv[i * 4 + 1] = 0.02;
        uv[i * 4 + 2] = t; uv[i * 4 + 3] = 0.98;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;
      mat.opacity = Math.min(1, k * 1.5);
    });
  }

  ring(pos, radius, color, life = 0.35) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.12, pos.z);
    this.add(m, life, (it, k) => { m.scale.setScalar(radius * (0.3 + 0.7 * (1 - k))); m.material.opacity = 0.8 * k; });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(pos.x, 0.1, pos.z); disc.scale.setScalar(radius);
    this.add(disc, life, (it, k) => { disc.material.opacity = 0.35 * k; });
  }

  // Arcane ward: rings and a shell that follow the caster until the buff ends.
  wardAura(target, life, color = 0xa98bff) {
    const g = new THREE.Group();
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const foot = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.15, 40), mat(color, 0.85));
    foot.rotation.x = -Math.PI / 2; foot.position.y = 0.12;
    const outer = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.42, 40), mat(0xe7dcff, 0.5));
    outer.rotation.x = -Math.PI / 2; outer.position.y = 0.14;
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.85, 20, 14), mat(color, 0.22));
    shell.position.y = 1.05;
    g.add(foot, outer, shell);
    this.add(g, life, (it, k) => {
      const p = target.pos;
      if (!p) return;
      g.position.set(p.x, 0, p.z);
      const pulse = 1 + Math.sin((it.max - it.life) * 7) * 0.07;
      foot.scale.setScalar(1.15 * pulse);
      outer.scale.setScalar(1.35 / pulse);
      outer.rotation.z += 0.02;
      shell.scale.setScalar(1 + Math.sin((it.max - it.life) * 5) * 0.05);
      const fade = Math.min(1, k * 5);
      foot.material.opacity = 0.75 * fade;
      outer.material.opacity = 0.42 * fade;
      shell.material.opacity = 0.22 * fade;
    });
  }

  // Burning ground left by a meteor crater.
  scorch(pos, radius, color, life) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(pos.x, 0.08, pos.z); disc.scale.setScalar(radius);
    this.add(disc, life, (it, k) => { disc.material.opacity = 0.38 * k; });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 36), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(pos.x, 0.1, pos.z); ring.scale.setScalar(radius);
    this.add(ring, life, (it, k) => { ring.material.opacity = 0.65 * k; });
  }

  // Red (or colored) warning circle that fills up until the hit lands.
  telegraph(pos, radius, duration, color = 0xff3020) {
    const g = new THREE.Group();
    const edge = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.28, depthWrite: false }));
    edge.rotation.x = fill.rotation.x = -Math.PI / 2;
    g.add(edge, fill); g.position.set(pos.x, 0.06, pos.z); g.scale.setScalar(radius);
    this.add(g, duration, (it, k) => { fill.scale.setScalar(1 - k); });
    return g;
  }

  // Cone-shaped warning (dragon breath). angle uses the same convention as arc().
  coneTelegraph(pos, angle, range, arcDeg, duration, color = 0xff5a1a) {
    const arc = THREE.MathUtils.degToRad(arcDeg);
    const m = new THREE.Mesh(new THREE.RingGeometry(0.5, range, 28, 1, -arc / 2, arc), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = angle; m.position.set(pos.x, 0.07, pos.z);
    this.add(m, duration, (it, k) => { m.material.opacity = 0.18 + 0.3 * (1 - k); });
    return m;
  }

  // Warning strip for charges: from pos along (dx, dz).
  lineTelegraph(pos, dx, dz, length, width, duration, color = 0xff3020) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(width, length), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
    const g = new THREE.Group(); g.add(m);
    m.rotation.set(-Math.PI / 2, 0, 0); m.position.z = length / 2;
    g.rotation.y = Math.atan2(dx, dz);
    g.position.set(pos.x, 0.07, pos.z);
    this.add(g, duration, (it, k) => { m.material.opacity = 0.2 + 0.25 * (1 - k); });
    return g;
  }

  sparks(pos, color, n = 8, speed = 6) {
    const map = this.softMap();
    for (let i = 0; i < n; i++) {
      const mat = new THREE.SpriteMaterial({
        map, color, transparent: true, depthWrite: false,
        blending: THREE.AdditiveBlending, premultipliedAlpha: false,
      });
      const s = new THREE.Sprite(mat);
      const sz = 0.16 + Math.random() * 0.22;
      s.scale.setScalar(sz);
      s.position.set(pos.x, (pos.y || 1) + Math.random() * 0.4, pos.z);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.add(s, 0.32 + Math.random() * 0.2, (it, k, dt) => {
        v.y -= 16 * dt;
        s.position.addScaledVector(v, dt);
        s.scale.setScalar(sz * (0.45 + 0.55 * k));
        mat.opacity = k;
      });
    }
  }

  // Soft round sprite. Shared, so disposing a spark does not throw the texture away.
  softMap() {
    if (this._soft) return this._soft;
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.22, "rgba(255,255,255,0.9)");
    grd.addColorStop(0.5, "rgba(255,255,255,0.28)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return (this._soft = this._tex(c));
  }

  // Bright at the head, gone at the tail, feathered across the width.
  streakMap() {
    if (this._streak) return this._streak;
    return (this._streak = this._tex(this._alphaCanvas(128, 32, (u, v) => Math.pow(u, 0.55) * Math.pow(Math.sin(v * Math.PI), 1.15))));
  }

  // Feathered on every side, for the standing slash crescent.
  bandMap() {
    if (this._band) return this._band;
    return (this._band = this._tex(this._alphaCanvas(128, 32, (u, v) => Math.pow(Math.sin(u * Math.PI), 0.75) * Math.pow(Math.sin(v * Math.PI), 1.2))));
  }

  _alphaCanvas(w, h, alphaAt) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = h === 1 ? 0 : y / (h - 1);
      for (let x = 0; x < w; x++) {
        const u = w === 1 ? 0 : x / (w - 1);
        const a = Math.max(0, Math.min(255, Math.round(255 * alphaAt(u, v))));
        const i = (y * w + x) * 4;
        img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
        img.data[i + 3] = a;
      }
    }
    g.putImageData(img, 0, 0);
    return c;
  }

  _tex(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.NoColorSpace;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return share(tex);
  }

  beam(from, to, color) {
    const pts = [new THREE.Vector3(from.x, 1, from.z), new THREE.Vector3(to.x, 1, to.z)];
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true }));
    this.add(l, 0.15, (it, k) => { l.material.opacity = k; });
  }

  // Forked lightning through a list of points (caster, then each enemy it jumps to).
  // Flat glowing ribbons that re-crackle every few frames, so it reads well from the overhead camera.
  lightning(points, color = 0x9ad8ff, life = 0.35) {
    const y = 1.15;
    const jag = () => {
      const path = [];
      for (let i = 0; i < points.length - 1; i++) {
        const a = points[i], b = points[i + 1], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
        const n = Math.max(2, Math.ceil(len / 0.6)), px = -dz / len, pz = dx / len;
        for (let j = i ? 1 : 0; j <= n; j++) {
          const k = j / n, off = j === 0 || j === n ? 0 : (Math.random() - 0.5) * Math.min(1.1, len * 0.18);
          path.push([a.x + dx * k + px * off, a.z + dz * k + pz * off]);
        }
      }
      return path;
    };
    const ribbon = (w, mat) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
      m.userData.w = w; m.frustumCulled = false;
      return m;
    };
    const setRibbon = (m, path) => {
      const w = m.userData.w / 2, pos = [], idx = [];
      path.forEach(([x, z], i) => {
        const [x0, z0] = path[Math.max(0, i - 1)], [x1, z1] = path[Math.min(path.length - 1, i + 1)];
        const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w;
        pos.push(x + nx, y, z + nz, x - nx, y, z - nz);
        if (i) { const v = i * 2; idx.push(v - 2, v - 1, v, v - 1, v + 1, v); }
      });
      m.geometry.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      m.geometry.setIndex(idx);
    };
    const add = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const g = new THREE.Group();
    const glow = ribbon(0.6, add(color, 0.4)), core = ribbon(0.13, add(0xe0f4ff, 0.9)), fork = ribbon(0.08, add(color, 0.8));
    g.add(glow, core, fork);
    // A flash where it strikes each enemy.
    for (const p of points.slice(1)) {
      const f = new THREE.Mesh(this.projGeo, add(color, 0.45)); f.position.set(p.x, y, p.z); f.scale.setScalar(0.42); g.add(f);
    }
    let next = 0;
    const crackle = () => {
      const path = jag();
      setRibbon(glow, path); setRibbon(core, path);
      // A short side fork off a random point.
      const [sx, sz] = path[Math.floor(Math.random() * path.length)], a = Math.random() * Math.PI * 2, l = 0.8 + Math.random() * 0.9;
      setRibbon(fork, [[sx, sz], [sx + Math.cos(a) * l * 0.5 + (Math.random() - 0.5) * 0.3, sz + Math.sin(a) * l * 0.5], [sx + Math.cos(a) * l, sz + Math.sin(a) * l]]);
    };
    crackle();
    this.add(g, life, (it, k) => {
      if (it.life < next) { next = it.life - 0.05; crackle(); }
      const flick = k * (0.65 + Math.random() * 0.35);
      glow.material.opacity = 0.4 * flick; core.material.opacity = 0.9 * flick; fork.material.opacity = 0.8 * flick;
    });
    next = life - 0.05;
  }

  projectileMesh(color, size) {
    const m = new THREE.Mesh(this.projGeo, new THREE.MeshBasicMaterial({ color }));
    m.scale.setScalar(size);
    const halo = new THREE.Mesh(this.projGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.setScalar(2.2); m.add(halo);
    this.scene.add(m);
    return m;
  }

  trapMesh(color, radius) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.3, 8), new THREE.MeshStandardMaterial({ color: 0x5a3b22 }));
    base.position.y = 0.15; g.add(base);
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 }));
    top.position.y = 0.55; g.add(top);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.scale.setScalar(radius); g.add(ring);
    this.scene.add(g);
    return g;
  }

  makeEmbers() {
    const n = 160, pos = new Float32Array(n * 3), vel = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 40; pos[i * 3 + 1] = Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * 40; vel[i] = 0.4 + Math.random() * 0.8; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xff7a2a, size: 0.12, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.scene.add(pts);
    return { pts, pos, vel, n };
  }

  update(dt, center) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.life -= dt;
      const k = Math.max(0, it.life / it.max);
      if (it.update) it.update(it, k, dt);
      if (it.life <= 0) {
        disposeObject(it.mesh);
        this.items.splice(i, 1);
      }
    }
    const e = this.embers;
    for (let i = 0; i < e.n; i++) {
      e.pos[i * 3 + 1] += e.vel[i] * dt;
      e.pos[i * 3] += Math.sin(e.pos[i * 3 + 1] * 2 + i) * dt * 0.3;
      if (e.pos[i * 3 + 1] > 6) { e.pos[i * 3 + 1] = 0; e.pos[i * 3] = center.x + (Math.random() - 0.5) * 40; e.pos[i * 3 + 2] = center.z + (Math.random() - 0.5) * 40; }
    }
    e.pts.geometry.attributes.position.needsUpdate = true;
  }

  clear() {
    for (const it of this.items) disposeObject(it.mesh);
    this.items = [];
  }
}

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Catmull-Rom through the raw weapon samples so the ribbon isn't a handful of straight cuts.
function fillRibbon(hist, out) {
  const m = hist.length;
  if (m < 2) return 0;
  if (m < 4) {
    for (let i = 0; i < m; i++) out[i].copy(hist[i]);
    return m;
  }
  const SUB = 3;
  let w = 0;
  for (let i = 0; i < m - 1 && w < out.length; i++) {
    const p0 = hist[Math.max(0, i - 1)];
    const p1 = hist[i];
    const p2 = hist[i + 1];
    const p3 = hist[Math.min(m - 1, i + 2)];
    const steps = i === m - 2 ? SUB + 1 : SUB;
    for (let s = 0; s < steps && w < out.length; s++) {
      const t = s / SUB;
      out[w++].set(
        cr(p0.x, p1.x, p2.x, p3.x, t),
        cr(p0.y, p1.y, p2.y, p3.y, t),
        cr(p0.z, p1.z, p2.z, p3.z, t),
      );
    }
  }
  return w;
}
