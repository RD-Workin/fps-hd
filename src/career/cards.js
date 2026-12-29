// Calling cards: a funny drawing shown with the name of its owner, each one won with a challenge. Pure data and the choice of the bots;
// the drawings are in hud/cards/, the saving in career/index.js, the page in hud/career.js. See docs/decisions/cards.md.
// A challenge is read in what the profile already counts (modes, weapons, camouflages, level), so what was done before counts too,
// except the feats (`feats` of the profile), counted since the cards exist.
import { WEAPONS } from '../weapon/index.js';
import { SKILLS } from '../bots/skill.js';
import { MAPS } from '../world/maps/index.js';
import { levelOf } from './levels.js';

const totals = key => (p, t) => t[key];
const mode = (m, key = 'matches') => p => p.modes[m]?.[key] || 0;
const feat = key => p => p.feats?.[key] || 0;
const with_ = id => p => p.weapons[id]?.kills || 0;
const kind = test => p => Object.entries(p.weapons).reduce((n, [w, c]) => n + (WEAPONS[w] && test(WEAPONS[w]) ? c.kills : 0), 0);
const cat = k => kind(w => w.cat === k && !w.pellets);
const camo = id => p => Object.values(p.camos).filter(c => c.won.includes(id)).length;
const level = p => levelOf(p.xp).level;

