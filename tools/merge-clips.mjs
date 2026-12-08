// Copy animation clips from one or more GLBs into a character GLB, matching bones by name.
//
//   node tools/merge-clips.mjs --base public/models/player_knight.glb --out public/models/player_knight.glb \
//     --keep Walking,Running --add meshy/knight_anim.glb#0=Attack --add meshy/knight_anim.glb#1=Skill --retarget
//
// --base      the character to add clips to (its mesh, textures and skeleton are kept as they are)
// --out       where to write the result (can be the same file as --base)
// --keep      clips of the base to keep, by name; the rest are removed (default: keep all)
// --add       FILE#CLIP=NAME: copy CLIP (a name or an index; leave out #CLIP to copy every clip)
//             from FILE, renamed to NAME. Repeat for more clips.
// --retarget  the source comes from a different rig (e.g. a fresh Meshy rig of this character):
//             copy bone rotations only (as turns away from each rig's own rest pose), plus the
//             hips' movement scaled to this skeleton's size. Older "mixamorig:" bone names and
//             Meshy's newer ones (Hips, Spine02, neck...) are matched to each other.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";

const args = process.argv.slice(2);
const opt = { add: [] };
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--base") opt.base = args[++i];
  else if (a === "--out") opt.out = args[++i];
  else if (a === "--keep") opt.keep = args[++i].split(",").map((s) => s.trim()).filter(Boolean);
  else if (a === "--add") opt.add.push(args[++i]);
  else if (a === "--retarget") opt.retarget = true;
  else { console.error(`Unknown option ${a}`); process.exit(2); }
}
if (!opt.base || !opt.out || !opt.add.length && !opt.keep) {
  console.error("Usage: node tools/merge-clips.mjs --base IN.glb --out OUT.glb [--keep A,B] [--add FILE#CLIP=NAME]... [--retarget]");
  process.exit(2);
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(opt.base);
const root = doc.getRoot();
const buffer = root.listBuffers()[0] || doc.createBuffer();
const isHips = (n) => /hips|pelvis/i.test(n.getName());

// Free an animation and any keyframe data nothing else uses.
function dropAnimation(anim) {
  const samplers = anim.listSamplers(), channels = anim.listChannels();
  const accessors = samplers.flatMap((s) => [s.getInput(), s.getOutput()]);
  anim.dispose();
  for (const p of [...channels, ...samplers]) p.dispose();
  for (const acc of new Set(accessors)) if (acc && !acc.isDisposed() && acc.listParents().every((p) => p.propertyType === "Root")) acc.dispose();
}

// Quaternion helpers ([x, y, z, w]).
const qmul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qinv = (q) => [-q[0], -q[1], -q[2], q[3]];
// The source bone's turn away from its own rest pose, applied to the target bone's rest pose.
function turnFromRest(acc, srcRest, dstRest) {
  const a = acc.getArray(), inv = qinv(srcRest);
  for (let i = 0; i < a.length; i += 4) {
    const q = qmul(dstRest, qmul(inv, [a[i], a[i + 1], a[i + 2], a[i + 3]]));
    a[i] = q[0]; a[i + 1] = q[1]; a[i + 2] = q[2]; a[i + 3] = q[3];
  }
  acc.setArray(a);
  return acc;
}

if (opt.keep) {
  for (const anim of root.listAnimations()) if (!opt.keep.includes(anim.getName())) { console.log(`- removed clip ${anim.getName()}`); dropAnimation(anim); }
}

// Bone names: drop "mixamorig:" and line up Meshy's spine/neck names with Mixamo's.
const ALIAS = { spine02: "spine", spine01: "spine1", spine: "spine2", head_end: "headtop_end" };
const canon = (name) => { const n = name.replace(/^mixamorig[:_]?/i, "").toLowerCase(); return n; };
const nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
const canonNodes = new Map(root.listNodes().map((n) => [canon(n.getName()), n]));
const findTarget = (srcName, meshyNames) => nodes.get(srcName) || (opt.retarget && canonNodes.get(meshyNames ? ALIAS[canon(srcName)] ?? canon(srcName) : canon(srcName)));
const sources = new Map();

for (const spec of opt.add) {
  const m = spec.match(/^(.*?)(?:#([^=]*))?(?:=(.+))?$/);
  const [, file, which, rename] = m;
  if (!sources.has(file)) sources.set(file, await io.read(file));
  const src = sources.get(file);
  const anims = src.getRoot().listAnimations();
  const picked = which === undefined || which === "" ? anims
    : /^\d+$/.test(which) ? [anims[+which]] : anims.filter((a) => a.getName() === which);
  if (!picked.length || !picked[0]) { console.error(`No clip "${which}" in ${file}. Clips: ${anims.map((a, i) => `${i}:${a.getName()}`).join(", ")}`); process.exit(1); }
  if (rename && picked.length > 1) { console.error(`Can't rename ${picked.length} clips to one name; pick one with #CLIP`); process.exit(1); }

  // How much bigger this skeleton is than the source one (for the hips' movement when retargeting).
  const srcHips = src.getRoot().listNodes().find(isHips), baseHips = root.listNodes().find(isHips);
  const restY = (n) => Math.abs(n?.getTranslation()[1] || 0);
  const scale = opt.retarget && restY(srcHips) > 1e-6 && restY(baseHips) > 1e-6 ? restY(baseHips) / restY(srcHips) : 1;

  for (const anim of picked) {
    const name = rename || anim.getName();
    for (const old of root.listAnimations()) if (old.getName() === name) { console.log(`- replaced clip ${name}`); dropAnimation(old); }
    const out = doc.createAnimation(name);
    const copied = new Map();
    // `remap` turns a source hips position into this skeleton's: same offset from the rest pose, scaled.
    const copy = (acc, remap = null) => {
      if (!remap && copied.has(acc)) return copied.get(acc);
      const arr = acc.getArray().slice();
      if (remap) for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) arr[i + k] = remap.to[k] + (arr[i + k] - remap.from[k]) * scale;
      const c = doc.createAccessor(acc.getName()).setType(acc.getType()).setArray(arr).setNormalized(acc.getNormalized()).setBuffer(buffer);
      if (!remap) copied.set(acc, c);
      return c;
    };
    let used = 0, missing = new Set(), skipped = 0;
    // Meshy's newer rigs name the lowest spine bone Spine02; Mixamo-style rigs name it Spine.
    const meshyNames = src.getRoot().listNodes().some((n) => n.getName() === "Spine02") && !nodes.has("Spine02");
    for (const ch of anim.listChannels()) {
      const srcNode = ch.getTargetNode(), path = ch.getTargetPath();
      if (!srcNode) continue;
      const target = findTarget(srcNode.getName(), meshyNames);
      if (!target) { missing.add(srcNode.getName()); continue; }
      const hips = isHips(srcNode);
      if (opt.retarget && path !== "rotation" && !(path === "translation" && hips)) { skipped++; continue; }
      const s = ch.getSampler();
      let output = copy(s.getOutput(), opt.retarget && path === "translation" && hips ? { from: srcNode.getTranslation(), to: target.getTranslation() } : null);
      if (opt.retarget && path === "rotation") output = turnFromRest(output, srcNode.getRotation(), target.getRotation());
      const sampler = doc.createAnimationSampler()
        .setInput(copy(s.getInput()))
        .setOutput(output)
        .setInterpolation(s.getInterpolation());
      out.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(target).setTargetPath(path).setSampler(sampler));
      used++;
    }
    const dur = Math.max(0, ...out.listSamplers().map((s) => s.getInput().getMax([])[0] ?? 0));
    console.log(`+ ${name} (${dur.toFixed(2)}s) from ${file}: ${used} tracks` +
      (skipped ? `, ${skipped} position/scale tracks left out` : "") +
      (missing.size ? `, ${missing.size} bones not in this skeleton (${[...missing].slice(0, 5).join(", ")}${missing.size > 5 ? "…" : ""})` : "") +
      (scale !== 1 ? `, hips movement x${scale.toFixed(3)}` : ""));
    if (!used) { console.error(`  No bones matched: is ${file} rigged with the same bone names?`); process.exit(1); }
  }
}

await io.write(opt.out, doc);
console.log(`Wrote ${opt.out}: ${root.listAnimations().map((a) => a.getName()).join(", ")}`);
