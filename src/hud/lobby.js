// Page « lobby »: who is there, the vote for the map, then « Rejoindre la partie ». While it is open it is the first page of the menu.
// The lobby itself, without DOM: multiplayer/lobby.js. Its settings are the page « Paramètres » (hud/menu.js, hud/botsetup.js).
// See docs/decisions/multiplayer.md.
import './lobby.css';
import { MAPS, MAP, RESUME, reloadMap } from '../world/maps/index.js';
import { levelOf, rankOf } from '../career/levels.js';
import { createLobby } from '../multiplayer/lobby.js';
import { insignia } from './insignia.js';
import { challengesList } from './challenges.js';

const ASSET = f => `${import.meta.env?.BASE_URL ?? './'}assets/ui/${f}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nameOf = id => MAPS.find(m => m.id === id)?.name || '';
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

const SKILL = { easy: 'Recrue', normal: 'Normal', veteran: 'Vétéran' };
// Calling card of a player, 4:1, for p.name / p.skill (a bot) or p.me. Empty until hud/cards/ is in the game.
const callingCard = () => '';

export const lobbyPage = `<section class="nv-page nv-lobby" data-page="lobby">
      <div class="nv-list">
        <button class="nv-bk" data-act="back">Quitter</button><h1></h1>
        <button class="lk-arms" data-act="goto" data-page="arms"><b>Classe</b><small></small></button>
        <button data-act="goto" data-page="career"><b>Profil</b><small></small></button>
        <button class="lk-rules" data-act="goto" data-page="rules"><b>Paramètres</b><small></small></button>
        <p class="vt" role="status"><span></span><b class="nv-num"></b></p>
        <div class="maps"></div>
        <button class="nv-play" data-lobby="join"></button>
      </div>
      <aside class="todo" aria-label="Défis en cours"></aside>
      <div class="who"><p class="st"></p><div class="rows"></div><p class="n"></p><div class="pc" hidden></div></div>
    </section>`;

// h: { menu, modeName, lineup(), hasRoom(map), setMap(id) saves, apply() sends the settings to the game, start(watch), quit(), main() }
export function createLobbyUi(ctx, root, h) {
  const page = root.querySelector('.nv-lobby'), $ = s => page.querySelector(s), rows = $('.rows'), maps = $('.maps'), watchBox = root.querySelector('[data-set="watch"]');
  let L = null, timer = 0, last = 0, watch = false, wanted = '', shown = null;
  const me = () => ctx.player.name, forMode = m => !m.modes || m.modes.includes(L.mode), loaded = () => L.map === MAP.id;
  const make = mode => createLobby({ mode, me, lineup: h.lineup, maps: () => MAPS.filter(m => forMode(m) && h.hasRoom(m)).map(m => m.id), on });
  const onPage = () => page.classList.contains('on') && page.offsetParent !== null;

  // the clock: real time, since the game is paused; it waits while the player is in the settings, the classes or the profile
  function run(on) {
    clearInterval(timer); timer = 0; if (!on) return;
    last = performance.now(); timer = setInterval(() => { const t = performance.now(), dt = Math.min(2, (t - last) / 1000); last = t; if (onPage()) L.tick(dt); }, 200);
  }
  function enter(mode) { L = make(mode); watch = false; wanted = key(); reflect(); run(true); h.menu.home(); }
  function close() { L = null; watch = false; run(false); h.apply(); }
  function leave() { close(); h.menu.leftLobby(); }
  function on(what) {
    if (what === 'phase' && L.phase === 'ready') { run(false); h.setMap(L.map); if (loaded()) h.apply(); else setTimeout(() => { if (L?.phase === 'ready') reloadMap({ page: 'lobby', watch, ...L.save() }); }, 600); }
    if (what === 'second' && L.phase === 'vote' && L.left <= 5) ctx.audio?.playUi?.('hover');
    if (what === 'phase' && L.phase === 'chosen') ctx.audio?.playUi?.('click');
    render(what);
  }
  function join() { // again while 'match': the browser refused the mouse the first time
    if (!L || !loaded() || (L.phase !== 'ready' && L.phase !== 'match')) return;
    L.phase = 'match'; h.start(watch);
  }
  function again() { h.quit(); L.again(); h.apply(); run(true); h.main(); }
  function quit() { h.quit(); close(); h.main(); }

  // ---------------------------------------------------------------- drawing. Buttons stay the same elements, so that the focus stays too
  const drawn = new Map(), players = new Map(); // seat -> [signature, row]; row -> player
  const row = p => `<span class="nv-lvl">${insignia(p.level, true)}</span><b>${esc(p.name)}</b>`;
  // who is under the mouse or the focus: calling card, level, and how well a bot plays. Beside the row, over the list when there is no room
  const card = $('.pc'), who = $('.who');
  function details(el) {
    const p = el && players.get(el); shown = p ? el : null; card.hidden = !p; if (!p) return;
    card.innerHTML = `<div class="cc">${callingCard(p)}</div><div class="id"><span class="nv-lvl">${insignia(p.level, true)}</span><div><b>${esc(p.name)}</b><span>Niveau ${p.level}, ${rankOf(p.level)}</span></div>${p.me ? '' : `<em class="${p.skill}">${SKILL[p.skill]}</em>`}</div>`;
    const W = who.getBoundingClientRect(), r = el.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight, L0 = $('.nv-list').getBoundingClientRect(), beside = L0.right < W.left + 1 && r.left - L0.right >= w + 12;
    const y = beside ? r.top + r.height / 2 - h / 2 : r.bottom + 6 + h > Math.min(W.bottom, innerHeight) ? r.top - h - 6 : r.bottom + 6;
    card.style.left = `${beside ? r.left - W.left - w - 12 : Math.min(r.left - W.left, W.width - w)}px`; card.style.top = `${Math.max(beside ? 0 : -W.top, Math.min(y - W.top, W.height - h))}px`;
  }
  function renderRows() {
    const seen = shown;
    const bots = L.players(), mine = { seat: '', me: true, name: me(), level: levelOf(ctx.career?.profile?.xp).level, side: bots[0]?.side === 'all' ? 'all' : 'us' };
    const list = watch ? bots : [mine, ...bots], split = L.phase === 'ready' || L.phase === 'match', n = L.size - (watch ? 1 : 0), empty = Math.max(0, n - list.length);
    const place = (box, all) => { // same order, only what changed is written
      const want = all.map(p => { const sig = p.name + p.level + p.skill; let d = drawn.get(p.seat); if (!d || d[0] !== sig) { const e = document.createElement('button'); e.className = 'pl' + (p.me ? ' me' : ''); e.innerHTML = row(p); e.style.setProperty('--d', Math.random().toFixed(2)); e.setAttribute('aria-label', `${p.name}, niveau ${p.level}${p.me ? '' : `, ${SKILL[p.skill]}`}`); d = [sig, e]; drawn.set(p.seat, d); } players.set(d[1], p); return d[1]; });
      want.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); while (box.children.length > want.length) box.lastChild.remove();
    };
    const cols = split && mine.side !== 'all' ? ['us', 'them'] : ['all'], sig = cols.join(); if (rows.dataset.cols !== sig) { details(null); rows.classList.toggle('deal', cols.length > 1); rows.dataset.cols = sig; rows.innerHTML = cols.map(c => `<div class="col ${c}">${c === 'all' ? '' : `<h3>${c === 'us' ? 'Votre équipe' : 'Adversaires'}</h3>`}<div></div></div>`).join(''); }
    cols.forEach((c, i) => place(rows.children[i].lastChild, c === 'all' ? list : list.filter(p => p.side === c)));
    if (cols.length === 1) for (let i = 0; i < empty; i++) rows.firstChild.lastChild.insertAdjacentHTML('beforeend', '<div class="pl wait"><b>Recherche…</b></div>');
    const most = cols.length > 1 ? Math.max(...cols.map(c => list.filter(p => p.side === c).length)) : n; rows.style.setProperty('--n', most); rows.classList.toggle('many', cols.length === 1 && n > 24); rows.classList.toggle('crowd', n > 24);
    $('.who .st').textContent = split ? (cols.length > 1 ? 'Les équipes sont formées.' : 'Tout le monde est là.') + (watch ? ' Vous regardez.' : '') : empty ? `Il manque ${plural(empty, 'joueur')}…` : 'Le lobby est complet.';
    $('.who .n').innerHTML = `<b>${list.length}</b>/${n} joueurs`;
    if (seen) details(seen.isConnected ? seen : null); // the rows may have moved
  }
  function renderMaps() {
    const ids = MAPS.filter(forMode), n = L.counts(), done = L.phase !== 'vote', sig = ids.map(m => m.id).join();
    if (maps.dataset.sig !== sig) { maps.dataset.sig = sig; maps.innerHTML = ids.map(m => `<button data-map="${m.id}"><img alt="" src="${ASSET(`maps/${m.id}.jpg`)}"><b>${m.name}</b><small></small></button>`).join(''); }
    ids.forEach((m, i) => { const b = maps.children[i], room = m.id in n, mine = L.mine === m.id;
      b.disabled = !room || L.phase !== 'vote'; b.classList.toggle('on', mine && !done); b.classList.toggle('won', done && L.map === m.id); b.classList.toggle('full', !room); b.classList.toggle('open', L.phase === 'vote' && room); b.setAttribute('aria-pressed', String(mine));
      b.querySelector('small').textContent = !room ? 'Trop petite pour vos paramètres' : mine ? 'Votre choix' : n[m.id] ? plural(n[m.id], 'vote') : ''; });
  }
  const counting = () => L.phase === 'vote' && L.mine !== null;
  function clock() { $('.vt span').textContent = counting() ? 'La partie se lance dans' : L.phase === 'vote' ? 'Votez pour la carte' : L.phase === 'chosen' ? `${nameOf(L.map)} est choisie` : 'Carte de la partie'; $('.vt b').textContent = counting() ? Math.max(0, Math.ceil(L.left)) : ''; $('.vt').classList.toggle('late', counting() && L.left <= 5); }
  function render(what = 'phase') {
    if (!L) return;
    if (what === 'second') { clock(); return; }
    renderRows(); if (what === 'players') return;
    renderMaps(); clock(); if (what === 'vote') return;
    const ready = L.phase === 'ready' || L.phase === 'match', go = $('.nv-play');
    page.dataset.phase = ready ? 'ready' : L.phase; $('h1').textContent = h.modeName(L.mode);
    $('[data-page="career"] small').textContent = me(); $('.lk-rules small').textContent = h.menu.summary();
    $('.todo').innerHTML = challengesList(ctx);
    go.hidden = !ready; go.disabled = !loaded(); go.textContent = !loaded() ? 'Chargement de la carte…' : watch ? 'Regarder la partie' : 'Rejoindre la partie';
  }
  const reflect = () => { for (const b of watchBox.children) b.classList.toggle('on', b.dataset.v === String(+watch)); };
  const key = () => JSON.stringify([h.lineup(), MAPS.filter(h.hasRoom).map(m => m.id), h.menu.summary()]);

  // the mouse, the focus of the gamepad and of the arrow keys, a finger
  for (const [t, f] of [['pointerover', e => details(e.target.closest('.pl'))], ['focusin', e => details(e.target.closest('.pl'))], ['focusout', () => details(null)], ['click', e => details(e.target.closest('.pl'))]]) rows.addEventListener(t, f);
  rows.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') details(document.activeElement?.closest?.('.pl')); }); rows.addEventListener('scroll', () => details(null), { passive: true });
  maps.addEventListener('click', e => { const b = e.target.closest('button'); if (b) L?.vote(b.dataset.map); });
  $('.nv-play').addEventListener('click', join);
  watchBox.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v && L) { watch = v === '1'; reflect(); h.apply(); } });
  ctx.events.on('career:profile', () => render());

  if (RESUME?.page === 'lobby' && RESUME.map === MAP.id) { L = make(RESUME.mode); L.load(RESUME); watch = !!RESUME.watch; reflect(); }

  return {
    enter, leave, render, get open() { return !!L; }, get room() { return L; }, get watch() { return watch; },
    get playing() { return L?.phase === 'match'; },
    // the lobby whose players are in the game: once its map is loaded
    get bots() { return L && loaded() && (L.phase === 'ready' || L.phase === 'match') ? L : null; },
    sync() { if (!L || L.phase === 'match') return; const k = key(); if (k === wanted) return; wanted = k; L.sync(); }, // called after every change of the settings
    // buttons of the menus that mean something else with a lobby. true: done
    act(a, state) {
      if (!L) return false;
      if (state === 'main') { if (a === 'play') join(); return a === 'play' || a === 'watch'; }
      if (L.phase !== 'match') return false;
      if (a === 'replay') again(); else if (a === 'modes') quit(); else return a === 'restart';
      return true;
    },
  };
}
