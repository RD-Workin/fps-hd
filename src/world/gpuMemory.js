// GPU memory housekeeping (docs/PERF.md, "Passe mémoire vidéo").
//
// releaseHidden: once the photoreal map is in, the procedural look (world_legacy, the kit's crates / barrels…) stays
// hidden for good, but its textures and vertex buffers were uploaded while the menu showed it (2048² scans, canvas
// textures): ~250 MB of video memory for nothing. Everything that ONLY permanently hidden objects use is freed. three
// re-uploads a disposed texture / geometry by itself if it is ever drawn again, so this can never break a material.
//
// prewarm: uploads every texture of the scene (visible or not) and compiles every material, a few per frame, while the
// menu is shown. Without it, the first look at a street uploads its props' textures (ImageBitmap -> GPU + mipmaps) and
// compiles their shaders in the middle of a fight: 5-100 ms stalls each, the "lag" felt when turning around.
import * as THREE from 'three';
import { tuneMaterial } from './materialTune.js';
import { PHONE } from '../core/device.js';

const TEX_KEYS = (m) => Object.keys(m).filter(k => m[k]?.isTexture);
function texturesOf(m, out) {
  for (const k of TEX_KEYS(m)) out.add(m[k]);
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v?.isTexture) out.add(v); }
  return out;
}

export function releaseHidden(scene, hiddenRoots) {
  const roots = new Set(hiddenRoots.filter(Boolean));
  const inHidden = (o) => { for (let q = o; q; q = q.parent) if (roots.has(q)) return true; return false; };
  const keepT = new Set(), dropT = new Set(), keepG = new Set(), dropG = new Set();
  scene.traverse(o => {
    if (!o.isMesh && !o.isPoints && !o.isLine && !o.isSprite) return;
    const hid = inHidden(o);
    for (const m of [].concat(o.material || [])) texturesOf(m, hid ? dropT : keepT);
    if (o.customDepthMaterial) texturesOf(o.customDepthMaterial, keepT);
    if (o.geometry) (hid ? dropG : keepG).add(o.geometry);
  });
  let tex = 0, texels = 0, geos = 0; const kept = new Set([...keepT].map(t => t.image));
  for (const t of dropT) {
    if (keepT.has(t)) continue;
    // another texture object may share the same image (clones with their own repeat): three only frees the GPU copy
    // once no texture uses that image any more
    const im = t.image; texels += (im?.width || 0) * (im?.height || 0);
    t.dispose(); tex++; if (PHONE && im?.getContext && !kept.has(im)) im.width = im.height = 0; // a canvas: its memory comes back at once
  }
  for (const g of dropG) if (!keepG.has(g)) { g.dispose(); geos++; }
  return { textures: tex, mb: Math.round(texels * 4 * 4 / 3 / 1048576), geometries: geos };
}

// Phones: a browser tab that takes too much memory is killed without a word, and the picture is about 1100 px wide. Textures
// over PHONE_MAX lose their largest levels before they are sent to the GPU (a quarter of the memory per halving).
const PHONE_MAX = 512;
const smaller = new WeakMap(); // image -> its reduced copy: several textures may share one image
async function shrink(t) {
  if (t.isCompressedTexture) {
    while (t.mipmaps.length > 1 && Math.max(t.mipmaps[0].width, t.mipmaps[0].height) > PHONE_MAX) t.mipmaps.shift();
    t.image.width = t.mipmaps[0].width; t.image.height = t.mipmaps[0].height; return;
  }
  const im = t.image, bitmap = typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap;
  if (!bitmap && !(im instanceof HTMLImageElement)) return; // canvases (signs, text) keep their size
  const k = PHONE_MAX / Math.max(im.width, im.height); if (!(k < 1)) return;
  let s = smaller.get(im);
  if (!s) {
    const w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k));
    if (bitmap) s = await createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    else { s = Object.assign(document.createElement('canvas'), { width: w, height: h }); s.getContext('2d').drawImage(im, 0, 0, w, h); }
    smaller.set(im, s); smaller.set(s, s);
  }
  if (t.image !== s) { t.image = s; t.needsUpdate = true; }
}

// Upload + compile everything, spread over frames (budget ms per frame). Returns a promise resolved when done.
// target: the render target the scene is drawn into. three's shader variant depends on it (no tone mapping / linear output
// off screen): compiled without it, every program was built again at the first real frame.
// skip: roots left alone (the released legacy look: neither re-uploaded nor compiled)
export function prewarm(renderer, scene, camera, { budget = 6, skip = [], target = null, onProgress } = {}) {
  const textures = new Set(), mats = new Set(), skipped = new Set(skip.filter(Boolean));
  const walk = (o, f) => { if (skipped.has(o)) return; f(o); for (const c of o.children) walk(c, f); };
  walk(scene, o => { for (const m of [].concat(o.material || [])) { mats.add(tuneMaterial(m)); texturesOf(m, textures); } });
  const list = [...textures].filter(t => t.image && !(t.isRenderTargetTexture) && !t.isVideoTexture);
  let i = 0;
  return new Promise(resolve => {
    const step = async () => {
      const t0 = performance.now();
      while (i < list.length && performance.now() - t0 < budget) {
        const t = list[i++];
        if (PHONE) try { await shrink(t); } catch { /* unknown to this browser: full size */ }
        try { renderer.initTexture(t); } catch { /* an image still loading: uploaded on first use */ }
      }
      onProgress?.(list.length ? i / list.length : 1);
      if (i < list.length) { requestAnimationFrame(step); return; }
      // shaders: every material, hidden objects included (compileAsync only walks the visible ones)
      const hidden = []; walk(scene, o => { if (!o.visible) { o.visible = true; hidden.push(o); } });
      let p; const rt = renderer.getRenderTarget();
      try { renderer.setRenderTarget(target); p = renderer.compileAsync(scene, camera); } catch { p = Promise.resolve(); } finally { renderer.setRenderTarget(rt); }
      for (const o of hidden) o.visible = false;
      Promise.resolve(p).catch(() => {}).then(() => resolve({ textures: list.length, materials: mats.size }));
    };
    requestAnimationFrame(step);
  });
}
