// Photoscanned surfaces (Poly Haven, CC0 — see public/assets/world/LICENSES.md): once loaded, their images replace
// those of the procedural textures (textures.js) in place, so every material keeps its texture objects, wrap,
// anisotropy and vertex-colour tints. Built offline by scripts/gfx/scans.py. If a file fails, the procedural one stays.
import * as THREE from 'three';
export const SCANS = ['plaster', 'stone', 'concrete', 'pavers', 'sand', 'corrugated', 'roof', 'metal'];
// With the photoreal map, most of these surfaces are only used by the procedural look it hides: `need` lists the scans
// still in view then (6 MB of downloads and six 2048² uploads less). index.js loads the rest if the HD map fails.
export const HD_NEED = { plaster: ['nor'], stone: [], pavers: [] };
export function loadScans(Tx, onDone, need = {}) {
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
    const want = need[k] || ['col', 'nor', 'arm'];
    const [col, nor, arm] = await Promise.all(['col', 'nor', 'arm'].map(m => want.includes(m) ? load(BASE + k + '_' + m + '.webp') : null));
    if ((want.includes('col') && !col) || (want.includes('nor') && !nor) || (want.includes('arm') && !arm)) { console.warn('[world] scan missing, procedural kept:', k); return; }
    swap(T.map, col); swap(T.normalMap, nor); swap(T.roughnessMap, arm); // roughness = green channel of ARM
  });
  return Promise.all(jobs).then(() => onDone?.());
}
