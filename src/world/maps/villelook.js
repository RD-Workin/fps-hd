// Look of « Centre-ville »: glass towers, paved banks and an expressway in a trench, at sunset. Built at load from the map's
// grid (maps/ville.js). What stops the players' feet is still the plain boxes of terrain.js, buildings.js and COVERS; bullets
// and eyes meet what is drawn (shots.js), and go through the glass of the railings and through the leaves.
// Rules: a drawn wall stays within 25 cm of its box up to head height · nothing without a collider stands away from a wall.
import * as THREE from 'three';
import { CELL, GX0, GZ0, GW, GH, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects, DECK } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';
import { SUN_AZ } from '../env.js';
import { createKit } from './parts.js';
import { litLeaf } from '../materialTune.js';
import { slab, createVehicles } from './villeshapes.js';
import { curtain, screenSheet, signSheet, SCREENS, SHOPS, NAMES, AWNINGS } from './villemats.js';

const ROOF = 10.6, SHOP = 3.05, FLOOR0 = 6.9, FLOOR = 3.4; // lowest roofs · height of a shop window · first office floor, and the next ones
const TILE = { dalle: 3.6, sol: 3.6, beton: 3, road: 4, haie: 1, panel: 2, tole: 2, steel: 2, rail: 2, rubber: 2, paint: 1 };
const SCANS = ['dalle', 'sol', 'beton', 'road', 'haie', 'panel', 'tole']; // the others are plain materials
const W = [1, 1, 1], WHITE = col(0xe6e4df), STONE = col(0xcfc6b8), DARK = col(0x24272c), BRONZE = col(0x5a4636), STEEL = col(0xa9afb5), GRANITE = col(0x4a4b50), WOOD = col(0x9a6a40), CONCRETE = col(0xc9c6c0);
const GLASS = [col(0x7d95a8), col(0x8f8a80), col(0x6f8f92), col(0x8893b0)], CARS = [col(0xb9bec4), col(0x7e1a1c), col(0x1d2a3f), col(0xe2e2de), col(0x2b2d30)];
const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k], clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function buildCity(T, ALT, addSolid) {
  const G = {}, R = rng(41), g = n => (G[n] ||= new Geo(TILE[n] || 1)), lights = [], bulbs = new Geo(1);
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const box = (m, x0, y0, z0, x1, y1, z1, c = W, skip = '') => g(m).box(x0, y0, z0, x1, y1, z1, c, skip);
  // a face: runs along ax at p, looks to d (+1 / -1). u along, y up, o outwards
  const at = (f, u, y, o = 0) => (f.ax === 'x' ? [u, y, f.p + f.d * o] : [f.p + f.d * o, y, u]);
  const fbox = (m, f, u0, u1, y0, y1, o0, o1, c, skip = '') => { const a = at(f, u0, y0, o0), b = at(f, u1, y1, o1); box(m, Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), c, skip); };
  // picture on a face, read from the front; uv = [u0, v0, u1, v1]
  const picture = (m, f, u, y, w, h, o, uv) => { const s = (f.ax === 'x' ? f.d : -f.d) * w / 2, a = at(f, u - s, y, o), b = at(f, u + s, y, o); g(m).quad(a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]], at({ ...f, p: 0 }, 0, 0, 1), uv, W); };
  const flat = (m, x0, z0, x1, z1, y, c) => g(m).quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [x0 / g(m).tile, -z1 / g(m).tile, x1 / g(m).tile, -z0 / g(m).tile], c);
  const block = (m, x0, y0, z0, x1, y1, z1, r, c = W, b = 0, seg = 3, under = false) => slab(g(m), x0, y0, z0, x1, y1, z1, r, c, b, seg, under); // a box with round corners
  const fblock = (m, f, u0, u1, y0, y1, o0, o1, r, c, b = 0, seg = 3, under = false) => { const a = at(f, u0, y0, o0), e = at(f, u1, y1, o1); block(m, Math.min(a[0], e[0]), y0, Math.min(a[2], e[2]), Math.max(a[0], e[0]), y1, Math.max(a[2], e[2]), r, c, b, seg, under); };
  const leafN = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), A = new THREE.Vector3(), Bv = new THREE.Vector3();
  const props = [], prop = (n, x, y, z, ry = 0, o = {}) => props.push([n, x, y, z, { ry, ...o }]), facing = f => (f.ax === 'x' ? (f.d > 0 ? 0 : Math.PI) : f.d * Math.PI / 2); // models (hdprops.js); their front looks to +z
  const fprop = (n, f, u, y, o, k = {}, turn = 0) => { const a = at(f, u, y, o); prop(n, a[0], y, a[2], facing(f) + turn, k); };
  const kit = createKit(g, TILE);
  const here = t => kit.put(t.G, new THREE.Matrix4());

  // ---------- colliders of the shared builders, kept to be dressed ----------
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) }), rails = [];
  buildTerrain(T, unseen, (b, material, o = {}) => {
    const a = b.min, c = b.max;
    addSolid(b, o.parapet ? 'metal' : 'concrete', o); if (o.navOnly || o.invisible) return;
    if (o.parapet) { rails.push([a, c, o.stair]); return; }
    if (o.step) { box('beton', a.x, a.y, a.z, c.x, c.y - 0.05, c.z, sh(CONCRETE, 0.8), 'ny py'); box('dalle', a.x, c.y - 0.05, a.z, c.x, c.y, c.z, [1.05, 1.03, 1], 'ny'); }
  });
  buildWalls(unseen, (b, material, o) => { addSolid(b, 'metal', o); if (o?.navOnly) return; const a = b.min, c = b.max; box('panel', a.x, a.y, a.z, c.x, c.y, c.z, STONE); });

  // ---------- railings: glass between steel posts, a line of light under the hand rail ----------
  for (const [a, c, stair] of rails) {
    const ax = c.x - a.x > c.z - a.z, L = c.y - 1.1, mid = ax ? (a.z + c.z) / 2 : (a.x + c.x) / 2, f = { ax: ax ? 'x' : 'z', p: mid, d: 1 }, u0 = ax ? a.x : a.z, u1 = ax ? c.x : c.z, n = Math.max(1, Math.round((u1 - u0) / 1.5));
    if (stair) { box('beton', a.x, 0, a.z, c.x, L, c.z, CONCRETE, 'ny'); }
    fbox('steel', f, u0, u1, L, L + 0.1, -0.06, 0.06, sh(STEEL, 0.55), 'ny'); if (L > 5 && !stair) fbox('panel', f, u0, u1, L + 0.1, L + 1.0, -0.05, 0.05, WHITE, 'ny'); /* a Terrasse overlooks everything: its edge hides who crouches there */ else fbox('glass', f, u0, u1, L + 0.1, L + 1.0, -0.008, 0.008, W, 'ny py');
    fbox('rail', f, u0, u1, L + 1.04, L + 1.1, -0.045, 0.045, STEEL); fbox('led', f, u0 + 0.02, u1 - 0.02, L + 1.022, L + 1.04, -0.02, 0.02, W);
    for (let i = 0; i <= n; i++) { const u = clamp(u0 + (u1 - u0) * i / n, u0 + 0.02, u1 - 0.02); fbox('rail', f, u - 0.02, u + 0.02, L, L + 1.05, -0.035, 0.035, sh(STEEL, 0.8), 'ny py'); }
  }

  // ---------- what each block of the plan is ----------
  // long blocks are cut in buildings of 16 m at most; the ones towards the sun stay low, the others rise and catch its light
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL], owner = T.g.map(r => r.map(() => null));
  const cut = r => { const w = r.i1 - r.i0, h = r.j1 - r.j0, n = Math.ceil(Math.max(w, h) / 8); return Array.from({ length: n }, (_, k) => (w >= h ? { ...r, i0: r.i0 + Math.round(w * k / n), i1: r.i0 + Math.round(w * (k + 1) / n) } : { ...r, j0: r.j0 + Math.round(h * k / n), j1: r.j0 + Math.round(h * (k + 1) / n) })); };
  const STYLES = ['verre', 'trame', 'bande'], styles = new Map(), styleOf = (x0, x1, z0, z1) => { const a = [x0, z0].join(), b = [-x1, -z1].join(); if (!styles.has(a)) { const k = (R() * 3) | 0; styles.set(a, k); styles.set(b, k); } return styles.get(a); }; // balconies hide as much on both halves
  const blocks = rects(T.g, c => c === '#').flatMap(r => { const p = world(r); return p[0] >= -6 && p[1] <= 6 && p[2] > GZ0 && p[3] < -GZ0 ? [r] : cut(r); }).map((r, n) => {
    const [x0, x1, z0, z1] = world(r), shaft = x0 >= -6 && x1 <= 6 && r.j0 > 0 && r.j1 < GH, tower = shaft && x0 === -2 && z0 === -2, edge = r.i0 === 0 || r.j0 === 0 || r.i1 === GW || r.j1 === GH, small = Math.min(x1 - x0, z1 - z0) < 5 && !edge;
    const sunny = z1 > 22 || z1 > 0 && x0 < -40, k = R(), b = { x0, x1, z0, z1, n, edge, kind: tower ? 'tower' : shaft ? 'shaft' : 'building', style: STYLES[styleOf(x0, x1, z0, z1)], c: GLASS[(R() * 4) | 0] };
    b.h = shaft ? ROOF : FLOOR0 + FLOOR * (small ? 1.2 : sunny ? 1.2 + (k > 0.7 ? 1 : 0) : edge ? 5 + ((k * 9) | 0) : 2.2 + ((k * 3) | 0));
    for (let j = r.j0; j < r.j1; j++) for (let i = r.i0; i < r.i1; i++) owner[j][i] = b;
    addSolid(B3(x0, 0, z0, x1, tower ? 16 : ROOF, z1), 'concrete', { navH: 12 });
    return b;
  });
  const deckCell = (i, j) => T.deckAt(GX0 + i * CELL + 1, GZ0 + j * CELL + 1), inside = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH;
  const low = (i, j) => { const c = T.at(i, j); return c in LEVEL ? LEVEL[c] : inside(i, j) && T.stairId[j][i] >= 0 ? T.stairs[T.stairId[j][i]].low : null; };

  // ---------- every wall one can see: faces between a floor and what is higher next to it, merged along their line ----------
  const runs = new Map(), face = (i, j, di, dj, y0, y1, b, under) => {
    const ax = di ? 'z' : 'x', p = di ? GX0 + (i + (di > 0 ? 1 : 0)) * CELL : GZ0 + (j + (dj > 0 ? 1 : 0)) * CELL, d = -(di || dj), u = di ? GZ0 + j * CELL : GX0 + i * CELL, hall = T.at(i, j) in COVERED;
    const k = [ax, p, d, y0, y1, b ? b.n : -1, under, hall].join(); if (!runs.has(k)) runs.set(k, { ax, p, d, y0, y1, b, under, hall, l: [] }); runs.get(k).l.push(u);
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const y = low(i, j); if (y == null) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + di, J = j + dj, b = inside(I, J) ? owner[J][I] : null, h = b ? b.h : low(I, J), deck = deckCell(i, j); if (h == null) continue;
      if (deck && (b || !deckCell(I, J)) && (b || h >= 3)) face(i, j, di, dj, 0, b ? 3 - DECK : 3, b, true);
      if (inside(I, J) && T.stairId[J][I] >= 0 && !b) continue; // the side of a flight of stairs is drawn with its railing
      if (h > y + 0.45 && !deckCell(I, J)) face(i, j, di, dj, y, h, b, false);
    }
  }
  const faces = [];
  for (const f of runs.values()) {
    f.l.sort((a, b) => a - b); const m = []; for (const u of f.l) { const e = m[m.length - 1]; if (e && Math.abs(e[1] - u) < 1e-6) e[1] = u + CELL; else m.push([u, u + CELL]); }
    for (const [a, b] of m) faces.push({ ...f, u0: a, u1: b });
  }
  let shopN = 0; const garden = [];
  for (const f of faces) {
    const kind = f.b?.kind; if (kind === 'tower' && !f.under) continue;
    if (f.y0 === 0) { trench(f); if (kind === 'building' && !f.under) offices(f, 3); }
    else if (kind === 'shaft') vent(f); else if (f.b) { if (f.hall) hallWall(f); else { shops(f, f.y0); offices(f, f.y0 + 3.9); } }
    else shops(f, f.y0);
  }

  // ---------- expressway: retaining walls, line of light, closed tunnel at each end ----------
  function trench(f) {
    const L = f.u1 - f.u0, top = f.b ? 3 : f.y1, end = f.b?.edge && f.ax === 'x' && Math.abs(f.p) > 37, n = Math.max(1, Math.round(L / 3)), w = L / n;
    fbox('beton', f, f.u0, f.u1, 0, top, -0.05, 0, sh(CONCRETE, f.under ? 0.85 : 1), 'ny');
    if (f.b?.kind === 'shaft' && !f.under) { // above the walls the shaft is a hanging garden in a white frame, louvres at its foot
      fbox('panel', f, f.u0, f.u1, 3, 3.2, 0, 0.12, WHITE); for (let y = 3.35; y < 4.5; y += 0.2) fbox('steel', f, f.u0 + 0.3, f.u1 - 0.3, y, y + 0.1, 0, 0.1, sh(STEEL, 0.6)); fbox('haie', f, f.u0 + 0.2, f.u1 - 0.2, 4.6, 9.7, 0, 0.12, [0.85, 0.9, 0.75], 'ny'); for (const u of [f.u0 + 0.1, f.u1 - 0.1]) fbox('panel', f, u - 0.1, u + 0.1, 3.2, ROOF - 0.3, 0, 0.16, WHITE, 'ny'); garden.push(f);
    }
    if (end) { // the tunnel, closed: flood gate, signals, hazard stripe
      fbox('panel', f, f.u0 + 0.7, f.u1 - 0.7, 0, 2.95, 0, 0.16, sh(WHITE, 0.8), 'ny'); fbox('tole', f, f.u0 + 1, f.u1 - 1, 0, 2.65, 0.1, 0.2, sh(STEEL, 0.55), 'ny'); for (let u = f.u0 + 1; u < f.u1 - 1.1; u += 0.5) fbox('panel', f, u, u + 0.25, 0.1, 0.34, 0.2, 0.205, col(0xd9a21c)); fbox('steel', f, -0.03, 0.03, 0, 2.65, 0.2, 0.22, DARK);
      for (const u of [-3, 0, 3]) { fbox('panel', f, u - 0.3, u + 0.3, 2.05, 2.6, 0.2, 0.24, DARK); fbox('rouge', f, u - 0.2, u + 0.2, 2.28, 2.36, 0.24, 0.25, W); fbox('rouge', f, u - 0.04, u + 0.04, 2.12, 2.52, 0.24, 0.25, W); }
      return;
    }
    fbox('beton', f, f.u0, f.u1, 0, 0.32, 0, 0.12, sh(CONCRETE, 0.62), 'ny'); // kerb of the wall
    for (let i = 0; i <= n; i++) { const u = clamp(f.u0 + i * w, f.u0 + 0.12, f.u1 - 0.12); fbox('beton', f, u - 0.12, u + 0.12, 0.3, top - 0.25, 0, 0.09, sh(CONCRETE, 0.9), 'ny'); }
    if (!f.under) { fbox('panel', f, f.u0, f.u1, top - 0.28, top, 0, 0.14, WHITE); fbox('led', f, f.u0, f.u1, top - 0.31, top - 0.28, 0.02, 0.1, W); if (top > 3.5) fbox('panel', f, f.u0, f.u1, 2.8, 3.0, 0, 0.1, sh(WHITE, 0.8)); }
    if (!f.under) for (let k = 0; k < Math.max(1, Math.round(L / 8)); k++) lamp(f, clamp(f.u0 + L * (k + 0.5) / Math.max(1, Math.round(L / 8)) + 1.1, f.u0 + 0.3, f.u1 - 0.3), 2.35, 0);
    if (!f.b && L > 5 && !f.under) { const u = f.u0 + (Math.floor(n / 2) + 0.5) * w; fbox('panel', f, u - 0.26, u + 0.26, 1.0, 1.75, 0, 0.16, col(0xd8601c)); fbox('steel', f, u - 0.19, u + 0.19, 1.08, 1.45, 0.16, 0.17, DARK); fbox('panel', f, u - 0.3, u + 0.3, 1.85, 2.25, 0, 0.05, col(0x0d4fa0)); fbox('panel', f, u - 0.04, u + 0.04, 1.92, 2.18, 0.05, 0.055, WHITE); fbox('panel', f, u - 0.13, u + 0.13, 2.01, 2.09, 0.05, 0.056, WHITE); } // emergency phone
  }

  function vent(f) { const L = f.u1 - f.u0, m = (f.u0 + f.u1) / 2; // the ventilation shaft of the expressway, seen from the banks: white plates and a screen
    fbox('dalle', f, f.u0, f.u1, f.y0, f.y0 + 0.3, 0, 0.1, GRANITE, 'ny'); fbox('panel', f, f.u0, f.u1, f.y0 + 0.3, 9.6, 0, 0.06, WHITE, 'ny'); fbox('led', f, f.u0, f.u1, 9.6, 9.66, 0, 0.08, W);
    if (L > 3) { fbox('steel', f, m - 1.36, m + 1.36, f.y0 + 1.0, f.y0 + 5.5, 0.06, 0.13, DARK); picture('ecrans', f, m, f.y0 + 1.08, 2.56, 4.32, 0.135, SCREENS.poster[f.d > 0 ? 0 : 2]); } }

  // ---------- street level: shop windows between stone pillars, a canopy, lit signs ----------
  // is the solid behind this wall at least 3 m thick between u0 and u1? then its windows have a real depth
  function thick(f, y0, u0, u1) { for (let u = u0 + 0.5; u < u1; u += 1) { const p = at(f, u, 0, -3), c = T.cellOf(p[0], p[2]); if (!inside(...c)) continue; const l = low(...c); if (l != null && l <= y0 || deckCell(...c) || T.at(...c) in COVERED) return false; } return true; }
  function shops(f, y0) {
    const L = f.u1 - f.u0, n = Math.max(1, Math.round(L / 3)), w = L / n, tall = !!f.b, H = tall ? SHOP : 2.6, stone = f.b ? [STONE, WHITE, GRANITE, STONE][f.b.n % 4] : STONE, deep = (!f.b || y0 === 3) && thick(f, y0, f.u0, f.u1) ? 1.1 : 0, si = shopN % SHOPS.length;
    fblock('dalle', f, f.u0, f.u1, y0, y0 + 0.28, -0.12, 0.13, 0.03, sh(GRANITE, 1.3), 0.03, 2);
    if (w < 1.7) { fbox('panel', f, f.u0, f.u1, y0, y0 + (tall ? 3.9 : 3), 0, 0.06, stone, 'ny'); if (tall) lamp(f, (f.u0 + f.u1) / 2, y0 + 2.7, y0); return; }
    for (let i = 0; i <= n; i++) { const u = clamp(f.u0 + i * w, f.u0 + 0.17, f.u1 - 0.17); // pillars: a plinth, a round-edged shaft, a capital
      fblock('panel', f, u - 0.17, u + 0.17, y0, y0 + H, -0.1, 0.17, 0.04, stone, 0, 1); fblock('panel', f, u - 0.2, u + 0.2, y0, y0 + 0.42, -0.1, 0.2, 0.04, sh(GRANITE, 1.3), 0, 1); fblock('panel', f, u - 0.2, u + 0.2, y0 + H - 0.2, y0 + H, -0.1, 0.2, 0.03, stone, 0, 1, true); }
    fbox('panel', f, f.u0, f.u1, y0 + H, y0 + (tall ? 3.9 : 3), 0, 0.12, tall ? DARK : stone); if (tall) { fblock('panel', f, f.u0 - 0.02, f.u1 + 0.02, y0 + 3.78, y0 + 3.94, -0.1, 0.24, 0.04, stone, 0.04, 2, true); fbox('panel', f, f.u0, f.u1, y0 + H - 0.03, y0 + H + 0.05, 0, 0.17, sh(DARK, 1.6)); } else fblock('panel', f, f.u0, f.u1, y0 + 2.84, y0 + 3, -0.1, 0.2, 0.04, WHITE, 0.03, 2, true);
    for (let i = 0; i < n; i++) { const a = f.u0 + i * w + 0.17, b = a + w - 0.34, m = (a + b) / 2, k = R();
      if (k < 0.12) { fbox('tole', f, a, b, y0 + 0.28, y0 + H, -0.06, -0.02, sh(STEEL, 0.7), 'ny'); fbox('steel', f, a, b, y0 + H - 0.3, y0 + H, -0.02, 0.12, DARK); fbox('steel', f, a, b, y0 + 0.28, y0 + 0.36, -0.03, 0.02, DARK); continue; } // shutter down
      if (k < 0.24 && tall) { fbox('panel', f, a, b, y0 + 0.28, y0 + H, -0.1, -0.03, sh(stone, 0.9), 'ny'); fblock('steel', f, m - 0.7, m + 0.7, y0 + 0.62, y0 + 2.78, -0.1, 0.1, 0.02, DARK, 0.02, 2, true); picture('ecrans', f, m, y0 + 0.72, 1.22, 1.96, 0.105, SCREENS.poster[(R() * 4) | 0]); continue; } // lit poster
      const door = k > 0.7, F = (u0, u1, v0, v1, o = 0.03) => fbox('steel', f, u0, u1, v0, v1, -0.05, o, sh(DARK, 1.2)); // frame of the window, set back between the pillars
      for (const u of [a, b - 0.06]) F(u, u + 0.06, y0 + 0.28, y0 + H); F(m - 0.025, m + 0.025, y0 + 0.28, y0 + H); F(a, b, y0 + 2.32, y0 + 2.38); F(a, b, y0 + 0.28, y0 + 0.36); F(a, b, y0 + H - 0.06, y0 + H);
      if (deep) { fbox('glass', f, a, b, y0 + 0.36, y0 + H - 0.06, -0.02, -0.012, W, 'ny py'); display(f, y0, a, b, H, deep, tall ? si + ((i / 3) | 0) : (i + si) % 12, i === 0 ? deep : 0.02, i === n - 1 ? deep : 0.02, door); } else fbox('vitrine', f, a, b, y0 + 0.36, y0 + H - 0.06, -0.03, -0.01, W, 'ny py');
      if (door) for (const s of [-1, 1]) { fbox('rail', f, m + s * 0.11 - 0.015, m + s * 0.11 + 0.015, y0 + 0.9, y0 + 1.7, 0.05, 0.08, STEEL); for (const v of [0.95, 1.62]) fbox('rail', f, m + s * 0.11 - 0.01, m + s * 0.11 + 0.01, y0 + v, y0 + v + 0.03, 0, 0.06, STEEL); } // door handles
    }
    if (!tall) return;
    if (L >= 4 && AWNINGS[si]) awning(f, y0, AWNINGS[si]);
    else if (L >= 4) { fblock('panel', f, f.u0 + 0.05, f.u1 - 0.05, y0 + 3.0, y0 + 3.13, 0.05, 1.05, 0.06, sh(DARK, 1.2), 0.03, 3, true); fbox('led', f, f.u0 + 0.2, f.u1 - 0.2, y0 + 2.985, y0 + 3.0, 0.9, 0.96, W); for (let u = f.u0 + 0.5; u < f.u1; u += Math.max(1.6, (L - 1) / Math.round(L / 2.6))) { const t = kit.parts(); t.tube('rail', at(f, u, y0 + 3.72, 0.1), at(f, u, y0 + 3.12, 0.92), 0.014, STEEL, 6); here(t); } } // canopy on its rods
    if (L >= 4) { for (let k = 0; k < Math.max(1, Math.round(L / 9)); k++) { const q = Math.max(1, Math.round(L / 9)), u = f.u0 + L * (k + 0.5) / q, i = shopN++ % SHOPS.length, sw = Math.min(3.6, L / q - 0.6); picture('enseignes', f, u, y0 + 3.17, sw, sw * 0.17, 0.13, [0, 1 - (i + 1) / 16, 1, 1 - i / 16]); if (SHOPS[i] === 'PHARMACIE') cross(f, clamp(u - sw / 2 - 0.5, f.u0 + 0.3, f.u1 - 0.3), y0 + 3.75); } }
    lamp(f, f.u0 + (n > 1 ? w : L / 2), y0 + 2.75, y0);
  }
  // behind the glass: a stage with goods, the room of the shader at its back. s0, s1: how far the side walls lean in (two windows meet at a corner)
  function display(f, y0, a, b, H, D, shop, s0, s1, door) {
    const Q = (m, p, q, r, s, n, c) => g(m).quad(p, q, r, s, at({ ...f, p: 0 }, 0, n[1], n[2]).map((v, i) => v + (n[0] && i === (f.ax === 'x' ? 0 : 2) ? n[0] : 0)), [0, 0, 1, 1], c), fl = (f.ax === 'x' ? f.d > 0 : f.d < 0), y1 = y0 + 0.3, y2 = y0 + H - 0.02, A = a + s0, B = b - s1, kind = shop % 12, tone = [[0.3, 0.42, 0.4], [0.42, 0.26, 0.17], [0.72, 0.76, 0.74], [0.25, 0.3, 0.42], [0.62, 0.44, 0.26], [0.4, 0.12, 0.14], [0.5, 0.52, 0.55], [0.55, 0.62, 0.48], [0.66, 0.66, 0.68], [0.5, 0.4, 0.3], [0.32, 0.36, 0.42], [0.74, 0.72, 0.68]][kind];
    const face = (m, P, n, c) => (fl ? Q(m, P[0], P[1], P[2], P[3], n, c) : Q(m, P[1], P[0], P[3], P[2], n, c));
    face('etal', [at(f, a, y1, 0), at(f, b, y1, 0), at(f, B, y1, -D), at(f, A, y1, -D)], [0, 1, 0], [0.42, 0.3, 0.2]); face('etal', [at(f, b, y2, 0), at(f, a, y2, 0), at(f, A, y2, -D), at(f, B, y2, -D)], [0, -1, 0], [0.8, 0.74, 0.64]);
    face('etal', [at(f, a, y1, 0), at(f, A, y1, -D), at(f, A, y2, -D), at(f, a, y2, 0)], [fl ? 1 : 1, 0, 0.2], tone); face('etal', [at(f, B, y1, -D), at(f, b, y1, 0), at(f, b, y2, 0), at(f, B, y2, -D)], [-1, 0, 0.2], tone);
    fbox('vitrine', f, A, B, y1, y2, -D - 0.02, -D, W, 'ny py'); fbox('led', f, a + 0.15, b - 0.15, y2 - 0.03, y2 - 0.005, -0.16, -0.1, W); for (const u of [A + 0.35, (A + B) / 2, B - 0.35]) { const t = kit.parts(); t.tube('rail', at(f, u, y2, -0.6), at(f, u, y2 - 0.16, -0.6), 0.045, DARK, 8); here(t); fbox('led', f, u - 0.03, u + 0.03, y2 - 0.165, y2 - 0.155, -0.63, -0.57, W); }
    const m = (A + B) / 2, X = (A + B) / 2, half = (B - A) / 2, box3 = (u, w, o, d, h, c, y = y1) => fblock('etal', f, u - w / 2, u + w / 2, y, y + h, o - d / 2, o + d / 2, 0.02, c, 0, 1); if (door || half < 0.4) return; // a door: the way in stays clear
    const wood = [0.36, 0.24, 0.15], pale = [0.55, 0.5, 0.42], put = (n, u, h, o, turn = 0, s = 1) => fprop(n, f, u, y1 + h, o, { s: [s, s, s] }, turn), row = [-1, 1].map(s => m + s * half * 0.5);
    if (kind === 0 || kind === 4) { box3(X, 2 * half - 0.2, -0.75, 0.4, 0.75, wood); box3(X, 2 * half - 0.2, -0.38, 0.36, 0.42, sh(wood, 1.3)); for (let k = 0; k < 6; k++) { const u = X + (k - 2.5) * (2 * half - 0.5) / 6; if (kind) { put('croissant', u, 0.42, -0.38, 0.5 + k, 1.3); put('croissant', u + 0.1, 0.42, -0.28, 2 + k, 1.3); loaf(f, u, y1 + 0.75, -0.72, k); } else put(k % 2 ? 'vin_a' : 'vin_b', u, k % 3 ? 0.75 : 0.42, k % 3 ? -0.75 : -0.38, k); } if (!kind) put('calathea', X - half + 0.4, 0.42, -0.36, 1); }
    else if (kind === 1 || kind === 9) { put('etagere', X - half * 0.55, 0, -0.75, -Math.PI / 2); box3(X + half * 0.35, 0.95, -0.55, 0.55, 0.5, wood); put('livres', X + half * 0.2, 0.5, -0.5, 0.25, 1.05); put('livres', X + half * 0.6, 0.5, -0.62, -0.3, 1.05); for (let k = 0; k < 7; k++) box3(X - half * 0.55 + (k - 3) * 0.13, 0.05 + 0.03 * (k % 3), -0.32, 0.2, 0.26 + 0.05 * (k % 4), [[0.5, 0.12, 0.1], [0.12, 0.25, 0.4], [0.7, 0.55, 0.2], [0.2, 0.36, 0.24]][k % 4]); }
    else if (kind === 7) { box3(X, 2 * half - 0.2, -0.75, 0.42, 0.62, pale); row.forEach((u, k) => { put(k ? 'anthurium' : 'fougere', u, 0.62, -0.75, k); put(k ? 'calathea' : 'vase_a', u, 0, -0.32, k * 2); }); put('vase_b', X, 0.62, -0.7, 0, 1.2); }
    else if (kind === 3) { put('fauteuil', X, 0, -0.6, 0.35); box3(X + half * 0.62, 0.36, -0.65, 0.36, 0.5, wood); put('vase_a', X + half * 0.62, 0.5, -0.65); }
    else if (kind === 11 || kind === 6) { row.forEach((u, k) => { const h = k ? 1.0 : 0.8; box3(u, 0.4, -0.6, 0.4, h, pale); put(k ? 'buste' : 'vase_b', u, h, -0.6, 0.2 - k * 0.5, k ? 1 : 1.3); }); }
    else if (kind === 10) { put('valise', X - half * 0.4, 0, -0.6, 0.3); box3(X + half * 0.4, 0.6, -0.65, 0.4, 0.7, pale); put('valise', X + half * 0.4, 0.7, -0.65, -0.2, 0.75); }
    else { for (let k = 0; k < 3; k++) { const u = X + (k - 1) * half * 0.62, h = [0.5, 0.95, 0.7][k]; box3(u, 0.44, -0.62, 0.44, h, pale); for (let j = 0; j < 3; j++) box3(u + (j - 1) * 0.13, 0.1, -0.6 + 0.08 * (j % 2), 0.1, 0.16 + 0.07 * ((j + k) % 3), kind === 2 ? [[0.75, 0.8, 0.8], [0.2, 0.5, 0.42], [0.8, 0.5, 0.3]][(j + k) % 3] : [[0.6, 0.15, 0.2], [0.8, 0.65, 0.3], [0.15, 0.2, 0.35]][(j + k) % 3], y1 + h); } }
  }
  function loaf(f, u, y, o, k) { const p = at(f, u, y + 0.055, o); g('etal').add(new THREE.SphereGeometry(1, 10, 6), new THREE.Matrix4().makeRotationY(k * 0.5).scale(new THREE.Vector3(0.16, 0.075, 0.085)).setPosition(p[0], p[1], p[2]), [0.62, 0.36, 0.15]); }
  function awning(f, y0, c) { const n = Math.max(2, Math.round((f.u1 - f.u0 - 0.2) / 0.42)), w = (f.u1 - f.u0 - 0.2) / n, H = g('store'), N = at({ ...f, p: 0 }, 0, 0.9, 0.45); // striped cloth, its low edge above the heads
    for (let i = 0; i < n; i++) { const a = f.u0 + 0.1 + i * w, k = i % 2 ? c : WHITE, p = [at(f, a, y0 + 3.08, 0.1), at(f, a + w, y0 + 3.08, 0.1), at(f, a + w, y0 + 2.62, 1.1), at(f, a, y0 + 2.62, 1.1)]; H.quad(p[3], p[2], p[1], p[0], N, [0, 0, 1, 1], k); H.quad([p[3][0], y0 + 2.44, p[3][2]], [p[2][0], y0 + 2.44, p[2][2]], p[2], p[3], at({ ...f, p: 0 }, 0, 0, 1), [0, 0, 1, 1], k); }
    for (const u of [f.u0 + 0.12, f.u1 - 0.12]) { const t = kit.parts(); t.tube('rail', at(f, u, y0 + 3.05, 0.1), at(f, u, y0 + 2.6, 1.1), 0.018, STEEL, 6); here(t); } }
  function cross(f, u, y) { for (const [a, b] of [[0.32, 0.11], [0.11, 0.32]]) fbox('vert', f, u - 0.05, u + 0.05, y - b, y + b, 0.55 - a, 0.55 + a, W); fbox('steel', f, u - 0.02, u + 0.02, y - 0.02, y + 0.02, 0, 0.3, DARK); }

  // ---------- floors above: relief of the first storeys; the rest is the shader of the bodies ----------
  function offices(f, y) {
    const b = f.b, H = b.h, st = b.style, L = f.u1 - f.u0, top = Math.min(H, FLOOR0 + FLOOR * 5), screen = L >= 6 && H > 15 && y > 5 && b.n % 3 === 0, m = (f.u0 + f.u1) / 2, c = st === 'verre' ? sh(STEEL, 0.6) : st === 'trame' ? STONE : WHITE;
    if (y === 3) fbox(st, f, f.u0, f.u1, 3, 6.2, -0.05, 0, b.c, 'ny'); // over the expressway: the body starts higher
    if (st === 'verre') { // curtain wall: deep fins, a ledge at each floor, a wide sun shade every other one
      for (let u = Math.ceil(f.u0 / 1.5) * 1.5; u <= f.u1 + 1e-6; u += 1.5) { const v = clamp(u, f.u0 + 0.04, f.u1 - 0.04); fbox('panel', f, v - 0.035, v + 0.035, y, top, 0, 0.3, c, 'ny'); if (H > top) fbox('panel', f, v - 0.035, v + 0.035, top, H, 0, 0.16, c, 'ny py'); }
      for (let v = FLOOR0, k = 0; v < top - 0.5; v += FLOOR, k++) if (v >= y - 0.1) { fbox('panel', f, f.u0, f.u1, v - 0.02, v + 0.2, 0, 0.22, sh(c, 1.3)); if (k % 2 && v + 2.7 < H) for (let j = 0; j < 4; j++) fbox('steel', f, f.u0 + 0.05, f.u1 - 0.05, v + 2.55, v + 2.59, 0.3 + j * 0.15, 0.4 + j * 0.15, STEEL); if (k % 2 && v + 2.7 < H) for (let u = Math.ceil(f.u0 / 3) * 3; u <= f.u1; u += 3) fbox('steel', f, clamp(u, f.u0 + 0.05, f.u1 - 0.05) - 0.025, clamp(u, f.u0 + 0.05, f.u1 - 0.05) + 0.025, v + 2.48, v + 2.56, 0, 0.86, sh(STEEL, 0.7)); } }
    else if (st === 'trame') { // stone grid: stepped piers, sills, framed windows, some with a small balcony or a blind
      for (let u = Math.ceil(f.u0 / 3) * 3; u <= f.u1 + 1e-6; u += 3) { const v = clamp(u, f.u0 + 0.3, f.u1 - 0.3); fbox('panel', f, v - 0.3, v + 0.3, y, H, 0, 0.24, c, 'ny'); fblock('panel', f, v - 0.19, v + 0.19, y, H, 0.1, 0.38, 0.06, c, 0, 1); }
      for (let v = FLOOR0; v < H - 0.5; v += FLOOR) { if (v < y - 0.1) continue; fbox('panel', f, f.u0, f.u1, v - 0.06, v + 0.5, 0, 0.26, c); if (v > top) continue; fblock('panel', f, f.u0, f.u1, v + 0.46, v + 0.56, 0, 0.36, 0.03, sh(c, 1.15), 0.03, 2, true);
        for (let u = Math.floor(f.u0 / 3) * 3; u < f.u1; u += 3) { const a = Math.max(f.u0, u) + 0.3, e = Math.min(f.u1, u + 3) - 0.3, k = R(); if (e - a < 0.9) continue; const y0 = v + 0.56, y1 = Math.min(v + FLOOR - 0.06, H - 0.45); if (y1 - y0 < 1) continue; const F = (p, q, r, s) => fbox('steel', f, p, q, r, s, 0, 0.09, DARK); F(a, a + 0.07, y0, y1); F(e - 0.07, e, y0, y1); F(a, e, y1 - 0.08, y1); F(a, e, y0, y0 + 0.07); if (e - a > 1.6) F((a + e) / 2 - 0.035, (a + e) / 2 + 0.035, y0, y1); if (y1 - y0 > 2.2) F(a, e, y0 + 1.75, y0 + 1.8);
          if (screen && Math.abs((a + e) / 2 - m) < 3) continue;
          if (k < 0.3 && y1 - y0 > 2) balcony(f, a - 0.12, e + 0.12, v + 0.3, 0.62, k); else if (k < 0.55) { const d = Math.min(0.4 + 1.6 * R(), y1 - y0 - 0.2); fbox('store', f, a + 0.07, e - 0.07, y1 - 0.08 - d, y1 - 0.08, 0.02, 0.04, [[0.75, 0.68, 0.56], [0.62, 0.3, 0.2], [0.35, 0.42, 0.45]][b.n % 3]); fbox('steel', f, a + 0.07, e - 0.07, y1 - 0.11 - d, y1 - 0.08 - d, 0.015, 0.05, STEEL); }
 } } }
    else for (let v = FLOOR0; v < H - 0.5; v += FLOOR) { if (v < y - 0.1) continue; // flats: a long balcony at each floor
      fbox('panel', f, f.u0, f.u1, v, v + 1.05, 0, 0.12, c); if (v > top) { fbox('panel', f, f.u0, f.u1, v - 0.1, v + 0.85, 0.1, 0.7, sh(c, 0.95)); continue; }
      if (y > 5) { balcony(f, f.u0 + 0.12, f.u1 - 0.12, v, 0.95, R()); if (L > 5 && R() < 0.5) fprop('clim', f, f.u1 - 1, v + 0.17, 0.34); } else fbox('panel', f, f.u0, f.u1, v, v + 1.05, 0.1, 0.3, c);
      for (let u = Math.ceil(f.u0 / 3) * 3; u <= f.u1; u += 3) { const p = clamp(u, f.u0 + 0.05, f.u1 - 0.05); fbox('steel', f, p - 0.05, p + 0.05, v + 1.05, Math.min(v + FLOOR, H - 0.4), 0, 0.1, DARK); if (u % 6 === 0 && y > 5 && v + 2.4 < H && u > f.u0 + 0.5 && u < f.u1 - 0.5) fbox('panel', f, p - 0.04, p + 0.04, v + 0.2, v + 2.3, 0.1, 0.8, sh(c, 0.9)); } }
    // cornice in three steps, its parapet
    fbox('panel', f, f.u0 - 0.05, f.u1 + 0.05, H - 0.45, H - 0.2, -0.25, 0.3, c); fblock('panel', f, f.u0 - 0.22, f.u1 + 0.22, H - 0.22, H + 0.06, -0.3, 0.5, 0.05, sh(c, 1.1), 0.05, 2, true); fbox('panel', f, f.u0, f.u1, H, H + 0.55, -0.3, 0.12, c);
    if (screen) { picture('ecrans', f, m, FLOOR0 + 1.1, 3.4, 5.4, 0.56, SCREENS.poster[(b.n / 3 | 0) % 4]); fblock('steel', f, m - 1.85, m + 1.85, FLOOR0 + 0.95, FLOOR0 + 6.65, 0.1, 0.55, 0.05, DARK, 0.04, 3, true); }
  }
  // slab with round corners, glass between posts, a hand rail, things that people keep there
  function balcony(f, a, e, v, D, k) { const n = Math.max(1, Math.round((e - a) / 1.4)), o = D - 0.06, gl = k * 97 % 1 < 0.6; fblock('panel', f, a, e, v - 0.02, v + 0.17, -0.1, D, 0.12, WHITE, 0.03, 4, true); const y0 = v + 0.17, y1 = v + 1.12;
    if (gl) { fbox('glass', f, a + 0.08, e - 0.08, y0 + 0.06, y1 - 0.03, o - 0.012, o, W, 'ny py'); for (let i = 0; i <= n; i++) { const u = a + 0.08 + (e - a - 0.16) * i / n; fbox('rail', f, u - 0.018, u + 0.018, y0, y1, o - 0.03, o + 0.01, sh(STEEL, 0.8), 'ny'); } } else for (let u = a + 0.09; u < e - 0.05; u += 0.17) fbox('rail', f, u - 0.009, u + 0.009, y0, y1, o - 0.02, o, [0.07, 0.07, 0.08], 'ny py');
    const c = gl ? STEEL : [0.07, 0.07, 0.08]; fbox('rail', f, a + 0.05, e - 0.05, y1, y1 + 0.045, o - 0.04, o + 0.02, c); for (const u of [a + 0.07, e - 0.07]) { fbox('rail', f, u - 0.02, u + 0.02, y1, y1 + 0.045, 0, o, c); if (gl) fbox('glass', f, u - 0.005, u + 0.005, y0 + 0.06, y1, 0.02, o, W, 'ny py'); else for (let q = 0.12; q < o; q += 0.17) fbox('rail', f, u - 0.009, u + 0.009, y0, y1, q, q + 0.018, c, 'ny py'); }
    for (let u = a + 0.5; u < e - 0.4; u += 1.1) { const q = R(); if (q < 0.42) { const l = 0.3 + 0.35 * R(); fblock('panel', f, u - l, u + l, y0, y0 + 0.34, o - 0.34, o - 0.06, 0.05, [col(0x8a4a30), GRANITE, WHITE][(q * 30 | 0) % 3], 0.02, 2); for (let i = 0; i < 9; i++) { const z = u - l + 2 * l * R(), p = at(f, z, y0 + 0.4 + 0.32 * R(), o - 0.2 + 0.16 * R()), t = at(f, z, y0, o - 0.3), w = 0.7 + 0.4 * R(); spray(p[0], p[1], p[2], 0.16 + 0.1 * R(), t[0], t[1], t[2], [w, w, w * 0.7]); } } } }
  function hallWall(f) { const m = (f.u0 + f.u1) / 2, y = f.y0, L = f.u1 - f.u0; // the pillar of a gallery: dark stone, a screen on each side
    fbox('sol', f, f.u0, f.u1, y, y + CEIL, 0, 0.04, sh(GRANITE, 1.2), 'ny'); fbox('led', f, f.u0, f.u1, y + CEIL - 0.12, y + CEIL - 0.08, 0.04, 0.09, W); fbox('panel', f, f.u0, f.u1, y, y + 0.2, 0, 0.08, STEEL);
    if (L >= 3.5) { fbox('steel', f, m - 1.0, m + 1.0, y + 0.42, y + 3.38, 0.04, 0.1, DARK); picture('ecrans', f, m, y + 0.5, 1.84, 2.8, 0.105, SCREENS.poster[(Math.round(Math.abs(f.p)) + (f.d > 0 ? 1 : 0)) % 4]); } }
  for (const b of blocks) { const { x0, x1, z0, z1, h } = b; if (b.kind === 'tower') continue;
    if (b.kind === 'shaft') { box('panel', x0, 2.9, z0, x1, ROOF, z1, sh(DARK, 1.4), 'ny'); box('panel', x0 - 0.12, ROOF - 0.3, z0 - 0.12, x1 + 0.12, ROOF, z1 + 0.12, WHITE); continue; }
    const X0 = x0 <= GX0 ? x0 - 12 : x0, X1 = x1 >= -GX0 ? x1 + 12 : x1, Z0 = z0 <= GZ0 ? z0 - 12 : z0, Z1 = z1 >= -GZ0 ? z1 + 12 : z1;
    box(b.style, X0, 6.05, Z0, X1, h, Z1, b.c); { const e = 1.14; if (X1 - X0 > 2.6 && Z1 - Z0 > 2.6) box('panel', X0 + e, 2.98, Z0 + e, X1 - e, 6.1, Z1 - e, DARK, 'ny py'); } // the ground floor stands behind its windows
    corners(b); roofs(b); const n = 1 + ((R() * 3) | 0); for (let k = 0; k < n; k++) { const x = x0 + 0.6 + R() * Math.max(0, x1 - x0 - 2.8), z = z0 + 0.6 + R() * Math.max(0, z1 - z0 - 2.4); box('panel', x, h, z, Math.min(x1 - 0.4, x + 1.8), h + 1.3, Math.min(z1 - 0.4, z + 1.3), sh(STEEL, 0.8), 'ny'); }
    if (h > 34) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; box('rail', x - 0.12, h, z - 0.12, x + 0.12, h + 9, z + 0.12, STEEL, 'ny'); box('rouge', x - 0.2, h + 9, z - 0.2, x + 0.2, h + 9.4, z + 0.2, W); }
  }

  // a round pillar on every outer corner of a building, from the street to the roof
  function corners(b) { for (const [x, z, i, j] of [[b.x0, b.z0, -1, -1], [b.x1, b.z0, 1, -1], [b.x0, b.z1, -1, 1], [b.x1, b.z1, 1, 1]]) { const c = [[i, j], [i, -j], [-i, j]].map(([a, e]) => T.cellOf(x + a * 0.5, z + e * 0.5)); if (!c.every(q => inside(...q) && T.at(...q) !== '#')) continue;
      const y0 = Math.min(...c.map(q => low(...q) ?? 3)), k = b.style === 'verre' ? sh(STEEL, 0.75) : b.style === 'trame' ? STONE : WHITE, r = 0.38, X = x - i * 0.2, Z = z - j * 0.2; block('panel', X - r, Math.max(3, y0), Z - r, X + r, b.h - 0.3, Z + r, r, k, 0, 4); if (y0 >= 3) block('panel', X - r - 0.04, y0, Z - r - 0.04, X + r + 0.04, y0 + 0.44, Z + r + 0.04, r, sh(GRANITE, 1.3), 0.04, 4); } }
  function roofs(b) { const { x0, x1, z0, z1, h } = b, w = x1 - x0, d = z1 - z0; if (w < 6 || d < 6) return; const e = 1.7, k = (b.n % 3) * 0.6 + 2.8; // a floor set back under a thin roof, a planted terrace around it
    box(b.style, x0 + e, h, z0 + e, x1 - e, h + k, z1 - e, b.c, 'ny'); block('panel', x0 + e - 0.7, h + k, z0 + e - 0.7, x1 - e + 0.7, h + k + 0.22, z1 - e + 0.7, 0.3, WHITE, 0.04, 3, true); block('steel', (x0 + x1) / 2 - 1.1, h + k + 0.2, (z0 + z1) / 2 - 0.8, (x0 + x1) / 2 + 1.1, h + k + 1.5, (z0 + z1) / 2 + 0.8, 0.2, sh(STEEL, 0.8), 0.06);
    if (h < 22) for (const [a, c, p, q] of [[x0 + 0.4, x1 - 0.4, z0 + 0.45, z0 + 0.45], [x0 + 0.4, x1 - 0.4, z1 - 0.45, z1 - 0.45], [x0 + 0.45, x0 + 0.45, z0 + 0.4, z1 - 0.4], [x1 - 0.45, x1 - 0.45, z0 + 0.4, z1 - 0.4]]) for (let i = 0, N = Math.round((c - a + q - p) * 2.2); i < N; i++) { const u = R(), x = a + (c - a) * u, z = p + (q - p) * u, v = 0.7 + 0.4 * R(); spray(x, h + 0.65 + 0.35 * R(), z, 0.3 + 0.16 * R(), x, h, z, [v, v, v * 0.7]); } }

  // ---------- galleries (the covered rooms) ----------
  for (const ch in COVERED) for (const r of rects(T.g, c => c === ch)) {
    const [x0, x1, z0, z1] = world(r), y = LEVEL[ch] + CEIL; addSolid(B3(x0, y, z0, x1, ROOF, z1), 'concrete', { navH: 0 });
    box('bande', x0, y + 0.3, z0, x1, ROOF + 1.5, z1, GLASS[0], 'ny'); box('ceiling', x0, y - 0.01, z0, x1, y, z1, W, 'py'); box('panel', x0 - 0.14, y + 0.002, z0 - 0.14, x1 + 0.14, y + 0.4, z1 + 0.14, WHITE); box('panel', x0 - 0.14, ROOF + 1.2, z0 - 0.14, x1 + 0.14, ROOF + 1.6, z1 + 0.14, WHITE);
    for (let x = Math.floor(x0 / 4) * 4 + 4; x < x1 - 1; x += 4) box('panel', x - 0.16, y - 0.26, z0, x + 0.16, y - 0.005, z1, WHITE, 'py'); if (z1 - z0 > 4) for (const z of [Math.ceil(z0 / 2) * 2 + 2, Math.floor(z1 / 2) * 2 - 2]) box('panel', x0, y - 0.2, z - 0.1, x1, y - 0.005, z + 0.1, WHITE, 'py'); // coffers
    for (let x = x0 + 2; x < x1 - 1; x += 4) for (const z of [z0 + 3.5, z1 - 3.5]) { bulbs.box(x - 0.08, y - 0.06, z - 0.9, x + 0.08, y - 0.02, z + 0.9, W); lights.push({ x, y: y - 0.35, z, floor: LEVEL[ch] }); }
  }

  // ---------- ground ----------
  const half = (x, z) => (x > 0 ? [-x, -z] : [x, z]), carriageway = (x, z) => { const [a, b] = half(x, z); return b > -36 && b < -26 && a < -20 ? 'x' : b > 20 && b < 30 && a < -24 ? 'x' : b > 4 && b < 12 && a > -46 && a < -21 ? 'x' : null; };
  const ZEBRA = [[-48.4, -34.6, -27.4], [-31.8, -34.6, -32.6], [-23.6, -34.6, -28.6], [-49.2, 21.4, 28.6], [-28.8, 25.4, 28.4], [-44.6, 5.4, 10.6], [-26.6, 5.4, 10.6]]; // crossings of the west half: x, z0, z1
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const c = T.at(i, j); if (!(c in LEVEL)) continue; const x = GX0 + i * CELL, z = GZ0 + j * CELL, y = LEVEL[c], deck = deckCell(i, j), hall = c in COVERED;
    if (deck || y === 0) flat('road', x, z, x + 2, z + 2, 0, [2.7, 2.3, 1.95]);
    if (y === 0) continue;
    if (!deck && !hall && y === 3 && carriageway(x + 1, z + 1)) { street(i, j, x, z, y); if (i % 3 === 0 && !ZEBRA.some(([a, p, q]) => { const [u, v] = half(x + 1, z + 1); return u > a - 1.2 && u < a + 3.8 && v > p - 1 && v < q + 1; }) && [-31, 25, 8].some(k => Math.abs(half(x + 1, z + 1)[1] - k) < 1.01 && half(x + 1, z + 1)[1] >= k)) flat('paint', x, z + (x > 0 ? 1.92 : -0.06), x + 2, z + (x > 0 ? 2.04 : 0.06), y + 0.006, W); continue; }
    if (hall) { flat('sol', x, z, x + 2, z + 2, y, [1.35, 1.27, 1.15]); continue; }
    flat('dalle', x, z, x + 2, z + 2, y, Math.abs(x + 1) === 7 && !deck ? [0.52, 0.5, 0.49] : (i % 6 === 0 || j % 6 === 0) ? [0.95, 0.84, 0.72] : [1.3, 1.14, 0.96]);
  }
  function street(i, j, x, z, y) { const wall = (a, b) => T.at(i + a, j + b) === '#', P = 1.2, K = 0.14, l = wall(-1, 0), r = wall(1, 0), t = wall(0, -1), b = wall(0, 1), tint = [1.2, 1.1, 0.98], kerb = [1.5, 1.45, 1.38]; // a strip of pavement and its kerb along the walls, on the level
    const x0 = x + (l ? P : 0), x1 = x + 2 - (r ? P : 0), z0 = z + (t ? P : 0), z1 = z + 2 - (b ? P : 0); flat('road', x0, z0, x1, z1, y, [2.8, 2.35, 2.0]);
    if (l) { flat('dalle', x, z, x0 - K, z + 2, y, tint); flat('sol', x0 - K, z0, x0, z1, y, kerb); } if (r) { flat('dalle', x1 + K, z, x + 2, z + 2, y, tint); flat('sol', x1, z0, x1 + K, z1, y, kerb); }
    if (t) { flat('dalle', x0, z, x1, z0 - K, y, tint); flat('sol', x0 - (l ? K : 0), z0 - K, x1 + (r ? K : 0), z0, y, kerb); } if (b) { flat('dalle', x0, z1 + K, x1, z + 2, y, tint); flat('sol', x0 - (l ? K : 0), z1, x1 + (r ? K : 0), z1 + K, y, kerb); } }
  // zebra crossings and stop lines at the ends of the avenues; [x, z0, z1] for the west half, turned for the east
  for (const s of [1, -1]) { const band = (x0, x1, z0, z1) => flat('paint', Math.min(x0 * s, x1 * s), Math.min(z0 * s, z1 * s), Math.max(x0 * s, x1 * s), Math.max(z0 * s, z1 * s), 3.006, W);
    for (const [x, a, b] of ZEBRA) for (let z = a; z < b; z += 0.95) band(x, x + 2.6, z, z + 0.5); }
  // lamps hung across the avenues
  { const wallAt = (x, z, d) => { for (let k = 0; k < 9; k++) { const c = T.at(...T.cellOf(x, z + d * k * CELL)); if (c === '#' || c in COVERED) return Math.round((z + d * k * CELL - (d > 0 ? 0.01 : -0.01)) / CELL - (d > 0 ? 0.5 : -0.5)) * CELL; } return null; };
    for (const s of [1, -1]) for (const [z, xs] of [[-31, [-52, -45, -38, -33, -23, -17]], [25, [-52, -45, -38, -31, -25]], [7, [-43, -36, -29, -23]]]) for (const x of xs) { const X = x * s, Z = z * s, a = wallAt(X, Z, -1), b = wallAt(X, Z, 1); if (a == null || b == null || b - a < 5) continue;
      let q = null; for (let k = 0; k <= 12; k++) { const u = k / 12, p = [X, 9.1 - 3.6 * u * (1 - u), a + (b - a) * u]; if (q) { const t = kit.parts(); t.tube('cables', q, p, 0.012, W, 4); here(t); } q = p; if (k % 2 && k < 12) { const t = kit.parts(); t.tube('cables', p, [p[0], p[1] - 0.16, p[2]], 0.01, W, 4); t.g('lampions').add(new THREE.IcosahedronGeometry(0.11, 1), new THREE.Matrix4().makeTranslation(p[0], p[1] - 0.25, p[2]), W); here(t); } } } }
  { const free = (x, z) => T.at(...T.cellOf(x, z)) !== '#' && !ALT.COVERS.some(([a, b, p, q, , y]) => y === 0 && x > a - 0.1 && x < b + 0.1 && z > p - 0.1 && z < q + 0.1); // road marks
    for (let z = -38; z < 38; z += 1) { for (const x of [-5.35, 5.35]) if (free(x, z + 0.5)) flat('paint', x - 0.07, z, x + 0.07, z + 1, 0.006, W); if (((z + 38) / 1 | 0) % 6 < 3) for (const x of [-1.8, 1.8]) if (free(x, z + 0.5)) flat('paint', x - 0.06, z, x + 0.06, z + 1, 0.006, W); }
    for (const x of [-5.75, 5.75]) for (let z = -38; z < 38; z += 2) if (free(x, z + 1)) flat('steel', x - 0.13, z + 0.1, x + 0.13, z + 1.9, 0.005, sh(DARK, 0.8));
    for (const s of [1, -1]) for (const z of [-9.5, -24]) { const x = 3.6 * s, Z = z * s; flat('paint', x - 0.07, Z - 1.4, x + 0.07, Z + 1, 0.007, W); const q = g('paint'); q.quad([x - 0.3, 0.007, Z + 0.4 * s], [x + 0.3, 0.007, Z + 0.4 * s], [x + 0.001, 0.007, Z + 1.4 * s], [x, 0.007, Z + 1.4 * s], [0, 1, 0], [0, 0, 1, 1], W); if (s > 0) { const p = q.p, l = p.length; for (let k = l - 18; k < l; k += 9) for (let e = 0; e < 3; e++) { const v = p[k + 3 + e]; p[k + 3 + e] = p[k + 6 + e]; p[k + 6 + e] = v; } } } }

  // ---------- bridges: white edge beam with a line of light, ribs, lamps, motorway signs ----------
  for (const [x0, x1, z0, z1] of ALT.BRIDGES) {
    const y = 3 - DECK; box('beton', x0, y, z0, x1, 2.99, z1, sh(CONCRETE, 0.8), 'py'); for (let x = x0 + 1; x < x1; x += 2) box('panel', x - 0.12, y - 0.02, z0, x + 0.12, y + 0.02, z1, sh(WHITE, 0.6), 'py');
    for (const f of [{ ax: 'x', p: z0, d: -1 }, { ax: 'x', p: z1, d: 1 }]) { fbox('panel', f, x0, x1, y - 0.12, 3.02, -0.12, 0.1, WHITE); fbox('led', f, x0, x1, y - 0.02, y + 0.03, 0.1, 0.11, W);
      const s = SCREENS.route; for (const [u, k] of [[-3.1, 0], [3.1, 1]]) { fbox('steel', f, u - 1.55, u + 1.55, y - 0.02, 3.0, 0.1, 0.16, STEEL); picture('ecrans', f, u, y - 0.09, 3.0, 0.42 + 0.03, 0.17, s[k]); } }
    for (const x of [-3.5, 3.5]) for (let z = z0 + 1.5; z < z1; z += 3) { bulbs.box(x - 0.08, y - 0.08, z - 0.7, x + 0.08, y - 0.03, z + 0.7, W); if (z < z0 + 2) lights.push({ x, y: y - 0.2, z: (z0 + z1) / 2, floor: 0 }); }
  }

  // ---------- screen tower: concrete foot, dark stone lobby, four tall screens, clock, mast ----------
  {
    const S = (m, e, y0, y1, c, skip = 'ny py') => box(m, -2 - e, y0, -2 - e, 2 + e, y1, 2 + e, c, skip), F = [{ ax: 'x', p: 2, d: 1 }, { ax: 'x', p: -2, d: -1 }, { ax: 'z', p: 2, d: 1 }, { ax: 'z', p: -2, d: -1 }];
    S('beton', -0.06, 0, 2.7, CONCRETE); S('dalle', 0, 2.65, 6.0, sh(GRANITE, 0.9)); S('panel', 0, 6, 20, DARK, ''); S('panel', 0.14, 6.0, 6.3, WHITE, ''); S('panel', 0.1, 17.9, 18.3, WHITE, ''); S('panel', 0.1, 20, 20.4, WHITE, ''); S('led', 0.145, 6.12, 6.18, W);
    F.forEach((f, i) => {
      picture('ecrans', f, 0, 6.6, 3.7, 11, 0.07, SCREENS.tall[i]); for (const u of [-1.94, 1.94]) fbox('steel', f, u - 0.06, u + 0.06, 6.3, 17.9, 0, 0.1, STEEL);
      picture('ecrans', f, 0, 5.45, 3.7, 0.42, 0.05, SCREENS.ticker[i % 2]); fbox('steel', f, -1.9, 1.9, 5.4, 5.92, 0, 0.045, DARK);
      if (i < 2) { fbox('steel', f, -1.05, 1.05, 3.0, 5.25, 0, 0.09, STEEL, 'ny'); for (const s of [-1, 1]) fbox('rail', f, s < 0 ? -0.97 : 0.02, s < 0 ? -0.02 : 0.97, 3.04, 5.15, 0.09, 0.1, sh(STEEL, 0.75), 'ny'); fbox('led', f, 1.2, 1.26, 3.9, 4.1, 0, 0.05, W); } // lift
      else { fbox('vitrine', f, -1.7, 1.7, 3.3, 5.2, 0, 0.04, W); for (const u of [-1.7, -0.03, 1.64]) fbox('steel', f, u, u + 0.06, 3.3, 5.2, 0, 0.08, DARK); }
      lamp(f, 0, 5.28, 3);
      const t = kit.parts(), c = at(f, 0, 19.15, 0), e = at(f, 0, 19.15, 0.1), e2 = at(f, 0, 19.15, 0.12); t.tube('rail', c, e, 0.78, STEEL, 28); t.tube('cadran', e, e2, 0.68, W, 28); here(t); fbox('steel', f, -0.03, 0.03, 19.15, 19.7, 0.12, 0.14, DARK); fbox('steel', f, -0.4, 0, 19.12, 19.18, 0.12, 0.14, DARK);
    });
    for (const [x, z] of [[-1.4, -1.4], [1.4, -1.4], [1.4, 1.4], [-1.4, 1.4]]) box('rail', x - 0.05, 20.4, z - 0.05, x + 0.05, 23, z + 0.05, STEEL); box('panel', -1.5, 22.9, -1.5, 1.5, 23.05, 1.5, WHITE); box('rail', -0.09, 23, -0.09, 0.09, 31, 0.09, STEEL); box('rouge', -0.14, 31, -0.14, 0.14, 31.3, 0.14, W);
  }

  // ---------- covers ----------
  function spray(x, y, z, s, cx, cy, cz, c) { // a card of leaves, lit as a part of the whole crown
    E.set(R() * 6.28, R() * 6.28, 0); Q.setFromEuler(E); A.set(s, 0, 0).applyQuaternion(Q); Bv.set(0, s, 0).applyQuaternion(Q); leafN.set(x - cx, y - cy + 0.3, z - cz).normalize(); const i = (R() * 4) | 0, u = (i & 1) / 2, v = (i >> 1) / 2;
    g('feuilles').quad([x - A.x - Bv.x, y - A.y - Bv.y, z - A.z - Bv.z], [x + A.x - Bv.x, y + A.y - Bv.y, z + A.z - Bv.z], [x + A.x + Bv.x, y + A.y + Bv.y, z + A.z + Bv.z], [x - A.x + Bv.x, y - A.y + Bv.y, z - A.z + Bv.z], [leafN.x, leafN.y, leafN.z], [u, v, u + 0.5, v + 0.5], c);
  }
  for (const f of garden) for (let i = 0; i < 130; i++) { const u = f.u0 + 0.35 + R() * (L4(f) - 0.7), y = 4.75 + R() * 4.8, p = at(f, u, y, 0.16), c = at(f, u, y - 0.4, -0.6), k = 0.7 + 0.4 * R(); spray(p[0], p[1], p[2], 0.16 + 0.12 * R(), c[0], c[1], c[2], i % 9 ? [k, k * 1.02, k * 0.8] : [k * 1.5, k * 0.7, k * 1.2]); }
  function L4(f) { return f.u1 - f.u0; }
  // clipped bush: a dense heart (it stops the bullets) under a skin of leaves
  function bush(x0, x1, z0, z1, y0, y1, dens = 11) { const r = Math.min(0.55, (x1 - x0) / 2, (z1 - z0) / 2), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, X = (x1 - x0) / 2, Z = (z1 - z0) / 2, H = y1 - y0; block('haie', x0 + 0.14, y0, z0 + 0.14, x1 - 0.14, y1 - 0.12, z1 - 0.14, r, [0.62, 0.68, 0.5], Math.min(0.3, H * 0.3), 4);
    const n = Math.round((2 * (X + Z) * 2 * H + 4 * X * Z) * dens); for (let i = 0; i < n; i++) { const top = R() < X * Z * 4 / (X * Z * 4 + 4 * (X + Z) * H), a = R() * 6.283, k = 0.72 + 0.4 * R(); let u = Math.cos(a), v = Math.sin(a); const m = Math.max(Math.abs(u), Math.abs(v)); u /= m; v /= m; const e = Math.max(0, Math.hypot(u, v) - 1) * 0.42, q = top ? Math.sqrt(R()) : 1 - e; // round corners
      const y = top ? y1 - 0.1 : y0 + 0.12 + R() * (H - 0.26), w = y > y1 - 0.3 && !top ? 0.93 : 1; spray(cx + u * q * w * (X - 0.09), y, cz + v * q * w * (Z - 0.09), 0.2 + 0.1 * R(), cx, y0 + H * 0.3, cz, [k * 0.95, k, k * 0.72]); } }
  function planter(x0, x1, z0, z1, y, h, H) { const r = Math.min(0.3, (x1 - x0) / 3, (z1 - z0) / 3); block('steel', x0 + 0.06, y, z0 + 0.06, x1 - 0.06, y + 0.09, z1 - 0.06, r, DARK); block('dalle', x0, y + 0.07, z0, x1, y + h - 0.09, z1, r, sh(GRANITE, 1.7), 0, 4, true); block('panel', x0 - 0.04, y + h - 0.09, z0 - 0.04, x1 + 0.04, y + h, z1 + 0.04, r + 0.03, WHITE, 0.025, 4, true); bush(x0 + 0.08, x1 - 0.08, z0 + 0.08, z1 - 0.08, y + h - 0.02, y + H); }
  const VEHICLES = createVehicles({ WHITE, STEEL, col, SIGNS: i => { const k = [4, 7, 1, 11][i % 4]; return [0, 1 - (k + 1) / 16, 1, 1 - k / 16]; } });
  const kinds = {
    hedge: (x0, x1, z0, z1, y, h) => planter(x0, x1, z0, z1, y, h > 2 ? 0.9 : 0.6, h),
    tree(x0, x1, z0, z1, y, h, i) { planter(x0, x1, z0, z1, y, 0.85, h - 0.1); const x = (x0 + x1) / 2, z = (z0 + z1) / 2, big = Math.abs(x) < 16 && Math.abs(z) < 12, k = big ? 0.78 : 0.95 + 0.12 * R(); prop(big ? 'arbre_b' : 'arbre_a', x, y + 0.8, z, R() * 6.28, { s: [k, k, k] });
      for (const [a, b] of [[-1, -1], [1, 1], [i % 2 ? 1 : -1, i % 2 ? -1 : 1]]) { const s = 0.75 + 0.2 * R(); prop(R() < 0.5 ? 'buisson_a' : 'buisson_b', x + a * (x1 - x0) * 0.27, y + 0.95, z + b * (z1 - z0) * 0.27, R() * 6.28, { s: [s, s * 1.2, s] }); } },
    bench(x0, x1, z0, z1, y, h) { const ax = x1 - x0 >= z1 - z0; planter(x0, x1, z0, z1, y, 0.62, h); const seat = (a0, b0, a1, b1) => { for (let k = 0; k < 3; k++) ax ? block('bois', a0, y + 0.41, b0 + (b1 - b0) * k / 3 + 0.008, a1, y + 0.47, b0 + (b1 - b0) * (k + 1) / 3 - 0.008, 0.02, WOOD, 0.012, 2, true) : block('bois', a0 + (a1 - a0) * k / 3 + 0.008, y + 0.41, b0, a0 + (a1 - a0) * (k + 1) / 3 - 0.008, y + 0.47, b1, 0.02, WOOD, 0.012, 2, true); };
      if (ax) for (const [a, b] of [[z0 - 0.24, z0 + 0.02], [z1 - 0.02, z1 + 0.24]]) seat(x0 + 0.2, a, x1 - 0.2, b); else for (const [a, b] of [[x0 - 0.24, x0 + 0.02], [x1 - 0.02, x1 + 0.24]]) seat(a, z0 + 0.2, b, z1 - 0.2); },
    kiosk(x0, x1, z0, z1, y, h) { const c = [col(0x2f6a58), col(0x7a3640), col(0x34587c)][(Math.abs(Math.round(x0)) + 1) % 3], rr = 0.34, T = y + h, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; block('steel', x0 + 0.02, y, z0 + 0.02, x1 - 0.02, y + 0.14, z1 - 0.02, rr, DARK, 0.03, 5); block('laque', x0 + 0.08, y, z0 + 0.08, x1 - 0.08, T - 0.3, z1 - 0.08, rr, c, 0, 5);
      block('laque', x0 + 0.03, y + 0.86, z0 + 0.03, x1 - 0.03, y + 0.93, z1 - 0.03, rr, sh(c, 1.4), 0.015, 5, true); block('laque', x0 - 0.12, T - 0.34, z0 - 0.12, x1 + 0.12, T - 0.14, z1 + 0.12, rr + 0.1, sh(c, 0.85), 0.06, 5, true); block('laque', x0 + 0.02, T - 0.2, z0 + 0.02, x1 - 0.02, T + 0.02, z1 - 0.02, rr, sh(c, 0.7), 0.13, 5); block('laque', x0 + 0.5, T - 0.02, z0 + 0.5, x1 - 0.5, T + 0.24, z1 - 0.5, 0.6, sh(c, 0.6), 0.2, 6); { const t = kit.parts(); t.tube('rail', [cx, T + 0.2, cz], [cx, T + 0.62, cz], 0.035, STEEL, 8, 0.008); t.g('rail').add(new THREE.SphereGeometry(0.07, 10, 8), new THREE.Matrix4().makeTranslation(cx, T + 0.4, cz), STEEL); here(t); }
      [{ ax: 'x', p: z1 - 0.08, d: 1, a: x0, b: x1 }, { ax: 'x', p: z0 + 0.08, d: -1, a: x0, b: x1 }, { ax: 'z', p: x1 - 0.08, d: 1, a: z0, b: z1 }, { ax: 'z', p: x0 + 0.08, d: -1, a: z0, b: z1 }].forEach((f, i) => { const m = (f.a + f.b) / 2; fbox('led', f, f.a + 0.42, f.b - 0.42, T - 0.375, T - 0.35, 0, 0.1, W);
        if (i < 2) { fblock('steel', f, m - 0.64, m + 0.64, y + 0.3, y + 2.2, -0.02, 0.06, 0.015, DARK, 0.012, 2, true); picture('ecrans', f, m, y + 0.36, 1.12, 1.78, 0.064, SCREENS.poster[(i + Math.abs(Math.round(x0))) % 4]); }
        else { const a = f.a + 0.44, b = f.b - 0.44; fbox('vitrine', f, a, b, y + 1.02, y + 2.12, 0, 0.012, W); for (const [p, q, r, s] of [[a - 0.05, a, 1.0, 2.14], [b, b + 0.05, 1.0, 2.14], [a, b, 2.1, 2.16], [m - 0.018, m + 0.018, 1.02, 2.12]]) fbox('rail', f, p, q, y + r, y + s, 0, 0.05, sh(STEEL, 0.6)); fblock('bois', f, a - 0.08, b + 0.08, y + 0.95, y + 1.01, 0, 0.2, 0.05, WOOD, 0.015, 3, true); // counter, papers on it
          for (let k = 0; k < 5; k++) { const u = a + 0.12 + k * (b - a - 0.2) / 5, q = [[0.8, 0.75, 0.65], [0.6, 0.15, 0.12], [0.15, 0.3, 0.5], [0.85, 0.65, 0.2], [0.3, 0.45, 0.3]][(k + i) % 5]; fbox('panel', f, u, u + 0.17, y + 1.01, y + 1.05 + 0.03 * (k % 3), 0.02, 0.17, q); } } }); },
    barrier(x0, x1, z0, z1, y, h) { const ax = x1 - x0 >= z1 - z0, t = kit.parts(), L = ax ? x1 - x0 : z1 - z0, w = ax ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(L / 1.3)); // two rows of concrete separators, a plank of lamps on top
      for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = -L / 2 + i * L / n + 0.01, b = a + L / n - 0.02, c = s * w / 4, q = w / 4 - 0.005; for (const [y0, y1, w0, w1] of [[0, 0.16, q, q], [0.16, 0.42, q, q * 0.62], [0.42, h - 0.1, q * 0.62, q * 0.5]]) t.hull('beton', [[a, y0, w0], [b, y0, w0], [b, y1, w1], [a, y1, w1]], (i + (s > 0 ? 1 : 0)) % 2 ? [1.0, 0.98, 0.94] : [0.88, 0.2, 0.12], c); }
      t.box('steel', -L / 2 + 0.02, h - 0.1, -w / 2 + 0.12, L / 2 - 0.02, h, w / 2 - 0.12, sh(DARK, 1.5)); kit.put(t.G, new THREE.Matrix4().makeRotationY(ax ? 0 : Math.PI / 2).setPosition((x0 + x1) / 2, y, (z0 + z1) / 2)); },
    pier: (x0, x1, z0, z1, y, h) => { box('beton', x0, y, z0, x1, y + h, z1, CONCRETE, 'ny'); for (const z of [z0, z1]) for (let k = 0; k < 6; k++) box('panel', x0 + k * (x1 - x0) / 6, y + 0.35, z - 0.01, x0 + (k + 0.5) * (x1 - x0) / 6, y + 0.65, z + 0.01, col(0xd9a21c)); },
    car: (x0, x1, z0, z1, y, h, i) => { const along = x1 - x0 > z1 - z0, west = x0 + x1 < 0; prop('voiture_' + ['gris', 'rouge', 'bleu', 'blanc'][(i * 3 + 1) % 4], (x0 + x1) / 2, y, (z0 + z1) / 2, along ? (west ? Math.PI / 2 : -Math.PI / 2) : west ? 0 : Math.PI, { fit: [1.93, 1.46, 4.38] }); },
    van: (x0, x1, z0, z1, y, h, i) => vehicle(x0, x1, z0, z1, y, i, VEHICLES.van), truck: (x0, x1, z0, z1, y, h, i) => vehicle(x0, x1, z0, z1, y, i, VEHICLES.truck), bus: (x0, x1, z0, z1, y, h, i) => vehicle(x0, x1, z0, z1, y, i, VEHICLES.bus),
    desk(x0, x1, z0, z1, y, h) { box('bois', x0 + 0.06, y + 0.1, z0 + 0.06, x1 - 0.06, y + h - 0.06, z1 - 0.06, WOOD, 'ny'); box('steel', x0 + 0.1, y, z0 + 0.1, x1 - 0.1, y + 0.1, z1 - 0.1, DARK); box('sol', x0, y + h - 0.06, z0, x1, y + h, z1, [1.4, 1.36, 1.3]); box('led', x0 + 0.05, y + h - 0.085, z0 + 0.05, x1 - 0.05, y + h - 0.06, z1 - 0.05, W);
      for (const f of [{ ax: 'x', p: z1 - 0.06, d: 1 }, { ax: 'x', p: z0 + 0.06, d: -1 }]) for (let u = x0 + 0.3; u < x1 - 0.2; u += 0.3) fbox('steel', f, u, u + 0.02, y + 0.14, y + h - 0.12, 0, 0.012, DARK); const m = (x0 + x1) / 2, z = (z0 + z1) / 2; box('steel', m - 0.3, y + h, z - 0.02, m + 0.3, y + h + 0.36, z + 0.02, DARK); picture('ecrans', { ax: 'x', p: z, d: 1 }, m, y + h + 0.03, 0.5, 0.3, 0.025, SCREENS.route[0]); },
    shelter(x0, x1, z0, z1, y, h) { const s = x0 + x1 < 0 ? 1 : -1, f = { ax: 'z', p: s > 0 ? x0 + 0.5 : x1 - 0.5, d: s }, back = { ...f, p: f.p, d: -s }, L = z1 - z0; // bus stop: a wall of lit posters, a bench and a roof
      fbox('panel', f, z0, z1, y, y + h - 0.16, -0.1, 0.1, DARK, 'ny'); box('panel', x0, y + h - 0.16, z0, x1, y + h, z1, sh(WHITE, 0.95)); fbox('led', f, z0 + 0.2, z1 - 0.2, y + h - 0.19, y + h - 0.16, 0.6, 0.66, W); fbox('bois', f, z0 + 0.8, z1 - 0.8, y + 0.42, y + 0.48, 0.1, 0.55, WOOD); for (const u of [z0 + 1, (z0 + z1) / 2, z1 - 1]) fbox('steel', f, u - 0.03, u + 0.03, y, y + 0.42, 0.15, 0.5, STEEL);
      for (const q of [f, back]) for (let k = 0; k < 4; k++) { const u = z0 + L * (k + 0.5) / 4; fbox('steel', q, u - 0.66, u + 0.66, y + 0.55, y + 2.36, 0.1, 0.13, STEEL); picture('ecrans', q, u, y + 0.6, 1.1, 1.7, 0.135, SCREENS.poster[(k + (q === f ? 0 : 2)) % 4]); } for (const u of [z0 + 0.05, z1 - 0.05]) fbox('rail', f, u - 0.04, u + 0.04, y, y + h - 0.16, 0.86, 0.94, STEEL, 'ny'); },
    works(x0, x1, z0, z1, y, h) { const c = col(0xd89a1e), H = h - 0.12; box('tole', x0 + 0.05, y + 0.14, z0 + 0.05, x1 - 0.05, y + H, z1 - 0.05, c, 'ny'); box('steel', x0, y, z0, x1, y + 0.16, z1, DARK); box('panel', x0, y + H - 0.05, z0, x1, y + h, z1, WHITE); for (const X of [x0, x1 - 0.12]) for (const Z of [z0, z1 - 0.12]) box('panel', X, y, Z, X + 0.12, y + H, Z + 0.12, sh(c, 0.7), 'ny'); // site hut
      for (const [f, a, b] of [[{ ax: 'x', p: z1 - 0.05, d: 1 }, x0, x1], [{ ax: 'x', p: z0 + 0.05, d: -1 }, x0, x1]]) { const m = (a + b) / 2; fbox('panel', f, m - 0.9, m - 0.05, y + 0.2, y + 2.2, 0, 0.05, sh(WHITE, 0.9)); fbox('rail', f, m - 0.2, m - 0.14, y + 1.1, y + 1.24, 0.05, 0.1, DARK); fbox('panel', f, m + 0.15, m + 0.95, y + 1.2, y + 2.05, 0, 0.05, WHITE); fbox('vitre', f, m + 0.21, m + 0.89, y + 1.26, y + 1.99, 0.05, 0.055, W); }
      for (const [f, a, b] of [[{ ax: 'z', p: x1 - 0.05, d: 1 }, z0, z1], [{ ax: 'z', p: x0 + 0.05, d: -1 }, z0, z1]]) for (let k = 0; k < 6; k++) fbox('panel', f, a + 0.2 + k * (b - a - 0.4) / 6, a + 0.2 + (k + 0.5) * (b - a - 0.4) / 6, y + 0.5, y + 0.85, 0, 0.03, k % 2 ? WHITE : col(0xb8321c)); },
  };
  function vehicle(x0, x1, z0, z1, y, i, model) { const t = kit.parts(), along = x1 - x0 > z1 - z0; model(t, along ? x1 - x0 : z1 - z0, along ? z1 - z0 : x1 - x0, i, SCREENS.route[0]); kit.put(t.G, new THREE.Matrix4().makeRotationY(along ? (x0 + x1 < 0 ? 0 : Math.PI) : x0 + x1 < 0 ? Math.PI / 2 : -Math.PI / 2).setPosition((x0 + x1) / 2, y, (z0 + z1) / 2)); }
  ALT.COVERS.forEach(([x0, x1, z0, z1, h, y, kind], i) => { const below = y === 0 && !!T.deckAt((x0 + x1) / 2, (z0 + z1) / 2); addSolid(B3(x0, y, z0, x1, y + h, z1), kind === 'car' || kind === 'van' || kind === 'kiosk' ? 'metal' : 'concrete', { noNav: below }); (kinds[kind] || kinds.hedge)(x0, x1, z0, z1, y, h, i); });

  // ---------- galleries: shop fronts on their walls, inside and outside; names of the places ----------
  const title = (t, f, u, y, w, o) => { const i = NAMES.indexOf(t), h = w * 0.17; fbox('panel', f, u - w / 2 - 0.1, u + w / 2 + 0.1, y - 0.06, y + h + 0.06, o - 0.1, o, DARK); picture('enseignes', f, u, y, w, h, o + 0.006, [0, 1 - (i + 1) / 16, 1, 1 - i / 16]); };
  for (const w of ALT.WALLS) { const west = (w.ax === 'x' ? w.a + w.b : 2 * w.p) < 0, mid = west ? -11 : 11, inn = w.ax === 'x' ? Math.sign(mid - w.p) : Math.sign((west ? -32 : 32) - w.p), gaps = [...w.open].sort((a, b) => a[0] - b[0]);
    for (const d of [inn, -inn]) { const f = { ax: w.ax, p: w.p + d * 0.15, d }, inside = d === inn; let u = w.a + (inside ? 0.25 : 0.1);
      for (const [s, e, k] of [...gaps, [w.b + (inside ? 0 : 0.1), 0, '']]) { const a = u, b = s - 0.2; if (b - a > 1.1 && !(!inside && !open(f, a, b))) { const n = Math.max(1, Math.round((b - a) / 2.8)), q = (b - a) / n;
          for (let i = 0; i < n; i++) { const c = a + i * q + 0.1, e2 = c + q - 0.2, m = (c + e2) / 2; if ((i + (inside ? 0 : 1)) % 3 === 2 || q < 1.5) { fbox('steel', f, m - Math.min(0.62, q / 2 - 0.1), m + Math.min(0.62, q / 2 - 0.1), w.y + 0.6, w.y + 2.6, 0, 0.06, DARK); if (q >= 1.5) picture('ecrans', f, m, w.y + 0.66, 1.12, 1.88, 0.065, SCREENS.poster[(i + shopN++) % 4]); else fbox('haie', f, m - 0.4, m + 0.4, w.y + 0.66, w.y + 2.54, 0.06, 0.1, [0.9, 0.95, 0.8]); continue; }
            fbox('panel', f, c, e2, w.y, w.y + 0.3, 0, 0.09, GRANITE, 'ny'); fbox('vitrine', f, c, e2, w.y + 0.3, w.y + 2.7, 0, 0.03, W, 'ny py'); for (const v of [c, m - 0.025, e2 - 0.05]) fbox('steel', f, v, v + 0.05, w.y + 0.3, w.y + 2.7, 0, 0.07, DARK, 'ny'); fbox('panel', f, c, e2, w.y + 2.7, w.y + 3.25, 0, 0.12, DARK); fbox('led', f, c, e2, w.y + 2.67, w.y + 2.7, 0.03, 0.1, W);
            const g2 = shopN++ % SHOPS.length, sw = Math.min(2.2, q - 0.5); picture('enseignes', f, m, w.y + 2.78, sw, sw * 0.17, 0.126, [0, 1 - (g2 + 1) / 16, 1, 1 - g2 / 16]); } }
        if (k === 'gate' && !inside) title(west ? 'GALERIE OUEST' : 'GALERIE EST', f, (s + e) / 2, w.y + CEIL + 0.2, 4.2, 0.3); u = e + 0.2; } } }
  function open(f, a, b) { const p = at(f, (a + b) / 2, 3, 0.6); return T.at(...T.cellOf(p[0], p[2])) !== '#'; } // outside, a street and not the next building
  title('GARE OUEST', { ax: 'z', p: -58, d: 1 }, 0, 7.3, 8.5, 0.42); title('GARE EST', { ax: 'z', p: 58, d: -1 }, 0, 7.3, 8.5, 0.42);
  for (const s of [-1, 1]) { const f = { ax: 'z', p: 58 * s, d: -s }, t = kit.parts(); t.tube('rail', at(f, 0, 10, 0.1), at(f, 0, 10, 0.42), 0.95, STEEL, 28); t.tube('cadran', at(f, 0, 10, 0.42), at(f, 0, 10, 0.44), 0.84, W, 28); here(t); fbox('steel', f, -0.035, 0.035, 10, 10.68, 0.44, 0.46, DARK); fbox('steel', f, -0.5, 0, 9.965, 10.035, 0.44, 0.46, DARK); }

  // ---------- street furniture: against the walls, with its colliders, the same on both halves of the map ----------
  { const taken = ALT.COVERS.map(([a, b, p, q, , y]) => [a, b, p, q, y]), open3 = (x, z, y) => { const c = T.cellOf(x, z); return inside(...c) && T.at(...c) !== '#' && T.stairId[c[1]][c[0]] < 0 && low(...c) === y && !deckCell(...c); };
    const starts = [...ALT.SPAWNS.ATK, ...ALT.SPAWNS.DEF], doors = ALT.WALLS.flatMap(w => w.open.filter(o => o[2] !== 'win').map(([s, e]) => (w.ax === 'x' ? [s, e, w.p, w.p, w.y] : [w.p, w.p, s, e, w.y])));
    // room for a thing of W x D at u on the wall f: floor under it, 2.6 m of free way in front, nobody starts there, no door
    const fits = (f, u, W, D, y, way = 2.6) => { const a = at(f, u - W / 2, 0, 0.12), b = at(f, u + W / 2, 0, 0.14 + D), x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
      for (let v = u - W / 2 - 0.1; v <= u + W / 2 + 0.11; v += 0.4) for (let o = 0.2; o < D + way; o += 0.5) { const p = at(f, v, 0, o); if (!open3(p[0], p[2], y) && !(T.at(...T.cellOf(p[0], p[2])) in COVERED && f.hallFace)) return null; if (taken.some(c => c[4] === y && p[0] > c[0] - 1.5 && p[0] < c[1] + 1.5 && p[2] > c[2] - 1.5 && p[2] < c[3] + 1.5)) return null; }
      if (starts.some(q => q.x > x0 - 1.2 && q.x < x1 + 1.2 && q.z > z0 - 1.2 && q.z < z1 + 1.2) || doors.some(d => x0 < d[1] + 1.6 && x1 > d[0] - 1.6 && z0 < d[3] + 1.6 && z1 > d[2] - 1.6)) return null; return [x0, x1, z0, z1]; };
    const solid = (b, y, h, m) => addSolid(B3(b[0], y, b[2], b[1], y + h, b[3]), m, {});
    const SETS = { // width, depth, height, material, what stands there: o = distance to the wall of the middle
      cafe: [2.15, 0.72, 0.8, 'wood', (f, u, y) => { fprop('table', f, u, y, 0.5); fprop('chaise', f, u - 0.74, y, 0.5, {}, Math.PI / 2); fprop('chaise', f, u + 0.74, y, 0.5, {}, -Math.PI / 2 + 0.2); }],
      banc: [2.1, 0.68, 0.85, 'wood', (f, u, y) => fprop('banc', f, u, y, 0.47)],
      pots: [1.5, 0.7, 0.9, 'dirt', (f, u, y) => { fprop('pot_a', f, u - 0.36, y, 0.48, {}, 0.7); fprop('pot_b', f, u + 0.38, y, 0.5, { s: [0.95, 0.95, 0.95] }, 2); }],
      pot: [0.75, 0.75, 1.0, 'dirt', (f, u, y) => fprop('pot_a', f, u, y, 0.5, { s: [1.1, 1.1, 1.1] }, 1.2)],
      ardoise: [0.9, 0.7, 1.3, 'wood', (f, u, y) => fprop('ardoise', f, u, y, 0.52, { s: [0.9, 0.9, 0.9] })],
      coffret: [0.95, 0.45, 1.12, 'metal', (f, u, y) => fprop('coffret', f, u, y, 0.34)],
      chariot: [2.2, 1.05, 1.7, 'wood', (f, u, y) => fprop('chariot', f, u, y, 0.7)],
      fleurs: [1.7, 0.6, 0.75, 'wood', (f, u, y) => { fblock('bois', f, u - 0.82, u + 0.82, y, y + 0.36, 0.14, 0.7, 0.04, WOOD, 0.015, 2); fblock('bois', f, u - 0.82, u + 0.82, y + 0.3, y + 0.62, 0.14, 0.42, 0.04, sh(WOOD, 0.8), 0.015, 2); [['calathea', -0.55, 0.62, 0.3], ['anthurium', 0.35, 0.62, 0.3], ['fougere', 0, 0.36, 0.55], ['vase_a', 0.62, 0.36, 0.55], ['calathea', -0.6, 0.36, 0.56]].forEach(([n, a, h, o], k) => fprop(n, f, u + a, y + h, o, { s: [0.75, 0.75, 0.75] }, k)); }],
    };
    const place = (f, u, y, k) => { const [W, D, h, m, draw] = SETS[k], b = fits(f, u, W, D, y), g2 = { ...f, p: -f.p, d: -f.d }; if (!b) return false; const c = fits(g2, -u, W, D, y); if (!c) return false; for (const [F, U, B] of [[f, u, b], [g2, -u, c]]) { solid(B, y, h, m); taken.push([...B, y]); draw(F, U, y); } return true; };
    const order = ['cafe', 'pot', 'banc', 'ardoise', 'fleurs', 'cafe', 'coffret', 'pots', 'chariot', 'banc', 'cafe', 'pots']; let k = 0;
    const west = faces.filter(f => !f.under && f.y0 >= 3 && !f.hall && (f.ax === 'x' ? (f.u0 + f.u1) / 2 : f.p) < 0 && f.u1 - f.u0 >= 4 && (f.b?.kind === 'building' || !f.b));
    for (const f of west) for (let u = f.u0 + 1.5; u < f.u1 - 1; u += 1.5) if (place(f, u, f.y0, order[k % order.length])) { u += 2.2; k++; }
    // inside the galleries: armchairs and big plants along the walls
    const HALL = [[{ ax: 'z', p: -39.85, d: 1 }, -6, 'coin'], [{ ax: 'z', p: -24.15, d: -1 }, -13.2, 'plante'], [{ ax: 'z', p: -24.15, d: -1 }, -5.4, 'plante'], [{ ax: 'x', p: -10, d: 1 }, -32, 'salon'], [{ ax: 'x', p: -14, d: -1 }, -32, 'salon'], [{ ax: 'z', p: -39.85, d: 1 }, -11.5, 'salon']];
    SETS.plante = [1.0, 1.0, 1.7, 'dirt', (f, u, y) => { fprop('pachira', f, u, y, 0.66, { s: [1.05, 1.15, 1.05] }); }]; SETS.salon = [2.6, 0.95, 0.95, 'wood', (f, u, y) => { fprop('fauteuil', f, u - 0.75, y, 0.62, {}, 0.12); fprop('fauteuil', f, u + 0.75, y, 0.62, {}, -0.12); fblock('bois', f, u - 0.2, u + 0.2, y + 0.38, y + 0.43, 0.4, 0.8, 0.19, WOOD, 0.012, 5, true); { const t = kit.parts(); t.tube('rail', at(f, u, y, 0.6), at(f, u, y + 0.38, 0.6), 0.025, STEEL, 8); here(t); } fprop('vase_a', f, u, y + 0.43, 0.6, { s: [0.8, 0.8, 0.8] }); }]; SETS.coin = [1.9, 1.0, 1.0, 'wood', (f, u, y) => { fprop('fauteuil', f, u - 0.45, y, 0.65, {}, 0.3); fprop('pot_a', f, u + 0.5, y, 0.55, {}, 2); }];
    for (const [f, u, n] of HALL) place({ ...f, hallFace: true }, u, 3, n);
    // on the walls, out of reach: cameras, air conditioners under the canopies; manhole covers in the streets
    faces.filter(f => f.b?.kind === 'building' && f.y0 === 3 && !f.hall && f.u1 - f.u0 > 5).forEach((f, i) => { if (i % 3 === 0) fprop('camera', f, f.u0 + 0.7, 5.5, 0.3, {}, 0.5); });
    for (const [x, z] of [[-41, -31.5], [-15, -32], [-37, 24], [-33, 9.5], [-12, 3], [-52, 5]]) for (const q of [1, -1]) prop('plaque', x * q, 2.945, z * q, x);
    for (const [x, z] of [[0.6, -12], [-3.4, 26]]) for (const q of [1, -1]) prop('plaque', x * q, -0.055, z * q, x);
  }

  // ---------- skyline ----------
  for (let i = 0; i < 190; i++) { const a = i / 190 * Math.PI * 2 + R() * 0.03, d = 85 + R() * 190, x = Math.cos(a) * (d + 25), z = Math.sin(a) * d, w = 9 + R() * 12, e = 9 + R() * 12, toSun = Math.cos(a - Math.atan2(0.85, -0.53)), h = (14 + 60 * R() * R() + d * 0.16 * R()) * (toSun > 0.93 ? 0.4 : 1) + (i % 23 === 0 && toSun < 0.9 ? 45 : 0); // the sun keeps an opening
    if (Math.abs(x) < 74 + w && Math.abs(z) < 54 + e) continue; box('loin', x - w, -4, z - e, x + w, h, z + e, GLASS[i % 4], 'ny'); if (R() < 0.5) box('loin', x - w * 0.6, h, z - e * 0.6, x + w * 0.6, h + 3 + 12 * R(), z + e * 0.6, GLASS[(i + 1) % 4], 'ny'); }

  function lamp(f, u, y, floor) { const p = at(f, u, y, 0.5); if (lights.some(l => Math.hypot(l.x - p[0], l.z - p[2]) < 7 && Math.abs(l.y - y) < 2)) return; lights.push({ x: p[0], y, z: p[2], floor }); fbox('steel', f, u - 0.07, u + 0.07, y - 0.25, y + 0.1, 0, 0.2, DARK); const a = at(f, u - 0.05, y, 0.19), b = at(f, u + 0.05, y, 0.21); bulbs.box(Math.min(a[0], b[0]), y - 0.22, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y + 0.07, Math.max(a[2], b[2]), W); }

  // plain stand-ins until the scans are in
  const screens = screenSheet(), names = signSheet(), leaves = new THREE.TextureLoader().load('./assets/world/ville/feuilles.webp'); leaves.colorSpace = THREE.SRGBColorSpace; leaves.anisotropy = 4;
  const lit = (t, k) => ({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k, roughness: 0.35, color: 0x555555 });
  const PLAIN = { rubber: { color: 0x17181a, roughness: 0.85 }, steel: { roughness: 0.42, metalness: 0.7 }, rail: { roughness: 0.25, metalness: 0.9 }, bois: { roughness: 0.7 }, etal: { roughness: 0.7 }, paint: { color: 0xd8d6cf, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, laque: { roughness: 0.22, metalness: 0.35 }, vitre: { color: 0x4a545c, roughness: 0.05, metalness: 1 },
    glass: { color: 0xa9c4cc, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false }, led: { color: 0x3a2c1c, emissive: 0xffc27a, emissiveIntensity: 2.6 }, feu: { color: 0x7a0d08, roughness: 0.25, emissive: 0xff1c08, emissiveIntensity: 0.35 }, vert: { color: 0x002a10, emissive: 0x25ff7a, emissiveIntensity: 2.2 }, lampions: { color: 0x4a3a28, emissive: 0xffcf8a, emissiveIntensity: 2.4 }, cables: { color: 0x101113, roughness: 0.8 }, store: { roughness: 0.9, side: THREE.DoubleSide }, rouge: { color: 0x300000, emissive: 0xff2412, emissiveIntensity: 3 }, cadran: { color: 0x555555, emissive: 0xfff0d8, emissiveIntensity: 0.9 }, ceiling: { color: 0xd0cbc2, roughness: 0.8, emissive: 0xffe2bd, emissiveIntensity: 0.2 },
    ecrans: lit(screens, 0.95), enseignes: lit(names, 1.3), feuilles: { map: leaves, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 } };
  const CURTAINS = { verre: { w: 1.5, h: FLOOR, y0: FLOOR0, frame: 0.03, sill: 0.55, lit: 0.42 }, trame: { w: 1.5, h: FLOOR, y0: FLOOR0, frame: 0.05, sill: 0.8, lit: 0.36, solid: [0.72, 0.68, 0.62] }, bande: { w: 3, h: FLOOR, y0: FLOOR0, frame: 0.03, sill: 1.05, lit: 0.4, solid: [0.78, 0.77, 0.74] }, vitrine: { w: 3, h: 3, y0: 3, frame: 0, sill: 0, lit: 0.93, shop: true }, loin: { w: 3, h: 3.6, y0: 0, frame: 0.12, sill: 1.1, lit: 0.3, far: true } };
  const meshes = [], bare = {}, clear = [];
  for (const k in G) { const m0 = CURTAINS[k] ? curtain(CURTAINS[k]) : new THREE.MeshStandardMaterial({ vertexColors: !PLAIN[k]?.map || k === 'feuilles', roughness: 0.85, ...(PLAIN[k] || {}) }); m0.name = 'ville_' + k;
    if (k === 'etal') m0.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.76, 0.5) * 0.36;'); }; // lit by the lamps of the shop
    if (k === 'feuilles') m0.onBeforeCompile = litLeaf; // both sides of a leaf are lit as the crown is
    if (SCANS.includes(k)) bare[k] = m0;
    const m = G[k].mesh(m0, { cast: !['loin', 'glass', 'led', 'rouge', 'ecrans', 'enseignes', 'paint', 'cadran', 'vitrine', 'vert', 'lampions', 'cables'].includes(k), receive: k !== 'loin' }); m.name = 'map_' + k; m.userData.static = true; meshes.push(m); if (['glass', 'feuilles', 'rail', 'etal', 'led', 'cables', 'lampions', 'rouge', 'vert', 'feu', 'enseignes'].includes(k)) clear.push(m); // thin or lit things do without the ambient occlusion pass, which draws everything again; the ambient occlusion pass would take a card of leaves for a full square
    }
  const dress = group => { const seen = new Set(); group.traverse(o => { const m = o.material; if (!m || seen.has(m)) return; seen.add(m); if (m.alphaTest > 0) { m.side = THREE.DoubleSide; m.onBeforeCompile = litLeaf; } }); };
  return { props, dress, culling: { tile: 24, near: 26 }, chunks: { tile: 40, minTris: 5000 }, propsFile: './assets/world/ville/props.glb', meshes, bare, bulbs, lights, clear, puddles: 0.55, hazeSky: haze };
}

// sunset over the haze: orange at the horizon, then rose, then lilac, warmer on the side of the sun. Scaled by what the fog's
// colour becomes, so that night and weather take it along
const haze = fog => { const m = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { c: { value: fog.color }, c0: { value: fog.color.clone() }, s: { value: new THREE.Vector2(Math.sin(SUN_AZ * Math.PI / 180), -Math.cos(SUN_AZ * Math.PI / 180)) } },
  vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 v; uniform vec3 c, c0; uniform vec2 s; void main(){ vec3 d = normalize(v); float h = max(d.y, 0.0), w = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), s);
    vec3 low = mix(vec3(0.98, 0.40, 0.30), vec3(1.45, 0.58, 0.18), w), mid = mix(vec3(0.70, 0.30, 0.42), vec3(1.10, 0.44, 0.30), w), top = vec3(0.26, 0.25, 0.50);
    vec3 k = mix(mix(low, mid, smoothstep(0.0, 0.2, h)), top, smoothstep(0.14, 0.62, h));
    gl_FragColor = vec4(k * c / max(c0, vec3(0.01)), 0.92 - 0.35 * smoothstep(0.1, 0.8, h));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.name = 'haze_sky'; m.renderOrder = -5; return m; };
