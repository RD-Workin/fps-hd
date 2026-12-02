// Map choice. The world data modules (layout.js, grand.js, storeys.js, breakables.js) are evaluated once at load, so the
// map is picked BEFORE anything else: URL `?carte=barrage|gare|port`, else the last choice saved by the menu
// (localStorage 'nova.map'), else Port-Cassis. Changing map in the menu saves the choice and reloads the page
// (hud/index.js) — every module (bots nav grid, minimap, shadows...) is then built for the new map.
// ALT = the data of an alternative map (null on Port-Cassis): see maps/barrage.js, maps/gare.js and docs/decisions/world.md.
import { BARRAGE } from './barrage.js';
import { GARE } from './gare.js';

export const MAPS = [
  { id: 'port', name: 'Port-Cassis', short: 'PORT-CASSIS' },
  { id: 'barrage', name: 'Barrage de la Gorge', short: 'BARRAGE' },
  { id: 'gare', name: 'Gare de Triage', short: 'GARE DE TRIAGE' },
];
const LS = 'nova.map';
function pick() {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('carte') : null;
    if (q && MAPS.some(m => m.id === q)) return q;
    const s = typeof localStorage !== 'undefined' ? localStorage.getItem(LS) : null;
    if (s && MAPS.some(m => m.id === s)) return s;
  } catch { /* private mode / node */ }
  return 'port';
}
export const MAP_ID = pick();
export const MAP = MAPS.find(m => m.id === MAP_ID);
export const ALT = MAP_ID === 'barrage' ? BARRAGE : MAP_ID === 'gare' ? GARE : null;

// Menu: remember the map and reload on it (drops ?carte= so the saved choice wins next time).
export function switchMap(id) {
  if (!MAPS.some(m => m.id === id)) return false;
  try { localStorage.setItem(LS, id); } catch { /* ignore */ }
  if (id === MAP_ID) return false;
  const u = new URL(location.href); u.searchParams.delete('carte'); location.replace(u.toString());
  return true;
}
