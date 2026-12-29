// Kill streak rewards, one line each: price (kills in a row), texts and icon. The rules of each are in its own file
// (game/<id>.js, see game/streaks.js). Read by the HUD, the « Classes » page, the kill feed, the killcam and the career.
const svg = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const S = 'fill="currentColor" stroke="none"';
export const REWARDS = [
  { id: 'drone', kills: 3, label: 'DRONE', name: 'Drone', text: 'Montre tous les ennemis sur la carte pendant 15 s, à vous et à votre équipe.',
    icon: svg('<path d="M9 10h6v4H9zM9 10 5.5 7M15 10l3.5-3M9 14l-3.5 3M15 14l3.5 3"/><path d="M2.5 7h6M15.5 7h6M2.5 17h6M15.5 17h6"/>') },
  { id: 'rcxd', kills: 4, label: 'RC-XD', name: 'RC-XD', text: 'Voiture piégée que vous conduisez pendant 25 s. Tirez pour la faire exploser. Une balle suffit à la détruire.',
    icon: svg('<path d="M3 14l2.5-5h9l3 3.5H21V16H3z"/><circle cx="7" cy="17" r="2.4"/><circle cx="17" cy="17" r="2.4"/><path d="M6 9V3"/>') },
  { id: 'supply', kills: 5, label: 'CAISSE', name: 'Caisse de ravitaillement', short: 'Caisse', text: 'Munitions et équipement au complet, et soin tant que vous restez à côté. Sert aussi à votre équipe.',
    icon: svg('<path d="M3 8h18v11H3zM3 8l2-3h14l2 3M12 10.5v6M9 13.5h6"/>') },
  { id: 'vest', kills: 6, label: 'VESTE', name: 'Veste balistique', short: 'Veste', text: '100 points de bouclier en plus de votre vie, jusqu\'à ce qu\'ils soient usés ou que vous mouriez.',
    icon: svg('<path d="M7 3 4 5v6l2 2v8h12v-8l2-2V5l-3-2c-.5 2.5-2 4-5 4S7.5 5.5 7 3z"/><path d="M9 12h6M9 16h6"/>') },
  { id: 'strike', kills: 7, label: 'FRAPPE', name: 'Frappe de mortier', short: 'Mortier', text: 'Six obus sur la cible choisie sur la carte. Un toit ou un mur en protège.',
    icon: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>') },
  { id: 'lightning', kills: 9, label: 'FOUDRE', name: 'Foudroiement', text: 'Trois cibles à choisir sur la carte : trois avions les bombardent presque en même temps.',
    icon: svg(`<path d="M13.5 2 5 13.5h5.5L9 22l9.5-12.5H13z" ${S}/>`) },
  { id: 'pack', kills: 10, label: 'MEUTE', name: 'Meute de zombies', short: 'Meute', text: 'Dix zombies sortent de terre et traquent vos ennemis pendant 35 s, jusque dans les étages.',
    icon: svg(`<path d="M7 21v-5l-3-3 1-1.5 3 1.5V5a1 1 0 0 1 2 0v5h.5V3.5a1 1 0 0 1 2 0V10h.5V4.5a1 1 0 0 1 2 0V11h.5V7a1 1 0 0 1 2 0v8l-2 3v3z" ${S}/>`) },
  { id: 'heli', kills: 12, label: 'HÉLICO', name: 'Hélicoptère de combat', short: 'Hélicoptère', text: 'Survole la ville pendant 40 s et tire sur tous les ennemis à découvert. Ils peuvent l\'abattre.',
    icon: svg('<path d="M3 5h16M11 5v3M6 9h7c3 0 5 2.5 5 5H9c-2 0-3-2-3-5zM6 10.5H1.5M1.5 8v5M8 18h11M10.5 14v4M15.5 14v4"/>') },
  { id: 'nuke', kills: 25, label: 'NUKE', name: 'Nuke', text: 'Gagne la partie.',
    icon: svg(`<circle cx="12" cy="12" r="9"/><path d="M12 10 9.5 5.5a7 7 0 0 1 5 0zM10.3 13l-5.1.2a7 7 0 0 0 2.4 4.3zM13.7 13l5.1.2a7 7 0 0 1-2.4 4.3z" ${S}/>`) },
];
// keys (canonical codes, core/keybinds.js): not one per reward but one per place in the line of those ready to use. A (AZERTY),
// 3, 4, 5: the oldest first, the next ones move up once it is used (streaks.queue)
export const SLOT_KEYS = ['KeyQ', 'Digit3', 'Digit4', 'Digit5'];
export const REWARD = Object.fromEntries(REWARDS.map(r => [r.id, r]));
// rewards that kill by themselves, under their id as `weapon`: their kills do not count for the next reward
export const isStreakKill = weapon => ['rcxd', 'strike', 'lightning', 'heli', 'pack'].includes(weapon);
// a class takes up to PICKS of them, the nuke always comes on top (weapon/loadout.js)
export const PICKS = 3, CHOICES = REWARDS.filter(r => r.id !== 'nuke').map(r => r.id), DEFAULT_PICKS = ['drone', 'supply', 'strike'];
export function cleanPicks(list, fallback = DEFAULT_PICKS) {
  // fewer is allowed, even none: the player can take them off. In the order they were chosen: the oldest gives its place to a new one (hud/classes.js)
  return Array.isArray(list) ? [...new Set(list)].filter(id => CHOICES.includes(id)).slice(0, PICKS) : [...fallback];
}
