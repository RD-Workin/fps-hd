// Third-person weapons held by the soldiers: the same procedural models as the first-person view (weapon/models/*,
// weapon/sniper.js) — or their HD look from weapons.glb ('w3_<id>') once loaded — without the hands, the muzzle flash and the viewmodel depth patch, scaled to the world and merged
// per material (a few draw calls per weapon). Geometries and materials are shared by every soldier carrying the weapon.
// Holder frame (HD soldier): forward -Z, up +Y, origin = top of
// the pistol grip; the viewmodel grip is at (0,-0.1,0.1) tilted -0.32 rad, its top lands at the origin.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildModel } from '../weapon/models/index.js';
import { buildSniper } from '../weapon/sniper.js';
import { buildViewmodel } from '../weapon/viewmodel.js';
import { getMaterials } from '../weapon/viewmodel.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { hdWeapons, hdLib, fitMatrix, frameInv, splitMag } from '../weapon/hdskin.js';
import { camo3p } from '../weapon/camoskin.js';
import { withAttach3p } from './attach3p.js';

export const SCALE = 0.88; // viewmodels are drawn ~14 % larger than life (NV-4 muzzle -0.705 vs -0.62 on the soldier's rifle)
const GRIP_TOP = new THREE.Vector3(0, -0.0525, 0.084); // viewmodel space
const HAND_MATS = ['glove', 'gloveDark', 'sleeve', 'reticle', 'sightDot'];
const cache = new Map();
let worldMats = null;

// world copies of the viewmodel materials (no depth patch / edge-wear shader: too small on screen to matter)
function worldMat(src) {
  worldMats ||= new Map();
  if (!worldMats.has(src)) {
    const m = new THREE.MeshStandardMaterial({
      color: src.color, map: src.map, roughness: src.roughness, roughnessMap: src.roughnessMap, metalness: src.metalness,
      normalMap: src.normalMap, normalScale: src.normalScale?.clone(), envMapIntensity: src.envMapIntensity ?? 1,
      transparent: src.transparent, opacity: src.opacity, depthWrite: src.depthWrite, emissive: src.emissive,
    });
    m.name = 'w3p-' + (src.name || '');
    worldMats.set(src, m);
  }
  return worldMats.get(src);
}

// flat colour of a material for the far version: its colour x the average of its colour map (textured HD materials
// are white x texture)
const avgCache = new Map();
function baseColor(mat) {
  const col = (mat.color || new THREE.Color(1, 1, 1)).clone(), img = mat.map?.image;
  if (!img) return col;
  if (!avgCache.has(img)) {
    let avg = new THREE.Color(0.3, 0.3, 0.3);
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 8, 8); const d = x.getImageData(0, 0, 8, 8).data; let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
      avg = new THREE.Color().setRGB(r / 64 / 255, g / 64 / 255, b / 64 / 255, THREE.SRGBColorSpace);
    } catch (e) { /* image not drawable yet: grey */ }
    avgCache.set(img, avg);
  }
  return col.multiply(avgCache.get(img));
}

// plain float copy of a (meshopt-quantised, possibly interleaved / normalised) geometry
function toFloat(src) {
  const g = new THREE.BufferGeometry();
  for (const [k, at] of Object.entries(src.attributes)) {
    const n = at.count, s = at.itemSize, a = new Float32Array(n * s);
    for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) a[i * s + j] = at.getComponent ? at.getComponent(i, j) : [at.getX, at.getY, at.getZ, at.getW][j].call(at, i);
    g.setAttribute(k, new THREE.BufferAttribute(a, s));
  }
  if (src.index) g.setIndex(src.index.clone());
  for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  return g;
}

// merge every gun mesh under `root` (skipping `skip` subtrees and the hand materials), in root space
function collect(root, skip, hand) {
  const lists = new Map();
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), m = new THREE.Matrix4();
  const walk = (o) => {
    if (skip.has(o)) return;
    if (o.isMesh && o.material && !hand.has(o.material) && o.material.blending !== THREE.AdditiveBlending) {
      const g = o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld));
      const wm = worldMat(o.material);
      if (!lists.has(wm)) lists.set(wm, []);
      lists.get(wm).push(g.index ? g.toNonIndexed() : g);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  return [...lists].map(([mat, gs]) => { const g = mergeGeometries(gs, false); g.computeBoundingSphere(); return [g, mat]; });
}

