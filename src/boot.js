// Entry point: lets the loading screen paint, then loads the game (building the world blocks the page for a second or two).
import { loading } from './core/loading.js';
import { MAP } from './world/maps/index.js';
import { PHONE } from './core/device.js';
import { startLoadScreen } from './core/loadscreen.js';

startLoadScreen(); // pictures of the map and tips, until the menu opens

// Port-Cassis' two big files start downloading before the game's code is read. Another map must not download them.
if (MAP.id === 'port' && !PHONE) for (const f of ['props/props.glb', 'map/citadelle.glb']) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: `./assets/world/${f}` }));

const painted = new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); }); // the timeout: tab opened in the background
painted.then(() => import('./main.js')).catch(e => {
  console.error('[boot]', e);
  loading.fail(/webgl/i.test(e?.message || '') ? 'Ce navigateur ne peut pas afficher la 3D (WebGL 2 indisponible).' : 'Le jeu n\u2019a pas pu démarrer.');
});
