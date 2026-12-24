// Look of « Ville en ruine »: a town after the shelling, late afternoon, dust in the air. Built at load from the map's own
// grid (maps/ruins.js): the masses get skins of real thickness with window holes, broken crests and bare brick, the ground
// gets asphalt / paving / concrete. What stops the players' feet is still the plain boxes of terrain.js and buildings.js,
// the same as the grey version; bullets and eyes meet what is drawn (shots.js).
// Rules: nothing without a collider stands more than knee-high or away from a wall · every hole at street level is shut
// (planks, shutters, blocks), so nobody tries to enter a wall · the upper holes are dark and empty.
// The objects (covers, rubble, what people left behind) are in ruinsdress.js.
import * as THREE from 'three';
import { CELL, GX0, GZ0, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';
import { dressRuins } from './ruinsdress.js';

const ROOF = 8, EAVES = 5.9; // top of the walls' colliders · height above which the walls are broken
const TILE = { plaster_worn: 3, plaster_peel: 3, plaster_beige: 3, plaster_yellow: 3, concrete: 3, cast: 3, brick: 2, hesco: 1.2, burlap: 0.6, asphalt: 4, cobble: 2.6, stone_trim: 2, door: 1.4, rollshutter2: 2.4, corr: 2, shutter_green: 1.6, plaster_white: 3, stone: 2.4, far: 3, far_dark: 1, iron: 1, dark: 1 };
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
  const G = {}, R = rng(41), decals = [], craters = [], props = [], lines = [], smokes = [], lights = [], fronts = [], bulbs = new Geo(1);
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
      if (kind === 'door') { wall('door', f, u0, u1, v0, v1, -0.12, [1.1, 2.0, 2.7]); continue; }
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
    const perch = Math.abs(a.x + c.x) / 2 < 10.1 && Math.abs(a.z + c.z) / 2 < 4.5; // the Perchoir is the stone terrace of the tower
    if (o.floor) { g(perch ? 'stone' : 'cast').box(a.x, a.y, a.z, c.x, c.y, c.z, perch ? [1.05, 1.08, 1.15] : sh(c.y > 2.9 && c.x - a.x > 4 ? [1.4, 1.3, 1.25] : conc, 0.94 + R() * 0.1), Math.abs(a.z - 8) < 0.01 && a.x >= -22.01 && c.x <= -13.99 ? 'ny nz' : Math.abs(c.z + 8) < 0.01 && a.x >= 13.99 && c.x <= 22.01 ? 'ny pz' : 'ny'); return; } // nz: the shops of dressRuelle
    if (Math.abs(a.z - 8) < 0.01 && a.x < -22.1 && c.x > -13.9) { parapet(a, { ...c, x: -22 }); parapet({ ...a, x: -22, y: 3 }, { ...c, x: -14 }); parapet({ ...a, x: -14 }, c); } // the south wall of the west Ruelle: open in front of the shops
    else if (Math.abs(c.z + 8) < 0.01 && a.x < 13.9 && c.x > 22.1) { parapet(a, { ...c, x: 14 }); parapet({ ...a, x: 14, y: 3 }, { ...c, x: 22 }); parapet({ ...a, x: 22 }, c); } // the same, turned: the east Ruelle
    else parapet(a, c);
  });
  // rough concrete, its coping broken off here and there
  function parapet(a, c) {
    const conc = Math.abs(a.x + c.x) / 2 < 10.1 && Math.abs(a.z + c.z) / 2 < 4.5 ? [1.1, 1.1, 1.08] : CAST, concD = sh(conc, conc === CAST ? 0.82 : 0.95);
    const ax = c.x - a.x > c.z - a.z, y = c.y - 0.1, m = conc === CAST ? 'cast' : 'stone', e = -0.003; g(m).box(a.x + (ax ? 0 : e), a.y, a.z + (ax ? e : 0), c.x - (ax ? 0 : e), y, c.z - (ax ? e : 0), concD, 'ny');
    const f = ax ? { ax: 'x', p: a.z, d: 1 } : { ax: 'z', p: a.x, d: 1 }, W = ax ? c.z - a.z : c.x - a.x; let u = ax ? a.x : a.z; const end = ax ? c.x : c.z;
    while (u < end - 0.05) { const l = 0.7 + R() * 1.5, v = Math.min(end, u + l); if (R() < 0.82) box(conc === CAST ? 'cast' : 'stone_trim', f, u, v - 0.012, y, y + 0.1, -0.04, W + 0.04, conc); else for (let i = 0; i < 3; i++) if (R() < 0.7) rods(at(f, u + (v - u) * R(), y - 0.03, W * (0.3 + R() * 0.4)), 0); u = v; }
  }
  // what the walls are made of indoors: raw concrete in the Ateliers, whitewash in the Halls, old plaster upstairs in the Galeries
  const ROOMS = { atelier: ['cast', sh(CAST, 1.18)], hall: ['plaster_white', [1, 0.98, 0.94]], galerie: ['plaster_peel', [1.05, 1.42, 1.5]] };
  const room = (x, z) => ROOMS[Math.abs(x) < 9 ? 'hall' : (x < 0) === (z < 0) ? 'atelier' : 'galerie'];
  buildWalls(unseen, (b, material, o) => { addSolid(b, material, o); if (o?.navOnly) return; const a = b.min, c = b.max; const [m, k] = room((a.x + c.x) / 2, (a.z + c.z) / 2); g(m).box(a.x, a.y, a.z, c.x, c.y, c.z, k); });

  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL], cellAt = (x, z) => T.at(...T.cellOf(x, z));
  const covered = c => c in COVERED, core = new Geo(1); // core: what stops the sun inside the buildings (drawn in the shadow map only)
  function mass(list, y0) {
    for (const r of list) {
      const [x0, x1, z0, z1] = world(r); addSolid(B3(x0, y0, z0, x1, ROOF, z1), 'concrete', { navH: y0 ? 0 : 12 });
      const k = Math.floor(h1(x0 * 3.1 + z0, 2) * FRONTS.length), tower = Math.abs(x0 + x1) < 1 && Math.abs(z0 + z1) < 1 && x1 - x0 < 5, [m, c] = tower ? ['stone', [1.05, 1.08, 1.15]] : FRONTS[k], E = tower ? 13.2 : Math.max(EAVES, y0 + 0.4), H = tower ? 14.6 : Math.max(E, 6.7 + 1.5 * h1(x0 + z0 * 1.7, 9)), s = 0.45; // E: where the broken part starts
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
    if (where === 'in') { const q = at(f, (f.a + f.b) / 2, 0, 1), lv = T.floorAt(q[0], q[2]) ?? 0; lamp(f, lv + 2.75, lv); const [rm, rk] = room(q[0], q[2]); wall(rm, f, f.a, f.b, 0, lv + CEIL, 0, rk);
      if (rm === 'plaster_white') wall('plaster_peel', f, f.a, f.b, lv, lv + 1.15, 0.006, [0.35, 0.72, 0.8]); // painted lower band of the Halls
      if (lv === (T.levelCell(q[0], q[2]) ?? 0)) fronts.push({ ...f, holes: [], y: lv, indoor: rm }); if (lv + CEIL < E) wall(m, f, f.a, f.b, lv + CEIL, E, 0, c); crest(f, m, c, E, H); return; } // inside a hall: a plain wall
    const n = Math.max(1, Math.round(L / 2.05)), w = L / n, q = at(f, (f.a + f.b) / 2, 0, 1), floor = T.levelCell(q[0], q[2]) ?? 0;
    for (let i = 0; i < n; i++) {
      const u = f.a + i * w, k = R();
      if (!y0 && floor < 1) { if (k < 0.24) holes.push([u + 0.3, u + w - 0.3, 0.02, 2.35, R() < 0.7 ? 'shutter' : 'door']); else if (k < 0.7) holes.push([u + 0.45, u + w - 0.45, 1.0, 2.25, R() < 0.7 ? 'boards' : 'blocks']); }
      if (y0 < 4 && R() < 0.88) holes.push([u + 0.42, u + w - 0.42, Math.max(3.95, y0 + 0.35), 5.45, 'open']);
    }
    if (E > 10) { // the bell tower of the Place: a door at the foot, a clock that stopped, dark belfry openings on top
      const u = (f.a + f.b) / 2; holes.length = 0; if (f.ax === 'z') holes.push([u - 0.55, u + 0.55, floor + 0.02, floor + 2.3, 'door']); holes.push([u - 0.4, u + 0.4, 5.2, 6.7, 'boards'], [u - 1.35, u - 0.25, 10.3, 12.5, 'belfry'], [u + 0.25, u + 1.35, 10.3, 12.5, 'belfry']);
      for (const [y, o, h] of [[4.6, 0.12, 0.28], [7.2, 0.12, 0.24], [9.7, 0.2, 0.34], [12.85, 0.16, 0.3]]) box('stone_trim', f, f.a - o, f.b + o, y, y + h, 0, o, [1.25, 1.25, 1.25]);
      for (const e of [f.a, f.b - 0.42]) box('stone_trim', f, e, e + 0.42, floor, 12.85, 0, 0.05, [1.2, 1.2, 1.2]);
      const face = (r0, o, m, k, n = 32) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, P = t => at(f, u + (reads(f) ? 1 : -1) * Math.cos(t) * r0, 8.55 + Math.sin(t) * r0, o), O = at(f, u, 8.55, o); quad(m, O, P(a), P(b), O, k); } };
      face(1.0, 0.05, 'iron', [0.5, 0.45, 0.4]); face(0.88, 0.07, 'plaster_white', [0.95, 0.92, 0.84]);
      const hand = (t, l, w) => bar(at(f, u, 8.55, 0.1), at(f, u + (reads(f) ? 1 : -1) * Math.sin(t) * l, 8.55 + Math.cos(t) * l, 0.1), w, [0.03, 0.03, 0.03]); hand(5.05, 0.5, 0.035); hand(1.35, 0.76, 0.022); for (let i = 0; i < 12; i++) { const t = i * Math.PI / 6, P = l => at(f, u + Math.sin(t) * l, 8.55 + Math.cos(t) * l, 0.085); bar(P(0.68), P(0.8), i % 3 ? 0.012 : 0.024, [0.03, 0.03, 0.03]); }
    }
    if (!y0 && floor < 1) lamp(f, 2.85, floor); skin(f, m, c, y0, E, holes); crest(f, m, c, E, H);
    if (!y0 && E < 10) { belt(f, 3.12, sh(conc, 0.95)); wall('cast', f, f.a, f.b, 0, 0.3, 0.012, concD); }
    for (const h of holes) if (h[2] > 0.5) box('cast', f, h[0] - 0.08, h[1] + 0.08, h[2] - 0.09, h[2], -0.1, 0.07, conc); // sills
    scars(f, holes, Math.max(0.3, y0), E, 1); if (!y0) fronts.push({ ...f, holes, y: floor, indoor: null });
  }
  mass(rects(T.g, c => c === '#'), 0);
  for (const ch in COVERED) mass(rects(T.g, c => c === ch), LEVEL[ch] + CEIL);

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

  dressRuins({ T, ALT, G, g, R, addSolid, at, norm, reads, quad, wall, box, bar, chunk, heap, decal, skin, belt, scars, sh, tint, n1, h1, B3, fronts, props, lines, decals, craters, smokes, CAST, BRICK, WOOD, conc, concD, covered });

  const meshes = [], bare = {}; // bare: one plain material per surface until the scans are in (core/chunks.js splits the meshes, but keeps the material)
  for (const n in G) { bare[n] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); const m = G[n].mesh(bare[n]); m.name = 'map_' + n; m.userData.static = true; if (n.startsWith('far')) m.castShadow = m.receiveShadow = false; meshes.push(m); }
  const c = core.mesh(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); c.name = 'shadow_core'; c.userData.static = true; meshes.push(c);
  return { meshes, bare, bulbs, lights, hazeSky, decals: { decals, craters }, props, lines, smokes };
}
