// Layout of the touch controls: where each one is, its size and its opacity, chosen by the player (Réglages > Tactile).
// A control nobody touched keeps the place touch.css gives it. A choice is kept as an offset from that place, so it follows the
// notch, and as `v`: which edge of the screen it follows if the height changes (Safari's bar, home screen). All of it becomes
// one style sheet, which also covers panels created later. The editor moves the real buttons (#nv-touch) over the picture of
// the game; the panels of the display (map, streaks, grenades, weapons) are played by boxes of the same size.
const KEY = 'nova.touch', SIZE = [60, 170], OPACITY = [15, 100], EDGE = 4;

// at: corner that stays in place when the size changes; box: stand-in of a panel; low: normally against the bottom edge
const ITEMS = [
  { id: 'stick', name: 'Joystick', sel: '#nv-touch .stick', low: true }, { id: 'fire', name: 'Tirer', low: true }, { id: 'aim', name: 'Viser', low: true },
  { id: 'jump', name: 'Sauter', low: true }, { id: 'crouch', name: 'S\'accroupir', low: true }, { id: 'reload', name: 'Recharger', low: true },
  { id: 'knife', name: 'Couteau', low: true }, { id: 'use', name: 'Poser, désamorcer, ramasser', low: true }, { id: 'cls', name: 'Classes' }, { id: 'pause', name: 'Pause' },
  { id: 'gren', name: 'Grenades', sel: 'body.nv-touching .gr-inv:not(.off)', box: '<i></i><i></i>', low: true, at: '100% 100%' },
  { id: 'slots', name: 'Armes portées', sel: 'body.nv-touching .nv-slots', box: 'Armes', low: true, at: '100% 100%', panel: true },
  { id: 'map', name: 'Mini-carte', sel: 'body.nv-touching .nv-mm', box: 'Carte', at: '0 0', panel: true },
  { id: 'streaks', name: 'Séries d\'éliminations', sel: 'body.nv-touching .nv-streaks', box: 'Séries', at: '0 0', panel: true },
];
const BY = Object.fromEntries(ITEMS.map(i => [i.id, i]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), num = (x, d) => (Number.isFinite(x) ? x : d);

function clean(raw) { // whatever was stored: known controls, sane numbers
  const el = {};
  for (const { id } of ITEMS) {
    const r = raw?.el?.[id]; if (!r || typeof r !== 'object') continue;
    el[id] = { x: num(r.x, 0), y: num(r.y, 0), s: clamp(num(r.s, 100), ...SIZE), o: r.o == null ? null : clamp(num(r.o, 100), ...OPACITY), v: Math.sign(num(r.v, 0)), h: num(r.h, 0) };
  }
  return { fixed: !!raw?.fixed, el };
}

export function createLayout({ touchEl }) {
  let L; try { L = clean(JSON.parse(localStorage.getItem(KEY))); } catch { L = clean(null); }
  const sheet = document.head.appendChild(document.createElement('style'));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch { /* private mode */ } };
  const of = id => L.el[id] || { x: 0, y: 0, s: 100, o: null, v: 0, h: 0 };
  const shift = r => r.y + r.v * (innerHeight - r.h); // px down from the normal place, on the screen as it is now

  function apply() {
    const out = [];
    for (const it of ITEMS) {
      const r = L.el[it.id]; if (!r) continue;
      const real = it.sel || `#nv-touch .${it.id}`, sel = it.box ? `${real}, #nv-tedit .g-${it.id}` : real;
      const move = `translate: ${r.x.toFixed(1)}px ${shift(r).toFixed(1)}px;`, scale = `scale: ${r.s / 100};${it.at ? ` transform-origin: ${it.at};` : ''}`;
      if (it.id === 'stick') out.push(`${real}:not(.held) { ${move} }`, `${real} { ${scale} }`); // held: it is where the thumb landed
      else out.push(`${sel} { ${move} ${scale} }`);
      if (r.o != null) out.push(`${sel} { opacity: ${r.o / 100}; }`);
    }
    // the free camera of a spectator has its own places for two of them (touch.css)
    out.push('body.nv-touching:has(.nv-hud.is-spectate) #nv-touch :is(.jump, .crouch) { translate: none; scale: none; }');
    sheet.textContent = out.join('\n');
  }
  apply(); addEventListener('resize', apply);

  // ---------------------------------------------------------------- editor
  const ed = document.createElement('section'); ed.id = 'nv-tedit'; ed.className = 'nv-hud'; ed.hidden = true;
  ed.innerHTML = `${ITEMS.filter(i => i.box).map(i => `<div class="g g-${i.id}">${i.box}</div>`).join('')}<div class="g still hp">Santé</div><div class="g still am">Munitions</div><div class="frame"></div>
    <div class="bar" role="dialog" aria-label="Disposition des commandes">
      <div class="top"><button data-step="-1" aria-label="Commande précédente">‹</button><b></b><button data-step="1" aria-label="Commande suivante">›</button></div>
      <label><span>Taille</span><input type="range" class="s" min="${SIZE[0]}" max="${SIZE[1]}" step="5"><output></output></label>
      <label><span>Opacité</span><input type="range" class="o" min="${OPACITY[0]}" max="${OPACITY[1]}" step="5"><output></output></label>
      <div class="acts"><button data-act="reset">Par défaut</button><button data-act="undo">Annuler</button><button data-act="done" class="go">Terminé</button></div>
    </div>`;
  document.body.append(ed);
  const $ = s => ed.querySelector(s), bar = $('.bar'), title = $('.top b'), frame = $('.frame'), S = $('input.s'), O = $('input.o');
  let picked = null, before = null, drag = null; // picked: null = every button at once

  const node = it => (it.box ? $(`.g-${it.id}`) : touchEl.querySelector(it.id === 'stick' ? '.ring' : `.${it.id}`));
  const rect = it => node(it).getBoundingClientRect();
  const shown = it => { const r = L.el[it.id]; return r?.o ?? (it.id === 'stick' ? 70 : 100); };
  const targets = () => (picked ? [picked] : ITEMS.filter(i => !i.panel)); // "all": what the thumbs press, not the display
  const edit = it => (L.el[it.id] ||= { ...of(it.id) });

  function paint() {
    apply(); const ref = picked || BY.fire, r = of(ref.id);
    title.textContent = picked ? picked.name : 'Toutes les commandes';
    for (const [inp, v] of [[S, r.s], [O, shown(ref)]]) { inp.value = v; inp.nextElementSibling.value = `${v} %`; inp.style.setProperty('--p', `${(v - inp.min) / (inp.max - inp.min) * 100}%`); }
    $('[data-act=undo]').disabled = JSON.stringify(L) === before; $('[data-act=reset]').textContent = picked ? 'Remettre à sa place' : 'Tout par défaut';
    frame.hidden = !picked; if (!picked) { bar.classList.remove('low'); return; }
    const q = rect(picked); Object.assign(frame.style, { left: `${q.left - 6}px`, top: `${q.top - 6}px`, width: `${q.width + 12}px`, height: `${q.height + 12}px` });
    if (!drag) { // the panel leaves the control it is about in view
      const over = low => { bar.classList.toggle('low', low); const b = bar.getBoundingClientRect(); return q.right > b.left && q.left < b.right && q.bottom > b.top && q.top < b.bottom; };
      if (over(false) && over(true)) over(false);
    }
  }
  // back inside the screen, and tied to the nearest edge
  function settle(it) {
    const r = edit(it); r.y = shift(r); r.v = 0; r.h = innerHeight; apply();
    const q = rect(it), W = innerWidth, H = innerHeight;
    r.x += q.left < EDGE ? EDGE - q.left : q.right > W - EDGE ? W - EDGE - q.right : 0; r.y += q.top < EDGE ? EDGE - q.top : q.bottom > H - EDGE ? H - EDGE - q.bottom : 0;
    apply(); const p = rect(it), low = p.top + p.height / 2 > H / 2; r.v = low === !!it.low ? 0 : low ? 1 : -1;
  }
  function pick(it) { picked = it; paint(); }

  S.addEventListener('input', () => { for (const it of targets()) { edit(it).s = +S.value; settle(it); } paint(); });
  O.addEventListener('input', () => { for (const it of targets()) edit(it).o = +O.value; paint(); });
  ed.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.step) { const all = [null, ...ITEMS]; pick(all[(all.indexOf(picked) + +b.dataset.step + all.length) % all.length]); return; }
    if (b.dataset.act === 'done') { close(); return; }
    if (b.dataset.act === 'undo') L = clean(JSON.parse(before)); else if (picked) delete L.el[picked.id]; else L.el = {};
    paint();
  });
  ed.addEventListener('pointerdown', e => {
    if (e.target.closest('.bar') || drag) return; e.preventDefault();
    let best = null, near = Infinity; // the closest centre among those under the finger
    for (const it of ITEMS) { const q = rect(it), dx = e.clientX - q.left - q.width / 2, dy = e.clientY - q.top - q.height / 2, d = Math.hypot(dx, dy); if (Math.abs(dx) < q.width / 2 + 8 && Math.abs(dy) < q.height / 2 + 8 && d < near) { near = d; best = it; } }
    if (best) { const r = of(best.id); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: r.x, y0: shift(r), it: best, moved: false }; try { ed.setPointerCapture(e.pointerId); } catch { /* already lifted */ } }
    pick(best);
  });
  ed.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.id) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return; // a tap only picks
    if (!drag.moved) { drag.moved = true; ed.classList.add('drag'); }
    Object.assign(edit(drag.it), { x: drag.x0 + dx, y: drag.y0 + dy, v: 0, h: innerHeight }); settle(drag.it); paint();
  });
  for (const t of ['pointerup', 'pointercancel']) ed.addEventListener(t, e => { if (e.pointerId !== drag?.id) return; drag = null; ed.classList.remove('drag'); paint(); });
  addEventListener('resize', () => { if (!ed.hidden) paint(); });
  addEventListener('keydown', e => { if (e.code === 'Escape' && !ed.hidden) { e.preventDefault(); e.stopImmediatePropagation(); close(); } }, true);
  addEventListener('pagehide', () => { if (!ed.hidden) save(); });

  function open() { before = JSON.stringify(L); picked = null; ed.hidden = false; document.body.classList.add('nv-tedit'); paint(); }
  function close() { save(); ed.hidden = true; drag = null; document.body.classList.remove('nv-tedit'); }

  // ---------------------------------------------------------------- settings page (hud/menu.js, tab « Tactile »)
  const seg = document.querySelector('[data-set=stickMode]');
  const reflect = () => { for (const b of seg?.children || []) b.classList.toggle('on', +b.dataset.v === +L.fixed); };
  seg?.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v != null) { L.fixed = !!+v; save(); reflect(); } });
  document.querySelector('.nv-tlay')?.addEventListener('click', open); reflect();

  return { open, close, get fixed() { return L.fixed; }, get editing() { return !ed.hidden; }, stickScale: () => of('stick').s / 100 };
}
