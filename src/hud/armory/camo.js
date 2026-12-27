// Weapon page, tab « Camouflages »: the fifteen camouflages of the weapon with the challenge of each. The one under the mouse or
// the focus is shown on the weapon in 3D, even locked; a click puts it on. Data: ctx.career (career/camos.js), look: weapon/camoskin.js.
import { swatch } from '../../weapon/camoskin.js';
import { CAMOS, CAMO_WEAPONS } from '../../career/camos.js';

export const camo = {
  id: 'camo', name: 'Camouflages',
  ready: (ctx, weapon) => !!ctx.career?.profile && CAMO_WEAPONS.includes(weapon),
  note: (ctx, weapon) => `${ctx.career.profile.camos[weapon]?.won.length || 0} / ${CAMOS.length}`,
  render(box, { ctx, weapon, changed, show }) {
    const C = ctx.career, list = C.camos(weapon), worn = list.find(c => c.on)?.id || null;
    const state = c => (c.on ? 'Équipé' : c.won ? 'Débloqué' : `${c.n} / ${c.need}`);
    box.innerHTML = `<div class="nv-camos"><button data-c="" class="${worn ? '' : 'on'}" aria-pressed="${!worn}"><span class="sw none"></span><b>Aucun</b><small>${worn ? '' : 'Équipé'}</small></button>${list.map(c =>
      `<button data-c="${c.id}" class="${c.on ? 'on' : ''}${c.won ? '' : ' off'}${CAMOS.find(x => x.id === c.id).on ? ' rare' : ''}" aria-pressed="${!!c.on}"><span class="sw" style="background-image:url(${swatch(c.id)})"></span><b>${c.name}</b><small>${state(c)}</small><i style="--k:${c.won ? 100 : c.n / c.need * 100}%"></i></button>`).join('')}</div><p class="nv-soft"></p>`;
    const text = box.querySelector('p'); let wait = 0;
    const look = id => { const c = list.find(c => c.id === id); clearTimeout(wait); wait = setTimeout(() => show(id || null), 110); // passing over a row builds nothing
      text.textContent = !c ? 'Sans camouflage.' : `${c.name}. ${c.won ? 'Défi réussi : ' : 'Défi : '}${c.text}${c.won ? '' : ` (${c.n} sur ${c.need})`}.`; };
    box.onpointerover = e => { const b = e.target.closest('[data-c]'); if (b) look(b.dataset.c); };
    box.onpointerleave = () => look(worn || ''); for (const b of box.querySelectorAll('[data-c]')) b.onfocus = () => look(b.dataset.c);
    box.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const id = b.dataset.c; // wear() ignores a locked one
      if (id && !list.find(c => c.id === id).won) { look(id); return; }
      C.wear(weapon, id || null); changed(); box.querySelector(`[data-c="${id}"]`)?.focus({ preventScroll: true }); };
    look(worn || ''); clearTimeout(wait);
  },
};
