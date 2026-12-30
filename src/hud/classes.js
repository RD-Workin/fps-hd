// Classes in the menus, one decision per page: « arms » (the five classes and what the chosen one carries), « slot » (everything
// a slot can hold, one category at a time) and « gun » (the weapon alone, with its tabs: hud/armory/). Data: weapon/loadout.js.
import { WEAPONS } from '../weapon/index.js';
import { rpmOf } from '../weapon/arsenal.js';
import { PISTOLS, NAME_MAX, SLOT_ORDER } from '../weapon/loadout.js';
import { fitAttach, withAttach, ATTACH, ATTACH_ICONS } from '../weapon/attachments.js';
import { swatch } from '../weapon/camoskin.js';
import { ITEMS, ITEM_ICONS, LETHALS, TACTICALS, countFor } from '../gear/items.js';
import { PERK_OF, PERK_SLOTS, perksIn, perksOf, withPerks } from '../gear/perks.js';
import { REWARDS, REWARD, PICKS, CHOICES, SLOT_KEYS } from '../game/streakInfo.js';
import { BLADES, CAMOS } from '../career/camos.js';
import { createPreview } from './armory/preview.js';
import { PAD } from './padlock.js';
import { TABS, lockOf, lockTag, lockLine } from './armory/index.js';

const pic = id => `${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${id}.webp`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cap = t => t.charAt(0) + t.slice(1).toLowerCase();
// categories of the main weapons, in the order of their tabs; one without a weapon is not shown
export const CATS = { rifle: 'Fusils', sniper: 'Précision', smg: 'Pistolets-mitrailleurs', heavy: 'Lourdes' };
const SLOTS = { primary: 'Arme principale', secondary: 'Pistolet', lethal: 'Équipement létal', tactical: 'Équipement tactique', streaks: 'Séries d\'éliminations', ...PERK_SLOTS };
const isPerk = s => s in PERK_SLOTS;
const byPrice = ids => REWARDS.filter(r => ids.includes(r.id));
const back = '<button class="nv-bk" data-act="back">Retour</button>';

