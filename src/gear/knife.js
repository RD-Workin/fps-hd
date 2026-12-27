// The knives. blade(): the steel of the combat knife, shared by the one in hand (weapon/models/knife.js) and the throwing
// knife below. Blade along -Z, edge down, origin at the guard.
import * as THREE from 'three';

/** ground blade: flat spine, two hollow faces meeting at the edge, clip point. L length, H height, W spine thickness */
export function bladeGeo(L = 0.17, H = 0.032, W = 0.0042, clip = 0.3) {
  // outline of the profile from the guard to the point: [z along the blade 0..1, y of the spine, y of the edge]
  const N = 22, pos = [], S = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, c = Math.max(0, (t - (1 - clip)) / clip), e = Math.max(0, (t - 0.62) / 0.38);
    const spine = H * (0.5 - 0.42 * c * c * 0.9 - 0.05 * c), edge = -H * 0.5 + H * (0.5 + 0.08) * Math.pow(e, 2.2);
    S.push([-L * t, spine, Math.min(edge, spine), W * 0.5 * (1 - 0.75 * Math.max(0, (t - 0.6) / 0.4))]);
  }
  const tri = (a, b, c) => pos.push(...a, ...b, ...c), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let i = 0; i < N; i++) {
    const [z0, s0, e0, w0] = S[i], [z1, s1, e1, w1] = S[i + 1], m0 = s0 - (s0 - e0) * 0.42, m1 = s1 - (s1 - e1) * 0.42; // m: where the bevel starts
    for (const x of [1, -1]) {
      const f = (a, b, c, d) => (x > 0 ? quad(a, b, c, d) : quad(d, c, b, a));
      f([x * w0, s0, z0], [x * w0, m0, z0], [x * w1, m1, z1], [x * w1, s1, z1]);
      f([x * w0, m0, z0], [0, e0, z0], [0, e1, z1], [x * w1, m1, z1]);
    }
    quad([-w0, s0, z0], [w0, s0, z0], [w1, s1, z1], [-w1, s1, z1]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}

/** throwing knife, all steel: 24 cm, balanced around the origin */
let mats = null; // shared by every one: each camouflage has one copy of them (weapon/camoskin.js)
export function buildThrowKnife() {
  const g = new THREE.Group(), [steel, grip] = mats ||= [new THREE.MeshStandardMaterial({ name: 'blade', color: 0xb4b9be, roughness: 0.28, metalness: 0.95, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ name: 'bladegrip', color: 0x26292c, roughness: 0.55, metalness: 0.6 })];
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); g.add(o); return o; };
  add(bladeGeo(0.125, 0.026, 0.004, 0.45), steel, 0, 0, -0.01);
  add(new THREE.BoxGeometry(0.0045, 0.018, 0.1), grip, 0, 0, 0.04);
  for (const z of [0.012, 0.036, 0.06]) add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.0052, 12), steel, 0, 0, z).rotation.z = Math.PI / 2;
  add(new THREE.TorusGeometry(0.011, 0.003, 8, 18), steel, 0, 0, 0.099).rotation.y = Math.PI / 2;
  return g;
}
