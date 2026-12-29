// 3D models of the attachments (attachments.js), first person. They are placed on the HD body of the weapon by looking at it:
// the parts come from optics.glb (scripts/gfx/optics); muzzle at the end of the barrel, optic on the top of the receiver (rays from
// above), grip under the handguard, laser on its left, longer, looped or paired magazine.
// dress(vm, id, att, fit) shows what `att` asks for on a kit (viewmodel space: barrel -Z, up +Y) and returns
// { aim } : sight picture of the optic (as hdskin.js aimFit), null with the weapon's own sights.
import * as THREE from 'three';
import { Builder, getMaterials, patchViewmodel, patchDepthOnly } from './viewmodel.js';
import { fitAttach } from './attachments.js';
import { opticsLib, vmMat } from './hdskin.js';
import { reticleMesh, frontPane } from './reticle.js';

// optic: z of its middle (viewmodel space). clip: the weapon's own red-dot sight or rear ring, taken off for another optic
// ([along0, along1, up] in the model's own axes, everything above `up`). bore: shift of the silencer from the measured muzzle
// ext: way the longer magazine grows (default down), k: how much
export const PLACE = {
  rifle: { optic: -0.035 }, kr7: { optic: -0.03 }, c2: { optic: -0.045, clip: [-0.012, 0.05, 0.0215] }, frelon: { optic: -0.03, ext: 'x' },
  vega: { optic: 0.005, k: 1.9, long: 0.89, side: [0.02, 0.045] }, brisant: { optic: -0.09, wide: 1.25, long: 0.89, saddle: [0.02, -0.005] }, enclume: { optic: -0.03, ext: 'all', k: 1.18 }, sr3: { k: 1.45 }, sniper: { k: 1.45 },
  faucon: { optic: -0.03 }, mistral: { optic: -0.05 }, guepard: { optic: -0.03, side: [0.05, 0.034] }, rafale: { optic: -0.06, clip: [0.015, 0.11, 0.0725], k: 1.2, side: [0, 0.1] }, vipere: { optic: -0.03, k: 1.5 }, trident: { optic: -0.03, clip: [-0.106, -0.074, 0.0638] }, murene: { optic: -0.03, clip: [-0.128, -0.096, 0.0418] }, tonnerre: { optic: -0.05 }, rempart: { optic: -0.04, ext: 'all', k: 1.15 },
  orage: { k: 1.35 }, colosse: { k: 1.4 },
  p9: { k: 1.3, wide: 0.86, long: 0.8 }, g45: { k: 1.3, wide: 0.86, long: 0.8 }, m50: { k: 1.3, wide: 0.92, long: 0.8 }, lynx: { k: 1.3, wide: 0.86, long: 0.8 }, guepe: { k: 1.3, wide: 0.86, long: 0.8 },
};
const SIGHT_UP = 0.009, AHEAD = { grip: 0, angled: 0.022, stop: 0.062, bipod: 0.11 }, GRIPS = Object.keys(AHEAD); // metres in front of the palm
let own = null;
// smooth black housings, on top of the weapons' materials
const materials = () => (own ||= { ...getMaterials(),
  matte: patchViewmodel(new THREE.MeshStandardMaterial({ name: 'matte', color: 0x141517, roughness: 0.52, metalness: 0.35 })) });

