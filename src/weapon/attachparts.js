// 3D models of the attachments (attachments.js), first person. They are placed on the HD body of the weapon by looking at it:
// the optics come from optics.glb (scripts/gfx/optics), the rest is built here;
// silencer on the muzzle, optic on the top of the receiver (rays from above), grip under the handguard, longer magazine.
// dress(vm, id, att, fit) shows what `att` asks for on a kit (viewmodel space: barrel -Z, up +Y) and returns
// { aim } : sight picture of the optic (as hdskin.js aimFit), null with the weapon's own sights.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, patchViewmodel, patchDepthOnly } from './viewmodel.js';
import { fitAttach } from './attachments.js';
import { opticsLib, vmMat } from './hdskin.js';

// optic: z of its middle (viewmodel space). clip: the weapon's own red-dot sight, taken off for another optic
// ([along0, along1, up] in the model's own axes, everything above `up`). bore: shift of the silencer from the measured muzzle
// ext: way the longer magazine grows (default down), k: how much
const PLACE = {
  rifle: { optic: -0.035 }, kr7: { optic: -0.03 }, c2: { optic: -0.045, clip: [-0.012, 0.05, 0.0215] }, frelon: { optic: -0.03, ext: 'x' },
  vega: { optic: 0.005, k: 1.9 }, brisant: { optic: -0.09 }, enclume: { optic: -0.03, ext: 'all', k: 1.18 }, sr3: { k: 1.45 }, sniper: { k: 1.45 },
  faucon: { optic: -0.03 }, mistral: { optic: -0.05 }, guepard: { optic: -0.03 }, rafale: { optic: -0.06, clip: [0.015, 0.11, 0.0725], k: 1.2 }, vipere: { optic: -0.03, k: 1.5 }, tonnerre: { optic: -0.05 }, rempart: { optic: -0.04, ext: 'all', k: 1.15 },
  orage: { k: 1.35 }, colosse: { k: 1.4 },
};
const RED = 0xff2a1a, SIGHT_UP = 0.009;
let glow = null, own = null;
// smooth black housings, on top of the weapons' materials
const materials = () => (own ||= { ...getMaterials(),
  matte: patchViewmodel(new THREE.MeshStandardMaterial({ name: 'matte', color: 0x141517, roughness: 0.52, metalness: 0.35 })) });
const glowMat = () => (glow ||= patchDepthOnly(new THREE.MeshBasicMaterial({ color: new THREE.Color(RED).multiplyScalar(1.6), toneMapped: false, side: THREE.DoubleSide })));
const lathe = (pts, seg = 32) => { const g = genericAttrs(new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg)); return g.rotateX(Math.PI / 2); }; // profile [radius, z]
const flat = (geo, z, parent) => { const m = new THREE.Mesh(geo, glowMat()); m.position.z = z; m.frustumCulled = false; m.renderOrder = 12; parent.add(m); return m; };

