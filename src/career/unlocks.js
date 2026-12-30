// What the levels unlock in the classes. Two progressions: the level of the player gives the weapons, the level of each weapon
// gives its attachments. Why each one is where it is: docs/decisions/unlocks.md. Nothing is saved for this: everything is worked
// out from the XP of the profile and from its kills with each weapon. Data only, no three.js: read by weapon/loadout.js and the menus.
import { levelOf, MAX_LEVEL } from './levels.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { openPerk, perkLevel, perksOf, PERK_OF } from '../gear/perks.js';
import { FITS } from '../weapon/attachments.js';

// ---------------------------------------------------------------- weapons: level of the player
// Not listed: available from the start. An id the game does not have (yet) is ignored.
export const WEAPON_LEVELS = {
  brisant: 2, sr3: 4, vega: 6, g45: 8, c2: 10, guepard: 12, lynx: 14, faucon: 15, orage: 17, m50: 18, enclume: 20,
  rafale: 22, guepe: 23, kr7: 25, tonnerre: 28, sniper: 30, rempart: 32, mistral: 35, murene: 38, colosse: 40, trident: 45, vipere: 50,
};
// weapon carried by a class while the one it asks for is locked: the closest one, down to those of the start
const STAND_IN = {
  sniper: 'sr3', colosse: 'sniper', orage: 'sr3', sr3: 'rifle', mistral: 'kr7', trident: 'mistral', kr7: 'c2', faucon: 'c2', c2: 'rifle', rempart: 'enclume', enclume: 'rifle',
  tonnerre: 'brisant', brisant: 'frelon', vipere: 'rafale', murene: 'rafale', rafale: 'vega', guepard: 'vega', vega: 'frelon', guepe: 'g45', lynx: 'g45', m50: 'g45', g45: 'p9',
};
export const weaponLevel = id => WEAPON_LEVELS[id] || 1;
export const WEAPON_UNLOCKS = Object.entries(WEAPON_LEVELS).map(([id, level]) => ({ id, level })).filter(u => ARSENAL[u.id]).sort((a, b) => a.level - b.level);
export const weaponsBetween = (from, to) => WEAPON_UNLOCKS.filter(u => u.level > from && u.level <= to).map(u => u.id);
// without a profile (the menu is still asking who plays) nothing is held back
export const playerLevel = profile => (profile ? levelOf(profile.xp).level : MAX_LEVEL);
export function openWeapon(id, level) { while (weaponLevel(id) > level) id = STAND_IN[id]; return id; }

