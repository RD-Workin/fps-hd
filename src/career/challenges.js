// Challenges of the career. Medals: counters kept for ever, four tiers each (they also count what was done before they
// existed). Daily challenges: three a day, the same for every profile, except a weapon still locked (career/unlocks.js). They only give XP. Read by career/index.js.
import { WEAPONS } from '../weapon/index.js';
import { PRIMARIES } from '../weapon/loadout.js';
import { weaponLevel } from './unlocks.js';

export const TIER_NAMES = ['', 'Bronze', 'Argent', 'Or', 'Diamant'], TIER_XP = [0, 250, 750, 1500, 3000];
export const DAILY_XP = 400, DAILY_BONUS = 600; // each, and once the three are done

// Name of each mode after « en » / as a sentence: « Terminer 2 parties en Domination »
const IN_MODE = { sd: 'en Recherche & Destruction', tdm: 'en Match à mort par équipe', dom: 'en Domination', esc: 'en Escouade', ctf: 'en Capture du drapeau', ffa: 'en Mêlée générale', gun: 'en Course aux armes', inf: 'en Infecté', zombie: 'en Zombies' };
const MODE_NAMES = { sd: 'Artificier', tdm: 'Équipier', dom: 'Conquérant', esc: 'Saboteur', ctf: 'Porte-drapeau', ffa: 'Loup solitaire', gun: 'Armurier', inf: 'Patient zéro' };

// value(p, t): progress, from the profile and its totals (every mode but Zombies)
const kills = id => p => p.weapons[id]?.kills || 0;
export const MEDALS = [
  { id: 'kills', group: 'Combat', name: 'Chasseur', text: 'Éliminer des adversaires', tiers: [100, 500, 2000, 5000], value: (p, t) => t.kills },
  { id: 'hs', group: 'Combat', name: 'Tireur d\'élite', text: 'Éliminer d\'un tir à la tête', tiers: [25, 150, 500, 1500], value: (p, t) => t.hs },
  { id: 'streak', group: 'Combat', name: 'Inarrêtable', text: 'Éliminations d\'affilée sans mourir', tiers: [5, 10, 15, 25], value: (p, t) => t.streak },
  { id: 'assists', group: 'Combat', name: 'Bras droit', text: 'Assistances', tiers: [20, 100, 300, 1000], value: (p, t) => t.assists },
  { id: 'obj', group: 'Combat', name: 'Sens du devoir', text: 'Bombes, drapeaux, zones et antennes', tiers: [10, 50, 150, 400], value: (p, t) => t.obj },
  { id: 'wins', group: 'Combat', name: 'Vainqueur', text: 'Parties gagnées', tiers: [5, 25, 75, 200], value: (p, t) => t.wins },
  { id: 'clean', group: 'Combat', name: 'Intouchable', text: 'Gagner sans mourir, avec 3 éliminations', tiers: [1, 5, 15, 40], value: (p, t) => t.clean },
  ...Object.entries(MODE_NAMES).map(([m, name]) => ({ id: `mode-${m}`, glyph: m, group: 'Modes', name, text: `Parties finies ${IN_MODE[m]}`, tiers: [3, 15, 40, 100], value: p => p.modes[m]?.matches || 0 })),
  { id: 'mode-zombie', glyph: 'zombie', group: 'Modes', name: 'Survivant', text: 'Vague atteinte en Zombies', tiers: [5, 10, 15, 20], value: p => p.modes.zombie?.wave || 0 },
  ...[...PRIMARIES, ...Object.keys(WEAPONS).filter(id => !PRIMARIES.includes(id))].map(id => ({ id: `arme-${id}`, glyph: id, group: 'Armes', name: WEAPONS[id].name, text: 'Éliminations avec cette arme', tiers: [25, 100, 300, 750], value: kills(id) })),
  { id: 'arme-frag', glyph: 'frag', group: 'Armes', name: 'Grenade', text: 'Éliminations à la grenade', tiers: [10, 50, 150, 400], value: kills('frag') },
  { id: 'arme-sticky', glyph: 'sticky', group: 'Armes', name: 'Collante', text: 'Éliminations à la grenade collante', tiers: [10, 50, 150, 400], value: kills('sticky') },
  { id: 'arme-claymore', glyph: 'claymore', group: 'Armes', name: 'Démineur', text: 'Éliminations à la Claymore', tiers: [10, 50, 150, 400], value: kills('claymore') },
  { id: 'arme-strike', glyph: 'strike', group: 'Armes', name: 'Mortier', text: 'Éliminations à la frappe de mortier', tiers: [10, 50, 150, 400], value: kills('strike') },
];
export const tierOf = (m, v) => m.tiers.filter(t => v >= t).length;

