// Equipment of the classes: one lethal + one tactical item each (weapon/loadout.js). Counts, names, icons and rules live
// here; throwing and placing in src/grenades, what lies on the ground in src/gear/placed.js. See docs/decisions/classes.md.
// n: how many per life, by mode when it differs (sd: one life per round, zombie: per wave)
// instead: what replaces it in a mode where it would be of no use
export const ITEMS = {
  frag: { slot: 'lethal', name: 'Grenade', label: 'GRENADE', n: 2, sd: 1, zombie: 3,
    text: 'Explose 2,6 s après le lancer. Rebondit et roule : idéale pour déloger quelqu\'un derrière un mur.' },
  sticky: { slot: 'lethal', name: 'Grenade collante', label: 'COLLANTE', n: 1, zombie: 3,
    text: 'Se colle à ce qu\'elle touche, adversaire compris, et explose 2 s après le lancer.' },
  claymore: { slot: 'lethal', name: 'Claymore', label: 'CLAYMORE', n: 2, sd: 1, zombie: 3, placed: true,
    text: 'Mine posée au sol. Explose devant elle dès qu\'un adversaire coupe ses faisceaux. Un tir la détruit. Deux posées au plus.' },
  knife: { slot: 'lethal', name: 'Couteau de lancer', label: 'COUTEAU', n: 1,
    text: 'Tue en un coup, sans bruit d\'explosion. Reste planté où il tombe : marchez dessus pour le reprendre.' },
  smoke: { slot: 'tactical', name: 'Fumigène', label: 'FUMIGÈNE', n: 2, sd: 1,
    text: 'Un nuage qui cache la vue pendant 18 s, aux bots aussi.' },
  flash: { slot: 'tactical', name: 'Flash', label: 'FLASH', n: 2,
    text: 'Aveugle et assourdit ceux qui la regardent, vous compris.' },
  sensor: { slot: 'tactical', name: 'Détecteur', label: 'DÉTECTEUR', n: 1, placed: true,
    text: 'Boîtier posé au sol. Montre sur la carte, à toute l\'équipe, les adversaires à moins de 14 m pendant 60 s. Un tir le détruit.' },
  stim: { slot: 'tactical', name: 'Seringue', label: 'SERINGUE', n: 2, sd: 1, use: true,
    text: 'Rend toute la santé en une seconde, même en plein combat.' },
  beacon: { slot: 'tactical', name: 'Balise tactique', label: 'BALISE', n: 1, instead: { sd: 'flash', zombie: 'flash' },
    text: 'Posée au sol, elle vous fait réapparaître à cet endroit après votre prochaine mort. Un tir la détruit. Remplacée par des flashs en Recherche & Destruction et en Zombies, où l\'on ne réapparaît pas.' },
};
export const LETHALS = Object.keys(ITEMS).filter(k => ITEMS[k].slot === 'lethal');
export const TACTICALS = Object.keys(ITEMS).filter(k => ITEMS[k].slot === 'tactical');
export const countFor = (id, mode) => ITEMS[id]?.[mode] ?? ITEMS[id]?.n ?? 0;

// what a class starts a life with, as an inventory of src/grenades
export const kitOf = (cls, mode) => Object.fromEntries([cls.lethal, cls.tactical].map(k => ITEMS[k].instead?.[mode] || k).map(k => [k, countFor(k, mode)]));

// Bots: drawn at random at each life, a bit like the weapons of bots/arms.js. Every bot keeps the flash its squad relies on to
// enter a room; half of them the smoke, the others something of their own. One in four has no lethal item.
export function botKit(mode, rnd = Math.random) {
  const l = rnd(), it = { flash: 1 };
  if (l < 0.3) it.frag = 1; else if (l < 0.5) it.sticky = 1; else if (l < 0.75) it.claymore = 1;
  const t = rnd(); it[t < 0.55 ? 'smoke' : t < 0.75 ? 'stim' : t < 0.88 || ITEMS.beacon.instead[mode] ? 'sensor' : 'beacon'] = 1;
  return it;
}

