// Fills physics.setShape (core/shape.js) with what the photoreal map really draws: bullets, sight lines, grenades and
// smoke follow it instead of the walking boxes. The breakable jars, pots and crates (debris.js) come and go during a
// round: they stay out of the big BVH and are tested one by one (sphere first, then their own triangles).
import * as THREE from 'three';
import { ShapeSet, Tris, shapeMaterial } from '../core/shape.js';

const shown = o => { for (; o; o = o.parent) if (!o.visible && !o.userData.small) return false; return true; }; // small clutter is hidden far from the camera, but it is there

export function buildShots({ scene, physics, camera, debris, breakables }) {
  const t0 = performance.now(), S = new ShapeSet(), kinds = {};
  const walk = o => { if (o === camera || o.isLight) return; if (o.isMesh && shown(o)) { const m = shapeMaterial(o); if (m) { if (!(m in kinds)) { kinds[m] = S.kinds.length; S.kinds.push({ material: m, mesh: null }); } S.addMesh(o, kinds[m]); } } for (const c of o.children) walk(c); };
  walk(scene); S.build();
  physics.setShape(S, movableProps(debris, breakables));
  return { tris: S.n, props: S.inst.length, ms: Math.round(performance.now() - t0) };
}

// Walking colliders fitted offline to the drawn models (scripts/maps/fit.cjs -> fit.json; ?fit=0: the kit's own boxes).
export const loadFit = () => (/[?&]fit=0\b/.test(location.search) ? Promise.resolve(null) : fetch('./assets/world/map/fit.json').then(r => (r.ok ? r.json() : null)).catch(() => null));
const key = b => [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(v => +v.toFixed(2)).join(' ');
export function applyFit(physics, data, addSolid) { // addSolid: also tells the bots about the things nothing stood for
  if (!data) return;
  const B = a => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5])), P = physics.colliders;
  for (const c of P.splice(0)) { const f = !c.debris && !c.breakable && data.fit[key(c.box)]; if (f) for (const a of f) physics.add(B(a), c.material); else P.push(c); }
  for (const a of data.extra) addSolid(B(a), a[6]);
  physics.invalidate();
}

function movableProps(debris, breakables) {
  const list = debris?.list || [], doors = breakables?.list || [], shapes = {};
  for (const k in debris?.geo || {}) shapes[k] = new Tris().add(debris.geo[k], THREE.FrontSide).build();
  const C = new Float32Array(list.length * 4), R = list.map(p => [Math.cos(p.rot), Math.sin(p.rot)]), ray = new THREE.Ray(), at = new THREE.Vector3(), n = new THREE.Vector3();
  list.forEach((p, i) => C.set([p.x, p.y + p.h / 2, p.z, Math.hypot(p.h / 2, p.kind === 'crate' ? p.r * 1.42 : p.r)], i * 4));
  return { raycast(o, d, maxDist) {
    let best = maxDist, hit = null, normal = null;
    for (let i = 0; i < list.length; i++) {
      const k = i * 4, x = C[k] - o.x, y = C[k + 1] - o.y, z = C[k + 2] - o.z, r = C[k + 3], t = x * d.x + y * d.y + z * d.z;
      if (t < -r || t - r > best || x * x + y * y + z * z - t * t > r * r || list[i].broken) continue;
      const p = list[i], [c, s] = R[i], q = 1 / p.size, S = shapes[p.kind], ox = o.x - p.x, oz = o.z - p.z; // into the model's frame (turned about y, scaled)
      const dx = c * d.x - s * d.z, dz = s * d.x + c * d.z, l = S.cast((c * ox - s * oz) * q, (o.y - p.y) * q, (s * ox + c * oz) * q, dx, d.y, dz, best * q) * p.size;
      if (l < best) { best = l; hit = p.phys; S.normal(n).normalize(); normal = new THREE.Vector3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z); }
    }
    for (const B of doors) if (!B.broken) { ray.set(o, d); if (!ray.intersectBox(B.b3, at)) continue; const l = at.distanceTo(o); if (l < best) { best = l; hit = B.phys; normal = B.ax === 'x' ? new THREE.Vector3(0, 0, -Math.sign(d.z)) : new THREE.Vector3(-Math.sign(d.x), 0, 0); } }
    return hit && { distance: best, normal, collider: hit, point: o.clone().addScaledVector(d, best) };
  } };
}
