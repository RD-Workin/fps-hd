// Photoscanned surfaces (Poly Haven, CC0 — see public/assets/world/LICENSES.md): once loaded, their images replace
// those of the procedural textures (textures.js) in place, so every material keeps its texture objects, wrap,
// anisotropy and vertex-colour tints. Built offline by scripts/gfx/scans.py. If a file fails, the procedural one stays.
import * as THREE from 'three';
export const SCANS = ['plaster', 'stone', 'concrete', 'pavers', 'sand', 'corrugated', 'roof', 'metal'];
export function loadScans(Tx, onDone) {
  if (typeof location !== 'undefined' && /[?&]noscans\b/.test(location.search)) return Promise.resolve(); // A/B comparisons
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' });
  const BASE = './assets/world/scans/';
  const swap = (t, img) => {
    if (!t || !img) return;
    t.image = img; t.flipY = false; // ImageBitmap: flipped at decode time (flipY is ignored for bitmaps)
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  };
  const load = url => new Promise(res => loader.load(url, res, undefined, () => res(null)));
  const jobs = SCANS.map(async k => {
    const T = Tx[k]; if (!T) return;
    const [col, nor, arm] = await Promise.all([load(BASE + k + '_col.webp'), load(BASE + k + '_nor.webp'), load(BASE + k + '_arm.webp')]);
    if (!col || !nor || !arm) { console.warn('[world] scan missing, procedural kept:', k); return; }
    swap(T.map, col); swap(T.normalMap, nor); swap(T.roughnessMap, arm); // roughness = green channel of ARM
  });
  return Promise.all(jobs).then(() => onDone?.());
}
