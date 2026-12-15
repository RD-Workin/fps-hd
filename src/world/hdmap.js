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

// Ground / wall surface pass (world space, so it never tiles with the scans): large-scale tone & roughness variation
// (breaks the texture repeat), oil / tyre stains and rain puddles on the ground (dark, mirror-smooth, flat normal:
// they pick up the sky / HDRI reflections), soot at the foot of walls. ground = 1 for streets, 0 for walls.
const NOISE = `
  float hdH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float hdN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hdH(i), hdH(i + vec2(1, 0)), f.x), mix(hdH(i + vec2(0, 1)), hdH(i + vec2(1, 1)), f.x), f.y); }
  float hdF(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += w * hdN(p); p = p * 2.03 + 17.1; w *= 0.5; } return a; }`;
export function surfaceFX(m, { ground = 0, puddles = 0, stains = 0, macro = 0.18 } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.vertexShader = 'varying vec3 vHdP; varying vec3 vHdN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vHdP = (modelMatrix * vec4(transformed, 1.0)).xyz; vHdN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'varying vec3 vHdP; varying vec3 vHdN;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float hdUp = smoothstep(0.75, 0.95, vHdN.y) * ${ground.toFixed(2)};
        vec2 hdXZ = abs(vHdN.y) > 0.5 ? vHdP.xz : vec2(vHdP.x + vHdP.z, vHdP.y);
        float hdM = hdF(hdXZ * 0.045);
        diffuseColor.rgb *= 1.0 + (hdM - 0.5) * ${(macro * 2).toFixed(2)};
        float hdSt = smoothstep(0.58, 0.8, hdF(vHdP.xz * 0.22 + 31.0)) * hdUp * ${stains.toFixed(2)};
        diffuseColor.rgb *= 1.0 - 0.45 * hdSt;
        float hdPd = smoothstep(0.6, 0.66, hdF(vHdP.xz * 0.09 + 7.0) + 0.08 * hdN(vHdP.xz * 1.7)) * hdUp * ${puddles.toFixed(2)};
        float hdWet = max(hdPd, smoothstep(0.5, 0.6, hdF(vHdP.xz * 0.09 + 7.0)) * hdUp * ${puddles.toFixed(2)} * 0.6);
        diffuseColor.rgb *= 1.0 - 0.35 * hdWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1.0 + (hdM - 0.5) * 0.4) - 0.15 * hdSt, 0.04, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.04, hdPd); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, hdWet - hdPd);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, normalize(vNormal), hdPd * 0.92));`);
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (key ? key() : '') + `|hdfx${ground}${puddles}${stains}${macro}`;
}

const GROUND = {
  asphalt: { ground: 1, puddles: 1, stains: 1, macro: 0.2 }, concrete: { ground: 1, puddles: 0.8, stains: 0.8, macro: 0.2 },
  cobble: { ground: 1, puddles: 0.7, stains: 0.3, macro: 0.16 }, quay: { ground: 1, puddles: 0.9, stains: 0.6, macro: 0.2 },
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
    if (d.tex) surfaceFX(m, GROUND[name] || { macro: 0.14 });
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
      root.userData.material = material; // index.js reskins the procedural plaster / stone left in view with these scans
      scene.add(root);
      resolve(root);
    }, undefined, reject);
  });
}
