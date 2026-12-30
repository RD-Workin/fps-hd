// Perks (« atouts ») of the classes: one per group, three in all. Names, texts, icons, levels and numbers: the only list, read by
// the classes, the career and the rules below. See docs/decisions/perks.md.
// ctx.perks = { has(actor, id), of(actor), hidden(actor): kept off the maps of his opponents, traced(actor, by): marked for the side of `by`, the player's if left out }
// The player has those of the class of this life, outside the modes that give the weapons; a bot those of his own (bots/classes.js).
// BOT_: what an effect on the hands of the player becomes for a bot, who has no crosshair
import { foes, friends } from '../core/teams.js';

export const PERK = {
  MAG: 1.2, LOOT: 2,                    // pilleur: rounds in a magazine, spare ammo taken from the dead
  STAMINA: 2, REST: 1.5,                // sprinteur: sprint duration, speed of the recovery
  RELOAD: 0.65, DRAW: 0.6,              // agile: share of the time kept
  TRACE: 5,                             // traceur: s on the map
  BLAST: 0.45, FLASH: 0.4,              // resistance: share of the damage and of the dazzle kept
  AIM: 1.5, BOT_AIM: 0.8,               // visee: aiming speed; bots: time to be on the target
  CHEAPER: 1,                           // raccourci: kills less for each reward
  STEPS: 0.25,                          // silence: loudness of the steps kept
  HIP: 0.65, NIMBLE: 1.5, BOT_HIP: 1.15, // instinct: spread kept from the hip, back from a sprint; bots: accuracy on the move under 10 m
  FUSE: 1, STRAFE: 1.25,                // rodeur: s more before a Claymore goes off; bots: speed of the side steps
  SPOT: 35, EARS: 1.8, BOT_EARS: 1.4,   // demineur: m, loudness of the opponents' steps; bots: distance they hear them from
  NAMES: 130, BOT_VIEW: 1.3,            // lynx: m; bots: how far they see
};
const svg = d => `<svg class="nv-perk" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`, F = 'fill="currentColor" stroke="none"';
// level: of the player, 1 = from the start. The first of a group stands in for a locked one
export const PERKS = [
  { id: 'pilleur', slot: 'perk1', level: 1, name: 'Pilleur', text: '20 % de balles en plus dans chaque chargeur, et deux fois plus de munitions sur les adversaires tombés.',
    icon: svg('<path d="M3.5 20V9L5.5 5.5 7.5 9v11zM10 20V9l2-3.5L14 9v11zM16.5 20V9l2-3.5 2 3.5v11z"/><path d="M3.5 16.5h4M10 16.5h4M16.5 16.5h4M2 23h20"/>') },
  { id: 'sprinteur', slot: 'perk1', level: 1, name: 'Sprinteur', text: 'Vous sprintez deux fois plus longtemps et reprenez votre souffle plus vite.',
    icon: svg(`<circle cx="15" cy="4" r="2.2" ${F}/><path d="M7 9l4-2 3 2-2 5 3.5 3-1 5M12 14l-3 3.5H4.5M14 9l2 2.5h3.5"/><path d="M2 6h3M1 12h4" stroke-width="1.2"/>`) },
  { id: 'agile', slot: 'perk1', level: 3, name: 'Mains agiles', text: 'Vous rechargez un tiers plus vite et changez d\'arme presque deux fois plus vite.',
    icon: svg('<path d="M8 3h6c0 6-.5 10-3 15l-5.5-2C7.5 11 8 8 8 3z"/><path d="M17 6a9 9 0 0 1 1 12M18 18l-3.2-.6M18 18l1.8-2.8"/>') },
  { id: 'traceur', slot: 'perk1', level: 11, name: 'Traceur', text: 'Un adversaire que vous blessez reste 5 s sur la carte de toute votre équipe.',
    icon: svg(`<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4" ${F}/>`) },
  { id: 'angle', slot: 'perk1', level: 19, name: 'Angle mort', text: 'L\'hélicoptère, la meute de zombies et les RC-XD des bots ennemis ne vous prennent plus pour cible.',
    icon: svg('<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 20.5 20 3.5" stroke-width="2.2"/>') },

  { id: 'assassin', slot: 'perk2', level: 1, name: 'Assassin', text: 'Invisible pour le drone, le détecteur et le Traceur ennemis. Tirer sans silencieux vous montre quand même.',
    icon: svg(`<path d="M4 21c0-10 3-18 8-18s8 8 8 18c-2.5-1.5-5-2-8-2s-5.5.5-8 2z"/><path d="M8 12.5c1.2-1.5 6.8-1.5 8 0-1 2.5-7 2.5-8 0z" ${F}/>`) },
  { id: 'resistance', slot: 'perk2', level: 1, name: 'Résistance', text: 'Les explosions vous font moitié moins de dégâts et les flashs vous aveuglent beaucoup moins.',
    icon: svg(`<path d="M12 2.5 4 5.5V12c0 5 3.5 8 8 9.5 4.5-1.5 8-4.5 8-9.5V5.5z"/><path d="M12 7l1.3 3 3.2-.8-1.9 2.7 2.4 2.2-3.3.2L12 17.5l-1.7-3.2-3.3-.2 2.4-2.2-1.9-2.7 3.2.8z" ${F}/>`) },
  { id: 'visee', slot: 'perk2', level: 5, name: 'Visée éclair', text: 'Vous épaulez votre arme une fois et demie plus vite.',
    icon: svg(`<circle cx="13" cy="12" r="6.5"/><path d="M13 3v5M13 16v5M22 12h-5M9 12h.5M2 9h3M1 12h3.5M2 15h3"/><circle cx="13" cy="12" r="1.2" ${F}/>`) },
  { id: 'raccourci', slot: 'perk2', level: 9, name: 'Raccourci', text: 'Chaque série demande une élimination de moins. La nuke ne change pas.',
    icon: svg('<path d="M4 20h4v-4h4v-4h4V8h4"/><path d="M5 11 13 3M13 3H8.5M13 3v4.5"/>') },
  { id: 'arsenal', slot: 'perk2', level: 21, name: 'Double arsenal', text: 'Une deuxième arme principale à la place du pistolet, avec ses propres accessoires.',
    icon: svg('<path d="M2 8h15l5-1.5M4 8v4h3l1-2h7V8M2 17h15l5-1.5M4 17v4h3l1-2h7v-2"/>') },

  { id: 'silence', slot: 'perk3', level: 1, name: 'Silence de mort', text: 'Vos pas ne s\'entendent presque plus : les bots ne vous repèrent plus quand vous courez dans leur dos.',
    icon: svg('<path d="M7 3h6v8l6 3.5c1.5 1 1.5 4.5 0 4.5H7z"/><path d="M7 15.5h6M3 22 21 2" stroke-width="1.8"/>') },
  { id: 'instinct', slot: 'perk3', level: 1, name: 'Tir instinctif', text: 'Vos tirs sans viser sont un tiers plus groupés, et vous tirez plus tôt après un sprint.',
    icon: svg(`<path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path d="M8.5 8.5 6 6M15.5 8.5 18 6M8.5 15.5 6 18M15.5 15.5 18 18"/><circle cx="12" cy="12" r="2" ${F}/>`) },
  { id: 'rodeur', slot: 'perk3', level: 7, name: 'Rôdeur', text: 'Viser ne vous ralentit plus, et une Claymore vous laisse une seconde de plus pour vous écarter.',
    icon: svg('<path d="M3 20c3-1 4-4 7-4s4 3 7 3 3-1 4-2"/><path d="M12 12V4M12 4 8.5 7.5M12 4l3.5 3.5M5 11l-2 2 2 2M19 11l2 2-2 2"/>') },
  { id: 'demineur', slot: 'perk3', level: 13, name: 'Démineur', text: 'Les Claymores, détecteurs et balises ennemis se voient à travers les murs jusqu\'à 35 m, et vous entendez mieux les pas adverses.',
    icon: svg(`<path d="M12 6v11M4 21a8 4 0 0 1 16 0z"/><path d="M8.5 9a5 5 0 0 1 0-6M15.5 9a5 5 0 0 0 0-6"/><circle cx="12" cy="6" r="1.6" ${F}/>`) },
  { id: 'lynx', slot: 'perk3', level: 16, name: 'Œil de lynx', text: 'Le nom et la distance d\'un adversaire en vue s\'affichent quand vous regardez vers lui, jusqu\'à 130 m. L\'Assassin y échappe.',
    icon: svg(`<path d="M3 4l4 4M21 4l-4 4M3 4v7c0 6 4 9.5 9 9.5s9-3.5 9-9.5V4"/><path d="M7 13l3.5 1.5M17 13l-3.5 1.5" stroke-width="2.2"/><path d="M10.5 17.5h3L12 19z" ${F}/>`) },
];
export const PERK_OF = Object.fromEntries(PERKS.map(p => [p.id, p]));
export const PERK_SLOTS = { perk1: 'Atout 1', perk2: 'Atout 2', perk3: 'Atout 3' };
export const perksIn = slot => PERKS.filter(p => p.slot === slot);
export const perkLevel = id => PERK_OF[id]?.level || 1;
export const openPerk = (id, level) => (perkLevel(id) <= level ? id : perksIn(PERK_OF[id].slot)[0].id);
export const perksBetween = (from, to) => PERKS.filter(p => p.level > from && p.level <= to).sort((a, b) => a.level - b.level);
export const perksOf = cls => Object.keys(PERK_SLOTS).map(s => cls?.[s]).filter(Boolean);

