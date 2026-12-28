// Weapon camouflages: the list, and the challenge that unlocks each one, weapon by weapon. Pure data: the look is in
// weapon/camoskin.js, the counters and the saving in career/index.js, the page in hud/camos.js. See docs/decisions/camos.md.
// Everything follows PRIMARIES and PISTOLS (weapon/loadout.js) and the `cat` of WEAPONS: a new weapon gets its challenges by itself. The two
// knives (BLADES) come on top.
import { WEAPONS } from '../weapon/index.js';
import { PRIMARIES, PISTOLS } from '../weapon/loadout.js';

export const BLADES = { knife: 'Couteau', throwknife: 'Couteau de lancer' }; // the second one is an item (gear/items.js), not in WEAPONS
const GUNS = [...PRIMARIES, ...PISTOLS];
export const CAMO_WEAPONS = [...GUNS, ...Object.keys(BLADES)];
export const camoCat = w => (BLADES[w] ? 'blade' : WEAPONS[w]?.cat), camoName = w => BLADES[w] || WEAPONS[w]?.name || w;
export const CATS = { rifle: 'Fusils', smg: 'Pistolets-mitrailleurs', heavy: 'Armes lourdes', sniper: 'Précision', pistol: 'Pistolets', blade: 'Couteaux' };
const IN_CAT = { rifle: 'tous les fusils', smg: 'tous les pistolets-mitrailleurs', heavy: 'toutes les armes lourdes', sniper: 'toutes les armes de précision', pistol: 'tous les pistolets', blade: 'les deux couteaux' };
export const doubleTime = w => (w === 'throwknife' ? 10 : 4); // seconds between two kills with the same weapon to count as chained

// metres from which a kill is a long shot: far for that kind of weapon, still common on every map. Not for the combat knife
const FAR = { rifle: 30, smg: 20, heavy: 30, sniper: 45, pistol: 18, blade: 12 };
export const farFrom = w => (WEAPONS[w]?.pellets ? 12 : FAR[camoCat(w)]);

// key: counter of the weapon in the profile. need: [usual, weapons that kill more slowly, knives]
const KEYS = {
  kills: n => `${n} éliminations`,
  hs: n => `${n} éliminations d'un tir à la tête`,
  triples: n => (n > 1 ? `${n} fois 3 éliminations d'affilée sans mourir, au total` : '3 éliminations d\'affilée sans mourir'), // added up from match to match: no long streak to hold
  doubles: (n, w) => `${n} éliminations à moins de ${doubleTime(w)} s de la précédente, au total`,
  far: (n, w) => `${n} éliminations à ${farFrom(w)} m ou plus`,
  air: n => `${n} éliminations en plein saut`,
  back: n => `${n} éliminations dans le dos`,
};
const BASE = [
  ['desert', 'Désert', 'kills', [10, 5, 5]], ['foret', 'Forêt', 'kills', [30, 15, 15]], ['urbain', 'Urbain', 'kills', [75, 40, 40]], ['arctique', 'Arctique', 'kills', [150, 80, 80]],
  ['tigre', 'Tigre', 'hs', [5, 3, 3]], ['cranes', 'Crânes', 'hs', [15, 8, 8]], ['braise', 'Braise', 'hs', [40, 20, 20]],
  ['ecailles', 'Écailles', 'triples', [1, 1, 1]], ['cerisier', 'Cerisier', 'triples', [3, 2, 2]], ['ruche', 'Ruche', 'triples', [5, 3, 3]],
  ['carbone', 'Carbone', 'doubles', [3, 2, 2]], ['foudre', 'Foudre', 'doubles', [10, 5, 5]],
  ['relief', 'Relief', 'far', [5, 3, 3]], ['aurore', 'Aurore', 'far', [20, 10, 10]],
].map(([id, name, key, need]) => ({ id, name, key, need }));
// the last three ask for the others; on: what is counted
export const CAMOS = [...BASE, { id: 'or', name: 'Or', on: 'weapon' }, { id: 'diamant', name: 'Diamant', on: 'cat' }, { id: 'nova', name: 'Nova', on: 'all' }];
export const camoById = id => CAMOS.find(c => c.id === id) || null;

const pace = w => (BLADES[w] ? 2 : +(['sniper', 'pistol'].includes(WEAPONS[w].cat) || !!WEAPONS[w].pellets));
const sameCat = w => CAMO_WEAPONS.filter(o => camoCat(o) === camoCat(w));
export const hasCamo = (p, w, id) => !!p?.camos?.[w]?.won.includes(id);

// challenge of a camouflage on a weapon for a profile: { text, n, need }
export function challenge(p, w, c) {
  const has = (list, id) => list.filter(o => hasCamo(p, o, id)).length;
  if (c.on === 'weapon') return { text: `Débloquer les ${BASE.length} premiers camouflages de cette arme`, n: BASE.filter(b => hasCamo(p, w, b.id)).length, need: BASE.length };
  if (c.on === 'cat') { const l = sameCat(w); return { text: `Débloquer l'or sur ${IN_CAT[camoCat(w)]}`, n: has(l, 'or'), need: l.length }; }
  if (c.on === 'all') { const l = BLADES[w] ? CAMO_WEAPONS : GUNS; return { text: `Débloquer le diamant sur toutes les armes${BLADES[w] ? ' et les deux couteaux' : ''}`, n: has(l, 'diamant'), need: l.length }; } // the guns do not ask for the knives
  const need = c.need[pace(w)], key = (w === 'knife' && { hs: 'back', far: 'air' }[c.key]) || c.key; // a blow of the knife has neither head shot nor distance
  return { text: KEYS[key](need, w), n: Math.min(need, p?.weapons[w]?.[key] || 0), need };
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
