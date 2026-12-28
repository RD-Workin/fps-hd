// First-person weapon lab: only the viewmodel in front of a simple backdrop, driven by hand (window.lab).
// Served by vite: http://localhost:5199/scripts/weapons/lab/index.html  (used by scripts/weapons/vmlab.cjs)
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { createWeapon } from '../../../src/weapon/index.js';
import { hdWeapons, wantWeapons } from '../../../src/weapon/hdskin.js';
import { preloadSoldiers } from '../../../src/soldiers/index.js';

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(1); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb4c4);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5;
const sun = new THREE.DirectionalLight(0xfff1dd, 2.6); sun.position.set(-3, 6, 2); scene.add(sun); scene.add(new THREE.HemisphereLight(0xcfe0ff, 0x6b5b45, 0.8));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x8a8070, roughness: 0.9 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
const wall = new THREE.Mesh(new THREE.BoxGeometry(30, 6, 0.4), new THREE.MeshStandardMaterial({ color: 0xd8cbb0, roughness: 0.9 })); wall.position.set(0, 3, -14); scene.add(wall);
for (let i = -3; i <= 3; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 0.3), new THREE.MeshStandardMaterial({ color: 0x555 })); p.position.set(i * 2, 2, -10); scene.add(p); }
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 500); camera.position.set(0, 1.7, 0); scene.add(camera);
const listeners = {};
const events = { on: (n, f) => (listeners[n] ||= []).push(f), off() {}, emit: (n, d) => (listeners[n] || []).forEach(f => f(d)) };
const input = { mouseDX: 0, mouseDY: 0, fireDown: false, firePressed: false, aimDown: false, reloadPressed: false, crouch: false, locked: true };
const player = { alive: true, frozen: false, onGround: true, moveSpeed: 0, yaw: 0, pitch: 0, headBob: 0, team: new URLSearchParams(location.search).get('team') || 'DEF', velocity: new THREE.Vector3(), position: new THREE.Vector3(), kit: {},
  getForward: v => camera.getWorldDirection(v), addRecoil() {}, lastShotTime: 0 };
