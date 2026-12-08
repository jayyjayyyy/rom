import * as THREE from "three";
import { Avatar } from "../game/models.js";
import { textures } from "../game/textures.js";

// Small turning 3D view of one hero, used on the hero select screen.
// One renderer is reused for the whole session (phones only allow a few WebGL contexts).
export class HeroPreview {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "hero-preview";
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xd8c8b8, 0x2a1e18, 1.8));
    const key = new THREE.DirectionalLight(0xffe0c0, 2.4); key.position.set(2, 4, 4); this.scene.add(key);
    const rim = new THREE.PointLight(0xff7a2a, 30, 10, 1.4); rim.position.set(-2, 2.5, -2); this.scene.add(rim);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.12, 40), new THREE.MeshStandardMaterial({ map: textures().floor.map, normalMap: textures().floor.normalMap, color: 0x8a827a, roughness: 0.9 }));
    disc.position.y = -0.06; this.scene.add(disc);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
    this.clock = new THREE.Clock();
    this.spin = 0.4; this.drag = null;
    this.canvas.addEventListener("pointerdown", (e) => { this.drag = e.clientX; this.canvas.setPointerCapture(e.pointerId); });
    this.canvas.addEventListener("pointermove", (e) => { if (this.drag !== null) { this.spin += (e.clientX - this.drag) * 0.012; this.drag = e.clientX; this.lastDrag = performance.now(); } });
    const up = () => { this.drag = null; };
    this.canvas.addEventListener("pointerup", up); this.canvas.addEventListener("pointercancel", up);
  }

  // Put the canvas into `host` and show a hero.
  show(host, classId) {
    host.appendChild(this.canvas);
    if (this.classId !== classId) {
      this.avatar?.dispose();
      this.avatar = new Avatar(`player_${classId}`, 1.85);
      this.scene.add(this.avatar.root);
      this.classId = classId;
      this.attackT = 1.2;
    }
    const h = this.avatar.height;
    this.camera.position.set(0, h * 0.62, h * 2.15);
    this.camera.lookAt(0, h * 0.5, 0);
    if (!this.running) { this.running = true; this.clock.getDelta(); this.loop(); }
  }

  loop() {
    if (!this.canvas.isConnected) { this.running = false; return; } // screen closed
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w && h && (this.canvas.width !== Math.round(w * this.renderer.getPixelRatio()) || this.canvas.height !== Math.round(h * this.renderer.getPixelRatio()))) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    }
    if (this.drag === null && performance.now() - (this.lastDrag || 0) > 1500) this.spin += dt * 0.5;
    this.avatar.root.rotation.y = this.spin;
    // Show off the basic attack and the big move in turn.
    if ((this.attackT -= dt) <= 0) { this.avatar.attack((this.shown = !this.shown) ? "attack" : "skill", 0.35); this.attackT = 2.6; }
    this.avatar.update(dt, false);
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(() => this.loop());
  }
}
