// Street-level detail of the photoreal Citadelle (HD map only): what a town that has just been fought over looks like.
//  - ground mask (distance to the nearest wall + local floor height), read by the ground / wall shaders (hdmap.js
//    surfaceFX): sand drifted against the walls and in the joints, contact darkening, dirt splashed at the wall feet;
//  - loose debris: stone chips, bricks, tile shards, splinters, paper, cartridge cases, dry weeds in the joints, soil and
//    plants in the planters. Real geometry merged per 20 m tile (1 draw call each), hidden beyond VIEW m, no shadow pass;
//  - battle damage and street life on the walls and the paving: shell craters, bullet bursts, soot, cracks, torn posters,
//    streaks, graffiti (atlas: scripts/gfx/detail/atlas.py, positions: detail.json by scripts/gfx/detail/place.cjs, which
//    ray-casts the real façades so that nothing overlaps a window). 1 instanced draw call.
// None of it has colliders: everything is ankle-high or flat. Seeded: the same town every time.
import { PHONE, LITE } from '../core/device.js';
import * as THREE from 'three';

const TILE = 20, VIEW = 42, RES = 0.25, REACH = 3; // debris tile (m), draw distance (m), mask texel (m), wall distance range (m)
const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/world/map/';
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- ground mask: R = distance to the nearest wall (0..REACH m), G = local floor height / 16 m ----------
export function buildGroundMask({ bounds, colliders, floorAt }) {
  const x0 = bounds.minX, z0 = bounds.minZ, W = Math.round((bounds.maxX - x0) / RES), H = Math.round((bounds.maxZ - z0) / RES);
  const fl = new Float32Array(W * H), d = new Float32Array(W * H).fill(99);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) fl[j * W + i] = floorAt(x0 + (i + 0.5) * RES, z0 + (j + 0.5) * RES) ?? -1;
  for (const { box: b } of colliders) { // colliders of the nav: heights above the local floor
    if (b.max.y < 0.9) continue; // low props do not gather sand like a wall does
    const i0 = Math.max(0, Math.floor((b.min.x - x0) / RES)), i1 = Math.min(W, Math.ceil((b.max.x - x0) / RES)), j0 = Math.max(0, Math.floor((b.min.z - z0) / RES)), j1 = Math.min(H, Math.ceil((b.max.z - z0) / RES));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) d[j * W + i] = 0;
  }
  for (let k = 0; k < W * H; k++) if (fl[k] < 0) d[k] = 0;
  for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { // foot of a terrace wall
    const k = j * W + i, f = fl[k]; if (f < 0) continue;
    if (Math.max(fl[k - 1], fl[k + 1], fl[k - W], fl[k + W]) > f + 0.6) d[k] = Math.min(d[k], RES * 0.5);
  }
  // two-pass chamfer distance (metres); walls of another level do not count twice, the step above already did
  const a = RES, b = RES * 1.414;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; let v = d[k];
    if (i) v = Math.min(v, d[k - 1] + a); if (j) { v = Math.min(v, d[k - W] + a); if (i) v = Math.min(v, d[k - W - 1] + b); if (i < W - 1) v = Math.min(v, d[k - W + 1] + b); } d[k] = v; }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; let v = d[k];
    if (i < W - 1) v = Math.min(v, d[k + 1] + a); if (j < H - 1) { v = Math.min(v, d[k + W] + a); if (i < W - 1) v = Math.min(v, d[k + W + 1] + b); if (i) v = Math.min(v, d[k + W - 1] + b); } d[k] = v; }
  const px = new Uint8Array(W * H * 2);
  for (let k = 0; k < W * H; k++) { px[k * 2] = Math.min(255, d[k] / REACH * 255); px[k * 2 + 1] = Math.max(0, fl[k]) / 16 * 255; }
  const t = new THREE.DataTexture(px, W, H, THREE.RGFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
  const at = (x, z) => { const i = Math.floor((x - x0) / RES), j = Math.floor((z - z0) / RES); return i < 0 || j < 0 || i >= W || j >= H ? 0 : d[j * W + i]; };
  return { texture: t, rect: new THREE.Vector4(x0, z0, W * RES, H * RES), at };
}

