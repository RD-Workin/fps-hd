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
// its rear (butt / back of the slide) on the procedural body's rear, centred in x / y; per-weapon nudges in FIT
const VM_K = 1 / 0.88;
export const FIT = { // dz (+ = towards the camera), dy, scale multiplier
  frelon: { dz: -0.06, dy: 0.0, s: 1 }, vega: { dz: -0.03, dy: 0.0, s: 1 }, c2: { dz: 0.0, dy: 0.0, s: 1 }, kr7: { dz: 0.0, dy: 0.0, s: 1 },
  // pistols: slide top on the procedural slide top (their grip / hand sit lower than the centre of the box)
  p9: { top: true, dy: -0.005 }, g45: { top: true, dy: -0.005 }, m50: { top: true, dy: -0.005 },
};
// inverse of the model's placement frame: translation only (meshopt quantization puts a dequantization scale on the
// mesh node itself, which must stay in the mesh matrix)
export function frameInv(src) {
  src.updateWorldMatrix(true, true);
  return new THREE.Matrix4().makeTranslation(-src.matrixWorld.elements[12], -src.matrixWorld.elements[13], -src.matrixWorld.elements[14]);
}
export function fitMatrix(src, box, id, k0 = VM_K) {
  const sb = new THREE.Box3().setFromObject(src).applyMatrix4(frameInv(src)); // model space
  const f = FIT[id] || {}, k = k0 * (f.s ?? 1);
  box.getCenter(_c); sb.getCenter(_v);
  const tx = _c.x - _v.x * k, ty = (f.top ? box.max.y - sb.max.y * k : _c.y - _v.y * k) + (f.dy || 0), tz = box.max.z - sb.max.z * k + (f.dz || 0);
  return { m: new THREE.Matrix4().makeTranslation(tx, ty, tz).multiply(new THREE.Matrix4().makeScale(k, k, k)), k, top: ty + sb.max.y * k };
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
  const { m, top } = fitMatrix(src, box, id);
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
