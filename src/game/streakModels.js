// Shapes of the kill streak rewards, made here (no file to load): RC-XD, combat helicopter, jet of the « Foudroiement ».
// Each is one merged mesh with colours per vertex (one draw call) plus the few parts that move or glow. Nose towards -Z.
// Names start with `streak_`: bullets and eyes do not take them for the scenery (core/shape.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
// one part: geometry, colour, position, rotation, scale
function part(geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv');
  return g.applyMatrix4(_m.compose(new THREE.Vector3(...p), _q.setFromEuler(_e.set(...r)), new THREE.Vector3(...s)));
}
const box = (w, h, d, ...a) => part(new THREE.BoxGeometry(w, h, d), ...a);
const cyl = (r0, r1, h, n, ...a) => part(new THREE.CylinderGeometry(r0, r1, h, n), ...a);
// skin stretched over ellipses: rings = [[z, half width, half height, y], ...] from the nose to the tail
function loft(rings, color, sides = 14, square = 2.6) {
  const pos = [], idx = [];
  for (const [z, w, h, y] of rings) for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = (Math.abs(c) ** square + Math.abs(s) ** square) ** (-1 / square);
    pos.push(c * k * w, y + s * k * h, z);
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < sides; i++) { const a = r * sides + i, b = r * sides + (i + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  for (const [r, a, b] of [[0, 1, 0], [rings.length - 1, 0, 1]]) { // both ends closed
    const c = pos.length / 3; pos.push(0, rings[r][3], rings[r][0]); for (let i = 0; i < sides; i++) idx.push(c, r * sides + (i + a) % sides, r * sides + (i + b) % sides);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return part(g, color);
}
// flat plate from its outline [x, z], `t` thick
function plate(pts, t, color, p, r) {
  const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  return part(new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateX(-Math.PI / 2), color, p, r);
}
const merged = (parts, mat, name) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); m.name = name; return m; };
const paint = (rough, metal) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal });
const glow = color => new THREE.MeshBasicMaterial({ color });

