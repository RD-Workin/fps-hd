// HD look for the arsenal (public/assets/weapons/weapons.glb, built by scripts/gfx/weapons_hd/export.py from CC0 models):
// the procedural kits keep doing everything (hands, reload / pump / bolt animation pivots, muzzle, ejection, ADS); only
// their gun body is swapped for the HD model, at life size, rear and centre on the procedural body (fitMatrix).
// The procedural moving parts (magazine, charging handle, slide, pump, bolt) are hidden: the HD body carries its own.
// 'w_<id>' = first person (viewmodel depth patch), 'w3_<id>' = third person (soldiers, weapons3p.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { patchViewmodel, getMaterials } from './viewmodel.js';

const URL = (import.meta.env?.BASE_URL ?? '/') + 'assets/weapons/weapons.glb';
let lib = null;
export const hdWeapons = (typeof location !== 'undefined' && /[?&]hd=0\b/.test(location.search)) ? Promise.resolve(null)
  : new Promise(res => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(URL, g => {
    lib = {};
    g.scene.updateMatrixWorld(true);
    for (const o of g.scene.children) {
      const m = o.name.match(/^(w3?)_(.+)$/); if (!m) continue;
      (lib[m[2]] ||= {})[m[1]] = o;
    }
    res(lib);
  }, undefined, e => { console.warn('[weapon] HD models unavailable', e); res(null); }));
export const hdLib = () => lib;

const HAND = () => { const M = getMaterials(); return new Set(['glove', 'gloveDark', 'sleeve', 'reticle', 'sightDot'].map(k => M[k]).filter(Boolean)); };
const _b = new THREE.Box3(), _v = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3();

// box of the gun body meshes in `root` space (hands, flash, the given moving parts skipped)
export function bodyBox(root, skip, hand = HAND()) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4(), box = new THREE.Box3(), meshes = [];
  const walk = o => {
    if (skip.has(o)) return;
    if (o.isMesh && o.material && !hand.has(o.material) && o.material.blending !== THREE.AdditiveBlending && !o.userData.hd) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.union(_b.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); meshes.push(o);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return { box, meshes };
}
// HD model (barrel -Z, up +Y) at life size x VM_K (viewmodels are drawn ~14 % larger than life, weapons3p.js SCALE),
// placed by its own hand points so that both hands really hold it (first person and soldiers):
//  grip = top of the pistol grip, where the web of the right hand sits -> the kits' grip top (GRIP_TOP, viewmodel space)
//  fore = under the handguard / pump / foregrip, where the left palm goes (null: pistols, left hand cups the right one)
// measured on side silhouettes of each model: [along the barrel (+ = muzzle), up], metres from the model's bbox centre
const VM_K = 1 / 0.88;
export const GRIP_TOP = new THREE.Vector3(0, -0.0525, 0.084);
export const ANCHOR = {
  rifle:   { grip: [-0.155, 0.03], fore: [0.12, 0.055] },
  enclume: { grip: [-0.13, 0.035], fore: [0.10, 0.065] },
  kr7:     { grip: [-0.195, 0.01], fore: [0.08, 0.055] },
  c2:      { grip: [-0.07, 0.005], fore: [0.10, -0.02] },
  sr3:     { grip: [-0.075, 0.0], fore: [0.09, -0.01] },
  sniper:  { grip: [-0.14, -0.01], fore: [0.15, -0.02] },
  brisant: { grip: [-0.255, 0.015], fore: [0.08, 0.03] },
  frelon:  { grip: [-0.05, 0.045], fore: [0.045, 0.05] },
  vega:    { grip: [-0.15, 0.025], fore: [-0.02, 0.05] },
  p9:      { grip: [-0.04, 0.0], fore: null },
  g45:     { grip: [-0.07, 0.0], fore: null },
  m50:     { grip: [-0.065, 0.0], fore: null },
};
// inverse of the model's placement frame: translation only (meshopt quantization puts a dequantization scale on the
// mesh node itself, which must stay in the mesh matrix)
export function frameInv(src) {
  src.updateWorldMatrix(true, true);
  return new THREE.Matrix4().makeTranslation(-src.matrixWorld.elements[12], -src.matrixWorld.elements[13], -src.matrixWorld.elements[14]);
}
// anchor -> model space (glTF: up +Y, barrel -Z)
const anchorPt = (sb, a) => sb.getCenter(new THREE.Vector3()).add(new THREE.Vector3(0, a[1], -a[0]));
// placement of the HD model in viewmodel space: { m (model -> vm), top (sight height), fore (left palm point, vm) }
export function fitMatrix(src, id, k = VM_K) {
  const sb = new THREE.Box3().setFromObject(src).applyMatrix4(frameInv(src)); // model space
  const A = ANCHOR[id] || { grip: [-0.15, 0.0], fore: null };
  const g = anchorPt(sb, A.grip);
  const m = new THREE.Matrix4().makeTranslation(GRIP_TOP.x, GRIP_TOP.y, GRIP_TOP.z).multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-g.x, -g.y, -g.z));
  // muzzle: centre of the vertices in the front 2 cm
  const fi = frameInv(src), v = new THREE.Vector3(), mz = new THREE.Vector3(); let n = 0;
  src.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, w = new THREE.Matrix4().multiplyMatrices(fi, o.matrixWorld);
    for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(w); if (v.z < sb.min.z + 0.02) { mz.add(v); n++; } } });
  if (n) mz.divideScalar(n).setZ(sb.min.z); else mz.set(0, g.y + 0.04, sb.min.z);
  return { m, top: GRIP_TOP.y + (sb.max.y - g.y) * k, fore: A.fore ? anchorPt(sb, A.fore).applyMatrix4(m) : null, muzzle: mz.applyMatrix4(m) };
}

