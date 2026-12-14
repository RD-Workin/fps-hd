// Photoreal Citadelle (v7): the architecture built offline in Blender from the game's own grid and collider boxes
// (scripts/maps/dumpgrid.mjs -> scripts/gfx/street/map.py -> public/assets/world/map/citadelle.glb, meshopt-compressed).
// Collisions and bot navigation stay those of layout.js / terrain.js / buildings.js: this module only replaces the
// procedural look of the terrain and buildings. Nodes are named map_<material>; their materials are bound here to the
// Poly Haven scans baked by scripts/gfx/street/mapscans.py (public/assets/world/map/<material>_{col,nor,arm}.webp).
// ?hd=0 keeps the procedural look (A/B comparisons).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { grime } from './build.js';

const BASE = './assets/world/map/';
// material -> { tex: has scans, metal, rough (no ARM), grime amount, color (plain) }
const DEF = {
  plaster_yellow: { tex: 1, grime: 0.3 }, plaster_red: { tex: 1, grime: 0.3 }, plaster_peel: { tex: 1, grime: 0.25 },
  plaster_beige: { tex: 1, grime: 0.3 }, plaster_white: { tex: 1, grime: 0.32 }, plaster_worn: { tex: 1, grime: 0.25 },
  stone: { tex: 1, grime: 0.2 }, stone_trim: { tex: 1, grime: 0.15 }, rampart: { tex: 1, grime: 0.15 }, cobble: { tex: 1 },
  roof: { tex: 1 }, shutter_blue: { tex: 1, side: 2 }, shutter_green: { tex: 1, side: 2 }, shutter_wood: { tex: 1, side: 2 },
  door: { tex: 1 }, rollshutter: { tex: 1, metal: 0.5 }, rollshutter2: { tex: 1, metal: 0.4 }, iron: { tex: 1, metal: 0.8 },
  asphalt: { tex: 1 }, concrete: { tex: 1 }, corr: { tex: 1, metal: 0.4, grime: 0.3 }, quay: { tex: 1, grime: 0.3 },
  glass: { color: 0x0d0f11, rough: 0.05, metal: 0.2 }, frame: { color: 0xc8c2b4, rough: 0.55 }, frame_dark: { color: 0x221c16, rough: 0.6 },
  zinc: { color: 0x8c8f90, rough: 0.4, metal: 0.85 }, cable: { color: 0x050505, rough: 0.6 },
  awning_red: { color: 0x9a2a20, rough: 0.85, side: 2 }, awning_green: { color: 0x255a3a, rough: 0.85, side: 2 }, awning_blue: { color: 0x22406e, rough: 0.85, side: 2 },
};

export function hdEnabled() {
  return !(typeof location !== 'undefined' && /[?&]hd=0\b/.test(location.search));
}

export function loadHDMap({ scene, renderer }) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
  const tl = new THREE.TextureLoader();
  const tex = (url, srgb) => new Promise(res => tl.load(url, t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t);
  }, undefined, () => res(null)));
  const mats = {};
  const material = async (name) => {
    const d = DEF[name] || { color: 0x888888, rough: 0.8 };
    const m = new THREE.MeshStandardMaterial({ color: d.color ?? 0xffffff, roughness: d.rough ?? 1, metalness: d.metal ?? 0, side: d.side ? THREE.DoubleSide : THREE.FrontSide });
    if (d.tex) {
      const [col, nor, arm] = await Promise.all([tex(BASE + name + '_col.webp', true), tex(BASE + name + '_nor.webp'), tex(BASE + name + '_arm.webp')]);
      if (col) m.map = col; if (nor) m.normalMap = nor; // OpenGL normal maps; the exporter's V flip and flipY cancel out
      if (arm) { m.roughnessMap = arm; if (d.metal) m.metalnessMap = arm; }
    }
    if (d.grime) grime(m, { amount: d.grime, ground: 1.2, streak: 0.22 });
    m.name = 'hd_' + name; return m;
  };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => {
    loader.load(BASE + 'citadelle.glb', async (gltf) => {
      const root = gltf.scene; root.name = 'world_hd';
      const meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); });
      const names = new Set(meshes.map(o => (o.name.match(/map_([a-z0-9_]+?)(?:_\d+)?$/) || o.parent?.name.match(/map_([a-z0-9_]+)/) || [])[1]));
      await Promise.all([...names].filter(Boolean).map(async n => { mats[n] = await material(n); }));
      for (const o of meshes) {
        const n = (o.name.match(/map_([a-z0-9_]+?)(?:_\d+)?$/) || o.parent?.name.match(/map_([a-z0-9_]+)/) || [])[1];
        o.material = mats[n] || o.material;
        o.castShadow = !/^(glass|cable|frame_dark)$/.test(n || ''); o.receiveShadow = true;
        o.userData.static = true; o.matrixAutoUpdate = false;
      }
      root.updateMatrixWorld(true); root.traverse(o => { o.matrixAutoUpdate = false; });
      scene.add(root);
      resolve(root);
    }, undefined, reject);
  });
}
