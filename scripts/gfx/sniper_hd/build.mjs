// SR-8 (sniper) HD model: Poly Haven "Bolt Action Rifle 7.62" (CC0) -> public/assets/weapons/sniper.glb
// usage: node build.mjs <bolt_action_rifle_7_62_2k.gltf> <out.glb>
//   needs: npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer sharp
// - barrel +X -> -Z, fore-end shortened (~18 cm less), loose cartridge dropped
// - bright orange wood toned down to a dark oiled walnut
// - moving parts as named nodes under 'w_sniper': 'mag', 'bolt' (slides), 'bolt_handle' (slides and turns)
// - 'w3_sniper': third-person version, ~4k triangles, same materials
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, quantize, prune, dedup } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const S = await io.read(src);

// fore-end: 41 cm of plain wood between the rear band and the front band, squeezed to 55 %
const X0 = 0.06, X1 = 0.47, K = 0.55, squeeze = x => x < X0 ? x : x < X1 ? X0 + (x - X0) * K : x - (X1 - X0) * (1 - K);
const PART = { scope: 'scope', bolt_a: 'bolt_handle', bolt_b: 'bolt', trigger: 'body' };
const parts = {}; // name|material -> { pos, nor, uv, idx }
const put = (name, mat, g) => { const k = name + '|' + mat, p = parts[k] ||= { name, mat, pos: [], nor: [], uv: [], idx: [] }, base = p.pos.length / 3;
  for (const f of ['pos', 'nor', 'uv']) for (const v of g[f]) p[f].push(v); for (const i of g.idx) p.idx.push(base + i); };
const pick = (g, keep) => { const map = new Map(), r = { pos: [], nor: [], uv: [], idx: [] };
  for (let t = 0; t < g.idx.length; t += 3) if (keep(t)) for (let k = 0; k < 3; k++) { const i = g.idx[t + k]; let j = map.get(i);
    if (j === undefined) { map.set(i, j = map.size); r.pos.push(...g.pos.slice(i * 3, i * 3 + 3)); r.nor.push(...g.nor.slice(i * 3, i * 3 + 3)); r.uv.push(...g.uv.slice(i * 2, i * 2 + 2)); } r.idx.push(j); }
  return r; };
for (const n of S.getRoot().listNodes()) {
  const short = n.getName().replace('bolt_action_rifle_7_62', '').replace(/^_/, ''), mesh = n.getMesh(); if (!mesh || /bullet/.test(short)) continue;
  const m = n.getWorldMatrix(), ap = (x, y, z, w) => [m[0] * x + m[4] * y + m[8] * z + m[12] * w, m[1] * x + m[5] * y + m[9] * z + m[13] * w, m[2] * x + m[6] * y + m[10] * z + m[14] * w];
  for (const pr of mesh.listPrimitives()) {
    const P = pr.getAttribute('POSITION'), N = pr.getAttribute('NORMAL'), U = pr.getAttribute('TEXCOORD_0'), g = { pos: [], nor: [], uv: [], idx: [...pr.getIndices().getArray()] }, e = [];
    for (let i = 0; i < P.getCount(); i++) {
      let [x, y, z] = ap(...P.getElement(i, e), 1); x = squeeze(x); 
      const [a, b, c] = ap(...N.getElement(i, e), 0); g.pos.push(z, y, -x); g.nor.push(c, b, -a); g.uv.push(...U.getElement(i, []));
    }
    const mat = pr.getMaterial().getName();
    if (short !== '') { put(/glass/.test(mat) ? 'glass' : PART[short] ?? short, mat, g); continue; }
    // main body: the magazine is made of loose pieces hanging under the receiver
    const key = new Map(), wid = i => { const k = g.pos.slice(i * 3, i * 3 + 3).map(v => v.toFixed(5)).join(); if (!key.has(k)) key.set(k, key.size); return key.get(k); };
    const W = Array.from({ length: g.pos.length / 3 }, (_, i) => wid(i)), par = [...key.values()], f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let t = 0; t < g.idx.length; t += 3) { const r = f(W[g.idx[t]]); par[f(W[g.idx[t + 1]])] = r; par[f(W[g.idx[t + 2]])] = f(r); }
    const comp = new Map(); g.idx.forEach(i => { const r = f(W[i]), c = comp.get(r) || comp.set(r, { n: 0, z: [9, -9], y: [9, -9] }).get(r); c.n++;
      const y = g.pos[i * 3 + 1], z = g.pos[i * 3 + 2]; c.z = [Math.min(c.z[0], z), Math.max(c.z[1], z)]; c.y = [Math.min(c.y[0], y), Math.max(c.y[1], y)]; });
    if (process.env.V) for (const c of comp.values()) console.log('comp', c.n / 3, c.z.map(v => v.toFixed(3)), c.y.map(v => v.toFixed(3)));
    const isMag = t => { const c = comp.get(f(W[g.idx[t]])); return c.z[0] > 0.14 && c.z[1] < 0.262 && c.y[1] < 0.03 && c.y[0] < -0.03; };
    put('mag', mat, pick(g, isMag)); put('body', mat, pick(g, t => !isMag(t)));
  }
}

