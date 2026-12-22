// Hands of the soldiers' skeleton (third person: soldiers/index.js, first person: weapon/arms.js). Both hands are posed the
// same way from a small target: where the palm rests on the weapon, where the hand points, where the palm faces and how
// much each finger is bent. Targets are written in the weapon's frame (barrel -Z, up +Y) and can be blended.
import * as THREE from 'three';

const sanitize = n => THREE.PropertyBinding.sanitizeNodeName(n), D2R = Math.PI / 180;
export const FINGERS = ['f_index', 'f_middle', 'f_ring', 'f_pinky', 'thumb'];

// finger bends, degrees per joint: index, middle, ring, pinky, thumb (3 joints each)
export const CURL = {
  relax:   [14, 18, 10, 18, 22, 12, 22, 26, 14, 26, 28, 14, 8, 10, 6],
  trigger: [16, 44, 22, 52, 66, 30, 56, 68, 32, 60, 68, 32, 24, 26, 18],   // pistol grip, index on the trigger
  hold:    [34, 40, 24, 36, 44, 26, 40, 46, 26, 44, 48, 26, 8, 14, 10],    // cupped under a handguard / pump
  support: [46, 54, 26, 48, 56, 28, 50, 56, 28, 54, 56, 28, 10, 10, 6],    // second hand over the first one (pistols)
  mag:     [36, 44, 24, 40, 48, 26, 44, 50, 26, 50, 50, 26, 26, 22, 14],   // around a magazine
  pinch:   [44, 40, 18, 48, 48, 24, 56, 56, 28, 60, 60, 30, 30, 20, 14],   // bolt knob, charging handle, one round
};

// rest data of both hands. bone(name) -> Object3D, skeleton in its rest pose with up-to-date world matrices
export function handRig(bone) {
  const rig = {}, wp = (o, v = new THREE.Vector3()) => o.getWorldPosition(v), wq = o => o.getWorldQuaternion(new THREE.Quaternion());
  for (const s of ['L', 'R']) {
    const h = bone(`DEF-hand.${s}`), b = n => bone(`DEF-${n}.${s}`), H = wp(h), inv = wq(h).invert();
    const along = wp(b('f_middle.01')).sub(H), len = along.length(); along.normalize();
    const toPinky = wp(b('f_pinky.01')).sub(wp(b('f_index.01'))).normalize();
    // the relaxed fingers bend towards the palm: that tells its side
    const palm = along.clone().cross(toPinky).normalize(), tip = wp(b('f_middle.03')).sub(wp(b('f_middle.01')));
    if (palm.dot(tip) < 0) palm.negate();
    const joints = [];
    for (const f of FINGERS) for (const i of ['01', '02', '03']) {
      const o = b(`${f}.${i}`), n = o.children.find(c => c.isBone && /\d/.test(c.name)), dir = (n ? wp(n).sub(wp(o)) : wp(o).sub(wp(o.parent))).normalize();
      const goal = f === 'thumb' ? palm.clone().multiplyScalar(0.75).add(toPinky.clone().multiplyScalar(0.65)).normalize() : palm;
      joints.push({ name: sanitize(`DEF-${f}.${i}.${s}`), rest: o.quaternion.clone(), axis: dir.clone().cross(goal).normalize().applyQuaternion(wq(o).invert()) });
    }
    rig[s] = { finger: along.clone().applyQuaternion(inv), palm: palm.clone().applyQuaternion(inv), joints,
      // middle of the palm surface, hand space
      centre: along.clone().multiplyScalar(len * 0.72).addScaledVector(palm, 0.021).applyQuaternion(inv) };
  }
  return rig;
}

const V = a => new THREE.Vector3(...a);
// a target: c = palm rest point, f = direction of the hand (wrist -> knuckles), p = where the palm faces, curl
export const hold = (c, f, p, curl) => ({ c: V(c), f: V(f).normalize(), p: V(p).normalize(), curl: Float32Array.from(CURL[curl] || curl) });
export const copyHold = (o, a) => { o.c.copy(a.c); o.f.copy(a.f); o.p.copy(a.p); o.curl.set(a.curl); return o; };
export function blendHold(o, b, k) { // o -> b
  if (k <= 0) return o; if (k >= 1) return copyHold(o, b);
  o.c.lerp(b.c, k); o.f.lerp(b.f, k).normalize(); o.p.lerp(b.p, k).normalize();
  for (let i = 0; i < 15; i++) o.curl[i] += (b.curl[i] - o.curl[i]) * k;
  return o;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
// world quaternion mapping local axes (f, p) onto world axes (F, P)
export function alignQuat(f, p, F, P, out) {
  const lz = _a.crossVectors(f, p).normalize(), lp = _b.crossVectors(lz, f).normalize(); _m1.makeBasis(f, lp, lz);
  const wz = _c.crossVectors(F, P).normalize(), wp = _d.crossVectors(wz, F).normalize(); _m2.makeBasis(F, wp, wz);
  return out.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
}
const _F = new THREE.Vector3(), _P = new THREE.Vector3();
// hold (frame q / matrix m) -> world orientation of the hand bone (qOut) and wrist position (pOut); k = size of the hand
export function handWorld(R, h, m, q, qOut, pOut, k = 1) {
  alignQuat(R.finger, R.palm, _F.copy(h.f).applyQuaternion(q), _P.copy(h.p).applyQuaternion(q), qOut);
  pOut.copy(h.c).applyMatrix4(m); return pOut.sub(_F.copy(R.centre).multiplyScalar(k).applyQuaternion(qOut));
}
// bones: the 15 joints of the hand, same order as R.joints
export function poseFingers(R, bones, curl) {
  for (let i = 0; i < 15; i++) if (bones[i]) bones[i].quaternion.copy(R.joints[i].rest).multiply(_q.setFromAxisAngle(R.joints[i].axis, curl[i] * D2R));
}
// share of the wrist's twist (about the forearm) taken by the forearm bone, so the cuff does not wring.
// fq = forearm world quaternion (after IK), hq = wanted hand world quaternion, rel = rest hand quaternion in the forearm.
export function forearmTwist(fq, hq, rel, axis, k, out) {
  _q.copy(fq).multiply(rel); _q2.copy(hq).multiply(_q.invert()); // world rotation from the untwisted hand to the wanted one
  const d = _q2.x * axis.x + _q2.y * axis.y + _q2.z * axis.z; let a = 2 * Math.atan2(d, _q2.w);
  if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI;
  return out.setFromAxisAngle(axis, a * k);
}
