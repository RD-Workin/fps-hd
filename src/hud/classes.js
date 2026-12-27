// Classes in the menus, one decision per page: « arms » (the five classes and what the chosen one carries), « slot » (everything
// a slot can hold, one category at a time) and « gun » (the weapon alone, with its tabs: hud/armory/). Data: weapon/loadout.js.
import { WEAPONS } from '../weapon/index.js';
import { PISTOLS, NAME_MAX } from '../weapon/loadout.js';
import { namesOf, withAttach, ATTACH } from '../weapon/attachments.js';
import { ITEMS, ITEM_ICONS, LETHALS, TACTICALS, countFor } from '../gear/items.js';
import { BLADES } from '../career/camos.js';
import { createPreview } from './armory/preview.js';
import { TABS, lockOf, lockTag, lockLine } from './armory/index.js';

const pic = id => `${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${id}.webp`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = t => t.charAt(0) + t.slice(1).toLowerCase();
// categories of the main weapons, in the order of their tabs; one without a weapon is not shown
export const CATS = { rifle: 'Fusils', sniper: 'Précision', smg: 'Pistolets-mitrailleurs', heavy: 'Lourdes' };
const SLOTS = { primary: 'Arme principale', secondary: 'Pistolet', lethal: 'Équipement létal', tactical: 'Équipement tactique' };
const back = '<button class="nv-bk" data-act="back">Retour</button>';

export const classesPages = `<section class="nv-page nv-arms" data-page="arms">
  <div class="nv-ctabs"></div>
  <div class="nv-cls">
    <label class="nv-cname"><small>Nom de la classe</small><input type="text" maxlength="${NAME_MAX}" spellcheck="false" autocomplete="off"></label>
    <button class="nv-cmain" data-slot="primary"><img alt=""><span><small>${SLOTS.primary}</small><b></b><em></em></span></button>
    <div class="nv-cslots">${['secondary', 'lethal', 'tactical'].map(s => `<button data-slot="${s}"><span class="pic"></span><small>${SLOTS[s]}</small><b></b></button>`).join('')}<button data-slot="knife"><span class="pic"><img alt="" src="${pic('knife')}"></span><small>Couteau</small><b></b></button></div>
  </div>
</section>
<section class="nv-page nv-slot" data-page="slot">
  <div class="nv-hd">${back}<h2></h2><p></p></div>
  <div class="nv-cats"></div>
  <div class="nv-cards"></div>
  <div class="nv-wview"></div>
</section>
<section class="nv-page nv-gunp" data-page="gun">
  <div class="nv-hd">${back}<h2></h2><p></p><button class="nv-swap" data-slot="primary">Changer d'arme</button></div>
  <div class="nv-gunpic"><img alt=""><canvas></canvas></div>
  <div class="nv-gside"><div class="nv-gstats"></div></div>
  <div class="nv-gtabs"><div class="nv-cats"></div><div class="box"></div></div>
</section>`;