// ---------- debris ----------
class Soup { // merged triangles of one tile: flat-shaded, vertex colours (linear)
  constructor() { this.p = []; this.n = []; this.c = []; }
  tri(a, b, c, col, nrm) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (nrm) [nx, ny, nz] = nrm;
    for (const v of [a, b, c]) { this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n8 = new Int8Array(this.n.length), c8 = new Uint8Array(this.c.length);
    for (let i = 0; i < n8.length; i++) { n8[i] = Math.round(this.n[i] * 127); c8[i] = Math.min(255, Math.round(this.c[i] * 255)); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true)); g.setAttribute('color', new THREE.BufferAttribute(c8, 3, true));
    g.computeBoundingSphere(); return g;
  }
}
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const PAL = {
  town: [0xb7a88c, 0xa39479, 0xc6b698, 0x8d8371, 0x9a8468].map(lin), port: [0x8a8780, 0x75726c, 0xa09c92, 0x615e59].map(lin),
  brick: [0x80604e, 0x6e5042, 0x8f7360].map(lin), tile: [0xa8623f, 0xb8714a, 0x8e5236].map(lin), wood: [0x6b543c, 0x84694b, 0x54432f].map(lin),
  paper: [0xd8d2c2, 0xc9c0aa, 0xe2ddd0].map(lin), brass: [0xb08a3c].map(lin), weed: [0x6f7440, 0x8a8450, 0x5c6a38, 0xa0935c].map(lin), soil: [0x4a3a2a].map(lin),
};

