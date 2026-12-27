// Weapon page, tab « Accessoires »: the four places of the weapon with what they hold, then the choices of the place opened.
// The attachments themselves are in weapon/attachments.js.
import { SLOTS, ATTACH, ATTACH_ICONS, optionsFor, fitAttach } from '../../weapon/attachments.js';
import { killsTo } from '../../career/unlocks.js';
import { lockOf, lockTag } from './index.js';

let place = null; // place opened
const icon = k => (k ? ATTACH_ICONS[k] : '<i class="none"></i>');

export const attach = {
  id: 'attach', name: 'Accessoires',
  render(box, { ctx, weapon, index, changed }) {
    const L = ctx.weapon.loadout, worn = fitAttach(weapon, L.classes[index].attach), places = SLOTS.filter(([s]) => optionsFor(weapon, s).length);
    if (!places.some(([s]) => s === place)) place = places[0]?.[0];
    if (!place) { box.innerHTML = '<p class="nv-soft">Cette arme ne prend pas d\'accessoire.</p>'; return; }
    const now = worn[place] || null;
    box.innerHTML = `<div class="nv-places">${places.map(([s, n]) => `<button data-place="${s}" class="${s === place ? 'on' : ''}" aria-pressed="${s === place}">${icon(worn[s])}<span><small>${n}</small><b>${worn[s] ? ATTACH[worn[s]].name : 'Aucun'}</b></span></button>`).join('')}</div>
      <div class="nv-cards small">${[null, ...optionsFor(weapon, place)].map(k => { const lock = k && lockOf(ctx, 'attach', k, weapon);
        return `<button data-part="${k || ''}" class="${k === now ? 'on' : ''}${lock ? ' locked' : ''}" aria-pressed="${k === now}">${icon(k)}<b>${k ? ATTACH[k].name : 'Aucun'}</b>${lockTag(lock)}</button>`; }).join('')}</div>
      <p class="nv-soft">${now ? ATTACH[now].text : 'Un accessoire par emplacement.'}</p>`;
    const p = box.querySelector('p'), was = p.textContent; // the attachment under the mouse or the focus is described, with what is missing to get it
    const tell = e => { const k = e.type !== 'pointerleave' && e.target.closest('[data-part]')?.dataset.part, lock = k && lockOf(ctx, 'attach', k, weapon), n = lock && killsTo(L.profile, weapon, lock.need);
      p.textContent = !k ? was : ATTACH[k].text + (lock ? ` Se débloque au niveau ${lock.need} de cette arme : encore ${n} élimination${n > 1 ? 's' : ''}.` : ''); };
    box.onpointerover = box.onpointerleave = tell; box.querySelectorAll('[data-part]').forEach(b => { b.onfocus = tell; });
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b || b.classList.contains('locked')) return;
      if (b.dataset.place) place = b.dataset.place; else if (b.dataset.part != null) L.edit(index, { attach: { ...L.classes[index].attach, [place]: b.dataset.part || null } });
      const again = b.dataset.place ? `[data-place="${b.dataset.place}"]` : `[data-part="${b.dataset.part}"]`;
      changed(); box.querySelector(again)?.focus({ preventScroll: true }); // redrawn: the keyboard and the pad keep their place
    };
  },
};
