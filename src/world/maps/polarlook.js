// Look of « Station polaire »: a research station on both sides of a crevasse, low cold sun, light snow. Built at load from
// the map's grid (maps/polaire.js). What stops the players' feet is still the plain boxes of terrain.js, buildings.js and
// COVERS; bullets and eyes meet what is drawn (shots.js): one shoots between the bars of a railing, not through the ice.
// Rules: a drawn wall stays within 25 cm of its box up to head height · snow drifts are ankle-high, against the walls only ·
// nothing without a collider stands away from a wall.
// The surfaces (snow, ice, tole, panel, grate) are near-white scans of assets/world/polaire: the vertices give the colour.
import * as THREE from 'three';
import { CELL, GX0, GZ0, GW, GH, COVERED, LEVEL } from '../layout.js';
import { Geo, col } from '../build.js';
import { buildTerrain, rects, DECK } from '../terrain.js';
import { buildWalls, CEIL } from '../buildings.js';
import { createKit } from './polarprops.js';

const ROOF = 10.6; // top of the buildings and cliffs (nobody looks over them from a Belvédère)
const TILE = { snow: 4, ice: 4, tole: 2, panel: 2, grate: 2, steel: 2, rail: 2, rubber: 2, ceiling: 2, lit: 1, glass: 1, far: 40, icicles: 1 };
const SCANS = ['snow', 'ice', 'tole', 'panel', 'grate']; // the others are plain materials
const W = [1, 1, 1], SNOW = [0.93, 0.95, 0.98], BLUE = [0.70, 0.84, 0.94], ORANGE = col(0xe0561d), WHITE = col(0xe4e6e4), SLATE = col(0x6f8294), YELLOW = col(0xe0a51f), DARK = col(0x333c45), NAVY = col(0x2a4560), RED = col(0xb03222);
const MODULES = [WHITE, ORANGE, SLATE, WHITE, SLATE, ORANGE], BOXES = [ORANGE, NAVY, YELLOW, WHITE, RED], CASES = [ORANGE, YELLOW, DARK, SLATE];
const sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function n3(x, y, z) { // value noise, 0..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = t => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), L = (p, q, t) => p + (q - p) * t;
  const e = (J, K) => L(h3(i, J, K), h3(i + 1, J, K), a); return L(L(e(j, k), e(j + 1, k), b), L(e(j, k + 1), e(j + 1, k + 1), b), c);
}
const f3 = (x, y, z) => n3(x, y, z) * 0.6 + n3(x * 2.3 + 7, y * 2.3, z * 2.3) * 0.28 + n3(x * 5.1, y * 5.1 + 3, z * 5.1) * 0.12;