function makePieces(r) {
  const pick = a => a[Math.floor(r() * a.length)], sh = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const O = new THREE.OctahedronGeometry(1, 0).toNonIndexed().attributes.position, ICO = new THREE.IcosahedronGeometry(1, 0).toNonIndexed().attributes.position;
  const rot = (e) => { const m = new THREE.Matrix4().makeRotationFromEuler(e); return (x, y, z, X, Y, Z) => { const v = new THREE.Vector3(x, y, z).applyMatrix4(m); return [v.x + X, v.y + Y, v.z + Z]; }; };
  const solid = (S, P, x, y, z, sx, sy, sz, col, jit) => { // jittered convex lump resting on the ground
    const seen = new Map(), T = rot(new THREE.Euler((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5)), vs = [];
    for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(2) + P.getY(i).toFixed(2) + P.getZ(i).toFixed(2); let j = seen.get(k); if (!j) seen.set(k, j = [1 + (r() - 0.5) * jit, 1 + (r() - 0.5) * jit, 1 + (r() - 0.5) * jit]);
      vs.push(T(P.getX(i) * sx * j[0], P.getY(i) * sy * j[1], P.getZ(i) * sz * j[2], x, y + sy * 0.55, z)); }
    for (let i = 0; i < vs.length; i += 3) S.tri(vs[i], vs[i + 1], vs[i + 2], sh(col, 0.85 + r() * 0.3));
  };
  const box = (S, x, y, z, w, h, l, col, tilt = 0.12, jit = 0.12) => {
    const T = rot(new THREE.Euler((r() - 0.5) * tilt, r() * 6.28, (r() - 0.5) * tilt)), v = [];
    for (let i = 0; i < 8; i++) v.push(T((i & 1 ? 0.5 : -0.5) * w * (1 + (r() - 0.5) * jit), (i & 2 ? 0.5 : -0.5) * h * (1 + (r() - 0.5) * jit), (i & 4 ? 0.5 : -0.5) * l * (1 + (r() - 0.5) * jit), x, y + h / 2, z));
    for (const [a, b, c, d, k] of [[2, 6, 7, 3, 1], [0, 1, 5, 4, 0.7], [0, 2, 3, 1, 0.92], [4, 5, 7, 6, 0.92], [0, 4, 6, 2, 0.85], [1, 3, 7, 5, 0.85]]) { S.tri(v[a], v[b], v[c], sh(col, k)); S.tri(v[a], v[c], v[d], sh(col, k)); }
  };
  return {
    stone: (S, x, y, z, s, pal) => solid(S, s > 0.045 ? ICO : O, x, y, z, s, s * (0.45 + r() * 0.35), s * (0.7 + r() * 0.5), pick(pal), 0.5),
    brick: (S, x, y, z) => { const h = r() < 0.5; box(S, x, y, z, 0.105, 0.06, h ? 0.22 : 0.09 + r() * 0.06, pick(PAL.brick), 0.5, h ? 0.06 : 0.3); },
    tile: (S, x, y, z) => box(S, x, y, z, 0.05 + r() * 0.12, 0.014, 0.05 + r() * 0.13, pick(PAL.tile), 0.5, 0.7),
    plank: (S, x, y, z) => box(S, x, y, z, 0.03 + r() * 0.07, 0.018, 0.2 + r() * 0.7, pick(PAL.wood), 0.05, 0.25),
    paper: (S, x, y, z) => { const a = r() * 6.28, w = 0.105, l = 0.148, c = Math.cos(a), s = Math.sin(a), k = 0.004 + r() * 0.03, col = pick(PAL.paper);
      const q = [[-w, -l, k], [w, -l, 0.004], [w, l, k * r()], [-w, l, 0.004]].map(([u, v, h]) => [x + u * c - v * s, y + h, z + u * s + v * c]);
      S.tri(q[0], q[2], q[1], col, [0, 1, 0]); S.tri(q[0], q[3], q[2], sh(col, 0.93), [0, 1, 0]); },
    brass: (S, x, y, z) => box(S, x, y, z, 0.0095, 0.0095, 0.045, PAL.brass[0], 0, 0),
    // a tuft of blades: thin bent triangles, lit like the ground they grow from (normal up)
    weed: (S, x, y, z, h, n) => { for (let i = 0; i < n; i++) { const a = r() * 6.28, l = h * (0.55 + r() * 0.6), o = r() * h * 0.22, b = l * (0.25 + r() * 0.55), w = 0.003 + h * 0.014, c = Math.cos(a), s = Math.sin(a), col = pick(PAL.weed), px = x + c * o, pz = z + s * o;
      const m = [px + c * b * 0.35, y + l * 0.62, pz + s * b * 0.35], t = [px + c * b, y + l * (0.8 + r() * 0.2), pz + s * b], N = [c * 0.35, 0.9, s * 0.35];
      const A = [px - s * w, y - 0.01, pz + c * w], B = [px + s * w, y - 0.01, pz - c * w], C = [m[0] - s * w * 0.8, m[1], m[2] + c * w * 0.8], D = [m[0] + s * w * 0.8, m[1], m[2] - c * w * 0.8], dk = sh(col, 0.55);
      S.tri(A, B, D, dk, N); S.tri(A, D, C, sh(col, 0.8), N); S.tri(C, D, t, col, N); } },
  };
}

