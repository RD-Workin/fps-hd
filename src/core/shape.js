// What bullets and eyes meet: the triangles that are actually drawn, not the boxes that stop the players' feet.
//
// The boxes of physics.js are a fine approximation to walk against, but a car, a tent, a jar or a flight of rubble only
// fills part of its box: shots aimed over a bonnet or past a jar stopped on an invisible wall. `ShapeSet` gathers the
// visible triangles of the static scene once (behind the loading screen) and answers rays through BVHs (binned SAH, flat
// typed arrays, no allocation per ray). Faces are hit from the side they are drawn on (material.side), so what the
// player sees through, the bullet goes through.
import * as THREE from 'three';

const LEAF = 4, BINS = 12;

// BVH over n boxes (lo / hi: xyz per item), at most `leaf` items per leaf. Node: 6 floats (bounds) + link (leaf: first item in
// `ord`, inner: right child; the left child is the next node) + size (0 = inner) + axis of the split.
function buildTree(lo, hi, n, leaf) {
  const ord = new Uint32Array(n); for (let i = 0; i < n; i++) ord[i] = i;
  const cap = Math.max(1, 2 * n), box = new Float32Array(cap * 6), link = new Uint32Array(cap), size = new Uint8Array(cap), axis = new Uint8Array(cap); let nodes = 0;
  const cnt = new Uint32Array(BINS), bb = new Float32Array(BINS * 6), right = new Float32Array(BINS), T = new Float32Array(6), cen = (i, a) => lo[i * 3 + a] + hi[i * 3 + a];
  const area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x < 0 ? 0 : x * y + y * z + z * x; };
  const clear = (b, o) => { b[o] = b[o + 1] = b[o + 2] = Infinity; b[o + 3] = b[o + 4] = b[o + 5] = -Infinity; };
  const grow = (b, o, L, H, p, q) => { for (let a = 0; a < 3; a++) { if (L[p + a] < b[o + a]) b[o + a] = L[p + a]; if (H[q + a] > b[o + 3 + a]) b[o + 3 + a] = H[q + a]; } };
  const stack = n ? [[0, n, -1]] : [];
  while (stack.length) {
    const [s, e, parent] = stack.pop(), k = nodes++, o = k * 6, m = e - s; if (parent >= 0) link[parent] = k;
    clear(box, o); const c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity];
    for (let q = s; q < e; q++) { const i = ord[q]; grow(box, o, lo, hi, i * 3, i * 3); for (let a = 0; a < 3; a++) { const c = cen(i, a); if (c < c0[a]) c0[a] = c; if (c > c1[a]) c1[a] = c; } }
    if (m <= leaf) { link[k] = s; size[k] = m; continue; }
    let best = Infinity, ax = 0, cut = 0;
    for (let a = 0; a < 3; a++) {
      const w = c1[a] - c0[a]; if (!(w > 1e-6)) continue; const f = BINS / w;
      cnt.fill(0); for (let b = 0; b < BINS; b++) clear(bb, b * 6);
      for (let q = s; q < e; q++) { const i = ord[q], b = Math.min(BINS - 1, (cen(i, a) - c0[a]) * f | 0); cnt[b]++; grow(bb, b * 6, lo, hi, i * 3, i * 3); }
      clear(T, 0); let r = 0; for (let b = BINS - 1; b > 0; b--) { grow(T, 0, bb, bb, b * 6, b * 6 + 3); r += cnt[b]; right[b] = r ? area(T, 0) * r : Infinity; }
      clear(T, 0); r = 0; for (let b = 1; b < BINS; b++) { grow(T, 0, bb, bb, b * 6 - 6, b * 6 - 3); r += cnt[b - 1]; const cost = r ? area(T, 0) * r + right[b] : Infinity; if (cost < best) { best = cost; ax = a; cut = c0[a] + b / f; } }
    }
    let p = s, q = e;
    if (best < Infinity) while (p < q) { if (cen(ord[p], ax) < cut) p++; else { q--; const t = ord[p]; ord[p] = ord[q]; ord[q] = t; } }
    if (p === s || p === e) p = (s + e) >> 1;
    axis[k] = ax; stack.push([p, e, k], [s, p, -1]); // the left half is popped next: node k + 1
  }
  return { ord, box: box.slice(0, nodes * 6), link: link.slice(0, nodes), size: size.slice(0, nodes), axis: axis.slice(0, nodes) };
}