// [id = its drawing, name, rare 0..3 (what the bots wear: the higher, the better they play; 4: never on a bot), challenge, how many, value(profile, totals)]
const GROUPS = {
  'Pour commencer': [
    ['recrue', 'Première recrue', 0, 'Offerte à tous', 0, () => 0],
    ['bain', 'Opération Baignoire', 0, 'Offerte à tous', 0, () => 0],
  ],
  Combat: [
    ['casque', 'Tête en l\'air', 0, '25 tirs à la tête mortels', 25, totals('hs')],
    ['citrouille', 'Soupe de citrouille', 1, '150 tirs à la tête mortels', 150, totals('hs')],
    ['faucheuse', 'Faucheuse à mi-temps', 1, '500 éliminations', 500, totals('kills')],
    ['employe', 'Employé du mois', 2, '2 000 éliminations', 2000, totals('kills')],
    ['piment', 'Chaud devant', 1, '10 éliminations d\'affilée sans mourir', 10, totals('streak')],
    ['champignon', 'Coucher de soleil', 3, '25 éliminations d\'affilée sans mourir', 25, totals('streak')],
    ['pizza', 'Je l\'avais entamé', 0, '20 assistances', 20, totals('assists')],
    ['colis', 'Livraison express', 1, '50 objectifs : bombe, drapeau, zone ou antenne', 50, totals('obj')],
    ['coq', 'Coq en or', 1, '25 parties gagnées', 25, totals('wins')],
    ['neufvies', 'Neuf vies', 2, 'Gagner sans mourir, avec 3 éliminations', 1, totals('clean')],
    ['fantome', 'Abonné au retour', 0, 'Mourir 100 fois', 100, totals('deaths')],
    ['mannequin', 'Crash-test', 1, 'Mourir 500 fois', 500, totals('deaths')],
    ['noisette', 'Casse-noisette', 2, '500 tirs à la tête mortels', 500, totals('hs')],
    ['flamant', 'La Faucheuse en congés', 3, '5 000 éliminations', 5000, totals('kills')],
    ['punch', 'Compteur explosé', 2, '100 000 points de dégâts infligés', 100000, totals('damage')],
    ['savon', 'Insaisissable', 3, '10 parties gagnées sans mourir, avec 3 éliminations', 10, totals('clean')],
    ['etagere', 'Une étagère de plus', 2, '100 parties gagnées', 100, totals('wins')],
    ['reveil', 'Encore cinq minutes', 1, '10 heures de jeu en partie', 10, (p, t) => Math.floor(t.time / 3600)],
  ],
  'Coups d\'éclat': [
    ['boomerang', 'Erreur de calcul', 0, 'S\'éliminer soi-même', 1, feat('self')],
    ['elephant', 'Rancunier', 1, '25 vengeances : éliminer celui qui vient de vous avoir', 25, feat('revenge')],
    ['tombe', 'Dernier mot', 1, '3 éliminations après votre mort', 3, feat('ghost')],
    ['grenouille', 'Grenouille para', 1, '15 éliminations en plein saut', 15, feat('jump')],
    ['mouche', 'Chasse aux mouches', 2, 'Abattre 3 hélicoptères', 3, feat('heli')],
    ['bowling', 'Strike', 1, '5 triplés : 3 éliminations à moins de 4 s l\'une de l\'autre', 5, feat('triple')],
    ['artifice', 'Bouquet final', 3, '5 éliminations, chacune à moins de 4 s de la précédente', 1, feat('penta')],
    ['pile', 'Batterie faible', 1, '10 éliminations avec 20 points de vie ou moins', 10, feat('low')],
    ['cartepostale', 'Bisous de loin', 2, '5 éliminations par balle à 70 m ou plus', 5, feat('far')],
    ['ninja', 'Ninja en chaussettes', 2, '10 éliminations au couteau dans le dos', 10, p => p.weapons.knife?.back || 0],
    ['tirelire', 'La dernière, promis', 1, '10 éliminations avec la dernière balle du chargeur', 10, feat('last')],
    ['nain', 'Nain de jardin', 0, '25 éliminations accroupi', 25, feat('crouch')],
    ['fourriere', 'Stationnement gênant', 1, 'Détruire 5 RC-XD ennemis', 5, feat('rcxd')],
  ],
  Modes: [
    ['fils', 'Rouge ou bleu ?', 0, '3 parties finies en Recherche & Destruction', 3, mode('sd')],
    ['manchots', 'Esprit d\'équipe', 0, '3 parties finies en Match à mort par équipe', 3, mode('tdm')],
    ['mouette', 'À moi !', 0, '3 parties finies en Domination', 3, mode('dom')],
    ['lessive', 'Jour de lessive', 0, '3 parties finies en Capture du drapeau', 3, mode('ctf')],
    ['reseau', 'Plus de réseau', 0, '3 parties finies en Escouade', 3, mode('esc')],
    ['loup', 'Loup vraiment solitaire', 0, '3 parties finies en Mêlée générale', 3, mode('ffa')],
    ['pieuvre', 'Huit bras, douze armes', 1, 'Gagner une Course aux armes', 1, mode('gun', 'wins')],
    ['patient', 'Patient zéro', 0, '3 parties finies en Infecté', 3, mode('inf')],
    ['mainverte', 'Main verte', 1, 'Atteindre la vague 10 en Zombies', 10, mode('zombie', 'wave')],
    ['cervelle', 'Plat du jour', 3, 'Atteindre la vague 20 en Zombies', 20, mode('zombie', 'wave')],
    ['tondeuse', 'Tondre la pelouse', 2, '1 000 zombies éliminés', 1000, mode('zombie', 'kills')],
    ['glacon', 'Sang-froid', 1, 'Désamorcer 10 bombes', 10, feat('defuse')],
    ['raton', 'Pas vu, pas pris', 1, 'Capturer 10 drapeaux', 10, feat('flag')],
    ['castor', 'Bois, métal, même combat', 1, 'Détruire 10 antennes en Escouade', 10, feat('relay')],
    ['vendu', 'Agent immobilier', 2, 'Gagner 15 parties en Domination', 15, mode('dom', 'wins')],
    ['crabe', 'Roi du bac à sable', 2, 'Gagner 10 Mêlées générales', 10, mode('ffa', 'wins')],
    ['dressing', 'Rien à me mettre', 2, 'Gagner 10 Courses aux armes', 10, mode('gun', 'wins')],
    ['yaourt', 'Dernier yaourt du frigo', 2, 'Gagner 10 parties en Infecté', 10, mode('inf', 'wins')],
    ['touriste', 'Tour-opérateur', 1, 'Gagner une partie sur chacune des 4 cartes du jeu', MAPS.length, p => MAPS.filter(m => p.feats?.['map_' + m.id]).length],
  ],
  Armes: [
    ['arrosage', 'Arrosage automatique', 1, '100 éliminations à l\'arme lourde', 100, cat('heavy')],
    ['hamster', 'Cadence infernale', 1, '100 éliminations au pistolet-mitrailleur', 100, cat('smg')],
    ['camping', 'Camping cinq étoiles', 1, '100 éliminations à l\'arme de précision', 100, cat('sniper')],
    ['porte', 'Porte-à-porte', 1, '50 éliminations au fusil à pompe', 50, kind(w => !!w.pellets)],
    ['bananes', 'Duel à midi', 1, '50 éliminations au pistolet', 50, cat('pistol')],
    ['tartine', 'Couteau à beurre', 1, '25 éliminations au couteau', 25, with_('knife')],
    ['patate', 'Patate chaude', 0, '10 éliminations à la grenade', 10, with_('frag')],
    ['colle', 'Relation toxique', 1, '10 éliminations à la grenade collante', 10, with_('sticky')],
    ['paillasson', 'Bienvenue', 1, '10 éliminations à la Claymore', 10, with_('claymore')],
    ['averse', 'Averse localisée', 1, '10 éliminations à la frappe de mortier', 10, with_('strike')],
    ['bolide', 'Permis sans points', 1, '5 éliminations au RC-XD', 5, with_('rcxd')],
    ['suisse', 'Tire-bouchon compris', 2, '500 éliminations au fusil d\'assaut', 500, cat('rifle')],
    ['flechettes', 'Soirée fléchettes', 1, '15 éliminations au couteau de lancer', 15, with_('throwknife')],
    ['foudre', 'Coup de foudre', 2, '10 éliminations au Foudroiement', 10, with_('lightning')],
    ['promenade', 'Promenade du soir', 2, '10 éliminations avec la meute de zombies', 10, with_('pack')],
  ],
  Prestige: [
    ['nuke', 'On ne se retourne pas', 4, 'Faire exploser une nuke', 1, feat('nuke')],
    ['moustache', 'Moustache réglementaire', 2, 'Atteindre le niveau 25', 25, level],
    ['statue', 'Légende, paraît-il', 3, 'Atteindre le niveau 50', 50, level],
    ['toilettes', 'Goût de luxe', 2, 'Le camouflage Or sur une arme', 1, camo('or')],
    ['caillou', 'Un caillou distingué', 3, 'Le camouflage Diamant sur une arme', 1, camo('diamant')],
    ['nova', 'Chat-lune', 3, 'Le camouflage Nova', 1, camo('nova')],
    ['poule', 'Poule aux œufs d\'or', 3, 'Le camouflage Or sur 5 armes', 5, camo('or')],
    ['philatelie', 'Philatéliste', 3, '50 cartes de visite gagnées', 50, p => p.cards.won.length],
  ],
};
export const CARDS = Object.entries(GROUPS).flatMap(([group, list]) => list.map(([id, name, rare, text, need, value]) => ({ id, name, rare, text, need, value, group })));
export const CARD_GROUPS = Object.keys(GROUPS), FIRST_CARD = CARDS[0].id;
const byId = Object.fromEntries(CARDS.map(k => [k.id, k]));
export const cardById = id => byId[id] || null;

