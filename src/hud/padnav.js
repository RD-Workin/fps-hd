// Menus without the mouse: spatial focus over the visible buttons / sliders of the open menu, for the gamepad (D-pad or
// left stick, A activates, B goes back, LB / RB switch tabs, Menu = JOUER / REPRENDRE) and the arrow keys + Enter.
// On a slider ← → change the value. Reads ctx.gamepad.nav (edge-triggered, core/gamepad.js).
export function createPadNav(ctx, root, h) {
  // where the focus starts on each page
  const START = { home: '.nv-acts .go', rules: '.nv-zplay .nv-play', lobby: '.nv-list > .nv-play, .maps .open', career: '.nv-career .views .on', gun: '.nv-places .on' }, FIRST = ['.nv-page.on .on', '.nv-page.on button:not(.nv-bk)', '.nv-page.on input'];
  let focus = null;
  const shown = el => el.offsetParent !== null && getComputedStyle(el).visibility !== 'hidden';
  function layer() {
    return root.querySelector('.nv-gate.on') || root.querySelector('.nv-sb-end.on') || root.querySelector('.nv-menu.on');
  }
  function items() {
    const L = layer(); if (!L) return [];
    return [...L.querySelectorAll('button, input[type=range], input[type=text]')].filter(el => !el.disabled && shown(el));
  }
  function setFocus(el) {
    focus?.classList.remove('nv-pf'); focus = el;
    if (!el) return;
    el.classList.add('nv-pf'); try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    ctx.audio?.playUi?.('hover');
  }
  function move(dir) {
    const list = items(); if (!list.length) return;
    if (!focus || !list.includes(focus)) { setFocus(list.find(e => e.matches('.nv-gate .ok, .nv-gate [data-id]')) || [START[h.page()], ...FIRST].map(s => s && list.find(e => e.matches(s))).find(Boolean) || list[0]); return; }
    const r0 = focus.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    const vert = dir === 'up' || dir === 'down';
    let best = null, bs = Infinity;
    for (const el of list) {
      if (el === focus) continue;
      const r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const main = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      if (main <= 4) continue;
      // same row / column first: overlap on the other axis costs nothing
      const ov = vert ? Math.max(0, Math.max(r.left, r0.left) - Math.min(r.right, r0.right)) : Math.max(0, Math.max(r.top, r0.top) - Math.min(r.bottom, r0.bottom));
      const s = main + ov * (vert ? 0.6 : 4) + Math.abs(vert ? dx : dy) * 0.05;
      if (s < bs) { bs = s; best = el; }
    }
    if (best) setFocus(best);
  }
  function nudge(el, d) {
    const st = +el.step || 1, v = Math.min(+el.max, Math.max(+el.min, +el.value + d * st));
    if (v === +el.value) return;
    el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  addEventListener('keydown', e => {
    const d = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.code];
    if (!d || !e.isTrusted || ctx.input?.locked || !layer()) return;
    if (document.activeElement?.type === 'range' && (d === 'left' || d === 'right')) return; // the slider moves by itself
    e.preventDefault(); if (focus && !items().includes(focus)) setFocus(null); move(d);
  });
  // the mouse takes over: no focus ring left behind
  addEventListener('mousedown', e => { if (focus && e.isTrusted) setFocus(null); });
  return {
    set: el => setFocus(el && shown(el) && !el.disabled ? el : null),
    // another page is on screen: the focus, if there is one, goes to its first choice
    moved() { if (focus) { setFocus(null); move('down'); } },
    update() {
      const n = ctx.gamepad?.nav; if (!n || ctx.input?.locked) { if (focus && ctx.input?.locked) setFocus(null); return; }
      if (!layer()) return;
      if (focus && !items().includes(focus)) setFocus(null);
      const range = focus?.type === 'range';
      for (const d of ['up', 'down', 'left', 'right']) if (n[d]) { if (range && (d === 'left' || d === 'right')) nudge(focus, d === 'left' ? -1 : 1); else move(d); }
      if (n.a) { if (!focus) move('down'); else if (!range) focus.click(); }
      if ((n.lb || n.rb) && !h.modal()) { h.tab(n.lb ? -1 : 1); if (focus && !items().includes(focus)) setFocus(null); if (!focus) move('down'); }
      if (n.b) h.back();
      if (n.menu && !h.modal()) h.play();
    },
  };
}
