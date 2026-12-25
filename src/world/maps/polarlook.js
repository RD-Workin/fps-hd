// Look of « Station polaire », step 1: the plan's own boxes in the colours and the light of the theme (snow, blue ice,
// steel decks, coloured modules), to try sizes, routes and rhythm. What blocks is exactly what is drawn.
import * as THREE from 'three';
import { CELL, GX0, GZ0, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';

const ROOF = 10.6, TOWER = 15; // top of the buildings and cliffs (nobody looks over them from a Belvédère) · of the control tower
const TILE = { snow: 6, ice: 5, corr: 2, metal: 2, wood: 1.3, far: 40 };
const SNOW = 0xdfe7ee, TRENCH = 0xb4cde0, STEEL = 0x7f8b96, ORANGE = 0xd9702c, WHITE = 0xd5dade, SLATE = 0x6f879c, YELLOW = 0xd9ab35;
const MODULES = [ORANGE, WHITE, SLATE, WHITE, ORANGE, SLATE], BOXES = [0xb8492e, 0x3f7197, 0xc9d0d4, 0xd08a2f, 0x4f7f74];

const h1 = (x, k) => { const s = Math.sin(x * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

// small tiling textures: [colour variation] so that one sees oneself move on the snow; ribs of the sheet metal; boards
function texture(kind) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), I = g.createImageData(S, S), T = Math.PI * 2 / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v;
    if (kind === 'corr') { const k = (x % 32) / 32; v = k < 0.12 ? 0.72 : k < 0.5 ? 1 : k < 0.62 ? 0.8 : 0.92; }
    else if (kind === 'metal') v = x % 128 < 3 || y % 128 < 3 ? 0.62 : 0.93 + 0.07 * h1(x * 3 + y * 131, 1);
    else if (kind === 'wood') v = y % 43 < 3 ? 0.5 : 0.86 + 0.12 * h1((y / 43) | 0, 4) + 0.05 * Math.sin(x * T * 3 + y);
    else { const w = (a, b, p) => Math.sin(x * T * a + p) * Math.sin(y * T * b + p * 1.7); v = 0.93 + 0.035 * (w(2, 3, 0.4) + w(5, 4, 2.1) + 0.6 * w(9, 11, 4)) + (kind === 'ice' ? 0.05 * w(3, 7, 1) : 0.03 * h1(x + y * 257, 2)); }
    const i = (y * S + x) * 4; I.data[i] = I.data[i + 1] = I.data[i + 2] = Math.max(0, Math.min(255, v * 255)); I.data[i + 3] = 255;
  }
  g.putImageData(I, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function buildPolar(T, ALT, addSolid) {
  const G = {}, g = n => (G[n] ||= new Geo(TILE[n])), lights = [], bulbs = new Geo(1);
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) }); // the shared builders draw Port-Cassis' look: not here
  const box = (m, a, c, hex, skip = 'ny') => g(m).box(a.x, a.y, a.z, c.x, c.y, c.z, typeof hex === 'number' ? col(hex) : hex, skip);
  const ice = (a, c, skip = 'py ny') => { // darker and bluer towards the bottom
    const B = [[0, 0x4f8fb8], [1, 0x6ea9cc], [2.1, 0x93c3dd], [3.2, 0xb5d6e7], [5.5, 0xcfe3ee], [99, 0]];
    for (let k = 0; k < 5; k++) { const y0 = Math.max(a.y, B[k][0]), y1 = Math.min(c.y, B[k + 1][0]); if (y1 > y0) box('ice', { ...a, y: y0, x: a.x, z: a.z }, { x: c.x, y: y1, z: c.z }, B[k][1], skip); }
  };

  // ---------- floors, stairs, parapets ----------
  buildTerrain(T, unseen, (b, material, o = {}) => {
    const a = { x: b.min.x, y: b.min.y, z: b.min.z }, c = { x: b.max.x, y: b.max.y, z: b.max.z }, deck = a.y > 1, step = !!o.step;
    addSolid(b, !o.floor ? 'concrete' : deck || step ? 'metal' : 'dirt', o); if (o.navOnly || o.invisible) return;
    if (deck && o.floor) { box('metal', a, c, STEEL, ''); for (const z of [a.z, c.z - 0.3]) box('metal', { x: a.x, y: a.y - 0.25, z }, { x: c.x, y: a.y, z: z + 0.3 }, ORANGE, 'py'); return; }
    if (step) { box('metal', a, c, 0x8d98a2); return; }
    if (o.floor) { ice(a, c); g('snow').quad([a.x, c.y, c.z], [c.x, c.y, c.z], [c.x, c.y, a.z], [a.x, c.y, a.z], [0, 1, 0], [a.x / 6, -c.z / 6, c.x / 6, -a.z / 6], col(SNOW)); return; }
    if (deck) { box('corr', a, { ...c, y: c.y - 0.12 }, ORANGE, ''); box('metal', { ...a, y: c.y - 0.12 }, c, YELLOW); return; }
    const y = Math.max(0, c.y - 1.1); ice(a, { ...c, y }); box('corr', { ...a, y }, { ...c, y: c.y - 0.14 }, WHITE); box('snow', { ...a, y: c.y - 0.14 }, c, SNOW);
  });

  // ---------- buildings and cliffs ----------
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL];
  const top = (x0, x1, z0, z1, y) => box('snow', { x: x0 - 0.12, y: y - 0.45, z: z0 - 0.12 }, { x: x1 + 0.12, y, z: z1 + 0.12 }, SNOW, '');
  let n = 0;
  for (const r of rects(T.g, c => c === '#')) {
    const [x0, x1, z0, z1] = world(r), a = { x: x0, y: 0, z: z0 }, tower = x0 === -2 && x1 === 2 && z0 === -2 && z1 === 2;
    addSolid(B3(x0, 0, z0, x1, ROOF, z1), tower ? 'metal' : 'concrete', { navH: 12 });
    if (tower) { for (const [y0, y1, hex] of [[0, 3, STEEL], [3, 5.4, ORANGE], [5.4, 7.8, WHITE], [7.8, 10.2, ORANGE], [10.2, TOWER, WHITE]]) box('corr', { ...a, y: y0 }, { x: x1, y: y1, z: z1 }, hex); box('metal', { x: -2.9, y: 11.4, z: -2.9 }, { x: 2.9, y: 13.8, z: 2.9 }, 0x2c4457, ''); top(-2.9, 2.9, -2.9, 2.9, 14.2); continue; }
    const cliff = r.i0 === 0 || r.j0 === 0 || r.i1 === T.g[0].length || r.j1 === T.g.length || (x0 >= -6 && x1 <= 6), H = ROOF + h1(x0 + z0 * 1.7, 9) * (cliff ? 2.5 : 1);
    if (cliff) { ice(a, { x: x1, y: H, z: z1 }); g('snow').box(x0, H, z0, x1, H + 0.01, z1, col(SNOW), 'ny px nx pz nz'); continue; }
    box('corr', a, { x: x1, y: H, z: z1 }, MODULES[n++ % MODULES.length]); box('metal', { x: x0 - 0.06, y: 6.4, z: z0 - 0.06 }, { x: x1 + 0.06, y: 6.65, z: z1 + 0.06 }, 0x56616b, ''); top(x0, x1, z0, z1, H + 0.3);
  }
  for (const ch in COVERED) for (const r of rects(T.g, c => c === ch)) { // what stands above the Halles
    const [x0, x1, z0, z1] = world(r), y = LEVEL[ch] + CEIL; addSolid(B3(x0, y, z0, x1, ROOF, z1), 'metal', { navH: 0 });
    box('corr', { x: x0, y, z: z0 }, { x: x1, y: ROOF, z: z1 }, x0 < 0 ? ORANGE : SLATE, ''); top(x0, x1, z0, z1, ROOF + 0.3);
  }
  buildWalls(unseen, (b, material, o) => { addSolid(b, 'metal', o); if (!o?.navOnly) box('corr', b.min, b.max, WHITE, ''); });

  // ---------- covers: containers and crates ----------
  ALT.COVERS.forEach(([x0, x1, z0, z1, h, y], i) => {
    const tall = h > 2, under = T.floorAt((x0 + x1) / 2, (z0 + z1) / 2) !== y; // under a deck: the bots' ground grid is the deck (bots/index.js looks at the boxes themselves there)
    addSolid(B3(x0, y, z0, x1, y + h, z1), tall ? 'metal' : 'wood', { noNav: under });
    box(tall ? 'corr' : 'wood', { x: x0, y, z: z0 }, { x: x1, y: y + h - 0.12, z: z1 }, tall ? BOXES[i % BOXES.length] : 0xb48a58); box('snow', { x: x0, y: y + h - 0.12, z: z0 }, { x: x1, y: y + h, z: z1 }, y === 3 && T.g[T.cellOf(x0, z0)[1]][T.cellOf(x0, z0)[0]] === 'C' ? 0x8a939b : SNOW);
  });

  // ---------- bottom of the crevasse, mountains ----------
  { const B = ALT.BOUNDS; g('snow').quad([-8, 0, B.maxZ], [8, 0, B.maxZ], [8, 0, B.minZ], [-8, 0, B.minZ], [0, 1, 0], [-8 / 6, -B.maxZ / 6, 8 / 6, -B.minZ / 6], col(TRENCH)); }
  for (const [d, h, hex, N] of [[250, 74, 0x9fb6cc, 46], [185, 40, 0xc6d5e2, 64]]) for (let i = 0; i < N; i++) {
    const P = (k, y) => { const a = k / N * Math.PI * 2; return [Math.cos(a) * d * 1.15, y, Math.sin(a) * d]; }, H = k => h * (0.35 + 0.65 * h1((k + N) % N, d) * (0.6 + 0.4 * Math.sin((k % N) * 0.7)));
    const a = P(i + 1, -4), b = P(i, -4), c = P(i, H(i)), e = P(i + 1, H(i + 1)), nx = -(a[0] + b[0]) / 2, nz = -(a[2] + b[2]) / 2, l = Math.hypot(nx, nz), lean = H(i + 1) > H(i) ? 0.5 : -0.5; g('far').quad(a, b, c, e, [nx / l - lean * nz / l, 0.5, nz / l + lean * nx / l], [0, 0, 1, 1], col(hex));
  }

  // ---------- lamps on the walls, one every 10 m or so: the only light at night ----------
  const lamp = (x, y, z, floor, dx, dz) => { if (lights.some(l => Math.hypot(l.x - x, l.z - z) < 10 && Math.abs(l.y - y) < 2)) return; lights.push({ x: x + dx * 0.5, y, z: z + dz * 0.5, floor }); const u = x + dx * 0.12, v = z + dz * 0.12; bulbs.box(u - 0.14, y - 0.08, v - 0.14, u + 0.14, y + 0.08, v + 0.14, [1, 1, 1]); };
  for (let j = 0; j < T.g.length; j++) for (let i = 0; i < T.g[0].length; i++) {
    const x = GX0 + i * CELL + 1, z = GZ0 + j * CELL + 1, f = T.levelCell(x, z); if (f == null) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (T.at(i + dx, j + dz) === '#') lamp(x + dx, f + 2.8, z + dz, f, -dx, -dz);
  }
  for (const [x0, , z0, z1] of ALT.BRIDGES) for (const s of [1, -1]) lamp(x0 * s, 2.3, (z0 + z1) / 2, 0, -Math.sign(x0 * s), 0); // under the decks

  const meshes = [], maps = {};
  for (const k in G) { const m = G[k].mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: k === 'ice' ? 0.35 : k === 'corr' || k === 'metal' ? 0.6 : 0.95, map: k === 'far' ? null : (maps[k] ||= texture(k)) }), k === 'far' ? { cast: false, receive: false } : {}); m.name = 'map_' + k; m.userData.static = true; meshes.push(m); }
  return { meshes, bulbs, lights };
}
