// HD look for the arsenal (public/assets/weapons/*.glb, built by scripts/gfx/{weapons_hd,arsenal_hd,sniper_hd} from CC0 models):
// the procedural kits keep doing everything (hands, reload / pump / bolt animation pivots, muzzle, ejection, ADS); only
// their gun body is swapped for the HD model, at life size, rear and centre on the procedural body (fitMatrix).
// The procedural moving parts (magazine, charging handle, slide, pump, bolt) are hidden: the HD body carries its own.
// 'w_<id>' = first person (viewmodel depth patch), 'w3_<id>' = third person (soldiers, weapons3p.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { track } from '../core/loading.js';
import { patchViewmodel, getMaterials } from './viewmodel.js';
import { reticleMesh } from './reticle.js';
import { PLAYING } from '../world/maps/index.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/weapons/';
// weapons.glb = NV-4, G45, M50; arsenal.glb = eight others and arsenal2.glb = the thirteen variants (scripts/gfx/arsenal_hd), sniper.glb = the SR-8
// (scripts/gfx/sniper_hd): textured models with their moving parts as named meshes (NAMED below). A weapon whose file fails to
// load keeps its procedural kit.
const loadGlb = f => new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(BASE + f, res, track(f), rej));
let lib = null, sights = null, few = null; // few: scene of attach3p.glb, the attachments of the soldiers
export const attachLib = () => few;
// sights: scene of optics.glb (attachments, scripts/gfx/optics), null = weapons keep their own sights
let begin; // in the menus the models are only fetched for the pages of the classes: wantWeapons()
export const hdWeapons = (typeof location !== 'undefined' && /[?&]hd=0\b/.test(location.search)) ? Promise.resolve(null)
  : new Promise(r => { begin = r; }).then(() => Promise.all([loadGlb('weapons.glb'), ...['arsenal.glb', 'arsenal2.glb', 'sniper.glb', 'optics.glb', 'attach3p.glb'].map(f => loadGlb(f).catch(e => { console.warn('[weapon]', f, 'unavailable', e); return null; }))])).then(([g, ...named]) => {
    few = named.pop()?.scene || null; sights = named.pop()?.scene || null;
    const L = {};
    fixHeightMaps(g.scene);
    g.scene.updateMatrixWorld(true);
    for (const o of g.scene.children) {
      const m = o.name.match(/^(w3?)_(.+)$/); if (!m) continue;
      dropStrays(o);
      (L[m[2]] ||= {})[m[1]] = o;
    }
    for (const q of named) {
      if (!q) continue;
      q.scene.updateMatrixWorld(true);
      for (const id in NAMED) {
        const w = q.scene.getObjectByName('w_' + id), w3 = q.scene.getObjectByName('w3_' + id); if (!w || !w3) continue;
        L[id] = { w, w3 }; ANCHOR[id] = NAMED[id].anchor; VM_FIT[id] = NAMED[id].fit;
      }
    }
    return lib = L;
  }).catch(e => { console.warn('[weapon] HD models unavailable', e); return null; });
