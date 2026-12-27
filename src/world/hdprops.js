// Photoreal props (Poly Haven models, CC0; built by scripts/gfx/props_hd/build.py into one GLB): crates, barrels, tyres,
// concrete barriers, covered cars, lamps and the small clutter along the walls (scatter.json, written by map.py).
// The procedural kit still runs for every prop (colliders, nav, night lights) — only its look is redirected to the
// legacy geometry set, hidden once the photoreal map and these models are loaded. One InstancedMesh per model part.
import { PHONE } from '../core/device.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { createLife } from './hdlife.js';
import { track } from '../core/loading.js';
import { tuneMaterials } from './materialTune.js';

const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/world/props/';
const R = Math.PI / 2;
// the story (same zones as map.py): the defenders hold the citadel (north) and both bomb sites, fortified with
// sandbags and military supplies; the attackers land on the port (south) among the containers
const military = (x, z) => z < -30 || Math.hypot(x + 56, z + 12) < 16 || Math.hypot(x - 60, z + 6) < 18;
const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };

export function createHDProps() {
  const req = []; // { n: model, p: [x, y, z], ry, rx, fit: [w, h, d] | null, s: [sx, sy, sz], centre }
  const planters = [], hedges = [], tents = []; // boxes that hddetail.js fills with plants / rebuilds: planters [x0, z0, x1, z1, soil y], hedges [x0, y0, z0, x1, y1, z1], tents [x, y, z, alongX]
  const lines = [], smokes = []; // washing lines / cables (map.py) and smoke columns (wrecks, rubble) for hdlife.js
  const add = (n, x, y, z, o = {}) => req.push({ n, p: [x, y, z], ry: o.ry ?? 0, rx: o.rx ?? 0, fit: o.fit ?? null, s: o.s ?? null, centre: !!o.centre, col: o.col ?? null });

  // run a kit prop with its procedural look sent to the legacy set GO (colliders / lights unchanged)
  let KIT = null; // the kit (its addSolid: physics + nav) for the colliders of the models that the kit never had
  // swap the colliders a kit call added (fn) for others: the photoreal model is not the procedural shape
  const reshape = (fn, boxes) => { const ph = KIT.physics.colliders, n0 = ph.length; fn(); const mat = ph[n0]?.material ?? 'wood'; ph.splice(n0);
    for (const b of boxes) KIT.addSolid(new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])), b[6] ?? mat, { noNav: true }); };
  function wrap(K, GO) {
    const G = K.G; KIT = K;
    const legacy = (fn) => (...a) => { const save = {}; for (const k in G) { save[k] = G[k]; if (GO[k]) G[k] = GO[k]; } try { return fn(...a); } finally { Object.assign(G, save); } };
    const { Car, Jersey, Lamp, Tyres } = K;
    // low-poly foliage blobs on walls and net piles: no photoreal match at this budget, left out of the HD look
    for (const k of ['vine', 'NetPile']) if (K[k]) K[k] = legacy(K[k]);
    K.Car = (x, z, alongX, c) => { // covered sedans and burnt-out wrecks (CC-BY)
      const h = hash(x, z, 9), y = K.F(x, z), cb = h < 0.5 ? 0.6 : 0.85; // colliders: the body, then the cabin on top of it (bonnet and boot are lower)
      const car = (l0, l1, w, y0, y1) => (alongX ? [x + l0, y + y0, z - w, x + l1, y + y1, z + w, 'metal'] : [x - w, y + y0, z + l0, x + w, y + y1, z + l1, 'metal']);
      reshape(() => legacy(Car)(x, z, alongX, c), [car(-2.25, 2.25, 0.88, 0, 0.95), car(-2.25 + cb, 2.25 - cb, 0.75, 0.95, 1.4)]);
      if (h < 0.5) add('covered_car', x, K.F(x, z), z, { ry: alongX ? R : 0, fit: [1.8, 1.45, 4.6] });
      else { add(h < 0.75 ? 'burned_car_a' : 'burned_car_b', x, K.F(x, z), z, { ry: (alongX ? R : 0) + (hash(x, z, 8) < 0.5 ? Math.PI : 0), fit: [1.8, 1.25, 4.5] });
        smokes.push([x, K.F(x, z) + 0.9, z, 0.7]); } // still smouldering
    };
    K.Jersey = (x, z, alongX, L = 3) => {
      legacy(Jersey)(x, z, alongX, L);
      if (z < 4 || military(x, z)) { // defenders' lines: sandbag walls (CC-BY) on the barrier footprint, ~3 m per wall
        const n = Math.max(1, Math.round(L / 3)), l = L / n;
        for (let i = 0; i < n; i++) { const t = -L / 2 + l * (i + 0.5), px = alongX ? x + t : x, pz = alongX ? z : z + t;
          add('sandbag_wall', px, K.F(px, pz), pz, { ry: (alongX ? R : 0) + (hash(px, pz, 2) < 0.5 ? Math.PI : 0) + (hash(px, pz, 1) - 0.5) * 0.05, fit: [0.8, 0.95, l + 0.06] }); }
        return;
      }
      const n = Math.max(1, Math.round(L / 1.55)), l = L / n;
      for (let i = 0; i < n; i++) { const t = -L / 2 + l * (i + 0.5), px = alongX ? x + t : x, pz = alongX ? z : z + t;
        add(hash(px, pz) < 0.5 ? 'concrete_road_barrier' : 'concrete_road_barrier_02', px, K.F(px, pz), pz, { ry: (alongX ? 0 : R) + (hash(px, pz, 1) - 0.5) * 0.04, fit: [l - 0.04, 0.86, 0.62] }); }
    };
    K.Lamp = (x, z, ang) => {
      legacy(Lamp)(x, z, ang); const y = K.F(x, z), L = K.lights[K.lights.length - 1];
      if (L) { L.x = x; L.z = z; L.y = y + 3.55; }
      add('street_lamp_01', x, y, z, { ry: ang, s: [1.08, 1.08, 1.08] });
    };
    // city detail pass: cartoon dressing -> photoreal models (colliders unchanged, foliage / bunting / slabs dropped)
    const { Pot, Planter, Bench, CafeTable, Container, Truck, Palm, Cypress, Tree, fountain } = K;
    // square fountains: the procedural basin and water hidden, the Moorish fountain is part of the map (map.py)
    if (fountain) K.fountain = (fx, fz) => { const n = K.scene.children.length; legacy(fountain)(fx, fz); for (const o of K.scene.children.slice(n)) o.visible = false;
      const y = K.F(fx, fz); for (const [r, a, b] of [[0.3, 0.6, 2.4], [0.85, 1.35, 1.7]]) K.addSolid(new THREE.Box3(new THREE.Vector3(fx - r, y + a, fz - r), new THREE.Vector3(fx + r, y + b, fz + r)), 'concrete', { noNav: true }); }; // column and lower bowl
    // palms (Date Palm / Arabic Palmtree, CC-BY) for the procedural palms, cypresses and plane trees (trunk colliders kept)
    const palmAt = (x, z, h) => add(hash(x, z) < 0.65 ? 'date_palm' : 'arabic_palmtree', x, K.F(x, z), z,
      { ry: hash(x, z, 1) * 6.28, s: Array(3).fill((h / (hash(x, z) < 0.65 ? 8.5 : 7)) * (0.9 + hash(x, z, 2) * 0.25)) });
    const trunk = (fn, x, z) => { const y = K.F(x, z); reshape(fn, [[x - 0.22, y, z - 0.22, x + 0.22, y + 4, z + 0.22, 'wood']]); };
    K.Palm = (x, z, h = 7) => { trunk(() => legacy(Palm)(x, z, h), x, z); palmAt(x, z, h + 1); };
    K.Cypress = (x, z, h = 7) => { trunk(() => legacy(Cypress)(x, z, h), x, z); palmAt(x, z, h + 1); };
    K.Tree = (x, z, h = 6, rad) => { trunk(() => legacy(Tree)(x, z, h, rad), x, z); palmAt(x, z, h + 2); };
    if (K.Hedge) { const H0 = K.Hedge; K.Hedge = (x0, z0, x1, z1, h = 1.2) => { legacy(H0)(x0, z0, x1, z1, h); const y = K.F((x0 + x1) / 2, (z0 + z1) / 2); hedges.push([x0, y, z0, x1, y + h, z1]); }; }
    // shipping containers (CC-BY): blue -> 'container_b', others -> 'container_a' (length along x in the model)
    K.Container = (x0, z0, alongX, c, y = 0, collide = true) => {
      legacy(Container)(x0, z0, alongX, c, y, collide);
      const L = 6.1, D = 2.44, H = 2.6, cx = x0 + (alongX ? L : D) / 2, cz = z0 + (alongX ? D : L) / 2, yb = K.F(cx, cz) + y;
      if (c === 0x2f5f8f) add('container_b', cx, yb, cz, { ry: alongX ? R : 0, fit: [D, H, L] });
      else { // the model's depth includes its open door: the body is 3/4 of it, off centre. Scaled so that the BODY fills the collider
        const ry = (alongX ? 0 : R) + (hash(cx, cz) < 0.5 ? Math.PI : 0), dz = 3.2, off = dz * 0.124, s = Math.sin(ry), k = Math.cos(ry), at = (u, v) => [cx + u * k + v * s, cz - u * s + v * k];
        const [px, pz] = at(0, off); add('container_a', px, yb, pz, { ry, fit: [L, H, dz] });
        if (collide && y === 0) { const [ax, az] = at(2.5, D / 2), [bx, bz] = at(L / 2, D / 2 + 0.7); // the door leaf standing in the street
          K.addSolid(new THREE.Box3(new THREE.Vector3(Math.min(ax, bx), yb, Math.min(az, bz)), new THREE.Vector3(Math.max(ax, bx), yb + H, Math.max(az, bz))), 'metal', {}); }
      }
    };
    // military truck (2.5 x 8 along z) -> a Humvee and a technical pick-up nose to tail on its footprint
    K.Truck = (x, z, c) => {
      const y = K.F(x, z), flip = hash(x, z) < 0.5 ? Math.PI : 0, sg = 1;
      // colliders on the two vehicles (the 3.2 m truck box stood a metre above them): Humvee 2.3 x 1.9 x 4.6, pick-up 2 x 1.9 x 5
      const zz = (a, b) => [z + sg * a, z + sg * b].sort((p, q) => p - q);
      const [h0, h1] = zz(-0.7, 3.9), [t0, t1] = zz(-5.0, -0.1);
      reshape(() => legacy(Truck)(x, z, c), [[x - 1.15, y, h0, x + 1.15, y + 1.9, h1, 'metal'], [x - 1.0, y, t0, x + 1.0, y + 1.9, t1, 'metal']]);
      add(hash(x, z, 1) < 0.5 ? 'hmmwv' : 'hmmwv_iraq', x, y, z + 1.6, { ry: flip, fit: [2.3, hash(x, z, 1) < 0.5 ? 1.84 : 4.0, 4.6] });
      add('technical_truck', x, y, z - 2.5, { ry: flip });
    };
    // tents: olive canvas (hddetail.js) for the striped cloth, colliders in steps under the slope of the canvas
    if (K.Tent) { const T0 = K.Tent; K.Tent = (x, z, alongX = true) => { const y = K.F(x, z), hx = alongX ? 2.4 : 1.6, hz = alongX ? 1.6 : 2.4; tents.push([x, y, z, alongX]);
      reshape(() => legacy(T0)(x, z, alongX), [[0, 0.5, 0.9], [0.5, 1, 0.66], [1, 1.5, 0.43], [1.5, 2.1, 0.18]].map(([a, b, k]) => { const ax = alongX ? hx : hx * k, az = alongX ? hz * k : hz; return [x - ax, y + a, z - az, x + ax, y + b, z + az, 'dirt']; })); }; }
    for (const k of ['Bush', 'Floor', 'bunting', 'flowers']) if (K[k]) K[k] = legacy(K[k]);
    // pergolas: keep the timber frame, drop the cartoon flower blobs (leaf set -> legacy)
    for (const k of ['Pergola', 'pergola']) if (K[k]) { const P0 = K[k]; K[k] = (...a) => { const s = G.leaf; if (GO.leaf) G.leaf = GO.leaf; try { return P0(...a); } finally { G.leaf = s; } }; }
    const JARS = ['antique_ceramic_vase_01', 'ceramic_vase_01', 'ceramic_vase_02', 'ceramic_vase_04', 'planter_pot_clay', 'ceramic_vase_03'];
    const OLD = ['old_pot_a', 'old_pot_c', 'old_pot_d', 'old_pot_f']; // terracotta jars at real size (CC-BY)
    K.Pot = (x, z, s = 1, hex) => {
      legacy(Pot)(x, z, s, hex); const y = K.F(x, z), n = 1 + Math.floor(hash(x, z) * 2.6);
      for (let i = 0; i < n; i++) { const a = hash(x, z, i) * 6.28, d = i ? 0.28 : 0, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, m = JARS[Math.floor(hash(px, pz, 2) * JARS.length)];
        if (hash(px, pz, 5) < 0.5) { add(OLD[Math.floor(hash(px, pz, 6) * OLD.length)], px, y, pz, { ry: hash(px, pz, 3) * 6.28, s: Array(3).fill((0.85 + hash(px, pz, 4) * 0.3) * (i ? 0.75 : 1)), col: 'glass' }); continue; }
        add(m, px, y, pz, { ry: hash(px, pz, 3) * 6.28, s: Array(3).fill(s * (1.5 + hash(px, pz, 4) * 0.6) * (i ? 0.8 : 1)), col: 'glass' }); }
    };
    K.Planter = (x0, z0, x1, z1, plant = 'bush', h = 0.6) => {
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2, yb = K.F(x, z);
      // no tall cypress without its tree; the collider stops at the stone box (the greenery it stood for is not drawn)
      reshape(() => legacy(Planter)(x0, z0, x1, z1, plant === 'cypress' ? 'bush' : plant, h), [[x0, yb, z0, x1, yb + h + 0.15, z1, 'concrete']]);
      const ax = (x1 - x0) >= (z1 - z0), L = Math.max(x1 - x0, z1 - z0), W = Math.min(x1 - x0, z1 - z0);
      add(hash(x, z) < 0.5 ? 'planter_box_01' : 'planter_box_02', x, K.F(x, z), z, { ry: ax ? 0 : R, fit: [L, h + 0.15, W] });
      planters.push([x0, z0, x1, z1, yb + h + 0.05]);
    };
    K.Bench = (x, z, ry = 0) => { const yb = K.F(x, z), [hx, hz] = Math.abs(Math.sin(ry)) > 0.5 ? [0.28, 0.86] : [0.86, 0.28];
      reshape(() => legacy(Bench)(x, z, ry), [[x - hx, yb, z - hz, x + hx, yb + 0.92, z + hz, 'wood']]); add('painted_wooden_bench', x, K.F(x, z), z, { ry, fit: [1.7, 0.9, 0.55] }); };
    K.CafeTable = (x, z, parasol = -1) => { legacy(CafeTable)(x, z, parasol); add('outdoor_table_chair_set_01', x, K.F(x, z), z, { ry: hash(x, z) * 6.28 }); };
    K.Tyres = (x, z, n = 3) => {
      legacy(Tyres)(x, z, n); const y = K.F(x, z);
      for (let i = 0; i < n; i++) add(i === n - 1 && hash(x, z) < 0.4 ? 'rusted_wheel_rim_01' : 'old_tyre', x + (hash(x, z, i) - 0.5) * 0.08, y + 0.145 + i * 0.29, z, { rx: R, ry: hash(x, z, i + 5) * 6, s: i === n - 1 && hash(x, z) < 0.4 ? [1.6, 1.6, 1.6] : [1.6, 1.6, 1.6], centre: true });
    };
  }

  // landmarks (CC-BY models): blind Moorish arcades on long free facades (found by scanning the colliders: tall wall
  // behind, 3 m of free street in front; set 0.3 m off the wall, no collider), the zellige fountain in the square's
  // basin, the dock gantry crane as an out-of-bounds backdrop east of the port
  const ARCADES = [['z', 1, -26, 4], ['x', 1, 34, -42], ['z', -1, -36, -25], ['z', 1, 14, 14]];
  function landmarks(K) {
    const k = 14 / 16.96;
    for (const [ax, sg, wl, t0] of ARCADES) {
      const t = t0 + 7, x = ax === 'x' ? wl + sg * 0.3 : t, z = ax === 'x' ? t : wl + sg * 0.3;
      add('arcade', x, K.F(x, z), z, { ry: ax === 'x' ? R : 0, s: [k, k, k] });
      // one collider per column (the arches are open, 0.6 m deep); the bots keep out of the whole strip
      const y = K.F(x, z), o0 = Math.min(wl, wl + sg * 0.6), o1 = o0 + 0.6, box = (a0, a1, o = {}) => KIT.addSolid(ax === 'x' ? new THREE.Box3(new THREE.Vector3(o0, y, a0), new THREE.Vector3(o1, y + 3, a1)) : new THREE.Box3(new THREE.Vector3(a0, y, o0), new THREE.Vector3(a1, y + 3, o1)), 'concrete', o);
      box(t - 7, t + 7, { navOnly: true });
      for (let c = -3; c <= 3; c++) { const m = t + c * 2.27 + (c === -3 ? 0.05 : c === 3 ? -0.05 : 0); box(m - 0.24, m + 0.24, { noNav: true }); }
    }
    // the zellige wall fountain (CC-BY) against the Médina's south wall, between the citadel stairs and the corner
    { const x = -12, z = -25.14, y = K.F(x, z); add('zellige_fountain', x, y, z, { ry: R, s: [1.15, 1.15, 1.15] });
      KIT.addSolid(new THREE.Box3(new THREE.Vector3(x - 1.0, y, -26), new THREE.Vector3(x + 0.75, y + 1.0, z + 0.85)), 'concrete', {}); }
    add('gantry_crane', 90, 0, 47, { ry: R });
    // the harbour master's house took a shell during the landing: rubble at its foot, smoke from the top floor
    add('rubble_pile', 13.4, 0, 42.8, { ry: 0.6, s: [0.6, 0.45, 0.6] }); add('rubble_pile', 24.6, 0, 47.2, { ry: 2.1, s: [0.5, 0.38, 0.5] });
    smokes.push([19, 7.2, 45, 1.1], [13.4, 0.4, 42.8, 0.5]);
  }

  // after K.finish(): the instanced crates / barrels become models
  function fromKit(K) {
    landmarks(K);
    for (const [x, yc, z, s, ry] of K.crates) {
      const h = hash(x, z + yc), y0 = yc - s / 2, c = Math.cos(ry), sn = Math.sin(ry);
      const at = (u, v) => [x + c * u + sn * v, z - sn * u + c * v]; // local (u along x, v along z) -> world
      if (h < 0.55 || military(x, z)) { // four ammo crates, 2 x 2 (always in the defenders' zone)
        for (let l = 0; l < 2; l++) for (const v of [-s / 4, s / 4]) { const [px, pz] = at(0, v);
          add('wooden_military_crate', px, y0 + l * s / 2, pz, { ry: ry + (hash(px, pz, l) - 0.5) * 0.06 + (hash(px, pz, l + 3) < 0.5 ? Math.PI : 0), fit: [s * 0.99, s / 2, s / 2 * 0.98] }); }
      } else { // eight boxes / plastic drums, 2 x 2 x 2
        const n = h < 0.85 || z < 36 ? 'cardboard_box_01' : 'industrial_pastic_container'; // plastic drums on the quay only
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
  function scatter(list) {
    for (const r of list) {
      if (r[0][0] === '~') { lines.push(r); continue; }
      const [n, x, y, z, ry] = r;
      // a few low rubble heaps (photoscan, CC-BY) instead of the clutter: shell-hit corners, kept knee-high
      if (n === 'sandbag_wall') { add(n, x, y, z, { ry: ry + R, fit: [0.62, 0.78, 2.3], col: 'dirt' }); continue; } // low sandbag wall along the facade
      if (hash(x, z, 11) < 0.045 && !/lamp|camera|aircon|security|power_box/.test(n)) {
        add('rubble_pile', x, y, z, { ry: hash(x, z, 12) * 6.28, s: [0.55, 0.4, 0.55] }); if (hash(x, z, 14) < 0.3) smokes.push([x, y + 0.3, z, 0.45]); continue; }
      add(n, x, y, z, { ry, col: /lamp|camera|aircon|security|power_box|can_rusted|oil_tin|bottle|branches|cement|ammo_box|bucket|basket/.test(n) ? null : (/crate|ladder|stool|chair|bench|table/.test(n) ? 'wood' : /bag/.test(n) ? 'dirt' : 'metal') });
    }
  }

  // fade: [pattern, m]: models that keep their shadow and also go beyond m metres · file / port: another map's own models, without the port's gulls and distant fires · tile / near: size of the culling tiles, distance at which small clutter goes (m)
  function load({ scene, renderer, file = BASE + 'props.glb', port = true, tile = 48, near = 45, fade = null }) {
    // textures are KTX2 / UASTC (scripts/gfx/ktx2/compress.mjs): kept compressed on the GPU (BC7 / ASTC / ETC2), 4x less
    // video memory than the WebP they replace; the transcoder is the one shipped with the soldiers
    const ktx2 = new KTX2Loader().setTranscoderPath((import.meta.env?.BASE_URL ?? '/') + 'assets/soldiers/basis/').setWorkerLimit(PHONE ? 1 : 2).detectSupport(renderer);
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx2);
    const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
    return new Promise((resolve, reject) => loader.load(file, (gltf) => {
      ktx2.dispose(); // transcoder workers: not needed any more
      tuneMaterials(gltf.scene); // no transmission (it redraws the whole scene), no double pass on glass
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
      const byModel = {}, feet = []; // feet: [x, y, z, w, d, ry] footprints, for the contact shadows of hddetail.js
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), P = new THREE.Matrix4();
      // spatial tiles (48 m) let frustum culling skip instances, but cost one draw call per model PART per tile: a
      // pick-up with 23 materials in 4 tiles was ~70 draw calls for 4 trucks. Models whose instances total < 80 k
      // triangles (and are not small clutter, which fades out by tile) are one InstancedMesh per part for the whole map:
      // the GPU draws a few thousand triangles off screen, the CPU saves ~300 draw calls per frame (docs/PERF.md).
      const total = {};
      for (const r of req) { const L = lib[r.n]; if (L) total[r.n] = (total[r.n] || 0) + L.parts.reduce((t, p) => t + (p.g.index ? p.g.index.count : p.g.attributes.position.count) / 3, 0); }
      const tiled = n => lib[n].size[1] < 0.8 || total[n] > 80000 || fade?.[0].test(n);
      for (const r of req) {
        const L = lib[r.n]; if (!L) continue;
        const [w, h, d] = L.size;
        const s = r.fit ? [r.fit[0] / w, r.fit[1] / h, r.fit[2] / d] : (r.s || [1, 1, 1]);
        M.compose(V.set(...r.p), Q.setFromEuler(E.set(r.rx, r.ry, 0, 'YXZ')), S.set(...s));
        if (r.centre) M.multiply(P.makeTranslation(0, -h / 2, 0));
        if (r.col && KIT && h * s[1] > 0.3) { // a collider on the model's footprint (kept a little inside it), up to its top
          const bx = new THREE.Box3(); for (const cx of [-0.42, 0.42]) for (const cy of [0, 1]) for (const cz of [-0.42, 0.42]) bx.expandByPoint(V.set(cx * w, cy * h, cz * d).applyMatrix4(M));
          if ((bx.max.x - bx.min.x) * (bx.max.z - bx.min.z) > 0.05) KIT.addSolid(bx, r.col, {});
          V.set(...r.p);
        }
        if (!r.rx && !r.centre && w * s[0] < 7 && !/lamp|camera|aircon|security|power_box|palm|crane|arcade|rubble/.test(r.n)) feet.push([...r.p, w * s[0], d * s[2], r.ry]);
        // spatial tiles (48 m) so frustum culling works on the instances
        const key = r.n + '|' + (tiled(r.n) ? Math.floor(r.p[0] / tile) + ',' + Math.floor(r.p[2] / tile) : 'all');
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
          if (fade?.[0].test(n)) im.userData.fade = fade[1];
        }
      }
      group.userData.tris = Math.round(tris); group.userData.count = req.length; group.userData.feet = feet;
      // small clutter tiles fade out of the draw list beyond 45 m (checked a few times a second)
      const small = group.children.filter(m => m.userData.small || m.userData.fade).map(m => ({ m, far: m.userData.fade ?? near, c: m.boundingSphere.center.clone(), r: m.boundingSphere.radius }));
      let acc = 0;
      const life = createLife({ lines, smokes, port }); group.add(life);
      group.userData.update = (cam, dt) => { life.userData.update(dt, renderer, cam); if ((acc += dt) < 0.25) return; acc = 0; for (const s of small) s.m.visible = cam.distanceTo(s.c) - s.r < s.far; };
      scene.add(group); resolve(group);
    }, track('props.glb'), reject));
  }

  return { add, wrap, fromKit, scatter, load, req, planters, hedges, tents, smokes };
}
