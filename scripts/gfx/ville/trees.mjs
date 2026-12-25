// Trees and shrubs of « Centre-ville » from Poly Haven models (CC0): the wood is simplified, the leaves become cards of twigs
// whose pictures are taken from the real leaves (trees.html, in a browser). Run from a folder with the tools of ktx2/compress.mjs:
//   node <repo>/scripts/gfx/ville/trees.mjs <url of a server on trees.html, three/ and raw/> <raw dir> <out dir>
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const req = createRequire(process.cwd() + '/'), load = n => import(pathToFileURL(req.resolve(n)));
const { NodeIO, Document } = await load('@gltf-transform/core'), { ALL_EXTENSIONS } = await load('@gltf-transform/extensions'), { MeshoptSimplifier } = await load('meshoptimizer'), sharp = (await load('sharp')).default;
const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
const [,, url, raw, out] = process.argv; await MeshoptSimplifier.ready;
const TREES = { // height wanted, cards, triangles of wood; node: which plant of a set; keep: share of the thin branches
  arbre_a: { src: 'tree_small_02', leaf: 'leaves', cards: 260, wood: [['trunk', 900], ['branches', 1500]], h: 6.2 },
  arbre_b: { src: 'jacaranda_tree', leaf: 'leaves', cards: 520, wood: [['trunk', 1300], ['branches', 1700]], h: 7.6 },
  buisson_a: { src: 'searsia_lucida', leaf: 'leaves', node: 'lucida_a', cards: 60, wood: [['^searsia_lucida$', 260]], h: 1.5 },
  buisson_b: { src: 'searsia_lucida', leaf: 'leaves', node: 'lucida_c', cards: 48, wood: [['^searsia_lucida$', 220]], h: 1.25 },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--js-flags=--max-old-space-size=8000'] });
for (const [name, t] of Object.entries(TREES)) { if (process.env.ONLY && !name.includes(process.env.ONLY)) continue;
  const p = await b.newPage(); p.on('console', m => console.log(m.text())); await p.goto(url + '/trees.html'); await p.waitForFunction(() => window.ready);
  const small = t.h < 2, cols = small ? 2 : 4, tile = 512, r = await p.evaluate(o => window.bake(o), { file: `raw/${t.src}/1k/${t.src}_1k.gltf`, leaf: t.leaf, node: t.node, cards: t.cards, tile, cols, rows: 2, seed: 7 }); await p.close();
  const png = k => Buffer.from(r[k].split(',')[1], 'base64'), W = tile * cols, H = tile * 2;
  { // colour bleeds under the transparent parts, so that no dark rim shows in the distance
    const { data: a } = await sharp(png('col')).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let blur = Buffer.from(a);
    const acc = new Float32Array(W * H * 4); for (let i = 0; i < W * H; i++) if (a[i * 4 + 3] > 127) { for (let k = 0; k < 3; k++) acc[i * 4 + k] = a[i * 4 + k]; acc[i * 4 + 3] = 1; }
    for (let s = 1; s < 64; s *= 2) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (acc[i + 3]) continue; let n = 0, c = [0, 0, 0]; for (const [dx, dy] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const j = (Y * W + X) * 4; if (acc[j + 3] === 1) { n++; for (let k = 0; k < 3; k++) c[k] += acc[j + k]; } } if (n) { for (let k = 0; k < 3; k++) acc[i + k] = c[k] / n; acc[i + 3] = 1; } }
    let m = [0, 0, 0], q = 0; for (let i = 0; i < W * H; i++) if (a[i * 4 + 3] > 127) { q++; for (let k = 0; k < 3; k++) m[k] += a[i * 4 + k]; } for (let i = 0; i < W * H; i++) if (a[i * 4 + 3] < 128) for (let k = 0; k < 3; k++) blur[i * 4 + k] = acc[i * 4 + 3] ? acc[i * 4 + k] : m[k] / q;
    r.png = await sharp(blur, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer(); }
  const src = await io.read(`${raw}/${t.src}/1k/${t.src}_1k.gltf`), doc = new Document(), buf = doc.createBuffer(), mesh = doc.createMesh('mesh_' + name), s = t.h / (r.box[1][1] - r.box[0][1]), base = r.box[0][1];
  // foot of the trunk at the origin
  let fx = 0, fz = 0; { let n = 0; for (const nd of src.getRoot().listNodes()) if (nd.getMesh() && (!t.node || nd.getName().includes(t.node))) for (const pr of nd.getMesh().listPrimitives()) if (new RegExp(t.wood[0][0]).test(pr.getMaterial().getName())) { const M = nd.getWorldMatrix(), P = pr.getAttribute('POSITION').getArray(); for (let i = 0; i < P.length; i += 3) { const y = P[i] * M[1] + P[i + 1] * M[5] + P[i + 2] * M[9] + M[13]; if (y < base + 0.12 / s) { fx += P[i] * M[0] + P[i + 1] * M[4] + P[i + 2] * M[8] + M[12]; fz += P[i] * M[2] + P[i + 1] * M[6] + P[i + 2] * M[10] + M[14]; n++; } } } fx /= n || 1; fz /= n || 1; }
  const prim = (P, N, U, I, mat) => mesh.addPrimitive(doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf)).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf)).setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(N)).setBuffer(buf)).setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(U)).setBuffer(buf)));
  const tex = async (T, size) => T && doc.createTexture(T.getName()).setMimeType('image/webp').setImage(await sharp(Buffer.from(T.getImage())).resize(size, size, { fit: 'fill' }).webp({ quality: 90 }).toBuffer());
  let total = 0;
  for (const [re, tris] of t.wood) for (const nd of src.getRoot().listNodes()) { if (!nd.getMesh() || (t.node && !nd.getName().includes(t.node))) continue;
    for (const pr of nd.getMesh().listPrimitives()) { const m = pr.getMaterial(); if (!new RegExp(re).test(m.getName())) continue; const M = nd.getWorldMatrix(), P0 = pr.getAttribute('POSITION').getArray(), N0 = pr.getAttribute('NORMAL').getArray(), U0 = pr.getAttribute('TEXCOORD_0').getArray(), I0 = new Uint32Array(pr.getIndices().getArray()), P = new Float32Array(P0.length);
      for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) P[i + k] = P0[i] * M[k] + P0[i + 1] * M[4 + k] + P0[i + 2] * M[8 + k] + M[12 + k];
      // separate branches first: the thickest pieces are kept, the thinnest ones go (the cards show them)
      let I = I0; { const par = new Int32Array(P.length / 3).map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, key = new Map(); for (let i = 0; i < par.length; i++) { const k = P[i * 3].toFixed(4) + P[i * 3 + 1].toFixed(4) + P[i * 3 + 2].toFixed(4); if (key.has(k)) par[f(i)] = f(key.get(k)); else key.set(k, i); } for (let i = 0; i < I0.length; i += 3) { par[f(I0[i])] = f(I0[i + 1]); par[f(I0[i + 2])] = f(I0[i + 1]); }
        const area = new Map(); for (let i = 0; i < I0.length; i += 3) { const [a, c, d] = [I0[i] * 3, I0[i + 1] * 3, I0[i + 2] * 3], u = [0, 1, 2].map(k => P[c + k] - P[a + k]), v = [0, 1, 2].map(k => P[d + k] - P[a + k]), A = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]), q = f(I0[i]); area.set(q, (area.get(q) || 0) + A); }
        const big = new Set([...area].sort((x, y) => y[1] - x[1]).slice(0, Math.max(1, tris / 22 | 0)).map(x => x[0])); I = I0.filter((_, i) => big.has(f(I0[i - i % 3]))); }
      let [J] = MeshoptSimplifier.simplify(I, P, 3, tris * 3, 0.5, ['Prune']); if (J.length > tris * 4) [J] = MeshoptSimplifier.simplifySloppy(J, P, 3, null, tris * 3, 1);
      const map = new Map(), p2 = [], n2 = [], u2 = [], i2 = []; for (const v of J) { if (!map.has(v)) { map.set(v, map.size); p2.push((P[v * 3] - fx) * s, (P[v * 3 + 1] - base) * s, (P[v * 3 + 2] - fz) * s); n2.push(N0[v * 3], N0[v * 3 + 1], N0[v * 3 + 2]); u2.push(U0[v * 2], U0[v * 2 + 1]); } i2.push(map.get(v)); }
      const o = doc.createMaterial(name + '_' + re.replace(/\W/g, '')).setRoughnessFactor(0.95).setMetallicFactor(0); o.setBaseColorTexture(await tex(m.getBaseColorTexture(), small ? 256 : 512)); if (!small) o.setNormalTexture(await tex(m.getNormalTexture(), 512)); prim(p2, n2, u2, i2, o); total += i2.length / 3; } }
  // cards: each group of leaves is a bent card (two quads folded along its height) turned outwards, plus one across it
  let sd = 11; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, P = [], N = [], U = [], I = [], cr = r.crown.map((v, k) => (v - [fx, base, fz][k]) * s);
  r.C.forEach((c0, k) => { if (r.count[k] < 20) return; const c = c0.map((v, i) => (v - [fx, base, fz][i]) * s), q = r.rad[k] * s * 1.12, id = (R() * cols * 2) | 0, u0 = (id % cols) / cols, v0 = ((id / cols) | 0) / 2, d = c.map((v, i) => v - cr[i]), l = Math.hypot(...d) || 1, a = Math.atan2(d[0], d[2]) + (R() - 0.5) * 1.1, flip = R() < 0.5;
    for (const [turn, tilt] of [[0, 0.25 + 0.5 * R()], [Math.PI / 2 + (R() - 0.5) * 0.5, (R() - 0.5) * 0.6]]) { const A = a + turn, X = [Math.cos(A), 0, -Math.sin(A)], Z = [Math.sin(A), 0, Math.cos(A)], up = [Z[0] * -Math.sin(tilt), Math.cos(tilt), Z[2] * -Math.sin(tilt)], o = P.length / 3;
      for (const x of [-1, 0, 1]) for (const y of [-1, 1]) { const g = c.map((v, i) => v + X[i] * x * q + up[i] * y * q + Z[i] * (x ? -0.22 : 0.12) * q); P.push(...g); const n = g.map((v, i) => (v - cr[i]) / l + Z[i] * 0.35 + (i === 1 ? 0.35 : 0)), m = Math.hypot(...n); N.push(...n.map(v => v / m)); U.push(u0 + (flip ? 1 - x : 1 + x) / 2 / cols, v0 + (1 - y) / 2 / 2); }
      I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3, o + 2, o + 4, o + 3, o + 3, o + 4, o + 5); } });
  const lm = doc.createMaterial(name + '_feuilles').setRoughnessFactor(0.75).setMetallicFactor(0).setAlphaMode('MASK').setAlphaCutoff(0.42).setDoubleSided(true).setBaseColorTexture(doc.createTexture(name + '_leaf').setMimeType('image/png').setImage(r.png)); prim(P, N, U, I, lm); total += I.length / 3;
  let bb = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]; for (const pr of mesh.listPrimitives()) { const a = pr.getAttribute('POSITION').getArray(); for (let i = 0; i < a.length; i++) { bb[0][i % 3] = Math.min(bb[0][i % 3], a[i]); bb[1][i % 3] = Math.max(bb[1][i % 3], a[i]); } }
  const root = doc.createNode('prop_' + name).setExtras({ size: bb[1].map((v, i) => +(v - bb[0][i]).toFixed(3)) }).addChild(doc.createNode('mesh_' + name).setMesh(mesh)); doc.createScene().addChild(root);
  fs.mkdirSync(out, { recursive: true }); await io.write(`${out}/${name}.glb`, doc); fs.writeFileSync(`${out}/${name}_leaf.png`, r.png); console.log(name, 'triangles', total, 'size', root.getExtras().size); }
await b.close();