// Optics: nodes <id>_{body,foot,neck,lens,eye} of optics.glb, y = 0 on the line of sight, z = 0 in the middle, metres.
//  rail: height of the line of sight over the rail as modelled (more: the clamp goes down and the neck gets longer), neck: height of its top
//  rear: end on the eye's side, relief: eye to that end; glass: [tint of the coating, opacity seen straight, seen from the side]; z: plane where the reticle is laid out, lit: its lit part
//  (distances of reticle.js, metres on that plane), laser: grain of a holographic one, ink: marks etched in a scope
// scopes: once aimed, only the eyepiece is drawn, around the zoomed view (`aimed`)
const OPTICS = {
  reddot: { rail: 0.03, neck: -0.023, rear: 0.027, relief: 0.11, glass: [0xff5a3c, 0.03, 0.75], z: -0.018, lit: 'dotD(p, 0.0011)' },
  reflex: { rail: 0.031, neck: -0.024, rear: 0.026, relief: 0.11, glass: [0x6fb7ff, 0.05, 0.6], z: -0.0128, lit: 'dotD(p, 0.001)' },
  cobra: { rail: 0.034, neck: -0.027, rear: 0.039, relief: 0.1, glass: [0xb06cff, 0.05, 0.65], z: -0.0175, lit: 'min(min(chevD(p, 0.0031, 0.00036), segD(p, vec2(0.0, -0.0038), vec2(0.0, -0.0066), 0.00025)), segD(vec2(abs(p.x), p.y), vec2(0.0059, -0.0012), vec2(0.0097, -0.0012), 0.00025))' },
  holo: { rail: 0.037, neck: -0.031, rear: 0.038, relief: 0.11, glass: [0x57d6c8, 0.04, 0.55], z: -0.0098, laser: true, lit: 'min(min(dotD(p, 0.0008), ringD(p, 0.0069, 0.0003)), segD(vec2(max(abs(p.x), abs(p.y)), min(abs(p.x), abs(p.y))), vec2(0.0073, 0.0), vec2(0.0092, 0.0), 0.0003))' },
  holo2: { rail: 0.037, neck: -0.031, rear: 0.032, relief: 0.105, glass: [0xffb545, 0.04, 0.6], z: -0.0122, laser: true, lit: 'min(min(dotD(p, 0.0008), arcD(abs(p), 0.00675, 0.00035, 0.7854, 0.5655)), chevD(p + vec2(0.0, 0.0098), 0.0011, 0.00028))' },
  scope2: { rail: 0.033, neck: -0.019, rear: 0.042, relief: 0.051, glass: [0x7d5cff, 0.62, 0.95], scope: true, lit: 'min(dotD(p, 0.0004), arcD(p, 0.00305, 0.00015, 1.5708, 2.1991))', ink: (r, z) => { for (const [y, w] of [[-0.0046, 0.003], [-0.0066, 0.002]]) r.ink(w, 0.0002, 0, y, z); r.ink(0.00018, 0.0052, 0, -0.0056, z); for (const s of [-1, 1]) r.ink(0.0095, 0.00045, s * 0.0152, 0, z); } },
  scope3: { rail: 0.034, neck: -0.019, rear: 0.06, relief: 0.051, glass: [0xff9a3c, 0.62, 0.95], scope: true, lit: 'chevD(p, 0.0015, 0.00029)', ink: (r, z) => { r.ink(0.0002, 0.0125, 0, -0.0088, z); [[-0.0036, 0.0036], [-0.0056, 0.0027], [-0.0077, 0.002], [-0.0099, 0.0014]].forEach(([y, w]) => r.ink(w, 0.0002, 0, y, z)); for (const s of [-1, 1]) { r.ink(0.0105, 0.00016, s * 0.0105, -0.0008, z); r.ink(0.0045, 0.0007, s * 0.0178, -0.0008, z); } } },
  scope4: { rail: 0.038, neck: -0.029, rear: 0.064, relief: 0.051, glass: [0x3f8cff, 0.62, 0.95], scope: true, lit: 'dotD(p, 0.00034)', ink: (r, z) => { for (const s of [-1, 1]) { r.ink(0.0125, 0.00015, s * 0.0076, 0, z); r.ink(0.0065, 0.0009, s * 0.0171, 0, z); for (let i = 1; i < 6; i++) r.ink(0.00015, i % 2 ? 0.0008 : 0.0015, s * i * 0.0022, 0, z); } r.ink(0.00015, 0.0118, 0, -0.0073, z); r.ink(0.0009, 0.007, 0, -0.0168, z); for (let i = 1; i < 6; i++) r.ink(i % 2 ? 0.0011 : 0.0021, 0.00015, 0, -i * 0.0022, z); r.ink(0.00015, 0.007, 0, 0.0048, z); } },
};
// coated glass: hardly there when looked through, mirror of its tint from the side
const glasses = new Map();
function glass([tint, face, side]) {
  if (glasses.has(tint)) return glasses.get(tint);
  const m = patchViewmodel(new THREE.MeshStandardMaterial({ color: tint, roughness: 0.06, metalness: 1, envMapIntensity: 1.3, transparent: true, depthWrite: false, side: THREE.DoubleSide })), prev = m.onBeforeCompile;
  m.onBeforeCompile = sh => { prev(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6); diffuseColor.a = mix(${face.toFixed(3)}, ${side.toFixed(3)}, fr); outgoingLight *= mix(0.35, 1.0, fr); }\n#include <opaque_fragment>`); };
  m.customProgramCacheKey = () => `vmglass${face}`; glasses.set(tint, m); return m;
}
const WORN = new Set(['anod', 'tan', 'green', 'steel']), plain = new Map(); // same wear as the weapons on the metal parts
const partMat = src => { if (WORN.has(src.name)) return vmMat(src); if (!plain.has(src)) plain.set(src, patchViewmodel(src.clone())); return plain.get(src); };
let inkM = null, shadeM = null;
const inkMat = () => (inkM ||= patchDepthOnly(new THREE.MeshBasicMaterial({ color: 0x050505 }))), shadeMat = () => (shadeM ||= patchDepthOnly(new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false })));
const pen = g => ({ // marks etched in black in the scopes
  ink: (w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), inkMat()); m.position.set(x, y, z); m.frustumCulled = false; m.renderOrder = 12; g.add(m); },
});
// soft dark rim of the view through a scope
function shade(r, z) {
  const N = 72, R = [[0.7, 0], [0.86, 0.16], [0.95, 0.5], [1, 0.92], [1.02, 1]], P = [], A = [], I = [];
  for (const [k, a] of R) for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; P.push(Math.cos(t) * r * k, Math.sin(t) * r * k, 0); A.push(1, 1, 1, a); }
  for (let q = 0; q < R.length - 1; q++) for (let i = 0; i < N; i++) { const a = q * (N + 1) + i, b = a + N + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, shadeMat()); m.position.z = z; m.renderOrder = 11; return m;
}
function buildOptic(k, h) { // h = height of the line of sight over the rail
  const O = OPTICS[k], L = opticsLib(), g = new THREE.Group(), tube = new THREE.Group(), view = new THREE.Group(), down = Math.max(0, h - O.rail); g.add(tube, view);
  const part = (n, to) => { const o = L.getObjectByName(`${k}_${n}`).clone(); o.traverse(m => { if (!m.isMesh) return; const lens = m.material.name === 'glass'; m.material = lens ? glass(O.glass) : partMat(m.material); m.receiveShadow = !lens; m.renderOrder = lens ? 11 : 10; }); const w = new THREE.Group(); w.add(o); to.add(w); return [w, o]; };
  part('body', tube); const [, lens] = part('lens', tube); part('foot', tube)[0].position.y = -down;
  const [w] = part('neck', tube); w.position.y = O.neck; w.scale.y = (O.rail + O.neck - 0.003 + down) / 0.01;
  if (!O.scope) { view.add(reticleMesh(frontPane(lens), { shape: O.lit, dist: O.relief + O.rear - O.z, laser: O.laser })); return { g, ...O }; }
  part('eye', view); O.ink(pen(view), O.rear - 0.009); const lit = reticleMesh(new THREE.CircleGeometry(0.012, 48), { shape: O.lit, halo: 0.45 }); lit.position.z = O.rear - 0.0088; view.add(lit); view.add(shade(0.0204, O.rear - 0.0085)); view.visible = false;
  return { g, ...O, aimed: on => { tube.visible = !on; view.visible = on; } };
}
// the other parts: nodes <id>_body of optics.glb, y = 0 (or x = 0) against the weapon. wide / long: scale across and along
function part(k, wide = 1, long = 1) {
  const o = opticsLib()?.getObjectByName(`${k}_body`)?.clone(), g = new THREE.Group(), w = new THREE.Group(); g.add(w); w.scale.set(wide, wide, long); if (!o) return g;
  o.traverse(m => { if (m.isMesh) { m.material = partMat(m.material); m.receiveShadow = true; m.renderOrder = 10; } }); w.add(o); return g;
}
const MUZZLES = { silencer: 0.168, comp: 0.044, brake: 0.056, hider: 0.049, barrel: 0.102 }; // length in front of the barrel
// highest point of the gun's body at (x, z) from above, viewmodel space
const _ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
function probe(vm) {
  vm.rifle.updateWorldMatrix(true, true);
  const M = vm.rifle.matrixWorld, inv = M.clone().invert(), body = []; vm.hd.traverse(o => { if (o.isMesh && o.visible) body.push(o); });
  const cast = (x, y, z, dy) => {
    _ray.set(_o.set(x, y, z).applyMatrix4(M), _d.set(0, dy, 0).transformDirection(M)); _ray.near = 0; _ray.far = 1;
    const h = _ray.intersectObjects(body, false)[0]; return h ? _o.copy(h.point).applyMatrix4(inv).y : null;
  };
  const left = (y, z) => { _ray.set(_o.set(-0.3, y, z).applyMatrix4(M), _d.set(1, 0, 0).transformDirection(M)); _ray.near = 0; _ray.far = 0.3; const h = _ray.intersectObjects(body, false)[0]; return h ? _o.copy(h.point).applyMatrix4(inv).x : null; };
  return { top: (x, z) => cast(x, 0.3, z, -1), under: (x, z) => cast(x, -0.3, z, 1), left };
}
// the triangles of the weapon's own optic, as meshes of their own that can be hidden
function takeOff(vm, [a0, a1, up]) {
  const out = vm.hd.children.filter(o => o.geometry?.type === 'CircleGeometry'), v = new THREE.Vector3(); // its dot
  for (const o of [...vm.hd.children]) {
    if (!o.isMesh || out.includes(o)) continue;
    const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, keep = [], off = [];
    for (let t = 0; t < n; t += 3) {
      let a = 0, u = 0; const id = [0, 1, 2].map(k => (I ? I.getX(t + k) : t + k));
      for (const i of id) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrix); a -= v.z / 3; u += v.y / 3; }
      (a > a0 && a < a1 && u > up ? off : keep).push(...id);
    }
    if (!off.length) continue;
    const sub = idx => { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(idx); q.computeBoundingSphere(); return q; };
    const s = new THREE.Mesh(sub(off), o.material); s.name = 'own-sight'; s.matrixAutoUpdate = false; s.matrix.copy(o.matrix);
    s.frustumCulled = false; s.renderOrder = o.renderOrder; s.receiveShadow = true; s.userData.hd = true;
    o.geometry = sub(keep); vm.hd.add(s); out.push(s);
  }
  return out;
}

