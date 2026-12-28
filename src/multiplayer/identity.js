// Who a bot pretends to be: pseudonym, level and luck (its camouflage, bots/camos.js), drawn to go with how well it plays.
// A bot keeps its seat, the name of game/roster.js under which the menu sets it (hud/botsetup.js); what everybody reads is its pseudonym.
import { SKILLS } from '../bots/skill.js';
import { botCamo } from '../bots/camos.js';

const LEVELS = { easy: [1, 14], normal: [15, 34], veteran: [35, 50] };
const TAGS = {
  easy: ['PouletPanique', 'JeViseLeSol', 'MamieGaming', 'OuEstLaBombe', 'Tonton_Lag', 'Biscotte', 'PasLaTete', 'Stagiaire', 'ChaussetteSale', 'OupsGrenade', 'Tartiflette', 'JeRechargeEncore', 'PtitSuisse', 'MauvaisePioche', 'Croquette', 'ManetteCassee', 'DebutantFier', 'Moule_Frite', 'JaiPasVu', 'Doudou', 'PerduSurLaCarte', 'Knacki', 'LeVoisinDuDessous', 'Endive', 'CestQuiLui', 'Raclette', 'Papy_Clic', 'TropDeSensi', 'Pantoufle', 'Coquillette'],
  normal: ['Renard_Gris', 'Kev_Assaut', 'Mistral', 'LeBreton', 'Ragondin', 'Pixel_Rouge', 'Nono_Tactique', 'Marmotte', 'Baroudeur', 'Capitaine_Flan', 'Orage', 'Le_Facteur', 'Boussole', 'Grizzly', 'Radar', 'Sanglier', 'Milou_FPS', 'Kraken', 'Garde_Fou', 'Castor', 'Bourrasque', 'Polochon', 'Le_Plombier', 'Tornade', 'Ricochet', 'Balise', 'Commando_Chou', 'Mirador', 'Sirocco', 'Bison'],
  veteran: ['xX_Faucheuse_Xx', 'ZeroPitie', 'Spectre', 'UneBalleUnMort', 'Le_Dernier_Vu', 'Minuit', 'Vautour', 'SansRetour', 'Foudre_Noire', 'Le_Notaire', 'Cobra', 'Silence', 'Tarentule', 'Fossoyeur', 'Oeil_De_Lynx', 'Hors_De_Portee', 'NuitBlanche', 'Le_Chirurgien', 'Venin', 'Ombre', 'Carnage_Poli', 'Goule', 'Dix_Sur_Dix', 'Requiem', 'Obsidienne', 'Phantom_FR', 'La_Derniere_Heure', 'Hyene', 'TropTard', 'Glacial'],
};
export const LEVEL_IDS = Object.keys(LEVELS);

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
      const used = new Set([taken, ...[...all.values()].map(w => w.name)].map(low)), free = TAGS[skill].filter(n => !used.has(low(n)));
      let name = free.length ? pick(free) : ''; while (!name || used.has(low(name))) name = `${pick(TAGS[skill])}${10 + (rnd() * 990 | 0)}`;
      const [a, b] = LEVELS[skill], luck = [rnd(), rnd()], who = { seat, skill, name, level: a + (rnd() * (b - a + 1) | 0), luck, camo: botCamo(SKILLS[skill].camos, ...luck) };
      all.set(k, who); return who;
    },
    /** somebody else sits there */
    renew(seat) { rolls.delete(seat); for (const s of LEVEL_IDS) all.delete(key(seat, s)); },
    save: () => ({ all: [...all.values()], rolls: [...rolls] }),
    load(s) { for (const w of s.all) all.set(key(w.seat, w.skill), w); for (const [k, v] of s.rolls) rolls.set(k, v); },
  };
}
