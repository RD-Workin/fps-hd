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
import { track } from '../core/loading.js';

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
  cast: { tex: 'quay', grime: 0.35 }, brick: { tex: 1, dir: './assets/world/ruins/' }, hesco: { tex: 1, dir: './assets/world/ruins/' }, burlap: { tex: 1, dir: './assets/world/ruins/' }, dark: { rough: 1, color: 0xffffff }, far: { tex: 'quay', dust: 2.2 }, far_dark: { rough: 1, color: 0xffffff, dust: 2.2 }, // « Ville en ruine »
  snow: { tex: 1, dir: './assets/world/polaire/' }, ice: { tex: 1, dir: './assets/world/polaire/', glow: 0.6 }, tole: { tex: 1, dir: './assets/world/polaire/' }, panel: { tex: 1, dir: './assets/world/polaire/' }, grate: { tex: 1, dir: './assets/world/polaire/', metal: 0.5 }, // « Station polaire »
  dalle: { tex: 1, dir: './assets/world/ville/' }, beton: { tex: 1, dir: './assets/world/ville/', grime: 0.2 }, haie: { tex: 1, dir: './assets/world/ville/' }, road: { tex: 'asphalt' }, // « Centre-ville »
  zellige_band: { tex: 1 }, zellige_green: { tex: 1 }, pool: { color: 0x1b4044, rough: 0.03, metal: 0.25 }, // Moorish fountains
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
// Ground mask of hddetail.js (R: distance to the nearest wall / 3 m, G: local floor height / 16 m), shared by every HD
// material; until it is built, one texel "far from any wall, floor 0".
export const DETAIL = {
  tex: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([255, 0]), 1, 1, THREE.RGFormat); t.needsUpdate = true; return t; })() },
  rect: { value: new THREE.Vector4(0, 0, 1, 1) },
};
// sand: drifts against the walls, in the joints and in patches (dry sand hides puddles and flattens the relief).
// warm: pulls the grey-blue of the cobble scan towards the local limestone. breakup: the scan's obvious marks (peeled
// spots) no longer repeat every 3 m, two shifted samples blended by a noise (colour + normal: 2 more fetches).
export function surfaceFX(m, { ground = 0, puddles = 0, stains = 0, macro = 0.18, sand = 0, warm = 0, breakup = 0, ledge = 1 } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uGM = DETAIL.tex; sh.uniforms.uGB = DETAIL.rect;
    sh.vertexShader = 'varying vec3 vHdP; varying vec3 vHdN;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vHdP = (modelMatrix * vec4(transformed, 1.0)).xyz; vHdN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'varying vec3 vHdP; varying vec3 vHdN; uniform sampler2D uGM; uniform vec4 uGB;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        float hdUp = smoothstep(0.75, 0.95, vHdN.y) * ${ground.toFixed(2)};
        vec2 hdXZ = abs(vHdN.y) > 0.5 ? vHdP.xz : vec2(vHdP.x + vHdP.z, vHdP.y);
        float hdM = hdF(hdXZ * 0.045);
        diffuseColor.rgb *= 1.0 + (hdM - 0.5) * ${(macro * 2).toFixed(2)};
        float hdSt = smoothstep(0.58, 0.8, hdF(vHdP.xz * 0.22 + 31.0)) * hdUp * ${stains.toFixed(2)};
        diffuseColor.rgb *= 1.0 - 0.45 * hdSt;
        float hdPd = smoothstep(0.6, 0.66, hdF(vHdP.xz * 0.09 + 7.0) + 0.08 * hdN(vHdP.xz * 1.7)) * hdUp * ${puddles.toFixed(2)};
        float hdWet = max(hdPd, smoothstep(0.5, 0.6, hdF(vHdP.xz * 0.09 + 7.0)) * hdUp * ${puddles.toFixed(2)} * 0.6);
        float hdSand = 0.0;
        ${ground ? `
        float hdD = texture2D(uGM, (vHdP.xz - uGB.xy) / uGB.zw).r * 3.0;
        float hdL = dot(diffuseColor.rgb, vec3(0.3333));
        diffuseColor.rgb = mix(diffuseColor.rgb, hdL * vec3(1.16, 1.0, 0.8), ${warm.toFixed(2)});
        float hdDrift = 1.0 - smoothstep(0.0, 0.5 + 1.5 * hdM, hdD);
        float hdPatch = smoothstep(0.5, 0.72, hdF(vHdP.xz * 0.13 + 53.0)) * 0.7;
        hdSand = clamp((max(hdDrift, hdPatch) + 0.27) * (0.6 + 1.0 * hdF(vHdP.xz * 1.9)) - smoothstep(0.08, 0.4, hdL) * 0.5, 0.0, 1.0) * hdUp * ${sand.toFixed(2)};
        hdPd *= 1.0 - smoothstep(0.1, 0.5, hdDrift); hdWet *= 1.0 - 0.8 * hdDrift;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.315, 0.215) * (0.72 + 0.35 * hdN(vHdP.xz * 41.0) + 0.3 * hdN(vHdP.xz * 5.0)), hdSand);
        diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.45, hdD));` : `
        diffuseColor.rgb *= mix(1.0, ${ledge.toFixed(2)}, smoothstep(0.8, 0.95, vHdN.y)); // dirty tops: thin ledges stop sparkling against the wall below
        if (abs(vHdN.y) < 0.5) { // dirt splashed and drawn up at the foot of the wall, whatever the terrace level
          float hdH0 = vHdP.y - texture2D(uGM, (vHdP.xz + vHdN.xz * 0.45 - uGB.xy) / uGB.zw).g * 16.0;
          float hdFoot = (1.0 - smoothstep(0.0, 0.25 + 1.5 * hdF(vec2(hdXZ.x * 0.8, 3.0)) * hdN(vec2(hdXZ.x * 2.7, vHdP.y)), hdH0)) * step(-0.4, hdH0);
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.50, 0.38), hdFoot * 0.75);
        }`}
        diffuseColor.rgb *= 1.0 - 0.35 * hdWet;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor * (1.0 + (hdM - 0.5) * 0.4) - 0.15 * hdSt, 0.04, 1.0);
        roughnessFactor = mix(roughnessFactor, 0.04, hdPd); roughnessFactor = mix(roughnessFactor, roughnessFactor * 0.55, max(0.0, hdWet - hdPd)); roughnessFactor = mix(roughnessFactor, 0.97, hdSand);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        normal = normalize(mix(normal, normalize(vNormal), max(hdPd * 0.92, hdSand * 0.8)));`);
    if (breakup) {
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `
        vec4 hdT(sampler2D t, vec2 uv, float k) { // two shifted copies, blended where the index noise changes
          float i = floor(k), f = smoothstep(0.35, 0.65, fract(k)); vec2 dx = dFdx(uv), dy = dFdy(uv);
          return mix(textureGrad(t, uv + sin(vec2(3.0, 7.0) * i), dx, dy), textureGrad(t, uv + sin(vec2(3.0, 7.0) * (i + 1.0)), dx, dy), f); }
        void main() { float hdK = hdN((abs(vHdN.y) > 0.5 ? vHdP.xz : vec2(vHdP.x + vHdP.z, vHdP.y)) * 0.17) * 5.0;`)
        .replace('#include <map_fragment>', 'diffuseColor *= hdT(map, vMapUv, hdK);')
        .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('texture2D( normalMap, vNormalMapUv )', 'hdT(normalMap, vNormalMapUv, hdK)'));
    }
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (key ? key() : '') + `|hdfx${ground}${puddles}${stains}${macro}${sand}${warm}${breakup}${ledge}`;
}

// Port / landing concrete: a second scan (cracked slabs) blended in by a world-space mask, cast slabs 5 m wide with
// dark expansion joints and a tone per slab, dirt along the joints, a stronger normal map. Runs before surfaceFX's
// tone / stains / puddles code (same map_fragment hook); surfaceFX's puddle normal flattening still runs after it.
function concreteFX(m, col2, nor2, slab = 5) {
  const prev = m.onBeforeCompile, S = slab.toFixed(1);
  m.normalScale = new THREE.Vector2(1.7, 1.7);
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uC2 = { value: col2 }; sh.uniforms.uN2 = { value: nor2 };
    sh.fragmentShader = 'uniform sampler2D uC2; uniform sampler2D uN2;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        float cUp = smoothstep(0.75, 0.95, vHdN.y);
        vec2 cS = vHdP.xz / ${S} + vec2(0.31, 0.17); vec2 cF = fract(cS);
        vec2 cO = vec2(hdH(floor(cS) + 2.1), hdH(floor(cS) + 7.9)) * cUp; // each cast slab samples its own part of the scan
        diffuseColor *= texture2D(map, vMapUv + cO);
        vec2 cUv = vMapUv * 0.77 + vec2(0.37, 0.11) + cO.yx;
        float cMask = smoothstep(0.45, 0.6, hdF(vHdP.xz * 0.055 + 3.0)) * cUp;
        vec3 c2 = texture2D(uC2, cUv).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, c2 * dot(diffuseColor.rgb, vec3(0.33)) / max(dot(c2, vec3(0.33)), 0.05) * 0.5 + c2 * 0.5, cMask);
        float cD = min(min(cF.x, 1.0 - cF.x), min(cF.y, 1.0 - cF.y)) * ${S};
        float cJ = (1.0 - smoothstep(0.008, 0.03, cD)) * cUp;
        float cB = (1.0 - smoothstep(0.03, 0.35, cD)) * cUp;
        diffuseColor.rgb *= mix(1.0, 0.86 + 0.26 * hdH(floor(cS) + 5.3), cUp);
        diffuseColor.rgb *= (1.0 - 0.6 * cJ) * (1.0 - 0.14 * cB * hdN(vHdP.xz * 3.0));`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = texture2D(normalMap, vNormalMapUv + cO).xyz * 2.0 - 1.0;
        vec3 mapN2 = texture2D(uN2, cUv).xyz * 2.0 - 1.0;
        mapN = normalize(mix(mapN, mapN2, cMask)); mapN.xy *= normalScale;
        normal = normalize(tbn * mapN);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = min(1.0, roughnessFactor + 0.2 * cJ);`);
  };
  const key = m.customProgramCacheKey?.bind(m);
  m.customProgramCacheKey = () => (key ? key() : '') + '|concrete' + S;
}

const GROUND = {
  asphalt: { ground: 1, puddles: 1, stains: 1, macro: 0.2, sand: 0.8, warm: 0.3 }, concrete: { ground: 1, puddles: 0.8, stains: 0.8, macro: 0.2, sand: 0.75 },
  cobble: { ground: 1, puddles: 0.7, stains: 0.3, macro: 0.2, sand: 1, warm: 0.8 }, quay: { ground: 1, puddles: 0.9, stains: 0.6, macro: 0.2, sand: 0.6 },
  stone_trim: { macro: 0.16, ledge: 0.75 }, stone: { macro: 0.14, ledge: 0.5 }, plaster_peel: { macro: 0.18, breakup: 1 }, plaster_worn: { macro: 0.18, breakup: 1 }, plaster_red: { macro: 0.18, breakup: 1 },
  dalle: { ground: 1, puddles: 0.8, stains: 0.35, macro: 0.16 }, road: { ground: 1, puddles: 1, stains: 0.9, macro: 0.2 }, beton: { macro: 0.14 }, haie: { macro: 0.1 },
  snow: { macro: 0.05 }, ice: { macro: 0.14 }, tole: { macro: 0.12 }, panel: { macro: 0.1 }, grate: { macro: 0.1 },
  cast: { macro: 0.2, ledge: 0.85 }, brick: { macro: 0.16 },
};
export function hdEnabled() {
  return !(typeof location !== 'undefined' && /[?&]hd=0\b/.test(location.search));
}

// name -> Promise of the material of a map_<name> surface (the Citadelle's own, or another map's: maps/ruinslook.js)
export function hdMaterials(renderer, { puddles = 1 } = {}) { // puddles: 0..1, how much of the rain is left on the ground
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy?.() || 1);
  const tl = new THREE.TextureLoader();
  const tex = (url, srgb) => new Promise(res => tl.load(url, t => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; res(t);
  }, undefined, () => res(null)));
  return async (name) => {
    const d = DEF[name] || { color: 0x888888, rough: 0.8 };
    const m = new THREE.MeshStandardMaterial({ color: d.color ?? 0xffffff, roughness: d.rough ?? 1, metalness: d.metal ?? 0, side: d.side ? THREE.DoubleSide : THREE.FrontSide });
    if (d.tex) {
      const file = (d.dir || BASE) + (d.tex === 1 ? name : d.tex); // tex: 1 = its own scan, or the name of another one
      const [col, nor, arm] = await Promise.all([tex(file + '_col.webp', true), tex(file + '_nor.webp'), tex(file + '_arm.webp')]);
      if (col) m.map = col; if (nor) m.normalMap = nor; // OpenGL normal maps; the exporter's V flip and flipY cancel out
      if (arm) { m.roughnessMap = arm; if (d.metal) m.metalnessMap = arm; }
    }
    if (d.grime) grime(m, { amount: d.grime, ground: 1.2, streak: 0.22 });
    if (d.tex) { const p = GROUND[name] || { macro: 0.14 }; surfaceFX(m, { ...p, puddles: (p.puddles || 0) * puddles }); }
    if (name === 'concrete' && m.map) { // after surfaceFX: its hooks keep their include tokens for this one
      const [c2, n2] = await Promise.all([tex(BASE + 'concrete2_col.webp', true), tex(BASE + 'concrete2_nor.webp')]);
      if (c2 && n2) concreteFX(m, c2, n2);
    }
    if (d.dust) { const f = m.onBeforeCompile, k = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replaceAll('fogDensity', `(fogDensity * ${d.dust.toFixed(1)})`)); }; m.customProgramCacheKey = () => (k ? k() : '') + '|dust' + d.dust; } // skyline: deeper in the haze than the streets
    if (d.glow) { const f = m.onBeforeCompile, k = m.customProgramCacheKey?.bind(m); m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= ${(1 + d.glow).toFixed(2)}; // light that travels through the ice: its shade stays bright, whatever the hour`); }; m.customProgramCacheKey = () => (k ? k() : '') + '|glow' + d.glow; }
    m.name = 'hd_' + name; return m;
  };
}

export function loadHDMap({ scene, renderer }) {
  const mats = {}, material = hdMaterials(renderer);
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
    }, track('citadelle.glb'), reject);
  });
}