// 18x24, currentColor: inventory widget, menus, killfeed
const svg = body => `<svg class="nv-ico" viewBox="0 0 18 24" aria-hidden="true">${body}</svg>`;
const CAN = '<rect x="6" y="3" width="6" height="4" rx="1" fill="currentColor"/><path d="M12 4h3v9" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="5" cy="2.6" r="2" stroke="currentColor" stroke-width="1.2" fill="none"/>';
export const ITEM_ICONS = {
  frag: svg('<ellipse cx="8.5" cy="15" rx="6.5" ry="7.6" fill="currentColor"/><rect x="5.8" y="4" width="5.4" height="4.5" rx="1" fill="currentColor"/><path d="M11 4.6h3.6l1.6 8" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M2.4 13h12.2M2.4 17h12.2M8.5 8v14" stroke="rgba(0,0,0,.4)" stroke-width="1.1"/>'),
  sticky: svg('<circle cx="9" cy="14" r="7" fill="currentColor"/><path d="M9 4v3M2 7l2 2M16 7l-2 2M1 20l2.4-1.6M17 20l-2.4-1.6" stroke="currentColor" stroke-width="2"/><circle cx="9" cy="14" r="2.6" fill="rgba(0,0,0,.5)"/>'),
  claymore: svg('<path d="M1.5 8c4-2.6 11-2.6 15 0v9c-4-2.4-11-2.4-15 0z" fill="currentColor"/><path d="M4 16.500l-2 5M14 16.500l2 5M6 16l1 5.500M12 16l-1 5.5" stroke="currentColor" stroke-width="1.5"/><path d="M6 6L2 1M12 6l4-5" stroke="currentColor" stroke-width="1" stroke-dasharray="1.6 1.2"/>'),
  knife: svg('<path d="M9 1c2.6 3 3 7 2.4 12H6.6C6 8 6.6 4 9 1z" fill="currentColor"/><rect x="7.4" y="13.6" width="3.2" height="6" fill="currentColor"/><circle cx="9" cy="21.4" r="1.9" stroke="currentColor" stroke-width="1.3" fill="none"/>'),
  beacon: svg('<path d="M4 16h10l1.5 4.5H2.5z" fill="currentColor"/><path d="M4 21.5l-2 2M14 21.5l2 2M9 15V9" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="7.5" r="1.9" fill="currentColor"/><path d="M5.2 3.7a5.4 5.4 0 0 0 0 7.6M12.8 3.7a5.4 5.4 0 0 1 0 7.6M2.6 1.2a9 9 0 0 0 0 12.6M15.4 1.2a9 9 0 0 1 0 12.6" stroke="currentColor" stroke-width="1.2" fill="none"/>'),
  smoke: svg(`<rect x="3" y="7" width="12" height="16" rx="2" fill="currentColor"/><rect x="3" y="11" width="12" height="2.4" fill="rgba(0,0,0,.45)"/>${CAN}`),
  flash: svg(`<rect x="3.5" y="7" width="11" height="16" rx="1.6" fill="currentColor"/><path d="M3.5 11h11M3.5 15h11M3.5 19h11" stroke="rgba(0,0,0,.5)" stroke-width="1.3"/>${CAN}`),
  sensor: svg('<rect x="4" y="13" width="10" height="9" rx="1.6" fill="currentColor"/><circle cx="9" cy="17.5" r="2" fill="rgba(0,0,0,.5)"/><path d="M5.5 10a5 5 0 0 1 7 0M2.8 7a9 9 0 0 1 12.4 0" stroke="currentColor" stroke-width="1.7" fill="none"/>'),
  stim: svg('<path d="M6 7h6v11H6z" fill="currentColor"/><path d="M9 18v5M9 7V2M5.5 2h7M4.5 7h9" stroke="currentColor" stroke-width="1.7"/><path d="M6 11h3M6 14h3" stroke="rgba(0,0,0,.5)" stroke-width="1.2"/>'),
};