// Triangles of one frame of reference. After cast(), this.hit = the triangle found.
export class Tris {
  constructor() { this.n = 0; this.hit = -1; this._parts = []; }
  // M: matrix baked into the vertices (null: left in the geometry's frame); mirror: the instance matrix flips the faces
  add(geometry, side, kind = 0, M = null, mirror = false) {
    const P = geometry.attributes.position, idx = geometry.index?.array, N = (idx ? idx.length : P.count) / 3 | 0, L = new Float32Array(P.count * 3), out = new Float32Array(N * 9), v = new THREE.Vector3();
    const used = idx && idx.length < P.count ? new Set(idx) : null; // tiles of chunks.js share one big vertex buffer
    const put = i => { v.fromBufferAttribute(P, i); if (M) v.applyMatrix4(M); L[i * 3] = v.x; L[i * 3 + 1] = v.y; L[i * 3 + 2] = v.z; };
    if (used) used.forEach(put); else for (let i = 0; i < P.count; i++) put(i);
    const flip = (M ? M.determinant() < 0 : mirror) !== (side === THREE.BackSide);
    for (let t = 0, w = 0; t < N; t++) for (let c = 0; c < 3; c++) { const q = t * 3 + (flip && c ? 3 - c : c), i = (idx ? idx[q] : q) * 3; out[w++] = L[i]; out[w++] = L[i + 1]; out[w++] = L[i + 2]; }
    this._parts.push({ tri: out, tag: kind * 2 + (side === THREE.DoubleSide ? 1 : 0) }); this.n += N; return this;
  }
  build() {
    const n = this.n, src = new Float32Array(n * 9), tag = new Uint16Array(n), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3); let w = 0;
    for (const c of this._parts) { src.set(c.tri, w * 9); const m = c.tri.length / 9; tag.fill(c.tag, w, w + m); w += m; } this._parts = null;
    for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { const p = src[i * 9 + a], q = src[i * 9 + 3 + a], r = src[i * 9 + 6 + a]; lo[i * 3 + a] = Math.min(p, q, r); hi[i * 3 + a] = Math.max(p, q, r); }
    const t = buildTree(lo, hi, n, LEAF), tri = new Float32Array(n * 9), tg = new Uint16Array(n); // triangles in leaf order: vertex + two edges
    for (let q = 0; q < n; q++) { const i = t.ord[q] * 9, o = q * 9; tg[q] = tag[t.ord[q]]; for (let a = 0; a < 3; a++) { tri[o + a] = src[i + a]; tri[o + 3 + a] = src[i + 3 + a] - src[i + a]; tri[o + 6 + a] = src[i + 6 + a] - src[i + a]; } }
    this.t = t; t.ord = null; this.tri = tri; this.tag = tg; this._st = new Uint32Array(128); return this;
  }
  // Parameter t of the first drawn face along o + t d, below maxT (else Infinity). d need not be a unit vector.
  // any: stop at the first face found.
  cast(ox, oy, oz, dx, dy, dz, maxT, any = false) {
    this.hit = -1; if (!this.n) return Infinity;
    const { box: B, link: L, size: S, axis: A } = this.t, F = this.tri, G = this.tag, st = this._st;
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12), neg = (ix < 0 ? 1 : 0) | (iy < 0 ? 2 : 0) | (iz < 0 ? 4 : 0);
    let best = maxT, sp = 0, k = 0;
    for (;;) {
      if (enters(B, k * 6, ox, oy, oz, ix, iy, iz, best)) {
        const m = S[k];
        if (!m) { if (neg >> A[k] & 1) { st[sp++] = k + 1; k = L[k]; } else { st[sp++] = L[k]; k++; } continue; }
        for (let q = L[k], e = q + m; q < e; q++) { // Möller–Trumbore
          const i = q * 9, ax = F[i + 3], ay = F[i + 4], az = F[i + 5], bx = F[i + 6], by = F[i + 7], bz = F[i + 8];
          const px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz;
          if (G[q] & 1 ? det === 0 : det <= 0) continue; // seen from behind: not drawn
          const inv = 1 / det, sx = ox - F[i], sy = oy - F[i + 1], sz = oz - F[i + 2], u = (sx * px + sy * py + sz * pz) * inv; if (!(u >= -1e-6 && u <= 1.000001)) continue;
          const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, v = (dx * qx + dy * qy + dz * qz) * inv; if (!(v >= -1e-6 && u + v <= 1.000001)) continue;
          const t = (bx * qx + by * qy + bz * qz) * inv; if (!(t >= 0 && t < best)) continue;
          best = t; this.hit = q; if (any) return t;
        }
      }
      if (!sp) break; k = st[--sp];
    }
    return this.hit < 0 ? Infinity : best;
  }
  normal(out, q = this.hit) { const F = this.tri, i = q * 9; return out.set(F[i + 4] * F[i + 8] - F[i + 5] * F[i + 7], F[i + 5] * F[i + 6] - F[i + 3] * F[i + 8], F[i + 3] * F[i + 7] - F[i + 4] * F[i + 6]); }
}
function enters(B, o, ox, oy, oz, ix, iy, iz, best) {
  const x0 = (B[o] - ox) * ix, x1 = (B[o + 3] - ox) * ix, y0 = (B[o + 1] - oy) * iy, y1 = (B[o + 4] - oy) * iy, z0 = (B[o + 2] - oz) * iz, z1 = (B[o + 5] - oz) * iz;
  const t0 = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), t1 = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
  return t1 >= 0 && t0 <= t1 + 1e-5 && t0 < best;
}