// ---- textures: walnut, sizes, WebP
const D = new Document(), buf = D.createBuffer(), mats = {};
async function tex(t, size, fn) {
  let im = sharp(t.getImage()).resize(size, size, { kernel: 'lanczos3' }).removeAlpha();
  if (fn) { const { data, info } = await im.raw().toBuffer({ resolveWithObject: true }); for (let i = 0; i < data.length; i += 3) fn(data, i); im = sharp(data, { raw: info }); }
  return D.createTexture(t.getName()).setMimeType('image/webp').setImage(await im.webp({ quality: 78 }).toBuffer());
}
const walnut = (d, i) => { const r = d[i], g = d[i + 1], b = d[i + 2], k = Math.min(1, Math.max(0, (r / (b + 1) - 1.35) / 0.35)); if (!k) return;
  const l = 0.4 * r + 0.45 * g + 0.15 * b, to = [l * 0.74 + r * 0.02, l * 0.52, l * 0.35]; for (let c = 0; c < 3; c++) d[i + c] = d[i + c] * (1 - k) + to[c] * k; };
for (const m of S.getRoot().listMaterials()) {
  const n = m.getName(), glass = /glass/.test(n), acc = /accesories/.test(n);
  const q = D.createMaterial('sr8_' + (glass ? 'glass' : acc ? 'gear' : 'rifle')); mats[n] = q;
  if (glass) { q.setBaseColorFactor([0.03, 0.05, 0.07, 0.72]).setRoughnessFactor(0.06).setMetallicFactor(0).setAlphaMode('BLEND'); continue; }
  const arm = await tex(m.getMetallicRoughnessTexture(), acc ? 512 : 1024); // ~44 MB of GPU memory in all: only the rifle colour is 2k
  q.setBaseColorTexture(await tex(m.getBaseColorTexture(), acc ? 1024 : 2048, acc ? null : walnut)).setNormalTexture(await tex(m.getNormalTexture(), 1024)).setMetallicRoughnessTexture(arm).setRoughnessFactor(1).setMetallicFactor(1);
}
const scene = D.createScene();
D.createExtension(EXTTextureWebP).setRequired(true);
const acc = (type, a) => D.createAccessor().setType(type).setArray(a).setBuffer(buf);
const add = (parent, p, ratio) => {
  const name = p.name;
  let idx = new Uint32Array(p.idx), pos = new Float32Array(p.pos);
  if (ratio < 1) idx = MeshoptSimplifier.simplifyWithAttributes(idx, pos, 3, new Float32Array(p.uv), 2, [0.4, 0.4], null, Math.floor(idx.length * ratio / 3) * 3, 0.02, name === 'body' ? [] : ['Prune'])[0];
  const pr = D.createPrimitive().setMaterial(mats[p.mat]).setIndices(acc('SCALAR', idx)).setAttribute('POSITION', acc('VEC3', pos)).setAttribute('NORMAL', acc('VEC3', new Float32Array(p.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(p.uv)));
  const label = parent.getName().startsWith('w3') ? 'lo_' + name : name;
  parent.addChild(D.createNode(label).setMesh(D.createMesh(label).addPrimitive(pr))); return idx.length / 3;
};
const LOW = { scope: 0.09, wrap: 0.4, glass: 1, mag: 0.3, body: 0.36, bolt: 0.15, bolt_handle: 0.15 }; // third person: share of the triangles kept
const all = Object.values(parts).filter(p => p.idx.length);
for (const root of ['w_sniper', 'w3_sniper']) {
  const g = D.createNode(root); scene.addChild(g); let n = 0;
  for (const p of all) n += add(g, p, root === 'w_sniper' ? 1 : LOW[p.name]); console.log(root, n, 'triangles');
}
for (const p of all) { const b = [0, 1, 2].map(k => { let a = 9, c = -9; for (let i = k; i < p.pos.length; i += 3) { a = Math.min(a, p.pos[i]); c = Math.max(c, p.pos[i]); } return [a.toFixed(3), c.toFixed(3)].join('..'); }); console.log(p.name, p.idx.length / 3, 'x', b[0], 'y', b[1], 'z', b[2]); }
D.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await D.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
await io.write(out, D);
// points for src/weapon/hdskin.js (metres, [along the barrel, up])
const B = parts['body|bolt_action_rifle_7_62'], prof = new Map(); for (let i = 0; i < B.pos.length; i += 3) { const k = Math.round(-B.pos[i + 2] / 0.03) * 3, b = prof.get(k) || [9, -9]; prof.set(k, [Math.min(b[0], B.pos[i + 1]), Math.max(b[1], B.pos[i + 1])]); }
if (process.env.V) { console.log([...prof].sort((a, b) => a[0] - b[0]).map(([k, b]) => k + 'cm ' + b.map(v => v.toFixed(3))).join('\n'));
  const H = parts['bolt_handle|bolt_action_rifle_7_62'], kn = [0, 0, 0, 0]; for (let i = 0; i < H.pos.length; i += 3) if (H.pos[i] > 0.028) { for (let k = 0; k < 3; k++) kn[k] += H.pos[i + k]; kn[3]++; } console.log('knob', kn.slice(0, 3).map(v => v / kn[3])); }