const vmMats = new Map();
const vmMat = src => { if (!vmMats.has(src)) { const m = patchViewmodel(src.clone()); m.envMapIntensity = 1.1; vmMats.set(src, m); } return vmMats.get(src); };

// swap the first-person body of a kit; returns the new sight height (or null)
export function skinViewmodel(vm, id, L = lib) {
  const src = L?.[id]?.w; if (!src || vm.hd) return null;
  const moving = [vm.mag, vm.magFresh, vm.charger, vm.pump, vm.bolt].filter(Boolean);
  const skip = new Set([vm.leftHand, vm.rightHand, vm.flash, vm.muzzle, vm.reticle, ...moving].filter(Boolean));
  const { box, meshes } = bodyBox(vm.rifle, skip);
  if (box.isEmpty()) return null;
  const procTop = box.max.y;
  const { m, top, fore, muzzle } = fitMatrix(src, id);
  if (vm.muzzle) vm.muzzle.position.copy(muzzle);
  // left hand onto the HD handguard: its meshes move in an inner group (the hand group itself is animated by the reload)
  if (fore && vm.leftHand) {
    const M = getMaterials(), pad = vm.leftHand.children.find(o => o.material === M.gloveDark) || vm.leftHand;
    vm.rifle.updateMatrixWorld(true);
    const palm = new THREE.Box3().setFromObject(pad).getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(vm.rifle.matrixWorld).invert());
    const inner = new THREE.Group(); inner.name = 'hd-hand';
    for (const c of [...vm.leftHand.children]) inner.add(c);
    inner.position.copy(fore).sub(palm).applyQuaternion(vm.leftHand.quaternion.clone().invert());
    vm.leftHand.add(inner);
  }
  const hd = new THREE.Group(); hd.name = 'hd-' + id; hd.matrixAutoUpdate = false; hd.matrix.copy(m);
  const fi = frameInv(src);
  src.traverse(o => { if (o.isMesh) {
    const c = new THREE.Mesh(o.geometry, Array.isArray(o.material) ? o.material.map(vmMat) : vmMat(o.material));
    c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld).premultiply(fi); // relative to the model root
    c.frustumCulled = false; c.renderOrder = 10; c.receiveShadow = true; c.userData.hd = true; hd.add(c);
  } });
  vm.rifle.add(hd);
  for (const o of meshes) o.visible = false;
  for (const g of moving) g.traverse(o => { if (o.isMesh) o.visible = false; });
  vm.hd = hd;
  return (vm.sightY || 0) + THREE.MathUtils.clamp(top - procTop, -0.03, 0.03);
}
