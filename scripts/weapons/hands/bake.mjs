// First-person hands from the soldier's own gloves: poses the hands of soldier.glb around the pistol grip (right), the
// handguard (left) and a pistol (pistol) and writes them to src/weapon/handdata.js (quantized, ~65 KB), in the frames of viewmodel.js
// addRightHand / addLeftHand.   node scripts/weapons/hands/bake.mjs soldier.glb src/weapon/handdata.js
// (needs @gltf-transform/{core,extensions}@4 meshoptimizer three)
import { writeFileSync } from 'fs'; import * as THREE from 'three';
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready; const [src, dst] = process.argv.slice(2), V = (...a) => new THREE.Vector3(...a), D = Math.PI / 180;
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }).read(src);
const node = doc.getRoot().listNodes().find(n => /^Soldier_LOD0/.test(n.getName()) && n.getMesh()), skin = node.getSkin(), prim = node.getMesh().listPrimitives().find(p => p.getMaterial().getName() === 'Soldier');
const names = skin.listJoints().map(j => j.getName().replace('DEF-', '')), ibm = skin.getInverseBindMatrices(), rest = names.map((_, i) => new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(ibm.getElement(i, [])).invert()));
const P = prim.getAttribute('POSITION'), J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), I = prim.getIndices().getArray();

