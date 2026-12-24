// Look of « Ville en ruine »: a town after the shelling, late afternoon, dust in the air. Built at load from the map's own
// grid (maps/ruins.js): the masses get skins of real thickness with window holes, broken crests and bare brick, the ground
// gets asphalt / paving / concrete. What stops the players' feet is still the plain boxes of terrain.js and buildings.js,
// the same as the grey version; bullets and eyes meet what is drawn (shots.js).
// Rules: nothing without a collider stands more than knee-high or away from a wall · every hole at street level is shut
// (planks, shutters, blocks), so nobody tries to enter a wall · the upper holes are dark and empty.
// Dressed in full: the west Ruelle (DRESSED), the sample street. The other covers wait for step 3 of the plan.
import * as THREE from 'three';
import { CELL, GX0, GZ0, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';

const ROOF = 8, EAVES = 5.9; // top of the walls' colliders · height above which the walls are broken
const TILE = { plaster_worn: 3, plaster_peel: 3, plaster_beige: 3, plaster_yellow: 3, concrete: 3, cast: 3, brick: 2, hesco: 1.2, burlap: 0.6, asphalt: 4, cobble: 2.6, stone_trim: 2, door: 1.4, rollshutter2: 2.4, far: 3, far_dark: 1, iron: 1, dark: 1 };
const DRESSED = { x0: -28, x1: -12, z0: 2, z1: 8 }; // the west Ruelle
const inside = (R, x, z, m = 0) => x > R.x0 - m && x < R.x1 + m && z > R.z0 - m && z < R.z1 + m;
const WHITE = [1, 1, 1], DUST = 0xcdbfa6;
// building fronts: [scan, multiplier per channel]. The scans of Port-Cassis, all faded towards the same pale dusty beige (light enough for the soldiers to stand out)
const FRONTS = [['plaster_peel', [1.14, 1.44, 1.55]], ['plaster_worn', [1.44, 1.49, 1.64]], ['cast', [1.46, 1.44, 1.64]], ['plaster_yellow', [1.26, 1.42, 2.42]], ['brick', [1.5, 2.1, 2.6]], ['plaster_beige', [0.89, 0.9, 0.97]], ['plaster_worn', [1.2, 1.34, 1.61]], ['plaster_peel', [0.96, 1.34, 1.61]]];
const BRICK = [1.25, 1.75, 2.1], CAST = [1.34, 1.34, 1.5];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h1 = (x, k) => { const s = Math.sin(x * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const n1 = (x, k) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return h1(i, k) * (1 - u) + h1(i + 1, k) * u; }; // 1D value noise

// A face of a building: ax 'x' = runs along x at z = p, d = side it looks to. u along, y up, o outwards.
const at = (f, u, y, o = 0) => (f.ax === 'x' ? [u, y, f.p + f.d * o] : [f.p + f.d * o, y, u]);
const norm = (f, s = 1) => (f.ax === 'x' ? [0, 0, f.d * s] : [f.d * s, 0, 0]);
const reads = f => (f.ax === 'x') === (f.d > 0); // u grows from left to right for someone looking at it

export function buildRuins(T, ALT, addSolid) {
  const G = {}, R = rng(41), decals = [], craters = [], props = [], lines = [], smokes = [], lights = [], bulbs = new Geo(1);
  const g = n => (G[n] ||= new Geo(TILE[n])), B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const tint = (hex, k = 1) => col(hex, k), sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  // ---------- drawing on a face ----------
  // free quad, wound towards n; uv in metres from its own edges
  const quad = (m, a, b, c, d, c0 = WHITE, uv = null) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], e = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], n = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]], l = Math.hypot(...n) || 1, t = TILE[m];
    g(m).quad(a, b, c, d, n.map(k => k / l), (uv || [0, 0, Math.hypot(...u), Math.hypot(...v)]).map(k => k / t), c0);
  };
  const wall = (m, f, u0, u1, y0, y1, o, c) => { // flat rectangle of a face, world-anchored uv
    const r = reads(f), [l, k] = r ? [u0, u1] : [u1, u0], s = r ? 1 : -1; quad(m, at(f, l, y0, o), at(f, k, y0, o), at(f, k, y1, o), at(f, l, y1, o), c, [l * s, y0, k * s, y1]); };
  const box = (m, f, u0, u1, y0, y1, o0, o1, c = WHITE, skip = '') => { const a = at(f, u0, y0, o0), b = at(f, u1, y1, o1); g(m).box(Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), c, skip); };
  const bar = (p, q, r, c) => { // reinforcing bar: a thin square rod
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), u = new THREE.Vector3().crossVectors(d, Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)).normalize().multiplyScalar(r), w = new THREE.Vector3().crossVectors(d, u);
    const k = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([a, b]) => [u.x * a + w.x * b, u.y * a + w.y * b, u.z * a + w.z * b]), ad = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad('iron', ad(p, k[i]), ad(p, k[j]), ad(q, k[j]), ad(q, k[i]), c); } };
  const RUST = tint(0x9a6a4c), rods = (p, k = 1) => { let a = p; for (let i = 0; i < 2 + k; i++) { const b = [a[0] + (R() - 0.5) * 0.22 * (i + 1), a[1] + 0.16 + R() * 0.2 - i * 0.07, a[2] + (R() - 0.5) * 0.22 * (i + 1)]; bar(a, b, 0.008, RUST); a = b; } };
  // a broken lump: box with displaced corners
  const chunk = (m, x, y, z, a, b, c, tn, uvo = R() * 9) => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - 0.5) * 1.3, R() * 6.28, (R() - 0.5) * 1.3)), V = [];
    for (let i = 0; i < 8; i++) { const v = new THREE.Vector3((i & 1 ? 0.5 : -0.5) * a * (0.72 + R() * 0.5), (i & 2 ? 0.5 : -0.5) * b * (0.72 + R() * 0.5), (i & 4 ? 0.5 : -0.5) * c * (0.72 + R() * 0.5)).applyQuaternion(q); V.push([x + v.x, Math.max(y + v.y, y - b * 0.4), z + v.z]); }
    for (const [i, j, k, l] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) quad(m, V[i], V[j], V[k], V[l], sh(tn, 0.82 + R() * 0.3), [uvo, uvo, uvo + a, uvo + b]);
  };
  // heap of rubble against a wall: ox, oz = where it leans from; half-ellipse, never higher than h
  const heap = (x, z, along, out, h, n, f, y = 0) => { for (let i = 0; i < n; i++) {
    const t = (R() + R() - 1), o = R() * (1 - Math.abs(t) * 0.6), s = 0.09 + R() * R() * 0.36, u = (f.ax === 'x' ? x : z) + t * along, top = h * (1 - Math.abs(t)) * (1 - o), p = at(f, u, y + top * (0.35 + R() * 0.65), 0.05 + o * out), k = R();
    chunk(k < 0.4 ? 'brick' : k < 0.8 ? 'cast' : 'plaster_worn', p[0], p[1], p[2], s, s * (0.35 + R() * 0.45), s * (0.5 + R() * 0.6), k < 0.4 ? BRICK : sh(CAST, 1.05)); }
    const p = at(f, f.ax === 'x' ? x : z, y, 0); craters.push([p[0], y + 1, p[2], ...norm(f).filter((_, i) => i !== 1), Math.min(2.4, along * 1.2), y]); };

  const decal = (k, f, u, y, w, h, a = 0) => { const p = at(f, u, y), n = norm(f); decals.push([k, ...p, ...n, w, h, a]); };

  // ---------- fronts ----------
  const WOOD = [0.82, 1.7, 2.5], PLANK = [WOOD, [0.68, 1.5, 2.3], [1.0, 2.05, 2.9]]; // the scan is a red-brown door
  const boards = (f, u0, u1, v0, v1) => { let y = v0 + 0.02; while (y < v1 - 0.12) { const h = 0.13 + R() * 0.07, s = (R() - 0.5) * 0.1, a = u0 - 0.07 - R() * 0.1, b = u1 + 0.07 + R() * 0.1, c = sh(PLANK[(R() * 3) | 0], 0.8 + R() * 0.35), o = 0.012 + R() * 0.02, r = reads(f), [l, k, sl, sk] = r ? [a, b, s, -s] : [b, a, -s, s];
    if (R() < 0.93) { const P = (u, dy, q) => at(f, u, y + dy, q); quad('door', P(l, sl, o + 0.025), P(k, sk, o + 0.025), P(k, sk + h, o + 0.025), P(l, sl + h, o + 0.025), c); quad('door', P(l, sl + h, o + 0.025), P(k, sk + h, o + 0.025), P(k, sk + h, 0), P(l, sl + h, 0), c); quad('door', P(l, sl, 0), P(k, sk, 0), P(k, sk, o + 0.025), P(l, sl, o + 0.025), sh(c, 0.6)); }
    y += h + 0.015 + R() * 0.05; } };
  // wall skin with holes that have a depth. holes: [u0, u1, y0, y1, kind]
  function skin(f, m, c, y0, y1, holes) {
    const D = 0.36, us = [...new Set([f.a, f.b, ...holes.flatMap(h => [h[0], h[1]])])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i++) { let y = y0; for (const h of holes.filter(h => h[0] <= us[i] + 1e-4 && h[1] >= us[i + 1] - 1e-4).sort((a, b) => a[2] - b[2])) { if (h[2] > y + 1e-4) wall(m, f, us[i], us[i + 1], y, h[2], 0, c); y = h[3]; } if (y < y1) wall(m, f, us[i], us[i + 1], y, y1, 0, c); }
    const r = reads(f), P = (u, y, o) => at(f, u, y, o);
    for (const [u0, u1, v0, v1, kind] of holes) {
      const [l, k] = r ? [u0, u1] : [u1, u0], J = sh(c, 0.86);
      const ring = (d0, d1, mm, cc) => { quad(mm, P(l, v0, d0), P(k, v0, d0), P(k, v0, d1), P(l, v0, d1), cc); quad(mm, P(l, v1, d1), P(k, v1, d1), P(k, v1, d0), P(l, v1, d0), cc); quad(mm, P(l, v0, d0), P(l, v0, d1), P(l, v1, d1), P(l, v1, d0), cc); quad(mm, P(k, v0, d1), P(k, v0, d0), P(k, v1, d0), P(k, v1, d1), cc); };
      ring(0, -D, 'cast', J);
      if (kind === 'shutter') { wall('rollshutter2', f, u0, u1, v0, v1, -0.14, tint(0xc4b8a4)); continue; }
      if (kind === 'blocks') { wall('brick', f, u0, u1, v0, v1, -0.06, BRICK); continue; }
      if (kind === 'door') { wall('door', f, u0, u1, v0, v1, -0.12, [0.6, 1.25, 1.9]); continue; }
      // an empty room: burnt walls, a back 1.7 m away
      ring(-D, -D - 1.7, 'dark', tint(0x5d554b)); wall('dark', f, u0, u1, v0, v1, -D - 1.7, tint(0x4a433b));
      if (kind === 'boards') boards(f, u0, u1, v0, v1);
      else if (R() < 0.35) { const n = 2 + ((R() * 2) | 0); for (let i = 0; i < n; i++) boards(f, u0, u1, v0 + (v1 - v0) * (i + 0.2) / n, v0 + (v1 - v0) * (i + 0.2) / n + 0.24); }
      else if (R() < 0.5) { box('door', f, (u0 + u1) / 2 - 0.03, (u0 + u1) / 2 + 0.03, v0, v1, -0.2, -0.14, WOOD); box('door', f, u0, u0 + 0.05, v0, v1, -0.2, -0.14, WOOD); box('door', f, u1 - 0.05, u1, v0, v1, -0.2, -0.14, WOOD); }
    }
  }
  // broken top: a jagged line, brick inside the wall, bent bars
  function crest(f, m, c, base, H) {
    const D = 0.36, L = f.b - f.a, n = Math.max(3, Math.round(L / 0.33)), s = L / n, hs = [];
    for (let i = 0; i <= n; i++) { const u = f.a + i * s, w = f.p * 0.37 + (f.ax === 'x' ? 0 : 50); hs.push(Math.max(base + 0.3, H - 1.6 + 2.6 * n1((u + w) * 0.31, 3) + 0.9 * n1((u + w) * 1.1, 5) - 0.45 + (R() - 0.5) * 0.2)); }
    const r = reads(f), Q = (mm, a, b, cc, d, k, uv) => (r ? quad(mm, a, b, cc, d, k, uv) : quad(mm, b, a, d, cc, k, uv && [uv[2], uv[1], uv[0], uv[3]])), P = (u, y, o) => at(f, u, y, o), bk = BRICK;
    for (let i = 0; i < n; i++) {
      const u = f.a + i * s, v = u + s, a = hs[i]; let b = hs[i + 1]; const cut = R() < 0.2; if (cut) b = Math.max(base + 0.3, b - 0.2 - R() * 0.7);
      const uv = (y, z) => (r ? [u, y, v, z] : [-u, y, -v, z]), top = Math.max(a, b);
      // the front: rows of quads up to the lower corner, then a sloping one (the uv follow the wall below)
      const lo = Math.min(a, b); Q(m, P(u, base, 0), P(v, base, 0), P(v, lo, 0), P(u, lo, 0), c, uv(base, lo));
      if (top - lo > 0.01) { const A = P(u, lo, 0), B = P(v, lo, 0), C = P(v, b, 0), E = P(u, a, 0); Q(m, A, B, C, E, c, uv(lo, top)); }
      Q('brick', P(v, base, -D), P(u, base, -D), P(u, a, -D), P(v, b, -D), bk); Q('brick', P(u, a, 0), P(v, b, 0), P(v, b, -D), P(u, a, -D), sh(bk, 1.1));
      Q('brick', P(v, base, 0), P(v, base, -D), P(v, b, -D), P(v, b, 0), bk); Q('brick', P(u, base, -D), P(u, base, 0), P(u, a, 0), P(u, a, -D), bk);
      if (R() < 0.22) rods(P(u + s / 2, (a + b) / 2 - 0.05, -0.12 - R() * 0.1));
    }
  }
  // belt between two floors, chipped away in places
  const belt = (f, y, c) => { let u = f.a; while (u < f.b - 0.05) { const l = 0.5 + R() * 1.6, e = Math.min(f.b, u + l); if (R() < 0.8) box('cast', f, u, e, y, y + 0.2, 0, 0.07, c); u = e + (R() < 0.35 ? 0.15 + R() * 0.4 : 0); } };
  // shell holes, bullet marks, soot and cracks, clear of the openings
  function scars(f, holes, y0, y1, rich) {
    const L = f.b - f.a, free = (u, y, r) => u - r > f.a && u + r < f.b && holes.every(h => u + r < h[0] || u - r > h[1] || y + r < h[2] || y - r > h[3]);
    const put = (n, r, fn) => { for (let i = 0; i < n; i++) for (let t = 0; t < 14; t++) { const u = f.a + R() * L, y = y0 + r + R() * (y1 - y0 - 2 * r); if (y1 - y0 > 2 * r && free(u, y, r)) { fn(u, y); break; } } };
    for (const h of holes) if (h[4] === 'open' && R() < 0.5) decal(4, f, (h[0] + h[1]) / 2 + (R() - 0.5) * 0.3, h[3] + 0.1, (h[1] - h[0]) * 1.4, 1.1, (R() - 0.5) * 0.5); // smoke stain over a burnt window
    for (const h of holes) if (h[2] > 1 && R() < 0.6) decal(10, f, (h[0] + h[1]) / 2, h[2] - 0.6, (h[1] - h[0]) * 0.8, 1.2);
    const A = L * (y1 - y0) / 30 * rich;
    put(Math.round(A * 1.2 + R()), 1.05, (u, y) => { const s = 1.5 + R() * 1.3; if (R() < 0.6) decal(4, f, u, y + 0.2, s * 1.5, s * 1.6, R() * 6); decal(R() < 0.5 ? 0 : 1, f, u, y, s, s, (R() - 0.5) * 0.4); const p = at(f, u, 0), n = norm(f); craters.push([p[0], y, p[2], n[0], n[2], s * 0.6, y0]); });
    put(Math.round(A * 1.8 + R()), 0.85, (u, y) => decal(R() < 0.6 ? 2 : 3, f, u, y, 1.7, 1.7, R() * 6));
    put(Math.round(A * 1.2), 0.9, (u, y) => decal(5, f, u, y, 1.6 + R(), 1.6 + R(), R() * 6));
  }

  // ---------- colliders (unchanged) and the surfaces that follow them ----------
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) }); // the shared builders draw Port-Cassis' look: not here
  const conc = CAST, concD = sh(CAST, 0.82);
  buildTerrain(T, unseen, (b, material, o = {}) => {
    addSolid(b, material, o); if (o.navOnly || o.invisible) return;
    const a = b.min, c = b.max;
    if (o.floor) { g('cast').box(a.x, a.y, a.z, c.x, c.y, c.z, sh(conc, 0.94 + R() * 0.1), Math.abs(a.z - 8) < 0.01 && a.x >= -22.01 && c.x <= -13.99 ? 'ny nz' : 'ny'); return; } // nz: the shops of dressRuelle
    if (Math.abs(a.z - 8) < 0.01 && a.x < -22.1 && c.x > -13.9) { parapet(a, { ...c, x: -22 }); parapet({ ...a, x: -22, y: 3 }, { ...c, x: -14 }); parapet({ ...a, x: -14 }, c); } // the south wall of the west Ruelle: open in front of the shops
    else parapet(a, c);
  });
  // rough concrete, its coping broken off here and there
  function parapet(a, c) {
    const ax = c.x - a.x > c.z - a.z, y = c.y - 0.1, m = 'cast', e = -0.003; g(m).box(a.x + (ax ? 0 : e), a.y, a.z + (ax ? e : 0), c.x - (ax ? 0 : e), y, c.z - (ax ? e : 0), concD, 'ny');
    const f = ax ? { ax: 'x', p: a.z, d: 1 } : { ax: 'z', p: a.x, d: 1 }, W = ax ? c.z - a.z : c.x - a.x; let u = ax ? a.x : a.z; const end = ax ? c.x : c.z;
    while (u < end - 0.05) { const l = 0.7 + R() * 1.5, v = Math.min(end, u + l); if (R() < 0.82) box('cast', f, u, v - 0.012, y, y + 0.1, -0.04, W + 0.04, conc); else for (let i = 0; i < 3; i++) if (R() < 0.7) rods(at(f, u + (v - u) * R(), y - 0.03, W * (0.3 + R() * 0.4)), 0); u = v; }
  }
  buildWalls(unseen, (b, material, o) => { addSolid(b, material, o); if (o?.navOnly) return; const a = b.min, c = b.max; g('plaster_worn').box(a.x, a.y, a.z, c.x, c.y, c.z, [1.45, 1.5, 1.64]); });

  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL], cellAt = (x, z) => T.at(...T.cellOf(x, z));
  const covered = c => c in COVERED, core = new Geo(1); // core: what stops the sun inside the buildings (drawn in the shadow map only)
  function mass(list, y0) {
    for (const r of list) {
      const [x0, x1, z0, z1] = world(r); addSolid(B3(x0, y0, z0, x1, ROOF, z1), 'concrete', { navH: y0 ? 0 : 12 });
      const k = Math.floor(h1(x0 * 3.1 + z0, 2) * FRONTS.length), [m, c] = FRONTS[k], E = Math.max(EAVES, y0 + 0.4), H = Math.max(E, 6.7 + 1.5 * h1(x0 + z0 * 1.7, 9)), s = 0.45; // E: where the broken part starts
      core.box(x0 + s, y0 ? y0 + 0.05 : 0, z0 + s, x1 - s, E - 0.2, z1 - s, WHITE, 'ny');
      g('cast').quad([x0, E - 0.1, z1], [x1, E - 0.1, z1], [x1, E - 0.1, z0], [x0, E - 0.1, z0], [0, 1, 0], [x0 / 3, -z1 / 3, x1 / 3, -z0 / 3], concD); // the broken floor behind the crest: grenades stop there
      if (y0) g('cast').quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], [x0 / 3, z0 / 3, x1 / 3, z1 / 3], sh(concD, 0.8));
      for (const [ax, p, d, a0, a1, nb] of [['x', z0, -1, x0, x1, t => [t, z0 - 1]], ['x', z1, 1, x0, x1, t => [t, z1 + 1]], ['z', x0, -1, z0, z1, t => [x0 - 1, t]], ['z', x1, 1, z0, z1, t => [x1 + 1, t]]]) {
        const kind = t => { if (t > a1) return null; const q = nb(t); if (q[0] < GX0 || q[0] > -GX0 || q[1] < GZ0 || q[1] > -GZ0) return null; const e = cellAt(...q); return e === '#' ? null : covered(e) ? (y0 ? null : 'in') : 'out'; };
        let from = null, is = null;
        for (let t = a0 + 1; t <= a1 + 1; t += 2) { const q = kind(t); if (q !== is) { if (is) front({ ax, p, d, a: from, b: t - 1 }, m, c, y0, H, is, E); from = t - 1; is = q; } }
      }
    }
  }
  // floodlights on the walls, one every 8 m or so, indoors too: without them the night has no light at all here
  function lamp(f, y, floor) {
    for (let k = 0; k <= Math.round((f.b - f.a) / 2); k++) { const u = f.a + Math.min(f.b - f.a - 0.4, Math.max(0.4, k * 2)), p = at(f, u, y, 0.5); if (lights.some(l => Math.hypot(l.x - p[0], l.z - p[2]) < 8 && Math.abs(l.y - y) < 2)) continue;
      const q = at(f, u, y, 0.19); lights.push({ x: p[0], y, z: p[2], floor }); props.push(['security_light', q[0], y - 0.1, q[2], { ry: f.ax === 'x' ? (f.d > 0 ? 0 : Math.PI) : f.d * Math.PI / 2 }]);
      const a = at(f, u - 0.06, y - 0.1, 0.2), b = at(f, u + 0.06, y - 0.07, 0.32); bulbs.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), WHITE); } }
  function front(f, m, c, y0, H, where, E) {
    const L = f.b - f.a, holes = [];
    if (where === 'in') { const q = at(f, (f.a + f.b) / 2, 0, 1), lv = T.floorAt(q[0], q[2]) ?? 0; lamp(f, lv + 2.75, lv); wall('plaster_worn', f, f.a, f.b, 0, lv + CEIL, 0, [1.4, 1.45, 1.6]); if (lv + CEIL < E) wall(m, f, f.a, f.b, lv + CEIL, E, 0, c); crest(f, m, c, E, H); return; } // inside a hall: a plain wall
    const n = Math.max(1, Math.round(L / 2.05)), w = L / n, q = at(f, (f.a + f.b) / 2, 0, 1), floor = T.levelCell(q[0], q[2]) ?? 0;
    for (let i = 0; i < n; i++) {
      const u = f.a + i * w, k = R();
      if (!y0 && floor < 1) { if (k < 0.24) holes.push([u + 0.3, u + w - 0.3, 0.02, 2.35, R() < 0.7 ? 'shutter' : 'door']); else if (k < 0.7) holes.push([u + 0.45, u + w - 0.45, 1.0, 2.25, R() < 0.7 ? 'boards' : 'blocks']); }
      if (y0 < 4 && R() < 0.88) holes.push([u + 0.42, u + w - 0.42, Math.max(3.95, y0 + 0.35), 5.45, 'open']);
    }
    if (!y0 && floor < 1) lamp(f, 2.85, floor); skin(f, m, c, y0, E, holes); crest(f, m, c, E, H);
    if (!y0) { belt(f, 3.12, sh(conc, 0.95)); wall('cast', f, f.a, f.b, 0, 0.3, 0.012, concD); }
    for (const h of holes) if (h[2] > 0.5) box('cast', f, h[0] - 0.08, h[1] + 0.08, h[2] - 0.09, h[2], -0.1, 0.07, conc); // sills
    scars(f, holes, Math.max(0.3, y0), E, 1);
  }
  mass(rects(T.g, c => c === '#'), 0);
  for (const ch in COVERED) mass(rects(T.g, c => c === ch), LEVEL[ch] + CEIL);

  // ---------- covers ----------
  // earth-filled bastion: panels pushed out between its posts, soil on top
  function bastion(x0, y, z0, x1, z1, h) {
    const nx = Math.max(1, Math.round((x1 - x0) / 1.25)), nz = Math.max(1, Math.round((z1 - z0) / 1.25)), tiers = h > 2 ? 2 : 1, H = (h - 0.12) / tiers, c = [0.8, 0.94, 1.16];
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
  for (const [x0, x1, z0, z1, h] of ALT.COVERS) {
    const y = T.floorAt((x0 + x1) / 2, (z0 + z1) / 2), final = inside(DRESSED, (x0 + x1) / 2, (z0 + z1) / 2); addSolid(B3(x0, y, z0, x1, y + h, z1), final ? 'dirt' : 'concrete');
    if (final && h > 2) bastion(x0, y, z0, x1, z1, h);
    else if (final) sandbags(x0, y, z0, x1, z1, h);
    else { // waiting for its real object: cast blocks
      const e = 0.02, k = h > 2 ? 2 : 1; for (let i = 0; i < k; i++) g('cast').box(x0 + e * i, y + h * i / k, z0 + e * i, x1 - e * i, y + h * (i + 1) / k - 0.012, z1 - e * i, sh(conc, 0.95 + 0.08 * i), 'ny');
    }
  }

  // ---------- ground ----------
  for (let i = 0; i < T.g[0].length; i++) for (let j = 0; j < T.g.length; j++) {
    const c = T.g[j][i]; if (c === '#') continue; const x = GX0 + i * CELL, z = GZ0 + j * CELL, X = x + 1, Z = z + 1;
    const m = covered(c) ? 'concrete' : Math.abs(X) < 12 && Math.abs(Z) < 12 ? 'cobble' : 'asphalt', t = TILE[m];
    g(m).quad([x, 0, z + 2], [x + 2, 0, z + 2], [x + 2, 0, z], [x, 0, z], [0, 1, 0], [x / t, -(z + 2) / t, (x + 2) / t, -z / t], m === 'cobble' ? tint(0xdccfb8) : m === 'asphalt' ? tint(0xe6dcca) : [1.3, 1.16, 0.96]);
  }

  // ---------- gutted towers around the map: only their shape in the dust matters ----------
  for (const [x, z, w, h] of [[-58, 10, 18, 34], [-60, -20, 18, 42], [-32, -52, 19, 30], [0, -55, 17, 40], [32, -50, 18, 32], [60, -24, 18, 38], [58, 6, 20, 47], [62, 34, 18, 36], [92, -8, 24, 66], [30, 52, 18, 34], [-4, 55, 20, 30], [-34, 50, 17, 41]]) {
    for (const f of [{ ax: 'x', p: z - w / 2, d: -1, a: x - w / 2, b: x + w / 2 }, { ax: 'x', p: z + w / 2, d: 1, a: x - w / 2, b: x + w / 2 }, { ax: 'z', p: x - w / 2, d: -1, a: z - w / 2, b: z + w / 2 }, { ax: 'z', p: x + w / 2, d: 1, a: z - w / 2, b: z + w / 2 }]) {
      if ((f.ax === 'x' ? f.p * f.d : f.p * f.d) > 0) continue; // the sides that look at the map only
      const n = Math.round(w / 3), c = sh(CAST, 0.6 + R() * 0.2), H = i => h - 5 * n1(i * 0.7 + x, 4) - 3 * h1(i, x), floors = Math.floor(h / 3.1);
      for (let i = 0; i < n * 2; i++) { const u0 = f.a + i * w / n / 2, u1 = u0 + w / n / 2, top = H(i), hole = i % 2 === 1; if (!hole) { wall('far', f, u0, u1, 0, top, 0, c); continue; } let y = 0; for (let l = 0; l < floors; l++) { const a = l * 3.1 + 1, b = a + 1.75; if (b > top) break; wall('far', f, u0, u1, y, a, 0, c); wall('far_dark', f, u0, u1, a, b, -0.5, tint(R() < 0.12 ? 0xcfc6b4 : 0x3a352f)); y = b; } wall('far', f, u0, u1, y, Math.max(y, top), 0, c); }
    }
  }

  // dust in the sky, down to the roofs: the colour of the fog, so night and weather take it along
  const hazeSky = fog => { const m = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { c: { value: fog.color } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 v; uniform vec3 c; void main(){ float h = max(normalize(v).y, 0.0); gl_FragColor = vec4(c, 0.92 * exp(-h * 2.6));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.name = 'haze_sky'; m.renderOrder = -5; return m; };

  dressRuelle();
  // The sample street. North side z = 2 (two buildings and the Coupe between them), south side z = 8 (stair wall, Galerie, stair wall).
  function dressRuelle() {
    const N = { ax: 'x', p: 2, d: 1 }, S = { ax: 'x', p: 8, d: -1 }, S0 = { ...S, a: -28, b: -22 }, S1 = { ...S, a: -22, b: -14 }, S2 = { ...S, a: -14, b: -8 };
    // Galerie: a row of shops under the arcade
    const c = [1.14, 1.44, 1.55], holes = [[-21.6, -19.5, 0.02, 2.45, 'shutter'], [-19.0, -17.9, 0.02, 2.3, 'door'], [-17.4, -15.4, 0.75, 2.4, 'boards']];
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
    P('old_tyre', -26.2, 2.42, 0.2, { rx: -1.2 }); P('old_tyre', -25.6, 2.5, 1.1); P('metal_trash_can', -24.75, 2.42, 0.1); P('trashbag', -16.1, 2.4, 0.5); P('trashbag', -15.6, 2.45, 2.1); P('cardboard_box_01', -15.0, 2.4, 0.3); P('trashbag', -21.72, 7.6, 1.6);
    P('plastic_monobloc_chair_01', -18.6, 7.55, 2.6, { rx: 0 }); P('wooden_crate_01', -17.0, 7.68, 0.05); P('Barrel_01', -27.4, 2.42, 0.4);
    props.push(['power_box_01', -24.05, 1.45, 2.2, { ry: 0 }], ['exterior_aircon_unit', -26.0, 3.55, 2.22, { ry: 0, fit: [0.72, 0.7, 0.34] }], ['exterior_aircon_unit', -14.0, 3.55, 2.22, { ry: 0, fit: [0.72, 0.7, 0.34] }]);
    for (const [x0, y0, x1, y1] of [[-27, 6.0, -25.6, 6.6], [-22.1, 6.0, -21.4, 7.0], [-22.1, 5.9, -16.2, 6.6], [-22.1, 5.8, -26.9, 4.1], [-16.8, 5.7, -17.8, 6.9], [-13.4, 5.7, -13.2, 4.6]]) lines.push(['~cable', x0, y0, 2.05, x1, y1, 7.9]);
    bar(at(N, -24.05, 0.1, 0.05), at(N, -24.05, 5.7, 0.05), 0.03, tint(0x8f8a80)); bar(at(S, -14.35, 0.05, 0.05), at(S, -14.35, 6.4, 0.05), 0.035, tint(0x8f8a80));
    smokes.push([-34, 6, 26, 1.6], [24, 6, -26, 1.5], [30, 6, 22, 1.1]);
  }

  const meshes = [], bare = {}; // bare: one plain material per surface until the scans are in (core/chunks.js splits the meshes, but keeps the material)
  for (const n in G) { bare[n] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); const m = G[n].mesh(bare[n]); m.name = 'map_' + n; m.userData.static = true; if (n.startsWith('far')) m.castShadow = m.receiveShadow = false; meshes.push(m); }
  const c = core.mesh(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); c.name = 'shadow_core'; c.userData.static = true; meshes.push(c);
  return { meshes, bare, bulbs, lights, hazeSky, decals: { decals, craters }, props, lines, smokes };
}