// The whole static scene: the town's own meshes baked in one Tris, the props (InstancedMesh) as one Tris per model part
// and a tree over their instances (a crate drawn 200 times is stored once).
export class ShapeSet {
  constructor() { this.kinds = []; this.town = new Tris(); this._geo = new Map(); this._inst = []; this._n = new THREE.Vector3(); this._m = -1; }
  addMesh(o, kind) { // kind: index in `kinds` (a collider-like { material })
    const side = [].concat(o.material)[0].side; o.updateWorldMatrix(true, false);
    if (!o.isInstancedMesh) { this.town.add(o.geometry, side, kind, o.matrixWorld); return; }
    const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
    for (let k = 0; k < o.count; k++) {
      const M = new THREE.Matrix4(); o.getMatrixAt(k, M); M.premultiply(o.matrixWorld);
      const mirror = M.determinant() < 0, key = g.uuid + side + mirror; let T = this._geo.get(key); if (!T) this._geo.set(key, T = new Tris().add(g, side, 0, null, mirror).build());
      this._inst.push({ T, kind, inv: M.clone().invert().elements, box: g.boundingBox.clone().applyMatrix4(M) });
    }
  }
  build() {
    this.town.build(); const I = this._inst, n = I.length, lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
    I.forEach(({ box: b }, i) => { b.min.toArray(lo, i * 3); b.max.toArray(hi, i * 3); });
    const t = this.tree = buildTree(lo, hi, n, 1); this.inst = Array.from(t.ord, i => I[i]); this.inv = new Float32Array(n * 12);
    this.inst.forEach(({ inv: e }, i) => this.inv.set([e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]], i * 12));
    let tris = this.town.n; for (const T of this._geo.values()) tris += T.n;
    this.n = tris; this._geo = this._inst = null; this._st = new Uint32Array(64); return this;
  }
  // distance of the first drawn face (Infinity: none below maxDist); then .kind and .normal() describe it
  cast(ox, oy, oz, dx, dy, dz, maxDist, any = false) {
    let best = this.town.cast(ox, oy, oz, dx, dy, dz, maxDist, any); this._m = -1; if (best === Infinity) best = maxDist; else { if (any) return best; this._q = this.town.hit; }
    let found = best < maxDist; if (!this.inst.length) return found ? best : Infinity;
    const { box: B, link: L, size: S, axis: A } = this.tree, W = this.inv, st = this._st, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12), neg = (ix < 0 ? 1 : 0) | (iy < 0 ? 2 : 0) | (iz < 0 ? 4 : 0);
    let sp = 0, k = 0;
    for (;;) {
      if (enters(B, k * 6, ox, oy, oz, ix, iy, iz, best)) {
        if (!S[k]) { if (neg >> A[k] & 1) { st[sp++] = k + 1; k = L[k]; } else { st[sp++] = L[k]; k++; } continue; }
        const i = L[k], w = i * 12, T = this.inst[i].T; // the ray in the model's frame: same parameter t along it
        const t = T.cast(W[w] * ox + W[w + 1] * oy + W[w + 2] * oz + W[w + 3], W[w + 4] * ox + W[w + 5] * oy + W[w + 6] * oz + W[w + 7], W[w + 8] * ox + W[w + 9] * oy + W[w + 10] * oz + W[w + 11],
          W[w] * dx + W[w + 1] * dy + W[w + 2] * dz, W[w + 4] * dx + W[w + 5] * dy + W[w + 6] * dz, W[w + 8] * dx + W[w + 9] * dy + W[w + 10] * dz, best, any);
        if (t < best) { best = t; found = true; this._m = i; this._q = T.hit; if (any) return t; }
      }
      if (!sp) break; k = st[--sp];
    }
    return found ? best : Infinity;
  }
  get kind() { return this.kinds[this._m < 0 ? this.town.tag[this._q] >> 1 : this.inst[this._m].kind]; }
  // unit normal of the last hit, facing the ray
  normal(dx, dy, dz, out) {
    if (this._m < 0) this.town.normal(out, this._q);
    else { const n = this.inst[this._m].T.normal(this._n, this._q), W = this.inv, w = this._m * 12; out.set(W[w] * n.x + W[w + 4] * n.y + W[w + 8] * n.z, W[w + 1] * n.x + W[w + 5] * n.y + W[w + 9] * n.z, W[w + 2] * n.x + W[w + 6] * n.y + W[w + 10] * n.z); }
    out.normalize(); return out.x * dx + out.y * dy + out.z * dz > 0 ? out.negate() : out;
  }
}

