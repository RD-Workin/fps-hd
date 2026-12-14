// Photoreal props (Poly Haven models, CC0; built by scripts/gfx/props_hd/build.py into one GLB): crates, barrels, tyres,
// concrete barriers, covered cars, lamps and the small clutter along the walls (scatter.json, written by map.py).
// The procedural kit still runs for every prop (colliders, nav, night lights) — only its look is redirected to the
// legacy geometry set, hidden once the photoreal map and these models are loaded. One InstancedMesh per model part.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/world/props/';
const R = Math.PI / 2;
const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

export function createHDProps() {
  const req = []; // { n: model, p: [x, y, z], ry, rx, fit: [w, h, d] | null, s: [sx, sy, sz], centre }
  const add = (n, x, y, z, o = {}) => req.push({ n, p: [x, y, z], ry: o.ry ?? 0, rx: o.rx ?? 0, fit: o.fit ?? null, s: o.s ?? null, centre: !!o.centre });

  // run a kit prop with its procedural look sent to the legacy set GO (colliders / lights unchanged)
  function wrap(K, GO) {
    const G = K.G;
    const legacy = (fn) => (...a) => { const save = {}; for (const k in G) { save[k] = G[k]; if (GO[k]) G[k] = GO[k]; } try { return fn(...a); } finally { Object.assign(G, save); } };
    const { Car, Jersey, Lamp, Tyres } = K;
    // low-poly foliage blobs on walls and net piles: no photoreal match at this budget, left out of the HD look
    for (const k of ['vine', 'NetPile']) if (K[k]) K[k] = legacy(K[k]);
    K.Car = (x, z, alongX, c) => { legacy(Car)(x, z, alongX, c); add('covered_car', x, K.F(x, z), z, { ry: alongX ? R : 0, fit: [1.8, 1.45, 4.6] }); };
    K.Jersey = (x, z, alongX, L = 3) => {
      legacy(Jersey)(x, z, alongX, L);
      const n = Math.max(1, Math.round(L / 1.55)), l = L / n;
      for (let i = 0; i < n; i++) { const t = -L / 2 + l * (i + 0.5), px = alongX ? x + t : x, pz = alongX ? z : z + t;
        add(hash(px, pz) < 0.5 ? 'concrete_road_barrier' : 'concrete_road_barrier_02', px, K.F(px, pz), pz, { ry: (alongX ? 0 : R) + (hash(px, pz, 1) - 0.5) * 0.04, fit: [l - 0.04, 0.86, 0.62] }); }
    };
    K.Lamp = (x, z, ang) => {
      legacy(Lamp)(x, z, ang); const y = K.F(x, z), L = K.lights[K.lights.length - 1];
      if (L) { L.x = x; L.z = z; L.y = y + 3.55; }
      add('street_lamp_01', x, y, z, { ry: ang, s: [1.08, 1.08, 1.08] });
    };
    K.Tyres = (x, z, n = 3) => {
      legacy(Tyres)(x, z, n); const y = K.F(x, z);
      for (let i = 0; i < n; i++) add(i === n - 1 && hash(x, z) < 0.4 ? 'rusted_wheel_rim_01' : 'old_tyre', x + (hash(x, z, i) - 0.5) * 0.08, y + 0.145 + i * 0.29, z, { rx: R, ry: hash(x, z, i + 5) * 6, s: i === n - 1 && hash(x, z) < 0.4 ? [1.6, 1.6, 1.6] : [1.6, 1.6, 1.6], centre: true });
    };
  }

  // after K.finish(): the instanced crates / barrels become models
  function fromKit(K) {
    for (const [x, yc, z, s, ry] of K.crates) {
      const h = hash(x, z + yc), y0 = yc - s / 2, c = Math.cos(ry), sn = Math.sin(ry);
      const at = (u, v) => [x + c * u + sn * v, z - sn * u + c * v]; // local (u along x, v along z) -> world
      if (h < 0.55) { // four ammo crates, 2 x 2
        for (let l = 0; l < 2; l++) for (const v of [-s / 4, s / 4]) { const [px, pz] = at(0, v);
          add('wooden_military_crate', px, y0 + l * s / 2, pz, { ry: ry + (hash(px, pz, l) - 0.5) * 0.06 + (hash(px, pz, l + 3) < 0.5 ? Math.PI : 0), fit: [s * 0.99, s / 2, s / 2 * 0.98] }); }
      } else { // eight boxes / plastic drums, 2 x 2 x 2
        const n = h < 0.85 ? 'cardboard_box_01' : 'industrial_pastic_container';
        for (let l = 0; l < 2; l++) for (const u of [-s / 4, s / 4]) for (const v of [-s / 4, s / 4]) { const [px, pz] = at(u, v);
          add(n, px, y0 + l * s / 2, pz, { ry: ry + (hash(px, pz, l) - 0.5) * 0.12, fit: [s / 2 * 0.97, s / 2, s / 2 * 0.97] }); }
      }
    }
    for (const [x, z, c, ry, y] of K.barrels) {
      const n = c === 0x9a4a2a ? 'Barrel_01' : c === 0x3f6b8c ? (hash(x, z) < 0.5 ? 'Barrel_02' : 'barrel_03') : (hash(x, z) < 0.6 ? 'barrel_03' : 'Barrel_01');
      add(n, x, y, z, { ry, fit: [0.6, 0.92, 0.6] });
    }
  }

  // clutter along the walls (map.py): [model, x, y, z, ry]
  function scatter(list) { for (const [n, x, y, z, ry] of list) add(n, x, y, z, { ry }); }

  function load({ scene, renderer }) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
    return new Promise((resolve, reject) => loader.load(BASE + 'props.glb', (gltf) => {
      const lib = {};
      gltf.scene.updateMatrixWorld(true);
      for (const root of gltf.scene.children) {
        const n = root.name.replace(/^prop_/, ''), parts = [];
        const inv = root.matrixWorld.clone().invert();
        root.traverse(o => { if (o.isMesh) parts.push({ g: o.geometry, m: o.material, local: inv.clone().multiply(o.matrixWorld) }); });
        const sz = root.userData.size || [1, 1, 1];
        for (const p of parts) { const ms = Array.isArray(p.m) ? p.m : [p.m]; for (const m of ms) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) m[k].anisotropy = aniso; }
        lib[n] = { parts, size: sz };
      }
      const byModel = {};
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Matrix4();
      for (const r of req) {
        const L = lib[r.n]; if (!L) continue;
        const [w, h, d] = L.size;
        const s = r.fit ? [r.fit[0] / w, r.fit[1] / h, r.fit[2] / d] : (r.s || [1, 1, 1]);
        M.compose(V.set(...r.p), Q.setFromEuler(E.set(r.rx, r.ry, 0, 'YXZ')), S.set(...s));
        if (r.centre) M.multiply(P.makeTranslation(0, -h / 2, 0));
        // spatial tiles (48 m) so frustum culling works on the instances
        const key = r.n + '|' + Math.floor(r.p[0] / 48) + ',' + Math.floor(r.p[2] / 48);
        (byModel[key] ||= []).push(M.clone());
      }
      const group = new THREE.Group(); group.name = 'world_props_hd';
      let tris = 0;
      for (const key in byModel) {
        const n = key.split('|')[0], L = lib[n], mats = byModel[key];
        for (const p of L.parts) {
          const im = new THREE.InstancedMesh(p.g, p.m, mats.length);
          mats.forEach((m, i) => im.setMatrixAt(i, P.multiplyMatrices(m, p.local)));
          im.instanceMatrix.needsUpdate = true; im.castShadow = im.receiveShadow = true; im.userData.static = true;
          im.computeBoundingSphere(); im.name = 'hdprop_' + n; group.add(im);
          if (L.size[1] < 0.8) { im.userData.small = true; im.castShadow = false; } // clutter: no shadow caster, out of the AO pre-pass
          tris += (p.g.index ? p.g.index.count : p.g.attributes.position.count) / 3 * mats.length;
        }
      }
      group.userData.tris = Math.round(tris); group.userData.count = req.length;
      // small clutter tiles fade out of the draw list beyond 45 m (checked a few times a second)
      const small = group.children.filter(m => m.userData.small).map(m => ({ m, c: m.boundingSphere.center.clone(), r: m.boundingSphere.radius }));
      let acc = 0;
      group.userData.update = (cam, dt) => { if ((acc += dt) < 0.25) return; acc = 0; for (const s of small) s.m.visible = cam.distanceTo(s.c) - s.r < 45; };
      scene.add(group); resolve(group);
    }, undefined, reject));
  }

  return { add, wrap, fromKit, scatter, load, req };
}