// side: 'L' | 'R'; frame: finger direction and palm normal in the target frame, at = where the middle of the palm surface
// goes; curl = degrees of the 3 joints of each finger; thumb = direction of its 3 segments in the target frame
function bake({ side, F, N, at, curl, spread = 0, thumb, scale }) {
  const g = n => rest[names.indexOf(`${n}.${side}`)], wrist = g('hand'), mid = g('f_middle.01');
  const f = mid.clone().sub(wrist).normalize(), n = V(0, -1, 0).addScaledVector(f, f.y).normalize(), s = f.clone().cross(n);
  const F1 = V(...F).normalize(), N1 = V(...N), Np = N1.addScaledVector(F1, -N1.dot(F1)).normalize(), S1 = F1.clone().cross(Np);
  const R = new THREE.Matrix4().makeBasis(F1, Np, S1).multiply(new THREE.Matrix4().makeBasis(f, n, s).transpose()), Ri = R.clone().transpose();
  const pose = new Map(names.map((_, i) => [i, new THREE.Matrix4()])), about = (p, q) => new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
  const axis = f.clone().cross(n).normalize();
  ['f_index', 'f_middle', 'f_ring', 'f_pinky'].forEach((k, fi) => { const M = new THREE.Matrix4(); ['01', '02', '03'].forEach((j, i) => { const id = names.indexOf(`${k}.${j}.${side}`); if (id < 0) return;
    const q = new THREE.Quaternion().setFromAxisAngle(axis, curl[fi][i] * D); if (!i && spread) q.premultiply(new THREE.Quaternion().setFromAxisAngle(n, (fi - 1.5) * spread * D)); M.multiply(about(rest[id], q)); pose.set(id, M.clone()); }); });
  { const id = ['01', '02', '03'].map(j => names.indexOf(`thumb.${j}.${side}`)), p = id.map(i => rest[i]), end = p[2].clone().add(p[2].clone().sub(p[1])), M = new THREE.Matrix4();
    id.forEach((i, k) => { const cur = (k < 2 ? p[k + 1] : end).clone().sub(p[k]).normalize().transformDirection(M), want = V(...thumb[k]).normalize().transformDirection(Ri), q = new THREE.Quaternion().setFromUnitVectors(cur, want);
      const o = p[k].clone().applyMatrix4(M); M.premultiply(about(o, q)); pose.set(i, M.clone()); }); }
  // the glove: the loose part around the hand bone
  const par = Int32Array.from({ length: P.getCount() }, (_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, seen = new Map(), v = [];
  for (let i = 0; i < par.length; i++) { const k = P.getElement(i, v).map(x => Math.round(x * 5000)).join(); if (seen.has(k)) par[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let t = 0; t < I.length; t += 3) { par[find(I[t])] = find(I[t + 1]); par[find(I[t + 1])] = find(I[t + 2]); }
  let best = -1, bd = 9; for (let i = 0; i < par.length; i++) { const d = V(...P.getElement(i, v)).distanceTo(mid); if (d < bd) { bd = d; best = find(i); } }
  const NR = prim.getAttribute('NORMAL'), knuckles = ['f_index', 'f_middle', 'f_ring', 'f_pinky'].map(k => g(`${k}.01`)), tone = [], map = new Map(), pos = [], idx = [], j = [], w = [], weld = new Map(), c = wrist.clone().lerp(mid, 0.6);
  let palm = 0; // depth of the palm surface under the middle of the hand
  for (let i = 0; i < par.length; i++) if (find(i) === best) { const p = V(...P.getElement(i, v)), d = p.clone().sub(c); if (Math.abs(d.dot(f)) < 0.015 && Math.abs(d.dot(s)) < 0.015) palm = Math.max(palm, d.dot(n)); }
  const O = c.clone().addScaledVector(n, palm);
  for (let t = 0; t < I.length; t += 3) { if (find(I[t]) !== best) continue; const tri = [0, 1, 2].map(k => { const i = I[t + k]; if (map.has(i)) return map.get(i);
      const p = V(...P.getElement(i, v)), key = p.toArray().map(x => Math.round(x * 5000)).join(); if (weld.has(key)) { map.set(i, weld.get(key)); return weld.get(key); }
      const o = V(); J.getElement(i, j); W.getElement(i, w); for (let q = 0; q < 4; q++) if (w[q]) o.addScaledVector(p.clone().applyMatrix4(pose.get(j[q])), w[q]);
      o.sub(O).multiplyScalar(scale).applyMatrix4(R).add(V(...at)); const id = pos.length / 3; pos.push(...o.toArray());
      const nn = V(...NR.getElement(i, [])), up = nn.dot(n), kd = Math.min(...knuckles.map(k => k.distanceTo(p)));
      tone.push(Math.round(255 * Math.max(0, Math.min(1, Math.max(0.5 + up * 1.4, up < 0 ? 1.55 - kd / 0.018 : 0))))); /* dark parts of the glove: grip side, knuckle guard */ map.set(i, id); weld.set(key, id); return id; }); if (tri[0] !== tri[1] && tri[1] !== tri[2] && tri[0] !== tri[2]) idx.push(...tri); }
  const wr = wrist.clone().sub(O).multiplyScalar(scale).applyMatrix4(R).add(V(...at));
  const q = Int16Array.from(pos, x => Math.max(-32767, Math.min(32767, Math.round(x / 0.25 * 32767)))), b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
  console.log(side, pos.length / 3, 'vertices', idx.length / 3, 'triangles, wrist at', wr.toArray().map(x => x.toFixed(3)).join());
  return { p: b64(q), i: b64(Uint16Array.from(idx)), t: b64(Uint8Array.from(tone)), wrist: wr.toArray().map(x => +x.toFixed(4)) };
}
const POSE = {
  // frame of the pistol grip (viewmodel.js: grip at (0, -0.1, 0.1), tilted -0.32): palm on its right side
  right: { side: 'R', F: [-0.12, 0.05, -1], N: [-1, 0, -0.12], at: [0.0165, -0.006, 0.012], scale: 1.0, curl: [[22, 38, 22], [72, 82, 50], [74, 84, 52], [76, 84, 52]], thumb: [[-0.62, 0.55, -0.55], [-0.6, 0.15, -0.8], [-0.12, 0.02, -1]] },
  // frame of the handguard at z0 = 0: palm under it
  left: { side: 'L', F: [0.86, 0.06, -0.5], N: [0, 1, 0], at: [0.0, -0.03, 0.0], scale: 1.05, curl: [[52, 50, 30], [56, 52, 32], [58, 54, 34], [60, 54, 34]], spread: 2, thumb: [[-0.3, 0.52, -0.78], [0.12, 0.42, -0.9], [0.24, 0.16, -0.96]] },
  // left hand cupping the right one on a pistol, same frame as `right`
  pistol: { side: 'L', F: [0.18, -0.12, -1], N: [1, 0, 0.16], at: [-0.031, -0.012, 0.006], scale: 1.0, curl: [[52, 62, 30], [56, 62, 32], [58, 62, 32], [60, 62, 32]], thumb: [[0.1, 0.75, -0.65], [0.1, 0.4, -0.9], [0.05, 0.15, -1]] },
};
const out = Object.fromEntries(Object.entries(POSE).map(([k, p]) => [k, bake(p)]));
writeFileSync(dst, `// Generated by scripts/weapons/hands/bake.mjs from public/assets/soldiers/soldier.glb. Do not edit.\n// p: Int16 positions / 32767 * 0.25 m, i: Uint16 triangles, t: Uint8 dark leather amount, wrist: joint position\nexport const HANDS = ${JSON.stringify(out)};\n`);
