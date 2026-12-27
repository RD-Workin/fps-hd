// Weapon camouflages: the list, and the challenge that unlocks each one, weapon by weapon. Pure data: the look is in
// weapon/camoskin.js, the counters and the saving in career/index.js, the page in hud/camos.js. See docs/decisions/camos.md.
// Everything follows PRIMARIES and PISTOLS (weapon/loadout.js) and the `cat` of WEAPONS: a new weapon gets its challenges by itself.
import { WEAPONS } from '../weapon/index.js';
import { PRIMARIES, PISTOLS } from '../weapon/loadout.js';

export const CAMO_WEAPONS = [...PRIMARIES, ...PISTOLS];
export const CATS = { rifle: 'Fusils', smg: 'Pistolets-mitrailleurs', heavy: 'Armes lourdes', sniper: 'Précision', pistol: 'Pistolets' };
const IN_CAT = { rifle: 'tous les fusils', smg: 'tous les pistolets-mitrailleurs', heavy: 'toutes les armes lourdes', sniper: 'toutes les armes de précision', pistol: 'tous les pistolets' };
export const DOUBLE_TIME = 4; // seconds between two kills with the same weapon to count as chained

// key: counter of the weapon in the profile. need: [usual, weapons that kill more slowly]
const KEYS = {
  kills: n => `${n} éliminations`,
  hs: n => `${n} éliminations d'un tir à la tête`,
  streak: n => `${n} éliminations d'affilée sans mourir`,
  doubles: n => `${n} éliminations à moins de ${DOUBLE_TIME} s de la précédente`,
};
const BASE = [
  ['desert', 'Désert', 'kills', [10, 5]], ['foret', 'Forêt', 'kills', [30, 15]], ['urbain', 'Urbain', 'kills', [75, 40]], ['arctique', 'Arctique', 'kills', [150, 80]],
  ['tigre', 'Tigre', 'hs', [5, 3]], ['cranes', 'Crânes', 'hs', [15, 8]], ['braise', 'Braise', 'hs', [40, 20]],
  ['ecailles', 'Écailles', 'streak', [3, 2]], ['cerisier', 'Cerisier', 'streak', [5, 3]], ['ruche', 'Ruche', 'streak', [8, 5]],
  ['carbone', 'Carbone', 'doubles', [3, 2]], ['foudre', 'Foudre', 'doubles', [10, 5]],
].map(([id, name, key, need]) => ({ id, name, key, need }));
// the last three ask for the others; on: what is counted
export const CAMOS = [...BASE, { id: 'or', name: 'Or', on: 'weapon' }, { id: 'diamant', name: 'Diamant', on: 'cat' }, { id: 'nova', name: 'Nova', on: 'all' }];
export const camoById = id => CAMOS.find(c => c.id === id) || null;

const slow = w => ['sniper', 'pistol'].includes(WEAPONS[w].cat) || !!WEAPONS[w].pellets;
const sameCat = w => CAMO_WEAPONS.filter(o => WEAPONS[o].cat === WEAPONS[w].cat);
export const hasCamo = (p, w, id) => !!p?.camos?.[w]?.won.includes(id);

// challenge of a camouflage on a weapon for a profile: { text, n, need }
export function challenge(p, w, c) {
  const has = (list, id) => list.filter(o => hasCamo(p, o, id)).length;
  if (c.on === 'weapon') return { text: 'Débloquer les 12 premiers camouflages de cette arme', n: BASE.filter(b => hasCamo(p, w, b.id)).length, need: BASE.length };
  if (c.on === 'cat') { const l = sameCat(w); return { text: `Débloquer l'or sur ${IN_CAT[WEAPONS[w].cat]}`, n: has(l, 'or'), need: l.length }; }
  if (c.on === 'all') return { text: 'Débloquer le diamant sur toutes les armes', n: has(CAMO_WEAPONS, 'diamant'), need: CAMO_WEAPONS.length };
  const need = c.need[+slow(w)]; return { text: KEYS[c.key](need), n: Math.min(need, p?.weapons[w]?.[c.key] || 0), need };
}

// records what the profile has just deserved, for good, and returns it: [{ weapon, camo }]. In the order of CAMOS, so that the
// last normal one gives the gold in the same call; the diamond and Nova then go to every weapon concerned.
export function claimCamos(p) {
  const out = [];
  for (const c of CAMOS) for (const w of CAMO_WEAPONS) {
    if (hasCamo(p, w, c.id)) continue;
    const g = challenge(p, w, c); if (g.n < g.need) continue;
    (p.camos[w] ||= { on: null, won: [] }).won.push(c.id); out.push({ weapon: w, camo: c });
  }
  return out;
}
