// Entry point: lets the loading screen paint, then loads the game (building the world blocks the page for a second or two).
import { loading } from './core/loading.js';

const painted = new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); }); // the timeout: tab opened in the background
painted.then(() => import('./main.js')).catch(e => {
  console.error('[boot]', e);
  loading.fail(/webgl/i.test(e?.message || '') ? 'Ce navigateur ne peut pas afficher la 3D (WebGL 2 indisponible).' : 'Le jeu n\u2019a pas pu démarrer.');
});
