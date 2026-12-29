// First-person arms: the forearms and hands of the soldier model itself (soldiers/index.js, mesh 'Arms' of the player's
// side: same gloves and sleeves as the soldiers seen in the game), on the weapon in hand. The shoulders stay with the
// camera, the hands follow the weapon through a 2-bone IK, the fingers close on the grip, the handguard, the magazine, the
// bolt... (soldiers/hands.js). Used by the player's weapon (index.js), the killcam and the spectator view (hud/fpview.js)
// and the grenades. The procedural kits' own hands (viewmodel.js) only show if the soldiers could not be loaded.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { soldierAssets, infectedBody } from '../soldiers/index.js';
import { setTop, wquat, setWorldQuat, solveIK } from '../soldiers/ik.js';
import { hold, copyHold, blendHold, handWorld, poseFingers, forearmTwist } from '../soldiers/hands.js';
import { getMaterials, VM_PROJ, VM_POS } from './viewmodel.js';
import { GRIP_TOP, ANCHOR } from './hdskin.js';

const K = 1 / 0.88; // viewmodels are drawn ~14 % larger than life (soldiers/weapons3p.js SCALE): so are the hands
const vm = (c, f, p, curl) => hold([c[0] * K + GRIP_TOP.x, c[1] * K + GRIP_TOP.y, c[2] * K + GRIP_TOP.z], f, p, curl); // c: metres from the top of the grip
const GRIP = vm([0.017, -0.036, 0.021], [0.1, -0.12, -1], [-1, 0.05, -0.3], 'trigger');
const STOCK = vm([0.02, -0.014, 0.015], [0.05, -0.5, -0.86], [-0.9, 0.35, -0.25], 'trigger'); // straight stock (SR-8)
const FIST = vm([0.018, -0.052, 0.018], [0.02, -0.1, -1], [-1, 0.02, -0.22], [50, 62, 30, 54, 66, 30, 56, 68, 32, 60, 68, 32, 30, 34, 26]); // around the handle of the knife
const FIST_L = vm([-0.018, -0.052, 0.018], [-0.02, -0.1, -1], [1, 0.02, -0.22], [50, 62, 30, 54, 66, 30, 56, 68, 32, 60, 68, 32, 30, 34, 26]); // the same, left hand (quickknife.js)
const FOREGRIP = hold([-0.021, -0.028, 0.017], [-0.1, -0.12, -1], [1, 0.05, -0.3], [40, 60, 30, 52, 66, 30, 56, 68, 32, 60, 68, 32, 26, 30, 22]); // around a vertical foregrip, from the palm point (attachparts.js)
const AWAY = hold([-0.35, -0.62, 0.2], [0.4, 0.3, -0.86], [0.8, -0.5, 0.1], 'relax'); // left hand out of view
const SUPPORT = vm([-0.034, -0.046, -0.012], [0.42, -0.25, -0.87], [0.95, 0.12, 0.2], 'support');
const FORE = hold([-0.007, 0.027, 0.01], [0.5, 0.12, -0.86], [0.35, 0.93, 0.05], 'hold'); // from the palm point (hdskin.js: under the handguard)
const ANGLED = hold([-0.007, -0.001, 0.018], [0.42, 0.42, -0.8], [0.35, 0.86, 0.36], 'hold'); // lower, against the slope of the angled grip
const MAG = hold([-0.018, 0.0, 0.014], [0.3, 0.3, -0.9], [0.95, 0.25, 0.25], 'mag'); // from the grab point
const MAG_PISTOL = hold([-0.012, -0.012, 0.012], [0.45, 0.2, -0.87], [0.55, 0.83, 0], 'mag');
const MAG_SIDE = hold([0, -0.02, 0.012], [0.5, 0.12, -0.86], [0.2, 0.97, 0.05], 'mag'); // magazine on the side: held from below
const SHELL = hold([-0.012, -0.028, 0.03], [0.45, 0.35, -0.82], [0.35, 0.93, 0.1], 'pinch');
const KNOB = hold([0.03, -0.004, 0.035], [-0.35, 0.1, -0.93], [-0.8, -0.3, -0.45], 'pinch'); // from the bolt knob
const SHOULDER = { L: new THREE.Vector3(-0.25, -0.43, 0.04), R: new THREE.Vector3(0.27, -0.42, 0.1) }, POLE = { L: new THREE.Vector3(-0.45, -1, 0.1), R: new THREE.Vector3(0.5, -1, 0.1) };
const POUCH_ROT = new THREE.Euler(0.7, 0.2, -0.9);