export function buildPolar(T, ALT, addSolid) {
  const G = {}, R = rng(23), g = n => (G[n] ||= new Geo(TILE[n])), lights = [], bulbs = new Geo(1);
  const B3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
  const box = (m, x0, y0, z0, x1, y1, z1, c = W, skip = '') => g(m).box(x0, y0, z0, x1, y1, z1, c, skip);
  // a face: runs along ax at p, looks to d (+1 / -1). u along, y up, o outwards
  const at = (f, u, y, o = 0) => (f.ax === 'x' ? [u, y, f.p + f.d * o] : [f.p + f.d * o, y, u]);
  const fbox = (m, f, u0, u1, y0, y1, o0, o1, c, skip = '') => { const a = at(f, u0, y0, o0), b = at(f, u1, y1, o1); box(m, Math.min(a[0], b[0]), y0, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y1, Math.max(a[2], b[2]), c, skip); };
  const bar = (m, p, q, r, c) => { // square rod between two points
    const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), l = d.length(), M = new THREE.Matrix4().compose(new THREE.Vector3((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(r * 2, l, r * 2)); g(m).add(UNIT, M, c); };
  const UNIT = new THREE.BoxGeometry(1, 1, 1);
  const CONE = new THREE.ConeGeometry(1, 1, 5, 1, true); CONE.translate(0, -0.5, 0); CONE.scale(1, 1, 1); { const p = CONE.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i), -1 - y, p.getZ(i)); } CONE.index.array.reverse(); CONE.computeVertexNormals(); }
  const V = new THREE.Vector3(), A = new THREE.Vector3(), Bv = new THREE.Vector3();
  // smooth grid of points P[j][i] with colours C, uv from U(i, j); wound so that its normals look towards `out`
  function sheet(m, P, C, U, out) {
    const nj = P.length, ni = P[0].length, N = P.map((r, j) => r.map((_, i) => { const a = P[j][Math.max(0, i - 1)], b = P[j][Math.min(ni - 1, i + 1)], c = P[Math.max(0, j - 1)][i], d = P[Math.min(nj - 1, j + 1)][i];
      A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); Bv.set(d[0] - c[0], d[1] - c[1], d[2] - c[2]); V.crossVectors(A, Bv).normalize(); return [V.x, V.y, V.z]; }));
    const q = N[nj >> 1][ni >> 1], flip = q[0] * out[0] + q[1] * out[1] + q[2] * out[2] < 0, H = g(m), T1 = 1 / TILE[m];
    const push = (j, i) => { const p = P[j][i], n = N[j][i], c = C[j][i], u = U(i, j, p), s = flip ? -1 : 1; H.p.push(...p); H.n.push(n[0] * s, n[1] * s, n[2] * s); H.u.push(u[0] * T1, u[1] * T1); H.c.push(...c); };
    for (let j = 0; j + 1 < nj; j++) for (let i = 0; i + 1 < ni; i++) for (const [a, b] of flip ? [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]] : [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) push(j + b, i + a);
  }

  // ---------- colliders of the shared builders, kept to be dressed ----------
  const unseen = new Proxy({}, { get: () => ({ box() {}, quad() {}, add() {} }) }), rails = [];
  buildTerrain(T, unseen, (b, material, o = {}) => {
    const a = b.min, c = b.max, deck = a.y > 1;
    addSolid(b, o.parapet || deck || o.step ? 'metal' : 'dirt', o); if (o.navOnly || o.invisible) return;
    if (o.parapet) { rails.push([a, c, o.stair]); return; }
    if (o.step) { box('ice', a.x, a.y, a.z, c.x, c.y - 0.06, c.z, [0.42, 0.62, 0.76], 'ny py'); box('grate', a.x, c.y - 0.06, a.z, c.x, c.y, c.z, [0.95, 0.98, 1], 'ny'); }
  });
  buildWalls(unseen, (b, material, o) => { addSolid(b, 'metal', o); if (o?.navOnly) return; const a = b.min, c = b.max, low = c.y - a.y < 1.2 && a.y < 4; box('tole', a.x, a.y, a.z, c.x, c.y, c.z, WHITE);
    const e = 0.035, ax = c.x - a.x > c.z - a.z; // frames: sill of a window, lintel, foot rail
    if (low) box('panel', a.x, c.y - 0.05, a.z - e, c.x, c.y + 0.02, c.z + e, DARK); else if (a.y > 4) box('panel', a.x, a.y - 0.02, a.z - e, c.x, a.y + 0.1, c.z + e, DARK);
    else { box('panel', a.x - (ax ? 0 : e), a.y, a.z - (ax ? e : 0), c.x + (ax ? 0 : e), a.y + 0.18, c.z + (ax ? e : 0), DARK); for (const u of [0, 1]) ax ? box('panel', u ? c.x - 0.1 : a.x, a.y, a.z - e, u ? c.x : a.x + 0.1, c.y, c.z + e, DARK) : box('panel', a.x - e, a.y, u ? c.z - 0.1 : a.z, c.x + e, c.y, u ? c.z : a.z + 0.1, DARK); } });

  // ---------- railings ----------
  for (const [a, c, stair] of rails) {
    const ax = c.x - a.x > c.z - a.z, L = c.y - 1.1, mid = ax ? (a.z + c.z) / 2 : (a.x + c.x) / 2, f = { ax: ax ? 'x' : 'z', p: mid, d: 1 }, u0 = ax ? a.x : a.z, u1 = ax ? c.x : c.z, n = Math.max(1, Math.round((u1 - u0) / 1.7));
    if (stair) { box('ice', a.x, 0, a.z, c.x, L, c.z, [0.32, 0.6, 0.8], 'ny'); }
    fbox('panel', f, u0, u1, L, L + 0.14, -0.1, 0.1, YELLOW, 'ny'); // kick plate
    for (const y of [L + 0.56, L + 1.06]) fbox('rail', f, u0, u1, y - 0.025, y + 0.025, -0.025, 0.025, ORANGE);
    for (let i = 0; i <= n; i++) { const u = clamp(u0 + (u1 - u0) * i / n, u0 + 0.035, u1 - 0.035); fbox('rail', f, u - 0.035, u + 0.035, L, L + 1.1, -0.035, 0.035, sh(ORANGE, 0.9), 'ny'); }
    for (let u = u0; u < u1 - 0.3; u += 0.5) if (R() < 0.45) fbox('snow', f, u, Math.min(u1, u + 0.3 + R() * 0.5), L + 1.085, L + 1.1 + R() * 0.035, -0.03, 0.03, SNOW, 'ny'); // snow caught on the hand rail
  }

  // ---------- what each block of the plan is ----------
  const world = r => [GX0 + r.i0 * CELL, GX0 + r.i1 * CELL, GZ0 + r.j0 * CELL, GZ0 + r.j1 * CELL], owner = T.g.map(r => r.map(() => null));
  let n = 0;
  const blocks = rects(T.g, c => c === '#').map(r => {
    const [x0, x1, z0, z1] = world(r), rock = x0 >= -6 && x1 <= 6, tower = rock && x0 === -2 && z0 === -2, edge = r.i0 === 0 || r.j0 === 0 || r.i1 === GW || r.j1 === GH;
    const b = { x0, x1, z0, z1, kind: tower ? 'tower' : rock ? 'rock' : edge ? 'cliff' : 'module' }; if (b.kind === 'module') b.c = MODULES[n++ % MODULES.length];
    for (let j = r.j0; j < r.j1; j++) for (let i = r.i0; i < r.i1; i++) owner[j][i] = b;
    addSolid(B3(x0, 0, z0, x1, tower ? 16 : ROOF, z1), tower || b.kind === 'module' ? 'metal' : 'concrete', { navH: 12 });
    return b;
  });
  const deckCell = (i, j) => T.deckAt(GX0 + i * CELL + 1, GZ0 + j * CELL + 1), inside = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH;
  const low = (i, j) => { const c = T.at(i, j); return c in LEVEL ? LEVEL[c] : inside(i, j) && T.stairId[j][i] >= 0 ? T.stairs[T.stairId[j][i]].low : null; };

  // ---------- every wall one can see: faces between a floor and what is higher next to it, merged along their line ----------
  const runs = new Map(), signs = [], face = (i, j, di, dj, y0, y1, b, under) => {
    const ax = di ? 'z' : 'x', p = di ? GX0 + (i + (di > 0 ? 1 : 0)) * CELL : GZ0 + (j + (dj > 0 ? 1 : 0)) * CELL, d = -(di || dj), u = di ? GZ0 + j * CELL : GX0 + i * CELL, hall = T.at(i, j) in COVERED;
    const k = [ax, p, d, y0, y1, b ? blocks.indexOf(b) : -1, under, hall].join(); if (!runs.has(k)) runs.set(k, { ax, p, d, y0, y1, b, under, hall, l: [] }); runs.get(k).l.push(u);
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const y = low(i, j); if (y == null) continue;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + di, J = j + dj, b = inside(I, J) ? owner[J][I] : null, h = b ? ROOF : low(I, J), deck = deckCell(i, j);
      if (h == null) continue;
      if (deck && (b || !deckCell(I, J))) { if (b || h >= 3) face(i, j, di, dj, 0, b ? 3 - DECK : 3, b, true); }
      if (inside(I, J) && T.stairId[J][I] >= 0 && !b) continue; // the side of a flight of stairs is drawn with its railing
      if (h > y + 0.45 && !(deckCell(I, J))) face(i, j, di, dj, y, h, b, false);
    }
  }
  for (const f of runs.values()) {
    f.l.sort((a, b) => a - b); const m = []; for (const u of f.l) { const e = m[m.length - 1]; if (e && Math.abs(e[1] - u) < 1e-6) e[1] = u + CELL; else m.push([u, u + CELL]); }
    for (const [a, b] of m) { const q = { ...f, u0: a, u1: b }, kind = f.b?.kind;
      if (kind === 'module') facade(q); else if (kind === 'tower' && !f.under) { /* towerLook */ } else ice(q); }
  }

  // ---------- ice ----------
  // The same shift for the same point of space, so that two faces meeting in a corner stay joined
  function shift(x, y, z, room) { const k = 0.5 + 0.5 * clamp((y - room) / 5), a = 0.2 + 0.75 * clamp((y - room - 2.4) / 5), s = 0.42; return [(f3(x * s + 3, y * 0.55, z * s) - 0.5) * 2 * a * k * 1.6, (f3(x * s, y * 0.55 + 40, z * s + 9) - 0.5) * 2 * a * k * 1.6]; }
  function ice(f) {
    const tall = !!f.b && !f.under, H = f.y1 - f.y0, nu = Math.max(2, Math.round((f.u1 - f.u0) / 0.5)), nv = Math.max(3, Math.round(H / 0.5)), P = [], C = [];
    for (let j = 0; j <= nv; j++) { const r = [], q = []; for (let i = 0; i <= nu; i++) {
      const u = f.u0 + (f.u1 - f.u0) * i / nu, v = j / nv; let y = f.y0 - 0.05 + (H + 0.05) * v; const p = at(f, u, y), free = tall ? 1 : clamp((f.y1 - y) / 0.6), s = shift(p[0], y, p[2], f.y0);
      if (tall && j === nv) y += 0.4 + 1.8 * f3(p[0] * 0.3, 5, p[2] * 0.3);
      r.push([p[0] + s[0] * free, y, p[2] + s[1] * free]);
      const t = clamp((y - 0.2) / (tall ? 8 : 3.4)), w = f3(p[0] * 0.5, y * 1.3, p[2] * 0.5), cold = mix([0.11, 0.38, 0.66], [0.42, 0.72, 0.90], clamp(t * 1.25 + (w - 0.5) * 0.7)); q.push(mix(cold, SNOW, clamp((w - 0.62) * 6 + (j === nv ? 1 : 0) + (tall && j === nv - 1 ? 0.5 : 0))));
    } P.push(r); C.push(q); }
    sheet('ice', P, C, (i, j, p) => [f.ax === 'x' ? p[0] : p[2], p[1]], at({ ...f, p: 0 }, 0, 0, 1));
    if (tall) { const top = P[nv], bk = top.map((p, i) => { const o = at({ ...f, p: 0 }, 0, 0, -2.2); return [p[0] + o[0], p[1] + 0.5 + 0.4 * h3(i, f.p, 1), p[2] + o[2]]; }); sheet('snow', [top, bk], [top.map(() => SNOW), top.map(() => SNOW)], (i, j, p) => [p[0], p[2]], [0, 1, 0]); }
    else if (f.y1 >= 3) { // lip of snow hanging over the edge, icicles under it
      const N = Math.round((f.u1 - f.u0) / 0.25), L = []; for (const [o, y] of [[-0.12, 0.05], [0.04, 0.07], [0.13, 0.0], [0.1, -0.12], [-0.02, -0.2]]) L.push(Array.from({ length: N + 1 }, (_, i) => { const u = f.u0 + (f.u1 - f.u0) * i / N, p = at(f, u, 0), w = 0.55 + 0.9 * n3(p[0] * 1.3, 2, p[2] * 1.3); return at(f, u, f.y1 + (y < 0 ? y * w : y), o * w); }));
      if (!f.under) { sheet('snow', L, L.map(r => r.map(() => SNOW)), (i, j, p) => [f.ax === 'x' ? p[0] : p[2], j * 0.1], at({ ...f, p: 0 }, 0, 1, 1)); icicles(f, f.u0, f.u1, f.y1 - 0.12, 0.07, 0.5); }
    }
    drift(f);
  }
  function icicles(f, u0, u1, y, o, dense, len = 0.4) { for (let u = u0 + 0.1; u < u1 - 0.05; u += 0.05 + R() * 0.14) { if (n3(u * 0.8, y, f.p) < 1 - dense) continue; const p = at(f, u, y, o + (R() - 0.5) * 0.05), l = len * (0.15 + R() * R()), r = 0.012 + l * 0.045; g('icicles').add(CONE, new THREE.Matrix4().makeScale(r, l, r).setPosition(p[0], y, p[2]), [0.8, 0.93, 1]); } }
  // snow blown against the foot of a wall
  function drift(f, k = 1) {
    if (f.hall) return; const N = Math.max(2, Math.round((f.u1 - f.u0) / 0.5)), P = [[-0.3, 1], [0, 1], [0.16, 0.62], [0.36, 0.22], [0.62, -0.03]].map(([o, y]) => Array.from({ length: N + 1 }, (_, i) => { const u = f.u0 + (f.u1 - f.u0) * i / N, p = at(f, u, 0), w = (0.05 + 0.2 * n3(p[0] * 0.7, 8, p[2] * 0.7)) * k * (i % N ? 1 : 0.3); return at(f, u, f.y0 + (y < 0 ? 0 : 0.02 + w * y), o); }));
    sheet('snow', P, P.map(r => r.map(() => (f.y0 < 1 ? BLUE : SNOW))), (i, j, p) => [p[0], p[2]], [0, 1, 0]);
  }

  // ---------- modules: corrugated walls between steel posts, windows, a few doors, pipes ----------
  function facade(f) {
    const c = f.b.c, L = f.u1 - f.u0, nb = Math.max(1, Math.round(L / 3)), w = L / nb, y0 = f.y0;
    if (f.hall) { fbox('panel', f, f.u0, f.u1, y0, y0 + 0.2, 0, 0.04, DARK); lamp(f, (f.u0 + f.u1) / 2, y0 + 2.8, y0); return; }
    for (const y of [y0 + 0.08, y0 + 3.35, y0 + 6.6]) if (y < ROOF - 0.8) fbox('panel', f, f.u0, f.u1, y, y + 0.2, 0, 0.09, DARK);
    for (let i = 0; i <= nb; i++) { const u = clamp(f.u0 + i * w, f.u0 + 0.09, f.u1 - 0.09); fbox('panel', f, u - 0.09, u + 0.09, y0, ROOF, 0, 0.11, DARK, 'ny'); }
    const pipe = R() < 0.5 && L > 3; if (pipe) for (const [y, k] of [[y0 + 3.05, 1], [y0 + 2.88, 0.8]]) { fbox('rail', f, f.u0, f.u1, y - 0.045, y + 0.045, 0.1, 0.19, sh(k === 1 ? ORANGE : SLATE, 0.9)); fbox('snow', f, f.u0, f.u1, y + 0.045, y + 0.07, 0.11, 0.18, SNOW, 'ny'); }
    for (let i = 0; i < nb; i++) { const m = f.u0 + (i + 0.5) * w; if (w < 1.8) continue;
      for (let s = 0; s < 3; s++) { const y = y0 + s * 3.25; if (y + 2.6 > ROOF) break; const k = R();
        if (s === 0 && k < 0.22) { fbox('panel', f, m - 0.62, m + 0.62, y, y + 2.3, 0, 0.07, DARK, 'ny'); fbox('panel', f, m - 0.52, m + 0.52, y + 0.12, y + 2.2, 0.07, 0.1, sh(ORANGE, 0.95)); fbox('glass', f, m - 0.2, m + 0.2, y + 1.4, y + 1.8, 0.1, 0.11, W); fbox('rail', f, m + 0.32, m + 0.42, y + 1.0, y + 1.14, 0.1, 0.16, DARK); lamp(f, m, y + 2.55, y0); continue; }
        if (k < (s ? 0.72 : 0.6)) { const v0 = y + 1.25, v1 = y + 2.15, hw = Math.min(0.85, w / 2 - 0.35), lit = R() < 0.4; fbox('panel', f, m - hw - 0.09, m + hw + 0.09, v0 - 0.09, v1 + 0.09, 0, 0.08, s ? DARK : sh(WHITE, 0.9)); fbox(lit ? 'lit' : 'glass', f, m - hw, m + hw, v0, v1, 0.08, 0.09, W); fbox('panel', f, m - 0.03, m + 0.03, v0, v1, 0.09, 0.11, DARK); fbox('snow', f, m - hw - 0.09, m + hw + 0.09, v0 - 0.09, v0 - 0.04, 0.08, 0.15, SNOW, 'ny'); if (R() < 0.6) icicles(f, m - hw, m + hw, v0 - 0.09, 0.12, 0.7, 0.22); }
        else if (k < 0.8) for (let q = 0; q < 6; q++) fbox('panel', f, m - 0.55, m + 0.55, y + 1.3 + q * 0.12, y + 1.36 + q * 0.12, 0, 0.09, sh(DARK, 0.8)); // louvres
      } }
    const mid = at(f, (f.u0 + f.u1) / 2, y0, 3), near = L >= 4 && y0 > 1 && ALT.LABELS.filter(l => /Voie|rue|Base|Quai|Pont/.test(l[0])).map(l => [Math.hypot(l[1] - mid[0], l[2] - mid[2]), l[0]]).sort((a, b) => a[0] - b[0])[0];
    if (near && near[0] < 17 && !signs.some(s => s.t === near[1].toUpperCase() && Math.hypot(s.x - mid[0], s.z - mid[2]) < 9)) signs.push({ t: near[1].toUpperCase(), f, u: f.u0 + (Math.floor(nb / 2) + 0.5) * w, y: y0 + 3.68, x: mid[0], z: mid[2] });
    if (nb > 1 && L > 5) { let i = (R() * nb) | 0; if (i === Math.floor(nb / 2)) i--; const u = f.u0 + i * w + 0.16; // the middle bay has the sign
      // ladder to the roof, from above head height · heat pump
      for (const s of [0, 0.42]) fbox('rail', f, u + s - 0.02, u + s + 0.02, y0 + 2.5, ROOF + 0.5, 0.13, 0.17, YELLOW); for (let y = y0 + 2.65; y < ROOF + 0.4; y += 0.3) fbox('rail', f, u, u + 0.42, y - 0.014, y + 0.014, 0.135, 0.165, YELLOW); for (let y = y0 + 3; y < ROOF; y += 2.4) for (const s of [0, 0.42]) fbox('steel', f, u + s - 0.02, u + s + 0.02, y, y + 0.05, 0, 0.14, DARK);
      const v = f.u0 + ((i + 1) % nb) * w + 0.5; fbox('panel', f, v - 0.36, v + 0.36, y0 + 5.72, y0 + 6.3, 0.05, 0.42, WHITE); fbox('panel', f, v - 0.24, v + 0.24, y0 + 5.8, y0 + 6.22, 0.42, 0.435, DARK); fbox('snow', f, v - 0.36, v + 0.36, y0 + 6.3, y0 + 6.37, 0.05, 0.42, SNOW, 'ny'); }
    if (nb > 1) lamp(f, f.u0 + w, y0 + 2.75, y0); icicles(f, f.u0, f.u1, ROOF - 0.14, 0.1, 0.6, 0.6); drift(f);
  }
  function roofSnow(x0, x1, z0, z1, y) { // rounded blanket with a rim that hangs a little
    const nx = Math.max(3, Math.round((x1 - x0) / 0.8)), nz = Math.max(3, Math.round((z1 - z0) / 0.8)), P = [], C = [];
    for (let j = 0; j <= nz; j++) { const r = []; for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz, e = Math.min(x - x0, x1 - x, z - z0, z1 - z); r.push([x, y + (e < 0.01 ? -0.02 : 0.22 + 0.16 * f3(x * 0.5, y, z * 0.5)), z]); } P.push(r); C.push(r.map(() => SNOW)); }
    sheet('snow', P, C, (i, j, p) => [p[0], p[2]], [0, 1, 0]);
  }
  for (const b of blocks) { const { x0, x1, z0, z1 } = b;
    if (b.kind === 'module') { box('tole', x0, 0, z0, x1, ROOF - 0.14, z1, b.c, 'ny'); box('panel', x0 - 0.13, ROOF - 0.16, z0 - 0.13, x1 + 0.13, ROOF, z1 + 0.13, DARK); roofSnow(x0 - 0.17, x1 + 0.17, z0 - 0.17, z1 + 0.17, ROOF); }
    else if (b.kind !== 'tower') { const e = b.kind === 'rock' ? 1.0 : 1.9; if (x1 - x0 > 2 * e && z1 - z0 > 2 * e || b.kind === 'cliff') box('snow', x0 + (x0 <= GX0 ? 0 : e), 0, z0 + (z0 <= GZ0 ? 0 : e), x1 - (x1 >= -GX0 ? 0 : e), ROOF + 0.8, z1 - (z1 >= -GZ0 ? 0 : e), [0.72, 0.84, 0.93], 'ny'); }
  }

  // ---------- Halles: roof block, beams, strips of light ----------
  const outside = f => { const l = []; for (let u = f.u0; u < f.u1; u += CELL) { const p = at(f, u + 1, 0, 1), c = T.at(...T.cellOf(p[0], p[2])); if (c in COVERED || c === '#') continue; const e = l[l.length - 1]; if (e && e.u1 === u) e.u1 = u + CELL; else l.push({ ...f, u0: u, u1: u + CELL }); } return l; };
  for (const ch in COVERED) for (const r of rects(T.g, c => c === ch)) {
    const [x0, x1, z0, z1] = world(r), y = LEVEL[ch] + CEIL, c = x0 < 0 ? ORANGE : SLATE; addSolid(B3(x0, y, z0, x1, ROOF, z1), 'metal', { navH: 0 });
    box('tole', x0, y, z0, x1, ROOF - 0.14, z1, c, 'ny'); box('ceiling', x0, y - 0.01, z0, x1, y, z1, W, 'py'); box('panel', x0 - 0.13, ROOF - 0.16, z0 - 0.13, x1 + 0.13, ROOF, z1 + 0.13, DARK); box('panel', x0 - 0.16, y + 0.002, z0 - 0.16, x1 + 0.16, y + 0.24, z1 + 0.16, DARK); roofSnow(x0 - 0.17, x1 + 0.17, z0 - 0.17, z1 + 0.17, ROOF);
    for (const f of [{ ax: 'x', p: z0, d: -1, u0: x0, u1: x1 }, { ax: 'x', p: z1, d: 1, u0: x0, u1: x1 }, { ax: 'z', p: x0, d: -1, u0: z0, u1: z1 }, { ax: 'z', p: x1, d: 1, u0: z0, u1: z1 }].flatMap(outside)) { const nb = Math.max(1, Math.round((f.u1 - f.u0) / 3)), w = (f.u1 - f.u0) / nb; for (let i = 0; i <= nb; i++) { const u = clamp(f.u0 + i * w, f.u0 + 0.09, f.u1 - 0.09); fbox('panel', f, u - 0.09, u + 0.09, y, ROOF, 0, 0.11, DARK); } for (let i = 0; i < nb; i++) { const m = f.u0 + (i + 0.5) * w; fbox('panel', f, m - 0.9, m + 0.9, y + 1.3, y + 2.4, 0, 0.07, DARK); fbox(R() < 0.5 ? 'lit' : 'glass', f, m - 0.8, m + 0.8, y + 1.4, y + 2.3, 0.07, 0.08, W); } icicles(f, f.u0, f.u1, y - 0.06, 0.13, 0.6, 0.35); }
    for (let x = x0 + 2; x < x1; x += 2) box('steel', x - 0.1, y - 0.24, z0, x + 0.1, y, z1, sh(DARK, 1.2), 'py');
    for (let x = x0 + 3; x < x1 - 1; x += 5) for (const z of [z0 + 3.5, z1 - 3.5]) { bulbs.box(x - 0.08, y - 0.2, z - 0.7, x + 0.08, y - 0.12, z + 0.7, W); lights.push({ x, y: y - 0.35, z, floor: LEVEL[ch] }); }
  }

  // ---------- ground ----------
  // snow with soft waves on the open floors, plates in the Halles, grating on the decks
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const c = T.at(i, j); if (!(c in LEVEL)) continue; const x = GX0 + i * CELL, z = GZ0 + j * CELL, y = LEVEL[c], deck = deckCell(i, j);
    if (c in COVERED) { g('panel').quad([x, y, z + 2], [x + 2, y, z + 2], [x + 2, y, z], [x, y, z], [0, 1, 0], [x / 2, -(z + 2) / 2, (x + 2) / 2, -z / 2], [0.36, 0.42, 0.48]); continue; }
    if (deck) { g('grate').quad([x, y, z + 2], [x + 2, y, z + 2], [x + 2, y, z], [x, y, z], [0, 1, 0], [x / 2, -(z + 2) / 2, (x + 2) / 2, -z / 2], [1.1, 1.13, 1.17]); }
    for (const y1 of deck ? [0, y] : [y]) { const onDeck = deck && y1 > 0, P = [], C = [], hallNear = (px, pz) => [[0.1, 0], [-0.1, 0], [0, 0.1], [0, -0.1]].some(([a, b]) => { const q = T.at(...T.cellOf(px + a, pz + b)); return !(q in LEVEL) || LEVEL[q] !== y1 && !T.deckAt(px + a, pz + b) || q in COVERED; });
    // on a deck the snow only shows where it lies thickest
    for (let b = 0; b <= 4; b++) { const r = [], q = []; for (let a = 0; a <= 4; a++) { const px = x + a / 2, pz = z + b / 2, h = f3(px * 0.35, y1, pz * 0.35), e = (a % 4 === 0 || b % 4 === 0) && hallNear(px, pz) ? 0 : 1; r.push([px, y1 + (onDeck ? (f3(px * 0.55 + 9, 4, pz * 0.55) - 0.56) * 0.22 : 0.005 + e * 0.07 * h), pz]); const s = 0.94 + 0.08 * h; q.push(sh(y1 < 1 ? BLUE : SNOW, s)); } P.push(r); C.push(q); }
    sheet('snow', P, C, (a, b, p) => [p[0], p[2]], [0, 1, 0]); }
  }

  // ---------- bridges: edge beams, truss, cross beams, icicles ----------
  for (const [x0, x1, z0, z1] of ALT.BRIDGES) {
    const y = 3 - DECK; for (let x = x0 + 1; x < x1; x += 2) box('steel', x - 0.09, y - 0.02, z0, x + 0.09, y + 0.26, z1, sh(DARK, 1.3), 'py'); box('steel', x0, y + 0.26, z0, x1, 2.99, z1, DARK, 'py');
    for (const f of [{ ax: 'x', p: z0, d: -1 }, { ax: 'x', p: z1, d: 1 }]) {
      fbox('panel', f, x0, x1, y - 0.06, 3.0, -0.12, 0.03, sh(DARK, 1.15)); fbox('steel', f, x0 + 0.6, x1 - 0.6, 2.02, 2.1, -0.09, -0.01, DARK);
      const N = Math.round((x1 - x0) / 1.5), w = (x1 - x0) / N; for (let i = 0; i < N; i++) { const a = x0 + i * w; bar('steel', at(f, a, i % 2 ? 2.06 : 2.62, -0.05), at(f, a + w, i % 2 ? 2.62 : 2.06, -0.05), 0.035, DARK); if (i) fbox('steel', f, a - 0.03, a + 0.03, 2.06, 2.62, -0.08, -0.02, DARK); }
      icicles(f, x0, x1, y - 0.06, -0.03, 0.85, 0.5);
    }
  }

  // ---------- control tower: ice up to the deck, painted plates, glazed room, radome and mast ----------
  {
    const S = (m, e, y0, y1, c, skip = 'ny py') => box(m, -2 - e, y0, -2 - e, 2 + e, y1, 2 + e, c, skip), F = [{ ax: 'x', p: 2, d: 1 }, { ax: 'x', p: -2, d: -1 }, { ax: 'z', p: 2, d: 1 }, { ax: 'z', p: -2, d: -1 }];
    S('ice', -0.3, 0, 2.7, [0.2, 0.5, 0.74]); S('panel', 0, 2.65, 5.7, ORANGE); S('panel', 0.05, 2.9, 3.22, DARK, 'ny'); S('panel', 0, 5.7, 9.6, WHITE); S('panel', 0.07, 5.6, 5.8, DARK, ''); S('panel', 0.16, 9.5, 10.3, ORANGE, '');
    for (const f of F) { for (const u of [-1.2, -0.4, 0.4, 1.2]) fbox('panel', f, u - 0.05, u + 0.05, 6.1, 9.2, 0, 0.04, DARK); for (const u of [-1.93, 1.93]) fbox('panel', f, u - 0.07, u + 0.07, 3.2, 9.5, 0, 0.05, sh(DARK, 1.2));
      fbox('panel', f, -0.75, 0.75, 5.0, 5.22, 0, 0.12, DARK); lamp(f, 0, 4.98, 3); }
    fbox('panel', F[0], -1.6, -0.5, 3.2, 5.3, 0, 0.06, DARK, 'ny'); fbox('panel', F[0], -1.5, -0.6, 3.3, 5.2, 0.06, 0.09, WHITE); fbox('panel', F[1], 0.5, 1.6, 3.2, 5.3, 0, 0.06, DARK, 'ny'); fbox('panel', F[1], 0.6, 1.5, 3.3, 5.2, 0.06, 0.09, WHITE);
    // gallery and glazed room
    S('grate', 1.3, 10.3, 10.42, W, ''); S('panel', 1.32, 10.2, 10.3, DARK, ''); S('panel', 0.5, 10.42, 11.2, WHITE); S('lit', 0.42, 11.2, 12.7, [0.75, 0.8, 0.85]); S('panel', 0.55, 12.7, 13.1, ORANGE); S('panel', 0.95, 13.1, 13.3, DARK, ''); roofSnow(-2.97, 2.97, -2.97, 2.97, 13.3);
    for (const f of F.map(q => ({ ...q, p: q.d * 2.5 }))) for (const u of [-2.45, -1.25, 0, 1.25, 2.45]) fbox('panel', f, u - 0.05, u + 0.05, 11.2, 12.7, -0.08, 0.03, DARK);
    for (const f of F.map(q => ({ ...q, p: q.d * 3.25 }))) { for (const y of [10.9, 11.4]) fbox('rail', f, -3.25, 3.25, y - 0.025, y + 0.025, -0.025, 0.025, ORANGE); for (const u of [-3.25, -1.6, 0, 1.6, 3.25]) fbox('rail', f, u - 0.03, u + 0.03, 10.4, 11.42, -0.03, 0.03, ORANGE); icicles(f, -3.2, 3.2, 10.2, 0.02, 0.8, 0.7); }
    const ball = new THREE.IcosahedronGeometry(1.35, 3); g('panel').add(ball, new THREE.Matrix4().makeTranslation(-0.9, 14.5, -0.9), [0.95, 0.97, 1]); g('panel').add(new THREE.CylinderGeometry(0.9, 1.1, 0.5, 14), new THREE.Matrix4().makeTranslation(-0.9, 13.6, -0.9), DARK);
    for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [0, 0.2]]) bar('rail', [1.4 + a, 13.3, 1.4 + b], [1.4, 21, 1.4], 0.03, RED); for (let y = 14; y < 20.5; y += 0.8) bar('rail', [1.4 - 0.15, y, 1.4], [1.4 + 0.15, y + 0.4, 1.4], 0.015, WHITE);
    (G.beacon = new Geo(1)).box(1.3, 21, 1.3, 1.5, 21.25, 1.5, W);
  }

  // lattice masts on the roofs of a few modules (nobody goes up there)
  for (const b of blocks.filter(q => q.kind === 'module' && q.x1 - q.x0 >= 4 && q.z1 - q.z0 >= 4).filter((_, i) => i % 3 === 0)) {
    const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, H = 7 + R() * 5, w = 0.22, c = [[-w, -w], [w, -w], [w, w], [-w, w]];
    for (let i = 0; i < 4; i++) { bar('rail', [x + c[i][0], ROOF, z + c[i][1]], [x + c[i][0] * 0.5, ROOF + H, z + c[i][1] * 0.5], 0.022, i % 2 ? WHITE : RED); const n = c[(i + 1) % 4]; for (let y = 0; y < H - 0.6; y += 1.2) { const k = 1 - 0.5 * y / H, k2 = 1 - 0.5 * (y + 1.2) / H; bar('rail', [x + c[i][0] * k, ROOF + y, z + c[i][1] * k], [x + n[0] * k2, ROOF + y + 1.2, z + n[1] * k2], 0.012, SLATE); } }
    G.beacon.box(x - 0.09, ROOF + H, z - 0.09, x + 0.09, ROOF + H + 0.2, z + 0.09, W);
  }

  // ---------- covers ----------
  const hallAt = (x, z) => T.at(...T.cellOf(x, z)) in COVERED;
  function container(x0, y, z0, x1, z1, h, c, snow) {
    const e = 0.05, H = h - 0.14, ax = x1 - x0 >= z1 - z0; box('tole', x0 + e, y + 0.06, z0 + e, x1 - e, y + H, z1 - e, c, 'ny'); box('steel', x0 + e, y, z0 + e, x1 - e, y + 0.1, z1 - e, DARK);
    for (const X of [x0, x1 - 0.12]) for (const Z of [z0, z1 - 0.12]) box('panel', X, y, Z, X + 0.12, y + H, Z + 0.12, sh(c, 0.75), 'ny'); for (const Y of [y + 0.02, y + H - 0.13]) { for (const Z of [z0, z1 - 0.1]) box('panel', x0, Y, Z, x1, Y + 0.13, Z + 0.1, sh(c, 0.75)); for (const X of [x0, x1 - 0.1]) box('panel', X, Y, z0, X + 0.1, Y + 0.13, z1, sh(c, 0.75)); }
    const f = ax ? { ax: 'z', p: x1, d: 1 } : { ax: 'x', p: z1, d: 1 }, a = ax ? z0 : x0, b = ax ? z1 : x1, m = (a + b) / 2; fbox('panel', f, a + 0.12, b - 0.12, y + 0.14, y + H - 0.12, -0.05, -0.015, sh(c, 0.95)); fbox('steel', f, m - 0.012, m + 0.012, y + 0.14, y + H - 0.12, -0.02, -0.008, DARK); for (const u of [m - 0.42, m - 0.16, m + 0.16, m + 0.42]) if (u > a + 0.15 && u < b - 0.15) fbox('rail', f, u - 0.02, u + 0.02, y + 0.16, y + H - 0.14, -0.015, 0.015, sh(WHITE, 0.6));
    box('panel', x0 + 0.02, y + H - 0.03, z0 + 0.02, x1 - 0.02, y + H, z1 - 0.02, sh(c, 0.8)); cap(x0, x1, z0, z1, y + H, snow);
  }
  function cap(x0, x1, z0, z1, y, snow) { if (!snow) { box('panel', x0, y, z0, x1, y + 0.13, z1, DARK, 'ny'); return; } const N = 6, P = [], C = []; for (let j = 0; j <= N; j++) { const r = []; for (let i = 0; i <= N; i++) { const s = t => (t === 0 ? 0 : t === N ? 1 : 0.07 + 0.86 * (t - 1) / (N - 2)), u = s(i), v = s(j), x = x0 + 0.01 + (x1 - x0 - 0.02) * u, z = z0 + 0.01 + (z1 - z0 - 0.02) * v, e = i % N && j % N; r.push([x, y + (e ? 0.11 + 0.05 * n3(x * 1.4, y, z * 1.4) : -0.02), z]); } P.push(r); C.push(r.map(() => SNOW)); } sheet('snow', P, C, (i, j, p) => [p[0], p[2]], [0, 1, 0]); }
  function cases(x0, y, z0, x1, z1, h, snow) { // plastic transport cases side by side, strapped
    const ax = x1 - x0 >= z1 - z0, L = ax ? x1 - x0 : z1 - z0, k = Math.max(1, Math.round(L / 1.2)), H = h - 0.12; for (let i = 0; i < k; i++) { const a = i * L / k + 0.02, b = (i + 1) * L / k - 0.02, c = CASES[(R() * 4) | 0], q = (o, y0, y1, m, cc, u0 = a, u1 = b) => (ax ? box(m, x0 + u0 + o, y0, z0 + o, x0 + u1 - o, y1, z1 - o, cc) : box(m, x0 + o, y0, z0 + u0 + o, x1 - o, y1, z0 + u1 - o, cc));
      q(0.05, y + 0.04, y + H, 'panel', c); for (const v of [0.12, H * 0.62]) q(0, y + v, y + v + 0.09, 'panel', sh(c, 0.6)); q(0.02, y, y + 0.06, 'steel', DARK); q(0.03, y + H - 0.06, y + H, 'panel', sh(c, 0.8)); q(0.02, y + 0.05, y + H + 0.01, 'steel', DARK, (a + b) / 2 - 0.05, (a + b) / 2 + 0.05); }
    cap(x0 + 0.02, x1 - 0.02, z0 + 0.02, z1 - 0.02, y + H, snow);
  }
  const kit = createKit(g, TILE, { ORANGE, WHITE, SLATE, YELLOW, DARK, NAVY, RED, SNOW }), half = ALT.COVERS.length / 2;
  ALT.COVERS.forEach(([x0, x1, z0, z1, h, y, kind], i) => {
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, deck = T.deckAt(mx, mz), below = deck && y === 0, snow = !below && !hallAt(mx, mz); // below a deck: the bots' ground grid is the deck (bots/index.js looks at the boxes themselves there)
    addSolid(B3(x0, y, z0, x1, y + h, z1), 'metal', { noNav: below });
    if (kit.has(kind)) kit.cover(kind, x0, x1, z0, z1, y, h, snow, i >= half);
    else if (kind === 'container') container(x0, y, z0, x1, z1, h, BOXES[(i % half) % BOXES.length], snow);
    else if (kind === 'stack') { const m = h / 2; cases(x0, y, z0, x1, z1, m, false); cases(x0, y + m, z0, x1, z1, m, snow); } else cases(x0, y, z0, x1, z1, h, snow);
    if (snow && !deck) for (const f of [{ ax: 'x', p: z0, d: -1, u0: x0, u1: x1 }, { ax: 'x', p: z1, d: 1, u0: x0, u1: x1 }, { ax: 'z', p: x0, d: -1, u0: z0, u1: z1 }, { ax: 'z', p: x1, d: 1, u0: z0, u1: z1 }]) drift({ ...f, y0: y }, 0.7);
  });

  // ---------- roofs: chimneys, dishes, cables from one building to the next ----------
  const dish = (t, r) => { const p = []; for (let i = 0; i <= 5; i++) p.push(new THREE.Vector2(r * i / 5 + 1e-4, 0.3 * r * (i / 5) ** 2)); for (let i = 5; i >= 0; i--) p.push(new THREE.Vector2(r * i / 5 + 1e-4, 0.3 * r * (i / 5) ** 2 - 0.05)); t.g('panel').add(new THREE.LatheGeometry(p.reverse(), 20), new THREE.Matrix4(), WHITE); t.tube('rail', [0, 0, 0], [0, 0.62 * r, 0], 0.02, DARK, 6); t.box('panel', -0.07, 0.58 * r, -0.07, 0.07, 0.58 * r + 0.14, 0.07, ORANGE); };
  const modules = blocks.filter(b => b.kind === 'module');
  modules.forEach((b, i) => { const w = b.x1 - b.x0, d = b.z1 - b.z0; if (w < 3 || d < 3) return;
    const X = b.x0 + 0.9 + R() * (w - 1.8), Z = R() < 0.5 ? b.z0 + 0.9 : b.z1 - 0.9; box('steel', X - 0.22, ROOF, Z - 0.22, X + 0.22, ROOF + 0.5, Z + 0.22, SLATE); const t = kit.parts(); t.tube('rail', [X, ROOF + 0.4, Z], [X, ROOF + 1.7, Z], 0.13, SLATE, 10); t.tube('panel', [X, ROOF + 1.75, Z], [X, ROOF + 1.9, Z], 0.24, DARK, 10, 0.06);
    if (i % 2) { const x = clamp(b.x0 + w * R(), b.x0 + 1.3, b.x1 - 1.3), z = Z > (b.z0 + b.z1) / 2 ? b.z0 + 1.2 : b.z1 - 1.2, q = kit.parts(); dish(q, 1.05); t.tube('rail', [x, ROOF, z], [x, ROOF + 1.5, z], 0.07, SLATE, 8); kit.put(q.G, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.95, i * 1.3, 0, 'YXZ')).setPosition(x, ROOF + 1.55, z)); }
    kit.put(t.G, new THREE.Matrix4()); });
  { const seen = new Set(); let n = 0; for (const a of modules) for (const b of modules) { if (a === b || n >= 16) continue; for (const ax of ['x', 'z']) { const o = ax === 'x' ? 'z' : 'x', gap = b[ax + '0'] - a[ax + '1'], lo = Math.max(a[o + '0'], b[o + '0']) + 0.6, hi = Math.min(a[o + '1'], b[o + '1']) - 0.6; if (gap < 5 || gap > 17 || hi < lo || seen.has(ax + a[ax + '1'] + '|' + Math.round(lo / 6))) continue; seen.add(ax + a[ax + '1'] + '|' + Math.round(lo / 6)); n++;
      for (const [u, sag] of [[lo, 0.9], [Math.min(hi, lo + 0.35), 1.15]]) { let q = null; for (let k = 0; k <= 10; k++) { const f = k / 10, v = a[ax + '1'] + gap * f, y = ROOF - 0.45 - sag * 4 * f * (1 - f), p = ax === 'x' ? [v, y, u] : [u, y, v]; if (q) bar('cables', q, p, 0.014, W); q = p; } } } } }

  // ---------- Halles: equipment on the walls (22 cm deep at most), ducts under the ceiling ----------
  for (const w of ALT.WALLS) { const hall = [[-32, -11], [32, 11]].find(([x, z]) => Math.abs(x - (w.ax === 'x' ? (w.a + w.b) / 2 : w.p)) < 9 && Math.abs(z - (w.ax === 'x' ? w.p : (w.a + w.b) / 2)) < 9); if (!hall) continue; const c = w.ax === 'x' ? hall[1] : hall[0], d = Math.sign(c - w.p), f = { ax: w.ax, p: w.p + d * 0.15, d }, gaps = [...w.open].sort((a, b) => a[0] - b[0]); let u = w.a + 0.5; let k = 0;
    for (const [s, e] of [...gaps, [w.b - 0.3, 0]]) { for (; u + 1.15 < s - 0.25; u += 1.45, k++) hallItem(f, u, w.y, k); u = e + 0.35; } }
  function hallItem(f, u, y, k) { const kind = (k + Math.abs(Math.round(f.p))) % 4;
    if (kind === 0) { for (const s of [0, 0.56]) { fbox('panel', f, u + s, u + s + 0.54, y + 0.06, y + 1.95, 0, 0.2, k % 2 ? SLATE : sh(ORANGE, 0.9)); for (let q = 0; q < 3; q++) fbox('steel', f, u + s + 0.14, u + s + 0.4, y + 1.6 + q * 0.07, y + 1.62 + q * 0.07, 0.2, 0.21, DARK); fbox('rail', f, u + s + 0.44, u + s + 0.47, y + 0.95, y + 1.15, 0.2, 0.225, DARK); } } // lockers
    else if (kind === 1) { fbox('panel', f, u, u + 1.05, y + 1.05, y + 1.8, 0, 0.12, DARK); fbox('lit', f, u + 0.06, u + 0.62, y + 1.12, y + 1.73, 0.12, 0.125, [0.55, 0.8, 1]); for (let q = 0; q < 6; q++) fbox('panel', f, u + 0.7 + (q % 3) * 0.1, u + 0.76 + (q % 3) * 0.1, y + 1.3 + (q >> 1) * 0.12, y + 1.35 + (q >> 1) * 0.12, 0.12, 0.14, [ORANGE, YELLOW, WHITE][q % 3]); fbox('rail', f, u + 0.5, u + 0.54, y + 1.8, y + 3.4, 0, 0.05, DARK); } // control panel
    else if (kind === 2) { fbox('panel', f, u + 0.1, u + 1.0, y + 0.8, y + 1.7, 0, 0.02, sh(WHITE, 0.95)); const t = kit.parts(), a = at(f, u + 0.35, y + 0.92, 0.12), b = at(f, u + 0.35, y + 1.42, 0.12); t.tube('panel', a, b, 0.085, RED, 12); t.tube('rail', b, [b[0], b[1] + 0.1, b[2]], 0.03, DARK, 8); kit.put(t.G, new THREE.Matrix4()); fbox('panel', f, u + 0.55, u + 0.92, y + 1.1, y + 1.45, 0.02, 0.14, WHITE); fbox('panel', f, u + 0.7, u + 0.77, y + 1.17, y + 1.38, 0.14, 0.145, RED); fbox('panel', f, u + 0.63, u + 0.84, y + 1.24, y + 1.31, 0.14, 0.145, RED); } // extinguisher, first aid
    else { for (const h of [1.15, 1.75]) { fbox('steel', f, u, u + 1.05, y + h, y + h + 0.03, 0, 0.2, DARK); for (let q = 0; q < 4; q++) { const s = u + 0.04 + q * 0.26; fbox('panel', f, s, s + 0.2, y + h + 0.03, y + h + 0.2 + 0.1 * ((q * 3 + k) % 3), 0.02, 0.18, CASES[(q + k + (h > 1.5 ? 1 : 0)) % 4]); } } } } // shelves
  for (const [x0, x1, z] of [[-40, -24, -7.2], [24, 40, 7.2]]) { const t = kit.parts(), y = 3 + CEIL - 0.52; t.tube('tole', [x0 + 0.2, y, z], [x1 - 0.2, y, z], 0.24, [0.8, 0.84, 0.88], 14); for (let x = x0 + 1; x < x1; x += 2.5) { t.tube('panel', [x, y, z], [x + 0.08, y, z], 0.265, SLATE, 14); t.box('steel', x + 0.02, y + 0.2, z - 0.02, x + 0.06, y + 0.52, z + 0.02, DARK); } kit.put(t.G, new THREE.Matrix4()); box('steel', x0 + 0.2, y + 0.1, z + 0.7, x1 - 0.2, y + 0.16, z + 1.05, DARK); }

  // ---------- signs: names of the places on the buildings, one sheet of text ----------
  const names = ['STATION POLAIRE', 'HALLE OUEST', 'HALLE EST', ...new Set(signs.map(s => s.t))], sign = (t, f, u, y, w, h) => { const i = names.indexOf(t), a = at(f, u - w / 2 * (f.ax === 'x' ? f.d : -f.d), y, 0.125), b = at(f, u + w / 2 * (f.ax === 'x' ? f.d : -f.d), y, 0.125), n = at({ ...f, p: 0 }, 0, 0, 1), v = 1 - (i + 1) / 16; fbox('panel', f, u - w / 2 - 0.05, u + w / 2 + 0.05, y - 0.05, y + h + 0.05, 0, 0.12, DARK); g('signs').quad(a, b, [b[0], y + h, b[2]], [a[0], y + h, a[2]], n, [0, v, 1, v + 1 / 16], W); };
  for (const s of signs) sign(s.t, s.f, s.u, s.y, 2.6, 0.46);
  for (const w of ALT.WALLS) for (const [a, b, k] of w.open) if (k === 'gate') { const s = Math.sign(w.p - (w.a < 0 ? -11 : 11)); sign(w.a < 0 ? 'HALLE OUEST' : 'HALLE EST', { ax: w.ax, p: w.p + s * 0.17, d: s }, (a + b) / 2, w.y + CEIL + 0.45, 3.2, 0.56); }
  for (const f of [{ ax: 'x', p: 2.16, d: 1 }, { ax: 'x', p: -2.16, d: -1 }, { ax: 'z', p: 2.16, d: 1 }, { ax: 'z', p: -2.16, d: -1 }]) sign('STATION POLAIRE', f, 0, 9.62, 3.4, 0.56);

  // ---------- mountains ----------
  { const NA = 220, NR = 14, P = [], C = [], base = 105; for (let j = 0; j <= NR; j++) { const r = [], q = []; for (let i = 0; i <= NA; i++) { const a = (i % NA) / NA * Math.PI * 2, d = base + j * 15, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d, rg = 1 - Math.abs(f3(x * 0.022, 1, z * 0.022) * 2 - 1), h = j === 0 ? -6 : Math.pow(rg, 2.2) * (16 + j * 7) + 12 * f3(x * 0.07, 3, z * 0.07); r.push([x, h - 5, z]); const rock = clamp((f3(x * 0.05, h * 0.09, z * 0.05) - 0.55) * 6); q.push(mix([0.80, 0.87, 0.95], [0.36, 0.46, 0.58], rock)); } P.push(r); C.push(q); }
    sheet('far', P, C, (i, j) => [i, j], [0, 1, 0]); }

  function lamp(f, u, y, floor) { const p = at(f, u, y, 0.5); if (lights.some(l => Math.hypot(l.x - p[0], l.z - p[2]) < 7 && Math.abs(l.y - y) < 2)) return; lights.push({ x: p[0], y, z: p[2], floor }); fbox('panel', f, u - 0.36, u + 0.36, y, y + 0.1, 0, 0.17, DARK); const a = at(f, u - 0.3, y - 0.05, 0.04), b = at(f, u + 0.3, y, 0.14); bulbs.box(Math.min(a[0], b[0]), y - 0.05, Math.min(a[2], b[2]), Math.max(a[0], b[0]), y, Math.max(a[2], b[2]), W); }
  for (const [x0, , z0, z1] of ALT.BRIDGES) for (const s of [1, -1]) { const f = { ax: 'z', p: x0 * s, d: Math.sign(-x0 * s) }; fbox('steel', f, (z0 + z1) / 2 - 0.4, (z0 + z1) / 2 + 0.4, 2.2, 2.45, -0.1, 0.2, DARK); lamp({ ...f, p: f.p + f.d * 0.2 }, (z0 + z1) / 2, 2.2, 0); } // under the decks

  // plain stand-ins until the scans are in
  const PLAIN = { rubber: { color: 0x191b1e, roughness: 0.9 }, steel: { roughness: 0.5, metalness: 0.5 }, rail: { roughness: 0.42, metalness: 0.15 }, signs: { map: signSheet(names), roughness: 0.6 }, cables: { color: 0x14181d, roughness: 0.7 }, ceiling: { color: 0xb4bec8, roughness: 0.8, emissive: 0x8fa0b4, emissiveIntensity: 0.16 }, glass: { color: 0x1c2a36, roughness: 0.08, metalness: 0.5 }, lit: { color: 0x3b3428, emissive: 0xffd9a0, emissiveIntensity: 0.75, roughness: 0.3 }, far: { roughness: 1 }, icicles: { roughness: 0.12, transparent: true, opacity: 0.72 }, beacon: { color: 0x400000, emissive: 0xff2010, emissiveIntensity: 4 } };
  const meshes = [], bare = {};
  for (const k in G) { const m0 = new THREE.MeshStandardMaterial({ vertexColors: k !== 'beacon', roughness: 0.85, ...(PLAIN[k] || {}) }); m0.name = 'polar_' + k; if (SCANS.includes(k)) bare[k] = m0; const m = G[k].mesh(m0, { cast: !['far', 'signs', 'cables', 'icicles', 'lit', 'glass', 'beacon'].includes(k), receive: k !== 'far' }); m.name = 'map_' + k; m.userData.static = true; meshes.push(m); }
  return { meshes, bare, bulbs, lights, hazeSky: haze, snowfall: true };
}