function build(id) {
  const kit = id === 'sniper' ? buildSniper() : id === 'rifle' ? buildViewmodel() : buildModel(id);
  const M = getMaterials(), hand = new Set(HAND_MATS.map(k => M[k]).filter(Boolean));
  const gun = kit.rifle;
  // viewmodel -> holder: put the top of the pistol grip at the origin, scale to life size
  const toHolder = new THREE.Matrix4().makeScale(SCALE, SCALE, SCALE).multiply(new THREE.Matrix4().makeTranslation(-GRIP_TOP.x, -GRIP_TOP.y, -GRIP_TOP.z));
  const pt = v => v.clone().applyMatrix4(toHolder);
  let hasMag = !!kit.mag && !kit.noMag && !hdLib()?.[id]?.w3;
  const skip = new Set([kit.leftHand, kit.rightHand, kit.flash, hasMag ? kit.mag : null, kit.magFresh].filter(Boolean));
  let body = collect(gun, skip, hand), hdFore = null, hdMuzzle = null;
  // HD look (weapons.glb 'w3_<id>', ~2.5k tris): fitted on the procedural body exactly like the first-person model;
  // its magazine is split off (splitMag) so that the left hand can take it out during a reload
  const hd = hdLib()?.[id]?.w3; let hdMag = null, toModel = null; // toModel: from the space of the first person view to the one of the model
  if (hd) {
    const { m, fore, muzzle } = fitMatrix(hd, id), fi = frameInv(hd), lists = new Map(), magLists = new Map(), parts = splitMag(hd, id); hdFore = fore; hdMuzzle = muzzle; toModel = m.clone().invert();
    const merge = L => [...L].map(([mat, gs]) => { const g = mergeGeometries(gs, false); g.computeBoundingSphere(); return [g, mat]; });
    const take = (o, geometry, lists) => {
      const g = toFloat(geometry); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(m, fi).multiply(o.matrixWorld));
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      if (mats.length === 1 || !g.groups.length) { const mt = mats[0]; (lists.get(mt) || lists.set(mt, []).get(mt)).push(g.index ? g.toNonIndexed() : g); }
      else for (const gr of g.groups) { // split multi-material meshes per group
        const sub = (g.index ? g.toNonIndexed() : g).clone(), a = {}; const st = gr.start, n = gr.count;
        for (const k of Object.keys(sub.attributes)) { const at = sub.attributes[k]; a[k] = new THREE.Float32BufferAttribute(at.array.slice(st * at.itemSize, (st + n) * at.itemSize), at.itemSize); }
        const piece = new THREE.BufferGeometry(); for (const k in a) piece.setAttribute(k, a[k]);
        const mt = mats[gr.materialIndex] || mats[0]; (lists.get(mt) || lists.set(mt, []).get(mt)).push(piece);
      }
    };
    hd.traverse(o => { if (!o.isMesh) return; const p = parts.get(o); if (p.body && p.body.index?.count !== 0) take(o, p.body, lists); if (p.mag) take(o, p.mag, magLists); });
    body = merge(lists);
    if (magLists.size) { // own origin: the magazine's centre
      hdMag = { list: merge(magLists), at: new THREE.Vector3() }; const bb = new THREE.Box3();
      for (const [g] of hdMag.list) { g.computeBoundingBox(); bb.union(g.boundingBox); } bb.getCenter(hdMag.at);
      for (const [g] of hdMag.list) { g.translate(-hdMag.at.x, -hdMag.at.y, -hdMag.at.z); g.computeBoundingSphere(); }
    }
  }
  let mag = null, magRest = null, magQuat = null, saved0 = null, magQuat0 = null;
  if (hdMag) { hasMag = true; mag = hdMag.list; saved0 = hdMag.at; magQuat = magQuat0 = new THREE.Quaternion(); magRest = pt(hdMag.at); }
  else if (!hasMag && kit.mag && !kit.noMag) magRest = pt(kit.mag.position);
  else if (hasMag) {
    const saved = kit.mag.position.clone(); saved0 = saved; magQuat0 = kit.mag.quaternion.clone();
    mag = collect(kit.mag, new Set(), hand); // in mag space
    magRest = pt(saved); magQuat = kit.mag.quaternion.clone();
  }
  // left-hand support point: palm pad of the left hand (or its bounding box)
  let palm = null;
  if (hdFore) palm = pt(hdFore);
  else if (kit.leftHand) {
    const pad = kit.leftHand.children.find(o => o.material === M.gloveDark) || kit.leftHand;
    const bb = new THREE.Box3().setFromObject(pad); gun.updateMatrixWorld(true);
    palm = pt(bb.getCenter(new THREE.Vector3()).applyMatrix4(new THREE.Matrix4().copy(gun.matrixWorld).invert()));
  }
  const muzzle = pt(hdMuzzle || kit.muzzle.position);
  // far version (LOD1+ and the shadow / AO passes): one mesh, material colours baked in the vertices, magazine included
  const lowParts = [];
  const bake = (list, m) => { for (const [g, mat] of list) {
    const c = g.clone(); if (m) c.applyMatrix4(m);
    const col = baseColor(mat), n = c.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    c.setAttribute('color', new THREE.BufferAttribute(a, 3)); lowParts.push(c);
  } };
  bake(body.filter(([, m]) => !m.transparent));
  if (mag) bake(mag, new THREE.Matrix4().compose(new THREE.Vector3(...[saved0.x, saved0.y, saved0.z]), magQuat0, new THREE.Vector3(1, 1, 1)));
  const low = mergeGeometries(lowParts, false); low.applyMatrix4(toHolder); low.computeBoundingSphere();
  const def = ARSENAL[id];
  return { id, hd: !!hd, body, mag, low, magRest, magQuat, palm, muzzle, toHolder, toModel, pistol: def?.cat === 'pistol', melee: id === 'knife' };
}