function buildDebris({ mask, levelAt, bounds, craters, planters, hedges, tents, amount, port: hasPort }) {
  const r = rng(20261222), K = makePieces(r), tiles = new Map();
  const S = (x, z) => { const k = Math.floor(x / TILE) + ',' + Math.floor(z / TILE); let s = tiles.get(k); if (!s) tiles.set(k, s = new Soup()); return s; };
  // y of the visible floor, null on stairs / in buildings / against a prop
  const spot = (x, z, min = 0.04) => { if (mask.at(x, z) < min) return null; return levelAt(x, z); };
  const area = amount * (hasPort ? 1 : (bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ) / 19200); // the counts below are those of the Citadelle (160 x 120 m)
  const port = (x, z, y) => hasPort && (z >= 40 || (x > 28 && z > -24 && y < 2));
  const drop = (x, z, kind, size) => {
    const y = spot(x, z); if (y == null) return;
    const s = S(x, z), pal = port(x, z, y) ? PAL.port : PAL.town;
    if (kind === 'stone') K.stone(s, x, y, z, size, pal); else if (kind === 'weed') K.weed(s, x, y, z, size, 7 + Math.floor(r() * 7)); else K[kind](s, x, y, z);
  };
  // 1. scattered over the whole town, mostly swept against the walls, in loose clusters
  const W = bounds.maxX - bounds.minX, H = bounds.maxZ - bounds.minZ;
  for (let i = 0; i < 32000 * area; i++) {
    const x = bounds.minX + r() * W, z = bounds.minZ + r() * H, d = mask.at(x, z); if (d <= 0.04) continue;
    if (r() > Math.exp(-d / 0.5) + 0.07) continue;
    const u = r(), y = levelAt(x, z); if (y == null) continue; const inPort = port(x, z, y);
    if (u < 0.13 && d < 0.6 && !(inPort && r() < 0.5)) { drop(x, z, 'weed', 0.07 + r() * r() * 0.3); continue; }
    const n = 2 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) drop(x + (r() - 0.5) * 0.9, z + (r() - 0.5) * 0.9, 'stone', 0.015 + 0.05 * r() * r());
    if (u > 0.93) drop(x + (r() - 0.5) * 0.4, z + (r() - 0.5) * 0.4, 'tile');
    else if (u > 0.905) drop(x, z, 'paper');
    else if (u > 0.88) drop(x, z, 'plank');
    else if (u > 0.865) drop(x, z, 'brick');
  }
  // 2. what the shells tore out of the walls lies below the hole: [x, y (centre), z, nx, nz, size, floor y]
  for (const [x, , z, nx, nz, size] of craters) {
    const n = Math.round(130 * size);
    for (let i = 0; i < n; i++) {
      const out = 0.12 + Math.abs(r() + r() - 0.4) * 1.1 * size, along = (r() + r() + r() - 1.5) * 1.1 * size, px = x + nx * out - nz * along, pz = z + nz * out + nx * along;
      drop(px, pz, r() < 0.1 ? 'brick' : 'stone', 0.016 + 0.1 * r() * r() * Math.max(0.3, 1 - out / (1.6 * size)));
    }
  }
  // rubble swept to the foot of the walls when the streets were cleared for the vehicles
  for (let i = 0, k = 0; i < 12000 && k < 280 * area; i++) {
    const x = bounds.minX + r() * W, z = bounds.minZ + r() * H, d = mask.at(x, z); if (d < 0.2 || d > 0.6 || levelAt(x, z) == null) continue; k++;
    const n = 14 + r() * r() * 90, R = 0.3 + n * 0.008;
    for (let q = 0; q < n; q++) { const a = r() * 6.28, l = R * r(), u = r(); drop(x + Math.cos(a) * l, z + Math.sin(a) * l, u < 0.05 ? 'brick' : u < 0.12 ? 'tile' : u < 0.14 ? 'plank' : 'stone', 0.014 + 0.085 * r() * r() * (1 - 0.6 * l / R)); }
  }
  // 3. always drawn, casting shadows: planters (soil just under the rim, dry grass: the boxes were empty), clipped
  // hedges (a dark core; its thousands of leaves go to the debris tiles, drawn near the camera only) and the soldiers' tents (olive canvas sagging between its poles)
  const g = new Soup();
  for (const [x0, z0, x1, z1, y] of planters) {
    const c = PAL.soil[0], e = 0.05, a = [x0 + e, y, z0 + e], b = [x1 - e, y, z0 + e], d = [x1 - e, y, z1 - e], f = [x0 + e, y, z1 - e];
    g.tri(a, d, b, c, [0, 1, 0]); g.tri(a, f, d, c, [0, 1, 0]);
    const A = (x1 - x0 - 0.2) * (z1 - z0 - 0.2), n = Math.min(70, Math.round(A * 16));
    for (let i = 0; i < n; i++) K.weed(S(x0, z0), x0 + 0.12 + r() * (x1 - x0 - 0.24), y, z0 + 0.12 + r() * (z1 - z0 - 0.24), 0.18 + r() * 0.36, 11);
  }
  // wound to face its normal: the AO pre-pass draws front faces only, and would print what is behind on the canvas
  const quad = (a, b, c, d, col, n) => {
    const u = [0, 1, 2].map(i => c[i] - a[i]), v = [0, 1, 2].map(i => d[i] - b[i]);
    if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) [b, d] = [d, b];
    g.tri(a, b, c, col, n); g.tri(a, c, d, col, n); };
  for (const [x0, y0, z0, x1, y1, z1] of hedges) {
    const e = 0.09, X0 = x0 + e, X1 = x1 - e, Z0 = z0 + e, Z1 = z1 - e, Y1 = y1 - e, dk = [0.075, 0.095, 0.038];
    const F = [[[X0, y0, Z1], [X1, y0, Z1], [X1, Y1, Z1], [X0, Y1, Z1], [0, 0, 1]], [[X1, y0, Z0], [X0, y0, Z0], [X0, Y1, Z0], [X1, Y1, Z0], [0, 0, -1]], [[X1, y0, Z1], [X1, y0, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [1, 0, 0]], [[X0, y0, Z0], [X0, y0, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [-1, 0, 0]], [[X0, Y1, Z1], [X1, Y1, Z1], [X1, Y1, Z0], [X0, Y1, Z0], [0, 1, 0]]];
    for (const [a, b, c, d, n] of F) {
      quad(a, b, c, d, dk, n);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], N = Math.round(Math.hypot(...u) * Math.hypot(...v) * 520);
      for (let i = 0; i < N; i++) { // a leaf: one bent-looking triangle, tilted off the face, lit mostly by the face's normal
        const s = r(), t = r(), out = -0.05 + r() * 0.15, p = [0, 1, 2].map(k => a[k] + u[k] * s + v[k] * t + n[k] * out), l = 0.04 + r() * 0.035;
        if (p[1] < y0 + 0.02) continue;
        const w = () => (r() - 0.5) * 2, q = [w(), w() + 0.3, w()], m = [w(), w(), w()], N2 = [n[0] * 0.8 + w() * 0.45, n[1] * 0.8 + 0.25 + w() * 0.3, n[2] * 0.8 + w() * 0.45], L = Math.hypot(...N2), k = (0.45 + 0.55 * Math.min(1, (out + 0.05) / 0.12)) * (0.7 + r() * 0.6), dry = r() < 0.07;
        S(p[0], p[2]).tri(p, [p[0] + q[0] * l, p[1] + q[1] * l, p[2] + q[2] * l], [p[0] + m[0] * l, p[1] + m[1] * l, p[2] + m[2] * l], dry ? [0.36 * k, 0.27 * k, 0.12 * k] : [0.145 * k, 0.185 * k, 0.072 * k], N2.map(c => c / L));
      }
    }
  }
  for (const [x, y, z, alongX] of tents) {
    const L = 2.4, W = 1.62, H = 2.15, NU = 24, NV = 8, at = (u, v, sg) => { // u along the ridge -1..1, v 0 ridge .. 1 ground
      const sag = Math.sin(Math.PI * (u * 0.5 + 0.5)), fold = Math.sin(u * 9 + v * 3 + sg) * 0.018 * v, o = W * v * (1 - 0.06 * Math.sin(Math.PI * v)) + fold, h = H * (1 - v) - 0.10 * sag * (1 - v) - 0.05 * Math.sin(Math.PI * v), a = u * L, b = sg * o;
      return alongX ? [x + a, y + h, z + b] : [x + b, y + h, z + a]; };
    for (const sg of [-1, 1]) for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const u0 = i / NU * 2 - 1, u1 = (i + 1) / NU * 2 - 1, v0 = j / NV, v1 = (j + 1) / NV, k = (i % 8 === 0 ? 0.88 : 1) * (0.985 + 0.03 * r()) * (1 - 0.22 * v0 ** 4), c = [0.135 * k, 0.128 * k, 0.075 * k], n = alongX ? [0, 0.6, sg * 0.8] : [sg * 0.8, 0.6, 0];
      n[alongX ? 0 : 2] = Math.cos(((u0 + u1) / 2) * 9 + v0 * 3 + sg) * 0.16 * v0; quad(at(u0, v0, sg), at(u1, v0, sg), at(u1, v1, sg), at(u0, v1, sg), c, n);
    }
    for (const u of [-1, 1]) { const [px, , pz] = at(u * 0.985, 0, 1), w = 0.025; for (const [a, b, n] of [[[-w, -w], [w, -w], [0, 0, -1]], [[w, -w], [w, w], [1, 0, 0]], [[w, w], [-w, w], [0, 0, 1]], [[-w, w], [-w, -w], [-1, 0, 0]]]) quad([px + a[0], y, pz + a[1]], [px + b[0], y, pz + b[1]], [px + b[0], y + H + 0.08, pz + b[1]], [px + a[0], y + H + 0.08, pz + a[1]], PAL.wood[0], n); }
  }
  return { fixed: g, tiles, brassAt: (pts) => { for (const [x, z] of pts) for (let k = 0; k < 26; k++) drop(x + (r() + r() - 1) * 1.3, z + (r() + r() - 1) * 1.3, 'brass'); } };
}