// ------------------------------------------------------------------ RC-XD, 60 cm long
let carKit = null;
export function buildCar() {
  if (!carKit) {
    const O = 0xb4531c, K = 0x17181a, M = 0x6d7073, C4 = 0xc9b98a;
    const body = [
      box(0.2, 0.035, 0.46, K, [0, 0.1, 0]), // chassis
      loft([[-0.27, 0.07, 0.02, 0.125], [-0.2, 0.1, 0.035, 0.135], [-0.08, 0.115, 0.05, 0.15], [0.02, 0.1, 0.065, 0.165], [0.16, 0.115, 0.045, 0.15], [0.25, 0.11, 0.03, 0.15]], O, 12, 4),
      box(0.13, 0.05, 0.13, K, [0, 0.215, -0.01], [-0.12, 0, 0]), // cabin
      box(0.3, 0.012, 0.075, K, [0, 0.27, 0.235], [0.22, 0, 0]), box(0.012, 0.09, 0.03, M, [0.07, 0.22, 0.225]), box(0.012, 0.09, 0.03, M, [-0.07, 0.22, 0.225]), // spoiler
      box(0.26, 0.025, 0.02, M, [0, 0.105, -0.285]), // bumper
      box(0.15, 0.045, 0.07, C4, [0, 0.213, 0.105]), box(0.155, 0.047, 0.012, K, [0, 0.213, 0.085]), box(0.155, 0.047, 0.012, K, [0, 0.213, 0.125]), // charge and its tape
      box(0.05, 0.022, 0.04, 0x2f3a2c, [0.02, 0.246, 0.105]), cyl(0.004, 0.004, 0.09, 5, 0xa01818, [-0.04, 0.235, 0.07], [1.2, 0, 0.5]),
      cyl(0.0025, 0.0035, 0.34, 5, K, [0.085, 0.36, 0.17], [0.16, 0, 0]), // antenna
      box(0.045, 0.02, 0.012, 0xe9e2c4, [0.06, 0.15, -0.235]), box(0.045, 0.02, 0.012, 0xe9e2c4, [-0.06, 0.15, -0.235]),
      ...[-0.17, 0.17].flatMap(z => [box(0.3, 0.018, 0.022, M, [0, 0.085, z]), cyl(0.014, 0.014, 0.1, 6, 0x8a2a1a, [0.1, 0.14, z], [0, 0, 0.5]), cyl(0.014, 0.014, 0.1, 6, 0x8a2a1a, [-0.1, 0.14, z], [0, 0, -0.5])]),
    ];
    const tyre = [part(new THREE.TorusGeometry(0.052, 0.032, 8, 16), K, [0, 0, 0], [0, Math.PI / 2, 0], [1.35, 1, 1]), cyl(0.036, 0.036, 0.055, 8, M, [0, 0, 0], [0, 0, Math.PI / 2])];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; tyre.push(box(0.075, 0.014, 0.012, 0x101112, [0, Math.cos(a) * 0.082, Math.sin(a) * 0.082], [a, 0, 0])); }
    carKit = { body: mergeGeometries(body), tyre: mergeGeometries(tyre), mat: paint(0.55, 0.25), led: new THREE.SphereGeometry(0.012, 8, 6), blob: new THREE.CircleGeometry(0.3, 20) };
  }
  const K = carKit, root = new THREE.Group(), hull = new THREE.Group(); root.name = 'streak_car'; root.visible = false;
  const add = (g, m, n, to = hull) => { const o = new THREE.Mesh(g, m); o.name = `streak_car_${n}`; to.add(o); return o; };
  add(K.body, K.mat, 'body');
  const wheels = [[-0.155, -0.17], [0.155, -0.17], [-0.155, 0.17], [0.155, 0.17]].map(([x, z], i) => { const h = new THREE.Group(); h.position.set(x, 0.085, z); hull.add(h); return { hinge: h, mesh: add(K.tyre, K.mat, 'wheel', h), front: i < 2 }; });
  const led = add(K.led, glow(0x40d9ff), 'led'); led.position.set(0.085, 0.53, 0.198);
  const blob = add(K.blob, new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.42, depthWrite: false }), 'shadow', root); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; blob.scale.set(0.75, 1.1, 1); blob.renderOrder = 2;
  root.add(hull);
  return { root, hull, wheels, led };
}