const ctx = { scene, camera, renderer, player, events, input, time: 0, actors: [], paused: false, physics: { raycast: () => null }, game: { mode: 'sd', phase: 'live' } };
const w = createWeapon(ctx);
Object.assign(window, { __THREE: THREE, __Room: RoomEnvironment }); // scripts/menu/weapons.cjs
window.lab = {
  ctx, w,
  step(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { ctx.time += dt; w.update(dt); ctx.effects?.update?.(dt); input.reloadPressed = input.firePressed = false; } renderer.render(scene, camera); },
  give(id) { ctx.effects?.clear?.(); w.give(id); this.step(60); },
  ready: false,
};
globalThis.__SOLDIER_BASE = '/assets/soldiers/'; wantWeapons(); Promise.all([hdWeapons, preloadSoldiers(renderer)]).then(() => { setTimeout(() => { window.lab.ready = true; }, 300); });
renderer.setAnimationLoop(() => renderer.render(scene, camera));
// side view of an HD model (barrel to the left... right), grid every 5 cm from the bbox centre (anchor coordinates)
import { hdLib, frameInv, splitMag, VM_FIT } from '../../../src/weapon/hdskin.js';
window.lab.side = (id, win = null, magBox = null) => {
  const src = hdLib()[id].w, fi = frameInv(src);
  const g = new THREE.Group();
  const parts = splitMag(src, id), red = new THREE.MeshBasicMaterial({ color: 0xff2020 });
  src.traverse(o => { if (o.isMesh) { const pp = parts.get(o);
    for (const [geo, mat] of [[pp.body, new THREE.MeshNormalMaterial()], [pp.mag, red]]) { if (!geo) continue; const c = new THREE.Mesh(geo, mat); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld).premultiply(fi); g.add(c); } } });
  if (!magBox && VM_FIT[id]?.mag) magBox = VM_FIT[id].mag;
  const sc = new THREE.Scene(); sc.add(g); sc.background = new THREE.Color(0xffffff);
  const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
  let half = Math.max(sz.z, sz.y) * 0.55, asp = innerWidth / innerHeight, look = c.clone(), step = 0.05;
  if (win) { half = Math.max((win[3] - win[2]) / 2, (win[1] - win[0]) / 2 / asp); look.set(c.x, c.y + (win[2] + win[3]) / 2, c.z - (win[0] + win[1]) / 2); step = 0.01; }
  const cam = new THREE.OrthographicCamera(-half * asp, half * asp, half, -half, 0.01, 10);
  cam.position.set(look.x + 2, look.y, look.z); cam.lookAt(look);
  const lines = [];
  for (let a = -0.6; a <= 0.6001; a += step) lines.push(c.x, c.y - 0.5, c.z - a, c.x, c.y + 0.5, c.z - a, c.x, c.y + a, c.z - 0.6, c.x, c.y + a, c.z + 0.6);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lines.map((v, i) => i % 3 === 0 ? v + 0.3 : v), 3));
  sc.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xcccccc })));
  if (win) { const l5 = []; for (let a = -0.6; a <= 0.6001; a += 0.05) l5.push(c.x + 0.31, c.y - 0.5, c.z - a, c.x + 0.31, c.y + 0.5, c.z - a, c.x + 0.31, c.y + a, c.z - 0.6, c.x + 0.31, c.y + a, c.z + 0.6);
    const g5 = new THREE.BufferGeometry(); g5.setAttribute('position', new THREE.Float32BufferAttribute(l5, 3)); sc.add(new THREE.LineSegments(g5, new THREE.LineBasicMaterial({ color: 0x555555 }))); }
  if (magBox) { const [a0, a1, u0, u1] = magBox, q = [[a0, u0], [a1, u0], [a1, u1], [a0, u1]], l = [];
    for (let i = 0; i < 4; i++) { const p0 = q[i], p1 = q[(i + 1) % 4]; l.push(c.x + 0.32, c.y + p0[1], c.z - p0[0], c.x + 0.32, c.y + p1[1], c.z - p1[0]); }
    const gb = new THREE.BufferGeometry(); gb.setAttribute('position', new THREE.Float32BufferAttribute(l, 3)); sc.add(new THREE.LineSegments(gb, new THREE.LineBasicMaterial({ color: 0x00aa00 }))); }
  const ax = new THREE.BufferGeometry(); ax.setAttribute('position', new THREE.Float32BufferAttribute([c.x + 0.3, c.y, c.z - 0.6, c.x + 0.3, c.y, c.z + 0.6, c.x + 0.3, c.y - 0.5, c.z, c.x + 0.3, c.y + 0.5, c.z], 3));
  sc.add(new THREE.LineSegments(ax, new THREE.LineBasicMaterial({ color: 0xff0000 })));
  renderer.setAnimationLoop(null); renderer.render(sc, cam);
  return { size: sz.toArray(), half };
};
// silhouette profile: per 1 cm along the barrel (+ = muzzle), [along, top, bottom] in anchor coordinates (m)
window.lab.profile = (id, bin = 0.01) => {
  const src = hdLib()[id].w, fi = frameInv(src), v = new THREE.Vector3(), bins = new Map();
  const bb = new THREE.Box3().setFromObject(src).applyMatrix4(fi), c = bb.getCenter(new THREE.Vector3());
  src.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, m = new THREE.Matrix4().multiplyMatrices(fi, o.matrixWorld);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m); const a = -(v.z - c.z), u = v.y - c.y, k = Math.round(a / bin);
      const b = bins.get(k) || [k * bin, -9, 9]; b[1] = Math.max(b[1], u); b[2] = Math.min(b[2], u); bins.set(k, b); } });
  return [...bins.values()].sort((x, y) => x[0] - y[0]).map(b => b.map(x => +x.toFixed(3)));
};
// connected components of the HD mesh (by welded position), bbox in anchor coordinates [along, up]
window.lab.comps = (id) => {
  const src = hdLib()[id].w, fi = frameInv(src), out = [];
  const bb = new THREE.Box3().setFromObject(src).applyMatrix4(fi), c = bb.getCenter(new THREE.Vector3());
  src.traverse(o => { if (!o.isMesh) return;
    const g = o.geometry, P = g.attributes.position, I = g.index, m = new THREE.Matrix4().multiplyMatrices(fi, o.matrixWorld), v = new THREE.Vector3();
    const key = new Map(), id2 = new Int32Array(P.count);
    for (let i = 0; i < P.count; i++) { const k = P.getX(i).toFixed(5) + ',' + P.getY(i).toFixed(5) + ',' + P.getZ(i).toFixed(5); if (!key.has(k)) key.set(k, key.size); id2[i] = key.get(k); }
    const par = new Int32Array(key.size).map((_, i) => i); const f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    const n = I ? I.count : P.count, ix = i => I ? I.getX(i) : i;
    for (let t = 0; t < n; t += 3) { const a = f(id2[ix(t)]), b = f(id2[ix(t + 1)]), d = f(id2[ix(t + 2)]); par[b] = a; par[f(d)] = a; }
    const comp = new Map();
    for (let t = 0; t < n; t += 3) { const r = f(id2[ix(t)]); let e = comp.get(r); if (!e) comp.set(r, e = { tris: 0, a0: 9, a1: -9, u0: 9, u1: -9 });
      e.tris++; for (let k = 0; k < 3; k++) { v.fromBufferAttribute(P, ix(t + k)).applyMatrix4(m); const a = -(v.z - c.z), u = v.y - c.y; e.a0 = Math.min(e.a0, a); e.a1 = Math.max(e.a1, a); e.u0 = Math.min(e.u0, u); e.u1 = Math.max(e.u1, u); } }
    for (const e of comp.values()) if (e.tris > 20) out.push([e.tris, +e.a0.toFixed(3), +e.a1.toFixed(3), +e.u0.toFixed(3), +e.u1.toFixed(3)]);
  });
  return out.sort((x, y) => y[0] - x[0]);
};