// ---------- wall / ground decals ----------
// atlas rectangles (px of 2048 x 1024, y down), same layout as scripts/gfx/detail/atlas.py
export const RECT = {
  craterA: [0, 0, 512, 512], craterB: [512, 0, 512, 512], burst: [1024, 0, 512, 512], strafe: [1536, 0, 512, 512], soot: [0, 512, 512, 512], crack: [512, 512, 512, 512],
  posterSea: [1062, 514, 180, 252], posterCircus: [1318, 514, 180, 252], posterNotice: [1062, 770, 180, 252], posterCafe: [1318, 770, 180, 252], streak: [1536, 512, 256, 512], graffiti: [1792, 512, 256, 256], stain: [1792, 768, 256, 256],
};
const KINDS = Object.keys(RECT);
function buildDecals(list, col, nor) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; for (const k in q.attributes) g.setAttribute(k, q.attributes[k]);
  const rect = new Float32Array(list.length * 4), fade = new Float32Array(list.length), m = new THREE.InstancedMesh(g, null, list.length);
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  list.forEach(([k, x, y, z, nx, ny, nz, w, h, a], i) => {
    const R = RECT[KINDS[k]]; fade[i] = KINDS[k] === 'stain' ? 0.45 : 1; // a full-strength stain reads as a shadow
    rect.set([R[0] / 2048, 1 - (R[1] + R[3]) / 1024, R[2] / 2048, R[3] / 1024], i * 4);
    Z.set(nx, ny, nz); if (Math.abs(ny) > 0.5) X.set(1, 0, 0); else X.set(nz, 0, -nx); X.applyAxisAngle(Z, a); Y.crossVectors(Z, X);
    M.makeBasis(X.multiplyScalar(w), Y.multiplyScalar(h), Z).setPosition(x + nx * 0.008, y + ny * 0.008, z + nz * 0.008); m.setMatrixAt(i, M);
  });
  g.setAttribute('aFade', new THREE.InstancedBufferAttribute(fade, 1));
  g.setAttribute('aRect', new THREE.InstancedBufferAttribute(rect, 4));
  const mat = new THREE.MeshStandardMaterial({ map: col, normalMap: nor, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  mat.onBeforeCompile = s => { s.vertexShader = 'attribute vec4 aRect; attribute float aFade; varying float vFade;\n' + s.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = vNormalMapUv = aRect.xy + uv * aRect.zw; vFade = aFade;');
    s.fragmentShader = 'varying float vFade;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vFade;'); };
  mat.customProgramCacheKey = () => 'hddecal';
  m.material = mat; m.name = 'hd_decals'; m.receiveShadow = true; m.castShadow = false; m.frustumCulled = false; m.renderOrder = 1; return m;
}