// shared template for a weapon id (null: unknown id)
hdWeapons.then(L => { if (L) cache.clear(); }); // templates built before the HD models arrived are rebuilt on next use
// camo: camouflage of the weapon (weapon/camoskin.js)
export function weapon3p(id, camo = null, att = null) { // att: attachments (weapon/attachments.js)
  if (!id) return null; if (camo) return camo3p(weapon3p(id, null, att), camo); if (att) return withAttach3p(weapon3p(id), att, lowMaterial());
  if (!cache.has(id)) {
    let t = null;
    try { t = build(id); } catch (e) { console.warn('[soldiers] weapon', id, e); }
    cache.set(id, t);
  }
  return cache.get(id);
}

let lowMat = null;
export const lowMaterial = () => (lowMat ||= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 }));
// instance: a group (holder space) with the near version (per material, + a separate magazine group for the reload) and
// the far version (one mesh); meshes share the template geometry/materials. showLod(near) switches them.
export function makeWeapon3p(t) {
  const group = new THREE.Group(); group.name = 'w3p-' + t.id;
  const S = new THREE.Vector3(SCALE, SCALE, SCALE);
  const add = (parent, list) => list.map(([g, m]) => { const o = new THREE.Mesh(g, m); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o; });
  const near = new THREE.Group(); group.add(near);
  const holderSpace = new THREE.Group(); holderSpace.matrixAutoUpdate = false; holderSpace.matrix.copy(t.toHolder); near.add(holderSpace);
  const meshes = add(holderSpace, t.body);
  let mag = null;
  if (t.mag) {
    mag = new THREE.Group(); mag.position.copy(t.magRest); mag.quaternion.copy(t.magQuat); mag.scale.copy(S); near.add(mag);
    meshes.push(...add(mag, t.mag));
  }
  for (const m of meshes) m.castShadow = false; // the far mesh casts the shadow (shadow pass draws LOD2)
  const far = new THREE.Mesh(t.low, lowMaterial()); far.castShadow = true; far.receiveShadow = true; group.add(far);
  const showLod = nearOn => { near.visible = nearOn; far.visible = !nearOn; };
  showLod(true);
  return { group, mag, meshes, far, showLod, t };
}
