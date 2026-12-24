// « Ville en ruine »: everything that stands in the streets and the rooms. Called by ruinslook.js with its drawing tools (K).
// Covers: maps/ruins.js gives their boxes, KIND what each one is. An object fills its box: same height, same footprint, so
// that the plan's sight lines and routes stay true. The rest has no collider: flush to a wall, or knee-high.
import * as THREE from 'three';
import { GX0, GZ0, CELL, COVERED, LEVEL } from '../layout.js';
import { rects } from '../terrain.js';
import { CEIL } from '../buildings.js';

// one per cover of COVERS_HALF (maps/ruins.js), same order; the other half of the map gets the same ones
const KIND = ['twall', 'sand', 'ammo', 'bastion', 'twall', 'container', 'container', 'barrier', 'bastion', 'container', 'bastion', 'sand', 'cabin', 'sand', 'bastion', 'cement', 'crates', 'kiosk', 'monument', 'planter', 'twall', 'sand', 'crates'];
const SOLID = { sand: 'dirt', bastion: 'dirt', ammo: 'wood', crates: 'wood', container: 'metal', kiosk: 'metal' };

export function dressRuins(K) {
  const { T, ALT, G, g, R, addSolid, at, norm, reads, quad, wall, box, bar, chunk, heap, decal, skin, belt, scars, sh, tint, n1, h1, B3, fronts, props, lines, decals, craters, smokes, CAST, BRICK, WOOD, conc, concD, covered } = K;
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL], TRIM = [1.2, 1.2, 1.2];
  const block = (m, x0, y0, z0, x1, y1, z1, c, skip = '') => g(m).box(x0, y0, z0, x1, y1, z1, c, skip);
  const sides = (x0, x1, z0, z1, i = 0) => [{ ax: 'x', p: z1 - i, d: 1, a: x0 + i, b: x1 - i }, { ax: 'x', p: z0 + i, d: -1, a: x0 + i, b: x1 - i }, { ax: 'z', p: x1 - i, d: 1, a: z0 + i, b: z1 - i }, { ax: 'z', p: x0 + i, d: -1, a: z0 + i, b: z1 - i }];

  // ---------- covers ----------
  // earth-filled bastion: panels pushed out between its posts, soil on top
  function bastion(x0, y, z0, x1, z1, h) {
    const nx = Math.max(1, Math.round((x1 - x0) / 1.25)), nz = Math.max(1, Math.round((z1 - z0) / 1.25)), tiers = h > 2 ? 2 : 1, H = (h - 0.12) / tiers, c = [1.5, 1.85, 2.5]; // pale: the sand-coloured soldiers must stand out against it
    for (let k = 0; k < tiers; k++) for (const f of [{ ax: 'x', p: z1 - 0.06, d: 1, a: x0, b: x1, n: nx }, { ax: 'x', p: z0 + 0.06, d: -1, a: x0, b: x1, n: nx }, { ax: 'z', p: x1 - 0.06, d: 1, a: z0, b: z1, n: nz }, { ax: 'z', p: x0 + 0.06, d: -1, a: z0, b: z1, n: nz }]) for (let i = 0; i < f.n; i++) {
      const e = 0.05, u0 = f.a + e + (f.b - f.a - 2 * e) * i / f.n, u1 = f.a + e + (f.b - f.a - 2 * e) * (i + 1) / f.n, a = y + k * H, N = 5, M = 3, r = reads(f), t = 0.85 + R() * 0.2;
      const P = (s, v) => at(f, u0 + (u1 - u0) * s, a + H * v, 0.075 * Math.sin(Math.PI * s) * Math.sin(Math.PI * (0.12 + 0.76 * v)) * (0.8 + 0.4 * h1(s * 9 + v * 7, i + k)));
      for (let p = 0; p < N; p++) for (let q = 0; q < M; q++) { const [l, m] = r ? [p / N, (p + 1) / N] : [(p + 1) / N, p / N], S = (u1 - u0), uv = [u0 * 3 + (r ? l : 1 - l) * S, a + H * q / M, u0 * 3 + (r ? m : 1 - m) * S, a + H * (q + 1) / M]; quad('hesco', P(l, q / M), P(m, q / M), P(m, (q + 1) / M), P(l, (q + 1) / M), sh(c, t), uv); }
      for (const u of [u0, u1]) bar(at(f, u, a, 0.012), at(f, u, a + H + 0.03, 0.012), 0.011, tint(0x8d857a));
    }
    const X = 14, Z = 14, P = (i, j) => { const u = i / X, v = j / Z, e = Math.min(1, 6 * Math.min(u, 1 - u, v, 1 - v)); return [x0 + 0.06 + (x1 - x0 - 0.12) * u, y + h - 0.2 + e * (0.1 + 0.14 * n1(u * 5 + v * 3, 7) * n1(v * 6 - u * 2, 8)), z0 + 0.06 + (z1 - z0 - 0.12) * v]; };
    for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) quad('dark', P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j), tint(0xa08a68, 0.85 + R() * 0.3));
  }
  // wall of sand bags, laid like bricks on its whole footprint
  const BAG = new THREE.SphereGeometry(1, 14, 10); { const P = BAG.attributes.position, p = (v, e) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < P.count; i++) P.setXYZ(i, p(P.getX(i), 0.55), p(P.getY(i), 0.8), p(P.getZ(i), 0.55)); BAG.computeVertexNormals(); }
  function sandbags(x0, y, z0, x1, z1, h) {
    const n = Math.round(h / 0.137), H = h / n, M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), W = x1 - x0, D = z1 - z0;
    const bag = (x, k, z, a, b, turn) => { q.setFromEuler(E.set((R() - 0.5) * 0.06, turn + (R() - 0.5) * 0.09, (R() - 0.5) * 0.06)); const s = 0.66 + R() * 0.3; g('burlap').add(BAG, M.compose(new THREE.Vector3(x, y + (k + 0.5) * H, z), q, new THREE.Vector3(a / 2 + 0.012, H * 0.6, b / 2 + 0.012)), [s, s * 1.03, s * 1.1], 1.6); };
    for (let k = 0; k < n; k++) { const odd = k % 2, d = 0.32, nx = Math.round(W / 0.6);
      for (const z of [z0 + d / 2, z1 - d / 2]) for (let i = 0; i < nx + odd; i++) { const w = W / nx, a = Math.max(x0, x0 + (i - odd / 2) * w), b = Math.min(x1, x0 + (i + 1 - odd / 2) * w); bag((a + b) / 2, k, z, b - a, d, 0); }
      const iz0 = z0 + d, iz1 = z1 - d, nz = Math.max(1, Math.round((iz1 - iz0) / 0.55)), top = k === n - 1;
      for (let j = 0; j < nz; j++) { const w = (iz1 - iz0) / nz, z = iz0 + (j + 0.5) * w; if (top) for (let i = 0; i < Math.round(W / 0.33); i++) bag(x0 + (i + 0.5) * W / Math.round(W / 0.33), k, z, W / Math.round(W / 0.33), w, 0); else for (const x of [x0 + d / 2, x1 - d / 2]) bag(x, k, z, d, w, 0); }
    }
  }
  // blast wall: panels about 1 m wide, a thin stem on a foot as wide as the cover
  function twall(x0, y, z0, x1, z1, h) {
    const alongX = x1 - x0 > z1 - z0, a0 = alongX ? x0 : z0, L = alongX ? x1 - x0 : z1 - z0, D = alongX ? z1 - z0 : x1 - x0, n = Math.round(L / 1.0), w = L / n, mid = alongX ? (z0 + z1) / 2 : (x0 + x1) / 2;
    const P = [[-D / 2, 0], [-D / 2, 0.22], [-0.3, 0.52], [-0.15, h], [0.15, h], [0.3, 0.52], [D / 2, 0.22], [D / 2, 0]], pt = (u, [o, v]) => (alongX ? [u, y + v, mid - o] : [mid + o, y + v, u]);
    for (let k = 0; k < n; k++) { const u0 = a0 + k * w + 0.015, u1 = a0 + (k + 1) * w - 0.015, c = sh(conc, 1.02 + R() * 0.2), dy = -R() * 0.05, Q = P.map(([o, v]) => [o + (v > 1 ? (R() - 0.5) * 0.02 : 0), v > 1 ? v + dy : v]);
      for (let i = 0; i < 7; i++) quad('cast', pt(u1, Q[i]), pt(u0, Q[i]), pt(u0, Q[i + 1]), pt(u1, Q[i + 1]), c, [0, Q[i][1], w, Q[i + 1][1] + (i === 3 ? 0.3 : 0.02)]);
      for (const [u, s] of [[u0, 1], [u1, -1]]) for (const [a, b, c1, d] of [[0, 1, 6, 7], [1, 2, 5, 6], [2, 3, 4, 5]]) { const V = [a, b, c1, d].map(i => pt(u, Q[i])); s > 0 ? quad('cast', V[0], V[3], V[2], V[1], sh(c, 0.9)) : quad('cast', V[0], V[1], V[2], V[3], sh(c, 0.9)); }
      for (const e of [0.25, 0.75]) { const p = pt(u0 + (u1 - u0) * e, [0, h + dy]); bar([p[0], p[1] - 0.02, p[2]], [p[0], y + h + 0.05, p[2]], 0.014, tint(0x8a6a50)); } // lifting eyes
    }
    for (const d of [1, -1]) { const f = { ax: alongX ? 'x' : 'z', p: mid + d * 0.235, d, a: a0, b: a0 + L }; for (let k = 0; k < n; k++) if (R() < 0.45) decal(R() < 0.5 ? 2 : 10, f, a0 + (k + 0.5) * w, y + 1.35 + R() * 0.4, 0.8, 0.9, 0); }
  }
  // packing case: boards on a frame
  function crate(x0, y0, z0, x1, y1, z1) {
    const c = sh([1.15, 2.7, 4.6], 0.85 + R() * 0.35), e = 0.035; block('door', x0 + e, y0 + 0.02, z0 + e, x1 - e, y1 - e, z1 - e, sh(c, 0.35), 'ny');
    for (const f of [...sides(x0, x1, z0, z1, 0), null]) {
      if (!f) { const n = Math.max(3, Math.round((x1 - x0) / 0.17)), w = (x1 - x0) / n; for (let i = 0; i < n; i++) block('door', x0 + i * w + 0.004, y1 - e, z0 + 0.01, x0 + (i + 1) * w - 0.004, y1 - 0.008 - R() * 0.006, z1 - 0.01, sh(c, 0.8 + R() * 0.35), 'ny'); continue; }
      const L = f.b - f.a, n = Math.max(3, Math.round((y1 - y0) / 0.17)), w = (y1 - y0 - 0.02) / n; for (let i = 0; i < n; i++) if (i % 5 || R() < 0.9) box('door', f, f.a + 0.02, f.b - 0.02, y0 + i * w + 0.006, y0 + (i + 1) * w - 0.004, -e, -0.022 + R() * 0.004, sh(c, 0.8 + R() * 0.35));
      for (const [a, b, u, v] of [[f.a, f.a + 0.1, y0, y1], [f.b - 0.1, f.b, y0, y1], [f.a + 0.1, f.b - 0.1, y0, y0 + 0.1], [f.a + 0.1, f.b - 0.1, y1 - 0.1, y1]]) box('door', f, a, b, u, v, -e, 0, sh(c, 0.72));
      if (L > 0.9) { const k = (y1 - y0 - 0.2) / (L - 0.2), A = f.a + 0.1, S = (u, o) => at(f, u, y0 + 0.1 + (u - A) * k + o, -0.004), B = f.b - 0.1, r = reads(f), [p, q] = r ? [A, B] : [B, A]; quad('door', S(p, -0.05), S(q, -0.05), S(q, 0.05), S(p, 0.05), sh(c, 0.72)); }
    }
  }
  function crates(x0, y, z0, x1, z1, h) {
    const t = h > 2 ? 2 : 1, nx = Math.max(1, Math.round((x1 - x0) / 1.3)), nz = Math.max(1, Math.round((z1 - z0) / 1.3)), H = h / t;
    for (let k = 0; k < t; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const w = (x1 - x0) / nx, d = (z1 - z0) / nz, s = () => R() * 0.05; crate(x0 + i * w + s(), y + k * H, z0 + j * d + s(), x0 + (i + 1) * w - s(), y + (k + 1) * H, z0 + (j + 1) * d - s()); }
  }
  // 10-foot container: corrugated sides between a frame, doors with their bars at one end; a different colour each time
  const TINTS = [[0.42, 0.85, 1.25], [1.45, 0.62, 0.42], [0.75, 1.05, 0.62], [1.35, 1.2, 0.85]]; let nBox = 0;
  function container(x0, y, z0, x1, z1, h) {
    const c = TINTS[nBox++ % 4], d = sh(c, 0.7), ax = x1 - x0 >= z1 - z0, e = 0.05; block('corr', x0 + e, y + h - 0.09, z0 + e, x1 - e, y + h - 0.03, z1 - e, c); block('iron', x0 + e, y + 0.02, z0 + e, x1 - e, y + 0.12, z1 - e, tint(0x3a342d));
    for (const X of [x0, x1 - 0.13]) for (const Z of [z0, z1 - 0.13]) { block('corr', X, y, Z, X + 0.13, y + h, Z + 0.13, d); for (const Y of [y, y + h - 0.12]) block('iron', X - 0.004, Y, Z - 0.004, X + 0.134, Y + 0.12, Z + 0.134, sh(c, 0.45)); }
    for (const f of sides(x0, x1, z0, z1, 0)) {
      const A = f.a + 0.13, B = f.b - 0.13, y0 = y + 0.14, y1 = y + h - 0.12; box('corr', f, A, B, y, y0, -0.1, -0.005, d); box('corr', f, A, B, y1, y + h, -0.1, -0.005, d);
      if ((f.ax === 'x') !== ax && f.d > 0) { // doors
        const m = (A + B) / 2; for (const [u, v] of [[A + 0.01, m - 0.008], [m + 0.008, B - 0.01]]) { box('corr', f, u, v, y0, y1, -0.1, -0.05, c); for (const t of [0.12, 0.38, 0.62, 0.88]) box('corr', f, u + 0.03, v - 0.03, y0 + (y1 - y0) * t - 0.06, y0 + (y1 - y0) * t + 0.06, -0.05, -0.035, sh(c, 0.9)); for (const t of [0.3, 0.75]) { const q = u + (v - u) * t; box('iron', f, q - 0.018, q + 0.018, y0 - 0.05, y1 + 0.05, -0.035, 0, tint(0xa8a090)); box('iron', f, q - 0.02, q + 0.26, y + 1.1, y + 1.14, -0.02, 0.005, tint(0xa8a090)); } } continue; }
      const n = Math.round((B - A) / 0.27), w = (B - A) / n, r = reads(f); for (let i = 0; i < n; i++) { const u = A + i * w, V = [[u, -0.05], [u + w * 0.16, -0.012], [u + w * 0.5, -0.012], [u + w * 0.66, -0.05], [u + w, -0.05]]; for (let k = 0; k < 4; k++) { const [p, q] = r ? [V[k], V[k + 1]] : [V[k + 1], V[k]]; quad('corr', at(f, p[0], y0, p[1]), at(f, q[0], y0, q[1]), at(f, q[0], y1, q[1]), at(f, p[0], y1, p[1]), k === 0 ? sh(c, 1.08) : k === 2 ? sh(c, 0.85) : c, [p[0] * 0.3, y0 * 0.3, q[0] * 0.3, y1 * 0.3]); } }
      const u = A + 0.7 + R() * (B - A - 1.4); decal(R() < 0.6 ? 2 : 3, { ...f, p: f.p }, u, y + 1.3, 1.1, 1.1, R() * 6);
    }
  }
  function pile(n, x0, y, z0, x1, z1, h, [l, t, d], turn = 0) { // the same model, stacked in its box; l along x
    const W = x1 - x0, D = z1 - z0, nx = Math.max(1, Math.round(W / l)), nz = Math.max(1, Math.round(D / d)), ny = Math.max(1, Math.round(h / t)), w = W / nx, b = D / nz, e = h / ny;
    for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) props.push([n, x0 + (i + 0.5) * w, y + k * e, z0 + (j + 0.5) * b, { ry: turn + (R() < 0.5 ? Math.PI : 0) + (R() - 0.5) * 0.05, fit: turn ? [b * 0.99, e * 1.02, w * 0.99] : [w * 0.99, e * 1.02, b * 0.99] }]);
  }
  function pallet(x0, y, z0, x1, z1) {
    const c = [1.0, 1.9, 2.5]; for (let i = 0; i < 3; i++) { const z = z0 + (z1 - z0 - 0.1) * i / 2; block('door', x0, y, z, x1, y + 0.1, z + 0.1, sh(c, 0.7)); }
    const n = Math.round((x1 - x0) / 0.16); for (let i = 0; i < n; i++) { const w = (x1 - x0) / n; block('door', x0 + i * w + 0.02, y + 0.1, z0, x0 + (i + 1) * w - 0.01, y + 0.13, z1, sh(c, 0.75 + R() * 0.4)); }
  }
  function cement(x0, y, z0, x1, z1, h) {
    const n = Math.round((x1 - x0) / 1.5), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const a = x0 + i * w + 0.03, b = x0 + (i + 1) * w - 0.03; pallet(a, y, z0 + 0.02, b, z1 - 0.02); pile('cement_bag', a, y + 0.13, z0 + 0.03, b, z1 - 0.03, h - 0.13, [0.49, 0.19, 0.7]); }
  }
  // electricity cabin: brick, concrete slab, steel doors, louvres
  function cabin(x0, y, z0, x1, z1, h) {
    const i = 0.1; block('cast', x0 + 0.03, y, z0 + 0.03, x1 - 0.03, y + 0.22, z1 - 0.03, concD, 'ny'); block('cast', x0, y + h - 0.2, z0, x1, y + h, z1, conc); block('cast', x0 + 0.06, y + h - 0.26, z0 + 0.06, x1 - 0.06, y + h - 0.2, z1 - 0.06, concD);
    sides(x0, x1, z0, z1, i).forEach((f, k) => { const u = (f.a + f.b) / 2; wall('brick', f, f.a, f.b, y + 0.22, y + h - 0.2, 0, BRICK);
      if (k === 0 || k === 1) { for (const s of [-1, 1]) { box('corr', f, u + (s < 0 ? -0.62 : 0.01), u + (s < 0 ? -0.01 : 0.62), y + 0.22, y + 2.1, 0, 0.035, [0.55, 0.72, 0.62]); box('iron', f, u + s * 0.1 - 0.02, u + s * 0.1 + 0.02, y + 1.05, y + 1.25, 0.035, 0.07, tint(0x555555)); } decal(8, f, u - 0.32, y + 1.55, 0.36, 0.5, 0.03); }
      else for (let j = 0; j < 7; j++) box('iron', f, u - 0.5, u + 0.5, y + 1.35 + j * 0.09, y + 1.4 + j * 0.09, 0, 0.05, tint(0x7b7468));
      decal(R() < 0.5 ? 2 : 3, f, u + (R() - 0.5), y + 1.3, 1.1, 1.1, R() * 6); decal(10, f, u + 0.5, y + h - 0.7, 0.9, 1, 0); });
  }
  // news stand: shut, green panels, a roof with a rim, torn posters
  function kiosk(x0, y, z0, x1, z1, h) {
    const i = 0.16, GRN = [0.1, 0.27, 0.19]; block('stone_trim', x0 + 0.06, y, z0 + 0.06, x1 - 0.06, y + 0.24, z1 - 0.06, TRIM, 'ny'); block('iron', x0, y + h - 0.34, z0, x1, y + h - 0.14, z1, [0.55, 1.0, 0.75]); block('corr', x0 + 0.12, y + h - 0.14, z0 + 0.12, x1 - 0.12, y + h, z1 - 0.12, [0.6, 0.6, 0.55]);
    sides(x0, x1, z0, z1, i).forEach((f, k) => { const u = (f.a + f.b) / 2; wall('plaster_white', f, f.a, f.b, y + 0.24, y + h - 0.34, 0, GRN); for (const e of [f.a, f.b - 0.12]) box('iron', f, e, e + 0.12, y + 0.24, y + h - 0.34, 0, 0.06, [0.55, 1.0, 0.75]);
      if (k % 2 === 0) { box('rollshutter2', f, u - 0.82, u + 0.82, y + 0.95, y + 2.05, 0, 0.03, tint(0xc4b8a4)); box('iron', f, u - 0.9, u + 0.9, y + 0.86, y + 0.95, 0, 0.14, [0.6, 1.0, 0.8]); } else for (const [q, s] of [[8, -0.55], [9, 0.05], [7, 0.62]]) if (R() < 0.85) decal(q, f, u + s, y + 1.45 + R() * 0.12, 0.56, 0.78, (R() - 0.5) * 0.14);
      decal(R() < 0.5 ? 2 : 3, f, u + (R() - 0.5) * 0.8, y + 1.2, 1.1, 1.1, R() * 6); });
  }
  // the monument: steps, a die with mouldings, and what is left of the statue
  function monument(x0, y, z0, x1, z1, h) {
    const S = (i, a, b, m = 'stone_trim', c = [1.3, 1.3, 1.28]) => block(m, x0 + i, y + a, z0 + i, x1 - i, y + b, z1 - i, c, 'ny');
    S(0, 0, 0.26); S(0.14, 0.26, 0.5); S(0.3, 0.5, 0.66); S(0.38, 0.66, 1.92, 'stone', [1.25, 1.3, 1.4]); S(0.28, 1.92, 2.02); S(0.2, 2.02, 2.14);
    for (const f of sides(x0, x1, z0, z1, 0.38)) { const u = (f.a + f.b) / 2; box('stone_trim', f, u - 0.5, u + 0.5, y + 0.9, y + 1.65, 0, 0.03, [0.9, 0.9, 0.88]); decal(R() < 0.6 ? 2 : 0, f, u + (R() - 0.5) * 0.9, y + 1.25, 1.0, 1.0, R() * 6); }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, B = [0.42, 0.5, 0.46]; for (const [dx, q] of [[-0.22, 0.1], [0.24, -0.12]]) { const m = new THREE.Matrix4().compose(new THREE.Vector3(cx + dx, y + 2.33, cz + q), new THREE.Quaternion().setFromEuler(new THREE.Euler(q, 0, dx * 0.4)), new THREE.Vector3(1, 1, 1.1)); g('iron').add(new THREE.CylinderGeometry(0.13, 0.17, 0.42, 10), m, B); block('iron', cx + dx - 0.15, y + 2.14, cz + q - 0.16, cx + dx + 0.15, y + 2.24, cz + q + 0.34, B); } // two bronze boots
    for (let i = 0; i < 9; i++) { const s = 0.12 + R() * 0.2; chunk('stone', cx + (R() - 0.5) * 1.5, y + 2.17, cz + (R() - 0.5) * 1.5, s, s * 0.6, s, [1.2, 1.2, 1.2]); }
  }
  // stone planter, dead shrub, rubble
  function planter(x0, y, z0, x1, z1, h) {
    const t = 0.17, H = h - 0.08, c = [1.25, 1.25, 1.22]; block('stone_trim', x0 + 0.05, y, z0 + 0.05, x1 - 0.05, y + H - 0.12, z1 - 0.05, sh(c, 0.92), 'ny'); for (const [a, b, p, q] of [[x0, x1, z0, z0 + t], [x0, x1, z1 - t, z1], [x0, x0 + t, z0 + t, z1 - t], [x1 - t, x1, z0 + t, z1 - t]]) block('stone_trim', a, y + H - 0.12, p, b, y + H + 0.03, q, c);
    g('dark').quad([x0 + t, y + H - 0.04, z1 - t], [x1 - t, y + H - 0.04, z1 - t], [x1 - t, y + H - 0.04, z0 + t], [x0 + t, y + H - 0.04, z0 + t], [0, 1, 0], [0, 0, 1, 1], tint(0x7d6a50));
    for (let i = 0; i < 12; i++) { const s = 0.08 + R() * 0.16; chunk(R() < 0.4 ? 'brick' : 'cast', x0 + t + R() * (x1 - x0 - 2 * t), y + H, z0 + t + R() * (z1 - z0 - 2 * t), s, s * 0.6, s, R() < 0.4 ? BRICK : CAST); }
    for (let i = 0; i < 16; i++) { const p = [(x0 + x1) / 2 + (R() - 0.5) * 1.3, y + H - 0.05, (z0 + z1) / 2 + (R() - 0.5) * 0.4], q = [p[0] + (R() - 0.5) * 0.5, p[1] + 0.25 + R() * 0.4, p[2] + (R() - 0.5) * 0.4]; bar(p, q, 0.009, [0.2, 0.14, 0.09]); bar(q, [q[0] + (R() - 0.5) * 0.4, q[1] + R() * 0.2, q[2] + (R() - 0.5) * 0.3], 0.005, [0.2, 0.14, 0.09]); }
  }
  const BUILD = { twall, crates, container, cement, cabin, kiosk, monument, planter, bastion, sand: sandbags, ammo: (...b) => pile('wooden_military_crate', ...b, [1.2, 0.55, 0.6]), barrier: (...b) => pile('concrete_road_barrier_02', ...b, [1.2, 1.1, 0.6]) };
  ALT.COVERS.forEach(([x0, x1, z0, z1, h], i) => { const y = T.floorAt((x0 + x1) / 2, (z0 + z1) / 2), k = KIND[i % KIND.length]; addSolid(B3(x0, y, z0, x1, y + h, z1), SOLID[k] || 'concrete'); BUILD[k](x0, y, z0, x1, z1, h); });

  // ---------- rooms: beams under the ceilings ----------
  for (const ch in COVERED) for (const r of rects(T.g, c => c === ch)) {
    const [x0, x1, z0, z1] = world(r), y = LEVEL[ch] + CEIL, ax = x1 - x0 > z1 - z0, L = ax ? x1 - x0 : z1 - z0, n = Math.round(L / 2);
    for (let i = 1; i < n; i++) { const u = (ax ? x0 : z0) + i * L / n; ax ? block('cast', u - 0.11, y - 0.24, z0, u + 0.11, y, z1, concD, 'py') : block('cast', x0, y - 0.24, u - 0.11, x1, y, u + 0.11, concD, 'py'); }
  }

  // ---------- streets and rooms: what lies at the foot of the walls ----------
  const near = (x, z, m) => ALT.COVERS.some(([a, b, p, q]) => x > a - m && x < b + m && z > p - m && z < q + m), inRuelle = (x, z) => { const s = x < 0 ? 1 : -1; x *= s; z *= s; return x > -28.1 && x < -11.9 && z > 1.9 && z < 8.1; };
  // [model, distance from the wall to its centre, turn, height above the floor]
  const STREET = [['utility_box_02', 0.25, 0, 0], ['Barrel_02', 0.34, 1, 0], ['barrel_03', 0.4, 1, 0], ['Barrel_01', 0.36, 1, 0], ['trashbag', 0.36, 1, 0], ['trashbag', 0.36, 1, 0], ['metal_trash_can', 0.4, 0, 0], ['old_tyre', 0.45, 1, 0], ['wooden_crate_02', 0.34, 2, 0], ['plastic_crate_02', 0.34, 0, 0], ['portable_generator', 0.4, 0, 0], ['cardboard_box_01', 0.36, 1, 0], ['exterior_aircon_unit', 0.22, 0, 2.6], ['power_box_01', 0.2, 0, 1.4]];
  const ROOM = { cast: [['metal_tool_chest', 0.26, 0, 0], ['old_tyre', 0.42, 1, 0], ['old_tyre', 0.42, 1, 0], ['metal_jerrycan', 0.25, 0, 0], ['Barrel_01', 0.34, 1, 0], ['Barrel_02', 0.32, 1, 0], ['rusted_wheel_rim_01', 0.2, 0, 0], ['industrial_storage_cart', 0.45, 0, 0], ['portable_generator', 0.36, 0, 0], ['hand_truck', 0.4, 0, 0], ['power_box_01', 0.2, 0, 1.4]],
    plaster_white: [['plastic_crate_02', 0.3, 0, 0], ['plastic_crate_02', 0.3, 0, 0], ['cardboard_box_01', 0.32, 1, 0], ['cardboard_box_01', 0.32, 1, 0], ['wooden_crate_02', 0.34, 2, 0], ['wooden_crate_01', 0.26, 0, 0], ['hand_truck', 0.4, 0, 0], ['trashbag', 0.34, 1, 0], ['utility_box_02', 0.24, 0, 0]],
    plaster_peel: [['plastic_monobloc_chair_01', 0.42, 0, 0], ['cardboard_box_01', 0.32, 1, 0], ['wooden_crate_01', 0.26, 0, 0], ['trashbag', 0.34, 1, 0]] };
  for (const f of fronts) {
    const L = f.b - f.a, yaw = f.ax === 'x' ? (f.d > 0 ? 0 : Math.PI) : f.d * Math.PI / 2, set = f.indoor ? ROOM[f.indoor] : STREET;
    const ok = (u, m) => { if (u < f.a + 0.4 || u > f.b - 0.4) return null; const p = at(f, u, 0, 0.7); return near(p[0], p[2], m) || inRuelle(p[0], p[2]) || T.floorAt(p[0], p[2]) !== f.y ? null : at(f, u, f.y, 0); };
    for (let u = f.a + 0.6 + R() * 1.6; u < f.b - 0.5; u += 1.7 + R() * 2.6) { // two or three things together, then a gap
      if (!ok(u, 0.5)) continue; const k = R();
      if (k < 0.34) { const big = R() < 0.35 && !f.indoor; if (L > 2) heap(f.ax === 'x' ? u : f.p, f.ax === 'x' ? f.p : u, big ? 1.5 : 0.8, big ? 0.95 : 0.6, big ? 0.6 : 0.34, big ? 130 : 45, f, f.y); continue; }
      let w = u; for (let i = 0, n = 1 + ((R() * 3) | 0); i < n && ok(w, 0.5); i++) { const [m, o, t, h] = set[(R() * set.length) | 0]; if (h && f.holes.some(q => w > q[0] - 0.4 && w < q[1] + 0.4 && q[3] > h && q[2] < h + 0.9)) continue; const p = at(f, w, f.y + h, o); props.push([m, ...p, { ry: t === 1 ? R() * 6.28 : yaw + (t === 2 ? Math.PI / 2 : 0) + (h ? 0 : (R() - 0.5) * 0.25), ...(m === 'old_tyre' && R() < 0.6 ? { rx: -Math.PI / 2 } : {}), ...(m === 'exterior_aircon_unit' ? { fit: [0.72, 0.7, 0.34] } : {}) }]); w += 0.75 + R() * 0.25; }
    }
    if (f.indoor) { for (let i = 0; i < L / 5; i++) decal(R() < 0.5 ? 2 : 5, f, f.a + 0.9 + R() * Math.max(0, L - 1.8), f.y + 1.2 + R(), 1.4, 1.4, R() * 6); if (L > 3 && R() < 0.7) decal(R() < 0.5 ? 8 : 7, f, f.a + 0.8 + R() * (L - 1.6), f.y + 1.6, 0.6, 0.84, (R() - 0.5) * 0.12); }
    else if (L > 3) for (let i = 0; i < L / 9; i++) { const u = f.a + 0.5 + R() * (L - 1); if (f.holes.every(q => u < q[0] - 0.35 || u > q[1] + 0.35 || q[2] > 2.2)) decal(R() < 0.6 ? 8 : 7, f, u, f.y + 1.6, 0.6, 0.84, (R() - 0.5) * 0.12); }
  }
  for (let i = 0; i < 900; i++) { // loose lumps, thicker near the walls, too low to trip over
    const x = -39.5 + R() * 79, z = -29.5 + R() * 59, y = T.levelCell(x, z), s = 0.06 + R() * R() * 0.2; if (y == null || y !== T.floorAt(x, z) || near(x, z, 0.15) || inRuelle(x, z)) continue;
    chunk(R() < 0.4 ? 'brick' : 'cast', x, y + s * 0.16, z, s, s * 0.45, s * 0.75, R() < 0.4 ? BRICK : CAST); }
  for (const s of [1, -1]) for (const [x0, y0, z0, x1, y1, z1] of [[-37, 5.7, -27.9, -35.5, 6, -20.4], [-26, 5.8, -27.9, -24, 5.7, -20.1], [-24, 5.8, -27.9, -13, 5.7, -20.1], [-31, 5.8, 23.9, -26, 5.7, 16.2], [-20, 5.8, 23.9, -12, 5.6, 16.2], [-37.9, 5.8, -4, -28.1, 5.9, 0.5], [-37.9, 5.7, 6, -28.1, 5.4, 1], [-11.9, 5.8, -9, -2.1, 9.6, -1.8], [-11.9, 5.8, 1, -2.1, 9.5, 0.5], [-5, 5.8, -12.1, -1, 9.6, -2.1]]) lines.push(['~cable', x0 * s, y0, z0 * s, x1 * s, y1, z1 * s]);
  smokes.push([-34, 6, 26, 1.6], [24, 6, -26, 1.5], [30, 6, 22, 1.1]);

  ruelle(false);
  // the east Ruelle: drawn at the same place, then everything it added is turned by 180 degrees around the centre
  const mark = {}; for (const n in G) mark[n] = G[n].p.length; const nP = props.length, nD = decals.length, nC = craters.length, nL = lines.length;
  ruelle(true);
  for (const n in G) for (let i = mark[n] || 0; i < G[n].p.length; i += 3) { G[n].p[i] *= -1; G[n].p[i + 2] *= -1; G[n].n[i] *= -1; G[n].n[i + 2] *= -1; }
  for (const p of props.slice(nP)) { p[1] *= -1; p[3] *= -1; p[4] = { ...p[4], ry: (p[4].ry || 0) + Math.PI }; }
  for (const d of decals.slice(nD)) for (const k of [1, 3, 4, 6]) d[k] *= -1;
  for (const c of craters.slice(nC)) for (const k of [0, 2, 3, 4]) c[k] *= -1;
  for (const l of lines.slice(nL)) for (const k of [1, 3, 4, 6]) l[k] *= -1;
  // The sample street. North side z = 2 (two buildings and the Coupe between them), south side z = 8 (stair wall, Galerie, stair wall).
  // east = the second one, turned by 180 degrees afterwards: other shops, other colours, other litter, so nobody mixes the two up.
  function ruelle(east) {
    const N = { ax: 'x', p: 2, d: 1 }, S = { ax: 'x', p: 8, d: -1 }, S0 = { ...S, a: -28, b: -22 }, S1 = { ...S, a: -22, b: -14 }, S2 = { ...S, a: -14, b: -8 };
    // Galerie: a row of shops under the arcade
    const c = east ? [0.62, 1.12, 1.35] : [1.14, 1.44, 1.55], holes = [[-21.6, -19.5, east ? 0.75 : 0.02, 2.45, east ? 'boards' : 'shutter'], [-19.0, -17.9, 0.02, 2.3, 'door'], [-17.4, -15.4, east ? 0.02 : 0.75, 2.4, east ? 'shutter' : 'boards']];
    skin(S1, 'plaster_peel', c, 0, 3, holes); for (const u of [-21.85, -19.25, -17.65, -15.1, -14.12]) box('stone_trim', S, u - 0.13, u + 0.13, 0, 2.72, 0, 0.06, tint(0xe2d5c0));
    box('stone_trim', S, -22, -14, 2.72, 2.98, 0, 0.09, tint(0xe2d5c0)); belt(S1, 3.35, conc);
    for (let u = -21.7; u < -15.2; u += 0.62) if (R() < 0.75) { const a = at(S, u, 2.72, 0.03), b = at(S, u + (R() - 0.5) * 0.1, 2.62 - R() * 0.1, 0.75 + R() * 0.1); bar(a, b, 0.012, tint(0x6b6257)); } // what is left of the awning
    scars(S1, holes, 0.2, 2.7, 1.3);
    // stair walls: bare concrete, marked by the fighting
    for (const f of [S0, S2]) { scars(f, [], 0.1, 3.9, 2.6); wall('cast', f, f.a, f.b, 0, 0.35, 0.012, concD); }
    decal(8, S, -23.1, 1.55, 0.62, 0.87, 0.03); decal(8, S, -22.45, 1.5, 0.62, 0.87, -0.04); decal(7, S, -13.3, 1.6, 0.6, 0.84, 0.05); decal(8, N, -25.98, 1.6, 0.6, 0.84, -0.05);
    // rubble at the foot of the broken corners, knee-high
    heap(-23.1, 2, 1.7, 1.15, 0.7, 260, N); heap(-17.2, 2, 1.0, 0.8, 0.45, 100, N); heap(-13.0, 2, 1.1, 0.9, 0.55, 110, N); heap(-26.9, 8, 1.2, 0.8, 0.5, 110, S); heap(-10.4, 8, 1.2, 0.8, 0.45, 90, S);
    for (let i = 0; i < 130; i++) { // loose lumps all along the street, too low to trip over
      const x = -28 + R() * 16, z = 2.3 + (R() < 0.5 ? R() ** 1.7 : 1 - R() ** 1.7) * 5.4, s = 0.07 + R() * R() * 0.2; if (z > 5.2 && x > -15.2) continue;
      chunk(R() < 0.4 ? 'brick' : 'cast', x, s * 0.16, z, s, s * 0.45, s * 0.75, R() < 0.4 ? BRICK : CAST); }
    const pole = new THREE.CylinderGeometry(0.085, 0.12, 6.4, 9, 6), pm = new THREE.Matrix4().compose(new THREE.Vector3(-22.55, 3.05, 2.42), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.085, 0, -0.14)), new THREE.Vector3(1, 1, 1)); g('door').add(pole, pm, WOOD, 1.2); // utility pole, leaning on the corner
    heap(-22, 0.6, 1.1, 0.7, 0.5, 80, { ax: 'z', p: -22, d: 1 }); heap(-18, -1.2, 1.2, 0.7, 0.5, 80, { ax: 'z', p: -18, d: -1 });
    // things left behind, all against a wall
    const P = (n, x, z, ry, o = {}) => props.push([n, x, 0, z, { ry, ...o }]);
    if (east) {
      P('utility_box_02', -25.6, 2.28, 0); P('Barrel_02', -26.6, 2.4, 0.3); P('barrel_03', -27.3, 2.45, 1.3); P('plastic_crate_02', -24.7, 2.4, 0.2); P('trashbag', -16.4, 2.4, 0.9); P('wooden_crate_02', -15.2, 2.42, Math.PI / 2 + 0.06); P('rusted_wheel_rim_01', -13.6, 2.3, 0.1, { rx: -0.3 });
      P('hand_truck', -21.75, 7.62, 0.12); P('cardboard_box_01', -18.8, 7.62, 0.2); P('metal_trash_can', -15.1, 7.62, 3.0);
    } else {
      P('old_tyre', -26.2, 2.42, 0.2, { rx: -1.2 }); P('old_tyre', -25.6, 2.5, 1.1); P('metal_trash_can', -24.75, 2.42, 0.1); P('trashbag', -16.1, 2.4, 0.5); P('trashbag', -15.6, 2.45, 2.1); P('cardboard_box_01', -15.0, 2.4, 0.3); P('trashbag', -21.72, 7.6, 1.6);
      P('plastic_monobloc_chair_01', -18.6, 7.55, 2.6, { rx: 0 }); P('wooden_crate_01', -17.0, 7.68, 0.05); P('Barrel_01', -27.4, 2.42, 0.4);
      props.push(['power_box_01', -24.05, 1.45, 2.2, { ry: 0 }], ['exterior_aircon_unit', -26.0, 3.55, 2.22, { ry: 0, fit: [0.72, 0.7, 0.34] }], ['exterior_aircon_unit', -14.0, 3.55, 2.22, { ry: 0, fit: [0.72, 0.7, 0.34] }]);
    }
    for (const [x0, y0, x1, y1] of [[-27, 6.0, -25.6, 6.6], [-22.1, 6.0, -21.4, 7.0], [-22.1, 5.9, -16.2, 6.6], [-22.1, 5.8, -26.9, 4.1], [-16.8, 5.7, -17.8, 6.9], [-13.4, 5.7, -13.2, 4.6]]) lines.push(['~cable', x0, y0, 2.05, x1, y1, 7.9]);
    bar(at(N, -24.05, 0.1, 0.05), at(N, -24.05, 5.7, 0.05), 0.03, tint(0x8f8a80)); bar(at(S, -14.35, 0.05, 0.05), at(S, -14.35, 6.4, 0.05), 0.035, tint(0x8f8a80));
  }
}
