// Classes in the menus: the choice on the home page (which class to play) and the « Classes » page (name, primary weapon, its
// attachments, pistol, lethal and tactical item, kill streak rewards of each). The data and its saving are in weapon/loadout.js.
import { WEAPONS } from '../weapon/index.js';
import { PISTOLS, NAME_MAX } from '../weapon/loadout.js';
import { SLOTS as PARTS, ATTACH, ATTACH_ICONS, optionsFor, fitAttach, namesOf, withAttach } from '../weapon/attachments.js';
import { gunOf, killsTo } from '../career/unlocks.js';
import { ITEMS, ITEM_ICONS, LETHALS, TACTICALS, countFor } from '../gear/items.js';
import { REWARDS, REWARD, PICKS } from '../game/streakInfo.js';

const pic = id => `${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${id}.webp`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LOCK = '<svg class="nv-lock" viewBox="0 0 16 18" aria-hidden="true"><path d="M4 8V5.500a4 4 0 0 1 8 0V8" fill="none" stroke="currentColor" stroke-width="2"/><rect x="2" y="8" width="12" height="9" rx="1.500" fill="currentColor"/></svg>';
const cap = t => t.charAt(0) + t.slice(1).toLowerCase();
const CATS = { rifle: 'Fusils', sniper: 'Précision', smg: 'Pistolets-mitrailleurs', heavy: 'Lourdes' };
const SLOTS = [['primary', 'Arme principale'], ['attach', 'Accessoires'], ['secondary', 'Pistolet'], ['lethal', 'Équipement létal'], ['tactical', 'Équipement tactique'], ['streaks', 'Séries d\'éliminations']];
const byPrice = ids => REWARDS.filter(r => ids.includes(r.id));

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
  let slot = 'primary', shown = '', part = null, peek = null, prize = null; // prize: kill streak reward last clicked, described under the list; part: attachment last chosen, described under the list; peek: locked weapon being looked at
  // locked by the level of the profile (career/unlocks.js): can be looked at, not taken
  // gun: the weapon whose level unlocks this attachment; none for a weapon, unlocked by the level of the player
  const lockTag = (id, gun) => { const n = L().lockOf(id, gun); return n ? `<em class="lk">${LOCK}Niveau ${n}</em>` : ''; }, lockCls = (id, gun) => (L().lockOf(id, gun) ? ' lock' : '');
  const lockLine = id => { const n = L().lockOf(id); return n ? `<p class="lk">${LOCK}Se débloque au niveau ${n}. Vous êtes au niveau ${L().level}.</p>` : ''; };
  const partLine = (id, gun) => { const n = L().lockOf(id, gun), k = n && killsTo(L().profile, gun, n); return n ? `<p class="lk">${LOCK}Se débloque quand cette arme atteint le niveau ${n} : encore ${k} élimination${k > 1 ? 's' : ''}.</p>` : ''; };
  const gunLine = id => { const g = gunOf(L().profile, id); return g.max > 1 ? `<p class="nv-wlvl">Niveau de l'arme <b>${g.level} / ${g.max}</b><i style="--k:${(g.k * 100).toFixed(0)}%"></i>${g.next ? `<small>Prochain : ${ATTACH[g.next.id].name}</small>` : '<small>Tous ses accessoires sont débloqués</small>'}</p>` : ''; };

  const stats = (id, att) => { // SR-8: damage by body part, 150 in the chest
    const d = withAttach(WEAPONS[id], att), dmg = id === 'sniper' ? 150 : (d.dmg || 0) * (d.pellets || 1), rpm = Math.round(60 / d.interval), load = d.reloadTac || (d.shell ? d.shell.start + d.shell.per * d.magSize + d.shell.end : 0);
    return [['Dégâts par tir', d.pellets ? `${d.pellets} × ${d.dmg}` : dmg, Math.min(1, dmg / 150)], ['Cadence', `${rpm} / min`, Math.min(1, rpm / 800)], ['Chargeur', `${d.magSize} coups`, Math.min(1, d.magSize / 60)], ['Rechargement', `${load.toFixed(1).replace('.', ',')} s`, Math.max(0.08, 1 - load / 7)]];
  };
  const isItem = s => s === 'lethal' || s === 'tactical';
  const nameOf = (s, id) => (isItem(s) ? ITEMS[id].name : WEAPONS[id].name), picOf = (s, id) => (isItem(s) ? ITEM_ICONS[id] : `<img alt="" src="${pic(id)}">`);
  const cards = (s, ids) => `<div>${ids.map(id => `<button data-w="${id}" class="${lockCls(id)}">${picOf(s, id)}<b>${nameOf(s, id)}</b>${lockTag(id)}</button>`).join('')}</div>`;
  // attachments: one group per place on the weapon, « Aucun » first
  const attachList = c => { const f = fitAttach(c.primary, c.attach);
    return PARTS.map(([s, n]) => { const o = optionsFor(c.primary, s); return o.length ? `<div class="g ${s}"><h3>${n}</h3><div>${[null, ...o].map(k => `<button data-part="${s}" data-w="${k || ''}" class="${(f[s] || null) === k ? 'on' : ''}${k ? lockCls(k, c.primary) : ''}" aria-pressed="${(f[s] || null) === k}">${k ? ATTACH_ICONS[k] : '<i class="none"></i>'}<b>${k ? ATTACH[k].name : 'Aucun'}</b>${k ? lockTag(k, c.primary) : ''}</button>`).join('')}</div></div>` : ''; }).join(''); };
  function buildList(c) {
    const key = slot === 'attach' ? `attach ${c.primary} ${JSON.stringify(c.attach)} ${gunOf(L().profile, c.primary).level}` : `${slot} ${L().level}`;
    if (shown === key) return; shown = key; list.classList.toggle('parts', slot === 'attach');
    if (slot === 'attach') { // rebuilt at each choice: the keyboard and the pad keep their place
      const at = list.contains(document.activeElement) ? document.activeElement.dataset : null;
      list.classList.remove('items'); $('.nv-cedit h2').textContent = `Accessoires · ${WEAPONS[c.primary].name}`; list.innerHTML = attachList(c);
      if (at) list.querySelector(`[data-part="${at.part}"][data-w="${at.w}"]`)?.focus(); return;
    }
    list.classList.toggle('items', isItem(slot) || slot === 'streaks'); $('.nv-cedit h2').textContent = SLOTS.find(s => s[0] === slot)[1];
    if (slot === 'streaks') { // the nuke is not a choice: shown last, always on
      list.innerHTML = `<div class="g rw"><div>${REWARDS.map(r => `<button data-w="${r.id}"><span class="nv-rwi">${r.icon}</span><b>${r.name}</b><small>${r.kills} éliminations${r.id === 'nuke' ? '<br>toujours disponible' : ''}</small></button>`).join('')}</div></div>`; return;
    }
    list.innerHTML = slot === 'primary' ? Object.entries(CATS).map(([c, n]) => { const g = L().items.filter(d => d.cat === c); return g.length ? `<div class="g"><h3>${n}</h3>${cards(slot, g.map(d => d.id))}</div>` : ''; }).join('')
      : `<div class="g">${cards(slot, slot === 'secondary' ? PISTOLS : slot === 'lethal' ? LETHALS : TACTICALS)}</div>`;
  }
  const statList = (id, att) => { const base = att ? stats(id) : null; return `<dl class="nv-wstats">${stats(id, att).map(([l, v, k], i) => `<div${base && base[i][1] !== v ? ' class="ch"' : ''}><dt>${l}</dt><dd>${v}</dd><i style="--k:${(k * 100).toFixed(0)}%"></i></div>`).join('')}</dl>`; };
  function detail(id) {
    const c = L().current;
    if (slot === 'attach') {
      const f = fitAttach(c.primary, c.attach), k = part && optionsFor(c.primary, ATTACH[part].slot).includes(part) && (f[ATTACH[part].slot] === part || L().lockOf(part, c.primary)) ? part : Object.values(f).find(Boolean);
      view.innerHTML = `<div class="pic"><img alt="" src="${pic(c.primary)}"></div><div class="tx"><h3>${k ? ATTACH[k].name : WEAPONS[c.primary].name}</h3><p>${k ? ATTACH[k].text : 'Un accessoire par emplacement.'}</p>${k ? partLine(k, c.primary) : ''}${gunLine(c.primary)}${statList(c.primary, c.attach)}</div>`;
    } else if (slot === 'streaks') {
      const r = REWARD[prize] || byPrice(c.streaks)[0], key = ctx.input.binds?.label(r.code) ?? '';
      view.innerHTML = `<div class="big"><span class="nv-rwi">${r.icon}</span></div><div class="tx"><h3>${r.name}</h3><p>${r.text}</p><p class="k">Toutes les ${r.kills} éliminations sans mourir · touche <kbd>${esc(key)}</kbd></p><p class="k">${PICKS} séries par classe : une nouvelle prend la place de la plus ancienne choisie. La nuke est toujours disponible.</p></div>`;
    } else if (isItem(slot)) {
      const I = ITEMS[id], n = I.n, sd = countFor(id, 'sd'), key = ctx.input.binds?.label(slot === 'lethal' ? 'KeyV' : 'KeyG') ?? '';
      view.innerHTML = `<div class="big">${ITEM_ICONS[id]}</div><div class="tx"><h3>${I.name}</h3><p>${I.text}</p><p class="k">${n} par vie${sd !== n ? `, ${sd} en Recherche & Destruction` : ''} · touche <kbd>${esc(key)}</kbd></p></div>`;
    } else {
      const d = WEAPONS[id];
      view.innerHTML = `<div class="pic"><img alt="" src="${pic(id)}"></div><div class="tx"><h3>${d.name}</h3><p class="k">${cap(d.label)} · ${d.blurb}</p>${lockLine(id)}${L().lockOf(id) ? '' : gunLine(id)}${statList(id, slot === 'primary' ? c.attach : null)}</div>`;
    }
    view.classList.toggle('item', isItem(slot) || slot === 'streaks');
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
      if (s === 'streaks') { const f = byPrice(c.streaks); b.querySelector('.pic').innerHTML = f.map(r => `<span class="nv-rwi">${r.icon}</span>`).join(''); b.querySelector('b').textContent = f.map(r => r.short || r.name).join(', '); continue; }
      b.querySelector('.pic').innerHTML = picOf(s, c[s]); b.querySelector('b').textContent = nameOf(s, c[s]);
      const w = isItem(s) ? c[s] : L().wanted(i)[s]; b.querySelector('small').textContent = SLOTS.find(x => x[0] === s)[1] + (w !== c[s] ? ` · ${nameOf(s, w)} au niveau ${L().lockOf(w)}` : ''); }
    buildList(c); if (slot !== 'attach') for (const b of list.querySelectorAll('button')) mark(b, slot === 'streaks' ? c.streaks.includes(b.dataset.w) || b.dataset.w === 'nuke' : b.dataset.w === c[slot]);
    detail(peek && L().lockOf(peek) ? peek : c[slot]);
  }
  for (const box of [picks, tabs]) box.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { peek = null; L().select(+b.dataset.i); } });
  $('.nv-cslots').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { slot = b.dataset.slot; peek = null; refresh(); } });
  list.addEventListener('click', e => { const b = e.target.closest('button'), id = b?.dataset.w; if (!b) return;
    if (slot === 'attach') { part = id || null; if (id && L().lockOf(id, L().current.primary)) { refresh(); return; } L().edit(L().index, { attach: { ...L().current.attach, [b.dataset.part]: id || null } }); refresh(); return; }
    if (slot === 'streaks') { prize = id; if (id !== 'nuke') L().edit(L().index, { streaks: [...L().current.streaks.filter(x => x !== id), id].slice(-PICKS) }); refresh(); return; }
    if (!id) return; peek = L().lockOf(id) ? id : null; if (!peek) L().edit(L().index, { [slot]: id }); refresh(); });
  // typing must not reach the keys of the menu and of the game (M = mute…); an empty name gives the default one back
  name.addEventListener('keydown', e => { if (e.code === 'Enter') name.blur(); if (!['ArrowUp', 'ArrowDown', 'Escape'].includes(e.code)) e.stopPropagation(); else name.blur(); });
  name.addEventListener('input', () => { if (name.value.trim()) L().edit(L().index, { name: name.value }); });
  name.addEventListener('blur', () => { L().edit(L().index, { name: name.value }); name.value = L().current.name; });
  ctx.events.on('loadout:change', refresh); ctx.events.on('keys:changed', refresh);
  refresh();
  return { refresh };
}