function stretchMag(vm, id, fit, on) {
  const P = PLACE[id] || {}, meshes = [vm.mag, vm.magFresh].filter(Boolean).flatMap(g => { const l = []; g.traverse(o => { if (o.isMesh && (o.userData.hd || o.visible)) { if (o.matrixAutoUpdate) { o.updateMatrix(); o.matrixAutoUpdate = false; } l.push([g, o]); } }); return l; }); // visible: the end of a magazine the model does not have (m50)
  if (!fit?.mag || !meshes.length) return;
  const b = fit.mag.box, k = P.k ?? 1.35, S = new THREE.Matrix4(), c = b.getCenter(new THREE.Vector3());
  if (P.ext === 'x') S.makeScale(k, 1, 1).premultiply(new THREE.Matrix4().makeTranslation(b.max.x * (1 - k), 0, 0)); // sticks out to the left
  else { const w = P.ext === 'all' ? k : 1; S.makeScale(w, k, w).premultiply(new THREE.Matrix4().makeTranslation(c.x * (1 - w), fit.mag.well * (1 - k), c.z * (1 - w))); }
  const rest = vm.magRest ||= new THREE.Matrix4().compose(vm.mag.position, vm.mag.quaternion, vm.mag.scale); // called with the magazine in place
  S.premultiply(rest.clone().invert()).multiply(rest);
  for (const [, o] of meshes) { const m = o.userData.rest ||= o.matrix.clone(); if (on) o.matrix.multiplyMatrices(S, m); else o.matrix.copy(m); }
}

