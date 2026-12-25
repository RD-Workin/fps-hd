// Vehicles and equipment of « Station polaire ». A cover of the plan (COVERS, 7th value) keeps its box for the players' feet and
// is drawn as one of these, filling the box as much as the real thing allows: bullets and eyes meet what is drawn.
// A model is written lying along x, centred, on the floor (y = 0), for a box of L x H x W metres; `kit` turns it into place.
// The twin of a cover (the plan is turned by 180 degrees) gets the same model, turned too.
import * as THREE from 'three';
import { Geo } from '../build.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k], W1 = [1, 1, 1];

export function createKit(target, TILE, C) {
  const { ORANGE, WHITE, SLATE, YELLOW, DARK, NAVY, RED, SNOW } = C;

  function parts() {
    const G = {}, g = m => (G[m] ||= new Geo(TILE[m] || 2)), t = {
      G, g,
      box: (m, x0, y0, z0, x1, y1, z1, c = W1, skip = '') => g(m).box(x0, y0, z0, x1, y1, z1, c, skip),
      // cylinder from a to b
      tube(m, a, b, r, c = W1, seg = 10, r2 = r) { V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = V.length(); Q.setFromUnitVectors(UP, V.normalize()); g(m).add(new THREE.CylinderGeometry(r2, r, l, seg), new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q, ONE), c); },
      // convex outline [x, y, half width] seen from the side, counter-clockwise, drawn across z
      hull(m, pts, c = W1, zc = 0) {
        const H = g(m), T = 1 / H.tile, tri = (a, b, d) => { const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize(); for (const p of [a, b, d]) { H.p.push(p.x, p.y, p.z); H.n.push(n.x, n.y, n.z); H.u.push((Math.abs(n.x) > 0.7 ? p.z : p.x) * T, (Math.abs(n.y) > 0.7 ? p.z : p.y) * T); H.c.push(...c); } };
        const f = pts.map(([x, y, w]) => new THREE.Vector3(x, y, zc + w)), b = pts.map(([x, y, w]) => new THREE.Vector3(x, y, zc - w)), n = pts.length;
        for (let i = 1; i + 1 < n; i++) { tri(f[0], f[i], f[i + 1]); tri(b[0], b[i + 1], b[i]); }
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(f[i], b[i], b[j]); tri(f[i], b[j], f[j]); }
      },
      snow(x0, x1, z0, z1, y, h = 0.12) { const e = Math.min(0.14, (x1 - x0) / 4, (z1 - z0) / 4); // rounded blanket: a low truncated pyramid
        const a = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([x, z]) => [x, y, z]), b = [[x0 + e, z1 - e], [x1 - e, z1 - e], [x1 - e, z0 + e], [x0 + e, z0 + e]].map(([x, z]) => [x, y + h, z]), N = [[0, 0.75, 0.66], [0.66, 0.75, 0], [0, 0.75, -0.66], [-0.66, 0.75, 0]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g('snow').quad(a[i], a[j], b[j], b[i], N[i], [0, 0, 0.4, 0.05], SNOW); } g('snow').quad(b[0], b[1], b[2], b[3], [0, 1, 0], [x0 / 4, -z1 / 4, x1 / 4, -z0 / 4], SNOW); },
    };
    return t;
  }

  const drum = (t, x, y, z, h, c, snow) => { const r = 0.285; t.tube('panel', [x, y, z], [x, y + h, z], r, c, 12); for (const k of [0.02, 0.35, 0.65, 0.97]) t.tube('panel', [x, y + h * k - 0.012, z], [x, y + h * k + 0.014, z], r + 0.014, sh(c, 0.8), 12); if (snow) t.tube('snow', [x, y + h + 0.01, z], [x, y + h + 0.07, z], r, SNOW, 12, r * 0.7); else t.tube('steel', [x + 0.14, y + h, z], [x + 0.14, y + h + 0.03, z], 0.035, DARK, 8); };
  const pallet = (t, x0, x1, z0, z1, y) => { t.box('steel', x0, y + 0.09, z0, x1, y + 0.12, z1, sh(SLATE, 0.7)); for (const k of [0, 0.44, 0.88]) t.box('steel', x0 + (x1 - x0) * k, y, z0, x0 + (x1 - x0) * (k + 0.12), y + 0.09, z1, DARK, 'py'); };
  const DRUMS = [NAVY, RED, NAVY, YELLOW, SLATE, RED];

  const MODELS = {
    snowmobile(t, L, W, H, snow) { const k = L / 2.5, X = x => x * k, c = ORANGE;
      t.hull('rubber', [[X(-1.02), 0.02, 0.24], [X(0.25), 0.02, 0.24], [X(0.42), 0.16, 0.24], [X(0.3), 0.38, 0.24], [X(-1.08), 0.38, 0.24], [X(-1.2), 0.17, 0.24]]);
      for (const x of [-0.95, -0.55, -0.15, 0.2]) for (const z of [-0.26, 0.26]) t.tube('steel', [X(x), 0.15, z - 0.02], [X(x), 0.15, z + 0.02], 0.1, SLATE, 10);
      t.hull('panel', [[X(-1.24), 0.36, 0.3], [X(0.3), 0.34, 0.36], [X(0.35), 0.56, 0.32], [X(-1.24), 0.52, 0.27]], c); t.box('panel', X(-1), 0.3, -0.42, X(0.2), 0.34, 0.42, DARK); // body, running boards
      t.hull('rubber', [[X(-1.12), 0.52, 0.2], [X(-0.02), 0.54, 0.2], [X(-0.06), 0.76, 0.17], [X(-0.5), 0.8, 0.18], [X(-0.62), 0.92, 0.17], [X(-1.1), 0.94, 0.16]]);
      t.hull('panel', [[X(0.02), 0.34, 0.4], [X(1.0), 0.26, 0.34], [X(1.16), 0.42, 0.26], [X(0.98), 0.62, 0.32], [X(0.3), 0.9, 0.3], [X(0.02), 0.9, 0.3]], c); t.hull('panel', [[X(0.12), 0.5, 0.405], [X(0.8), 0.44, 0.375], [X(0.72), 0.54, 0.37], [X(0.12), 0.62, 0.38]], DARK);
      t.hull('glass', [[X(0.2), 0.86, 0.3], [X(0.48), 0.82, 0.28], [X(0.12), 1.1, 0.2], [X(0.06), 1.1, 0.2]]); t.box('lit', X(1.02), 0.46, -0.16, X(1.13), 0.55, 0.16);
      t.tube('rail', [X(-0.02), 0.98, -0.4], [X(-0.02), 0.98, 0.4], 0.018, DARK, 6); for (const s of [-1, 1]) { t.tube('rubber', [X(-0.02), 0.98, s * 0.28], [X(-0.02), 0.98, s * 0.42], 0.03, W1, 8);
        t.hull('steel', [[X(0.3), 0.02, 0.07], [X(1.08), 0.02, 0.07], [X(1.24), 0.17, 0.06], [X(1.2), 0.18, 0.06], [X(1.04), 0.06, 0.07], [X(0.3), 0.06, 0.07]], DARK, s * 0.48); t.tube('rail', [X(0.75), 0.06, s * 0.48], [X(0.7), 0.42, s * 0.3], 0.03, SLATE, 6); }
      t.box('panel', X(-1.2), 0.54, -0.24, X(-0.98), 0.72, 0.24, RED); if (snow) t.snow(X(-0.95), X(-0.2), -0.15, 0.15, 0.79, 0.05); },

    sledge(t, L, W, H, snow) { const a = L / 2, w = W / 2 - 0.06, h = H - 0.14;
      for (const s of [-1, 1]) { t.hull('steel', [[-a + 0.02, 0, 0.05], [a - 0.25, 0, 0.05], [a, 0.24, 0.05], [a - 0.06, 0.28, 0.05], [a - 0.3, 0.07, 0.05], [-a + 0.02, 0.07, 0.05]], DARK, s * (w - 0.12)); for (const x of [-0.8, 0, 0.8]) t.box('steel', x * a * 0.8 - 0.04, 0.05, s * (w - 0.12) - 0.04, x * a * 0.8 + 0.04, 0.24, s * (w - 0.12) + 0.04, DARK); }
      t.box('grate', -a + 0.02, 0.22, -w, a - 0.1, 0.29, w);
      const b = a - 0.16; t.hull('panel', [[-b, 0.29, w - 0.03], [b - 0.06, 0.29, w - 0.03], [b - 0.02, h * 0.62, w - 0.05], [b - 0.28, h, w - 0.22], [-b + 0.2, h, w - 0.2], [-b, h * 0.68, w - 0.05]], NAVY); // tarpaulin over the load
      for (const x of [-0.6, 0, 0.6]) t.hull('panel', [[x * b - 0.04, 0.28, w - 0.015], [x * b + 0.04, 0.28, w - 0.015], [x * b + 0.04, h * 0.66, w - 0.035], [x * b + 0.04, h + 0.015, w - 0.2], [x * b - 0.04, h + 0.015, w - 0.2], [x * b - 0.04, h * 0.66, w - 0.035]], YELLOW);
      if (snow) t.snow(-b + 0.22, b - 0.3, -w + 0.22, w - 0.22, h + 0.01, 0.11); },

    drums(t, L, W, H, snow) { const n = Math.max(1, Math.floor(L / 0.6)), m = Math.max(1, Math.floor(W / 0.6)), lv = H > 2 ? 3 : 1, h = H / lv - 0.13 - (lv === 1 ? 0.07 : 0); for (let k = 0; k < lv; k++) { const y = k * (h + 0.12); pallet(t, -L / 2, L / 2, -W / 2, W / 2, y); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (lv === 1 || !i || !j || i === n - 1 || j === m - 1) drum(t, (i + 0.5 - n / 2) * L / n, y + 0.12, (j + 0.5 - m / 2) * W / m, h, DRUMS[(i * 5 + j * 3 + k * 2) % 6], snow && k === lv - 1); }
      if (lv > 1) for (const z of [-W / 2, W / 2]) for (const x of [-L / 6, L / 6]) t.box('panel', x - 0.03, 0.12, z - 0.012, x + 0.03, H - 0.02, z + 0.012, YELLOW); },

    tank(t, L, W, H, snow) { const r = Math.min(W / 2 - 0.06, (H - 0.45) / 2), y = 0.32 + r, a = L / 2 - 0.22;
      t.box('steel', -L / 2, 0, -W / 2, L / 2, 0.14, W / 2, DARK); t.box('panel', -L / 2, 0.14, -W / 2, L / 2, 0.42, -W / 2 + 0.08, YELLOW); t.box('panel', -L / 2, 0.14, W / 2 - 0.08, L / 2, 0.42, W / 2, YELLOW); for (const x of [-L / 2, L / 2 - 0.08]) t.box('panel', x, 0.14, -W / 2, x + 0.08, 0.42, W / 2, YELLOW);
      t.tube('panel', [-a, y, 0], [a, y, 0], r, WHITE, 28); for (const s of [-1, 1]) t.tube('panel', [s * a, y, 0], [s * (a + 0.18), y, 0], r, sh(WHITE, 0.95), 28, r * 0.72);
      for (const x of [-a * 0.62, a * 0.62]) { t.tube('panel', [x - 0.07, y, 0], [x + 0.07, y, 0], r + 0.015, ORANGE, 28); t.box('steel', x - 0.1, 0.14, -r * 0.8, x + 0.1, y - r * 0.45, r * 0.8, DARK); }
      t.tube('panel', [0, y + r - 0.05, 0], [0, H - 0.03, 0], 0.24, DARK, 14); for (const z of [-0.18, 0.18]) t.tube('rail', [a * 0.2 + z, 0.42, W / 2 - 0.05], [a * 0.2 + z, y + r * 0.8, r * 0.62], 0.018, ORANGE, 6); for (let k = 0; k < 5; k++) { const f = 0.1 + k * 0.19, yy = 0.42 + (y + r * 0.8 - 0.42) * f, zz = W / 2 - 0.05 + (r * 0.62 - W / 2 + 0.05) * f; t.tube('rail', [a * 0.2 - 0.18, yy, zz], [a * 0.2 + 0.18, yy, zz], 0.014, ORANGE, 6); }
      t.box('panel', -a * 0.5, 0.42, -W / 2 + 0.08, -a * 0.5 + 0.5, 1.15, -W / 2 + 0.32, RED); t.box('glass', -a * 0.5 + 0.1, 0.8, -W / 2 + 0.07, -a * 0.5 + 0.4, 1.05, -W / 2 + 0.08);
      if (snow) for (const [p, q, h] of [[-a, -0.26, 0.09], [0.26, a, 0.09]]) t.hull('snow', [[p, y + r * 0.9, r * 0.42], [q, y + r * 0.9, r * 0.42], [q - 0.05, y + r + h * 0.4, r * 0.3], [q - 0.1, y + r + h, r * 0.1], [p + 0.1, y + r + h, r * 0.1], [p + 0.05, y + r + h * 0.4, r * 0.3]], SNOW); },

    generator(t, L, W, H, snow) { const a = L / 2, w = W / 2, h = H - 0.14; t.box('steel', -a, 0, -w, a, 0.18, w, DARK); t.box('panel', -a + 0.05, 0.18, -w + 0.05, a - 0.05, h - 0.12, w - 0.05, YELLOW); t.box('panel', -a, h - 0.14, -w, a, h, w, DARK);
      for (const s of [-1, 1]) { const z = s * (w - 0.05), b = (x0, y0, x1, y1, o, c, m = 'panel') => t.box(m, x0, y0, Math.min(z, z + s * o), x1, y1, Math.max(z, z + s * o), c);
        b(-a + 0.05, 0.18, -a + 0.17, h - 0.14, 0.03, DARK); b(a - 0.17, 0.18, a - 0.05, h - 0.14, 0.03, DARK); for (let k = 0; k < 9; k++) b(-a + 0.3, 0.5 + k * 0.17, -0.12, 0.6 + k * 0.17, 0.035, sh(YELLOW, 0.72)); b(0.05, 0.4, a - 0.3, 2.05, 0.02, sh(YELLOW, 0.92)); b(a - 0.5, 1.15, a - 0.4, 1.35, 0.05, DARK); b(0.2, 1.5, 0.62, 1.8, 0.03, DARK); b(0.25, 1.55, 0.57, 1.75, 0.035, W1, 'lit'); }
      for (const s of [-1, 1]) { const x = s * (a - 0.05), n = 7; for (let k = 0; k < n; k++) t.box('panel', Math.min(x, x + s * 0.035), 0.5 + k * 0.22, -w + 0.3, Math.max(x, x + s * 0.035), 0.62 + k * 0.22, w - 0.3, DARK); }
      t.tube('rail', [-a + 0.4, h, -w + 0.4], [-a + 0.4, h + 0.62, -w + 0.4], 0.07, SLATE, 10); t.tube('rail', [-a + 0.4, h + 0.6, -w + 0.4], [-a + 0.22, h + 0.72, -w + 0.4], 0.07, SLATE, 10); if (snow) t.snow(-a + 0.02, a - 0.02, -w + 0.02, w - 0.02, h, 0.13); },

    snowcat(t, L, W, H, snow) { const a = L / 2, w = W / 2, tw = Math.min(0.3, w * 0.26), c = RED; // tracked vehicle, blade towards +x
      for (const s of [-1, 1]) { const z = s * (w - tw); t.hull('rubber', [[-a + 0.4, 0, tw], [a - 0.62, 0, tw], [a - 0.26, 0.36, tw], [a - 0.42, 0.74, tw], [-a + 0.25, 0.74, tw], [-a + 0.05, 0.42, tw]], W1, z); for (let k = 0; k < 5; k++) { const x = -a + 0.42 + k * (L - 1.05) / 4; t.tube('steel', [x, 0.3, z - tw - 0.015], [x, 0.3, z + tw + 0.015], 0.2, SLATE, 12); t.tube('panel', [x, 0.3, z - tw - 0.03], [x, 0.3, z + tw + 0.03], 0.07, c, 8); }
        for (let k = 0; k < 10; k++) { const x = -a + 0.42 + k * (L - 1.05) / 9; t.box('steel', x - 0.02, 0.74, z - tw, x + 0.02, 0.77, z + tw, SLATE); } t.box('panel', -a + 0.05, 0.84, z - tw, a - 0.32, 0.9, z + tw, sh(c, 0.85)); }
      t.box('panel', -a + 0.08, 0.35, -w + 2 * tw, a - 0.4, 1.12, w - 2 * tw, DARK); t.box('panel', -a, 0.9, -w + 0.06, a - 0.42, 1.24, w - 0.06, c);
      const r = H - 0.14, f = a - 0.5, m = -a + L * 0.36, y0 = 1.24, cw = w - 0.12; t.hull('panel', [[m, y0, cw], [f, y0, cw], [f + 0.06, y0 + 0.22, cw], [m, y0 + 0.22, cw]], c); t.hull('glass', [[m + 0.03, y0 + 0.22, cw - 0.03], [f + 0.03, y0 + 0.22, cw - 0.03], [f - 0.2, r - 0.16, cw - 0.1], [m + 0.03, r - 0.16, cw - 0.1]]); t.hull('panel', [[m - 0.04, r - 0.18, cw - 0.06], [f - 0.14, r - 0.18, cw - 0.06], [f - 0.18, r, cw - 0.1], [m - 0.04, r, cw - 0.1]], WHITE);
      for (const s of [-1, 1]) for (const [x, x2] of [[m + 0.04, m + 0.04], [(m + f) / 2, (m + f) / 2 - 0.04], [f + 0.03, f - 0.2]]) t.tube('panel', [x, y0 + 0.2, s * (cw - 0.02)], [x2, r - 0.16, s * (cw - 0.09)], 0.035, c, 6);
      for (const z of [-0.6, -0.2, 0.2, 0.6]) t.box('lit', f - 0.17, r - 0.12, z * cw - 0.08, f - 0.12, r - 0.03, z * cw + 0.08); for (const s of [-1, 1]) t.box('lit', a - 0.43, 1.0, s * cw * 0.72 - 0.1, a - 0.4, 1.13, s * cw * 0.72 + 0.1);
      const back = m - 0.08; t.box('panel', -a + 0.04, 1.24, -cw, back, r - 0.35, cw, NAVY); for (const z of [-0.5, 0.5]) t.box('panel', -a + 0.02, 1.24, z * cw - 0.04, back + 0.01, r - 0.33, z * cw + 0.04, YELLOW); // tarpaulined load
      t.hull('steel', [[a - 0.2, 0.05, w], [a - 0.02, 0.02, w], [a - 0.1, 0.4, w], [a, 0.78, w], [a - 0.07, 0.8, w], [a - 0.2, 0.4, w]], YELLOW); for (const s of [-1, 1]) t.tube('rail', [a - 0.6, 0.5, s * 0.4], [a - 0.16, 0.35, s * 0.4], 0.05, DARK, 8);
      if (snow) { t.snow(m, f - 0.2, -cw + 0.12, cw - 0.12, r, 0.1); t.snow(-a + 0.06, back - 0.02, -cw + 0.02, cw - 0.02, r - 0.33, 0.1); } },

    rack(t, L, W, H) { const a = L / 2, w = W / 2, B = [ORANGE, NAVY, YELLOW, WHITE, SLATE, RED], n = 4, s = (H - 0.1) / n; t.box('panel', -a + 0.02, 0.05, -0.02, a - 0.02, H, 0.02, sh(SLATE, 0.8)); // back plate: closes the line of sight
      for (const x of [-a, 0, a]) for (const z of [-w, w]) t.box('steel', Math.max(-a, x - 0.035), 0, Math.max(-w, z - 0.035), Math.min(a, x + 0.035), H, Math.min(w, z + 0.035), sh(ORANGE, 0.9));
      for (let k = 0; k <= n; k++) { const y = 0.05 + k * s; t.box('steel', -a, y - 0.05, -w, a, y, w, DARK); if (k === n) break; let i = 0; for (const z of [-1, 1]) for (let x = -a + 0.08; x < a - 0.3; i++) { const l = Math.min(a - 0.06 - x, 0.42 + 0.17 * ((i * 7 + k * 5) % 4)), h = s * (0.5 + 0.1 * ((i * 3 + k) % 4)), c = B[(i * 5 + k * 3 + (z > 0)) % 6]; t.box('panel', x, y, z < 0 ? -w + 0.05 : 0.06, x + l - 0.05, y + h, z < 0 ? -0.06 : w - 0.05, c); t.box('panel', x - 0.005, y + h * 0.8, z < 0 ? -w + 0.04 : 0.05, x + l - 0.045, y + h, z < 0 ? -0.05 : w - 0.04, sh(c, 0.7)); x += l; } } },

    bench(t, L, W, H) { const a = L / 2, w = W / 2, y = 0.9; t.box('panel', -a + 0.04, 0.08, -w + 0.08, a - 0.04, y - 0.05, w - 0.08, WHITE); t.box('steel', -a + 0.08, 0, -w + 0.14, a - 0.08, 0.08, w - 0.14, DARK); t.box('steel', -a, y - 0.05, -w, a, y, w, SLATE); // laboratory bench
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const x = -a + 0.1 + k * (L - 0.2) / 4, l = (L - 0.2) / 4 - 0.04, z = s * (w - 0.08); t.box('panel', x, 0.14, Math.min(z, z + s * 0.02), x + l, y - 0.12, Math.max(z, z + s * 0.02), k % 2 ? sh(WHITE, 0.9) : sh(ORANGE, 0.95)); t.box('rail', x + l * 0.3, 0.68, Math.min(z, z + s * 0.045), x + l * 0.7, 0.71, Math.max(z, z + s * 0.045), DARK); }
      const top = H - y; t.box('panel', -a + 0.2, y, -0.25, -a + 0.62, y + top, 0.2, DARK); t.box('lit', -a + 0.24, y + 0.05, 0.2, -a + 0.58, y + top - 0.03, 0.21); t.box('panel', 0.1, y, -0.3, 0.55, y + top * 0.9, 0.15, ORANGE); t.box('panel', 0.7, y, -0.1, 0.95, y + 0.1, 0.3, WHITE); t.tube('glass', [-0.2, y, 0.1], [-0.2, y + 0.17, 0.1], 0.05, W1, 8); t.tube('glass', [-0.05, y, 0.22], [-0.05, y + 0.12, 0.22], 0.06, W1, 8); },
  };

  const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
  function put(P, matrix) { for (const m in P) { const s = P[m], d = target(m); for (let i = 0; i < s.p.length; i += 3) { v.set(s.p[i], s.p[i + 1], s.p[i + 2]).applyMatrix4(matrix); d.p.push(v.x, v.y, v.z); v.set(s.n[i], s.n[i + 1], s.n[i + 2]).transformDirection(matrix); d.n.push(v.x, v.y, v.z); } for (const k of ['u', 'c']) for (let i = 0; i < s[k].length; i++) d[k].push(s[k][i]); } }

  return {
    has: k => k in MODELS, parts, put,
    // in the box of a cover; flip: the twin, turned by 180 degrees
    cover(kind, x0, x1, z0, z1, y, h, snow, flip) { const t = parts(), along = x1 - x0 >= z1 - z0; MODELS[kind](t, along ? x1 - x0 : z1 - z0, along ? z1 - z0 : x1 - x0, h, snow); put(t.G, m4.makeRotationY((along ? 0 : Math.PI / 2) + (flip ? Math.PI : 0)).setPosition((x0 + x1) / 2, y, (z0 + z1) / 2)); },
  };
}
