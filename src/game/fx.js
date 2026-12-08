import * as THREE from "three";
import { share, disposeObject } from "./dispose.js";

// Short-lived visual effects: slash arcs, shockwaves, warning circles, sparks, embers.
export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.sparkGeo = share(new THREE.BoxGeometry(0.12, 0.12, 0.12));
    this.projGeo = share(new THREE.SphereGeometry(1, 10, 8));
    this.embers = this.makeEmbers();
  }

  add(mesh, life, update) { this.scene.add(mesh); this.items.push({ mesh, life, max: life, update }); return mesh; }

  arc(pos, angle, range, arcDeg, color, y = 0.9, life = 0.18, opacity = 0.55) {
    const arc = THREE.MathUtils.degToRad(Math.min(arcDeg, 359.9));
    const key = `${range}|${arcDeg}`;
    this.arcGeos ||= new Map();
    if (!this.arcGeos.has(key)) this.arcGeos.set(key, share(new THREE.RingGeometry(range * 0.35, range, 24, 1, -arc / 2, arc)));
    const geo = this.arcGeos.get(key);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = angle; // angle measured from +x toward +z
    m.position.set(pos.x, y, pos.z);
    this.add(m, life, (it, k) => { m.material.opacity = opacity * k; m.scale.setScalar(1 + (1 - k) * 0.15); });
  }

  // A crescent stood up in front of the swing, tilted toward the overhead camera.
  slash(pos, yaw, range, color, big = false) {
    const arc = big ? Math.PI * 0.9 : Math.PI * 0.65;
    const geo = new THREE.RingGeometry(range * (big ? 0.18 : 0.26), range * (big ? 1.08 : 0.92), 16, 1, -arc / 2, arc);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(pos.x, big ? 1.3 : 1.05, pos.z);
    m.rotation.order = "YXZ";
    m.rotation.y = yaw;
    m.rotation.x = -0.95;
    this.add(m, big ? 0.22 : 0.16, (it, k) => { mat.opacity = 0.72 * k; m.scale.setScalar(1 + (1 - k) * 0.2); });
  }

  // Bright disc where a blow lands, plus a white core. One shared disc, a material each.
  impact(pos, color, big = false) {
    this._impactGeo ||= share(new THREE.CircleGeometry(1, 16));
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
    const N = 7;
    const pos = new Float32Array(N * 6);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const idx = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    const hist = Array.from({ length: N }, () => new THREE.Vector3());
    let count = 0;
    const tip = new THREE.Vector3();
    this.add(mesh, life, (it, k) => {
      const len = node.userData.tip || (node.userData.trail ? 0.85 : 0.15);
      tip.set(0, len, 0);
      node.updateWorldMatrix(true, false);
      node.localToWorld(tip);
      hist[count % N].copy(tip);
      count++;
      const n = Math.min(count, N);
      for (let i = 0; i < N; i++) {
        const p = i < n ? hist[(count - n + i + N) % N] : tip;
        const prev = i < n ? hist[(count - n + Math.max(0, i - 1) + N) % N] : p;
        let dx = p.x - prev.x, dz = p.z - prev.z;
        const l = Math.hypot(dx, dz) || 1;
        dx /= l; dz /= l;
        const w = width * (0.3 + 0.7 * (i / (N - 1))) * (i < n ? 1 : 0);
        const o = i * 6;
        pos[o] = p.x - dz * w; pos[o + 1] = p.y; pos[o + 2] = p.z + dx * w;
        pos[o + 3] = p.x + dz * w; pos[o + 4] = p.y + width * 0.25; pos[o + 5] = p.z - dx * w;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.88 * Math.min(1, k * 1.5);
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
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true });
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(this.sparkGeo, mat);
      s.position.set(pos.x, (pos.y || 1) + Math.random() * 0.5, pos.z);
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.2, Math.random() - 0.5).normalize().multiplyScalar(speed * (0.4 + Math.random() * 0.6));
      this.add(s, 0.45, (it, k, dt) => { v.y -= 18 * dt; s.position.addScaledVector(v, dt); s.scale.setScalar(k); mat.opacity = k; });
    }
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
