// Map choice. The world data modules (layout.js, grand.js, storeys.js) are evaluated once at load, so the map is picked
// BEFORE anything else and changing it reloads the page: every module (bots' nav grid, minimap, shadows)
// is then built for the new map, and only the chosen map is downloaded.
// The choice is the menu's own setting (localStorage 'nova.hud': mode + map); `?carte=<id>` overrides it for tests, and any `?carte`
// loads the map and the game at once, without the menus alone.
// ALT = the data of the loaded map when it is not Port-Cassis (null there): see maps/ruins.js and docs/decisions/carte2.md.
import { RUINS } from './ruins.js';
import { CITY } from './ville.js';
import { ARCHIPEL } from './archipel.js';

// modes: the game modes a map is made for (absent = all). teamMax: players per side at most (absent = 40), ffaMax: opponents
// at most when everyone is alone (absent = 39), squads: numbers of teams it can take in Escouade (absent = 2).
export const MAPS = [
  { id: 'port', name: 'Port-Cassis' },
  { id: 'ruines', name: 'Ville en ruine', modes: ['sd', 'tdm', 'dom', 'ffa', 'gun', 'inf', 'esc'], teamMax: 10, ffaMax: 19, data: RUINS },
  { id: 'ville', name: 'Centre-ville', modes: ['sd', 'tdm', 'dom', 'ffa', 'gun', 'inf', 'esc'], teamMax: 20, ffaMax: 31, data: CITY },
  { id: 'archipel', name: 'L’Archipel', modes: ['tdm', 'dom', 'ffa', 'gun', 'inf', 'esc'], teamMax: 20, ffaMax: 31, squads: [2, 4, 8], data: ARCHIPEL },
];
const OLD = { polaire: 'ville' }; // maps that were replaced: links and saved settings lead to the new one
export const currentId = id => OLD[id] || id;
export const LS_HUD = 'nova.hud';
const known = id => MAPS.some(m => m.id === id);
// the map a mode is played on, given the player's choice
export const mapFor = (mode, choice) => MAPS.find(m => m.id === currentId(choice) && (!m.modes || m.modes.includes(mode))) || MAPS[0];

const forced = (() => { try { const q = new URLSearchParams(location.search).get('carte'), id = currentId(q); return known(id) ? id : null; } catch { return null; } })();
// The menus and a match are two loadings of the page: the menus alone, without any map (menumain.js), then the voted map and the game
// (main.js). Going from one to the other reloads the page, so nothing of the map stays in memory in the menus. What was open is kept in
// sessionStorage: { page: 'lobby' | 'zombie', play: the map has to be loaded and the match started, by: device in hand, ... } (hud/lobby.js, hud/menu.js). Read once: F5 gives the menus.
const SS_RESUME = 'nova.resume';
export const RESUME = (() => { try { const s = JSON.parse(sessionStorage.getItem(SS_RESUME)); sessionStorage.removeItem(SS_RESUME); return s; } catch { return null; } })();
function pick() {
  if (forced) return forced;
  try { const s = JSON.parse(localStorage.getItem(LS_HUD)) || {}; return mapFor(s.mode, s.map).id; } catch { return 'port'; }
}
export const MAP = MAPS.find(m => m.id === pick());
export const FORCED = !!forced;
const DIRECT = typeof location !== 'undefined' && /[?&]carte\b/.test(location.search);
export const PLAYING = DIRECT || !!RESUME?.play; // a map is loaded in this page
export const ALT = MAP.data || null;

function reload(state) {
  try { sessionStorage.setItem(SS_RESUME, JSON.stringify(state)); } catch { /* private mode: back to the first page */ }
  const u = new URL(location.href); u.searchParams.delete('carte'); // it would win over the choice
  if (u.href === location.href) location.reload(); else location.replace(u.href);
}
/** loads the map of the settings (already saved) and the game */
export const loadMap = state => reload({ ...state, play: true });
/** back to the menus, the map leaves the memory. state: what they open, null = the first page */
export const leaveMap = (state = null) => reload(state);