// what is fixed to the magazine itself, on the one in the weapon and on the fresh one: pull loop, or a second magazine
function onMags(vm, id, fit, k) {
  const groups = [vm.mag, vm.magFresh].filter(Boolean), rest = vm.magRest ||= new THREE.Matrix4().compose(vm.mag.position, vm.mag.quaternion, vm.mag.scale), inv = rest.clone().invert(), b = fit.mag.box, side = PLACE[id].ext === 'x';
  const v = new THREE.Vector3(), low = new THREE.Box3(), meshes = []; vm.mag.traverse(o => { if (o.isMesh && o.userData.hd) meshes.push(o); });
  const each = f => { for (const o of meshes) { const P = o.geometry.attributes.position, I = o.geometry.index, M = rest.clone().multiply(o.userData.rest || o.matrix); for (let i = 0, n = I ? I.count : P.count; i < n; i++) f(v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M)); } };
  const end = side ? b.min.x : b.min.y; each(p => { if ((side ? p.x : p.y) < end + 0.012) low.expandByPoint(p); }); // its far end
  if (low.isEmpty()) low.copy(b);
  const c = low.getCenter(new THREE.Vector3()), sz = low.getSize(new THREE.Vector3());
  return groups.map(to => {
    const g = new THREE.Group(); g.matrixAutoUpdate = false; to.add(g);
    if (k === 'fastmag') {
      const w = part('loop'), wide = Math.max((side ? sz.y : sz.x) + 0.003, 0.02) / 0.0272, long = (sz.z + 0.004) / 0.066; w.children[0].scale.set(wide, Math.min(1.1, Math.max(0.62, long)), long);
      if (side) { w.position.set(end + 0.004, c.y, c.z); w.rotation.z = -Math.PI / 2; } else w.position.set(c.x, end + 0.004, c.z);
      g.matrix.copy(inv); g.add(w);
    } else { // the same magazine again, lower and to the left, with the clamp that holds them
      const dx = -(b.max.x - b.min.x) - 0.006, dy = -0.016, M = new THREE.Matrix4().makeTranslation(dx, dy, 0); g.matrix.copy(inv).multiply(M).multiply(rest);
      for (const o of meshes) { const q = new THREE.Mesh(o.geometry, o.material); q.matrixAutoUpdate = false; q.matrix.copy(o.userData.rest || o.matrix); q.renderOrder = 10; q.receiveShadow = true; q.userData.hd = true; q.userData.local = o.userData.local; g.add(q); }
      const at = Math.min(fit.mag.well, b.max.y) * 0.5 + b.min.y * 0.5 + 0.008, band = new THREE.Box3(); each(p => { if (Math.abs(p.y - at) < 0.03) band.expandByPoint(p); }); if (band.isEmpty()) band.copy(b);
      const h = new THREE.Group(), B = new Builder(), M2 = materials(), w = band.max.x - band.min.x, d = band.max.z - band.min.z + 0.006, x = (band.min.x + band.max.x + dx) / 2, z = (band.min.z + band.max.z) / 2;
      for (const y of [at + 0.013, at - 0.013]) B.box(M2.matte, w * 2 + 0.013, 0.012, d, x, y, z, 0, 0, 0, 0.003);
      B.box(M2.matte, 0.007, 0.036, d * 0.8, x, at, z, 0, 0, 0, 0.002); for (const s of [-1, 1]) B.cyl(M2.steel, 0.0034, 0.0034, 0.003, x, at + s * 0.013, z + d / 2, 'z', 14);
      B.build(h); h.matrixAutoUpdate = false; h.matrix.copy(inv).premultiply(g.matrix.clone().invert()); g.add(h);
    }
    return g;
  });
}
const show = (o, on) => { for (const g of [o].flat()) if (g) g.visible = on; };

