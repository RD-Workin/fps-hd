// Page « lobby »: who is there, the vote for the map, then « Rejoindre la partie ». While it is open it is the first page of the menu.
// The lobby itself, without DOM: multiplayer/lobby.js. Its settings are the page « Paramètres » (hud/menu.js, hud/botsetup.js).
// See docs/decisions/multiplayer.md.
import './lobby.css';
import { MAPS, MAP, RESUME, reloadMap } from '../world/maps/index.js';
import { levelOf } from '../career/levels.js';
import { createLobby } from '../multiplayer/lobby.js';
import { swatch } from '../weapon/camoskin.js';
import { insignia } from './insignia.js';

const ASSET = f => `${import.meta.env?.BASE_URL ?? './'}assets/ui/${f}`;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nameOf = id => MAPS.find(m => m.id === id)?.name || '';
const plural = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

// Calling card of a player, 4:1, for p.name / p.skill (a bot) or p.me. Empty until hud/cards/ is in the game.
const callingCard = () => '<span class="cc"></span>';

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
      <div class="who"><p class="st"></p><div class="rows"></div><p class="n"></p></div>
    </section>`;

// h: { menu, modeName, lineup(), hasRoom(map), setMap(id) saves, apply() sends the settings to the game, start(watch), quit(), main() }
export function createLobbyUi(ctx, root, h) {
  const page = root.querySelector('.nv-lobby'), $ = s => page.querySelector(s), rows = $('.rows'), maps = $('.maps'), watchBox = root.querySelector('[data-set="watch"]');
  let L = null, timer = 0, last = 0, watch = false, wanted = '';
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
  const drawn = new Map(); // seat -> [signature, row]
  const row = (p, mine) => `${callingCard(p)}<span class="nv-lvl">${insignia(p.level, true)}</span><b>${esc(p.name)}</b>${p.camo ? `<img class="cm" alt="" title="Camouflage" src="${swatch(p.camo)}">` : ''}<i title="${mine ? 'Vous avez' : 'A'} voté">✓</i>`;
  function renderRows() {
    const bots = L.players(), mine = { seat: '', me: true, name: me(), level: levelOf(ctx.career?.profile?.xp).level, vote: L.mine, side: bots[0]?.side === 'all' ? 'all' : 'us' };
    const list = watch ? bots : [mine, ...bots], split = L.phase === 'ready' || L.phase === 'match', n = L.size - (watch ? 1 : 0), empty = Math.max(0, n - list.length);
    const place = (box, all) => { // same order, only what changed is written
      const want = all.map(p => { const sig = p.name + p.level + p.camo + p.side; let d = drawn.get(p.seat); if (!d || d[0] !== sig) { const e = document.createElement('div'); e.className = 'pl' + (p.me ? ' me' : ''); e.innerHTML = row(p, p.me); d = [sig, e]; drawn.set(p.seat, d); } d[1].classList.toggle('voted', L.phase === 'vote' && p.vote !== null); return d[1]; });
      want.forEach((e, i) => { if (box.children[i] !== e) box.insertBefore(e, box.children[i] || null); }); while (box.children.length > want.length) box.lastChild.remove();
    };
    const cols = split && mine.side !== 'all' ? ['us', 'them'] : ['all'], sig = cols.join(); if (rows.dataset.cols !== sig) { rows.dataset.cols = sig; rows.innerHTML = cols.map(c => `<div class="col ${c}">${c === 'all' ? '' : `<h3>${c === 'us' ? 'Votre équipe' : 'Adversaires'}</h3>`}<div></div></div>`).join(''); }
    cols.forEach((c, i) => place(rows.children[i].lastChild, c === 'all' ? list : list.filter(p => p.side === c)));
    if (cols.length === 1) for (let i = 0; i < empty; i++) rows.firstChild.lastChild.insertAdjacentHTML('beforeend', '<div class="pl wait"><b>Recherche…</b></div>');
    const most = cols.length > 1 ? Math.max(...cols.map(c => list.filter(p => p.side === c).length)) : n; rows.style.setProperty('--n', most); rows.classList.toggle('many', cols.length === 1 && n > 24); rows.classList.toggle('crowd', n > 24);
    $('.who .st').textContent = L.phase === 'match' || split ? (watch ? 'Tout le monde est là. Vous regardez.' : 'Tout le monde est là.') : empty ? `Il manque ${plural(empty, 'joueur')}…` : 'Le lobby est complet.';
    $('.who .n').innerHTML = `<b>${list.length}</b>/${n} joueurs`;
  }
  function renderMaps() {
    const ids = MAPS.filter(forMode), n = L.counts(), done = L.phase !== 'search' && L.phase !== 'vote', sig = ids.map(m => m.id).join();
    if (maps.dataset.sig !== sig) { maps.dataset.sig = sig; maps.innerHTML = ids.map(m => `<button data-map="${m.id}"><img alt="" src="${ASSET(`maps/${m.id}.jpg`)}"><b>${m.name}</b><small></small></button>`).join(''); }
    ids.forEach((m, i) => { const b = maps.children[i], room = m.id in n, mine = L.mine === m.id;
      b.disabled = !room || L.phase !== 'vote'; b.classList.toggle('on', mine && !done); b.classList.toggle('won', done && L.map === m.id); b.classList.toggle('full', !room); b.classList.toggle('open', L.phase === 'vote' && room); b.setAttribute('aria-pressed', String(mine));
      b.querySelector('small').textContent = !room ? 'Trop petite pour vos paramètres' : plural(n[m.id], 'vote'); });
  }
  function clock() { $('.vt b').textContent = L.phase === 'vote' ? Math.max(0, Math.ceil(L.left)) : ''; $('.vt').classList.toggle('late', L.phase === 'vote' && L.left <= 5); }
  function render(what = 'phase') {
    if (!L) return;
    if (what === 'second') { clock(); return; }
    renderRows(); if (what === 'players') return;
    renderMaps(); if (what === 'vote') return;
    const ready = L.phase === 'ready' || L.phase === 'match', go = $('.nv-play');
    page.dataset.phase = ready ? 'ready' : L.phase; $('h1').textContent = h.modeName(L.mode);
    $('[data-page="career"] small').textContent = me(); $('.lk-rules small').textContent = h.menu.summary();
    $('.vt span').textContent = L.phase === 'search' ? 'Le vote va commencer' : L.phase === 'vote' ? 'Votez pour la carte' : ready ? 'Carte de la partie' : `${nameOf(L.map)} l’emporte`;
    go.hidden = !ready; go.disabled = !loaded(); go.textContent = !loaded() ? 'Chargement de la carte…' : watch ? 'Regarder la partie' : 'Rejoindre la partie';
    clock();
  }
  const reflect = () => { for (const b of watchBox.children) b.classList.toggle('on', b.dataset.v === String(+watch)); };
  const key = () => JSON.stringify([h.lineup(), MAPS.filter(h.hasRoom).map(m => m.id), h.menu.summary()]);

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