// menu: { goto, back }
export function createClassesUi(ctx, el, menu) {
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)], L = () => ctx.weapon.loadout;
  const tabs = $('.nv-ctabs'), name = $('.nv-cname input'), list = $('.nv-slot .nv-cards'), cats = $('.nv-slot .nv-cats'), view = $('.nv-slot .nv-wview'), box = $('.nv-gtabs .box'), gtabs = $('.nv-gtabs .nv-cats');
  let held = 'primary', slot = 'primary', cat = 'rifle', look = null, tab = 'attach', page = ''; // held: slot of the weapon on its page; look: card under the mouse or the focus, described before it is chosen

  const isItem = s => s === 'lethal' || s === 'tactical';
  const nameOf = (s, id) => (isItem(s) ? ITEMS[id].name : WEAPONS[id].name), picOf = (s, id) => (isItem(s) ? ITEM_ICONS[id] : `<img alt="" src="${pic(id)}">`);
  const stats = (id, att) => { // SR-8: damage by body part, 150 in the chest
    const d = withAttach(WEAPONS[id], att), dmg = id === 'sniper' ? 150 : (d.dmg || 0) * (d.pellets || 1), rpm = Math.round(60 / d.interval), load = d.reloadTac || (d.shell ? d.shell.start + d.shell.per * d.magSize + d.shell.end : 0);
    return [['Dégâts par tir', d.pellets ? `${d.pellets} × ${d.dmg}` : dmg, Math.min(1, dmg / 150)], ['Cadence', `${rpm} / min`, Math.min(1, rpm / 800)], ['Chargeur', `${d.magSize} coups`, Math.min(1, d.magSize / 60)], ['Rechargement', `${load.toFixed(1).replace('.', ',')} s`, Math.max(0.08, 1 - load / 7)]];
  };
  const statList = (id, att) => { const base = att ? stats(id) : null; return `<dl class="nv-wstats">${stats(id, att).map(([l, v, k], i) => `<div${base && base[i][1] !== v ? ' class="ch"' : ''}><dt>${l}</dt><dd>${v}</dd><i style="--k:${(k * 100).toFixed(0)}%"></i></div>`).join('')}</dl>`; };
  // level of the weapon, which gives its attachments (career/unlocks.js)
  const gunLine = id => { const g = ctx.unlocks?.gun(id); return !g || g.max < 2 ? '' : `<div class="nv-wlvl"><span>Niveau de l'arme</span><b>${g.level} / ${g.max}</b><i style="--k:${(g.k * 100).toFixed(0)}%"></i><small>${g.next ? `Prochain : ${ATTACH[g.next.id].name}` : 'Tous ses accessoires sont débloqués'}</small></div>`; };
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };

  // ---------------------------------------------------------------- the five classes
  function drawClass() {
    const c = L().current, i = L().index, all = L().classes, worn = namesOf(c.primary, c.attach);
    if (tabs.children.length !== all.length) tabs.innerHTML = all.map((_, k) => `<button data-i="${k}"></button>`).join('');
    [...tabs.children].forEach((b, k) => { b.textContent = b.title = all[k].name; mark(b, k === i); });
    if (document.activeElement !== name) name.value = c.name;
    const m = $('.nv-cmain'); if (m.dataset.id !== `${i}${c.primary}`) { m.dataset.id = `${i}${c.primary}`; const im = m.querySelector('img'); im.src = pic(c.primary); im.classList.remove('in'); void im.offsetWidth; im.classList.add('in'); }
    m.querySelector('b').textContent = WEAPONS[c.primary].name; m.querySelector('em').textContent = worn.join(', ') || 'Sans accessoire';
    const k = ctx.career?.camos?.('knife').find(c => c.on); $('.nv-cslots [data-slot=knife] b').textContent = k ? k.name : 'Sans camouflage'; // the same knife for every class: only its look changes
    for (const b of $$('.nv-cslots button:not([data-slot=knife])')) { const s = b.dataset.slot; b.querySelector('.pic').innerHTML = picOf(s, c[s]); b.querySelector('b').textContent = nameOf(s, c[s]); b.querySelector('small').textContent = SLOTS[s] + waits(s); }
    m.querySelector('small').textContent = SLOTS.primary + waits('primary');
  }
  // the class keeps what it asks for: a locked weapon is replaced by a close one until the level is reached
  const waits = s => { const w = !isItem(s) && L().wanted?.(L().index)?.[s]; return w && w !== L().current[s] ? ` (${nameOf(s, w)} au niveau ${L().lockOf(w)})` : ''; };

  // ---------------------------------------------------------------- what a slot can hold
  const inSlot = () => (slot === 'primary' ? L().items.filter(d => d.cat === cat).map(d => d.id) : slot === 'secondary' ? PISTOLS : slot === 'lethal' ? LETHALS : TACTICALS);
  function drawSlot() {
    const c = L().current, used = Object.keys(CATS).filter(k => L().items.some(d => d.cat === k));
    $('.nv-slot h2').textContent = SLOTS[slot]; $('.nv-slot .nv-hd p').textContent = c.name;
    cats.hidden = slot !== 'primary'; cats.innerHTML = used.map(k => `<button data-cat="${k}" class="${k === cat ? 'on' : ''}" aria-pressed="${k === cat}">${CATS[k]}</button>`).join('');
    list.classList.toggle('items', isItem(slot));
    list.innerHTML = inSlot().map(id => { const lock = lockOf(ctx, isItem(slot) ? 'item' : 'weapon', id); return `<button data-w="${id}" class="${id === c[slot] ? 'on' : ''}${lock ? ' locked' : ''}" aria-pressed="${id === c[slot]}">${picOf(slot, id)}<b>${nameOf(slot, id)}</b>${lockTag(lock)}</button>`; }).join('');
    look = inSlot().includes(c[slot]) ? c[slot] : inSlot()[0]; describe(look);
  }
  function describe(id) {
    if (!id) { view.innerHTML = ''; return; }
    if (isItem(slot)) {
      const I = ITEMS[id], n = I.n, sd = countFor(id, 'sd'), key = ctx.input.binds?.label(slot === 'lethal' ? 'KeyV' : 'KeyG') ?? '';
      view.innerHTML = `<div class="big">${ITEM_ICONS[id]}</div><h3>${I.name}</h3><p>${I.text}</p><p class="k">${n} par vie${sd !== n ? `, ${sd} en Recherche & Destruction` : ''}. Touche <kbd>${esc(key)}</kbd></p>`;
    } else {
      const d = WEAPONS[id];
      view.innerHTML = `<div class="pic"><img alt="" class="in" src="${pic(id)}"></div><h3>${d.name}</h3><p class="k">${cap(d.label)}. ${cap(d.blurb).replaceAll(' · ', ', ')}</p>${lockLine(lockOf(ctx, 'weapon', id)) || gunLine(id)}${statList(id, slot === 'primary' && id === L().current.primary ? L().current.attach : null)}`;
    }
  }

  // ---------------------------------------------------------------- the weapon
  const shot = $('.nv-gunpic img'), three = createPreview($('.nv-gunpic canvas'), () => $('.nv-gunpic').classList.add('three')); // the photo until the model is there
  const inHand = () => (BLADES[held] ? held : L().current[held]);
  function drawGun() {
    const c = L().current, id = inHand(), blade = BLADES[id], d = WEAPONS[id], shown = TABS.filter(t => !t.ready || t.ready(ctx, id)), T = shown.find(t => t.id === tab) || shown[0];
    $('.nv-gunp h2').textContent = blade || d.name; $('.nv-gunp .nv-hd p').textContent = blade ? 'Le même dans toutes les classes' : `${cap(d.label)}, classe ${c.name}`;
    const other = blade && Object.keys(BLADES).find(k => k !== id), swap = $('.nv-swap'); swap.dataset.slot = other || held; swap.textContent = blade ? `Voir : ${BLADES[other].toLowerCase()}` : held === 'primary' ? "Changer d'arme" : 'Changer de pistolet';
    if (shot.dataset.id !== id) { shot.dataset.id = id; shot.src = pic(id); shot.parentElement.classList.remove('three'); }
    three.show(id, ctx.career?.camoOf?.(id) || null); three.run(() => page === 'gun' && $('.nv-gunpic').offsetParent !== null);
    $('.nv-gstats').innerHTML = blade ? '' : gunLine(id) + statList(id, held === 'primary' ? c.attach : null);
    gtabs.innerHTML = shown.map(t => `<button data-tab-gun="${t.id}" class="${t === T ? 'on' : ''}" aria-pressed="${t === T}">${t.name}${t.note ? ` <small>${t.note(ctx, id)}</small>` : ''}</button>`).join('');
    box.onclick = box.onpointerover = box.onpointerleave = null; box.innerHTML = ''; T?.render(box, { ctx, weapon: id, index: L().index, changed: drawGun, show: k => { if (page === 'gun' && inHand() === id) three.show(id, k); } });
  }

  const draw = () => { if (page === 'slot') drawSlot(); else if (page === 'gun') drawGun(); else drawClass(); };
  function open(p) { page = p; draw(); }

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.parentElement === tabs) L().select(+b.dataset.i);
    else if (b.dataset.slot) { const s = b.dataset.slot; // a weapon has a page of its own, an item is chosen at once
      if (BLADES[s] && page === 'gun') { held = s; drawGun(); } else if (!isItem(s) && !b.classList.contains('nv-swap')) { held = s; menu.goto('gun'); } else { slot = s; if (s === 'primary') cat = L().items.find(d => d.id === L().current.primary)?.cat || cat; menu.goto('slot'); } }
    else if (b.dataset.cat) { cat = b.dataset.cat; drawSlot(); cats.querySelector('.on')?.focus({ preventScroll: true }); }
    else if (b.dataset.tabGun) { tab = b.dataset.tabGun; drawGun(); gtabs.querySelector('.on')?.focus({ preventScroll: true }); }
    else if (b.parentElement === list && !b.classList.contains('locked')) { L().edit(L().index, { [slot]: b.dataset.w }); menu.back(); }
  });
  const peek = e => { const id = e.target.closest?.('[data-w]')?.dataset.w; if (id && id !== look) { look = id; describe(id); } };
  list.addEventListener('pointerover', peek); list.addEventListener('focusin', peek);
  // typing must not reach the keys of the menu and of the game (M = mute…); an empty name gives the default one back
  name.addEventListener('keydown', e => { if (e.code === 'Enter') name.blur(); if (!['ArrowUp', 'ArrowDown', 'Escape'].includes(e.code)) e.stopPropagation(); else name.blur(); });
  name.addEventListener('input', () => { if (name.value.trim()) L().edit(L().index, { name: name.value }); });
  name.addEventListener('blur', () => { L().edit(L().index, { name: name.value }); name.value = L().current.name; });
  ctx.events.on('loadout:change', () => { if (page !== 'slot') draw(); }); ctx.events.on('unlocks:change', draw);
  open('arms');
  return { open, pages: ['arms', 'slot', 'gun'], name: () => L().current.name };
}
