// Map choice. The world data modules (layout.js, grand.js, storeys.js) are evaluated once at load, so the map is picked
// BEFORE anything else and changing it reloads the page (hud/index.js): every module (bots' nav grid, minimap, shadows)
// is then built for the new map, and only the chosen map is downloaded.
// The choice is the menu's own setting (localStorage 'nova.hud': mode + map); `?carte=<id>` overrides it for tests.
// ALT = the data of the loaded map when it is not Port-Cassis (null there): see maps/ruins.js and docs/decisions/carte2.md.
import { RUINS } from './ruins.js';
import { POLAR } from './polaire.js';
import { CITY } from './ville.js';

// modes: the game modes a map is made for (absent = all). teams: its own team sizes (players per side; key: where the
// player's choice is kept in the settings, hud/index.js), ffa: opponents.
export const MAPS = [
  { id: 'port', name: 'Port-Cassis' },
  { id: 'ruines', name: 'Ville en ruine', modes: ['sd', 'tdm', 'dom', 'ffa', 'gun'], teams: { key: 'small', presets: [5, 6, 8, 10], max: 10 }, ffaMax: 19, data: RUINS },
  { id: 'polaire', name: 'Station polaire', modes: ['sd', 'tdm', 'dom', 'ffa', 'gun'], teams: { key: 'polar', presets: [8, 10, 12, 16], max: 20 }, ffaMax: 31, data: POLAR },
  { id: 'ville', name: 'Centre-ville', modes: ['sd', 'tdm', 'dom', 'ffa', 'gun'], teams: { key: 'polar', presets: [8, 10, 12, 16], max: 20 }, ffaMax: 31, data: CITY, preview: true }, // not in the menu yet: ?carte=ville
];
export const LS_HUD = 'nova.hud';
const known = id => MAPS.some(m => m.id === id);
// the map a mode is played on, given the player's choice
export const mapFor = (mode, choice) => MAPS.find(m => m.id === choice && (!m.modes || m.modes.includes(mode))) || MAPS[0];

const forced = (() => { try { const q = new URLSearchParams(location.search).get('carte'); return known(q) ? q : null; } catch { return null; } })();
function pick() {
  if (forced) return forced;
  try { const s = JSON.parse(localStorage.getItem(LS_HUD)) || {}; return mapFor(s.mode, s.map).id; } catch { return 'port'; }
}
export const MAP = MAPS.find(m => m.id === pick());
export const FORCED = !!forced;
export const ALT = MAP.data || null;

// Loads the map chosen in the menu (already saved in the settings): reloads without `?carte=`, which would win over it.
export function reloadMap() {
  const u = new URL(location.href); u.searchParams.delete('carte');
  if (u.href === location.href) location.reload(); else location.replace(u.href);
}