function silencer(M, r = 0.0185, len = 0.17) { // from z = 0.018 (over the end of the barrel) to -len
  const g = new THREE.Group(), b = new Builder();
  b.add(M.matte, lathe([[r * 0.72, 0.018], [r * 0.95, 0.012], [r, 0.004], [r, -len + 0.006], [r * 0.9, -len], [r * 0.34, -len]]));
  for (const z of [-0.004, -0.012, -0.02]) b.cyl(M.steel, r * 1.03, r * 1.03, 0.003, 0, 0, z, 'z', 32);
  for (let i = 0; i < 4; i++) b.cyl(M.dark, r * 1.015, r * 1.015, 0.002, 0, 0, -0.05 - i * 0.028, 'z', 32);
  b.cyl(M.dark, r * 0.34, r * 0.34, 0.002, 0, 0, -len + 0.001, 'z', 16);
  return b.build(g);
}
// Optics: nodes <id>_{body,foot,neck,lens,eye} of optics.glb, y = 0 on the line of sight, z = 0 in the middle, metres.
//  rail: height of the line of sight over the rail as modelled (more: the clamp goes down and the neck gets longer), neck: height of its top
//  rear: end on the eye's side, relief: eye to that end; glass: [tint of the coating, opacity seen straight, seen from the side]; ret: reticle
// scopes: once aimed, only the eyepiece is drawn, around the zoomed view (`aimed`)
const OPTICS = {
  reddot: { rail: 0.03, neck: -0.023, rear: 0.027, relief: 0.11, glass: [0xff5a3c, 0.03, 0.75], ret: r => r.dot(0.0011, -0.018) },
  reflex: { rail: 0.031, neck: -0.024, rear: 0.026, relief: 0.11, glass: [0x6fb7ff, 0.05, 0.6], ret: r => r.dot(0.001, -0.0128) },
  cobra: { rail: 0.034, neck: -0.027, rear: 0.039, relief: 0.1, glass: [0xb06cff, 0.05, 0.65], ret: r => { const z = -0.0175; r.chevron(0.0034, 0.00052, z); r.bar(0.0005, 0.0032, 0, -0.0052, z); for (const s of [-1, 1]) r.bar(0.0042, 0.0005, s * 0.0078, -0.0012, z); } },
  holo: { rail: 0.037, neck: -0.031, rear: 0.038, relief: 0.11, glass: [0x57d6c8, 0.04, 0.55], ret: r => { const z = -0.0098; r.dot(0.0008, z); r.arc(0.0066, 0.0072, z); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; r.bar(0.0006, 0.0024, Math.sin(a) * 0.0082, Math.cos(a) * 0.0082, z, -a); } } },
  holo2: { rail: 0.037, neck: -0.031, rear: 0.032, relief: 0.105, glass: [0xffb545, 0.04, 0.6], ret: r => { const z = -0.0122; r.dot(0.0008, z); for (let i = 0; i < 4; i++) r.arc(0.0064, 0.0071, z, Math.PI * (i / 2 + 0.07), Math.PI * 0.36); r.chevron(0.0012, 0.0004, z, -0.0098); } },
  scope2: { rail: 0.033, neck: -0.019, rear: 0.042, relief: 0.051, glass: [0x7d5cff, 0.62, 0.95], scope: true, ret: (r, z) => { r.dot(0.0004, z); r.arc(0.0029, 0.0032, z, -Math.PI * 0.2, Math.PI * 1.4); for (const [y, w] of [[-0.0046, 0.003], [-0.0066, 0.002]]) r.ink(w, 0.0002, 0, y, z); r.ink(0.00018, 0.0052, 0, -0.0056, z); for (const s of [-1, 1]) r.ink(0.0095, 0.00045, s * 0.0152, 0, z); } },
  scope3: { rail: 0.034, neck: -0.019, rear: 0.06, relief: 0.051, glass: [0xff9a3c, 0.62, 0.95], scope: true, ret: (r, z) => { r.chevron(0.0017, 0.00042, z); r.ink(0.0002, 0.0125, 0, -0.0088, z); [[-0.0036, 0.0036], [-0.0056, 0.0027], [-0.0077, 0.002], [-0.0099, 0.0014]].forEach(([y, w]) => r.ink(w, 0.0002, 0, y, z)); for (const s of [-1, 1]) { r.ink(0.0105, 0.00016, s * 0.0105, -0.0008, z); r.ink(0.0045, 0.0007, s * 0.0178, -0.0008, z); } } },
  scope4: { rail: 0.038, neck: -0.029, rear: 0.064, relief: 0.051, glass: [0x3f8cff, 0.62, 0.95], scope: true, ret: (r, z) => { r.dot(0.00034, z); for (const s of [-1, 1]) { r.ink(0.0125, 0.00015, s * 0.0076, 0, z); r.ink(0.0065, 0.0009, s * 0.0171, 0, z); for (let i = 1; i < 6; i++) r.ink(0.00015, i % 2 ? 0.0008 : 0.0015, s * i * 0.0022, 0, z); } r.ink(0.00015, 0.0118, 0, -0.0073, z); r.ink(0.0009, 0.007, 0, -0.0168, z); for (let i = 1; i < 6; i++) r.ink(i % 2 ? 0.0011 : 0.0021, 0.00015, 0, -i * 0.0022, z); r.ink(0.00015, 0.007, 0, 0.0048, z); } },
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
const pen = g => ({ // what a reticle is drawn with; glowing red, or etched in black (ink)
  dot: (r, z, y = 0) => { flat(new THREE.CircleGeometry(r, 24), z, g).position.y = y; },
  arc: (r0, r1, z, from = 0, len = Math.PI * 2) => { flat(new THREE.RingGeometry(r0, r1, 64, 1, from, len), z, g); },
  bar: (w, h, x, y, z, a = 0) => { const m = flat(new THREE.PlaneGeometry(w, h), z, g); m.position.x = x; m.position.y = y; m.rotation.z = a; },
  chevron: (s, t, z, y = 0) => { const p = new THREE.Shape([[0, 0], [s, -s * 1.15], [s - t * 1.5, -s * 1.15], [0, -t * 2.1], [t * 1.5 - s, -s * 1.15], [-s, -s * 1.15]].map(q => new THREE.Vector2(...q))); flat(new THREE.ShapeGeometry(p), z, g).position.y = y; }, // tip on the target
  ink: (w, h, x, y, z) => { const m = flat(new THREE.PlaneGeometry(w, h), z, g); m.position.x = x; m.position.y = y; m.material = inkMat(); },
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
  part('body', tube); part('lens', tube); part('foot', tube)[0].position.y = -down;
  const [w] = part('neck', tube); w.position.y = O.neck; w.scale.y = (O.rail + O.neck - 0.003 + down) / 0.01;
  if (!O.scope) { O.ret(pen(view)); return { g, ...O }; }
  part('eye', view); O.ret(pen(view), O.rear - 0.009); view.add(shade(0.0204, O.rear - 0.0085)); view.visible = false;
  return { g, ...O, aimed: on => { tube.visible = !on; view.visible = on; } };
}
function foregrip(M) { // top at y = 0
  const g = new THREE.Group(), b = new Builder();
  b.box(M.matte, 0.034, 0.012, 0.06, 0, -0.003, 0, 0, 0, 0, 0.003); b.box(M.steel, 0.038, 0.005, 0.036, 0, 0.001, 0, 0, 0, 0, 0.001);
  b.add(M.matte, genericAttrs(new THREE.CylinderGeometry(0.0145, 0.0165, 0.1, 22)), 0, -0.057, 0);
  for (let i = 0; i < 6; i++) b.cyl(M.matte, 0.0166, 0.0166, 0.005, 0, -0.022 - i * 0.013, 0, 'y', 22);
  b.cyl(M.matte, 0.018, 0.018, 0.008, 0, -0.109, 0, 'y', 22);
  return b.build(g);
}

// highest point of the gun's body at (x, z) from above, viewmodel space
const _ray = new THREE.Raycaster(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
function probe(vm) {
  vm.rifle.updateWorldMatrix(true, true);
  const M = vm.rifle.matrixWorld, inv = M.clone().invert(), body = []; vm.hd.traverse(o => { if (o.isMesh && o.visible) body.push(o); });
  const cast = (x, y, z, dy) => {
    _ray.set(_o.set(x, y, z).applyMatrix4(M), _d.set(0, dy, 0).transformDirection(M)); _ray.near = 0; _ray.far = 1;
    const h = _ray.intersectObjects(body, false)[0]; return h ? _o.copy(h.point).applyMatrix4(inv).y : null;
  };
  return { top: (x, z) => cast(x, 0.3, z, -1), under: (x, z) => cast(x, -0.3, z, 1) };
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
  const P = PLACE[id] || {}, meshes = [vm.mag, vm.magFresh].filter(Boolean).flatMap(g => { const l = []; g.traverse(o => { if (o.isMesh && o.userData.hd) l.push([g, o]); }); return l; });
  if (!fit?.mag || !meshes.length) return;
  const b = fit.mag.box, k = P.k ?? 1.35, S = new THREE.Matrix4(), c = b.getCenter(new THREE.Vector3());
  if (P.ext === 'x') S.makeScale(k, 1, 1).premultiply(new THREE.Matrix4().makeTranslation(b.max.x * (1 - k), 0, 0)); // sticks out to the left
  else { const w = P.ext === 'all' ? k : 1; S.makeScale(w, k, w).premultiply(new THREE.Matrix4().makeTranslation(c.x * (1 - w), fit.mag.well * (1 - k), c.z * (1 - w))); }
  const rest = vm.magRest ||= new THREE.Matrix4().compose(vm.mag.position, vm.mag.quaternion, vm.mag.scale); // called with the magazine in place
  S.premultiply(rest.clone().invert()).multiply(rest);
  for (const [, o] of meshes) { const m = o.userData.rest ||= o.matrix.clone(); if (on) o.matrix.multiplyMatrices(S, m); else o.matrix.copy(m); }
}

export function dress(vm, id, att, fit) {
  if (!vm.hd || !PLACE[id]) return { aim: null };
  const a = fitAttach(id, att), P = PLACE[id], M = materials(), D = vm.dress ||= { muzzle: vm.muzzle.position.clone(), parts: {} }, parts = D.parts;
  const make = (k, f) => (parts[k] ||= f());
  if (P.clip && !D.own) D.own = takeOff(vm, P.clip);
  for (const o of D.own || []) o.visible = !a.optic || !opticsLib();
  // silencer
  vm.muzzle.position.copy(D.muzzle);
  if (a.muzzle) {
    const len = id === 'vega' || id === 'brisant' ? 0.15 : 0.17;
    make('silencer', () => { const g = silencer(M, id === 'brisant' ? 0.023 : 0.0185, len); g.position.copy(D.muzzle); g.position.y += P.bore || 0; vm.rifle.add(g); return g; });
    vm.muzzle.position.copy(parts.silencer.position); vm.muzzle.position.z -= len + 0.004;
  }
  if (parts.silencer) parts.silencer.visible = !!a.muzzle;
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
    vm.aimed = O.aimed || null; O.aimed?.(false);
  } else vm.aimed = null;
  // grip: under the palm point of the handguard, carried by the pump when there is one
  if (a.grip && fit?.palm) make('grip', () => {
    const g = foregrip(M), z = fit.palm.z, y = probe(vm).under(0, z); g.position.set(0, Math.max(y ?? -1, fit.palm.y + 0.027), z);
    if (vm.pump) { g.position.sub(vm.pump.position); vm.pump.add(g); } else vm.rifle.add(g); return g;
  });
  if (parts.grip) parts.grip.visible = !!a.grip;
  // magazine; pump gun: longer tube under the barrel
  if (id === 'brisant') {
    if (a.mag) make('tube', () => { const g = new THREE.Group(), b = new Builder(); b.cyl(M.blued, 0.0125, 0.0125, 0.09, 0, 0, -0.03, 'z', 24); b.cyl(M.steel, 0.0135, 0.013, 0.014, 0, 0, -0.078, 'z', 24); b.build(g); g.position.copy(D.muzzle); g.position.y -= P.tube ?? 0.02; vm.rifle.add(g); return g; });
    if (parts.tube) parts.tube.visible = !!a.mag;
  } else stretchMag(vm, id, fit, !!a.mag);
  vm.rifle.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  return { aim };
}
