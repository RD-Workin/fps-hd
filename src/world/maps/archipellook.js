// Look of « L'Archipel »: a lagoon at noon, thatched huts on stone footings, rope bridges, palms, boulders and a lighthouse.
// The huts, bridges, screens and the lighthouse are built offline on the boxes of maps/archipel.js (scripts/gfx/archipel/build.py -> map.glb);
// the sand, the water, the sky and the place of every model (props.glb) are worked out here, at load.
// What stops the players' feet is the plain boxes below; bullets and eyes meet what is drawn (shots.js) and go through leaves.
// Rules: up to head height a drawn wall stays within 25 cm of its box · nothing without a collider stands away from a wall · the eight islands
// are the same eighth turned or mirrored, so that a rock or a palm helps nobody more than another.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CELL, GX0, GZ0, GW, GH, BOUNDS } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';
import { SYM, ap } from './archipel.js';
import { litLeaf } from '../materialTune.js';
import { track } from '../../core/loading.js';
import { lagoon, islandSky } from './archipelwater.js';

const DIR = './assets/world/archipel/', TAU = Math.PI * 2;
export const SEA = -0.55; // m: level of the lagoon under the floor of the islands
const STONE = col(0xf2ece0), DRY = [1, 1, 1], WET = [0.62, 0.53, 0.42];
const THIN = new Set(['uni']); // ropes, knots, railings: left out of the AO pass
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// soft noise, 0..1, the same in the eight islands
const wave = (x, z) => { const a = Math.max(Math.abs(x), Math.abs(z)), b = Math.min(Math.abs(x), Math.abs(z)); return 0.5 + 0.25 * (Math.sin(a * 0.41 + b * 0.23 + 1.3) + Math.sin(b * 0.57 - a * 0.19 + 4.1) * 0.6 + Math.sin((a + b) * 0.93) * 0.4); };