export const wantWeapons = () => begin?.();
if (PLAYING) wantWeapons();
export const hdLib = () => lib, opticsLib = () => sights;
// The M50 Magnum's source model ships HEIGHT maps (grey, ~127) in the normal-map slot of its slide, frame and grip. Read
// as a normal map, grey 127 decodes to a ~zero vector: normalize(0) is NaN on real GPUs (Metal / D3D; the software
// renderer returns 0), the NaN pixels on the gun go through the bloom blur and black out a large area of the screen
// that follows the gun. A height map is a bump map: moved to that slot (flat ones then simply do nothing).
function fixHeightMaps(root) {
  const done = new Set();
  root.traverse(o => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if (done.has(m) || !m.normalMap || !/height/i.test(m.normalMap.name || '')) continue;
      done.add(m); m.bumpMap = m.normalMap; m.bumpScale = 1; m.normalMap = null; m.needsUpdate = true;
    }
  });
}
// tiny loose blocks sticking out sideways from a model (m50: a 16-triangle box 2 cm left of the frame) are dropped: they
// read as a floating box in first person and shift the bbox centre the model is placed by
function dropStrays(root) {
  const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
  const tris = o => (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  const box = o => new THREE.Box3().setFromObject(o), main = new THREE.Box3();
  for (const o of meshes) if (tris(o) > 100) main.union(box(o));
  if (main.isEmpty()) return;
  for (const o of meshes) { const b = box(o); if (tris(o) <= 24 && (b.min.x < main.min.x - 0.01 || b.max.x > main.max.x + 0.01)) o.parent.remove(o); }
}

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
//  straight: true = straight stock, the right hand holds its neck; pull = [x, y, z] way the magazine comes out (default: down)
export const ANCHOR = {
  rifle:   { grip: [-0.155, 0.03], fore: [0.12, 0.055] },
  g45:     { grip: [-0.07, 0.0], fore: null },
  m50:     { grip: [-0.065, 0.0], fore: null },
};
// First person only (anchor coordinates, as ANCHOR; soldiers keep ANCHOR.fore for their arm IK):
//  palm  = underside of the handguard / pump where the left palm rests (the hand's pad goes just below it)
//  sight = [rear, front]: rear aperture / notch centre and front post tip (scopes: eyepiece and objective centre).
//          ADS turns and moves the gun so that this line is the view axis (front post on the crosshair).
//  mag   = [along0, along1, up0, up1] box of the magazine: loose parts of the model inside it, plus (cut) the triangles of
//          the other parts inside it below `cut` (magazines modelled in one piece with the receiver), become the animated mag
// measured on side views of weapons.glb (scripts/weapons/lab, lab.side(id, window, magBox))
export const VM_FIT = {
  rifle:   { palm: [0.10, 0.034], sight: [[-0.171, 0.128], [0.236, 0.129]], mag: [-0.095, 0.005, -0.14, 0.06] },
  g45:     { palm: null, sight: [[-0.07, 0.076], [0.10, 0.075]], mag: [-0.11, -0.02, -0.08, 0.05], minTris: 30 },
  m50:     { palm: null, sight: [[-0.075, 0.076], [0.13, 0.078]], mag: [-0.11, -0.04, -0.083, -0.065], minTris: 100, procMag: true },
};
// Models with named moving parts (arsenal.glb, sniper.glb): points in the model's OWN axes (own: bore on x = 0), not from its
// bbox centre; `named`: meshes mag, slide / charger, pump, bolt, bolt_handle are the moving parts. They are added to the two tables above.
//  bolt = [along, up] of the bolt axis, knob = [along, up, right] of its handle knob (right hand while the bolt is worked)
//  muzzle = [along, up] of the end of the barrel, for a model where something else is further forward (folded bipod)
//  dot: radius of the red dot drawn at the front sight point (red-dot sights)
//  straight: stock without a pistol grip; pull: direction the magazine comes out (default down)
const own = (anchor, fit) => ({ anchor: { own: true, ...anchor }, fit: { named: true, ...fit } });
const NAMED = {
  sniper: own({ grip: [-0.335, 0.0], fore: [0.02, 0.02], straight: true },
    { palm: [0.02, 0.026], sight: [[-0.256, 0.086], [-0.155, 0.086]], mag: [-0.245, -0.155, -0.045, 0.004], bolt: [-0.225, 0.0507], knob: [-0.2246, 0.0225, 0.036] }),
  p9: own({ grip: [-0.02, 0.03], fore: null }, { palm: null, sight: [[-0.015, 0.078], [0.165, 0.077]], mag: [-0.03, 0.03, -0.052, 0.03] }),
  frelon: own({ grip: [-0.165, -0.045], fore: [0.21, 0.0], pull: [-1, 0, 0] }, { palm: [0.21, -0.021], sight: [[-0.131, 0.034], [0.177, 0.033]], mag: [0.117, 0.148, -0.009, 0.009] }),
  vega: own({ grip: [0.047, -0.039], fore: [0.172, -0.034] }, { palm: [0.165, -0.03], sight: [[-0.026, 0.0885], [0.163, 0.0885]], mag: [-0.132, -0.043, -0.196, -0.1] }),
  brisant: own({ grip: [-0.205, -0.05], fore: [0.05, -0.025] }, { palm: [0.05, -0.042], sight: [[0.028, 0.0155], [0.306, 0.0145]], mag: null }), // default hold: a hand on the neck of the stock would hide the low sights
  enclume: own({ grip: [-0.175, -0.055], fore: [0.12, -0.012] }, { palm: [0.14, -0.034], sight: [[0.028, 0.045], [0.52, 0.045]], mag: [-0.031, 0.121, -0.204, -0.05] }),
  c2: own({ grip: [-0.085, -0.06], fore: [0.2, -0.015] }, { palm: [0.2, -0.037], sight: [[0.015, 0.051], [0.037, 0.051]], dot: 0.0007, mag: [0.016, 0.103, -0.205, -0.08] }),
  kr7: own({ grip: [-0.175, -0.055], fore: [0.12, -0.012] }, { palm: [0.13, -0.034], sight: [[0.028, 0.045], [0.39, 0.045]], mag: [-0.067, 0.078, -0.202, -0.06] }),
  sr3: own({ grip: [-0.245, -0.045], fore: [0.06, -0.02], straight: true }, { palm: [0.06, -0.034], sight: [[-0.205, 0.0465], [-0.005, 0.0465]], mag: [-0.149, -0.078, -0.08, -0.045], bolt: [-0.2, 0.001], knob: [-0.206, -0.002, 0.024] }),
};
// thirteen variants (arsenal2.glb): read off the coordinates of scripts/gfx/arsenal_hd/models.py
Object.assign(NAMED, {
  faucon: own({ grip: [0.075, -0.052], fore: [0.25, -0.019] }, { palm: [0.25, -0.041], sight: [[0.02, 0.062], [0.322, 0.062]], mag: [-0.108, -0.012, -0.201, -0.078] }),
  mistral: own({ grip: [-0.158, -0.054], fore: [0.18, -0.010] }, { palm: [0.19, -0.031], sight: [[-0.135, 0.064], [0.305, 0.064]], mag: [-0.018, 0.08, -0.186, -0.078] }),
  guepard: own({ grip: [-0.152, -0.05], fore: [0.175, -0.008] }, { palm: [0.178, -0.03], sight: [[-0.13, 0.054], [0.2615, 0.052]], mag: [0.044, 0.132, -0.2, -0.054] }),
  rafale: own({ grip: [-0.062, -0.046], fore: [0.085, -0.095], pull: [0, 1, 0] }, { palm: [0.085, -0.118], sight: [[0.03, 0.09], [0.1, 0.09]], dot: 0.0009, mag: [-0.193, 0.019, 0.034, 0.036] }),
  vipere: own({ grip: [-0.08, -0.044], fore: [0.113, -0.06], pull: [0, -0.966, 0.259] }, { palm: [0.113, -0.05], sight: [[-0.128, 0.066], [0.162, 0.066]], mag: [-0.13, -0.05, -0.23, -0.15] }),
  trident: own({ grip: [-0.142, -0.052], fore: [0.215, -0.012] }, { palm: [0.215, -0.041], sight: [[-0.09, 0.0865], [0.13, 0.0865]], mag: [-0.007, 0.093, -0.197, -0.072] }),
  murene: own({ grip: [-0.122, -0.048], fore: [0.13, -0.012] }, { palm: [0.13, -0.042], sight: [[-0.112, 0.065], [0.18, 0.065]], mag: [0, 0.067, -0.199, -0.066] }),
  orage: own({ grip: [-0.128, -0.052], fore: [0.18, -0.002] }, { palm: [0.2, -0.023], sight: [[-0.1625, 0.0735], [0.1225, 0.0735]], mag: [-0.017, 0.078, -0.186, -0.076] }),
  colosse: own({ grip: [-0.198, -0.054], fore: [0.16, -0.028] }, { palm: [0.2, -0.05], sight: [[-0.22, 0.069], [0.13, 0.069]], mag: [-0.034, 0.081, -0.15, -0.064], bolt: [-0.19, 0], knob: [-0.1975, -0.0235, 0.055] }),
  tonnerre: own({ grip: [-0.14, -0.056], fore: [0.18, -0.026] }, { palm: [0.2, -0.048], sight: [[-0.115, 0.064], [0.335, 0.064]], mag: [-0.011, 0.098, -0.212, -0.066] }),
  rempart: own({ grip: [-0.176, -0.058], fore: [0.21, -0.028], muzzle: [0.574, 0.004] }, { palm: [0.23, -0.05], sight: [[-0.08, 0.072], [0.372, 0.072]], mag: [-0.036, 0.109, -0.15, -0.045] }),
  guepe: own({ grip: [-0.06, -0.026], fore: null }, { palm: null, sight: [[-0.055, 0.0235], [0.145, 0.0235]], mag: [-0.09, -0.01, -0.18, -0.006] }),
  lynx: own({ grip: [-0.06, -0.026], fore: null }, { palm: null, sight: [[-0.058, 0.033], [-0.021, 0.033]], dot: 0.0008, mag: [-0.09, -0.01, -0.14, -0.006] }),
});
// inverse of the model's placement frame: translation only (meshopt quantization puts a dequantization scale on the
// mesh node itself, which must stay in the mesh matrix)
export function frameInv(src) {
  src.updateWorldMatrix(true, true);
  return new THREE.Matrix4().makeTranslation(-src.matrixWorld.elements[12], -src.matrixWorld.elements[13], -src.matrixWorld.elements[14]);
}
// anchor -> model space (glTF: up +Y, barrel -Z)
const anchorPt = (sb, a, own = false) => (own ? new THREE.Vector3() : sb.getCenter(new THREE.Vector3())).add(new THREE.Vector3(a[2] ?? 0, a[1], -a[0]));
// placement of the HD model in viewmodel space: { m (model -> vm), top (sight height), fore (left palm point, vm) }
export function fitMatrix(src, id, k = VM_K) {
  const sb = new THREE.Box3().setFromObject(src).applyMatrix4(frameInv(src)); // model space
  const A = ANCHOR[id] || { grip: [-0.15, 0.0], fore: null };
  const g = anchorPt(sb, A.grip, A.own);
  const m = new THREE.Matrix4().makeTranslation(GRIP_TOP.x, GRIP_TOP.y, GRIP_TOP.z).multiply(new THREE.Matrix4().makeScale(k, k, k))
    .multiply(new THREE.Matrix4().makeTranslation(-g.x, -g.y, -g.z));
  // muzzle: centre of the vertices in the front 2 cm
  const fi = frameInv(src), v = new THREE.Vector3(), mz = new THREE.Vector3(); let n = 0;
  src.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, w = new THREE.Matrix4().multiplyMatrices(fi, o.matrixWorld);
    for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(w); if (v.z < sb.min.z + 0.02) { mz.add(v); n++; } } });
  if (A.muzzle) mz.copy(anchorPt(sb, A.muzzle, A.own)); else if (n) mz.divideScalar(n).setZ(sb.min.z); else mz.set(0, g.y + 0.04, sb.min.z);
  return { m, sb, top: GRIP_TOP.y + (sb.max.y - g.y) * k, fore: A.fore ? anchorPt(sb, A.fore, A.own).applyMatrix4(m) : null, muzzle: mz.applyMatrix4(m) };
}