const mats = {}, _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), I = new THREE.Quaternion();
const HL = copyHold(hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax'), FORE), HR = copyHold(hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax'), GRIP), T = copyHold(hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax'), MAG);

// soldier material for the hands: viewmodel projection / depth (unless world), cloth and leather grain up close
function armsMat(A, world) {
  const key = A.team + world; if (mats[key]) return mats[key];
  const m = A.baseMat.clone(); m.envMapIntensity = 0.7; m.normalScale.set(1.15, 1.15 * Math.sign(m.normalScale.y || 1));
  m.onBeforeCompile = sh => {
    if (!world) { sh.uniforms.uVmProj = VM_PROJ; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uVmProj;').replace('#include <project_vertex>', VM_POS); }
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec2 t = vMapUv * vec2(3072.0, 1536.0), w = fwidth(t); float k = 1.0 - smoothstep(0.35, 1.1, max(w.x, w.y)); // weave, gone before it aliases
        float g = sin(t.x * 6.2832) * sin(t.y * 6.2832); diffuseColor.rgb *= 1.0 + 0.1 * k * g; roughnessFactor = clamp(roughnessFactor + 0.08 * k * g, 0.0, 1.0); }`);
  };
  m.customProgramCacheKey = () => 'fparms' + world;
  return mats[key] = m;
}

// hold points of a weapon. palm: left palm point (vm space), f: hdskin.js fit (magazine, bolt) or null
export function armHolds(id, def, palm, f = null) {
  if (def?.melee) return { left: AWAY, right: FIST, mag: MAG, palm: palm.clone(), bolt: null };
  const pistol = def?.cat === 'pistol', left = copyHold(hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax'), pistol ? SUPPORT : def?.att?.grip === 'grip' || def?.foregrip ? FOREGRIP : def?.att?.grip === 'angled' ? ANGLED : FORE);
  if (!pistol) left.c.add(palm);
  return { left, right: ANCHOR[id]?.straight ? STOCK : GRIP, mag: def?.shell ? SHELL : pistol || def?.gripMag ? MAG_PISTOL : ANCHOR[id]?.pull?.[0] ? MAG_SIDE : MAG, palm: palm.clone(), bolt: f?.bolt || null };
}

// only what the arm bones hold: the few triangles shared with the shoulder and chest would stretch across the view
function trim(mesh) {
  const g = mesh.geometry; if (g.userData.trimmed) return; g.userData.trimmed = true;
  const ok = mesh.skeleton.bones.map(b => /upper_arm|forearm|hand|f_|thumb/.test(b.name)), J = g.attributes.skinIndex, W = g.attributes.skinWeight, idx = g.index.array, out = [];
  const inArm = i => { for (let k = 0; k < 4; k++) if (W.getComponent(i, k) > 0.02 && !ok[J.getComponent(i, k)]) return false; return true; };
  for (let t = 0; t < idx.length; t += 3) if (inArm(idx[t]) && inArm(idx[t + 1]) && inArm(idx[t + 2])) out.push(idx[t], idx[t + 1], idx[t + 2]);
  g.setIndex(out);
}

/** parent: camera (or a group fixed to it). opts.world: drawn with the world projection (grenades) */
export function createArms(ctx, parent, { world = false } = {}) {
  const group = new THREE.Group(); group.name = 'fp-arms'; group.visible = false; parent.add(group);
  const teams = {}; let cur = null;
  function build(A) {
    const root = cloneSkinned(A.armsScene), pivot = new THREE.Group(), by = n => root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n)), scale = world ? 1 : K;
    pivot.rotation.y = Math.PI; pivot.scale.setScalar(scale); pivot.add(root); group.add(pivot);
    root.traverse(o => { if (o.isMesh) { trim(o); o.material = armsMat(A, world); o.frustumCulled = false; o.castShadow = false; o.receiveShadow = true; o.renderOrder = 10; } });
    const a = { pivot, A, scale, S: {} };
    group.updateMatrix(); const mw = group.matrixWorld.clone(); group.matrixWorld.identity(); pivot.updateMatrixWorld(true);
    for (const s of ['L', 'R']) {
      const b = ['upper_arm', 'forearm', 'hand'].map(n => by(`DEF-${n}.${s}`));
      a.S[s] = { b, rest: b.map(o => o.quaternion.clone()), inv: b[0].parent.matrixWorld.clone().invert(), fingers: A.hands[s].joints.map(j => root.getObjectByName(j.name)), lens: A.hands[s].lens.map(x => x * scale), at: new THREE.Vector3() };
    }
    group.matrixWorld.copy(mw);
    return a;
  }
  // one arm: hold h in the frame m / q (group space); weight of the arm hanging out of view when h is null
  function arm(a, s, h, m, q) {
    const S = a.S[s], [up, fa, ha] = S.b, R = a.A.hands[s];
    S.b.forEach((o, i) => o.quaternion.copy(S.rest[i]));
    handWorld(R, h, m, q, _q, _w, a.scale);
    // the shoulder leans in when the hand is out of reach (it is never in view)
    const sh = S.at.copy(SHOULDER[s]), d = _w.distanceTo(sh), max = (S.lens[0] + S.lens[1]) * 0.96; if (d > max) sh.lerp(_w, (d - max) / d);
    up.position.copy(sh).applyMatrix4(S.inv);
    solveIK(up, fa, ha, _w, POLE[s], ...S.lens);
    fa.quaternion.multiply(forearmTwist(wquat(fa, _hq), _q, R.rel, R.armAxis, 0.6, _q2));
    setWorldQuat(ha, _q); poseFingers(R, S.fingers, h.curl);
  }
  const api = {
    group,
    /** picks the side's arms; false while the soldiers are not loaded (the caller keeps the kit's own hands) */
    ready(team = ctx.player?.team) {
      const A = soldierAssets(); if (!A) return false;
      const z = infectedBody(team, ctx), t = z ? 'ZOM' : A[team] ? team : 'ATK'; if (cur !== teams[t] || !cur) { cur = teams[t] ||= build(z || A[t]); for (const k in teams) teams[k].pivot.visible = k === t; }
      return true;
    },
    /** kit: armHolds(); gun: the weapon's group (child of `root`, itself a child of the camera).
     *  st: { h: left hand offset from its rest, mag / pouch: 0..1 hand on a magazine / turned to the belt, pump: metres, reach, lift, back: bolt (0..1), knob, axis } */
    pose(kit, root, gun, st) {
      root.updateMatrix(); gun.updateMatrix(); _m.multiplyMatrices(root.matrix, gun.matrix); _m.decompose(_v, _pq, _s);
      copyHold(HR, kit.right); copyHold(HL, kit.left);
      if (st.reach > 0) { // on the bolt knob, wherever the bolt is
        copyHold(T, KNOB); _v.copy(st.knob); if (st.axis) _v.sub(st.axis).applyAxisAngle(Z, 1.05 * st.lift).add(st.axis); _v.z += 0.09 * st.back;
        T.c.add(_v); blendHold(HR, T, st.reach);
      }
      if (st.h) {
        HL.c.add(st.h); const u = st.mag || 0;
        if (u > 0) { copyHold(T, kit.mag); _q.slerpQuaternions(I, _pouch, st.pouch || 0); T.c.applyQuaternion(_q).add(kit.palm).add(st.h); T.f.applyQuaternion(_q); T.p.applyQuaternion(_q); blendHold(HL, T, u); }
      }
      HL.c.z += st.pump || 0;
      this.solve(HL, HR, _m, _pq);
    },
    /** quick knife, after pose(): the left hand between the weapon (k 0) and the handle of the blade (k 1). blade: child of the camera */
    stab(kit, root, gun, blade, k) {
      _m.multiplyMatrices(root.matrix, gun.matrix); _m.decompose(_v, _pq, _s); copyHold(HL, kit.left); inFrame(HL, _m, _pq);
      blade.updateMatrix(); copyHold(T, FIST_L); inFrame(T, blade.matrix, blade.quaternion);
      this.solve(blendHold(HL, T, k), null, ID, I);
    },
    /** both hands at given holds (null: that arm is hidden below the view) */
    solve(left, right, m, q) {
      const mw = _mw.copy(group.matrixWorld); group.matrixWorld.identity(); setTop(group);
      if (left) arm(cur, 'L', left, m, q); if (right) arm(cur, 'R', right, m, q);
      setTop(null); group.matrixWorld.copy(mw);
    },
  };
  return api;
}
const ID = new THREE.Matrix4(), inFrame = (h, m, q) => { h.c.applyMatrix4(m); h.f.applyQuaternion(q); h.p.applyQuaternion(q); };
const _pq = new THREE.Quaternion(), _mw = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1), _pouch = new THREE.Quaternion().setFromEuler(POUCH_ROT);

// the kit's procedural hands (gloves and sleeves), hidden once the real arms are in
export function hideKitHands(kitVm) {
  const M = getMaterials(), set = new Set([M.glove, M.gloveDark, M.sleeve]);
  kitVm.rifle.traverse(o => { if (o.isMesh && set.has(o.material)) o.visible = false; });
}
export const pouchTurn = (k, out) => out.slerpQuaternions(I, _pouch, k);
