// Classes in the menus: the choice on the home page (which class to play) and the « Classes » page (name, primary weapon, its
// attachments, pistol, lethal and tactical item of each). The data and its saving are in weapon/loadout.js.
import { WEAPONS } from '../weapon/index.js';
import { PISTOLS, NAME_MAX } from '../weapon/loadout.js';
import { SLOTS as PARTS, ATTACH, ATTACH_ICONS, optionsFor, fitAttach, namesOf, withAttach } from '../weapon/attachments.js';
import { ITEMS, ITEM_ICONS, LETHALS, TACTICALS, countFor } from '../gear/items.js';

const pic = id => `${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${id}.webp`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = t => t.charAt(0) + t.slice(1).toLowerCase();
const CATS = { rifle: 'Fusils', sniper: 'Précision', smg: 'Pistolets-mitrailleurs', heavy: 'Lourdes' };
const SLOTS = [['primary', 'Arme principale'], ['attach', 'Accessoires'], ['secondary', 'Pistolet'], ['lethal', 'Équipement létal'], ['tactical', 'Équipement tactique']];

export const classPick = `<div class="nv-cpick"><label>Votre classe</label><div class="nv-seg cl"></div>
  <button class="nv-wpn" data-act="goto" data-page="arms"><img alt=""><span><b></b><small></small></span><em>Modifier</em></button></div>`;
export const classesPage = `<section class="nv-page nv-arms" data-page="arms">
  <div class="nv-cls">
    <div class="nv-ctabs"></div>
    <label class="nv-cname">Nom de la classe<input type="text" maxlength="${NAME_MAX}" spellcheck="false" autocomplete="off"></label>
    <div class="nv-cslots">${SLOTS.map(([s, l]) => `<button data-slot="${s}"><span class="pic"></span><span><small>${l}</small><b></b></span></button>`).join('')}</div>
  </div>
  <div class="nv-cedit"><h2></h2><div class="nv-wlist"></div><div class="nv-wview"></div></div>
</section>`;

