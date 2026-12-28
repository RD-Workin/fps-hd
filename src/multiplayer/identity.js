// Who a bot pretends to be: pseudonym, level and luck (its camouflage, bots/camos.js), drawn to go with how well it plays.
// A bot keeps its seat, the name of game/roster.js under which the menu sets it (hud/botsetup.js); what everybody reads is its pseudonym.
import { SKILLS } from '../bots/skill.js';
import { botCamo } from '../bots/camos.js';
import { pseudonym } from './pseudonyms.js';

const LEVELS = { easy: [1, 14], normal: [15, 34], veteran: [35, 50] };
const LEVEL_IDS = Object.keys(LEVELS);

export function createIdentities(rnd = Math.random) {
  const all = new Map(), rolls = new Map(), key = (seat, skill) => `${skill}/${seat}`; // rolls: level of play drawn for a bot left to chance
  const pick = a => a[rnd() * a.length | 0];
  return {
    /** level of play for good: 'rand' is drawn once and kept until renew() */
    skill(seat, lv) { if (LEVELS[lv]) return lv; if (!rolls.has(seat)) rolls.set(seat, pick(LEVEL_IDS)); return rolls.get(seat); },
    /** { seat, skill, name, level, luck, camo }. taken: a name nobody else may have (the player's) */
    of(seat, lv, taken = '') {
      const skill = this.skill(seat, lv), k = key(seat, skill), had = all.get(k), low = s => s.toLocaleLowerCase('fr');
      if (had && low(had.name) !== low(taken)) return had;
      const used = new Set([taken, ...[...all.values()].map(w => w.name)].map(low)), name = pseudonym(skill, n => used.has(low(n)), rnd);
      const [a, b] = LEVELS[skill], luck = [rnd(), rnd()], who = { seat, skill, name, level: a + (rnd() * (b - a + 1) | 0), luck, camo: botCamo(SKILLS[skill].camos, ...luck) };
      all.set(k, who); return who;
    },
    /** somebody else sits there */
    renew(seat) { rolls.delete(seat); for (const s of LEVEL_IDS) all.delete(key(seat, s)); },
    save: () => ({ all: [...all.values()], rolls: [...rolls] }),
    load(s) { for (const w of s.all) all.set(key(w.seat, w.skill), w); for (const [k, v] of s.rolls) rolls.set(k, v); },
  };
}