export function dress(vm, id, att, fit) {
  if (!vm.hd || !PLACE[id]) return { aim: null };
  const a = fitAttach(id, att), P = PLACE[id], M = materials(), D = vm.dress ||= { muzzle: vm.muzzle.position.clone(), parts: {} }, parts = D.parts;
  const make = (k, f) => (parts[k] ||= f());
  if (P.clip && !D.own) D.own = takeOff(vm, P.clip);
  for (const o of D.own || []) o.visible = !a.optic || !opticsLib();
  // muzzle
  vm.muzzle.position.copy(D.muzzle);
  for (const k in MUZZLES) show(parts[k], a.muzzle === k);
  if (a.muzzle && opticsLib()) {
    const long = P.long ?? 1;
    make(a.muzzle, () => { const g = part(a.muzzle, P.wide ?? 1, long); g.position.copy(D.muzzle); g.position.y += P.bore || 0; vm.rifle.add(g); return g; });
    vm.muzzle.position.copy(parts[a.muzzle].position); vm.muzzle.position.z -= MUZZLES[a.muzzle] * long + 0.004;
  }
  // optic
  let aim = null;
  for (const k in OPTICS) if (parts[k]) parts[k].g.visible = a.optic === k;
  if (a.optic && opticsLib()) {
    const O = make(a.optic, () => {
      const at = D.at ||= (() => { // rail = top under the optic; line = clear of everything behind it and just above the front sight
        const p = probe(vm); let rail = -1, clear = -1;
        for (const x of [-0.006, 0, 0.006]) { for (let z = -0.02; z <= 0.021; z += 0.01) rail = Math.max(rail, p.top(x, P.optic + z) ?? -1); for (let z = 0.03; z < 0.2; z += 0.006) clear = Math.max(clear, p.top(x, P.optic + z) ?? -1); }
        return { rail, clear, front: fit?.front?.y ?? -1 };
      })();
      const y = Math.max(at.rail + OPTICS[a.optic].rail, at.clear + 0.012, at.front + SIGHT_UP);
      const o = { g: null, ...buildOptic(a.optic, y - at.rail), y }; o.g.position.set(0, y, P.optic); vm.rifle.add(o.g); return o;
    });
    O.g.visible = true; const rear = P.optic + O.rear;
    aim = { ads: [0, -O.y, -O.relief - rear], pitch: 0 };
    vm.floats = !O.scope; vm.aimed = O.aimed || null; O.aimed?.(false);
  } else { vm.aimed = null; vm.floats = false; }
  // grip: under the palm point of the handguard, or ahead of the hand; carried by the pump when there is one
  for (const k of GRIPS) show(parts[k], a.grip === k);
  if (a.grip && fit?.palm && opticsLib()) make(a.grip, () => {
    const g = part(a.grip), p = probe(vm); let y = null, z = 0; // the furthest place asked for that has something above it
    for (const d of [P[a.grip] ?? AHEAD[a.grip], AHEAD[a.grip] * 0.75, AHEAD[a.grip] * 0.5, 0]) { z = fit.palm.z - d; y = p.under(0, z); const e = p.under(0, z - 0.02); if (y !== null && e !== null && Math.abs(y - e) < 0.012 && Math.abs(y - fit.palm.y - 0.027) < 0.04) { y = Math.min(y, e); break; } y = null; }
    g.position.set(0, Math.max(y ?? -1, fit.palm.y + (a.grip === 'bipod' ? 0 : 0.02)), z);
    if (a.grip === 'bipod') { const o = opticsLib().getObjectByName('bipod_legs').clone(), w = new THREE.Group(), q = new THREE.Group(); o.traverse(m => { if (m.isMesh) { m.material = partMat(m.material); m.receiveShadow = true; m.renderOrder = 10; } }); w.position.y = -0.014; q.position.y = 0.014; q.add(o); w.add(q); g.add(w); g.userData.legs = w; }
    if (vm.pump) { g.position.sub(vm.pump.position); vm.pump.add(g); } else vm.rifle.add(g); return g;
  });
  D.legs = a.grip === 'bipod' ? parts.bipod?.userData.legs || null : null; if (D.legs) D.legs.rotation.x = 0;
  // laser: on the left of the handguard, ahead of the hand; under the barrel of a pistol
  for (const k of ['laser', 'laser2', 'micro']) show(parts[k], a.side === k);
  if (a.side && opticsLib()) make(a.side, () => {
    const g = part(a.side), p = probe(vm);
    if (a.side === 'micro') { const z = D.muzzle.z + (P.side ?? 0.062); g.position.set(0, Math.max(p.under(0, z) ?? -1, D.muzzle.y - 0.05), z); }
    else { const y = fit.palm.y + 0.031 + (P.side?.[1] ?? 0.034); let x = 0, z = 0; // as far ahead as the side of the weapon stays flat
      for (const d of P.side ? [P.side[0]] : [0.1, 0.09, 0.08, 0.07, 0.06]) { z = fit.palm.z - d; const X = [-0.026, 0, 0.026].map(e => p.left(y, z + e) ?? 0); x = Math.min(...X); if (Math.max(...X) - x < 0.008) break; }
      g.position.set(x, y, z); }
    vm.rifle.add(g); return g;
  });
  // magazine; pump gun: longer tube under the barrel, or shells on the side of the receiver
  if (id === 'brisant') {
    if (a.mag === 'bigmag') make('tube', () => { const g = new THREE.Group(), b = new Builder(); b.cyl(M.blued, 0.0125, 0.0125, 0.09, 0, 0, -0.03, 'z', 24); b.cyl(M.steel, 0.0135, 0.013, 0.014, 0, 0, -0.078, 'z', 24); b.build(g); g.position.copy(D.muzzle); g.position.y -= P.tube ?? 0.02; vm.rifle.add(g); return g; });
    show(parts.tube, a.mag === 'bigmag');
    if (a.mag === 'shells' && opticsLib()) make('shells', () => { const g = part('saddle'), p = probe(vm), [z, y] = P.saddle; let x = 0; for (const e of [-0.035, 0, 0.035]) x = Math.min(x, p.left(y, z + e) ?? 0); g.position.set(x, y, z); vm.rifle.add(g); return g; });
    show(parts.shells, a.mag === 'shells');
  } else {
    stretchMag(vm, id, fit, a.mag === 'bigmag');
    if (['fastmag', 'twinmag'].includes(a.mag) && fit?.mag && opticsLib()) (D.mags ||= {})[a.mag] ||= onMags(vm, id, fit, a.mag); // apart from the parts: no camouflage, as the magazine
    for (const k of ['fastmag', 'twinmag']) show(D.mags?.[k], a.mag === k);
  }
  vm.rifle.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { aim };
}
