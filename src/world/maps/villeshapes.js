// Rounded shapes and vehicles of « Centre-ville » (villelook.js), drawn into the merged geometry of build.js.
import * as THREE from 'three';

const W = [1, 1, 1], DARK = [0.35, 0.35, 0.36], sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// Upright block with round corners (radius r) and a rounded upper edge (b), UVs in metres like Geo.box. under: closed below
export function slab(H, x0, y0, z0, x1, y1, z1, r, c = W, b = 0, seg = 3, under = false) {
  r = Math.max(0.004, Math.min(r, (x1 - x0) / 2 - 0.001, (z1 - z0) / 2 - 0.001)); const T = 1 / H.tile, P = [], put = (p, y, n, up, e, s) => { const l = Math.hypot(1, up); H.p.push(p[0] - p[2] * e, y, p[1] - p[3] * e); H.n.push(n[2] / l, up / l, n[3] / l); H.u.push(s * T, y * T); H.c.push(c[0], c[1], c[2]); };
  for (const [cx, cz, a] of [[x1 - r, z1 - r, 0], [x0 + r, z1 - r, 1], [x0 + r, z0 + r, 2], [x1 - r, z0 + r, 3]]) for (let i = 0; i <= seg; i++) { const t = (a + i / seg) * Math.PI / 2, u = Math.cos(t), v = Math.sin(t); P.push([cx + u * r, cz + v * r, u, v]); }
  const n = P.length, S = [0]; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; S.push(S[i] + Math.hypot(p[0] - q[0], p[1] - q[1])); }
  const rings = b ? [[y0, 0, 0], [y1 - b, 0, 0], [y1 - b * 0.3, b * 0.3, 1], [y1, b, 6]] : [[y0, 0, 0], [y1, 0, 0]];
  for (let k = 0; k + 1 < rings.length; k++) { const [ya, ea, na] = rings[k], [yb, eb, nb] = rings[k + 1]; for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n]; put(q, ya, q, na, ea, -S[i + 1]); put(p, ya, p, na, ea, -S[i]); put(p, yb, p, nb, eb, -S[i]); put(q, ya, q, na, ea, -S[i + 1]); put(p, yb, p, nb, eb, -S[i]); put(q, yb, q, nb, eb, -S[i + 1]); } }
  for (const [y, e, s] of under ? [[y1, b, 1], [y0, 0, -1]] : [[y1, b, 1]]) for (let i = 1; i + 1 < n; i++) for (const k of s > 0 ? [0, i + 1, i] : [0, i, i + 1]) { const p = P[k], x = p[0] - p[2] * e, z = p[1] - p[3] * e; H.p.push(x, y, z); H.n.push(0, s, 0); H.u.push(x * T, -z * T); H.c.push(c[0], c[1], c[2]); }
}

// skin over a row of outlines, smooth shaded; caps: both ends closed
export function loft(t, m, S, c = W, caps = false) { const H = t.g(m), nj = S.length, ni = S[0].length, N = S.map((q, j) => q.map((_, i) => { const u = q[Math.max(0, i - 1)], v = q[Math.min(ni - 1, i + 1)], x = S[Math.max(0, j - 1)][i], y = S[Math.min(nj - 1, j + 1)][i]; return new THREE.Vector3(v[0] - u[0], v[1] - u[1], v[2] - u[2]).cross(new THREE.Vector3(x[0] - y[0], x[1] - y[1], x[2] - y[2])).normalize().negate(); }));
  const mid = N[nj >> 1][ni >> 1], sg = mid.y < 0 ? -1 : 1, put = (j, i, n = N[j][i], k = sg) => { H.p.push(...S[j][i]); H.n.push(n.x * k, n.y * k, n.z * k); H.u.push(0, 0); H.c.push(...c); };
  for (let j = 0; j + 1 < nj; j++) for (let i = 0; i + 1 < ni; i++) for (const [a, b] of [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]) put(j + a, i + b);
  if (caps) for (const [j, x] of [[0, 1], [nj - 1, -1]]) { const n = new THREE.Vector3(x, 0, 0); for (let i = 1; i + 1 < ni; i++) for (const k of x > 0 ? [0, i + 1, i] : [0, i, i + 1]) put(j, k, n, 1); } }