// What a shot meets, by mesh / material name; null: drawn, but bullets and eyes go through (sheets of leaves, washing,
// cables, decals, see-through glass, sky). Walls and streets default to 'concrete'.
const THROUGH = /^(shadow_core|hd_debris|hd_decals|hd_contacts|hd_laundry|hd_cables|hd_birds|map_icicles|map_cables|world_decal|world_glow|ship_markings|shadow_restore|debris_|soldier_|Soldier|supply_|streak_)|cables$/;
export function shapeMaterial(o) {
  const m = [].concat(o.material)[0], n = o.name || '', s = n + ' ' + (m.name || '');
  if (!n || THROUGH.test(n) || o.isSkinnedMesh || o.isBatchedMesh || m.isShaderMaterial || m.alphaTest > 0 || (m.transparent && m.opacity < 0.9) || /Palmtree-leaf|Tree_1Mat|glow|SkyShader/.test(s)) return null;
  if (n === 'hd_plants') return 'dirt';
  if (/_petales$/.test(m.name)) return null; // « L'Archipel » (maps/archipellook.js): one goes through flowers
  if (/^map_(sable|chaume)|hdprop_sacs/.test(n)) return 'dirt'; if (/^map_(planche|ecorce|natte|bambou|peint|uni)|hdprop_(tonneau|caisse|coffre|panier|ponton|navire|palmier|chaise)/.test(n)) return 'wood'; if (/hdprop_(roche|galet)/.test(n)) return 'concrete'; if (/hdprop_jarre/.test(n)) return 'glass';
  if (/^map_|^world_/.test(n)) return /iron|shutter[23]?$|rollshutter|zinc|corr|tole|panel|grate|steel|rail|metal|paint|hull/.test(n) && !/shutter_/.test(n) ? 'metal' : /shutter_|door|frame|wood/.test(n) ? 'wood' : /glass/.test(n) ? 'glass' : /leaf|cloth|awning|hesco|burlap|snow/.test(n) ? 'dirt' : 'concrete';
  if (/^props_/.test(n)) return /sandbag/.test(n) ? 'dirt' : /barrel/.test(n) ? 'metal' : 'wood';
  if (/crate_0|military_crate|palm|bench|stool|bucket|basket|cardboard|table|ladder|wooden/.test(n)) return 'wood';
  if (/vase|_pot_|pot_clay|bottle/.test(n)) return 'glass';
  if (/sandbag|bag/.test(n)) return 'dirt';
  if (/arcade|fountain|rubble|planter_box|barrier/.test(n)) return 'concrete';
  return 'metal';
}
