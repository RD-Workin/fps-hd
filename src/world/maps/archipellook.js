// Look and boxes of « L'Archipel » (maps/archipel.js). First version: plain shapes, exactly what stops the players' feet.
import * as THREE from 'three';
import { CELL, GX0, GZ0, GW, GH, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';

export const SEA = -0.55; // m: level of the lagoon under the floor of the islands
const SAND = col(0xecd9ae), WET = col(0xd9bf8c), PLANK = col(0x9c7a54), HUT = col(0xc79a62), STRAW = col(0xb9985a), STONE = col(0xcabfa8), ROCK = col(0x9b8f7e), GREEN = col(0x4d7a34);

export function buildArchipel(T, ALT, addSolid) {
  const G = {}, g = n => (G[n] ||= new Geo(2)), bulbs = new Geo(1), lights = [];
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const box = (m, x0, y0, z0, x1, y1, z1, c) => g(m).box(x0, y0, z0, x1, y1, z1, c, 'ny');
  const solid = (r, y0, y1, material, o) => addSolid(B3(r[0], y0, r[2], r[1], y1, r[3]), material, o);

  // terrace of the lighthouse, its stairs and its low walls
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) });
  buildTerrain(T, unseen, (b, material, o = {}) => { addSolid(b, 'concrete', o); if (!o.navOnly && !o.invisible) box('plain', b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z, STONE); });

  // ground
  const bridge = (i, j) => { const x = GX0 + (i + 0.5) * CELL, z = GZ0 + (j + 0.5) * CELL; return ALT.BRIDGES_AT.some(([a, b, p, q]) => x > a && x < b && z > p && z < q); };
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL];
  for (const r of rects(T.g, c => c !== 'w' && c !== ',')) { const [x0, x1, z0, z1] = world(r); const w = bridge(r.i0, r.j0); box('plain', x0, w ? -0.12 : -3, z0, x1, 0, z1, w ? PLANK : SAND); }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x19b4c4, roughness: 0.12 })); sea.position.y = SEA; sea.name = 'map_water'; sea.userData.water = true;

  // houses, planted walls, boulders, lighthouse, posts of the shelters
  for (const r of ALT.HUTS) { solid(r, 0, 4.6, 'wood', { navH: 12 }); box('plain', r[0], 0, r[2], r[1], 3, r[3], HUT); box('plain', r[0] - 0.4, 3, r[2] - 0.4, r[1] + 0.4, 4.6, r[3] + 0.4, STRAW); }
  for (const r of ALT.GARDENS) { solid(r, 0, 2.6, 'concrete', { navH: 12 }); box('plain', r[0], 0, r[2], r[1], 2.3, r[3], STONE); box('plain', r[0] + 0.2, 2.3, r[2] + 0.2, r[1] - 0.2, 2.6, r[3] - 0.2, GREEN); }
  for (const r of ALT.ROCKS) { solid(r, -3, 5, 'concrete', { navH: 12 }); box('plain', r[0], -3, r[2], r[1], 5, r[3], ROCK); }
  solid(ALT.TOWER, 0, 24, 'concrete', { navH: 12 }); box('plain', -2.6, 3, -2.6, 2.6, 24, 2.6, col(0xf3ede0));
  for (const [x0, x1, z0, z1] of ALT.SHELTERS) {
    for (const x of [x0 + 0.2, (x0 + x1) / 2, x1 - 0.2]) for (const z of [z0 + 0.2, z1 - 0.2]) { solid([x - 0.17, x + 0.17, z - 0.17, z + 0.17], 0, 3, 'wood', {}); box('plain', x - 0.15, 0, z - 0.15, x + 0.15, 3, z + 0.15, PLANK); }
    addSolid(B3(x0 - 0.6, 3, z0 - 0.6, x1 + 0.6, 4.4, z1 + 0.6), 'wood', { navH: 0 }); box('plain', x0 - 0.6, 3, z0 - 0.6, x1 + 0.6, 4.4, z1 + 0.6, STRAW);
  }
  for (const [x0, x1, z0, z1, h, y] of ALT.COVERS) { solid([x0, x1, z0, z1], y, y + h, 'wood', {}); box('plain', x0, y, z0, x1, y + h, z1, h > 2 ? HUT : PLANK); }

  // the lagoon is out of play: an invisible wall along every shore, on the side of the water, open to bullets and eyes
  const land = (i, j) => { const c = T.at(i, j); return i >= 0 && j >= 0 && i < GW && j < GH && c !== 'w' && c !== '#'; }, runs = new Map();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) if (land(i, j)) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const I = i + di, J = j + dj, out = I < 0 || J < 0 || I >= GW || J >= GH; if (!out && T.at(I, J) !== 'w') continue;
    const k = di ? ['x', GX0 + (i + (di > 0 ? 1 : 0)) * CELL, di].join() : ['z', GZ0 + (j + (dj > 0 ? 1 : 0)) * CELL, dj].join(), t = di ? GZ0 + j * CELL : GX0 + i * CELL; if (!runs.has(k)) runs.set(k, []); runs.get(k).push(t);
  }
  for (const [k, ts] of runs) { const [ax, p, d] = k.split(','), a = Math.min(+p, +p + 0.4 * d), b = a + 0.4, m = []; ts.sort((u, v) => u - v);
    for (const t of ts) { const e = m[m.length - 1]; if (e && Math.abs(e[1] - t) < 1e-6) e[1] = t + CELL; else m.push([t, t + CELL]); }
    for (const [u, v] of m) addSolid(ax === 'x' ? B3(a, 0, u, b, 8, v) : B3(u, 0, a, v, 8, b), 'concrete', { invisible: true, navH: 8 }); }

  // and for the bots the water itself is a wall: a goal that falls in it is moved to the nearest shore instead of being walked to
  for (const r of rects(T.g, c => c === 'w')) { const [x0, x1, z0, z1] = world(r); addSolid(B3(x0, 0, z0, x1, 8, z1), 'concrete', { navOnly: true }); }

  const meshes = Object.keys(G).map(k => { const m = G[k].mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); m.name = 'map_' + k; m.userData.static = true; return m; });
  return { meshes: [...meshes, sea], bare: {}, bulbs, lights, clear: [sea], chunks: { tile: 45, minTris: 4000 } };
}
