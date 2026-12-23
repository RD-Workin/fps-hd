// Grey version of a map: what blocks is exactly what is drawn. The masses, walls, stairs and covers are plain boxes with
// a 1 m grid, tinted by use (floor heights, walls, low and high covers), to try sizes, routes and rhythm before any decor.
import * as THREE from 'three';
import { CELL, GX0, GZ0, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';

const ROOF = 8; // top of every building
const TINT = { ground: 0x8d9196, mid: 0x7f97a8, high: 0x9c8fae, mass: 0x5d6268, ceiling: 0xd6dade, wall: 0x777d84, low: 0xc9a45c, tall: 0xa9743f, west: 0x5f8fb8, east: 0xb8705f };

function gridTexture() { // 2 x 2 m: a line every metre, stronger every 2 m
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S);
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(S / 2 - 1, 0, 2, S); g.fillRect(0, S / 2 - 1, S, 2);
  g.fillStyle = 'rgba(0,0,0,.36)'; g.fillRect(0, 0, 2, S); g.fillRect(0, 0, S, 2); g.fillRect(S - 2, 0, 2, S); g.fillRect(0, S - 2, S, 2);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// Colliders through addSolid (world/index.js), then one mesh of the same boxes. Returns { mesh, material }.
export function buildGrey(T, ALT, addSolid) {
  const G = new Geo(2), B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) }); // the shared builders draw Port-Cassis' look: not here
  const solid = (hex, skip) => (box, material, o = {}) => {
    addSolid(box, material, o); if (o.navOnly || o.invisible) return;
    const { min: a, max: b } = box, c = typeof hex === 'function' ? hex(box) : hex;
    G.box(a.x, a.y, a.z, b.x, b.y, b.z, col(c), skip);
  };
  buildTerrain(T, unseen, solid(b => (b.max.y > 1.6 ? TINT.high : b.max.y > 0.05 ? TINT.mid : TINT.ground), 'ny'));
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL];
  const mass = (list, y0) => { for (const r of list) { const [x0, x1, z0, z1] = world(r); solid(TINT.mass, 'ny')(B3(x0, y0, z0, x1, ROOF, z1), 'concrete', { navH: y0 ? 0 : 12 });
    if (y0) G.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0 / 2, z0 / 2, x1 / 2, z1 / 2], col(TINT.ceiling)); } };
  mass(rects(T.g, c => c === '#'), 0);
  for (const ch in COVERED) mass(rects(T.g, c => c === ch), LEVEL[ch] + CEIL);
  buildWalls(unseen, solid(TINT.wall, ''));
  for (const [x0, x1, z0, z1, h] of ALT.COVERS) { const y = T.floorAt((x0 + x1) / 2, (z0 + z1) / 2); solid(h > 2 ? TINT.tall : TINT.low, 'ny')(B3(x0, y, z0, x1, y + h, z1), 'concrete'); }
  // ground, with a tinted strip behind each base (which way am I facing?)
  const { minX, maxX, minZ, maxZ } = ALT.BOUNDS, floor = (x0, x1, y, hex) => G.quad([x0, y, maxZ], [x1, y, maxZ], [x1, y, minZ], [x0, y, minZ], [0, 1, 0], [x0 / 2, -maxZ / 2, x1 / 2, -minZ / 2], col(hex));
  floor(minX, maxX, 0, TINT.ground); floor(minX, -34, 0.01, TINT.west); floor(34, maxX, 0.01, TINT.east);
  const material = new THREE.MeshStandardMaterial({ map: gridTexture(), vertexColors: true, roughness: 0.95 });
  const mesh = G.mesh(material); mesh.name = 'world_grey'; mesh.userData.static = true;
  return { mesh, material };
}
