// Frees GPU memory for meshes that are thrown away (enemies, projectiles, old floors).
// Geometries, materials and textures used by many objects are marked shared and kept.
export const SHARED = new WeakSet();

export function share(...things) { for (const t of things) if (t) SHARED.add(t); return things[0]; }

export function disposeObject(root) {
  if (!root) return;
  root.removeFromParent();
  root.traverse((n) => {
    if (n.geometry && !SHARED.has(n.geometry)) n.geometry.dispose();
    const mats = n.material ? (Array.isArray(n.material) ? n.material : [n.material]) : [];
    for (const m of mats) if (!SHARED.has(m)) m.dispose();
  });
}