// weapon definition (attachments included, weapon/attachments.js) in the hands of somebody with these perks. has: id -> bool
export function withPerks(def, has) {
  if (def.melee || !['pilleur', 'agile', 'visee', 'instinct'].some(has)) return def;
  const d = { ...def, feel: { ...def.feel } };
  if (has('pilleur')) { d.magSize = Math.ceil(def.magSize * PERK.MAG); d.loot = def.loot * PERK.LOOT; }
  if (has('agile')) {
    d.reloadTac = def.reloadTac * PERK.RELOAD; d.reloadEmpty = def.reloadEmpty * PERK.RELOAD; d.feel.draw = (def.feel?.draw ?? 0.55) * PERK.DRAW;
    if (def.shell) d.shell = { ...def.shell, start: def.shell.start * PERK.RELOAD, per: def.shell.per * PERK.RELOAD, end: def.shell.end * PERK.RELOAD };
  }
  if (has('visee')) d.feel.ads = (def.feel?.ads || (def.scope ? 12 : 16)) * PERK.AIM;
  if (has('instinct')) { d.steady = PERK.HIP; d.nimble = (def.nimble || 1) * PERK.NIMBLE; }
  return d;
}

const EXPLOSIVE = ['frag', 'sticky', 'claymore', 'rcxd', 'strike', 'lightning'];

export function createPerks(ctx) {
  let marks = new WeakMap(); // opponent wounded by a Traceur -> {until, owner}
  const NONE = [];
  function of(a) {
    if (!a || a.owner || a.isZombie || ctx.game?.weaponFor) return NONE; // the weapons are given by the mode: no class
    return perksOf(a.isPlayer ? ctx.weapon?.loadout?.active : a.cls);
  }
  const has = (a, id) => of(a).includes(id), hidden = a => has(a, 'assassin');
  ctx.events.on('round:start', () => { marks = new WeakMap(); });
  ctx.events.on('damage:dealt', ({ attacker, target }) => { if (foes(attacker, target) && has(attacker, 'traceur') && !hidden(target)) marks.set(target, { until: ctx.time + PERK.TRACE, owner: attacker }); });
  ctx.events.on('actor:killed', ({ victim }) => marks.delete(victim));
  return {
    of, has, hidden,
    // share of the damage kept
    armor: (a, weapon) => (EXPLOSIVE.includes(weapon) && has(a, 'resistance') ? PERK.BLAST : 1),
    traced(a, by = ctx.player) { const m = marks.get(a); return !!m && m.until > ctx.time && (m.owner === by || friends(m.owner, by)); },
  };
}