// one line of text per sign, 16 lines
function signSheet(names) { const c = document.createElement('canvas'); c.width = 1024; c.height = 2560; const x = c.getContext('2d'); x.fillStyle = '#e8e9e6'; x.fillRect(0, 0, 1024, 2560); x.textAlign = 'center'; x.textBaseline = 'middle';
  names.forEach((t, i) => { const y = i * 160; x.fillStyle = '#c84a18'; x.fillRect(0, y, 1024, 160); x.fillStyle = '#f0f1ee'; x.fillRect(10, y + 10, 1004, 140); x.fillStyle = '#c84a18'; x.fillRect(10, y + 10, 70, 140); x.fillRect(944, y + 10, 70, 140); x.fillStyle = '#1d2731'; x.font = 'bold 104px "Arial Narrow", Arial, sans-serif'; x.fillText(t, 512, y + 86, 820); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

// pale band over the horizon, the colour of the fog: night and weather take it along
const haze = fog => { const m = new THREE.Mesh(new THREE.SphereGeometry(420, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { c: { value: fog.color } },
  vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 v; uniform vec3 c; void main(){ float h = max(normalize(v).y, 0.0); gl_FragColor = vec4(c, 0.12 + 0.75 * exp(-h * 3.2));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.name = 'haze_sky'; m.renderOrder = -5; return m; };
