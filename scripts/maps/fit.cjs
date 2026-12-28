// Walking colliders fitted to what is drawn. The kit registers one simple box per prop; where the photoreal model leaves
// part of it empty (over a bonnet, round a basin, inside an open container) the player was stopped by nothing. This
// voxelizes the visible scene (10 cm) in the running game and writes public/assets/world/map/fit.json:
//   fit:   { "<box>": [[x0, y0, z0, x1, y1, z1], ...] }  boxes that replace a collider whose faces are > 20 cm off the model
//   extra: [[x0, y0, z0, x1, y1, z1, material], ...]      things drawn between knee and head that nothing stopped you at
// A gap narrower than the player's body (0.7 m) counts as solid: nobody could stand in it.
// Run it again when props or façades move (npx vite build && npx vite preview --port 4173, then
// node scripts/maps/fit.cjs [port]), and check with walk.cjs and shots.cjs. A collider that changed since keeps its own box.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte&fit=0`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.shots, null, { timeout: 180000 });
  const out = await p.evaluate(() => {
    const c = __ctx, T = __THREE, P = c.physics, S = P.shape, B = c.world.bounds, F0 = c.world.nav.floorAt, V = 0.1; c.paused = true; c.world.render = () => {};
    const NX = Math.ceil((B.maxX - B.minX) / V) + 20, NZ = Math.ceil((B.maxZ - B.minZ) / V) + 20, NY = 100, OX = B.minX - 1, OZ = B.minZ - 1, vox = new Uint8Array(NX * NY * NZ);
    const ci = x => Math.floor((x - OX) / V + 1e-6), ck = z => Math.floor((z - OZ) / V + 1e-6), at = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? 0 : vox[(i * NZ + k) * NY + j]);
    // ---------- voxels of the visible triangles ----------
    const raster = (tr, n, M, kindOf) => { const e = M?.elements, w = new Float64Array(9); for (let q = 0; q < n; q++) {
      for (let r = 0; r < 3; r++) { const x = tr[q * 9 + r * 3], y = tr[q * 9 + r * 3 + 1], z = tr[q * 9 + r * 3 + 2], t = r ? 0 : 1; if (e) { w[r * 3] = e[0] * x + e[4] * y + e[8] * z + t * e[12]; w[r * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + t * e[13]; w[r * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + t * e[14]; } else { w[r * 3] = x; w[r * 3 + 1] = y; w[r * 3 + 2] = z; } }
      if (w[1] + Math.min(0, w[4], w[7]) > 10 || w[0] + Math.max(0, w[3], w[6]) < B.minX - 1 || w[0] + Math.min(0, w[3], w[6]) > B.maxX + 1 || w[2] + Math.max(0, w[5], w[8]) < B.minZ - 1 || w[2] + Math.min(0, w[5], w[8]) > B.maxZ + 1) continue;
      const kd = kindOf(q) + 1, l1 = Math.hypot(w[3], w[4], w[5]), l2 = Math.hypot(w[6], w[7], w[8]), n1 = Math.ceil(l1 / 0.07) || 1, n2 = Math.ceil(l2 / 0.07) || 1;
      if (Math.abs(w[4]) + Math.abs(w[7]) < 1e-3 && l1 * l2 > 4) continue; // streets and floors
      for (let u = 0; u <= n1; u++) for (let v = 0, m = Math.ceil(n2 * (1 - u / n1)); v <= m; v++) { const a = u / n1, d = Math.min(v / n2, 1 - a), i = ci(w[0] + a * w[3] + d * w[6]), j = Math.floor((w[1] + a * w[4] + d * w[7]) / V), k = ck(w[2] + a * w[5] + d * w[8]); if (i >= 0 && j >= 0 && k >= 0 && i < NX && j < NY && k < NZ) vox[(i * NZ + k) * NY + j] = kd; }
    } };
    raster(S.town.tri, S.town.n, null, q => S.town.tag[q] >> 1);
    S.inst.forEach((I, i) => { const W = S.inv, w = i * 12, M = new T.Matrix4().set(W[w], W[w + 1], W[w + 2], W[w + 3], W[w + 4], W[w + 5], W[w + 6], W[w + 7], W[w + 8], W[w + 9], W[w + 10], W[w + 11], 0, 0, 0, 1).invert(); raster(I.T.tri, I.T.n, M, () => I.kind); });
    // floor of the column, only where the terrain can be walked
    const FL = new Float32Array(NX * NZ); for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const x = OX + (i + 0.5) * V, z = OZ + (k + 0.5) * V, f = x > B.minX && x < B.maxX && z > B.minZ && z < B.maxZ ? F0(x, z) : null; FL[i * NZ + k] = f ?? -1; }
    const F = (x, z) => { const i = ci(x), k = ck(z); if (i < 0 || k < 0 || i >= NX || k >= NZ) return null; const f = FL[i * NZ + k]; return f < 0 ? null : f; };
    // ---------- a plan (Uint8Array nx * nz) of drawn cells -> what the body cannot enter, as few rectangles ----------
    const R = 3, close = (m, nx, nz) => { // reachable by a 0.7 m wide body coming from outside = free; the rest is solid
      const X = nx + 4 * R, Z = nz + 4 * R, sum = new Int32Array((X + 1) * (Z + 1)), cell = (i, k) => { i -= 2 * R; k -= 2 * R; return i >= 0 && k >= 0 && i < nx && k < nz ? m[i * nz + k] : 0; };
      for (let i = 0; i < X; i++) for (let k = 0; k < Z; k++) sum[(i + 1) * (Z + 1) + k + 1] = cell(i, k) + sum[i * (Z + 1) + k + 1] + sum[(i + 1) * (Z + 1) + k] - sum[i * (Z + 1) + k];
      const fits = (i, k) => { const a = Math.max(0, i - R), d = Math.min(X, i + R + 1), e = Math.max(0, k - R), f = Math.min(Z, k + R + 1); return sum[d * (Z + 1) + f] - sum[a * (Z + 1) + f] - sum[d * (Z + 1) + e] + sum[a * (Z + 1) + e] === 0; };
      const seen = new Uint8Array(X * Z), q = [0]; seen[0] = 1; const free = new Uint8Array(X * Z);
      while (q.length) { const v = q.pop(), i = v / Z | 0, k = v % Z; for (let a = Math.max(0, i - R); a <= Math.min(X - 1, i + R); a++) for (let d = Math.max(0, k - R); d <= Math.min(Z - 1, k + R); d++) free[a * Z + d] = 1;
        for (const [a, d] of [[i + 1, k], [i - 1, k], [i, k + 1], [i, k - 1]]) if (a >= 0 && d >= 0 && a < X && d < Z && !seen[a * Z + d] && fits(a, d)) { seen[a * Z + d] = 1; q.push(a * Z + d); } }
      const o = new Uint8Array(nx * nz); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) o[i * nz + k] = free[(i + 2 * R) * Z + k + 2 * R] ? 0 : 1; return o; };
    const rects = (m, nx, nz) => { const L = [], left = m.slice(); for (;;) { // largest rectangle first (they may overlap); crumbs of one cell on the edge are dropped
      let best = 0, r = null; const h = new Int32Array(nz);
      const add = new Int32Array(nz); for (let i = 0; i < nx; i++) { for (let k = 0; k < nz; k++) { h[k] = m[i * nz + k] ? h[k] + 1 : 0; }
        for (let k = 0; k < nz; k++) { let hh = 1e9; for (let e = k; e < nz && h[e]; e++) { hh = Math.min(hh, h[e]); if (hh * (e - k + 1) <= best) continue; let n = 0; for (let a = i - hh + 1; a <= i; a++) for (let d = k; d <= e; d++) n += left[a * nz + d]; if (n > best) { best = n; r = [i - hh + 1, k, i, e]; } } } }
      if (!r || (best < 3 && L.length)) return L; L.push(r); for (let a = r[0]; a <= r[2]; a++) for (let d = r[1]; d <= r[3]; d++) left[a * nz + d] = 0; } };
    // region of cells, heights [y0, y1] -> boxes. low: drawn things under it are the ground's
    const boxes = (i0, k0, nx, nz, y0, y1, low, keep) => { const L = [], out = []; for (let a = y0; a < y1 - 0.05;) { const d = Math.min(y1, a + (a === y0 ? 0.4 : 0.2)); L.push([a, d]); a = d; }
      const plan = L.map(([a, d]) => { const m = new Uint8Array(nx * nz), j0 = Math.max(0, Math.floor(Math.max(a, low) / V + 1e-6)), j1 = Math.ceil(d / V - 1e-6); for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) if (!keep || keep(i0 + i, k0 + k)) for (let j = j0; j < j1; j++) if (at(i0 + i, j, k0 + k)) { m[i * nz + k] = 1; break; } return { a, d, m: close(m, nx, nz), n: 0 }; });
      const cnt = m => m.reduce((s, v) => s + v, 0), G = [];
      for (const q of plan) { q.n = cnt(q.m); const g = G[G.length - 1]; if (g && g.n && q.n) { let x = 0; for (let v = 0; v < q.m.length; v++) x += g.m[v] ^ q.m[v]; if (x <= 0.08 * Math.max(g.n, q.n)) { for (let v = 0; v < q.m.length; v++) g.m[v] |= q.m[v]; g.n = cnt(g.m); g.d = q.d; continue; } } G.push(q); }
      for (const g of G) if (g.n) for (const [a, e, h, f] of rects(g.m, nx, nz)) { let top = 0; for (let i = a; i <= h; i++) for (let k = e; k <= f; k++) for (let j = Math.ceil(g.d / V - 1e-6) - 1; (j + 1) * V > top && j * V >= g.a - 1e-6; j--) if (at(i0 + i, j, k0 + k)) { top = (j + 1) * V; break; }
        out.push([OX + (i0 + a) * V, g.a, OZ + (k0 + e) * V, OX + (i0 + h + 1) * V, Math.min(g.d, top || g.d), OZ + (k0 + f + 1) * V]); }
      return out; };
    const rd = v => +v.toFixed(2), keyOf = b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(rd).join(' ');
    // ---------- 1. colliders whose faces stand off the model ----------
    const fit = {}, stats = { colliders: P.colliders.length, bad: 0, boxes: 0, extra: 0 }, now = [];
    for (const q of P.colliders) {
      const b = q.box, w = b.max.x - b.min.x, d = b.max.z - b.min.z, mid = F((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2); now.push(b);
      if (q.debris || q.breakable || P.barriers.includes(q) || w > 14 || d > 14 || Math.min(w, d) > 5 || (mid != null && b.max.y < mid + 0.46)) continue;
      let bad = 0, all = 0, f0 = Infinity;
      for (const [ax, sg] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) { const oa = ax === 'x' ? 'z' : 'x', p0 = (sg < 0 ? b.min : b.max)[ax];
        for (let t = b.min[oa] + 0.05; t < b.max[oa]; t += V) { const ox = ax === 'x' ? p0 + sg * 0.36 : t, oz = ax === 'x' ? t : p0 + sg * 0.36, f = F(ox, oz); if (f == null || !P._free(ox, f + 0.05, oz, 0.34, 1.7, q)) continue; f0 = Math.min(f0, f);
          for (let y = f + 0.42; y < f + 1.75; y += V) { if (y < b.min.y || y > b.max.y) continue; all++; let g = 9;
            for (let s = -0.1; s < 0.25 && g === 9; s += V) for (const u of [0, -1, 1]) for (const v of [0, -1, 1]) { const x = (ax === 'x' ? p0 - sg * s : t) , z = (ax === 'x' ? t : p0 - sg * s); if (at(ci(x) + (ax === 'x' ? 0 : u), Math.floor(y / V) + v, ck(z) + (ax === 'x' ? u : 0))) { g = s; break; } } if (g === 9) bad++; } } }
      if (bad * V * V < 0.03 || bad < 0.03 * all) continue;
      const i0 = ci(b.min.x) - 1, k0 = ck(b.min.z) - 1, top = Math.min(b.max.y + 0.1, f0 + 3.4), L = boxes(i0, k0, ci(b.max.x) - i0 + 2, ck(b.max.z) - k0 + 2, b.min.y, top, f0 + 0.15, null);
      if (b.max.y > top + 0.05) L.push([b.min.x, top, b.min.z, b.max.x, b.max.y, b.max.z]);
      for (const x of L) { x[0] = Math.max(x[0], b.min.x); x[2] = Math.max(x[2], b.min.z); x[3] = Math.min(x[3], b.max.x); x[5] = Math.min(x[5], b.max.z); // never past the old box: the bots' paths keep 5 cm of margin around it
        if (Math.abs(x[4] - b.max.y) < 0.12) x[4] = b.max.y; }
      for (let i = L.length - 1; i >= 0; i--) if (L[i][3] - L[i][0] < 0.02 || L[i][5] - L[i][2] < 0.02) L.splice(i, 1);
      fit[keyOf(b)] = L.map(x => x.map(rd)); stats.bad++; stats.boxes += L.length; now.pop(); for (const x of L) now.push(new T.Box3(new T.Vector3(...x.slice(0, 3)), new T.Vector3(...x.slice(3))));
    }
    // ---------- 2. drawn between knee and head, and nothing solid there ----------
    const solid = new Uint8Array(NX * NZ * 14); // 10 cm slices from floor + 0.4
    for (const b of now) for (let i = Math.max(0, ci(b.min.x - V)); i <= Math.min(NX - 1, ci(b.max.x + V)); i++) for (let k = Math.max(0, ck(b.min.z - V)); k <= Math.min(NZ - 1, ck(b.max.z + V)); k++) { const f = FL[i * NZ + k]; if (f < 0) continue; for (let j = Math.max(0, Math.floor((b.min.y - 0.1 - f - 0.4) / V)), j1 = Math.min(13, Math.floor((b.max.y + 0.1 - f - 0.4) / V)); j <= j1; j++) solid[(i * NZ + k) * 14 + j] = 1; }
    const miss = new Uint8Array(NX * NZ); for (let i = 1; i < NX - 1; i++) for (let k = 1; k < NZ - 1; k++) { const f = FL[i * NZ + k]; if (f < 0) continue; for (let j = 1; j < 14; j++) { const y = f + 0.4 + (j + 0.5) * V, v = at(i, Math.floor(y / V), k); if (v && !solid[(i * NZ + k) * 14 + j]) { miss[i * NZ + k] = v; break; } } }
    const extra = [], seen = new Uint8Array(NX * NZ), comps = [];
    for (let s = 0; s < miss.length; s++) if (miss[s] && !seen[s]) { const q = [s], C = []; seen[s] = 1; while (q.length) { const v = q.pop(); C.push(v); const i = v / NZ | 0, k = v % NZ; for (let a = -1; a < 2; a++) for (let d = -1; d < 2; d++) { const u = (i + a) * NZ + k + d; if (miss[u] && !seen[u]) { seen[u] = 1; q.push(u); } } }
      if (C.length < 2) continue; const I = C.map(v => v / NZ | 0), K = C.map(v => v % NZ), i0 = Math.min(...I), i1 = Math.max(...I), k0 = Math.min(...K), k1 = Math.max(...K), f = Math.min(...C.map(v => FL[v])), set = new Set(C);
      let L = boxes(i0, k0, i1 - i0 + 1, k1 - k0 + 1, f + 0.4, f + 2.2, f + 0.45, (i, k) => set.has(i * NZ + k)); const kd = S.kinds[miss[s] - 1].material; for (const x of L) extra.push([...x.map(rd), kd]);
      comps.push([C.length, kd, rd(OX + (i0 + i1 + 1) / 2 * V), rd(f), rd(OZ + (k0 + k1 + 1) / 2 * V), rd((i1 - i0 + 1) * V), rd((k1 - k0 + 1) * V), L.length].join(' ')); }
    stats.extra = extra.length; comps.sort((a, b) => parseInt(b) - parseInt(a));
    return { json: { fit, extra }, stats, comps, big: Object.entries(fit).sort((a, b) => b[1].length - a[1].length).slice(0, 15).map(([k, l]) => l.length + ': ' + k) };
  });
  const f = path.join(__dirname, '../../public/assets/world/map/fit.json'); fs.writeFileSync(f, JSON.stringify(out.json) + '\n');
  console.log(JSON.stringify(out.stats), Math.round(fs.statSync(f).size / 1024) + ' KB'); console.log(out.big.join('\n')); console.log('extra:\n' + out.comps.slice(0, 60).join('\n'), out.comps.length);
  await b.close();
})();
