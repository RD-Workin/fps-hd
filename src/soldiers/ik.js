// World-space bone tools shared by the soldiers (soldiers/index.js) and the first-person arms (weapon/arms.js).
import * as THREE from 'three';

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
// rotate a bone by a world-space rotation q
// Perf: while a soldier is being posed, world transforms are recomputed lazily, only along the chain from its root
// (_top, whose matrixWorld is current) down to the bone that is read — instead of updating a bone's whole subtree after
// every rotation and walking up to the scene on every read. Same maths, same results; one full update at the end of pose().
let _top = null;
export const setTop = o => { _top = o; };
const _chain = [], _wp = new THREE.Vector3(), _ws = new THREE.Vector3();
function wm(o) {
  let n = 0, p = o;
  for (; p && p !== _top; p = p.parent) _chain[n++] = p;
  if (!p) { o.updateWorldMatrix(true, false); return o.matrixWorld; }
  for (let i = n - 1; i >= 0; i--) { const c = _chain[i]; if (c.matrixAutoUpdate) c.updateMatrix(); c.matrixWorld.multiplyMatrices(c.parent.matrixWorld, c.matrix); }
  return o.matrixWorld;
}
export const wpos = (o, out) => out.setFromMatrixPosition(wm(o));
export const wquat = (o, out) => { wm(o).decompose(_wp, out, _ws); return out; };
export function rotateWorld(bone, q) {
  wquat(bone.parent, _q1);
  _q2.copy(_q1).invert().multiply(q).multiply(_q1);
  bone.quaternion.premultiply(_q2);
}
// set a bone's world orientation from a target world quaternion
export function setWorldQuat(bone, q) {
  wquat(bone.parent, _q1);
  bone.quaternion.copy(_q1.invert().multiply(q));
}
// 2-bone IK in world space: upper/lower/end bones, target position, pole direction
export function solveIK(upper, lower, end, target, pole, lenA, lenB) {
  const a = wpos(upper, new THREE.Vector3()), b = wpos(lower, new THREE.Vector3());
  const t = target.clone().sub(a); let d = t.length();
  d = THREE.MathUtils.clamp(d, Math.abs(lenA - lenB) + 1e-3, lenA + lenB - 1e-3);
  const dir = t.normalize();
  const cosA = THREE.MathUtils.clamp((lenA * lenA + d * d - lenB * lenB) / (2 * lenA * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const pp = pole.clone().addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-8) pp.set(0, -1, 0); pp.normalize();
  const elbow = a.clone().addScaledVector(dir, cosA * lenA).addScaledVector(pp, sinA * lenA);
  rotateWorld(upper, _q1.clone().setFromUnitVectors(b.sub(a).normalize(), elbow.clone().sub(a).normalize()));
  const b2 = wpos(lower, new THREE.Vector3()), c2 = wpos(end, new THREE.Vector3());
  const goal = a.addScaledVector(dir, d);
  rotateWorld(lower, new THREE.Quaternion().setFromUnitVectors(c2.sub(b2).normalize(), goal.sub(b2).normalize()));
}
