// Weapon / gear silhouettes (100x42 viewBox), shared by the shop, the killcam and the spectator card.
import { ARSENAL } from '../weapon/arsenal.js';

export const SVG = {
  pistol: '<path d="M8 10h58l3 3v7H40l-2 3h-8l-5 17H12l6-17H8z"/><rect x="58" y="7" width="5" height="3"/>',
  smg: '<path d="M4 12h20v-2h40l4 4h20v5H70l-3 3H52l-4 16h-9l3-16H34l-3 4h-6l1-4h-9l-3 6H6l2-8H4z"/><rect x="30" y="20" width="7" height="18" rx="1"/>',
  shotgun: '<path d="M2 15h18l4-3h38l2 2h34v4H62v4H40l-6 3H24l-3 10h-8l3-10h-4l-4 5H2z"/><rect x="66" y="19" width="22" height="5" rx="2"/>',
  lmg: '<path d="M2 14h18l4-4h36l2 3h36v4H70l-2 4H50l-4 14h-8l3-14H34l-4 5H20l2-5h-4l-4 5H2z"/><rect x="38" y="21" width="16" height="12" rx="1"/><rect x="72" y="8" width="10" height="3"/>',
  rifle: '<path d="M2 15h20l4-4h42l3 3h26v4h-8v3H72l-4 3h-8l-4 13h-8l3-13H36l-3 6H22l2-7H2z"/><path d="M50 21h8l-2 14h-7z"/><rect x="40" y="6" width="14" height="5" rx="1.5"/>',
  sniper: '<path d="M1 16h18l3-3h38l2 2h36v3H62l-2 3H46l-3 9h-7l2-9H28l-4 6H14l2-6H1z"/><rect x="28" y="5" width="28" height="6" rx="3"/><rect x="24" y="4" width="6" height="8" rx="2"/><rect x="54" y="4" width="6" height="8" rx="2"/>',
  vest: '<path d="M30 4h10l5 6 5-6h10l6 10v24H24V14z"/>',
  vesthelm: '<path d="M24 16h12l5 5 5-5h12l4 8v16H20V24z"/><path d="M30 13c0-8 6-11 11-11s11 3 11 11z"/>',
  defuser: '<rect x="26" y="10" width="38" height="22" rx="3"/><path d="M34 32v6M56 32v6M38 6h14v4H38z"/>',
  flash: '<rect x="38" y="10" width="14" height="26" rx="4"/><rect x="41" y="5" width="8" height="5"/><path d="M52 12l6-4"/>',
  frag: '<ellipse cx="49" cy="26" rx="10" ry="12"/><rect x="45" y="8" width="8" height="7"/><path d="M53 10h7l3 14-3 1-2-11h-5z"/>',
  smoke: '<rect x="37" y="9" width="16" height="28" rx="2"/><rect x="41" y="4" width="8" height="5"/><path d="M53 11l6-4"/>',
};
export const iconFor = (id, cls = '') => {
  const W = ARSENAL[id];
  const k = W ? (W.cat === 'pistol' ? 'pistol' : W.cat === 'smg' ? 'smg' : id === 'brisant' ? 'shotgun' : id === 'enclume' ? 'lmg' : W.cat === 'sniper' ? 'sniper' : 'rifle') : id;
  return `<svg class="wpn-ico ${cls}" viewBox="0 0 100 42" fill="currentColor">${SVG[k] || ''}</svg>`;
};