// split each mesh of an HD model into body / magazine index buffers (same vertex buffers): see VM_FIT.mag.
// Returns Map(mesh -> { body, mag }) (mag null when nothing selected); cached per model.
const partName = o => o.name.replace(/^lo_|_\d+$/g, ''); // named moving parts (NAMED); the loader numbers repeated names
const splits = new Map();
export function splitMag(src, id) {
  if (splits.has(src)) return splits.get(src);
  const F = VM_FIT[id], out = new Map(); splits.set(src, out);
  const fi = frameInv(src), sb = new THREE.Box3().setFromObject(src).applyMatrix4(fi), c = sb.getCenter(new THREE.Vector3()), v = new THREE.Vector3();
  src.traverse(o => {
    if (!o.isMesh) return;
    if (F?.named) { out.set(o, partName(o) === 'mag' ? { body: null, mag: o.geometry } : { body: o.geometry, mag: null }); return; }
    if (!F?.mag) { out.set(o, { body: o.geometry, mag: null }); return; }
    const [a0, a1, u0, u1] = F.mag, cut = F.cut ?? null, minTris = F.minTris ?? 12, tol = 0.004;
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, ix = i => I ? I.getX(i) : i;
    const m = new THREE.Matrix4().multiplyMatrices(fi, o.matrixWorld);
    const A = new Float32Array(P.count), U = new Float32Array(P.count);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); A[i] = -(v.z - c.z); U[i] = v.y - c.y; }
    // loose parts: union-find over welded positions
    const key = new Map(), wid = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { const k = `${P.getX(i).toFixed(5)},${P.getY(i).toFixed(5)},${P.getZ(i).toFixed(5)}`; let w = key.get(k); if (w === undefined) key.set(k, w = key.size); wid[i] = w; }
    const par = new Int32Array(key.size); for (let i = 0; i < par.length; i++) par[i] = i;
    const f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let t = 0; t < n; t += 3) { const r = f(wid[ix(t)]); par[f(wid[ix(t + 1)])] = r; par[f(wid[ix(t + 2)])] = r; }
    const comp = new Map(); // root -> { tris, inside }
    for (let t = 0; t < n; t += 3) {
      const r = f(wid[ix(t)]); let e = comp.get(r); if (!e) comp.set(r, e = { tris: 0, inside: true });
      e.tris++;
      if (e.inside) for (let k = 0; k < 3; k++) { const i = ix(t + k); if (A[i] < a0 - tol || A[i] > a1 + tol || U[i] < u0 - tol || U[i] > u1 + tol) { e.inside = false; break; } }
    }
    const body = [], mag = [];
    for (let t = 0; t < n; t += 3) {
      const e = comp.get(f(wid[ix(t)]));
      let inMag = e.inside && e.tris >= minTris;
      if (!inMag && cut !== null) {
        const i0 = ix(t), i1 = ix(t + 1), i2 = ix(t + 2), ca = (A[i0] + A[i1] + A[i2]) / 3, cu = (U[i0] + U[i1] + U[i2]) / 3;
        inMag = ca > a0 && ca < a1 && cu > u0 && cu < Math.min(u1, cut);
      }
      (inMag ? mag : body).push(ix(t), ix(t + 1), ix(t + 2));
    }
    const sub = idx => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(idx); q.boundingBox = g.boundingBox; q.boundingSphere = g.boundingSphere; return q; };
    out.set(o, mag.length ? { body: sub(body), mag: sub(mag) } : { body: g, mag: null });
  });
  return out;
}