export function createClassesUi(ctx, el) {
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)], L = () => ctx.weapon.loadout;
  const picks = $('.nv-cpick .cl'), tabs = $('.nv-ctabs'), name = $('.nv-cname input'), list = $('.nv-wlist'), view = $('.nv-wview');
  let slot = 'primary', shown = '', part = null; // part: attachment last chosen, described under the list

  const stats = (id, att) => { // SR-8: damage by body part, 150 in the chest
    const d = withAttach(WEAPONS[id], att), dmg = id === 'sniper' ? 150 : (d.dmg || 0) * (d.pellets || 1), rpm = Math.round(60 / d.interval), load = d.reloadTac || (d.shell ? d.shell.start + d.shell.per * d.magSize + d.shell.end : 0);
    return [['Dégâts par tir', d.pellets ? `${d.pellets} × ${d.dmg}` : dmg, Math.min(1, dmg / 150)], ['Cadence', `${rpm} / min`, Math.min(1, rpm / 800)], ['Chargeur', `${d.magSize} coups`, Math.min(1, d.magSize / 60)], ['Rechargement', `${load.toFixed(1).replace('.', ',')} s`, Math.max(0.08, 1 - load / 7)]];
  };
  const isItem = s => s === 'lethal' || s === 'tactical';
  const nameOf = (s, id) => (isItem(s) ? ITEMS[id].name : WEAPONS[id].name), picOf = (s, id) => (isItem(s) ? ITEM_ICONS[id] : `<img alt="" src="${pic(id)}">`);
  const cards = (s, ids) => `<div>${ids.map(id => `<button data-w="${id}">${picOf(s, id)}<b>${nameOf(s, id)}</b></button>`).join('')}</div>`;
  // attachments: one group per place on the weapon, « Aucun » first
  const attachList = c => { const f = fitAttach(c.primary, c.attach);
    return PARTS.map(([s, n]) => { const o = optionsFor(c.primary, s); return o.length ? `<div class="g ${s}"><h3>${n}</h3><div>${[null, ...o].map(k => `<button data-part="${s}" data-w="${k || ''}" class="${(f[s] || null) === k ? 'on' : ''}" aria-pressed="${(f[s] || null) === k}">${k ? ATTACH_ICONS[k] : '<i class="none"></i>'}<b>${k ? ATTACH[k].name : 'Aucun'}</b></button>`).join('')}</div></div>` : ''; }).join(''); };
  function buildList(c) {
    const key = slot === 'attach' ? `attach ${c.primary} ${JSON.stringify(c.attach)}` : slot;
    if (shown === key) return; shown = key; list.classList.toggle('parts', slot === 'attach');
    if (slot === 'attach') { // rebuilt at each choice: the keyboard and the pad keep their place
      const at = list.contains(document.activeElement) ? document.activeElement.dataset : null;
      list.classList.remove('items'); $('.nv-cedit h2').textContent = `Accessoires · ${WEAPONS[c.primary].name}`; list.innerHTML = attachList(c);
      if (at) list.querySelector(`[data-part="${at.part}"][data-w="${at.w}"]`)?.focus(); return;
    }
    list.classList.toggle('items', isItem(slot)); $('.nv-cedit h2').textContent = SLOTS.find(s => s[0] === slot)[1];
    list.innerHTML = slot === 'primary' ? Object.entries(CATS).map(([c, n]) => { const g = L().items.filter(d => d.cat === c); return g.length ? `<div class="g"><h3>${n}</h3>${cards(slot, g.map(d => d.id))}</div>` : ''; }).join('')
      : `<div class="g">${cards(slot, slot === 'secondary' ? PISTOLS : slot === 'lethal' ? LETHALS : TACTICALS)}</div>`;
  }
  const statList = (id, att) => { const base = att ? stats(id) : null; return `<dl class="nv-wstats">${stats(id, att).map(([l, v, k], i) => `<div${base && base[i][1] !== v ? ' class="ch"' : ''}><dt>${l}</dt><dd>${v}</dd><i style="--k:${(k * 100).toFixed(0)}%"></i></div>`).join('')}</dl>`; };
  function detail(id) {
    const c = L().current;
    if (slot === 'attach') {
      const f = fitAttach(c.primary, c.attach), k = part && f[ATTACH[part].slot] === part ? part : Object.values(f).find(Boolean);
      view.innerHTML = `<div class="pic"><img alt="" src="${pic(c.primary)}"></div><div class="tx"><h3>${k ? ATTACH[k].name : WEAPONS[c.primary].name}</h3><p>${k ? ATTACH[k].text : 'Un accessoire par emplacement. Tous sont disponibles.'}</p>${statList(c.primary, c.attach)}</div>`;
    } else if (isItem(slot)) {
      const I = ITEMS[id], n = I.n, sd = countFor(id, 'sd'), key = ctx.input.binds?.label(slot === 'lethal' ? 'KeyV' : 'KeyG') ?? '';
      view.innerHTML = `<div class="big">${ITEM_ICONS[id]}</div><div class="tx"><h3>${I.name}</h3><p>${I.text}</p><p class="k">${n} par vie${sd !== n ? `, ${sd} en Recherche & Destruction` : ''} · touche <kbd>${esc(key)}</kbd></p></div>`;
    } else {
      const d = WEAPONS[id];
      view.innerHTML = `<div class="pic"><img alt="" src="${pic(id)}"></div><div class="tx"><h3>${d.name}</h3><p class="k">${cap(d.label)} · ${d.blurb}</p>${statList(id, slot === 'primary' ? c.attach : null)}</div>`;
    }
    view.classList.toggle('item', isItem(slot));
  }
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };
  function refresh() {
    const c = L().current, i = L().index, all = L().classes;
    for (const box of [picks, tabs]) {
      if (box.children.length !== all.length) box.innerHTML = all.map((_, k) => `<button data-i="${k}"></button>`).join('');
      [...box.children].forEach((b, k) => { b.textContent = b.title = all[k].name; mark(b, k === i); });
    }
    $('.nv-wpn img').src = pic(c.primary); $('.nv-wpn b').textContent = `${WEAPONS[c.primary].name} et ${WEAPONS[c.secondary].name}`; const worn = namesOf(c.primary, c.attach); $('.nv-wpn small').textContent = `${worn.length ? `${worn.join(', ')} · ` : ''}${ITEMS[c.lethal].name} · ${ITEMS[c.tactical].name}`;
    if (document.activeElement !== name) name.value = c.name;
    for (const b of $$('.nv-cslots button')) { const s = b.dataset.slot; mark(b, s === slot);
      if (s === 'attach') { const f = Object.values(fitAttach(c.primary, c.attach)).filter(Boolean); b.querySelector('.pic').innerHTML = f.map(k => ATTACH_ICONS[k]).join('') || '<i class="none"></i>'; b.querySelector('b').textContent = worn.join(', ') || 'Aucun'; continue; }
      b.querySelector('.pic').innerHTML = picOf(s, c[s]); b.querySelector('b').textContent = nameOf(s, c[s]); }
    buildList(c); if (slot !== 'attach') for (const b of list.querySelectorAll('button')) mark(b, b.dataset.w === c[slot]);
    detail(c[slot]);
  }
  for (const box of [picks, tabs]) box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) L().select(+b.dataset.i); });
  $('.nv-cslots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { slot = b.dataset.slot; refresh(); } });
  list.addEventListener('click', e => { const b = e.target.closest('button'), id = b?.dataset.w; if (!b) return;
    if (slot === 'attach') { part = id || null; L().edit(L().index, { attach: { ...L().current.attach, [b.dataset.part]: id || null } }); refresh(); return; }
    if (id) L().edit(L().index, { [slot]: id }); });
  // typing must not reach the keys of the menu and of the game (M = mute…); an empty name gives the default one back
  name.addEventListener('keydown', e => { if (e.code === 'Enter') name.blur(); if (!['ArrowUp', 'ArrowDown', 'Escape'].includes(e.code)) e.stopPropagation(); else name.blur(); });
  name.addEventListener('input', () => { if (name.value.trim()) L().edit(L().index, { name: name.value }); });
  name.addEventListener('blur', () => { L().edit(L().index, { name: name.value }); name.value = L().current.name; });
  ctx.events.on('loadout:change', refresh); ctx.events.on('keys:changed', refresh);
  refresh();
  return { refresh };
}
