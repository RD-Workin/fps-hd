// Weapon page, tab « Accessoires »: the places of the weapon with what they hold, then the choices of the place opened.
// The attachments themselves are in weapon/attachments.js.
import { SLOTS, ATTACH, ATTACH_ICONS, optionsFor, fitAttach } from '../../weapon/attachments.js';
import { killsTo } from '../../career/unlocks.js';
import { lockOf, lockTag } from './index.js';

let place = null; // place opened
const icon = k => (k ? ATTACH_ICONS[k] : '<i class="none"></i>');

export const attach = {
  id: 'attach', name: 'Accessoires', ready: (ctx, weapon) => SLOTS.some(([s]) => optionsFor(weapon, s).length),
  render(box, { ctx, weapon, index, changed, tryOn }) {
    const L = ctx.weapon.loadout, key = weapon === L.classes[index].secondary ? 'attach2' : 'attach', worn = fitAttach(weapon, L.classes[index][key]), places = SLOTS.filter(([s]) => optionsFor(weapon, s).length);
    if (!places.some(([s]) => s === place)) place = places[0]?.[0];
    const now = worn[place] || null;
    box.innerHTML = `<div class="nv-places">${places.map(([s, n]) => `<button data-place="${s}" class="${s === place ? 'on' : ''}" aria-pressed="${s === place}">${icon(worn[s])}<span><small>${n}</small><b>${worn[s] ? ATTACH[worn[s]].name : 'Aucun'}</b></span></button>`).join('')}</div>
      <div class="nv-cards small">${[null, ...optionsFor(weapon, place)].map(k => { const lock = k && lockOf(ctx, 'attach', k, weapon);
        return `<button data-part="${k || ''}" class="${k === now ? 'on' : ''}${lock ? ' locked' : ''}" aria-pressed="${k === now}">${icon(k)}<b>${k ? ATTACH[k].name : 'Aucun'}</b>${lockTag(lock)}</button>`; }).join('')}</div>
      <p class="nv-soft">${now ? ATTACH[now].text : 'Un accessoire par emplacement.'}</p>`;
    const p = box.querySelector('p'), was = p.textContent; let wait = 0; // the attachment under the mouse or the focus is described and shown on the weapon, with what is missing to get it
    const tell = e => { const part = e.type !== 'pointerleave' && e.target.closest('[data-part]');
      clearTimeout(wait); wait = setTimeout(() => { if (box.contains(p)) tryOn(part ? { ...worn, [place]: part.dataset.part || null } : worn); }, 110); // passing over a row builds nothing
      const k = e.type !== 'pointerleave' && e.target.closest('[data-part]')?.dataset.part, lock = k && lockOf(ctx, 'attach', k, weapon), n = lock && killsTo(L.profile, weapon, lock.need);
      p.textContent = !k ? was : ATTACH[k].text + (lock ? ` Se débloque au niveau ${lock.need} de cette arme : encore ${n} élimination${n > 1 ? 's' : ''}.` : ''); };
    box.onpointerover = box.onpointerleave = tell; box.querySelectorAll('[data-part]').forEach(b => { b.onfocus = tell; });
    box.onclick = e => {
      const b = e.target.closest('button'); if (!b || b.classList.contains('locked')) return;
      if (b.dataset.place) place = b.dataset.place; else if (b.dataset.part != null) L.edit(index, { [key]: { ...L.classes[index][key], [place]: b.dataset.part || null } });
      const again = b.dataset.place ? `[data-place="${b.dataset.place}"]` : `[data-part="${b.dataset.part}"]`;
      changed(); box.querySelector(again)?.focus({ preventScroll: true }); // redrawn: the keyboard and the pad keep their place
    };
  },
};