// ---------------------------------------------------------------- attachments: level of the weapon
export const GUN_XP = { KILL: 100, HEADSHOT: 25 };
const gunNeed = level => 500 + 300 * (level - 1); // XP from this level to the next one: 5 kills, then 3 more each time
// order in which a weapon gets its attachments: what helps it most day to day first, the strongest (big magazine) and the most
// specialised late. By category, or by weapon when it has its own needs.
const ORDER = {
  rifle: ['reddot', 'grip', 'reflex', 'silencer', 'holo', 'scope2', 'cobra', 'scope3', 'holo2', 'bigmag', 'scope4'],
  c2: ['grip', 'silencer', 'reflex', 'holo', 'scope2', 'reddot', 'cobra', 'scope3', 'holo2', 'bigmag', 'scope4'], // it comes with a red dot
  smg: ['reddot', 'silencer', 'grip', 'reflex', 'holo', 'cobra', 'holo2', 'bigmag', 'scope2', 'scope3', 'scope4'],
  heavy: ['grip', 'reddot', 'holo', 'reflex', 'scope2', 'silencer', 'cobra', 'holo2', 'scope3', 'bigmag', 'scope4'],
  shotgun: ['grip', 'reddot', 'reflex', 'silencer', 'holo', 'cobra', 'bigmag', 'holo2', 'scope2', 'scope3', 'scope4'],
  sniper: ['brake', 'silencer', 'fastmag', 'bipod', 'bigmag'],
  pistol: ['micro', 'silencer', 'fastmag', 'comp', 'bigmag'],
};
// a second one comes at the same levels, from level 2 on: more choice without more levels, and nothing moves for who had some already
const ALSO = {
  rifle: ['comp', 'laser', 'angled', 'hider', 'fastmag', 'stop', 'brake', 'twinmag', 'laser2', 'barrel', 'bipod'],
  smg: ['laser', 'comp', 'stop', 'fastmag', 'hider', 'laser2', 'angled', 'twinmag', 'brake', 'barrel'],
  heavy: ['laser', 'comp', 'brake', 'hider', 'angled', 'fastmag', 'stop', 'laser2', 'barrel'],
  shotgun: ['laser', 'comp', 'stop', 'shells', 'angled', 'laser2', 'fastmag', 'brake', 'hider', 'barrel'],
};
// attachments of a weapon with their level
const tracks = {};
export function trackOf(id) {
  if (tracks[id]) return tracks[id];
  const fits = FITS[id] || [], d = ARSENAL[id] || {}, kind = d.pellets ? 'shotgun' : d.cat, also = (ALSO[kind] || []).filter(k => fits.includes(k));
  const order = (ORDER[id] || ORDER[kind] || []).filter(k => fits.includes(k)), late = fits.filter(k => !order.includes(k) && !also.includes(k)); // one nobody placed comes last
  return (tracks[id] = [...[...order, ...late].map((k, i) => ({ id: k, level: i + 2 })), ...also.map((k, i) => ({ id: k, level: i + 2 }))].sort((a, b) => a.level - b.level));
}
export const attachLevel = (weapon, id) => trackOf(weapon).find(t => t.id === id)?.level || 1;
export const attachBetween = (weapon, from, to) => trackOf(weapon).filter(t => t.level > from && t.level <= to).map(t => t.id);
// level of a weapon for a profile: { level, max: its last useful level, into, need, k: 0..1, next: { id, level } | null, soon: [id] }
export function gunOf(profile, id) {
  const track = trackOf(id), max = track.at(-1)?.level || 1, w = profile?.weapons[id];
  let level = 1, into = (w?.kills || 0) * GUN_XP.KILL + (w?.hs || 0) * GUN_XP.HEADSHOT;
  if (!profile) level = max;
  while (level < max && into >= gunNeed(level)) into -= gunNeed(level++);
  const next = track.find(t => t.level > level) || null; // soon: all that comes at that level
  return { level, max, into, need: gunNeed(level), k: level === max ? 1 : into / gunNeed(level), next, soon: next ? track.filter(t => t.level === next.level).map(t => t.id) : [] };
}
// kills still needed, body shots only, before this weapon reaches a level
export function killsTo(profile, id, level) {
  const g = gunOf(profile, id); let xp = -g.into; for (let l = g.level; l < level; l++) xp += gunNeed(l);
  return Math.max(0, Math.ceil(xp / GUN_XP.KILL));
}

// ctx.unlocks, for the menus. lock(type, id, weapon) -> null when available, else { text, have, need }.
// type: 'weapon' | 'attach' | 'perk' | 'camo' | 'item'; a type without a rule is open. Other unlocks add theirs to `rules`.
export function createUnlocks(profile) {
  const rule = (have, need, text) => (need > have ? { text, have, need } : null);
  const rules = {
    weapon: id => rule(playerLevel(profile()), weaponLevel(id), `Niveau ${weaponLevel(id)}`),
    perk: id => rule(playerLevel(profile()), perkLevel(id), `Niveau ${perkLevel(id)}`),
    attach: (id, weapon) => rule(gunOf(profile(), weapon).level, attachLevel(weapon, id), `Niveau d'arme ${attachLevel(weapon, id)}`),
  };
  return { rules, lock: (type, id, weapon) => rules[type]?.(id, weapon) || null, gun: id => gunOf(profile(), id), track: trackOf };
}

// class as it can be played by this profile; the saved one is not touched, its locked choices come back by themselves
// double: « Double arsenal » (gear/perks.js), `secondary` and `attach2` are then its second main weapon, saved apart as `second` and `attach3`
// from: level at which its slot opens (weapon/loadout.js). Before it, this is the class as it will be on that day
export function classAt(c, profile, from = 1) {
  const level = Math.max(from, playerLevel(profile)), primary = openWeapon(c.primary, level);
  const perks = Object.fromEntries(perksOf(c).map(id => [PERK_OF[id].slot, openPerk(id, level)])), double = perks.perk2 === 'arsenal';
  let secondary = openWeapon(double ? c.second : c.secondary, level); if (secondary === primary) secondary = primary === 'frelon' ? 'rifle' : 'frelon'; // never the same one twice
  const open = (id, a) => { const gun = gunOf(profile, id).level; return Object.fromEntries(Object.entries(a || {}).map(([s, k]) => [s, k && attachLevel(id, k) <= gun ? k : null])); };
  return { ...c, ...perks, double, primary, secondary, attach: open(primary, c.attach), attach2: open(secondary, double ? c.attach3 : c.attach2) };
}
