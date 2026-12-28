// The plan of L'Archipel as JSON for build.py: node scripts/gfx/archipel/plan.mjs > plan.json
import { ARCHIPEL as A } from '../../../src/world/maps/archipel.js';
const { HUTS, GARDENS, SHELTERS, BRIDGES_AT, LAND, TOWER, COVERS, CARVES, GX0, GZ0, GW, GH } = A;
// SHORE: [axis it runs along, side of the water, line, from, to] of every edge between the sand and the lagoon, where players are stopped:
// build.py draws a rope there. The long sides of the bridges have their own rails, their open ends do not.
const O = 0.12, g = Array.from({ length: GH }, () => Array(GW).fill('w'));
for (const [c, x0, x1, z0, z1] of CARVES) for (let j = z0 - GZ0; j < z1 - GZ0; j++) for (let i = x0 - GX0; i < x1 - GX0; i++) g[j][i] = c;
const at = (i, j) => g[j]?.[i] ?? 'w', sand = (i, j) => LAND.some(([a, b, p, q]) => i + 0.5 + GX0 > a && i + 0.5 + GX0 < b && j + 0.5 + GZ0 > p && j + 0.5 + GZ0 < q), SHORE = [];
const end = (ax, i, j) => BRIDGES_AT.some(([a, b, p, q]) => i + 0.5 + GX0 > a && i + 0.5 + GX0 < b && j + 0.5 + GZ0 > p && j + 0.5 + GZ0 < q && (b - a > q - p ? 'x' : 'z') !== ax);
const boat = (i, j) => COVERS.some(([a, b, p, q, , , k]) => k === 'boat' && (b - a > q - p ? i + GX0 > a + 0.4 && i + 1 + GX0 < b - 0.4 && Math.abs(j + 0.5 + GZ0 - (p + q) / 2) < 1 : j + GZ0 > p + 0.4 && j + 1 + GZ0 < q - 0.4 && Math.abs(i + 0.5 + GX0 - (a + b) / 2) < 1)); // it lies on the edge: it is the fence
for (const ax of ['x', 'z']) for (const d of [-1, 1]) for (let l = 0; l < (ax === 'x' ? GH : GW); l++) {
  const cell = (t, k) => (ax === 'x' ? [t, l + k * d] : [l + k * d, t]), edge = t => !/[w#]/.test(at(...cell(t, 0))) && (sand(...cell(t, 0)) || end(ax, ...cell(t, 0))) && at(...cell(t, 1)) === 'w' && !boat(...cell(t, 0)), n = ax === 'x' ? GW : GH, o = ax === 'x' ? GX0 : GZ0, q = ax === 'x' ? GZ0 : GX0;
  const corner = t => (at(...cell(t, 0)) === 'w' ? O : at(...cell(t, 1)) !== 'w' && sand(...cell(t, 1)) ? -O : 0); // the ropes of two sides meet at the corner
  for (let t = 0; t < n; t++) if (edge(t)) { const s = t; while (edge(t)) t++; SHORE.push([ax, d, q + l + (d > 0 ? 1 : 0) + d * O, o + s - corner(s - 1), o + t + corner(t)]); }
}
console.log(JSON.stringify({ HUTS, GARDENS, SHELTERS, BRIDGES_AT, LAND, TOWER, COVERS, SHORE }));