// ------------------------------------------------------------------ combat helicopter, 13 m long, rotor 12 m
export function buildHeli() {
  const G = 0x3f463a, D = 0x2a2f28, K = 0x141617, M = 0x55595a, root = new THREE.Group(); root.name = 'streak_heli'; root.visible = false;
  const body = [
    loft([[-4.3, 0.12, 0.12, -0.35], [-4, 0.38, 0.36, -0.3], [-3.2, 0.62, 0.62, -0.15], [-2.2, 0.78, 0.86, 0], [-0.6, 0.92, 1.02, 0.1], [1, 0.92, 1, 0.15], [2.2, 0.66, 0.74, 0.35], [3.4, 0.36, 0.4, 0.62], [6.4, 0.2, 0.24, 0.85], [7.4, 0.12, 0.2, 0.92]], G, 16, 2.8),
    loft([[-1.4, 0.3, 0.12, 1.12], [-0.9, 0.55, 0.32, 1.2], [0.4, 0.6, 0.38, 1.24], [1.6, 0.45, 0.28, 1.15], [2.3, 0.2, 0.12, 1]], D, 12, 3), // engines
    ...[-1, 1].flatMap(s => [
      cyl(0.2, 0.2, 0.9, 12, K, [s * 0.62, 1.12, -0.25], [Math.PI / 2, 0, 0]), cyl(0.24, 0.18, 0.5, 12, M, [s * 0.66, 1.12, 1.3], [Math.PI / 2, 0, s * 0.35]), // intakes, exhausts
      plate([[0, -0.55], [s * 1.9, -0.3], [s * 1.9, 0.35], [0, 0.55]], 0.12, G, [s * 0.8, -0.18, 0.3], [0, 0, s * -0.08]), // stub wings
      cyl(0.26, 0.26, 1.5, 14, D, [s * 1.75, -0.5, 0], [Math.PI / 2, 0, 0]), cyl(0.2, 0.26, 0.12, 14, K, [s * 1.75, -0.5, -0.8], [-Math.PI / 2, 0, 0]), box(0.1, 0.24, 0.6, D, [s * 1.75, -0.22, 0]), // rocket pods
      cyl(0.09, 0.09, 1.7, 8, 0x6b6f60, [s * 2.45, -0.42, 0], [Math.PI / 2, 0, 0]), cyl(0.09, 0.09, 1.7, 8, 0x6b6f60, [s * 2.45, -0.62, 0], [Math.PI / 2, 0, 0]), box(0.08, 0.3, 0.8, D, [s * 2.45, -0.4, 0]),
      ...[-0.42, -0.62].map(y => cyl(0.02, 0.09, 0.22, 8, K, [s * 2.45, y, -0.95], [-Math.PI / 2, 0, 0])),
      cyl(0.045, 0.045, 1.05, 6, K, [s * 0.95, -1.25, -1], [0, 0, s * 0.5]), cyl(0.22, 0.22, 0.16, 12, K, [s * 1.18, -1.62, -1], [0, 0, Math.PI / 2]), // wheels
      plate([[0, -0.3], [s * 1.25, -0.05], [s * 1.25, 0.4], [0, 0.4]], 0.07, G, [s * 0.15, 0.95, 5.9]),
      box(0.02, 0.5, 0.7, 0x343a30, [s * 0.93, 0.1, 0.1]),
    ]),
    plate([[0, -0.45], [0, 0.6], [1.7, 1.5], [1.7, 0.95]], 0.12, G, [0.06, 0.9, 6.7], [0, 0, Math.PI / 2]), // fin
    cyl(0.12, 0.16, 0.6, 10, K, [0, 1.75, 0]), cyl(0.3, 0.34, 0.16, 12, M, [0, 1.98, 0]), // mast
    cyl(0.2, 0.2, 0.3, 14, K, [0, -0.85, -3.2]), cyl(0.06, 0.06, 1.5, 8, K, [0, -0.98, -3.9], [Math.PI / 2, 0, 0]), cyl(0.085, 0.085, 0.25, 8, M, [0, -0.98, -4.55], [Math.PI / 2, 0, 0]), // gun
    part(new THREE.SphereGeometry(0.24, 12, 10), K, [0, -0.52, -4.15]), // sight
    cyl(0.05, 0.05, 0.6, 6, K, [0, 0.35, 7.2], [0.5, 0, 0]),
  ];
  const hull = merged(body, paint(0.7, 0.25), 'streak_heli_body'); hull.castShadow = true; root.add(hull);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d1a20, roughness: 0.12, metalness: 0.6 });
  const glass = merged([
    loft([[-3.75, 0.1, 0.05, 0.12], [-3.3, 0.44, 0.34, 0.3], [-2.7, 0.56, 0.52, 0.42], [-2.2, 0.6, 0.55, 0.5]], 0xffffff, 14, 2.4),
    loft([[-2.12, 0.6, 0.6, 0.56], [-1.5, 0.66, 0.68, 0.72], [-0.9, 0.62, 0.5, 0.8]], 0xffffff, 14, 2.4),
  ], glassMat, 'streak_heli_glass'); root.add(glass);
  // blades: turned by the game, and a blurred disc over them
  const blades = [0, 1, 2, 3].map(i => box(0.34, 0.03, 5.8, K, [Math.sin(i * Math.PI / 2) * 3.1, 0, Math.cos(i * Math.PI / 2) * 3.1], [0, i * Math.PI / 2, 0]));
  const rotor = merged(blades, paint(0.8, 0.1), 'streak_heli_rotor'); rotor.position.set(0, 2.08, 0); root.add(rotor);
  const blur = new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.RingGeometry(0.4, 6, 40), blur); disc.name = 'streak_heli_disc'; disc.rotation.x = -Math.PI / 2; disc.position.y = 2.1; root.add(disc);
  const tail = merged([0, 1, 2, 3].map(i => box(0.03, 1.1, 0.14, K, [0, Math.cos(i * Math.PI / 2) * 0.55, Math.sin(i * Math.PI / 2) * 0.55], [i * Math.PI / 2, 0, 0])), rotor.material, 'streak_heli_tail'); tail.position.set(0.24, 2.1, 8); root.add(tail);
  const red = glow(0xff2a1a), side = glow(0x40d9ff);
  const lamp = (m, r, x, y, z) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), m); o.name = 'streak_heli_lamp'; o.position.set(x, y, z); root.add(o); return o; };
  const beacon = lamp(red, 0.09, 0, -1.02, 0.6); lamp(side, 0.08, 2.75, -0.2, 0.2); lamp(side, 0.08, -2.75, -0.2, 0.2);
  root.traverse(o => { o.frustumCulled = false; });
  return { root, rotor, tail, beacon, side, muzzle: new THREE.Vector3(0, -0.98, -4.7) };
}