// records what the profile has just deserved, for good, and returns it
export function claimCards(p, t) {
  const out = CARDS.filter(k => !p.cards.won.includes(k.id) && k.value(p, t) >= k.need);
  p.cards.won.push(...out.map(k => k.id)); return out;
}

// ---------------------------------------------------------------- bots
const CHANCES = { easy: [0.85, 0.15, 0, 0], normal: [0.45, 0.42, 0.12, 0.01], veteran: [0.1, 0.35, 0.35, 0.2] }; // by rarity
const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return (h ^ (h >>> 16)) >>> 0; };
// card of a bot, from its name and its level ('easy' | 'normal' | 'veteran'): the same from the lobby to the match
export function botCard(name, skill = 'normal') {
  const h = hash(`${skill}/${name}`), chances = CHANCES[skill] || CHANCES.normal; let luck = (h % 1000) / 1000, k = 0;
  while (k < 3 && luck >= chances[k]) luck -= chances[k++];
  const list = CARDS.filter(o => o.rare === k); return list[Math.floor(h / 1000) % list.length].id;
}
// card worn by an actor: the one of the profile, the one put on the bot (bot.card), else the one its name and level give
export function cardFor(ctx, a) {
  if (!a) return null; if (a.isPlayer) return ctx.career?.card || FIRST_CARD;
  return byId[a.card] ? a.card : botCard(a.name || '', Object.keys(SKILLS).find(k => SKILLS[k] === a.skill));
}