// contact shadows: a soft dark patch under every prop that stands on the floor (the props are left out of the AO pass, and
// in the shade nothing tied them to the ground). 1 instanced draw call.
function buildContacts(feet, levelAt) {
  const S = 64, px = new Uint8Array(S * S * 4), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), K = new THREE.Vector3();
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = Math.max(0, Math.abs((i + 0.5) / S * 2 - 1) - 0.45) / 0.55, v = Math.max(0, Math.abs((j + 0.5) / S * 2 - 1) - 0.45) / 0.55, d = Math.min(1, Math.hypot(u, v)); px[(j * S + i) * 4 + 3] = 255 * (1 - d) * (1 - d); }
  const t = new THREE.DataTexture(px, S, S); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const list = feet.filter(f => { const y = levelAt(f[0], f[2]); return y != null && Math.abs(y - f[1]) < 0.06; });
  const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, color: 0, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), list.length);
  list.forEach(([x, y, z, w, d, ry], i) => { const e = 0.12 + Math.min(w, d) * 0.35; m.setMatrixAt(i, M.compose(P.set(x, y + 0.006, z), Q.setFromAxisAngle(up, ry), K.set(w + e, 1, d + e))); });
  m.name = 'hd_contacts'; m.frustumCulled = false; m.renderOrder = 1; return m;
}

