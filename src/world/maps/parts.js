// Objects made of boxes, cylinders and convex outlines, written around their own origin, then put into place.
import * as THREE from 'three';
import { Geo } from '../build.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), W1 = [1, 1, 1];

export function createKit(target, TILE) {
  function parts() {
    const G = {}, g = m => (G[m] ||= new Geo(TILE[m] || 1)), t = {
      G, g,
      box: (m, x0, y0, z0, x1, y1, z1, c = W1, skip = '') => g(m).box(x0, y0, z0, x1, y1, z1, c, skip),
      // cylinder from a to b
      tube(m, a, b, r, c = W1, seg = 10, r2 = r) { V.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const l = V.length(); Q.setFromUnitVectors(UP, V.normalize()); g(m).add(new THREE.CylinderGeometry(r2, r, l, seg), new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), Q, ONE), c); },
      // convex outline [x, y, half width] seen from the side, counter-clockwise, drawn across z
      hull(m, pts, c = W1, zc = 0) {
        const H = g(m), T = 1 / H.tile, tri = (a, b, d) => { const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize(); for (const p of [a, b, d]) { H.p.push(p.x, p.y, p.z); H.n.push(n.x, n.y, n.z); H.u.push((Math.abs(n.x) > 0.7 ? p.z : p.x) * T, (Math.abs(n.y) > 0.7 ? p.z : p.y) * T); H.c.push(...c); } };
        const f = pts.map(([x, y, w]) => new THREE.Vector3(x, y, zc + w)), b = pts.map(([x, y, w]) => new THREE.Vector3(x, y, zc - w)), n = pts.length;
        for (let i = 1; i + 1 < n; i++) { tri(f[0], f[i], f[i + 1]); tri(b[0], b[i + 1], b[i]); }
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(f[i], b[i], b[j]); tri(f[i], b[j], f[j]); }
      },
      snow(x0, x1, z0, z1, y, h = 0.12) { const e = Math.min(0.14, (x1 - x0) / 4, (z1 - z0) / 4); // rounded blanket: a low truncated pyramid
        const a = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([x, z]) => [x, y, z]), b = [[x0 + e, z1 - e], [x1 - e, z1 - e], [x1 - e, z0 + e], [x0 + e, z0 + e]].map(([x, z]) => [x, y + h, z]), N = [[0, 0.75, 0.66], [0.66, 0.75, 0], [0, 0.75, -0.66], [-0.66, 0.75, 0]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g('snow').quad(a[i], a[j], b[j], b[i], N[i], [0, 0, 0.4, 0.05], SNOW); } g('snow').quad(b[0], b[1], b[2], b[3], [0, 1, 0], [x0 / 4, -z1 / 4, x1 / 4, -z0 / 4], SNOW); },
    };
    return t;
  }
  const v = new THREE.Vector3();
  function put(P, matrix) { for (const m in P) { const s = P[m], d = target(m); for (let i = 0; i < s.p.length; i += 3) { v.set(s.p[i], s.p[i + 1], s.p[i + 2]).applyMatrix4(matrix); d.p.push(v.x, v.y, v.z); v.set(s.n[i], s.n[i + 1], s.n[i + 2]).transformDirection(matrix); d.n.push(v.x, v.y, v.z); } for (const k of ['u', 'c']) for (let i = 0; i < s[k].length; i++) d[k].push(s[k][i]); } }
  return { parts, put };
}
