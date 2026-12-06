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

  arc(pos, angle, range, arcDeg, color) {
    const arc = THREE.MathUtils.degToRad(Math.min(arcDeg, 359.9));
    const key = `${range}|${arcDeg}`;
    this.arcGeos ||= new Map();
    if (!this.arcGeos.has(key)) this.arcGeos.set(key, share(new THREE.RingGeometry(range * 0.35, range, 24, 1, -arc / 2, arc)));
    const geo = this.arcGeos.get(key);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = angle; // angle measured from +x toward +z
    m.position.set(pos.x, 0.9, pos.z);
    this.add(m, 0.18, (it, k) => { m.material.opacity = 0.55 * k; m.scale.setScalar(1 + (1 - k) * 0.15); });
  }

  ring(pos, radius, color, life = 0.35) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.12, pos.z);
    this.add(m, life, (it, k) => { m.scale.setScalar(radius * (0.3 + 0.7 * (1 - k))); m.material.opacity = 0.8 * k; });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; disc.position.set(pos.x, 0.1, pos.z); disc.scale.setScalar(radius);
    this.add(disc, life, (it, k) => { disc.material.opacity = 0.35 * k; });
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
