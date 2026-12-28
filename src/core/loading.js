// Loading screen (markup and style in index.html, so it is on screen before any script runs). The game reports real
// progress here: bytes of the big files (70 % of the bar), then textures sent to the GPU, shaders, first images.
// The lobby only comes back at the end (main.js), so nothing is left to load or compile behind it.
const BIG = { 'props.glb': 42.7e6, 'citadelle.glb': 4.6e6, 'soldier_atk.glb': 7.8e6, 'soldier_def.glb': 6.9e6, 'weapons.glb': 1.3e6, 'arsenal.glb': 3.2e6, 'arsenal2.glb': 6.9e6, 'sniper.glb': 1.5e6, 'bomb.glb': 0.7e6 }; // approximate bytes: weights, and totals when the server gives none
const DOWNLOAD = 0.7;
const el = id => (typeof document === 'undefined' ? null : document.getElementById(id));
const got = Object.fromEntries(Object.keys(BIG).map(k => [k, 0]));
let shown = 0, lastMove = 0, closed = false;

function show(ratio, label) {
  if (closed) return;
  if (ratio > shown) { shown = Math.min(1, ratio); lastMove = performance.now(); }
  const bar = el('ld-bar'), pct = el('ld-pct'), txt = el('ld-txt');
  if (bar) bar.style.transform = `scaleX(${shown.toFixed(4)})`;
  if (pct) pct.textContent = Math.floor(shown * 100) + ' %';
  if (txt && label) txt.textContent = label;
}
const total = Object.values(BIG).reduce((a, b) => a + b, 0);
function bytes(name, ratio) {
  got[name] = Math.max(got[name], Math.min(1, ratio));
  let s = 0; for (const k in BIG) s += got[k] * BIG[k];
  show(s / total * DOWNLOAD, 'Téléchargement de la carte et des modèles');
}
// onProgress callback for a three loader
export const track = name => e => bytes(name, e.loaded / ((e.lengthComputable && e.total) || BIG[name]));

export const loading = {
  // k 0..1 inside the preparation part of the bar
  step(k, label) { show(DOWNLOAD + (1 - DOWNLOAD) * k, label); },
  // resolves when p does, or when the player chooses not to wait: offered once nothing has moved for `quiet` ms
  wait(p, quiet = 20000) {
    lastMove = performance.now();
    return new Promise(resolve => {
      const btn = el('ld-skip'), done = () => { clearInterval(iv); if (btn) btn.hidden = true; resolve(); };
      const iv = setInterval(() => {
        const slow = performance.now() - lastMove > quiet; if (!btn || btn.hidden !== slow) return;
        btn.hidden = !slow; if (slow) show(shown, 'La connexion est lente');
      }, 1000);
      if (btn) btn.onclick = done;
      Promise.resolve(p).then(done, done);
    });
  },
  done() { if (closed) return; show(1, 'Prêt'); closed = true; const r = el('loading'); if (!r) return; r.classList.add('out'); setTimeout(() => r.remove(), 700); },
  fail(message) { closed = true; const r = el('loading'); if (!r) return; r.classList.add('err'); const t = el('ld-txt'), b = el('ld-skip'); if (t) t.textContent = message; if (b) { b.hidden = false; b.textContent = 'RECHARGER'; b.onclick = () => location.reload(); } },
};