// ---------------------------------------------------------------- daily
// on(e): how much an event counts. e = { type: 'kill', weapon, hs } | { type: 'streak', n } | { type: 'assist' } | { type: 'obj' }
// | { type: 'match', mode, won, clean } | { type: 'wave', n }. best: the highest value counts, not the sum.
const isKill = e => (e.type === 'kill' ? 1 : 0), pistol = id => WEAPONS[id]?.cat === 'pistol';
const finish = (m, n) => ({ glyph: m, text: n > 1 ? `Terminer ${n} parties ${IN_MODE[m]}` : `Terminer une partie ${IN_MODE[m]}`, need: n, on: e => (e.type === 'match' && e.mode === m ? 1 : 0) });
const win = m => ({ glyph: m, text: `Gagner une partie ${IN_MODE[m]}`, need: 1, on: e => (e.type === 'match' && e.mode === m && e.won ? 1 : 0) });
export const POOLS = [
  [finish('sd', 1), finish('inf', 1), finish('tdm', 2), finish('dom', 2), finish('ctf', 1), finish('ffa', 2), finish('gun', 1), win('tdm'), win('dom'), win('sd'), win('ctf'), finish('esc', 1),
    { glyph: 'zombie', text: 'Atteindre la vague 5 en Zombies', need: 5, best: true, on: e => (e.type === 'wave' ? e.n : 0) }],
  [...PRIMARIES.map(id => { const n = ['sniper', 'sr3', 'orage', 'colosse', 'brisant', 'tonnerre'].includes(id) ? 10 : 15; return { glyph: id, level: weaponLevel(id), text: `${n} éliminations avec l'arme ${WEAPONS[id].name}`, need: n, on: e => (isKill(e) && e.weapon === id ? 1 : 0) }; }),
    { glyph: 'p9', text: '8 éliminations au pistolet', need: 8, on: e => (isKill(e) && pistol(e.weapon) ? 1 : 0) }, { glyph: 'frag', text: '3 éliminations à la grenade', need: 3, on: e => (isKill(e) && e.weapon === 'frag' ? 1 : 0) }],
  [{ glyph: 'hs', text: '5 tirs à la tête mortels', need: 5, on: e => (isKill(e) && e.hs ? 1 : 0) }, { glyph: 'kills', text: '30 éliminations', need: 30, on: isKill }, { glyph: 'streak', text: '5 éliminations d\'affilée sans mourir', need: 5, best: true, on: e => (e.type === 'streak' ? e.n : 0) },
    { glyph: 'assists', text: '6 assistances', need: 6, on: e => (e.type === 'assist' ? 1 : 0) }, { glyph: 'obj', text: '3 objectifs : bombe, drapeau ou zone', need: 3, on: e => (e.type === 'obj' ? 1 : 0) }, { glyph: 'wins', text: 'Gagner 2 parties, tous modes', need: 2, on: e => (e.type === 'match' && e.won ? 1 : 0) },
    { glyph: 'clean', text: 'Gagner une partie sans mourir, avec 3 éliminations', need: 1, on: e => (e.type === 'match' && e.clean ? 1 : 0) }],
];
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
const gcd = (a, b) => (b ? gcd(b, a % b) : a), STEPS = POOLS.map((pool, i) => { let s = [5, 4, 3][i]; while (gcd(s, pool.length) > 1) s++; return s; });
// Each pool is walked with its own step, prime with its length: every entry comes up before one comes back.
// level: of the player (0: no limit); a weapon he does not have yet gives way to the next entry of the pool.
export function dailyFor(key, level = 0) {
  const n = dayNumber(key);
  return POOLS.map((pool, i) => { let k = (n * STEPS[i] + i) % pool.length; while (level && pool[k].level > level) k = (k + 1) % pool.length; return pool[k]; });
}
