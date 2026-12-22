// Re-skins the gear of the soldier and repaints parts of its atlas, on the shipped asset (no Blender needed):
//   node scripts/gfx/soldier3/refit.mjs in.glb out.glb [def_albedo_in.webp def_albedo_out.webp]   (needs @gltf-transform/{core,extensions}@4 meshoptimizer sharp)
// Plates, pouches, straps, belt and helmet took the smooth weights of the body under them: raising the arms tore them
// apart. Each loose part now moves as one piece: vest = one fixed mix of the two upper spine bones, belt = hips,
// helmet kit = head, the others = the bone they lie on. Run it once, on the asset as built by the pipeline. LOD1 / LOD2 copy the weights of the nearest LOD0 vertex.
import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS } from '@gltf-transform/extensions'; import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const [src, dst] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src), prims = {};
for (const n of doc.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() || []) { const m = n.getName().match(/^Soldier_(LOD\d)/); if (m && p.getMaterial().getName() === 'Soldier') prims[m[1]] = { p, bones: n.getSkin().listJoints().map(b => b.getName().replace('DEF-', '')) }; }

export function parts({ p, bones }) { // loose parts (welded by position): [{ i: vertices, lo, hi, b: mean weight per bone }]
  const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), N = P.getCount(), ix = p.getIndices().getArray();
  const par = Int32Array.from({ length: N }, (_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, at = new Map(), v = [], w = [], j = [], C = new Map();
  for (let i = 0; i < N; i++) { const k = P.getElement(i, v).map(x => Math.round(x * 5000)).join(); if (at.has(k)) par[f(i)] = f(at.get(k)); else at.set(k, i); }
  for (let i = 0; i < ix.length; i += 3) { par[f(ix[i])] = f(ix[i + 1]); par[f(ix[i + 1])] = f(ix[i + 2]); }
  for (let i = 0; i < N; i++) {
    const r = f(i); let c = C.get(r); if (!c) C.set(r, c = { i: [], lo: [9, 9, 9], hi: [-9, -9, -9], b: {} }); c.i.push(i); P.getElement(i, v);
    for (let k = 0; k < 3; k++) { c.lo[k] = Math.min(c.lo[k], v[k]); c.hi[k] = Math.max(c.hi[k], v[k]); }
    W.getElement(i, w); J.getElement(i, j); for (let k = 0; k < 4; k++) if (w[k]) c.b[bones[j[k]]] = (c.b[bones[j[k]]] || 0) + w[k];
  }
  for (const c of C.values()) { for (const k in c.b) c.b[k] /= c.i.length; c.c = c.lo.map((x, k) => (x + c.hi[k]) / 2); c.top = Object.entries(c.b).sort((a, b) => b[1] - a[1])[0][0]; }
  return [...C.values()];
}
const VEST = { 'spine.003': 0.6, 'spine.002': 0.4 };
function rigid(c) { // weights of a part, or null: it is cloth or skin and keeps its smooth weights
  const [x, y, z] = c.c, n = c.i.length, ax = Math.abs(x), wide = c.hi[0] - c.lo[0];
  if (c.lo[1] > 0.735) return { head: 1 };                                             // helmet, rails, NVG mount, goggles, headset
  if (c.top === 'hips' && n > 300) return null;                                        // belt: follows the waist
  if (n > 190) return /^(thigh|shin)/.test(c.top) && n < 230 ? { [c.top]: 1 } : null; // knee pads; cloth
  if (y > 0.18 && ax < 0.165 && wide < 0.4) return VEST;                               // plates, pouches, shoulder straps
  if (y > -0.12 && y <= 0.18 && ax < 0.26) return { hips: 1 };                         // belt and its pouches
  if (ax > 0.165 && y > 0.3 && /^(spine|shoulder)/.test(c.top)) return ax < 0.21 ? VEST : null;
  return /^upper_arm/.test(c.top) && n < 60 ? null : { [c.top]: 1 };                    // scraps of sleeve follow the sleeve
}
const A = prims.LOD0, all = parts(A), W0 = A.p.getAttribute('WEIGHTS_0'), J0 = A.p.getAttribute('JOINTS_0'), one = W0.getNormalized();
let moved = 0;
for (const c of all) { const r = rigid(c); if (process.env.LOG) console.log(c.i.length, c.c.map(x => x.toFixed(2)).join(), c.top, r ? Object.keys(r).join('+') : 'smooth'); if (!r) continue; moved++;
  const e = Object.entries(r), j = [0, 0, 0, 0], w = [0, 0, 0, 0]; e.forEach(([k, x], i) => { j[i] = A.bones.indexOf(k); w[i] = x; if (j[i] < 0) throw new Error(k); });
  for (const i of c.i) { J0.setElement(i, j); W0.setElement(i, w); } }
// The cloth at the shoulders, waist and crotch had weights that jump between neighbours (spikes, holes when the arms go up):
// they are averaged over the cloth around, by position, so that parts that touch move alike.
{ const P = A.p.getAttribute('POSITION'), nb = A.bones.length, cloth = all.filter(c => !rigid(c) && !(c.top === 'head' || c.top === 'neck' || /^(hand|foot)/.test(c.top))).flatMap(c => c.i), S = 0.028, R = 0.075, cell = R;
  const pos = new Map(cloth.map(i => [i, P.getElement(i, [])])), key = (x, y, z) => Math.floor(x / cell) + ',' + Math.floor(y / cell) + ',' + Math.floor(z / cell), G = new Map(), D = new Map(), w = [], j = [];
  for (const i of cloth) { const k = key(...pos.get(i)); (G.get(k) || G.set(k, []).get(k)).push(i); const v = new Float32Array(nb); W0.getElement(i, w); J0.getElement(i, j); for (let k = 0; k < 4; k++) v[j[k]] += w[k]; D.set(i, v); }
  const zone = ([x, y]) => { const s = Math.min(1, Math.max(0, (y - 0.38) / 0.06)) * Math.min(1, Math.max(0, (0.44 - Math.abs(x)) / 0.06)), h = Math.min(1, Math.max(0, (0.26 - y) / 0.06)) * Math.min(1, Math.max(0, (y + 0.2) / 0.08)); return Math.max(s, h); };
  for (let it = 0; it < 3; it++) { const N = new Map();
    for (const i of cloth) { const p = pos.get(i), t = zone(p); if (!t) continue; const v = new Float32Array(nb); let sum = 0;
      for (let d = 0; d < 27; d++) for (const k of G.get(key(p[0] + (d % 3 - 1) * cell, p[1] + ((d / 3 | 0) % 3 - 1) * cell, p[2] + ((d / 9 | 0) - 1) * cell)) || []) { const q = pos.get(k), r2 = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (r2 > R * R || p[0] * q[0] < 0 && p[1] < 0.02) continue; const g = Math.exp(-r2 / (2 * S * S)), u = D.get(k); sum += g; for (let b = 0; b < nb; b++) if (u[b]) v[b] += g * u[b]; }
      const o = D.get(i); for (let b = 0; b < nb; b++) v[b] = o[b] * (1 - t) + v[b] / sum * t; N.set(i, v); }
    for (const [i, v] of N) D.set(i, v); }
  for (const i of cloth) if (zone(pos.get(i))) { const top = [...D.get(i)].map((x, b) => [x, b]).sort((a, b) => b[0] - a[0]).slice(0, 4), s = top.reduce((n, x) => n + x[0], 0); J0.setElement(i, top.map(x => x[1])); W0.setElement(i, top.map(x => x[0] / s)); } }
const SCRAP = new Set(all.filter(c => /^upper_arm/.test(c.top) && c.i.length < 60 || c.i.length < 200 && c.c[1] > 0.3 && Math.abs(c.c[0]) > 0.21 && Math.abs(c.c[0]) < 0.3).flatMap(c => c.i)); // torn bits of sleeve, sticking out like twigs: removed
for (const c of all) if (rigid(c) === VEST) for (const i of c.i) { const [x, y] = A.p.getAttribute('POSITION').getElement(i, []); if (Math.abs(x) > 0.2 && y > 0.48) SCRAP.add(i); } // strap ends reaching past the shoulder
const PACK = new Set(all.filter(c => c.i.length === 120 && c.top === 'head' && c.c[2] < -0.15).flatMap(c => c.i)); // helmet battery, sunk in the shell (only two corners showed): moved out
const P0 = A.p.getAttribute('POSITION'), U0 = A.p.getAttribute('TEXCOORD_0'), cell = 0.03, grid = new Map(), key = v => v.map(x => Math.floor(x / cell)).join(), a = [], u = [], b = [], t = [], w = [], j = [];
for (let i = 0; i < P0.getCount(); i++) { const k = key(P0.getElement(i, a)); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
const tidy = (p, scrap, pack) => { const P = p.getAttribute('POSITION'), I = p.getIndices(), ix = I.getArray(), out = []; for (let t = 0; t < ix.length; t += 3) if (![0, 1, 2].some(k => scrap.has(ix[t + k]))) out.push(ix[t], ix[t + 1], ix[t + 2]); I.setArray(new ix.constructor(out));
  for (const i of pack) { const v = P.getElement(i, []); v[2] -= 0.022; v[1] += 0.006; P.setElement(i, v); } };
for (const L of ['LOD1', 'LOD2']) { const { p } = prims[L], P = p.getAttribute('POSITION'), U = p.getAttribute('TEXCOORD_0'), W = p.getAttribute('WEIGHTS_0'), J = p.getAttribute('JOINTS_0'); let far = 0; const scrap = new Set(), pack = new Set();
  for (let i = 0; i < P.getCount(); i++) { P.getElement(i, a); U.getElement(i, u); let best = -1, bd = 1e9;
    for (let d = 0; d < 27; d++) for (const k of grid.get(key([a[0] + (d % 3 - 1) * cell, a[1] + ((d / 3 | 0) % 3 - 1) * cell, a[2] + ((d / 9 | 0) - 1) * cell])) || []) { P0.getElement(k, b); U0.getElement(k, t); const q = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) + 0.5 * Math.hypot(u[0] - t[0], u[1] - t[1]); if (q < bd) { bd = q; best = k; } }
    if (best < 0 || bd > 0.02) far++; if (best < 0) continue; J.setElement(i, J0.getElement(best, j)); W.setElement(i, W0.getElement(best, w)); if (SCRAP.has(best)) scrap.add(i); if (PACK.has(best)) pack.add(i); }
  tidy(p, scrap, pack);
  console.log(L, 'vertices without a close LOD0 match', far, '/', P.getCount()); }

tidy(A.p, SCRAP, PACK);
// Fillers: the shirt had been cut away under the vest (T-pose), which left black holes behind the raised arms. Two shoulder
// caps and a yoke of the same cloth close them (under 1 k triangles at LOD0).
const sharp = (await import('sharp')).default, texture = n => doc.getRoot().listTextures().find(t => t.getName().includes(n)), raw = img => sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const alb = await raw(Buffer.from(texture('albedo').getImage())), orm = await raw(Buffer.from(texture('_orm').getImage())), lum = ({ data, info }, x, y, c) => data[(Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * info.channels + c];
const { hx, hy, hr } = (() => { // plain, open cloth: the circle inscribed in the largest triangle (in the atlas) of a sleeve that is lit and light
  const own = new Set(all.find(c => c.top === 'forearm.L' && c.i.length > 1000).i), ix = A.p.getIndices().getArray(); let best = { hr: 0 };
  for (let t = 0; t < ix.length; t += 3) { if (!own.has(ix[t])) continue; const [a, b, c] = [0, 1, 2].map(k => U0.getElement(ix[t + k], [])), la = Math.hypot(b[0] - c[0], b[1] - c[1]), lb = Math.hypot(a[0] - c[0], a[1] - c[1]), lc = Math.hypot(a[0] - b[0], a[1] - b[1]), P = la + lb + lc, r = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / P;
    const gx = (a[0] + b[0] + c[0]) / 3, gy = (a[1] + b[1] + c[1]) / 3; if (lum(orm, gx, gy, 0) < 215 || lum(alb, gx, gy, 1) < 75 || lum(orm, gx, gy, 2) > 40) continue;
    if (r > best.hr) best = { hr: r, hx: (la * a[0] + lb * b[0] + lc * c[0]) / P, hy: (la * a[1] + lb * b[1] + lc * c[1]) / P }; } return best; })();
const FILL = [[[0.205, 0.6, -0.07], [0.075, 0.075, 0.075], { 'upper_arm.L': 0.45, 'shoulder.L': 0.4, 'spine.003': 0.15 }], [[-0.205, 0.6, -0.07], [0.075, 0.075, 0.075], { 'upper_arm.R': 0.45, 'shoulder.R': 0.4, 'spine.003': 0.15 }], [[0, 0.56, -0.03], [0.185, 0.115, 0.085], { 'spine.003': 0.8, 'spine.002': 0.2 }]];
for (const [L, nu, nv] of [['LOD0', 16, 10], ['LOD1', 10, 6], ['LOD2', 6, 4]]) { const { p, bones } = prims[L], add = { POSITION: [], NORMAL: [], TEXCOORD_0: [], TANGENT: [], JOINTS_0: [], WEIGHTS_0: [] }, ix = [...p.getIndices().getArray()]; let n = p.getAttribute('POSITION').getCount();
  for (const [c, r, w] of FILL) { const e = Object.entries(w), jj = [0, 0, 0, 0], ww = [0, 0, 0, 0]; e.forEach(([k, x], i) => { jj[i] = bones.indexOf(k); ww[i] = x; });
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = i / nu * Math.PI * 2, b = j / nv * Math.PI, d = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)], N = d.map((x, k) => x / r[k]), l = Math.hypot(...N);
      add.POSITION.push(d.map((x, k) => c[k] + x * r[k])); add.NORMAL.push(N.map(x => x / l)); add.TEXCOORD_0.push([hx + d[0] * hr * 0.9, hy + d[1] * hr * 0.9]); add.TANGENT.push([-Math.sin(a), 0, Math.cos(a), 1]); add.JOINTS_0.push(jj); add.WEIGHTS_0.push(ww); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = n + j * (nu + 1) + i, s = q + nu + 1; ix.push(q, q + 1, s, q + 1, s + 1, s); } n += (nu + 1) * (nv + 1); }
  for (const k in add) { const o = p.getAttribute(k), sz = o.getElementSize(), T = o.getArray(), a = new T.constructor(n * sz); a.set(T); const m = o.clone().setArray(a), base = T.length / sz; add[k].forEach((v, i) => m.setElement(base + i, v)); p.setAttribute(k, m); o.dispose(); }
  const oi = p.getIndices(); p.setIndices(oi.clone().setArray(n > 65535 ? new Uint32Array(ix) : new Uint16Array(ix))); oi.dispose(); }