export function buildArchipel(T, ALT, addSolid) {
  const R = rng(11), G = {}, g = n => (G[n] ||= new Geo(2.4)), bulbs = new Geo(1), lights = [], props = [];
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const solid = (r, y0, y1, material, o = {}) => addSolid(B3(r[0], y0, r[2], r[1], y1, r[3]), material, o);
  const prop = (n, x, y, z, ry = 0, o = {}) => props.push([n, x, y, z, { ry, ...o }]);

  // ---------- boxes ----------
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) });
  // terrace of the lighthouse: walls drawn from the sand up, as solid as they look; beside the stairs they climb with the steps, metre by metre
  const coral = b => g('corail').box(b.min.x - 0.05, Math.max(0, b.min.y - 0.1), b.min.z - 0.05, b.max.x + 0.05, b.max.y, b.max.z + 0.05, STONE);
  buildTerrain(T, unseen, (b, material, o = {}) => {
    if (!o.parapet || !o.stair) { addSolid(b, 'concrete', o); if (o.parapet) coral(b); return; }
    const ax = b.max.x - b.min.x > b.max.z - b.min.z ? 'x' : 'z', n = Math.round(b.max[ax] - b.min[ax]), mid = (b.min[ax] + b.max[ax]) / 2;
    for (let i = 0; i < n; i++) { const c = b.clone(); c.min[ax] = b.min[ax] + i; c.max[ax] = c.min[ax] + 1; const out = mid < 0 ? c.min[ax] - b.min[ax] + 1 : b.max[ax] - c.max[ax] + 1; c.max.y = (out / n) * 3 + 1; addSolid(c, 'concrete', { ...o, navH: 4 }); coral(c); }
  });
  for (const r of ALT.HUTS) solid(r, 0, 4.4, 'wood', { navH: 12 });
  for (const r of ALT.GARDENS) solid(r, 0, 2.3, 'concrete', { navH: 12 });
  for (const r of ALT.ROCKS) solid(r, -3, 4, 'concrete', { navH: 12 });
  solid(ALT.TOWER, 0, 24, 'concrete', { navH: 12 });
  for (const [x0, x1, z0, z1] of ALT.SHELTERS) {
    for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) for (const z of [z0 + 0.2, z1 - 0.2]) solid([x - 0.17, x + 0.17, z - 0.17, z + 0.17], 0, 3, 'wood');
    addSolid(B3(x0 - 0.6, 3.05, z0 - 0.6, x1 + 0.6, 5, z1 + 0.6), 'wood', { navH: 0 });
  }
  // the bots walk round the whole footprint of a cover; the players' feet meet what is drawn on it (screens here, crates, barrels and bags below)
  const LOOSE = /pile|barrels|bags/, screen = 0.17; // screen: half its thickness, bamboo included
  for (const [x0, x1, z0, z1, h, y, k] of ALT.COVERS) {
    if (LOOSE.test(k) && h < 2) { solid([x0, x1, z0, z1], y, y + h, 'wood', { navOnly: true }); continue; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, x = x1 - x0 > z1 - z0; if (k === 'panel') solid([x0, x1, z0, z1], y, y + h, 'wood', { navOnly: true });
    solid(k !== 'panel' ? [x0, x1, z0, z1] : x ? [x0, x1, cz - screen, cz + screen] : [cx - screen, cx + screen, z0, z1], y, y + h, k === 'wall' || k === 'rock' ? 'concrete' : 'wood', { noNav: k === 'panel' });
  }
  // the lagoon is out of play: an invisible wall along every shore, on the side of the water. Bullets, eyes and grenades cross it
  const land = (i, j) => { const c = T.at(i, j); return i >= 0 && j >= 0 && i < GW && j < GH && c !== 'w' && c !== '#'; }, runs = new Map();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (land(i, j)) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const I = i + di, J = j + dj, out = I < 0 || J < 0 || I >= GW || J >= GH; if (!out && T.at(I, J) !== 'w') continue;
    const k = di ? ['x', GX0 + (i + (di > 0 ? 1 : 0)) * CELL, di].join() : ['z', GZ0 + (j + (dj > 0 ? 1 : 0)) * CELL, dj].join(), t = di ? GZ0 + j * CELL : GX0 + i * CELL; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(t);
  }
  for (const [k, ts] of runs) { const [ax, p, d] = k.split(','), a = Math.min(+p, +p + 0.4 * d), b = a + 0.4, m = []; ts.sort((u, v) => u - v);
    for (const t of ts) { const e = m[m.length - 1]; if (e && Math.abs(e[1] - t) < 1e-6) e[1] = t + CELL; else m.push([t, t + CELL]); }
    for (const [u, v] of m) addSolid(ax === 'x' ? B3(a, 0, u, b, 8, v) : B3(u, 0, a, v, 8, b), 'concrete', { invisible: true, open: true, navH: 8 }); }
  // and for the bots the water itself is a wall: a goal that falls in it is moved to the nearest shore instead of being walked to
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL];
  for (const r of rects(T.g, c => c === 'w')) { const [x0, x1, z0, z1] = world(r); addSolid(B3(x0, 0, z0, x1, 8, z1), 'concrete', { navOnly: true }); }

  // ---------- sand: flat where people walk, then an uneven beach down into the water ----------
  const bridge = (x, z) => ALT.BRIDGES_AT.some(([a, b, p, q]) => x > a && x < b && z > p && z < q), M = 24, N = GW + 2 * M; // nodes every metre, M m beyond the map
  const dry = new Uint8Array(N * N), shore = new Float32Array(N * N).fill(99), at = (i, j) => j * N + i, X = i => GX0 - M + i;
  const rock = (x, z) => ALT.ROCKS.some(([a, b, p, q]) => x > a && x < b && z > p && z < q);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X(i) + 0.5, z = X(j) + 0.5, c = T.cellOf(x, z), inside = c[0] >= 0 && c[1] >= 0 && c[0] < GW && c[1] < GH; dry[at(i, j)] = inside && T.at(...c) !== 'w' && !bridge(x, z) && !rock(x, z) ? 1 : 0; }
  // distance from each node (corner of cells) to the dry land
  const RAD = 9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (dry[at(i, j)]) for (let b = -RAD; b <= RAD + 1; b++) for (let a = -RAD; a <= RAD + 1; a++) { const I = i + a, J = j + b; if (I < 0 || J < 0 || I >= N || J >= N) continue; const dx = Math.max(-a, a - 1, 0), dz = Math.max(-b, b - 1, 0), d = Math.hypot(dx, dz), k = at(I, J); if (d < shore[k]) shore[k] = d; }
  const beach = (x, z, d) => (d <= 0 ? 0 : -0.04 - 0.24 * Math.max(0, d - 0.3 - 1.5 * wave(x, z)) ** 1.15 * (d > 0.3 ? 1 : 0));
  const pos = [], uv = [], colr = [], ix = [], id = new Int32Array(N * N).fill(-1);
  const node = (i, j) => { const k = at(i, j); if (id[k] < 0) { const x = X(i), z = X(j), y = beach(x, z, shore[k]), w = smooth(-0.32, -0.62, y); id[k] = pos.length / 3; pos.push(x, y, z); uv.push(x / 2.3, -z / 2.3); colr.push(...DRY.map((v, q) => v + (WET[q] - v) * w)); } return id[k]; };
  const flat = new Uint8Array(N * N), F4 = 4; // the dry middle of an island: one square of 4 m instead of sixteen
  for (let j = 0; j + F4 < N; j += F4) for (let i = 0; i + F4 < N; i += F4) { let ok = true; for (let b = 0; b < F4 && ok; b++) for (let a = 0; a < F4 && ok; a++) ok = !!dry[at(i + a, j + b)]; if (!ok) continue; for (let b = 0; b < F4; b++) flat.fill(1, at(i, j + b), at(i + F4, j + b)); const a = node(i, j), b = node(i + F4, j), c = node(i + F4, j + F4), d = node(i, j + F4); ix.push(a, d, c, a, c, b); }
  for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) if (!flat[at(i, j)] && Math.min(shore[at(i, j)], shore[at(i + 1, j)], shore[at(i, j + 1)], shore[at(i + 1, j + 1)]) < 8) { const a = node(i, j), b = node(i + 1, j), c = node(i + 1, j + 1), d = node(i, j + 1); ix.push(a, d, c, a, c, b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); geo.setIndex(ix); geo.computeVertexNormals();
  const plain = (c = 0xffffff) => new THREE.MeshStandardMaterial({ color: c, vertexColors: true, roughness: 0.95 }), bare = { sable: plain(0xe9d5a8), corail: plain() };
  const sand = new THREE.Mesh(geo, bare.sable); sand.name = 'map_sable'; sand.receiveShadow = true; sand.castShadow = false; sand.matrixAutoUpdate = false;
  // bottom of the lagoon: seen at a low angle through the shallows, past the end of the beach; without it the sky showed there
  const bed = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f9c98, roughness: 1 })); bed.position.y = -3.2; bed.name = 'map_fond'; bed.castShadow = false; bed.updateMatrix(); bed.matrixAutoUpdate = false;
  const depth = (x, z) => { const i = Math.round(x - X(0)), j = Math.round(z - X(0)); return i < 0 || j < 0 || i >= N || j >= N ? 99 : shore[at(i, j)]; };
  const sea = lagoon({ level: SEA, N, x0: X(0), height: (i, j) => beach(X(i), X(j), shore[at(i, j)]), dist: (i, j) => shore[at(i, j)] });

  // ---------- what stands on the covers ----------
  const across = ([x0, x1, z0, z1]) => { const w = x1 - x0, l = z1 - z0, x = w >= l; return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w, l, x, u: Math.max(w, l), v: Math.min(w, l) }; };
  ALT.COVERS.forEach((c, i) => { const y = c[5], h = c[4], k = c[6], { cx, cz, x, u, v } = across(c), P = (a, b) => (x ? [cx + a, cz + b] : [cx + b, cz + a]), half = i % 8, turn = half % 2 ? Math.PI : 0;
    const crateA = (a, b, yy, L, W, H) => { const [px, pz] = P(a, b); prop('caisse_a', px, yy, pz, (x ? 0 : Math.PI / 2) + turn, { fit: [L, H, W] }); }, crateB = (a, b, yy, L, W, H) => { const [px, pz] = P(a, b); prop('caisse_b', px, yy, pz, (x ? Math.PI / 2 : 0) + turn, { fit: [W, H, L] }); };
    const put = (n, a, b, yy, s, ry = R() * TAU) => { const [px, pz] = P(a, b); prop(n, px, yy, pz, ry, { s: [s, s, s] }); };
    // what is loose stops the feet piece by piece: [a, b] = middle, L x W = size, along and across the cover
    const body = (a, b, L, W, top, m = 'wood') => { const [px, pz] = P(a, b), dx = (x ? L : W) / 2, dz = (x ? W : L) / 2; solid([px - dx, px + dx, pz - dz, pz + dz], y, y + top, m, { noNav: true }); };
    const barrel = (n, a, b, s) => { put(n, a, b, y, s); body(a, b, 0.68 * s, 0.68 * s, 0.86 * s); };
    if (k === 'bags') { // the bags lie in an arc: its middle, its shoulders, its ends
      const q = (x ? -1 : 1) * (turn ? -1 : 1); for (const g of [-1, 1]) { body(g * u * 0.31, q * 0.07, u * 0.16, 0.45, h, 'dirt'); body(g * u * 0.44, -q * 0.2, u * 0.13, 0.5, h, 'dirt'); } body(0, q * 0.27, u * 0.46, 0.35, h, 'dirt');
      prop('sacs', cx, y, cz, (x ? Math.PI / 2 : 0) + turn, { fit: [v + 0.1, h, u + 0.1] }); return; }
    if (k === 'rock') { prop('roche_a', cx, y - 0.5, cz, turn, { fit: [(x ? u : v) * 1.12, h + 0.6, (x ? v : u) * 1.2] }); return; }
    if (k === 'barrels') { if (u < 1.5) { barrel('tonneau_a', -0.24 * u, -0.22 * v, 0.95); barrel('tonneau_b', 0.24 * u, 0.2 * v, 0.98); barrel('tonneau_a', -0.24 * u, 0.28 * v, 0.72); } else for (const q of [-1, 0, 1]) barrel(q ? 'tonneau_a' : 'tonneau_b', q * u * 0.33, q * 0.12, 0.98); return; }
    if (k !== 'pile') return;
    if (h > 2) { const top = u > 2.3 ? 0.98 : 0.92; for (const s of [-1, 1]) { crateA(0, s * v / 4, y, u * 0.98, v * 0.48, top); crateB(s * u / 4, 0, y + top, u * 0.46, v * 0.9, 0.86); } put('tonneau_b', -u * 0.24, 0, y + top + 0.86, 0.66); put('panier', u * 0.2, -0.2, y + top + 0.86, 1.8); put('jarre_a', u * 0.24, v * 0.2, y + top + 0.86, 0.95); return; }
    const kind = Math.floor(i / 8) % 3;
    if (kind === 0) { crateA(-u * 0.19, 0, y, u * 0.6, v * 0.94, 1.05); body(-u * 0.19, 0, u * 0.6, v * 0.94, 1.05); barrel('tonneau_a', u * 0.32, 0, 1.1); }
    else if (kind === 1) { crateB(-u * 0.17, 0, y, u * 0.64, v * 0.86, 0.6); const [a, b] = P(-u * 0.17, 0); prop('coffre', a, y + 0.6, b, x ? turn : Math.PI / 2 + turn, { s: [0.95, 0.82, 0.95] }); body(-u * 0.17, 0, u * 0.64, v * 0.86, 1.05); barrel('tonneau_b', u * 0.33, 0, 1.1); }
    else { crateA(-u * 0.24, 0, y, u * 0.48, v * 0.9, 0.98); body(-u * 0.24, 0, u * 0.48, v * 0.9, 0.98); crateB(u * 0.25, 0, y, u * 0.46, v * 0.86, 0.94); body(u * 0.25, 0, u * 0.46, v * 0.86, 0.94); }
  });

  // ---------- plants, palms and rocks: drawn for one eighth, set down eight times ----------
  const each = (x, z, fn) => { const seen = new Set(); SYM.forEach((m, q) => { const [a, b] = ap(m, x, z), k = a.toFixed(2) + b.toFixed(2); if (!seen.has(k)) { seen.add(k); fn(a, b, q); } }); };
  const FLOWERS = ['fleurs_rose', 'fleurs_or', 'fleurs_blanc'], size = (a, b) => a + R() * (b - a);
  const bush = (x, y, z, s = 1, kind) => { const n = kind ?? FLOWERS[Math.floor(R() * 3)], k = s * size(0.75, 1), h = size(0, TAU); each(x, z, (a, b, q) => prop(n, a, y - 0.05, b, h + q, { s: [k, k * 0.9, k] })); };
  const plant = (x, y, z, s = 1) => { const n = R() < 0.7 ? 'fougere' : 'calathea', k = s * size(1.3, 2.1), h = size(0, TAU); each(x, z, (a, b, q) => prop(n, a, y - 0.03, b, h + q, { s: [k, k, k] })); };
  const palm = (x, y, z, s = 1, big = false) => { const k = s * size(0.95, 1.3), h = size(0, TAU); each(x, z, (a, b, q) => prop(big ? 'palmier_b' : 'palmier_a', a, y - 0.15, b, h + q * 1.3, { s: [k, k, k] })); };
  const first = l => l.filter((_, i) => i % 8 === 0); // all() of archipel.js writes the eight copies one after the other
  const inEighth = (x, z) => x >= 0 && z <= 0 && -z >= x; // north, east side
  for (const [x0, x1, z0, z1] of ALT.GARDENS) if (inEighth((x0 + x1) / 2, (z0 + z1) / 2)) { const n = Math.round((x1 - x0) * (z1 - z0) * 0.42); for (let i = 0; i < n; i++) { const x = size(x0 + 0.5, x1 - 0.5), z = size(z0 + 0.5, z1 - 0.5); i % 3 === 0 ? bush(x, 1.95, z, 0.8) : plant(x, 2.05, z, 0.85); } }
  for (const [x0, x1, z0, z1] of ALT.ROCKS) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, l = z1 - z0, d = Math.abs(x) === Math.abs(z); if (!inEighth(x, z)) continue; const t = d ? 0.79 : 0.2;
    each(x, z, (a, b, q) => { const s = Math.abs(b) < Math.abs(a) ? [l, w] : [w, l]; prop('roche_a', a, -2.4, b, q * Math.PI / 2 * 0, { fit: [s[0] * 1.1, 6.6, s[1] * 1.1] }); });
    each(x + w * 0.42, z - l * 0.2, (a, b, q) => prop('roche_b', a, -1.9, b, q + t, { s: [2.7, 3.6, 2.3] })); each(x - w * 0.38, z + l * 0.36, (a, b, q) => prop('roche_c', a, -1.6, b, q * 2 + 1, { s: [1.7, 3.4, 2.6] }));
    palm(x + 0.5, 3.4, z + 0.2, 0.85); palm(x - 1.4, 2.7, z + 1.2, 0.75); bush(x + 1.4, 3.0, z - 1.2, 1); plant(x - 0.6, 3.5, z - 1.1, 1.1); plant(x + 0.6, 3.6, z + 1.5, 1.2); bush(x - 1.9, 2.6, z - 0.8, 0.9); }
  // on the beach, beyond the last step one can take: the shore draws the outline of every island
  const near = (x, z, m) => ALT.BRIDGES_AT.some(([a, b, p, q]) => x > a - m && x < b + m && z > p - m && z < q + m), taken = []; let palms = 0;
  const parasol = (x, z) => Math.hypot(x - 27.5, z + 89.3) < 2.6, jetty = (x, z) => x > 45.5 && x < 50.5 && z < -88;
  for (let t = 0; t < 4000 && taken.length < 74; t++) { const x = size(0, 76), z = -size(0, 92); if (!inEighth(x, z)) continue; const d = depth(x, z); if (d < 0.6 || d > 2.4 || rock(x, z) || near(x, z, 1.3) || parasol(x, z) || jetty(x, z) || (x < 2 && z < -80)) continue;
    const y = beach(x, z, d), kind = taken.length % 6, room = kind === 0 ? 3.4 : 1.3; if (taken.some(p => Math.hypot(p[0] - x, p[1] - z) < room)) continue; taken.push([x, z]);
    if (kind === 0) { palm(x, y, z, 1, palms++ % 7 === 6); plant(x + 0.5, y, z + 0.3, 0.8); } else if (kind === 2) bush(x, y, z); else if (kind === 4 || d > 1.8) { const s = size(0.35, 0.8), n = R() < 0.5 ? 'galet_a' : 'galet_b', h = size(0, TAU); each(x, z, (a, b, q) => prop(n, a, y - 0.3 * s, b, h + q, { s: [s, s, s] })); } else plant(x, y, z); }
  // against the walls of the huts and at the ends of the coral walls
  for (const [x0, x1, z0, z1] of ALT.HUTS) { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (!inEighth(cx, cz) && cx !== -cz) continue; const S = [[x0 - 0.35, z0 + 0.5], [x1 + 0.35, z1 - 0.6], [x0 + 0.6, z1 + 0.35], [x1 - 0.7, z0 - 0.35], [cx, z1 + 0.3]]; S.forEach(([x, z], i) => { if (depth(x, z) > 0.8) return; i % 2 ? plant(x, 0, z, 0.75) : bush(x, 0, z, 0.72); }); }
  for (const c of first(ALT.COVERS)) if (c[6] === 'wall' || c[6] === 'rock') { const { cx, cz, w, l } = across(c); bush(cx + w / 2 - 0.4, c[5], cz + l / 2 + 0.3, 0.75); plant(cx - w / 2 + 0.3, c[5], cz - l / 2 - 0.25, 0.8); }

  // ---------- shelters, jetties, boats ----------
  const lamp = (x, y, z, floor) => { lights.push({ x, y, z, floor }); bulbs.box(x - 0.05, y - 0.03, z - 0.05, x + 0.05, y + 0.1, z + 0.05, [1, 1, 1]); prop('lanterne', x, y - 0.12, z, x); };
  each(47.5, -82, (x, z, q) => { solid([x - 0.45, x + 0.45, z - 0.45, z + 0.45], 0, 0.95, 'wood'); prop('table', x, 0.02, z, 0, { s: [1.3, 1.25, 1.3] }); for (const a of [0.4, 2.5, 4.6]) prop('chaise', x + Math.cos(a + q) * 0.85, 0.02, z + Math.sin(a + q) * 0.85, -a - q - Math.PI / 2); lamp(x, 2.55, z, 0); });
  each(48, -90.1, (x, z) => { const o = Math.abs(z) > Math.abs(x), s = Math.sign(o ? z : x); for (const k of [0, 1]) prop('ponton', x + (o ? 0 : s * k * 3.45), -2.98, z + (o ? s * k * 3.45 : 0), o ? 0 : Math.PI / 2, {}); });
  each(44.2, -77.94, (x, z) => prop('bouee', x, 1.0, z, Math.abs(z) > Math.abs(x) ? 0 : Math.PI / 2));
  each(6.3, -11.4, (x, z) => lamp(x, 3.85, z, 3)); each(26, -70.93, (x, z) => lamp(x, 1.4, z, 0)); each(35.07, -46, (x, z) => lamp(x, 1.4, z, 0)); // on the terrace, at the ends of the bridges
  for (const [x, z, ry] of [[52, -190, 2.0], [-165, -70, 0.5], [-60, 210, 2.4]]) prop('navire', x, -3.4, z, ry);

  // ---------- meshes ----------
  const corail = g('corail').mesh(bare.corail); corail.name = 'map_corail';
  // plain stand-in for what map.glb draws, taken away once it is here
  const grey = new Geo(2), box = (r, y0, y1, c) => grey.box(r[0], y0, r[2], r[1], y1, r[3], c); for (const r of ALT.HUTS) box(r, 0, 4.4, col(0xc79a62)); for (const r of ALT.BRIDGES_AT) box(r, -0.12, 0, col(0x9c7a54)); for (const r of ALT.COVERS) if (/panel|wall|boat/.test(r[6])) box(r, r[5], r[5] + r[4], col(0xc79a62)); box(ALT.TOWER, 0, 24, col(0xf3ede0)); box([-12, 12, -12, 12], 0, 2.98, col(0xcabfa8));
  const stand = grey.mesh(plain()); stand.name = 'map_grey';
  const meshes = [sand, bed, corail, stand]; for (const m of meshes) m.userData.static = true;
  async function load(material) { // the built part of the map, on its scans
    const { scene } = await new Promise((ok, no) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(DIR + 'map.glb', ok, track('map.glb'), no)), out = [];
    scene.updateMatrixWorld(true); scene.traverse(o => { if (o.isMesh) out.push(o); });
    await Promise.all(out.map(async o => { const n = (o.name.match(/map_([a-z]+)/) || o.parent.name.match(/map_([a-z]+)/))[1]; o.material = await material(n); o.material.vertexColors = true; o.name = 'map_' + n; o.matrix.copy(o.matrixWorld); o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = true; o.userData.static = true; o.userData.clear = THIN.has(n); }));
    stand.visible = false; return out;
  }
  const dress = group => { const seen = new Set(); group.traverse(o => { const m = o.material; if (!m || seen.has(m)) return; seen.add(m); if (m.alphaTest > 0) { m.side = THREE.DoubleSide; m.onBeforeCompile = litLeaf; } }); };
  return { props, dress, load, culling: { tile: 45, near: 34, fade: [/^(fleurs|chaise|table|tonneau|galet)/, 52] }, chunks: { tile: 60, minTris: 7000 }, propsFile: DIR + 'props.glb', meshes: [...meshes, sea.mesh], bare, bulbs, lights, clear: [sea.mesh], puddles: 0, hazeSky: islandSky, update: sea.update,
    seaAt: (x, z) => (x < BOUNDS.minX || x > BOUNDS.maxX || z < BOUNDS.minZ || z > BOUNDS.maxZ || (T.at(...T.cellOf(x, z)) === 'w' && depth(x, z) > 1.5) ? SEA : null) };
}
