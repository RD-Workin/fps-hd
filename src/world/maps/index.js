// Map choice. Port-Cassis is the only map: the alternative maps (Barrage de la Gorge, Gare de triage) were removed at the
// player's request. The world modules still read `ALT` (data of an alternative map) and fall back to Port-Cassis when it
// is null, so a new alternative map can be plugged back in here later (see docs/decisions/world.md).
export const MAPS = [
  { id: 'port', name: 'Port-Cassis', short: 'PORT-CASSIS' },
];
export const MAP_ID = 'port';
export const MAP = MAPS[0];
export const ALT = null;

// Menu: only one map, nothing to switch. Clears a map saved by an older version (localStorage 'nova.map').
try { if (typeof localStorage !== 'undefined') localStorage.removeItem('nova.map'); } catch { /* private mode / node */ }
export function switchMap() { return false; }
