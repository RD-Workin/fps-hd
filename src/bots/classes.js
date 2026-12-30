// Classes of the bots: the same things as in the player's (weapon/loadout.js) around the weapon he was dealt (arms.js): attachments
// (kits.js), pistol or second weapon, lethal and tactical item, three rewards, three perks. A type that suits the weapon, then a
// draw inside it: two riflemen are never quite the same. Made when the weapon is dealt, kept from life to life. See docs/decisions/classes.md.
import { familyOf } from './style.js';
import { SECOND } from './arms.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { ITEMS, countFor } from '../gear/items.js';
import { CHOICES, PICKS } from '../game/streakInfo.js';

const one = a => a[Math.floor(Math.random() * a.length)];
// { id: weight }
function pick(odds) { let r = Math.random() * Object.values(odds).reduce((a, b) => a + b, 0); for (const k in odds) if ((r -= odds[k]) < 0) return k; return Object.keys(odds)[0]; }
// Assassin stays uncommon: the player's drone must go on showing most of them. Double arsenal: for the weapons with a range they are bad at.
// Smoke for about one in two: the squads count on it (squads.js). No throwing knife: they do not know how to use it.
const TYPES = {
  rifle: [
    { name: 'Assaut', lethal: { frag: 5, sticky: 3, claymore: 1 }, tactical: { smoke: 6, stim: 3, beacon: 1 }, streaks: ['drone', 'strike', 'rcxd', 'heli'],
      perk1: { pilleur: 3, agile: 3, sprinteur: 2, traceur: 1 }, perk2: { resistance: 4, visee: 3, raccourci: 2, assassin: 1 }, perk3: { instinct: 2, rodeur: 3, silence: 2, demineur: 1, lynx: 1 } },
    { name: 'Soutien', lethal: { frag: 3, sticky: 2, claymore: 3 }, tactical: { smoke: 5, sensor: 3, stim: 1 }, streaks: ['drone', 'supply', 'vest', 'lightning'],
      perk1: { traceur: 4, pilleur: 3, angle: 2, agile: 1 }, perk2: { resistance: 3, raccourci: 4, visee: 2 }, perk3: { demineur: 3, lynx: 3, rodeur: 2, silence: 1 } }],
  smg: [
    { name: 'Éclaireur', lethal: { sticky: 4, frag: 4, claymore: 1 }, tactical: { smoke: 4, stim: 4, beacon: 2 }, streaks: ['drone', 'rcxd', 'vest', 'lightning'],
      perk1: { sprinteur: 5, agile: 3, angle: 1 }, perk2: { resistance: 2, visee: 2, raccourci: 2, assassin: 2, arsenal: 2 }, perk3: { silence: 4, instinct: 4, rodeur: 1 } }],
  shotgun: [
    { name: 'Rupture', lethal: { sticky: 4, frag: 3, claymore: 2 }, tactical: { smoke: 6, stim: 3, beacon: 1 }, streaks: ['rcxd', 'vest', 'pack', 'supply'],
      perk1: { sprinteur: 5, agile: 3, pilleur: 1 }, perk2: { resistance: 4, assassin: 1, visee: 1, arsenal: 3 }, perk3: { silence: 4, instinct: 4, demineur: 1 } }],
  lmg: [
    { name: 'Défense', lethal: { claymore: 5, frag: 3, sticky: 1 }, tactical: { smoke: 5, sensor: 4, stim: 1 }, streaks: ['supply', 'vest', 'heli', 'strike'],
      perk1: { agile: 4, pilleur: 2, traceur: 3, angle: 2 }, perk2: { resistance: 5, visee: 2, raccourci: 2 }, perk3: { rodeur: 4, demineur: 3, lynx: 1, instinct: 1 } }],
  sniper: [
    { name: 'Tireur', lethal: { claymore: 6, frag: 2, sticky: 1 }, tactical: { sensor: 4, smoke: 4, stim: 1 }, streaks: ['drone', 'strike', 'heli', 'lightning'],
      perk1: { agile: 3, traceur: 3, angle: 2, pilleur: 2 }, perk2: { visee: 4, assassin: 2, raccourci: 2, arsenal: 3 }, perk3: { lynx: 4, silence: 3, demineur: 2 } }],
};
// two of the three rewards suit the type, in the order of the list like the player's
function rewards(liked) {
  const l = [...liked]; while (l.length > PICKS - 1) l.splice(Math.random() * l.length | 0, 1);
  while (l.length < PICKS) { const id = one(CHOICES); if (!l.includes(id)) l.push(id); }
  return CHOICES.filter(id => l.includes(id));
}
export function botClass(primary) {
  const family = familyOf(ARSENAL[primary] || { cat: primary === 'sniper' ? 'sniper' : 'rifle' }), T = one(TYPES[family] || TYPES.rifle);
  const c = { name: T.name, primary, lethal: pick(T.lethal), tactical: pick(T.tactical), streaks: rewards(T.streaks), perk1: pick(T.perk1), perk2: pick(T.perk2), perk3: pick(T.perk3) };
  c.secondary = c.perk2 === 'arsenal' ? one(SECOND[family === 'sniper' ? 'smg' : 'rifle']) : one(SECOND.pistol);
  return c;
}
// What he starts a life with, as an inventory of src/grenades. On top of his class every bot keeps the flash his squad relies on to
// enter a room. No beacon where nobody comes back.
export function botKit(cls, mode) {
  const it = { flash: 1 }; if (!cls) return it;
  it[cls.lethal] = 1; it[ITEMS[cls.tactical].instead?.[mode] ? 'sensor' : cls.tactical] = 1;
  return Object.fromEntries(Object.entries(it).filter(([k]) => countFor(k, mode) > 0));
}
