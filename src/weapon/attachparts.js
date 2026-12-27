// 3D models of the attachments (attachments.js), first person. They are placed on the HD body of the weapon by looking at it:
// silencer on the muzzle, optic on the top of the receiver (rays from above), grip under the handguard, longer magazine.
// dress(vm, id, att, fit) shows what `att` asks for on a kit (viewmodel space: barrel -Z, up +Y) and returns
// { aim } : sight picture of the optic (as hdskin.js aimFit), null with the weapon's own sights.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, patchViewmodel, patchDepthOnly } from './viewmodel.js';
import { fitAttach } from './attachments.js';

// optic: z of its middle (viewmodel space). clip: the weapon's own red-dot sight, taken off for another optic
// ([along0, along1, up] in the model's own axes, everything above `up`). bore: shift of the silencer from the measured muzzle
// ext: way the longer magazine grows (default down), k: how much
const PLACE = {
  rifle: { optic: -0.035 }, kr7: { optic: -0.03 }, c2: { optic: -0.045, clip: [-0.012, 0.05, 0.0215] }, frelon: { optic: -0.03, ext: 'x' },
  vega: { optic: 0.005, k: 1.9 }, brisant: { optic: -0.09 }, enclume: { optic: -0.03, ext: 'all', k: 1.18 }, sr3: { k: 1.45 }, sniper: { k: 1.45 },
};
const RED = 0xff2a1a, SIGHT_UP = 0.009;
let glow = null, own = null;
// smooth black housings and clear lenses, on top of the weapons' materials
const materials = () => (own ||= { ...getMaterials(),
  matte: patchViewmodel(new THREE.MeshStandardMaterial({ color: 0x141517, roughness: 0.52, metalness: 0.35 })),
  coated: patchViewmodel(new THREE.MeshStandardMaterial({ color: 0x6f8fae, roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.09, depthWrite: false })) });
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
// optics: y = 0 on the line of sight, z = 0 in the middle; `h` = height above the receiver. relief: eye to the rear of the optic
const mount = (b, M, h, bottom, w, len) => {
  const top = -bottom, tall = h - bottom;
  b.box(M.matte, w, tall, len, 0, top - tall / 2, 0, 0, 0, 0, 0.002);
  b.box(M.steel, w + 0.008, 0.009, len * 0.8, 0, -h + 0.0045, 0, 0, 0, 0, 0.0015);
  b.cyl(M.steel, 0.005, 0.005, 0.008, w / 2 + 0.006, -h + 0.005, 0, 'x', 12);
};
const OPTICS = {
  reddot(M, h) {
    const g = new THREE.Group(), b = new Builder(), R = 0.0215, r = 0.0188, l = 0.026;
    b.add(M.matte, lathe([[r, l], [R, l], [R, -l], [r, -l], [r, l]]));
    b.add(M.steel, lathe([[r, -l + 0.003], [R + 0.001, -l + 0.003], [R + 0.001, -l - 0.003], [r, -l - 0.003], [r, -l + 0.003]]));
    mount(b, M, h, R - 0.003, 0.022, 0.04);
    b.cyl(M.matte, 0.0075, 0.0075, 0.012, R + 0.004, 0, 0.004, 'x', 18); b.cyl(M.matte, 0.0065, 0.0065, 0.01, 0, R + 0.003, 0.004, 'y', 18);
    b.add(M.coated, genericAttrs(new THREE.CircleGeometry(r, 32)), 0, 0, -l + 0.002);
    b.build(g); flat(new THREE.CircleGeometry(0.0011, 20), -l + 0.004, g);
    return { g, rear: l, relief: 0.15 };
  },
  holo(M, h) {
    const g = new THREE.Group(), b = new Builder(), w = 0.027, t = 0.019, l = 0.034; // half width, half height, half length
    for (const s of [-1, 1]) b.box(M.matte, 0.005, t * 2 + 0.006, l * 1.1, s * (w + 0.0025), 0, -l * 0.35, 0, 0, 0, 0.0015);
    b.box(M.matte, w * 2 + 0.01, 0.005, l * 1.1, 0, t + 0.0025, -l * 0.35, 0, 0, 0, 0.0015);
    b.box(M.matte, w * 2 + 0.01, 0.012, l * 2, 0, -t - 0.006, 0, 0, 0, 0, 0.003);
    for (const x of [-0.009, 0.009]) b.box(M.dark, 0.009, 0.005, 0.003, x, -t - 0.006, l); // buttons
    if (h > t + 0.012) mount(b, M, h, t + 0.01, 0.03, l * 1.5);
    b.add(M.coated, genericAttrs(new THREE.PlaneGeometry(w * 2, t * 2)), 0, 0, -l * 0.6);
    b.build(g);
    const z = -l * 0.6 + 0.002; flat(new THREE.CircleGeometry(0.0008, 16), z, g); flat(new THREE.RingGeometry(0.0068, 0.0074, 48), z, g);
    for (let i = 0; i < 4; i++) { const m = flat(new THREE.PlaneGeometry(0.0006, 0.0026), z, g), a = i * Math.PI / 2; m.position.x = Math.sin(a) * 0.0083; m.position.y = Math.cos(a) * 0.0083; m.rotation.z = -a; }
    return { g, rear: l, relief: 0.14 };
  },
  scope3(M, h) { // aiming: the tube is hidden and only the ring of the eyepiece frames the view (`tube`, hidden by aimed())
    const g = new THREE.Group(), tube = new THREE.Group(), b = new Builder(), r = 0.0205, R = 0.023, l = 0.06;
    b.add(M.matte, lathe([[R, l - 0.012], [0.0165, l - 0.024], [0.0165, -0.02], [0.0225, -0.04], [0.0225, -l], [0.02, -l]]));
    b.cyl(M.matte, 0.009, 0.009, 0.014, 0, 0.021, 0.004, 'y', 18); b.cyl(M.matte, 0.009, 0.009, 0.014, 0.021, 0, 0.004, 'x', 18);
    b.add(M.coated, genericAttrs(new THREE.CircleGeometry(0.02, 32)), 0, 0, -l + 0.002, 0, Math.PI, 0);
    b.add(M.dark, genericAttrs(new THREE.CircleGeometry(r, 32)), 0, 0, l - 0.012); // seen from behind at the hip: dark glass
    mount(b, M, h, 0.014, 0.022, 0.06); b.build(tube); g.add(tube);
    b.add(M.dark, lathe([[r, l], [R, l], [R, l - 0.012], [r, l - 0.012], [r, l]], 64)); b.build(g);
    const z = l - 0.006, t = 0.00018, bar = (w, hh, x, y) => { const m = flat(new THREE.PlaneGeometry(w, hh), z, ret); m.position.x = x; m.position.y = y; m.material = M.dark; };
    const ret = new THREE.Group(); g.add(ret); ret.visible = false;
    bar(0.0135, t, -0.0122, 0); bar(0.0135, t, 0.0122, 0); bar(t, 0.0135, 0, -0.0122);
    for (const y of [-0.0028, -0.0046]) bar(0.0022, t, 0, y);
    flat(new THREE.CircleGeometry(0.0004, 16), z, ret);
    return { g, rear: l, relief: 0.046, aimed: on => { tube.visible = !on; ret.visible = on; } };
  },
};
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
  for (const o of D.own || []) o.visible = !a.optic;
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
  if (a.optic) {
    const O = make(a.optic, () => {
      const at = D.at ||= (() => { // rail = top under the optic; line = clear of everything behind it and just above the front sight
        const p = probe(vm); let rail = -1, clear = -1;
        for (const x of [-0.006, 0, 0.006]) { for (let z = -0.02; z <= 0.021; z += 0.01) rail = Math.max(rail, p.top(x, P.optic + z) ?? -1); for (let z = 0.03; z < 0.2; z += 0.006) clear = Math.max(clear, p.top(x, P.optic + z) ?? -1); }
        return { rail, clear, front: fit?.front?.y ?? -1 };
      })();
      const min = { reddot: 0.03, holo: 0.031, scope3: 0.032 }[a.optic], y = Math.max(at.rail + min, at.clear + 0.012, at.front + SIGHT_UP);
      const o = OPTICS[a.optic](M, y - at.rail + 0.001); o.y = y; o.g.position.set(0, y, P.optic); vm.rifle.add(o.g); return o;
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
