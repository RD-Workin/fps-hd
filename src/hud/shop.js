// Competitive mode: buy menu (B), money panel, armour / kit indicators, money pop-ups. See docs/decisions/competitive.md.
// Opens during the buy time (freeze + 20 s) near the team's spawn. Keyboard: 1-5 picks a column, then 1-6 buys in it
// (0 / Retour goes back); B closes. The mouse moves a cursor drawn by the menu (the pointer stays locked, the view does not
// turn while it is open) and a left click buys. ctx.shop = { open, toggle(), close() } (read by core/player.js and the weapon).
import { ARSENAL, GEAR, SHOP } from '../weapon/arsenal.js';
import { WEAPONS } from '../weapon/index.js';
import { iconFor } from './weaponicons.js';

const nameOf = id => (ARSENAL[id] ? (WEAPONS[id]?.name || ARSENAL[id].name) : GEAR[id].name);
const blurbOf = id => (ARSENAL[id] ? (WEAPONS[id]?.blurb || ARSENAL[id].blurb) : GEAR[id].blurb);
const fmt = n => n.toLocaleString('fr-FR').replace(/ | /g, ' ') + ' $';

export function createShop(ctx) {
  const el = document.createElement('div');
  el.className = 'nv-hud nv-shopwrap';
  el.innerHTML = `
  <style>
    .nv-shopwrap { position: fixed; inset: 0; pointer-events: none; z-index: 7; }
    .nv-money { position: absolute; left: 20px; bottom: 118px; display: none; align-items: center; gap: 14px; padding: 6px 14px; background: var(--panel);
      backdrop-filter: blur(6px); border-left: 3px solid #4fd17a; font-family: var(--f-num); font-weight: 700; }
    .nv-money.on { display: flex; }
    .nv-money .m { font-size: 28px; color: #7ff0a0; letter-spacing: .03em; min-width: 104px; }
    .nv-money .ar { display: flex; align-items: center; gap: 4px; font-size: 18px; color: #dbe6f0; }
    .nv-money .ar svg { width: 22px; height: 14px; color: #9fb4c8; }
    .nv-money .ar.off { opacity: .3; }
    .nv-money .kit { font-family: var(--f-ui); font-size: 12px; letter-spacing: .14em; padding: 2px 6px; border: 1px solid #ffcf4d; color: #ffcf4d; display: none; }
    .nv-money .kit.on { display: inline-block; }
    .nv-money .hint { font-family: var(--f-ui); font-size: 12px; letter-spacing: .16em; color: var(--dim); font-weight: 600; }
    .nv-money .hint kbd { font-family: var(--f-num); border: 1px solid rgba(255,255,255,.6); padding: 0 5px; margin-right: 4px; border-radius: 3px; color: #fff; }
    .nv-pop { position: absolute; left: 140px; bottom: 156px; font-family: var(--f-num); font-weight: 700; font-size: 20px; white-space: nowrap; pointer-events: none;
      animation: nvPop 1.8s ease-out forwards; text-shadow: 0 1px 3px #000; }
    .nv-pop.p { color: #7ff0a0; } .nv-pop.n { color: #ff8a7a; }
    .nv-pop small { font-family: var(--f-ui); font-size: 12px; letter-spacing: .14em; color: var(--dim); margin-left: 6px; }
    @keyframes nvPop { 0% { opacity: 0; transform: translateY(8px); } 12% { opacity: 1; transform: none; } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-26px); } }
    .nv-shop { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(1180px, 96vw); padding: 16px 18px 14px;
      background: rgba(6, 11, 18, .93); border: 1px solid var(--line); visibility: hidden; contain: layout paint;
      clip-path: polygon(14px 0, 100% 0, 100% calc(100% - 14px), calc(100% - 14px) 100%, 0 100%, 0 14px); }
    .nv-shop.on { visibility: visible; }
    .nv-shop .top { display: flex; align-items: baseline; gap: 18px; margin-bottom: 12px; }
    .nv-shop h2 { margin: 0; font-size: 26px; letter-spacing: .34em; font-weight: 800; }
    .nv-shop .cash { font-family: var(--f-num); font-weight: 700; font-size: 30px; color: #7ff0a0; }
    .nv-shop .time { margin-left: auto; font-size: 13px; letter-spacing: .2em; color: var(--dim); font-weight: 600; }
    .nv-shop .time b { font-family: var(--f-num); color: #fff; font-size: 18px; }
    .nv-shop .cols { display: grid; grid-template-columns: repeat(5, 1fr); gap: 10px; }
    .nv-shop .col { padding: 8px; background: rgba(255,255,255,.03); border: 1px solid transparent; }
    .nv-shop .col.sel { border-color: rgba(64,217,255,.6); background: rgba(64,217,255,.07); }
    .nv-shop .ch { display: flex; gap: 8px; align-items: center; font-size: 13px; letter-spacing: .18em; font-weight: 700; color: var(--dim); margin: 0 0 8px; }
    .nv-shop kbd { font-family: var(--f-num); font-weight: 700; font-size: 12px; min-width: 18px; text-align: center; border: 1px solid rgba(255,255,255,.4); border-radius: 3px; padding: 0 4px; color: #fff; }
    .nv-shop .it { position: relative; display: grid; grid-template-columns: 1fr auto; gap: 0 8px; padding: 7px 9px; margin-bottom: 6px; background: rgba(255,255,255,.05);
      border: 1px solid rgba(255,255,255,.06); cursor: pointer; }
    .nv-shop .it svg { grid-column: 1 / 3; width: 100%; height: 34px; color: rgba(233,238,243,.82); margin-bottom: 4px; }
    .nv-shop .it .n { font-size: 16px; font-weight: 700; letter-spacing: .04em; }
    .nv-shop .it .p { font-family: var(--f-num); font-weight: 700; font-size: 16px; color: #7ff0a0; text-align: right; }
    .nv-shop .it .d { grid-column: 1 / 3; font-size: 12px; color: var(--dim); letter-spacing: .03em; }
    .nv-shop .it kbd { position: absolute; top: 6px; left: 7px; }
    @media (max-height: 800px) { .nv-shop .it { padding: 4px 8px; margin-bottom: 4px; } .nv-shop .it svg { height: 22px; margin-bottom: 1px; } .nv-shop .it .n { font-size: 14px; } }
    .nv-shop .it.hov { background: rgba(64,217,255,.14); border-color: rgba(64,217,255,.55); }
    .nv-shop .it.poor .p { color: #ff7a6a; }
    .nv-shop .it.no { opacity: .35; cursor: default; }
    .nv-shop .it.own { border-color: rgba(255,207,77,.55); }
    .nv-shop .it.own .p::after { content: ' ✓'; color: #ffcf4d; }
    .nv-shop .it .tag { position: absolute; top: 6px; right: 8px; font-size: 10px; letter-spacing: .16em; color: #ffcf4d; font-weight: 700; }
    .nv-shop .foot { display: flex; gap: 22px; margin-top: 8px; font-size: 12px; letter-spacing: .14em; color: var(--dim); font-weight: 600; }
    .nv-shop .msg { margin-left: auto; color: #ff8a7a; }
    .nv-cur { position: absolute; left: 0; top: 0; width: 18px; height: 18px; margin: -2px 0 0 -2px; display: none; pointer-events: none; will-change: transform; z-index: 2;
      background: no-repeat center/contain url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M1 1l6 15 2-6 6-2z' fill='white' stroke='black' stroke-width='1.2'/%3E%3C/svg%3E"); }
    .nv-cur.on { display: block; }
  </style>
  <div class="nv-money"><span class="m">0 $</span><span class="ar"><svg viewBox="0 0 22 14" fill="currentColor"><path d="M4 1h4l3 3 3-3h4l3 5v8H1V6z"/></svg><b class="av">0</b><span class="hm"></span></span><span class="kit">KIT</span><span class="hint"><kbd>B</kbd>BOUTIQUE</span></div>
  <div class="nv-shop"><div class="top"><h2>BOUTIQUE</h2><span class="cash">0 $</span><span class="time">ACHATS ENCORE <b>0</b> S</span></div>
    <div class="cols">${SHOP.map((c, ci) => `<div class="col" data-c="${ci}"><div class="ch"><kbd>${ci + 1}</kbd>${c.label}</div>${c.items.map((id, ii) =>
      `<div class="it" data-id="${id}"><kbd>${ii + 1}</kbd>${iconFor(id)}<span class="n">${nameOf(id)}</span><span class="p"></span><span class="d">${blurbOf(id)}</span><span class="tag"></span></div>`).join('')}</div>`).join('')}</div>
    <div class="foot"><span>CLIC OU 1-5 PUIS 1-6 POUR ACHETER</span><span>0 : RETOUR</span><span>B : FERMER</span><span class="msg"></span></div></div>
  <div class="nv-cur"></div>`;
  document.body.appendChild(el);
  const $ = s => el.querySelector(s);
  const moneyEl = $('.nv-money'), shopEl = $('.nv-shop'), cur = $('.nv-cur'), msgEl = $('.nv-shop .msg');
  const cashEl = $('.nv-shop .cash'), timeEl = $('.nv-shop .time b');
  const items = [...el.querySelectorAll('.nv-shop .it')], cols = [...el.querySelectorAll('.nv-shop .col')];
  let open = false, col = -1, cache = new Map(), cx = innerWidth / 2, cy = innerHeight / 2, msgT = 0, lastKey = '', hov = null;
  const shop = {
    get open() { return open; },
    toggle() { if (open) shop.close(); else tryOpen(); },
    close() { if (!open) return; open = false; shopEl.classList.remove('on'); cur.classList.remove('on'); setCol(-1); },
  };
  ctx.shop = shop;
  const g = () => ctx.game, eco = () => g()?.economy;
  function tryOpen() {
    const e = eco(); if (!e) return;
    if (!e.canBuyNow(ctx.player)) { say(ctx.player.alive ? 'Achats impossibles ici ou maintenant' : ''); ctx.events.emit('hud:toast', { text: 'Boutique fermée : hors de la zone d\'achat ou temps écoulé' }); return; }
    open = true; shopEl.classList.add('on'); cx = innerWidth / 2; cy = innerHeight / 2 + 120; cur.classList.toggle('on', !!ctx.input.locked); lastKey = '';
    rects = null; moveCursor(0, 0);
  }
  // item rectangles, measured once per opening (and on resize): the cursor hit-test reads them instead of the layout
  let rects = null;
  const measure = () => (rects = items.map(it => [it, it.getBoundingClientRect()]));
  addEventListener('resize', () => { rects = null; });
  function moveCursor(dx, dy) {
    cx = Math.max(0, Math.min(innerWidth - 4, cx + dx)); cy = Math.max(0, Math.min(innerHeight - 4, cy + dy));
    cur.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    if (!rects) measure();
    let t = null; for (const [it, r] of rects) if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) { t = it; break; }
    if (t !== hov) { hov?.classList.remove('hov'); hov = t; hov?.classList.add('hov'); }
  }
  // the locked mouse moves the drawn cursor straight from the events (not once per frame), with a desktop-like gain:
  // raw pointer-lock deltas are unaccelerated, 1:1 felt far too slow
  const CURSOR_GAIN = 2.2;
  addEventListener('mousemove', e => { if (open && ctx.input.locked && !ctx.paused) moveCursor(e.movementX * CURSOR_GAIN, e.movementY * CURSOR_GAIN); });
  function setCol(i) { col = i; cols.forEach((c, k) => c.classList.toggle('sel', k === i)); }
  function say(t) { msgEl.textContent = t; msgT = 2.2; }
  function buy(id) {
    const r = g()?.buy?.(ctx.player, id); if (!r) return;
    if (!r.ok) { say(r.reason); ctx.audio?.play?.('dryFire', { bus: 'ui', send: 0, prio: 3 }); return; }
    ctx.audio?.playUi?.('click'); lastKey = '';
  }
  addEventListener('keydown', e => {
    if (!eco() || e.repeat || ctx.paused) return;
    if (e.code === 'KeyB') { shop.toggle(); return; }
    if (!open) return;
    const n = /^(Digit|Numpad)(\d)$/.exec(e.code)?.[2];
    if (n == null) return;
    e.stopImmediatePropagation(); // 1-5 are weapon slots / loadout keys otherwise
    const k = +n;
    if (k === 0) { setCol(-1); return; }
    if (col < 0) { if (k <= SHOP.length) setCol(k - 1); return; }
    const id = SHOP[col].items[k - 1]; if (id) buy(id);
  }, true);
  for (const it of items) it.addEventListener('click', ev => { ev.stopPropagation(); if (open) buy(it.dataset.id); });
  ctx.events.on('money', ({ actor, amount, reason } = {}) => {
    if (!actor?.isPlayer || !amount || reason === 'buy') return;
    const lbl = { kill: 'ÉLIMINATION', win: 'MANCHE GAGNÉE', loss: 'MANCHE PERDUE', plant: 'BOMBE POSÉE', defuse: 'DÉSAMORÇAGE', teamkill: 'TIR ALLIÉ' }[reason] || '';
    const p = document.createElement('div'); p.className = 'nv-pop ' + (amount > 0 ? 'p' : 'n');
    p.innerHTML = `${amount > 0 ? '+' : '−'}${fmt(Math.abs(amount))}<small>${lbl}</small>`;
    el.appendChild(p); setTimeout(() => p.remove(), 1900);
  });
  ctx.events.on('money', ({ actor, reason } = {}) => {
    if (actor?.isPlayer && reason === 'timeout') ctx.events.emit('hud:toast', { text: 'Survivant sans pose de bombe : pas de prime de défaite' });
  });
  ctx.events.on('player:died', () => shop.close());
  ctx.events.on('game:paused', () => { cur.classList.remove('on'); });
  ctx.events.on('game:resumed', () => { if (open) cur.classList.add('on'); });

  let key = '';
  shop.update = dt => {
    const e = eco(), p = ctx.player, inGame = !!e && g()?.started && g()?.phase !== 'over';
    moneyEl.classList.toggle('on', inGame && !(ctx.paused && g()?.phase === 'menu') && !document.querySelector('.nv-hud.is-killcam'));
    if (!e) { shop.close(); return; }
    const can = e.canBuyNow(p);
    if (open && !can) shop.close();
    // money panel
    const k = e.kitOf(p), arm = Math.round(p.armor || 0);
    const mk = `${p.money}|${arm}|${p.helmet}|${k.defuser}|${can}`;
    if (mk !== key) {
      key = mk;
      $('.nv-money .m').textContent = fmt(p.money ?? 0);
      $('.nv-money .av').textContent = arm; $('.nv-money .hm').textContent = p.helmet ? '+ CASQUE' : '';
      $('.nv-money .ar').classList.toggle('off', !arm);
      $('.nv-money .kit').classList.toggle('on', !!k.defuser);
      $('.nv-money .hint').style.visibility = can ? 'visible' : 'hidden';
    }
    if (!open) return;
    const set = (node, key, v) => { if (cache.get(key) !== v) { cache.set(key, v); node.textContent = v; } };
    const cls = (node, c, on) => { if (node.classList.contains(c) !== !!on) node.classList.toggle(c, !!on); };
    set(cashEl, 'cash', fmt(p.money ?? 0));
    set(timeEl, 'time', String(Math.ceil(e.buyTimeLeft)));
    for (const it of items) {
      const id = it.dataset.id, price = e.priceFor(p, id), W = ARSENAL[id];
      const owned = W ? (k.primary === id || k.secondary === id) : id === 'defuser' ? k.defuser : id === 'vest' ? arm >= 100 : id === 'vesthelm' ? p.helmet && arm >= 100 : false;
      const sideLock = (W?.side || GEAR[id]?.side) && (W?.side || GEAR[id]?.side) !== p.team;
      cls(it, 'no', price == null && !owned || sideLock);
      cls(it, 'own', owned);
      cls(it, 'poor', price != null && price > (p.money ?? 0));
      set(it.querySelector('.p'), id + 'p', sideLock ? '' : price != null ? fmt(price) : owned ? '' : '—');
      set(it.querySelector('.tag'), id + 't', sideLock ? (W?.side || GEAR[id]?.side) === 'ATK' ? 'ATTAQUE' : 'DÉFENSE' : GEAR[id]?.max ? `${k.nades[id] || 0}/${GEAR[id].max}` : '');
    }
    // drawn cursor (pointer locked: the mouse moves it, the view does not turn)
    if (ctx.input.locked) {
      cls(cur, 'on', true);
      // gamepad right stick (feeds input.mouseDX/DY; the mouse itself is handled by the mousemove listener above)
      const pad = ctx.input.padDX || ctx.input.padDY; if (pad) moveCursor((ctx.input.padDX || 0) * CURSOR_GAIN, (ctx.input.padDY || 0) * CURSOR_GAIN);
      if (ctx.input.firePressed && hov) buy(hov.dataset.id);
    }
    if (msgT > 0 && (msgT -= dt) <= 0) msgEl.textContent = '';
  };
  return shop;
}
