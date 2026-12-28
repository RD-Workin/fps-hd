// Challenges to keep in mind, in a corner of the lobby (hud/lobby.js): the three of the day, the camouflage closest to be won on the
// weapon of the class, and the closest medal. Read only: the whole of it is in Profil and in the page of the classes.
import { DAILY_XP } from '../career/challenges.js';
import { WEAPONS } from '../weapon/index.js';
import { medal } from './insignia.js';

const NEXT = ['le bronze', 'l’argent', 'l’or', 'le diamant'];
const closest = list => list.reduce((a, b) => (!a || b.n / b.need > a.n / a.need ? b : a), null);
const line = ({ glyph, title, text, n, need, tier = 0 }, cls = '') => { const ok = n >= need;
  return `<li class="${cls} ${ok ? 'ok' : ''}">${medal(glyph, ok ? 3 : tier)}<div>${title ? `<b>${title}</b>` : ''}<span>${text}</span></div><em>${ok ? 'Réussi' : `${n.toLocaleString('fr-FR')} / ${need.toLocaleString('fr-FR')}`}</em><i style="--k:${Math.min(100, n / need * 100).toFixed(0)}%"></i></li>`; };

export function challengesList(ctx) {
  const C = ctx.career; if (!C?.profile) return '';
  const w = ctx.weapon?.loadout?.current?.primary, camo = WEAPONS[w] && closest(C.camos(w).filter(c => !c.won));
  const m = closest(C.medals().filter(m => m.tier < m.tiers.length).map(m => ({ ...m, need: m.tiers[m.tier] })));
  return `<h3>Défis du jour <small>+${DAILY_XP} XP chacun</small></h3><ul>${C.daily().map(c => line({ ...c, n: c.done })).join('')}</ul>`
    + (camo || m ? `<h3 class="more">Bientôt débloqués</h3><ul class="more">${camo ? line({ glyph: w, title: `Camouflage ${camo.name}, ${WEAPONS[w].name}`, text: camo.text, n: camo.n, need: camo.need }) : ''}${m ? line({ glyph: m.glyph || m.id, title: `Médaille ${m.name}, ${NEXT[m.tier]}`, text: m.text, n: m.n, need: m.need, tier: m.tier }) : ''}</ul>` : '');
}