// -> { group, noAO, update(cam, dt) }
// marks: another map's own wall marks { decals, craters } instead of detail.json · amount: debris per m2, 1 = Port-Cassis
export async function createHDDetail({ renderer, mask, levelAt, bounds, planters = [], hedges = [], tents = [], feet = [], brass = [], marks = null, amount = 1 }) {
  const tl = new THREE.TextureLoader(), tex = (n, srgb) => new Promise(res => tl.load(BASE + n, t => { t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, () => res(null)));
  const [data, col, nor] = await Promise.all([marks || fetch(BASE + 'detail.json').then(r => (r.ok ? r.json() : null)).catch(() => null), tex('detail_col.webp', true), tex('detail_nor.webp')]);
  const group = new THREE.Group(); group.name = 'world_detail_hd'; const noAO = [];
  if (data && col && nor) { const m = buildDecals(data.decals, col, nor); group.add(m); noAO.push(m); }
  const D = buildDebris({ mask, levelAt, bounds, craters: data?.craters || [], planters, hedges, tents, amount: amount * (LITE ? 0.25 : PHONE ? 0.5 : 1), port: !marks }); D.brassAt(brass);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }), tiles = [];
  mat.name = 'hd_debris';
  // blades and paper are single sheets lit by the normal they carry (up), whichever side is seen
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); };
  mat.customProgramCacheKey = () => 'hddebris';
  for (const s of D.tiles.values()) { if (!s.p.length) continue; const m = new THREE.Mesh(s.geometry(), mat); m.receiveShadow = true; m.name = 'hd_debris'; m.matrixAutoUpdate = false; group.add(m); tiles.push(m); noAO.push(m); }
  { const m = new THREE.Mesh(D.fixed.geometry(), mat); m.name = 'hd_plants'; m.receiveShadow = m.castShadow = true; m.matrixAutoUpdate = false; m.userData.static = true; group.add(m); }
  { const m = buildContacts(feet, levelAt); group.add(m); noAO.push(m); }
  let acc = 1;
  const update = (cam, dt) => { if ((acc += dt) < 0.2) return; acc = 0; for (const m of tiles) { const b = m.geometry.boundingSphere; m.visible = cam.distanceTo(b.center) - b.radius < VIEW - TILE * 0.7; } };
  return { group, noAO, update, mats: [mat], stats: { tiles: tiles.length, fixed: D.fixed.p.length / 9, tris: tiles.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0), decals: data?.decals.length || 0 } };
}