// aim of a fitted kit (skinViewmodel result): ADS position [x, y, z] of the viewmodel root and its pitch, so that the sight
// line is the view axis (front post on the crosshair), eye `adsEyeGrip` m behind the grip (default 0.13, pistols 0.3),
// never closer than 8 cm to the rear sight / eyepiece. Shared by the player's weapon and the killcam / spectator views.
export function aimFit(def, f) {
  if (!f?.rear || !f?.front) return null;
  const d = new THREE.Vector3().subVectors(f.front, f.rear), th = Math.atan(d.y / d.z);
  const r = f.rear.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), th);
  const relief = Math.max(0.08, GRIP_TOP.z - r.z + (def?.adsEyeGrip ?? (def?.cat === 'pistol' ? 0.3 : 0.13)));
  return { ads: [-r.x, -r.y, -relief - r.z], pitch: th };
}

const vmMats = new Map();
// The HD models are clean, evenly shaded surfaces: they read as plastic. Use and dirt, in the model's own space (metres):
// bare metal on worn edges (curvature of the surface), fine scratches, uneven gloss (oil, finger marks), dust on top faces.
// Wood keeps its colour and gets a grain and a satin finish. Costs a few noise lookups on the pixels of the gun, no texture.
function wearHD(m) {
  const wood = m.color.r > m.color.b * 1.7 && !m.metalness || /wood|bois/i.test(m.name), prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 k = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vWp = position * k; vWn = objectNormal; }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; varying vec3 vWn;
      float wh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float wn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(wh(i), wh(i + vec3(1,0,0)), f.x), mix(wh(i + vec3(0,1,0)), wh(i + vec3(1,1,0)), f.x), f.y), mix(mix(wh(i + vec3(0,0,1)), wh(i + vec3(1,0,1)), f.x), mix(wh(i + vec3(0,1,1)), wh(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      { vec3 gn = normalize(vWn); float px = max(length(fwidth(vWp)), 1e-5), big = wn(vWp * 38.0), mid = wn(vWp * 170.0), lum = dot(diffuseColor.rgb, vec3(0.33));
        float fine = mix(0.5, wn(vWp * 900.0), clamp(0.0011 / px, 0.0, 1.0));
        ${wood ? `float gr = wn(vWp * vec3(260.0, 260.0, 14.0)); diffuseColor.rgb *= mix(0.62, 1.12, gr) * (0.85 + 0.3 * big); roughnessFactor = clamp(0.42 + 0.25 * big + 0.12 * gr, 0.0, 1.0);`
    : `float cu = clamp(length(fwidth(gn)) / px * 0.0016, 0.0, 1.0), edge = smoothstep(0.16, 0.6, cu * (0.45 + 1.1 * mid)) * smoothstep(0.32, 0.62, big * 0.6 + mid * 0.45);
        float sc = wn(vec3(vWp.x * 90.0 + vWp.y * 1500.0, vWp.y * 60.0, vWp.z * 45.0 + vWp.y * 700.0)); sc = smoothstep(0.9, 0.97, sc) * smoothstep(0.55, 0.75, big) * clamp(0.0009 / px, 0.0, 1.0);
        float w = clamp(edge * 0.75 + sc * 0.45, 0.0, 1.0);
        diffuseColor.rgb *= 0.86 + 0.18 * mid + 0.12 * (fine - 0.5);
        float dust = smoothstep(0.35, 0.95, gn.y) * smoothstep(0.35, 0.8, big * 0.7 + mid * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.25, 0.18), dust * 0.09);
        roughnessFactor = clamp(max(roughnessFactor, 0.38) + (big - 0.5) * 0.26 + (fine - 0.5) * 0.16 + dust * 0.2, 0.2, 1.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(max(lum * 1.6, 0.30)) * vec3(1.0, 0.98, 0.94), w); metalnessFactor = mix(metalnessFactor, 0.9, w); roughnessFactor = mix(roughnessFactor, 0.36, w);`}
      }`);
  };
  m.customProgramCacheKey = () => 'vmhd' + (wood ? 'w' : '');
  return m;
}
export const vmMat = src => { if (!vmMats.has(src)) { const m = /^(sr8|tx)_/.test(src.name) ? patchViewmodel(src.clone()) : wearHD(patchViewmodel(src.clone())); /* textures with their own wear */ m.envMapIntensity = 1.1; vmMats.set(src, m); } return vmMats.get(src); };

// swap the first-person body of a kit. Returns null, or the fitted points (vm.rifle space) used by index.js:
// { sightY, rear, front (sight line), palm (left-hand pad rest, null = keep the kit's), mag: { grab, top, bottom, h } | null }
const PAD_DROP = 0.031; // from the glove pad (gloveDark, under the palm) up to the palm surface (viewmodel.js addLeftHand)
export function skinViewmodel(vm, id, L = lib) {
  const src = L?.[id]?.w; if (!src || vm.hd) return null;
  const moving = [vm.mag, vm.magFresh, vm.charger, vm.pump, vm.bolt].filter(Boolean);
  const skip = new Set([vm.leftHand, vm.rightHand, vm.flash, vm.muzzle, vm.reticle, ...moving].filter(Boolean));
  const { box, meshes } = bodyBox(vm.rifle, skip);
  if (box.isEmpty()) return null;
  const procTop = box.max.y;
  const { m, sb, top, muzzle } = fitMatrix(src, id);
  const F = VM_FIT[id] || {}, A = ANCHOR[id], pt = a => anchorPt(sb, a, A?.own).applyMatrix4(m);
  if (vm.muzzle) vm.muzzle.position.copy(muzzle);
  // left hand: its pad just under the HD handguard / pump. Its meshes move in an inner group (the hand group itself is
  // animated by the reload, about this palm point)
  let palm = null;
  if (F.palm && vm.leftHand) {
    const M = getMaterials(), pad = vm.leftHand.children.find(o => o.material === M.gloveDark) || vm.leftHand;
    vm.rifle.updateMatrixWorld(true);
    const cur = new THREE.Box3().setFromObject(pad).getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(vm.rifle.matrixWorld).invert());
    palm = pt(F.palm); palm.x += 0.006; palm.y -= PAD_DROP;
    const inner = new THREE.Group(); inner.name = 'hd-hand';
    for (const c of [...vm.leftHand.children]) inner.add(c);
    inner.position.copy(palm).sub(cur).applyQuaternion(vm.leftHand.quaternion.clone().invert());
    vm.leftHand.add(inner);
  }
  const hd = new THREE.Group(); hd.name = 'hd-' + id; hd.matrixAutoUpdate = false; hd.matrix.copy(m);
  const fi = frameInv(src), parts = splitMag(src, id), magMeshes = [], boltMeshes = [], sliding = [];
  src.traverse(o => { if (o.isMesh) {
    const mat = Array.isArray(o.material) ? o.material.map(vmMat) : vmMat(o.material), local = new THREE.Matrix4().copy(o.matrixWorld).premultiply(fi);
    const { body, mag } = parts.get(o);
    if (mag) magMeshes.push([mag, mat, local]);
    if (!body) return;
    const c = new THREE.Mesh(body, mat);
    c.name = o.name; c.matrixAutoUpdate = false; c.matrix.copy(local); // relative to the model root
    c.frustumCulled = false; c.renderOrder = 10; c.receiveShadow = true; c.userData.hd = true; c.userData.local = local; hd.add(c); // local: camoskin.js
    if (F.bolt && /^bolt/.test(partName(o))) boltMeshes.push(c);
    const to = !F.named ? null : /^(slide|charger)$/.test(partName(o)) ? vm.charger : partName(o) === 'pump' ? vm.pump : null; if (to) sliding.push([c, to]);
  } });
  if (F.dot) {
    const dot = reticleMesh(new THREE.CircleGeometry(F.dot * 7, 32), { shape: `dotD(p, ${F.dot.toFixed(5)})`, halo: 0.6 });
    dot.position.copy(anchorPt(sb, F.sight[1], A?.own)); dot.userData.hd = true; hd.add(dot);
  }
  vm.rifle.add(hd);
  for (const o of meshes) o.visible = false;
  for (const g of moving) g.traverse(o => { if (o.isMesh) o.visible = false; });
  if (vm.reticle) vm.reticle.visible = false; // procedural red-dot reticle: none of the HD models has that optic
  // HD magazine: moved into the kit's mag / fresh-mag groups (rifle space -> group space), so the reload moves it
  let magInfo = null;
  if (magMeshes.length && vm.mag) {
    vm.mag.updateMatrix();
    const toMag = new THREE.Matrix4().copy(vm.mag.matrix).invert().multiply(m), bb = new THREE.Box3();
    for (const g of [vm.mag, vm.magFresh].filter(Boolean)) for (const [geo, mat, local] of magMeshes) {
      const c = new THREE.Mesh(geo, mat); c.matrixAutoUpdate = false; c.matrix.copy(local).premultiply(toMag);
      c.frustumCulled = false; c.renderOrder = 10; c.userData.hd = true; g.add(c);
      if (g === vm.mag) { geo.computeBoundingBox(); bb.union(geo.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(m, local))); }
    }
    if (F.procMag) for (const g of [vm.mag, vm.magFresh].filter(Boolean)) g.traverse(o => { if (o.isMesh && !o.userData.hd) o.visible = true; });
    const cut = Math.min(F.mag[3], F.cut ?? 9), well = pt([0, cut]).y, h = bb.max.y - bb.min.y;
    const low = Math.min(well, bb.max.y);
    magInfo = { grab: new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y + 0.35 * (low - bb.min.y), (bb.min.z + bb.max.z) / 2),
      top: bb.max.y, bottom: bb.min.y, well: low, h, box: bb, centerZ: (bb.min.z + bb.max.z) / 2 };
  }
  // HD slide / charging handle / pump: carried by the kit's own group, which index.js moves along the barrel
  for (const [c, to] of sliding) { to.updateMatrix(); c.matrix.premultiply(new THREE.Matrix4().copy(to.matrix).invert().multiply(m)); to.add(c); }
  // HD bolt: the handle turns and slides with vm.bolt (pivot on the bolt axis), the cocking piece (vm.boltTail) only slides
  let bolt = null;
  if (boltMeshes.length && vm.bolt) {
    const axis = pt(F.bolt);
    vm.boltTail = new THREE.Group(); vm.rifle.add(vm.boltTail);
    vm.bolt.position.copy(axis); vm.boltTail.position.copy(axis);
    const to = new THREE.Matrix4().makeTranslation(-axis.x, -axis.y, -axis.z).multiply(m);
    for (const c of boltMeshes) { c.matrix.premultiply(to); (partName(c) === 'bolt' ? vm.boltTail : vm.bolt).add(c); }
    bolt = { axis, knob: pt(F.knob) };
    if (vm.eject) vm.eject.position.copy(axis).add(_v.set(0.02, 0.012, 0));
  }
  vm.hd = hd;
  return { sightY: (vm.sightY || 0) + THREE.MathUtils.clamp(top - procTop, -0.03, 0.03),
    rear: F.sight ? pt(F.sight[0]) : null, front: F.sight ? pt(F.sight[1]) : null, palm, mag: magInfo, bolt };
}