export const classesPages = `<section class="nv-page nv-arms" data-page="arms">
  <div class="nv-ctabs"></div>
  <div class="nv-cls">
    <label class="nv-cname"><small>Nom de la classe</small><input type="text" maxlength="${NAME_MAX}" spellcheck="false" autocomplete="off"></label>
    <p class="nv-cshut" role="status"></p>
    <button class="nv-cmain" data-slot="primary"><img alt=""><span><small>${SLOTS.primary}</small><b></b><span class="nv-eq"></span></span></button>
    <div class="nv-cslots">${['secondary', 'lethal', 'tactical'].map(s => `<button data-slot="${s}"><span class="pic"></span><small>${SLOTS[s]}</small><b></b>${s === 'secondary' ? '<span class="nv-eq"></span>' : ''}</button>`).join('')}<button data-slot="knife"><span class="pic"><img alt="" src="${pic('knife')}"></span><small>Couteau</small><b></b></button><button data-slot="streaks"><span class="pic"></span><span><small>${SLOTS.streaks}</small><b></b></span></button></div>
    <div class="nv-cperks">${Object.keys(PERK_SLOTS).map(s => `<button data-slot="${s}"><span class="pic"></span><span><small>${PERK_SLOTS[s]}</small><b></b></span></button>`).join('')}</div>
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
  let held = 'primary', slot = 'primary', cat = 'rifle', look = null, tab = 'attach', page = '', seen = null; // held: slot of the weapon on its page; look: card under the mouse or the focus, described before it is chosen; seen: closed slot being looked at, null = the chosen class

  const isItem = s => s === 'lethal' || s === 'tactical', isGun = s => s === 'primary' || s === 'secondary' || !!BLADES[s];
  const ofClass = (s, id, c = L().current) => (id !== c[s] ? null : s === 'primary' ? c.attach : s === 'secondary' ? c.attach2 : null); // attachments of a weapon of the class
  const slotName = s => (s === 'secondary' && L().classes[at()].double ? 'Deuxième arme' : SLOTS[s]), long = () => slot === 'primary' || (slot === 'secondary' && L().current.double); // long: main weapons, by category
  const nameOf = (s, id) => (isPerk(s) ? PERK_OF[id].name : isItem(s) ? ITEMS[id].name : WEAPONS[id].name), picOf = (s, id) => (isPerk(s) ? PERK_OF[id].icon : isItem(s) ? ITEM_ICONS[id] : gunImg(id, ofClass(s, id, L().classes[at()])));
  // a weapon as it is equipped: its photo when it is bare, else a picture made from the 3D model (armory/preview.js). The photo stands in until then
  const camoName = c => CAMOS.find(x => x.id === c)?.name || '', camoOf = id => ctx.career?.camoOf?.(id) || null, some = a => Object.values(a).some(Boolean);
  const equipped = (id, att) => { const a = fitAttach(id, att), c = camoOf(id); return c || some(a) ? [id, c, some(a) ? a : null] : null; };
  const srcOf = (id, att) => { const ask = equipped(id, att), url = ask && three.made(...ask); return [url || pic(id), ask && !url ? JSON.stringify(ask) : '']; };
  const gunImg = (id, att, cls = '') => { const [src, ask] = srcOf(id, att); return `<img alt="" class="${cls}" src="${src}"${ask ? ` data-ask="${esc(ask)}"` : ''}>`; };
  const put = (im, id, att) => { // the picture shown stays while the next one of the same weapon is made
    const [src, ask] = srcOf(id, att), keep = ask && im.dataset.w === id;
    if (ask) im.dataset.ask = ask; else im.removeAttribute('data-ask');
    if (!keep && im.getAttribute('src') !== src) im.src = src; im.dataset.w = id;
  };
  let busy = false;
  async function fill() { // one at a time, those on screen only
    if (busy) return; busy = true;
    const next = () => (page === 'gun' ? null : $$('img[data-ask]').find(o => o.offsetParent));
    for (let im = next(); im; im = next()) {
      const ask = im.dataset.ask; let url = null;
      try { url = await three.picture(...JSON.parse(ask)); } catch (e) { console.warn('[classes] picture', e); } // null: the photo stays
      for (const o of $$('img[data-ask]')) if (o.dataset.ask === ask) { o.removeAttribute('data-ask'); if (url) o.src = url; }
      await new Promise(r => { setTimeout(r, 20); });
    }
    busy = false;
  }
  const worn = (id, att) => { const c = camoOf(id); return Object.values(fitAttach(id, att)).filter(Boolean).map(k => `<i>${ATTACH_ICONS[k]}${ATTACH[k].name}</i>`).join('') + (c ? `<i title="Camouflage"><u style="background-image:url(${swatch(c)})"></u>${camoName(c)}</i>` : ''); };
  const stats = (id, att) => { // SR-8: damage by body part, 150 in the chest
    const d = att === undefined ? WEAPONS[id] : withPerks(withAttach(WEAPONS[id], att), k => perksOf(L().classes[at()]).includes(k)), dmg = id === 'sniper' ? 150 : (d.dmg || 0) * (d.pellets || 1), rpm = rpmOf(d), load = d.reloadTac || (d.shell ? d.shell.start + d.shell.per * d.magSize + d.shell.end : 0);
    return [['Dégâts par tir', d.pellets ? `${d.pellets} × ${d.dmg}` : dmg, Math.min(1, dmg / 150)], ['Cadence', `${rpm} / min`, Math.min(1, rpm / 800)], ['Chargeur', `${d.magSize} coups`, Math.min(1, d.magSize / 60)], ['Rechargement', `${load.toFixed(1).replace('.', ',')} s`, Math.max(0.08, 1 - load / 7)]];
  };
  const statList = (id, att) => { const base = stats(id); return `<dl class="nv-wstats">${stats(id, att || null).map(([l, v, k], i) => `<div${base[i][1] !== v ? ' class="ch"' : ''}><dt>${l}</dt><dd>${v}</dd><i style="--k:${(k * 100).toFixed(0)}%"></i></div>`).join('')}</dl>`; };
  // level of the weapon, which gives its attachments (career/unlocks.js)
  const gunLine = id => { const g = ctx.unlocks?.gun(id); return !g || g.max < 2 ? '' : `<div class="nv-wlvl"><span>Niveau de l'arme</span><b>${g.level} / ${g.max}</b><i style="--k:${(g.k * 100).toFixed(0)}%"></i><small>${g.next ? `Prochain : ${g.soon.map(k => ATTACH[k].name).join(', ')}` : 'Tous ses accessoires sont débloqués'}</small></div>`; };
  const at = () => seen ?? L().index;
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };

  // ---------------------------------------------------------------- the five classes
  function drawClass() {
    if (seen !== null && !L().slotLock(seen)) seen = null; // it has just opened
    const i = at(), all = L().classes, c = all[i], shut = L().slotLock(i);
    if (tabs.children.length !== all.length) tabs.innerHTML = SLOT_ORDER.map(k => `<button data-i="${k}"><img alt=""><b></b><small></small></button>`).join('');
    for (const b of tabs.children) { const k = +b.dataset.i, lock = L().slotLock(k), im = b.querySelector('img'); put(im, all[k].primary, all[k].attach);
      b.title = b.querySelector('b').textContent = all[k].name; b.querySelector('small').innerHTML = lock ? `${PAD}Niveau ${lock.need}` : WEAPONS[all[k].primary].name; b.classList.toggle('shut', !!lock); mark(b, k === i); }
    $('.nv-cls').classList.toggle('shut', !!shut); for (const b of $$('.nv-cmain, .nv-cslots button, .nv-cperks button')) b.disabled = !!shut; name.disabled = !!shut;
    $('.nv-cshut').innerHTML = shut ? `${PAD}<span><b>Niveau ${shut.need}</b> Cette classe s'ouvre en même temps que l'arme ${WEAPONS[shut.weapon].name}. Vous êtes au niveau ${shut.have}.</span>` : '';
    if (document.activeElement !== name) name.value = c.name;
    const m = $('.nv-cmain'); put(m.querySelector('img'), c.primary, c.attach); if (m.dataset.id !== `${i}${c.primary}`) { m.dataset.id = `${i}${c.primary}`; const im = m.querySelector('img'); im.classList.remove('in'); void im.offsetWidth; im.classList.add('in'); }
    m.querySelector('b').textContent = WEAPONS[c.primary].name; m.querySelector('.nv-eq').innerHTML = worn(c.primary, c.attach) || 'Sans accessoire';
    put($('.nv-cslots [data-slot=knife] img'), 'knife'); $('.nv-cslots [data-slot=knife] b').textContent = camoOf('knife') ? camoName(camoOf('knife')) : 'Sans camouflage'; // the same knife for every class: only its look changes
    for (const b of $$('.nv-cslots button:not([data-slot=knife], [data-slot=streaks])')) { const s = b.dataset.slot; b.querySelector('.pic').innerHTML = picOf(s, c[s]); b.querySelector('b').textContent = nameOf(s, c[s]); b.querySelector('small').textContent = slotName(s) + waits(s); }
    for (const b of $$('.nv-cperks button')) { const s = b.dataset.slot, w = L().wanted(i)[s]; b.querySelector('.pic').innerHTML = picOf(s, c[s]); b.querySelector('b').textContent = nameOf(s, c[s]); b.title = PERK_OF[c[s]].text; b.querySelector('small').textContent = PERK_SLOTS[s] + (w !== c[s] ? ` (${nameOf(s, w)} au niveau ${PERK_OF[w].level})` : ''); }
    $('.nv-cslots .nv-eq').innerHTML = worn(c.secondary, c.attach2);
    const f = byPrice(c.streaks), w = $('.nv-cslots [data-slot=streaks]'); w.querySelector('.pic').innerHTML = f.map(r => `<span class="nv-rwi">${r.icon}</span>`).join(''); w.querySelector('b').textContent = f.map(r => r.short || r.name).join(', ') || 'Aucune';
    m.querySelector('small').textContent = SLOTS.primary + waits('primary');
    fill();
  }
  // the class keeps what it asks for: a locked weapon is replaced by a close one until the level is reached
  const waits = s => { const w = !isItem(s) && !isPerk(s) && L().wanted?.(at())?.[s]; return w && w !== L().classes[at()][s] ? ` (${nameOf(s, w)} au niveau ${L().lockOf(w)})` : ''; };

  // ---------------------------------------------------------------- what a slot can hold
  const inSlot = () => (long() ? L().items.filter(d => d.cat === cat && (slot === 'primary' || d.id !== L().current.primary)).map(d => d.id) : isPerk(slot) ? perksIn(slot).map(p => p.id) : slot === 'secondary' ? PISTOLS : slot === 'lethal' ? LETHALS : TACTICALS);
  function drawSlot() {
    const c = L().current, used = Object.keys(CATS).filter(k => L().items.some(d => d.cat === k));
    $('.nv-slot h2').textContent = slotName(slot); $('.nv-slot .nv-hd p').textContent = c.name;
    cats.hidden = !long(); cats.innerHTML = used.map(k => `<button data-cat="${k}" class="${k === cat ? 'on' : ''}" aria-pressed="${k === cat}">${CATS[k]}</button>`).join('');
    list.classList.toggle('items', isItem(slot) || isPerk(slot));
    if (slot === 'streaks') { // several at once, so the page stays open, and a chosen one is taken off by the same click; the nuke is not a choice: not listed
      list.innerHTML = byPrice(CHOICES).map(r => { const on = c.streaks.includes(r.id); return `<button data-w="${r.id}" class="${on ? 'on' : ''}" aria-pressed="${on}"><span class="nv-rwi">${r.icon}</span><b>${r.name}</b><small>${r.kills - (c.perk2 === 'raccourci' ? 1 : 0)} éliminations</small></button>`; }).join('');
      look = CHOICES.includes(look) ? look : (byPrice(c.streaks)[0] || REWARDS[0]).id; describe(look); return;
    }
    list.innerHTML = inSlot().map(id => { const lock = lockOf(ctx, isPerk(slot) ? 'perk' : isItem(slot) ? 'item' : 'weapon', id); return `<button data-w="${id}" class="${id === c[slot] ? 'on' : ''}${lock ? ' locked' : ''}" aria-pressed="${id === c[slot]}">${picOf(slot, id)}<b>${nameOf(slot, id)}</b>${lockTag(lock)}</button>`; }).join('');
    look = inSlot().includes(c[slot]) ? c[slot] : inSlot()[0]; describe(look);
  }
  function describe(id) {
    if (!id) { view.innerHTML = ''; return; }
    if (slot === 'streaks') {
      const r = REWARD[id], keys = SLOT_KEYS.map(k => `<kbd>${esc(ctx.input.binds?.label(k) ?? '')}</kbd>`);
      view.innerHTML = `<div class="big"><span class="nv-rwi">${r.icon}</span></div><h3>${r.name}</h3><p>${r.text}</p><p class="k">À ${r.kills - (L().current.perk2 === 'raccourci' ? 1 : 0)} éliminations sans mourir. Deux assistances comptent pour une élimination.</p><p class="k">${keys[0]} lance la première série prête, puis les suivantes. ${keys[1]} ${keys[2]} ${keys[3]} lancent la 2e, la 3e ou la 4e avant.</p><p class="k">Une fois obtenue, elle ne revient qu'après avoir obtenu les autres séries de la classe, ou après une mort.</p><p class="k">${L().current.streaks.includes(id) ? 'Dans la classe : cliquez pour la retirer.' : L().current.streaks.length < PICKS ? 'Cliquez pour l\'ajouter.' : 'Cliquez pour l\'ajouter à la place de la plus ancienne choisie.'} ${PICKS} séries au plus par classe, et la nuke à ${REWARD.nuke.kills} éliminations en plus.</p>`;
    } else if (isPerk(slot)) {
      const P = PERK_OF[id];
      view.innerHTML = `<div class="big">${P.icon}</div><h3>${P.name}</h3><p>${P.text}</p>${lockLine(lockOf(ctx, 'perk', id))}<p class="k">Un atout de chaque groupe par classe, actif tant que vous êtes en vie. Pas en Course aux armes ni en Infecté.</p>`;
    } else if (isItem(slot)) {
      const I = ITEMS[id], n = I.n, sd = countFor(id, 'sd'), key = ctx.input.binds?.label(slot === 'lethal' ? 'KeyV' : 'KeyG') ?? '';
      view.innerHTML = `<div class="big">${ITEM_ICONS[id]}</div><h3>${I.name}</h3><p>${I.text}</p><p class="k">${n} par vie${sd !== n ? `, ${sd} en Recherche & Destruction` : ''}. Touche <kbd>${esc(key)}</kbd></p>`;
    } else {
      const d = WEAPONS[id];
      view.innerHTML = `<div class="pic">${gunImg(id, ofClass(slot, id), 'in')}</div><h3>${d.name}</h3><p class="k">${cap(d.label)}. ${cap(d.blurb).replaceAll(' · ', ', ')}</p>${lockLine(lockOf(ctx, 'weapon', id)) || gunLine(id)}${statList(id, ofClass(slot, id))}`;
      fill();
    }
  }

  // ---------------------------------------------------------------- the weapon
  const shot = $('.nv-gunpic img'), three = createPreview($('.nv-gunpic canvas'), () => $('.nv-gunpic').classList.add('three')); // the photo until the model is there
  const inHand = () => (BLADES[held] ? held : L().current[held]);
  function drawGun() {
    const c = L().current, id = inHand(), blade = BLADES[id], d = WEAPONS[id], shown = TABS.filter(t => !t.ready || t.ready(ctx, id)), T = shown.find(t => t.id === tab) || shown[0];
    $('.nv-gunp h2').textContent = blade || d.name; $('.nv-gunp .nv-hd p').textContent = blade ? 'Le même dans toutes les classes' : `${cap(d.label)}, classe ${c.name}`;
    const other = blade && Object.keys(BLADES).find(k => k !== id), swap = $('.nv-swap'); swap.dataset.slot = other || held; swap.textContent = blade ? `Voir : ${BLADES[other].toLowerCase()}` : held === 'primary' || c.double ? "Changer d'arme" : 'Changer de pistolet';
    if (shot.dataset.id !== id) { shot.dataset.id = id; shot.src = pic(id); shot.parentElement.classList.remove('three'); }
    const att = ofClass(held, id), view3 = (camo, a) => { const f = fitAttach(id, a); if (page === 'gun' && inHand() === id) three.show(id, camo, some(f) ? f : null); };
    view3(camoOf(id), att); three.run(() => page === 'gun' && $('.nv-gunpic').offsetParent !== null);
    $('.nv-gstats').innerHTML = blade ? '' : gunLine(id) + statList(id, att);
    gtabs.innerHTML = shown.map(t => `<button data-tab-gun="${t.id}" class="${t === T ? 'on' : ''}" aria-pressed="${t === T}">${t.name}${t.note ? ` <small>${t.note(ctx, id)}</small>` : ''}</button>`).join('');
    box.onclick = box.onpointerover = box.onpointerleave = null; box.innerHTML = ''; T?.render(box, { ctx, weapon: id, index: L().index, changed: drawGun, show: k => view3(k, att), tryOn: a => view3(camoOf(id), a) }); // looks at a camouflage or at attachments without choosing
  }

  const draw = () => { if (page === 'slot') drawSlot(); else if (page === 'gun') drawGun(); else drawClass(); };
  function open(p) { page = p; seen = null; draw(); }

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.parentElement === tabs) { const i = +b.dataset.i; seen = L().slotLock(i) ? i : null; L().select(i); drawClass(); } // a closed one is only looked at
    else if (b.dataset.slot) { const s = b.dataset.slot; // a weapon has a page of its own, an item is chosen at once
      if (BLADES[s] && page === 'gun') { held = s; drawGun(); } else if (isGun(s) && !b.classList.contains('nv-swap')) { held = s; menu.goto('gun'); } else { slot = s; if (long()) cat = L().items.find(d => d.id === L().current[s])?.cat || cat; menu.goto('slot'); } }
    else if (b.dataset.cat) { cat = b.dataset.cat; drawSlot(); cats.querySelector('.on')?.focus({ preventScroll: true }); }
    else if (b.dataset.tabGun) { tab = b.dataset.tabGun; drawGun(); gtabs.querySelector('.on')?.focus({ preventScroll: true }); }
    else if (b.parentElement === list && slot === 'streaks') { const id = look = b.dataset.w; const s = L().current.streaks; L().edit(L().index, { streaks: s.includes(id) ? s.filter(x => x !== id) : [...s, id].slice(-PICKS) }); drawSlot(); list.querySelector(`[data-w=${id}]`)?.focus({ preventScroll: true }); }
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
