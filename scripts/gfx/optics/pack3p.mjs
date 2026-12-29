// Attachments seen on the other soldiers: <raw.glb> (build.py) -> public/assets/weapons/attach3p.glb, a few hundred triangles each.
// One mesh per node (<id>_body, _foot, _neck, _lens, _legs; no _eye), material colours and occlusion baked in the vertices,
// extras.shell = [first, count] of the triangle corners that take the camouflage.   usage: node pack3p.mjs <raw.glb> <out.glb>
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, transformMesh, quantize } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, out] = process.argv.slice(2), D = await io.read(src), SHELL = new Set(['anod', 'tan', 'green']), BUDGET = { body: 620, legs: 420, foot: 90, neck: 40, lens: 24 };
const N = new Document(), buf = N.createBuffer(), scene = N.createScene(), mat = N.createMaterial('attach').setRoughnessFactor(0.6).setMetallicFactor(0.35); let all = 0;
for (const n of D.getRoot().listNodes()) if (/_eye$/.test(n.getName())) { n.getMesh().dispose(); n.dispose(); }
const tris = m => m.listPrimitives().reduce((a, p) => a + (p.getIndices() || p.getAttribute('POSITION')).getCount() / 3, 0);
for (const n of D.getRoot().listNodes()) { const m = n.getMesh(); if (m) for (const p of m.listPrimitives()) for (const s of p.listSemantics()) if (!['POSITION', 'NORMAL', 'COLOR_0'].includes(s)) p.setAttribute(s, null); }
await D.transform(weld());
for (const n of D.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m) continue; transformMesh(m, n.getMatrix());
  const P = [], Q = [], C = [], I = [], want = BUDGET[n.getName().split('_')[1]], before = tris(m); let shell = [0, 0];
  const prims = m.listPrimitives().sort((a, b) => SHELL.has(b.getMaterial().getName()) - SHELL.has(a.getMaterial().getName()));
  for (const p of prims) {
    const pos = Float32Array.from(p.getAttribute('POSITION').getArray()), idx = Uint32Array.from(p.getIndices().getArray()), share = Math.max(8, Math.round(want * idx.length / 3 / before)) * 3;
    // welded by position first: the hard edges and the occlusion would hold every vertex in place
    const seen = new Map(), to = new Uint32Array(pos.length / 3); for (let i = 0; i < to.length; i++) { const k = [0, 1, 2].map(j => Math.round(pos[i * 3 + j] * 1e5)).join(); if (!seen.has(k)) seen.set(k, i); to[i] = seen.get(k); }
    let [few] = MeshoptSimplifier.simplify(idx.map(i => to[i]), pos, 3, share, 0.05, ['Prune']);
    if (few.length > share * 1.6) [few] = MeshoptSimplifier.simplifySloppy(few, pos, 3, null, share, 0.08);
    const col = p.getMaterial().getBaseColorFactor(), ao = p.getAttribute('COLOR_0'), e = [], glass = p.getMaterial().getName() === 'glass';
    // flat faces: normals of the triangles, softened where they are close
    const face = [], at = new Map(); for (let t = 0; t < few.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(j => pos[few[t + k] * 3 + j])), u = b.map((v, j) => v - a[j]), w = c.map((v, j) => v - a[j]); face.push([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]); for (let k = 0; k < 3; k++) (at.get(few[t + k]) || at.set(few[t + k], []).get(few[t + k])).push(t / 3); }
    const len = v => Math.hypot(...v) || 1e-12, start = P.length / 3;
    for (let t = 0; t < few.length; t += 3) for (let k = 0; k < 3; k++) { const v = few[t + k], f = face[t / 3], s = [0, 0, 0]; for (const o of at.get(v)) { const g = face[o]; if ((g[0] * f[0] + g[1] * f[1] + g[2] * f[2]) / len(g) / len(f) > 0.7) for (let j = 0; j < 3; j++) s[j] += g[j]; }
      const l = len(s), o = ao ? ao.getElement(v, e)[0] : 1; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); Q.push(s[0] / l, s[1] / l, s[2] / l); for (let j = 0; j < 3; j++) C.push(glass ? [0.02, 0.035, 0.06][j] : col[j] * (0.35 + 0.65 * o)); I.push(P.length / 3 - 1); }
    if (SHELL.has(p.getMaterial().getName())) shell = [0, P.length / 3];
  }
  const acc = (a, type) => N.createAccessor().setType(type).setArray(a).setBuffer(buf); all += I.length / 3;
  const prim = N.createPrimitive().setAttribute('POSITION', acc(new Float32Array(P), 'VEC3')).setAttribute('NORMAL', acc(new Float32Array(Q), 'VEC3')).setAttribute('COLOR_0', acc(new Float32Array(C), 'VEC3')).setMaterial(mat);
  scene.addChild(N.createNode(n.getName()).setMesh(N.createMesh(n.getName()).addPrimitive(prim)).setExtras({ shell })); console.log(n.getName(), before, '->', I.length / 3);
}
// (no meshopt(): it reorders the triangles, and `shell` counts corners)
await N.transform(weld(), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
await io.write(out, N); console.log('total', all);
