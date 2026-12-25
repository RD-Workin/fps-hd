// Render-cost traps hidden in downloaded glTF materials (docs/PERF.md, "Passe fluidité").
//
// 1. Transmission (KHR_materials_transmission, MeshPhysicalMaterial.transmission > 0). As soon as ONE such object is in
//    the camera frustum, three draws every opaque object of the scene a second time into a full-resolution, 4x MSAA,
//    half-float target with mipmaps (~180 MB of video memory at 2268 x 1350), so the glass can refract it. Three small
//    models had it (a wall lamp, a generator's gauge, compost bags): 22 -> 14 ms per frame on an Apple M4 without it.
// 2. Transparent + double-sided materials without forceSinglePass are drawn twice, and three flags them needsUpdate
//    twice per object and per frame (program key rebuilt each time) = CPU time in every frame.
// 3. BLEND materials whose texture has no alpha at all: sorted and blended for nothing, no depth written.
import * as THREE from 'three';

// opaque in the file (RGB texture, factor 1) but tagged BLEND: same pixels as opaque
const OPAQUE = /^(UV_SET_01|exterior_aircon_unit_02|plastic_crate_02|(street_lamp_\d+|security_light|security_camera_\d+)_glass)$/;
// glass that let the scene through: a plain see-through pane (reflections kept). Compost bags are plastic sacks: opaque.
const PANE = { opacity: 0.55, roughness: 0.35 }; // slightly frosted, like the refracted look it replaces

export function tuneMaterial(m) {
  if (m.transmission > 0) {
    m.transmission = 0; m.transmissionMap = null; m.thicknessMap = null;
    if (/glass/i.test(m.name)) { m.transparent = true; m.opacity = PANE.opacity; m.roughness = Math.min(m.roughness, PANE.roughness); m.roughnessMap = null; m.depthWrite = false; }
    else { m.transparent = false; m.depthWrite = true; }
  } else if (m.transparent && m.opacity === 1 && OPAQUE.test(m.name)) { m.transparent = false; m.depthWrite = true; }
  if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
  return m;
}

export function tuneMaterials(root) {
  const seen = new Set();
  root.traverse(o => { for (const m of [].concat(o.material || [])) if (!seen.has(m)) { seen.add(m); tuneMaterial(m); } });
  return seen.size;
}

// leaves drawn on flat cards: both sides are lit as the crown is, and some of the sun comes through (sh: onBeforeCompile's shader)
export function litLeaf(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
}
