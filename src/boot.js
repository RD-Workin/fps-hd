// Entry point: the menus alone (menumain.js), or a map and the game (main.js) once a match is about to start; see world/maps/index.js.
// Lets the loading screen paint first (building the world blocks the page for a second or two).
import { loading } from './core/loading.js';
import { MAP, PLAYING } from './world/maps/index.js';
import { PHONE } from './core/device.js';
import { startLoadScreen } from './core/loadscreen.js';

if (PLAYING) {
  startLoadScreen(); // pictures of the map and tips, until the lobby comes back
  // the big files start downloading before the game's code is read: the soldiers, and Port-Cassis (another map must not download it)
  if (!PHONE) for (const f of ['soldiers/soldier_atk.glb', 'soldiers/soldier_def.glb', ...(MAP.id === 'port' ? ['world/props/props.glb', 'world/map/citadelle.glb'] : [])]) document.head.append(Object.assign(document.createElement('link'), { rel: 'preload', as: 'fetch', crossOrigin: 'anonymous', href: `./assets/${f}` }));
}

const painted = new Promise(r => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 300); }); // the timeout: tab opened in the background
painted.then(() => (PLAYING ? import('./main.js') : import('./menumain.js'))).catch(e => {
  console.error('[boot]', e);
  loading.fail(/webgl/i.test(e?.message || '') ? 'Ce navigateur ne peut pas afficher la 3D (WebGL 2 indisponible).' : 'Le jeu n\u2019a pas pu démarrer.');
});