// Repaint, by the UVs of the parts: worn brown boots with near-black soles (they were the colour of the skin of a sock).
{ const ix = A.p.getIndices().getArray(), tint = new Map(), PAINT = { boot: [0.5, 0.4, 0.31], sole: [0.17, 0.15, 0.13] };
  for (const c of all) { const boot = /^foot/.test(c.top) && c.i.length > 1000, sole = /^(foot|toe)/.test(c.top) && c.hi[1] < -0.82; if (boot || sole) for (const i of c.i) tint.set(i, sole ? 'sole' : 'boot'); }
  // the sleeves and the shirt were baked black where the armband and the vest covered them: cloth colour, open to the light
  for (const c of all) if (/^(forearm|shoulder|spine\.001|upper_arm)/.test(c.top) && c.i.length > 500) for (const i of c.i) { const [x, y] = P0.getElement(i, []); if (y > 0.3 && Math.abs(x) < 0.45) tint.set(i, 'cloth'); }
  const paint = async (img, CL) => { const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true }), S = info.width, done = new Uint8Array(S * S);
    for (let t = 0; t < ix.length; t += 3) { const k = tint.get(ix[t]); if (!k) continue; const [A1, B1, C1] = [0, 1, 2].map(q => U0.getElement(ix[t + q], []).map(x => x * S)), y = P0.getElement(ix[t], [])[1], M = PAINT[k];
      const x0 = Math.floor(Math.min(A1[0], B1[0], C1[0])) - 2, x1 = Math.ceil(Math.max(A1[0], B1[0], C1[0])) + 2, y0 = Math.floor(Math.min(A1[1], B1[1], C1[1])) - 2, y1 = Math.ceil(Math.max(A1[1], B1[1], C1[1])) + 2, ar = (B1[0] - A1[0]) * (C1[1] - A1[1]) - (B1[1] - A1[1]) * (C1[0] - A1[0]); if (!ar) continue;
      if (k === 'boot' && y > -0.66) continue; // the trouser leg over the boot
      for (let y = Math.max(0, y0); y <= Math.min(S - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(S - 1, x1); x++) { if (done[y * S + x]) continue; const px = x + 0.5, py = y + 0.5, e = (P, Q) => ((Q[0] - P[0]) * (py - P[1]) - (Q[1] - P[1]) * (px - P[0])) * Math.sign(ar) / Math.hypot(Q[0] - P[0], Q[1] - P[1]); if (Math.min(e(A1, B1), e(B1, C1), e(C1, A1)) < -1.5) continue;
        done[y * S + x] = 1; const o = (y * S + x) * 3; if (k === 'cloth') { if (data[o] + data[o + 1] + data[o + 2] > 165) continue; const h = Math.sin(x * 0.11 + Math.sin(y * 0.07) * 2) + Math.sin(y * 0.13 + Math.sin(x * 0.05) * 2.4), C = h > 0.7 ? CL[1] : h < -0.9 ? CL[2] : CL[0], g = 0.94 + 0.12 * ((x * 7919 + y * 104729) % 97) / 97; for (let q = 0; q < 3; q++) data[o + q] = Math.max(data[o + q], C[q] * g); continue; }
        const l = (data[o] + data[o + 1] + data[o + 2]) / 3; for (let q = 0; q < 3; q++) data[o + q] = Math.min(255, l * M[q] * 1.15); } }
    return sharp(data, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 88, effort: 6 }).toBuffer(); };
  const T = texture('albedo'); T.setImage(new Uint8Array(await paint(Buffer.from(T.getImage()), [[112, 118, 86], [70, 78, 54], [126, 104, 78]])));
  if (process.argv[5]) { const fs = await import('fs'); fs.writeFileSync(process.argv[5], await paint(fs.readFileSync(process.argv[4]), [[108, 114, 94], [72, 82, 66], [98, 94, 78]])); } }
{ const { data, info } = orm; for (const c of all) if (/^(forearm|shoulder|spine\.001|upper_arm)/.test(c.top) && c.i.length > 500) { const own = new Set(c.i), ix = A.p.getIndices().getArray(), S = info.width; // same places in the AO map
    for (let t = 0; t < ix.length; t += 3) { if (!own.has(ix[t])) continue; const q = P0.getElement(ix[t], []); if (q[1] < 0.3 || Math.abs(q[0]) > 0.45) continue; const [a, b, d] = [0, 1, 2].map(k => U0.getElement(ix[t + k], []).map(x => x * S)), n = Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(a[0] - d[0], a[1] - d[1]))) * 2;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const x = Math.floor(a[0] + ((b[0] - a[0]) * i + (d[0] - a[0]) * j) / n), y = Math.floor(a[1] + ((b[1] - a[1]) * i + (d[1] - a[1]) * j) / n), o = (y * S + x) * 3; if (data[o] < 165) data[o] = 165; if (data[o + 1] < 190) data[o + 1] = 215; } } }
  texture('_orm').setImage(new Uint8Array(await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).webp({ quality: 90, effort: 6 }).toBuffer())); }
for (const n of doc.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() || []) if (p.getMaterial().getName() === 'Armband') { const P = p.getAttribute('POSITION'), N = P.getCount(), v = []; let y = 0, z = 0; // it floated around the sleeve
  for (let i = 0; i < N; i++) { P.getElement(i, v); y += v[1] / N; z += v[2] / N; } for (let i = 0; i < N; i++) { P.getElement(i, v); P.setElement(i, [v[0], y + (v[1] - y) * 0.9, z + (v[2] - z) * 0.86]); } }
console.log('rigid parts', moved, '/', all.length, 'normalized', one);
await io.write(dst, doc);