// ------------------------------------------------------------------ jet, 13 m long
let jetKit = null;
export function buildJet() {
  if (!jetKit) {
    const G = 0x6c7378, D = 0x4a5055, K = 0x15181b;
    const parts = [
      loft([[-7, 0.04, 0.04, 0], [-5.8, 0.3, 0.3, 0], [-4, 0.52, 0.6, 0.08], [-1.5, 0.8, 0.7, 0.05], [2.5, 0.95, 0.6, 0], [5.6, 0.7, 0.45, 0]], G, 14, 2.6),
      loft([[-4.7, 0.05, 0.05, 0.5], [-3.9, 0.3, 0.34, 0.6], [-2.8, 0.32, 0.36, 0.68], [-1.4, 0.12, 0.1, 0.66]], K, 10, 2),
      ...[-1, 1].flatMap(s => [
        plate([[0, -2], [s * 4.6, 2.1], [s * 4.6, 3], [0, 3.4]], 0.12, G, [s * 0.6, -0.05, 0]), plate([[0, 0], [s * 2.1, 1.3], [s * 2.1, 1.9], [0, 1.7]], 0.09, D, [s * 0.6, 0, 4]),
        plate([[0, 0], [1.9, 0], [2.6, 1.9], [1.6, 1.9]].map(([z, y]) => [y * -1, z]), 0.1, D, [s * 0.65, 0.3, 3.2], [0, 0, s * -0.25 - Math.PI / 2]),
        cyl(0.36, 0.42, 1.1, 12, K, [s * 0.42, 0, 5.8], [Math.PI / 2, 0, 0]),
      ]),
    ];
    jetKit = { body: mergeGeometries(parts), mat: paint(0.5, 0.4), fire: glow(new THREE.Color(3, 1.3, 0.4)), flame: new THREE.ConeGeometry(0.3, 2.2, 10).rotateX(Math.PI / 2) };
  }
  const root = new THREE.Group(); root.name = 'streak_jet'; root.visible = false;
  const b = new THREE.Mesh(jetKit.body, jetKit.mat); b.name = 'streak_jet_body'; root.add(b);
  for (const s of [-1, 1]) { const f = new THREE.Mesh(jetKit.flame, jetKit.fire); f.name = 'streak_jet_flame'; f.position.set(s * 0.42, 0, 7.4); root.add(f); }
  root.traverse(o => { o.frustumCulled = false; });
  return { root };
}