// outline of a body at x: rounded upper edges (r), sides leaning in towards the roof (k: width of the roof)
const ring = (x, w, y0, y1, r, k = 1) => { const wt = w * k, a = [[w - 0.05, y0], [w, y0 + 0.09], [w, y0 + (y1 - y0) * 0.38], [w + (wt - w) * 0.55, y0 + (y1 - y0) * 0.66], [wt, y1 - r]]; for (let i = 1; i <= 4; i++) { const t = i / 4 * Math.PI / 2; a.push([wt - r + r * Math.cos(t), y1 - r + r * Math.sin(t)]); } a.push([(wt - r) * 0.5, y1 + 0.012]); return [...a.map(([z, y]) => [x, y, z]), ...a.slice().reverse().map(([z, y]) => [x, y, -z])]; };
const upper = (row, dx, dy) => row.slice(4, -4).map(([x, y, z]) => [x + dx, y + dy, z * 0.985]); // the part of an outline that a windscreen covers

// Vehicles that no free model gave: along x, front at +x, on the ground, L long and WD wide. Paint, glass and trims are layers over one smooth body
export function createVehicles({ WHITE, STEEL, SIGNS, col }) {
  function wheels(t, xs, w, r) { for (const x of xs) for (const s of [-1, 1]) { const M = new THREE.Matrix4().makeTranslation(x, r + 0.01, s * (w - 0.004));
    t.tube('rubber', [x, r + 0.02, s * (w - 0.22)], [x, r + 0.02, s * (w + 0.003)], r + 0.075, [0.25, 0.25, 0.25], 22); t.g('rubber').add(new THREE.TorusGeometry(r + 0.085, 0.032, 4, 12, Math.PI), M, [1.5, 1.5, 1.5]); // arch
    t.g('rubber').add(new THREE.TorusGeometry(r - 0.075, 0.085, 7, 18), new THREE.Matrix4().makeTranslation(x, r + 0.005, s * (w - 0.06)), [1.2, 1.2, 1.2]); t.tube('steel', [x, r, s * (w - 0.12)], [x, r, s * (w - 0.03)], r - 0.12, sh(STEEL, 0.7), 20, r - 0.1);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; t.tube('rail', [x + Math.cos(a) * 0.05, r + Math.sin(a) * 0.05, s * (w - 0.015)], [x + Math.cos(a) * (r - 0.14), r + Math.sin(a) * (r - 0.14), s * (w - 0.025)], 0.028, sh(STEEL, 0.9), 5); } t.tube('rail', [x, r, s * (w - 0.04)], [x, r, s * (w + 0.004)], 0.065, STEEL, 10); } }
  const ball = (t, m, x, y, z, a, b, d, c = W) => t.g(m).add(new THREE.SphereGeometry(1, 12, 8), new THREE.Matrix4().makeScale(a, b, d).setPosition(x, y, z), c);
  const lights = (t, a, w, y, back = y + 0.15) => { for (const s of [-1, 1]) { ball(t, 'rail', a - 0.085, y, s * (w - 0.3), 0.1, 0.095, 0.2, sh(STEEL, 0.8)); ball(t, 'led', a - 0.05, y, s * (w - 0.32), 0.082, 0.055, 0.13); ball(t, 'feu', -a + 0.012, back, s * (w - 0.1), 0.03, 0.2, 0.06); } };
  const plate = (t, x, y, d) => { t.box('panel', Math.min(x, x + d * 0.012), y, -0.26, Math.max(x, x + d * 0.012), y + 0.11, 0.26, [1.1, 1.1, 1.05]); };
  const mirror = (t, x, y, w) => { for (const s of [-1, 1]) { t.tube('rubber', [x, y - 0.08, s * (w - 0.03)], [x, y, s * (w + 0.06)], 0.018, W, 6); ball(t, 'rubber', x, y + 0.08, s * (w + 0.05), 0.045, 0.14, 0.055, [1.4, 1.4, 1.4]); } };

  function van(t, L, WD, i) { const a = L / 2, w = WD / 2 - 0.05, c = WHITE, band = [col(0x1d5a8c), col(0xb4471f), col(0x2f6a48)][i % 3];
    const S = [[a, 0.84, 0.86, 0.12], [a - 0.05, 0.9, 0.98, 0.14], [a - 0.2, 0.96, 1.08, 0.14], [a - 0.55, 1, 1.2, 0.13], [a - 0.68, 1, 1.28, 0.13], [a - 1.0, 1, 1.74, 0.16], [a - 1.32, 1, 2.16, 0.2], [a - 1.6, 1, 2.38, 0.22], [a - 2, 1, 2.45, 0.2], [0, 1, 2.47, 0.18], [-a + 0.2, 1, 2.46, 0.17], [-a + 0.05, 0.985, 2.43, 0.16], [-a, 0.965, 2.38, 0.14]], R = S.map(([x, k, y, r]) => ring(x, w * k, 0.3, y, r, 1 - 0.09 * Math.max(0, y - 1.1)));
    loft(t, 'laque', R, c, true); loft(t, 'vitre', R.slice(4, 7).map(q => upper(q, 0.012, 0.012)));
    t.hull('vitre', [[a - 0.98, 1.32, w - 0.006], [a - 1.42, 2.02, w - 0.055], [a - 2.02, 2.02, w - 0.055], [a - 2.02, 1.28, w - 0.004]]); t.hull('rubber', [[a - 0.94, 1.27, w - 0.012], [a - 1.4, 2.07, w - 0.064], [a - 2.07, 2.07, w - 0.064], [a - 2.07, 1.23, w - 0.01]], [0.7, 0.7, 0.7]);
    slab(t.g('rubber'), a - 0.22, 0.27, -w * 0.94, a + 0.03, 0.52, w * 0.94, 0.1, [1.6, 1.6, 1.6], 0.05); slab(t.g('rubber'), -a - 0.03, 0.27, -w * 0.97, -a + 0.2, 0.5, w * 0.97, 0.06, [1.6, 1.6, 1.6], 0.05); t.box('rubber', -a + 0.2, 0.2, -w + 0.1, a - 0.2, 0.34, w - 0.1);
    for (let k = 0; k < 3; k++) t.box('rubber', a - 0.04, 0.58 + k * 0.075, -0.46, a + 0.012, 0.62 + k * 0.075, 0.46); lights(t, a, w, 0.76, 0.98); plate(t, a + 0.03, 0.34, 1); plate(t, -a - 0.002, 0.72, -1); mirror(t, a - 1.0, 1.38, w);
    for (const s of [-1, 1]) { const z = o => [s * (w + o) - 0.004, s * (w + o) + 0.004], B = (m, x0, y0, x1, y1, o, q) => t.box(m, x0, y0, Math.min(...z(o)), x1, y1, Math.max(...z(o)), q); B('panel', -a + 0.24, 0.86, a - 2.4, 1.02, 0, band); B('panel', -a + 0.24, 1.05, a - 2.4, 1.09, 0, sh(band, 0.6)); B('rubber', -a + 0.55, 0.52, a - 1.35, 0.6, 0.004, [1.6, 1.6, 1.6]);
      for (const x of [a - 1.02, a - 2.1, a - 3.35]) B('rubber', x, 0.42, x + 0.012, x === a - 1.02 ? 1.3 : 1.35, -0.001); B('rubber', a - 3.3, 1.5, -a + 0.3, 1.516, -0.034); B('rail', a - 1.95, 1.1, a - 1.75, 1.14, 0.012, STEEL); B('rail', a - 2.32, 1.12, a - 2.14, 1.16, 0.012, STEEL);
      t.box('rubber', -a - 0.004, 1.35, s * 0.44 - 0.3, -a + 0.012, 1.95, s * 0.44 + 0.3, W); t.box('vitre', -a - 0.007, 1.39, s * 0.44 - 0.26, -a + 0.012, 1.91, s * 0.44 + 0.26); }
    t.box('rubber', -a - 0.006, 0.52, -0.008, -a + 0.01, 2.32, 0.008); t.box('rail', -a - 0.03, 1.1, 0.05, -a, 1.24, 0.08, STEEL); wheels(t, [a - 0.92, -a + 0.95], w, 0.35); }

  function truck(t, L, WD, i) { const a = L / 2, w = WD / 2 - 0.05, c = [col(0x7e1a1c), col(0x274a78)][i % 2], cab = a - 1.72;
    const R = [[a, 0.9, 0.98, 0.12], [a - 0.04, 0.95, 1.18, 0.13], [a - 0.12, 0.98, 1.32, 0.14], [a - 0.3, 1, 1.86, 0.18], [a - 0.46, 1, 2.26, 0.2], [a - 0.7, 1, 2.46, 0.2], [a - 1.2, 1, 2.52, 0.18], [cab + 0.06, 1, 2.52, 0.17], [cab, 0.97, 2.46, 0.15]].map(([x, k, y, r]) => ring(x, w * k * 0.97, 0.42, y, r, 1 - 0.07 * Math.max(0, y - 1.2)));
    loft(t, 'laque', R, c, true); loft(t, 'vitre', R.slice(2, 5).map(q => upper(q, 0.014, 0.008)));
    t.hull('rubber', [[a - 0.32, 1.36, w * 0.97 - 0.006], [a - 0.56, 2.16, w * 0.93], [a - 1.32, 2.16, w * 0.93], [a - 1.32, 1.36, w * 0.97 - 0.006]]); t.hull('vitre', [[a - 0.38, 1.41, w * 0.97], [a - 0.59, 2.11, w * 0.935 + 0.004], [a - 1.27, 2.11, w * 0.935 + 0.004], [a - 1.27, 1.41, w * 0.97]]);
    slab(t.g('panel'), -a, 0.9, -w, cab - 0.1, 2.97, w, 0.05, WHITE, 0.03, 2, true); for (const s of [-1, 1]) { for (let x = -a + 0.3; x < cab - 0.3; x += 0.46) t.box('steel', x, 0.98, s * w - 0.014, x + 0.05, 2.88, s * w + 0.014, sh(WHITE, 0.75)); t.box('steel', -a, 0.88, s * w - 0.02, cab - 0.1, 1.0, s * w + 0.02, sh(STEEL, 0.8)); t.box('steel', -a, 2.86, s * w - 0.02, cab - 0.1, 2.96, s * w + 0.02, sh(STEEL, 0.8));
      const x0 = -a + 0.5, x1 = cab - 0.6, v = SIGNS(i), z = s * (w + 0.018), [l, r] = s > 0 ? [x0, x1] : [x1, x0]; t.box('panel', x0 - 0.06, 1.5, s * (w + 0.014) - 0.002, x1 + 0.06, 1.5 + 0.17 * (x1 - x0) + 0.12, s * (w + 0.014) + 0.002, [0.05, 0.05, 0.055]); t.g('enseignes').quad([l, 1.56, z], [r, 1.56, z], [r, 1.56 + 0.17 * (x1 - x0), z], [l, 1.56 + 0.17 * (x1 - x0), z], [0, 0, s], v, W);
      for (let k = 0; k < 3; k++) t.box('steel', -a + 1.75, 0.45 + k * 0.13, s * (w - 0.06) - 0.012, cab - 0.25, 0.51 + k * 0.13, s * (w - 0.06) + 0.012, sh(STEEL, 0.7)); // side guard
      t.box('rubber', a - 0.66, 1.0, s * w * 0.97 - 0.004, a - 0.648, 2.1, s * w * 0.97 + 0.003); t.box('rail', a - 1.2, 1.16, s * w * 0.97 - 0.006, a - 1.0, 1.2, s * w * 0.97 + 0.014, STEEL); slab(t.g('steel'), a - 1.55, 0.4, s > 0 ? w - 0.3 : -w + 0.02, a - 1.05, 0.62, s > 0 ? w - 0.02 : -w + 0.3, 0.03, DARK); }
    t.box('steel', -a + 0.05, 0.6, -w + 0.45, cab + 0.2, 0.9, w - 0.45, DARK); slab(t.g('rubber'), a - 0.2, 0.38, -w * 0.95, a + 0.03, 0.72, w * 0.95, 0.1, [1.7, 1.7, 1.7], 0.05); for (let k = 0; k < 4; k++) t.box('rubber', a - 0.03, 0.8 + k * 0.08, -0.6, a + 0.012, 0.84 + k * 0.08, 0.6);
    lights(t, a + 0.02, w, 0.84, 0.72); plate(t, a + 0.03, 0.44, 1); plate(t, -a - 0.02, 0.6, -1); mirror(t, a - 0.42, 1.62, w); t.box('steel', -a, 0.5, -w + 0.1, -a + 0.08, 0.62, w - 0.1, DARK); for (const z of [-0.55, 0, 0.55]) t.box('rail', -a - 0.02, 1.0, z - 0.015, -a + 0.01, 2.86, z + 0.015, STEEL);
    wheels(t, [a - 0.82, -a + 1.1], w - 0.02, 0.43); }

  function bus(t, L, WD, i, line) { const a = L / 2, w = WD / 2 - 0.05, c = col(0x2f7f8c), S = [[a, 0.93, 0.2], [a - 0.05, 0.97, 0.22], [a - 0.18, 1, 0.24], [a - 0.5, 1, 0.24], [0, 1, 0.24], [-a + 0.3, 1, 0.24], [-a + 0.08, 0.985, 0.22], [-a, 0.96, 0.2]], tops = [2.62, 2.8, 2.9, 2.95, 2.95, 2.95, 2.9, 2.8];
    loft(t, 'laque', S.map(([x, k, r], j) => ring(x, w * k, 0.32, tops[j], r, 0.965)), WHITE, true);
    for (const s of [-1, 1]) { const y0 = 1.0, B = (m, x0, ya, x1, yb, o0, o1, q) => t.box(m, x0, ya, Math.min(s * (w + o0), s * (w + o1)), x1, yb, Math.max(s * (w + o0), s * (w + o1)), q);
      B('laque', -a + 0.1, 0.34, a - 0.2, 0.96, -0.02, 0.008, c); B('panel', -a + 0.1, 0.96, a - 0.2, 0.99, -0.02, 0.012, sh(WHITE, 0.9)); B('rubber', -a + 0.14, y0 + 0.02, a - 0.22, 2.44, -0.06, 0.0, [0.8, 0.8, 0.8]);
      const n = Math.round((L - 0.5) / 1.3), p = (L - 0.5) / n; for (let k = 0; k < n; k++) { const x0 = -a + 0.2 + k * p, door = s > 0 && (k === n - 1 || k === (n >> 1)); if (door) { B('rubber', x0 + 0.03, 0.4, x0 + p - 0.03, 2.44, -0.02, 0.016, [1.2, 1.2, 1.2]); for (const e of [0, 1]) B('vitre', x0 + 0.09 + e * (p / 2 - 0.02), 0.52, x0 + p / 2 - 0.04 + e * (p / 2 - 0.05), 2.34, 0, 0.022); }
        else { B('vitre', x0 + 0.05, y0 + 0.08, x0 + p - 0.03, 2.38, -0.02, 0.008); B('rubber', x0 + 0.05, 1.96, x0 + p - 0.03, 1.985, 0, 0.012); } }
      ball(t, 'rubber', a - 0.02, 2.2, s * (w + 0.0), 0.07, 0.17, 0.07, [1.4, 1.4, 1.4]); }
    slab(t.g('rubber'), a - 0.12, 1.02, -w * 0.9, a + 0.014, 2.5, w * 0.9, 0.09, [0.8, 0.8, 0.8], 0.03); slab(t.g('vitre'), a - 0.12, 1.08, -w * 0.87, a + 0.022, 2.34, w * 0.87, 0.09, W, 0.02); slab(t.g('laque'), a - 0.12, 0.5, -w * 0.94, a + 0.012, 0.98, w * 0.94, 0.1, c, 0.02); slab(t.g('vitre'), -a - 0.014, 1.25, -w * 0.8, -a + 0.1, 2.3, w * 0.8, 0.06, W, 0.02); slab(t.g('laque'), -a - 0.01, 0.5, -w * 0.94, -a + 0.1, 1.1, w * 0.94, 0.08, c, 0.02);
    { const x = a + 0.026; t.g('ecrans').quad([x, 2.36, w * 0.7], [x, 2.36, -w * 0.7], [x, 2.36 + 0.13, -w * 0.7], [x, 2.36 + 0.13, w * 0.7], [1, 0, 0], line, W); }
    slab(t.g('rubber'), a - 0.2, 0.28, -w * 0.95, a + 0.03, 0.5, w * 0.95, 0.12, [1.6, 1.6, 1.6], 0.05); slab(t.g('rubber'), -a - 0.03, 0.28, -w * 0.95, -a + 0.2, 0.5, w * 0.95, 0.1, [1.6, 1.6, 1.6], 0.05); slab(t.g('panel'), -a + 0.8, 2.93, -0.72, -a + 3, 3.06, 0.72, 0.2, sh(WHITE, 0.92), 0.06); for (const s of [-1, 1]) t.box('laque', a - 2.6, 2.94, s * 0.6 - 0.02, a - 0.9, 3, s * 0.6 + 0.02, STEEL);
    lights(t, a + 0.03, w, 0.72, 0.8); plate(t, a + 0.03, 0.36, 1); plate(t, -a - 0.03, 0.36, -1); for (const s of [-1, 1]) t.tube('rubber', [a + 0.03, 1.1, s * 0.12], [a + 0.034, 1.75, s * 0.62], 0.012, W, 5); wheels(t, [a - 2.1, -a + 1.75], w, 0.46); }
  return { van, truck, bus };
}
