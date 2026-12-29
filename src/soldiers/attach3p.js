// Attachments (weapon/attachments.js) on the weapons of the soldiers and on the ground: light models (attach3p.glb), added to a template
// of weapons3p.js. Their places are read in attachPlaces.json (scripts/gfx/optics/places3p.cjs), nothing is searched for in a match.
// Near: one more mesh, and one on the magazine. Far: merged in the single mesh of the weapon. Camouflage: average colour (camoskin.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fitAttach } from '../weapon/attachments.js';
import { PLACE } from '../weapon/attachparts.js';
import { attachLib } from '../weapon/hdskin.js';
import PLACES from './attachPlaces.json';

const DARK = [0.012, 0.013, 0.015], KEYS = ['position', 'normal', 'uv', 'color'];
const plain = new Map(); // node -> [geometry in its own space, corners that take the camouflage]
function node(name) {
  if (plain.has(name)) return plain.get(name);
  const o = attachLib().getObjectByName(name), src = o.geometry, n = src.index.count, g = new THREE.BufferGeometry();
  for (const [k, size] of [['position', 3], ['normal', 3], ['color', 3]]) { const at = src.attributes[k], a = new Float32Array(n * size); for (let i = 0; i < n; i++) { const v = src.index.getX(i); for (let j = 0; j < size; j++) a[i * size + j] = at.getComponent(v, j); } g.setAttribute(k, new THREE.BufferAttribute(a, size)); }
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); o.updateMatrix(); g.applyMatrix4(o.matrix);
  const r = [g, o.userData.shell?.[1] || 0]; plain.set(name, r); return r;
}
const painted = (g, c = DARK) => { const q = g.index ? g.toNonIndexed() : g.clone(), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(c, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(q.attributes)) if (!KEYS.includes(k)) q.deleteAttribute(k); return q; };
const box = (w, h, d, x, y, z) => painted(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
const _v = new THREE.Vector3();
// without the triangles of the weapon's own optic. at: from the space of the geometry to the one of the model (clip: attachparts.js)
function clipped(g, [a0, a1, up], at) {
  const P = g.attributes.position, keep = []; // (never indexed: weapons3p.js)
  for (let t = 0; t < P.count; t += 3) { let a = 0, u = 0; for (let k = 0; k < 3; k++) { _v.fromBufferAttribute(P, t + k).applyMatrix4(at); a -= _v.z / 3; u += _v.y / 3; } if (!(a > a0 && a < a1 && u > up)) keep.push(t, t + 1, t + 2); }
  if (keep.length === P.count) return g; const q = new THREE.BufferGeometry();
  for (const [k, s] of Object.entries(g.attributes)) { const n = s.itemSize, b = new Float32Array(keep.length * n); keep.forEach((v, i) => { for (let j = 0; j < n; j++) b[i * n + j] = s.getComponent(v, j); }); q.setAttribute(k, new THREE.BufferAttribute(b, n)); }
  q.computeBoundingSphere(); return q;
}

const made = new WeakMap(); // template -> { attachments: template }
/** t: bare template; mat: material with vertex colours. Gives back t itself when there is nothing to add */
export function withAttach3p(t, att, mat) {
  const W = t?.hd && attachLib() && PLACES[t.id], a = W ? fitAttach(t.id, att) : {}, on = Object.values(a).filter(k => k && W[k]); if (!on.length) return t;
  const own = made.get(t) || made.set(t, {}).get(t), key = on.join(); if (own[key]) return own[key];
  const inMag = new Set(['fastmag', 'twinmag', 'bigmag']), parts = [], onMag = []; let shell = [], out = { ...t, att: a, far: t.low }; // far: beyond 60 m in the big battles, the crowd draws all the weapons of a kind in one call (crowd.js)
  for (const k of on) for (const [name, [x, y, z, sx = 1, sy = 1, sz = 1, rz = 0]] of Object.entries(W[k].n)) {
    const [g, n] = node(name), q = g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(sx, sy, sz)));
    if (inMag.has(k)) onMag.push(q); else { shell.push([n, q.attributes.position.count]); parts.push(q); }
  }
  if (W.bigmag?.tube && a.mag === 'bigmag') { const [x, y, z] = W.bigmag.tube; parts.push(painted(new THREE.CylinderGeometry(0.0125, 0.0125, 0.115, 12).rotateX(Math.PI / 2).translate(x, y, z - 0.03))); shell.push([0, parts.at(-1).attributes.position.count]); }
  const low = [t.low];
  if (a.optic && PLACE[t.id]?.clip && t.toModel) { const C = PLACE[t.id].clip; out.body = t.body.map(([g, m]) => [clipped(g, C, t.toModel), m]).filter(([g]) => g.attributes.position.count); low[0] = clipped(t.low, C, new THREE.Matrix4().multiplyMatrices(t.toModel, new THREE.Matrix4().copy(t.toHolder).invert())); }
  if (t.mag && inMag.has(a.mag)) {
    const at = t.magRest.clone().applyMatrix4(new THREE.Matrix4().copy(t.toHolder).invert()), back = new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z), there = back.clone().invert(), E = W[a.mag]; let mag = t.mag;
    if (E.mag) { const [sx, sy, sz, x, y, z] = E.mag, S = back.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z).scale(new THREE.Vector3(sx, sy, sz))).multiply(there); mag = t.mag.map(([g, m]) => { const q = g.clone().applyMatrix4(S); q.computeBoundingSphere(); return [q, m]; }); }
    if (E.twin) {
      const [dx, dy] = E.twin, b = new THREE.Box3(); for (const [g] of t.mag) { g.computeBoundingBox(); b.union(g.boundingBox); } const s = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
      mag = t.mag.map(([g, m]) => [mergeGeometries([g, g.clone().translate(dx, dy, 0)], false), m]); for (const [g] of mag) g.computeBoundingSphere();
      for (const y of [-0.012, 0.014]) onMag.push(box(s.x * 2 + 0.013, 0.012, s.z * 0.72, c.x + dx / 2, c.y + y, c.z).applyMatrix4(there)); // (in the space of the weapon, like the others)
    }
    if (mag !== t.mag) low.push(...mag.map(([g]) => painted(g).applyMatrix4(there)).map(g => g.applyMatrix4(t.toHolder)));
    if (onMag.length) { const g = mergeGeometries(onMag, false); low.push(g.clone().applyMatrix4(t.toHolder)); g.applyMatrix4(back); g.computeBoundingSphere(); mag = [...mag, [g, mat]]; }
    out.mag = mag;
  }
  if (parts.length) {
    const g = mergeGeometries(parts, false); g.computeBoundingSphere(); let at = 0; g.userData.shell = shell.map(([n, all]) => { const r = [at, n]; at += all; return r; }); // corners that take the camouflage
    out.body = [...out.body, [g, mat]]; low.push(g.clone().applyMatrix4(t.toHolder));
  }
  out.low = mergeGeometries(low.map(g => { const q = g.index ? g.toNonIndexed() : g; if (Object.keys(q.attributes).length === KEYS.length) return q; const c = q.clone(); for (const k of Object.keys(c.attributes)) if (!KEYS.includes(k)) c.deleteAttribute(k); return c; }), false); out.low.computeBoundingSphere();
  const mz = W[a.muzzle]?.mz; if (mz) out.muzzle = t.muzzle.clone().add(_v.set(0, 0, -mz).transformDirection(t.toHolder).multiplyScalar(mz * 0.88));
  const G = W[a.grip]?.n[`${a.grip}_body`]; if (G) out.grip = { kind: a.grip, at: new THREE.Vector3(G[0], G[1], G[2]).applyMatrix4(t.toHolder) }; // where the left hand goes (soldiers/index.js)
  return (own[key] = out);
}
