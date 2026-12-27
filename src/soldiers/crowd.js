// Instanced far soldiers (40c40 pass, docs/PERF.md). In big battles every soldier drawn at LOD2 (> 30 m, FOV-corrected)
// beyond 60 m (no dynamic shadow there in that mode) is rendered by one instanced draw call per team for the bodies and one
// per kind of weapon carried, instead of 2 draw calls + 1 skeleton upload each. Skinning reads each soldier's bone matrices
// from a float texture (one row per instance) filled from the soldier's already-posed skeleton (full pose or carry), so the
// animation is the same as the individual mesh. They are left out of the AO pre-pass (a few pixels tall).
import * as THREE from 'three';
import { lowMaterial } from './weapons3p.js';

const MAX = 128; // instances (80 soldiers in 40c40 + margin)

// one team's bodies
function bodies(A) {
  const body = A.lod2Body; if (!body) return null;
  const NB = body.skeleton.bones.length;
  const boneInv = body.skeleton.boneInverses.map(m => m.clone().multiply(body.bindMatrix));
  const data = new Float32Array(NB * 4 * MAX * 4);
  const tex = new THREE.DataTexture(data, NB * 4, MAX, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const g = new THREE.InstancedBufferGeometry();
  for (const [k, a] of Object.entries(body.geometry.attributes)) g.setAttribute(k, a);
  g.setIndex(body.geometry.index);
  const aSlot = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
  for (let i = 0; i < MAX; i++) aSlot.array[i] = i;
  g.setAttribute('aSlot', aSlot);
  const mat = A.baseMat.clone();
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uBones: { value: tex }, uRim: { value: new THREE.Color(...A.rimColor) }, uRimK: A.rimK });
    sh.vertexShader = `uniform highp sampler2D uBones;
attribute float aSlot; attribute vec4 skinIndex; attribute vec4 skinWeight;
mat4 cBone(float i) { int x = int(i) * 4, y = int(aSlot);
  return mat4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0), texelFetch(uBones, ivec2(x + 3, y), 0)); }
` + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
 mat4 cSkin = skinWeight.x * cBone(skinIndex.x) + skinWeight.y * cBone(skinIndex.y) + skinWeight.z * cBone(skinIndex.z) + skinWeight.w * cBone(skinIndex.w);
 objectNormal = (cSkin * vec4(objectNormal, 0.0)).xyz;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (cSkin * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uRim; uniform float uRimK;\n' + sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 2.2);
 totalEmissiveRadiance += uRim * rimF * ${A.rimStrength.toFixed(2)} * uRimK;`);
  };
  mat.customProgramCacheKey = () => 'soldierCrowd';
  return { NB, boneInv, data, tex, mesh: new THREE.InstancedMesh(g, mat, MAX), n: 0 };
}

export function createCrowd(assets, scene) {
  const T = { ATK: bodies(assets.ATK), DEF: bodies(assets.DEF) };
  if (!T.ATK || !T.DEF) return null;
  const teams = [T.ATK, T.DEF], meshes = [], guns = new Map(); // far weapon geometry (weapons3p.js `low`) -> mesh
  const setup = m => {
    m.name = 'soldier_crowd'; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 0;
    m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m); meshes.push(m); return m;
  };
  for (const t of teams) setup(t.mesh);
  const gunMesh = t => { // a camouflaged weapon (weapon/camoskin.js) shares the mesh of the bare one: only its tint changes
    const g = t.far || t.low; if (!guns.has(g)) { const m = setup(new THREE.InstancedMesh(g, lowMaterial(), MAX)); m.setColorAt(0, WHITE); guns.set(g, m); }
    return guns.get(g);
  };
  let hidden = false;

  const members = new Set();
  let dirty = false;
  const prev = scene.onBeforeRender;
  // first render of the frame (before three uploads the instance buffers): gather the far soldiers and their bones
  scene.onBeforeRender = function (...a) {
    prev?.apply(this, a);
    if (!dirty) return; dirty = false;
    for (const m of guns.values()) m.count = 0;
    for (const t of teams) t.n = 0;
    for (const s of members) {
      if (!s.root.parent?.parent) { members.delete(s); continue; } // disposed, or the other side's body after half-time
      const t = T[s.team];
      if (!s.inCrowd || !s.root.visible || !s.root.parent.visible || t.n >= MAX) continue;
      const bones = s.crowdBones, base = t.n * t.NB * 16;
      for (let i = 0; i < t.NB; i++) _m.multiplyMatrices(bones[i].matrixWorld, t.boneInv[i]).toArray(t.data, base + i * 16);
      if (s.wt && s.holder.visible) { const gm = gunMesh(s.wt); gm.setColorAt(gm.count, s.wt.tint || WHITE); gm.setMatrixAt(gm.count++, s.holder.matrixWorld); }
      t.n++;
    }
    for (const t of teams) { t.mesh.count = t.n; t.mesh.visible = !hidden && t.n > 0; if (t.n) t.tex.needsUpdate = true; }
    for (const m of guns.values()) { m.visible = !hidden && m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  };
  return {
    add(s) { members.add(s); },
    touch() { dirty = true; },
    // passes: the instanced crowd is only drawn in the colour pass
    pass(mode) { hidden = !!mode; for (const m of meshes) m.visible = !mode && m.count > 0; },
    meshes,
  };
}
const _m = new THREE.Matrix4(), WHITE = new THREE.Color(1, 1, 1);
