import * as THREE from "three";

// Small static objects placed in rooms: shrines and lore scrolls.

export function makeShrine(color) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.3, 8), stone); base.position.y = 0.15; g.add(base);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.4, 6), stone); pillar.position.y = 1.0; g.add(pillar);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.3, 0.22, 10), stone); bowl.position.y = 1.8; g.add(bowl);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 }));
  orb.position.y = 2.15; g.add(orb);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.4, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  g.userData = { orb, ring };
  return g;
}

export function dimShrine(g) {
  g.userData.orb.material.emissiveIntensity = 0.15;
  g.userData.orb.material.color.set(0x3a3434);
  g.userData.ring.visible = false;
}

export function makeScroll() {
  const g = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 10), new THREE.MeshStandardMaterial({ color: 0xe8d8b0, emissive: 0xffd890, emissiveIntensity: 0.6 }));
  paper.rotation.z = Math.PI / 2; paper.position.y = 0.9; g.add(paper);
  for (const s of [-1, 1]) {
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: 0x6a4426 }));
    knob.position.set(s * 0.34, 0.9, 0); g.add(knob);
  }
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.y = 0.9; g.add(halo);
  g.userData = { paper };
  return g;
}
