// Touch play (phones, tablets). Drives ctx.input like the mouse and the gamepad do: the left thumb is an analog stick
// (input.stick), a finger anywhere else turns the view (input.mouseDX / DY), buttons send the canonical key codes of
// core/keybinds.js. The game's own panels are buttons too: kill streak tiles, grenades, weapon slots, minimap, score.
// Like the gamepad, touch play has no pointer lock: input.touchLocked says that a game is being played with the fingers.
// Every finger is followed from where it landed, so a button that aims (fire, sights, grenade) keeps turning the view
// while it is held. See docs/decisions/mobile.md.
import './touch.css';
import { ICONS } from '../hud/icons.js';
import { ITEMS } from '../gear/items.js';
import { GRENADES } from '../grenades/index.js';
import { onEnemy } from '../core/aimassist.js';
import { createLayout } from './layout.js';
import { TOUCH, PHONE, IOS, STANDALONE } from '../core/device.js';

const STICK_R = 62;       // px: full speed
const SPRINT_AT = 1.45;   // stick pushed this far past the ring, forward: sprint
const WALK_BELOW = 0.5;   // slower than this: silent walk
const LOOK = 2.5;         // mouse px per finger px: 0.0055 rad/px at the default sensitivity
const FAST = 0.7;         // a quick swipe turns up to this much further
const NO_CAR = ['aim', 'reload', 'knife', 'use']; // nothing to do with them while the RC-XD is driven
const TAP = { ms: 350, px: 14 };

const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  fire: svg('<path d="M8 21v-9c0-4 2-7.500 4-9.500 2 2 4 5.500 4 9.500v9z" fill="currentColor" stroke="none"/><path d="M8 17.500h8" stroke="rgba(0,0,0,.45)"/>'),
  aim: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>'),
  jump: svg('<path d="M5 13l7-7 7 7M5 20l7-7 7 7"/>'),
  crouch: svg('<path d="M5 4l7 7 7-7M4 19h16"/>'),
  reload: svg('<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400"/><path d="M20 3v5h-5"/>'),
  knife: svg('<path d="M4 20l5-5M8 13l3 3M10 14L20 3c.6 5-2 9.500-7.500 13.500z" fill="currentColor"/>'),
  use: svg('<path d="M7 12V6.500a1.500 1.500 0 0 1 3 0V11 4.500a1.500 1.500 0 0 1 3 0V11 5.500a1.500 1.500 0 0 1 3 0V12 8.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-4.800-2.400L4 14.500a1.500 1.500 0 0 1 2.300-1.900z"/>'),
  cls: svg('<path d="M4 6h10M4 12h10M4 18h10"/><path d="M17 9l3 3-3 3"/>'),
  pause: svg('<path d="M8.500 5v14M15.500 5v14" stroke-width="3"/>'),
  next: svg('<path d="M6 5l8 7-8 7zM17 5v14" fill="currentColor"/>'),
  eye: svg('<path d="M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.800" fill="currentColor"/>'),
  ff: svg('<path d="M3 5l8 7-8 7zM12 5l8 7-8 7z" fill="currentColor"/>'),
  fly: svg('<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>'),
  cine: svg('<path d="M3 7h12v10H3zM15 11l6-3.500v9L15 13"/>'),
  freeze: svg('<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10"/>'),
};
// id, label for screen readers, what it does: code = key held as long as the finger, look = dragging it turns the view
const BUTTONS = [
  { id: 'fire', label: 'Tirer', look: true, on: 'alive' }, { id: 'aim', label: 'Viser', look: true, on: 'alive' },
  { id: 'jump', label: 'Sauter', code: 'Space', on: 'alive' }, { id: 'crouch', label: 'S\'accroupir', code: 'KeyC', on: 'alive' },
  { id: 'reload', label: 'Recharger', code: 'KeyR', on: 'alive' }, { id: 'knife', label: 'Coup de couteau', code: 'IntlBackslash', on: 'alive' },
  { id: 'use', label: 'Poser, désamorcer ou ramasser', code: 'KeyE', on: 'use' },
  { id: 'next', label: 'Suivant', on: 'dead spec', text: 'Suivant' }, { id: 'eye', label: 'Changer de vue', code: 'KeyV', on: 'dead spec', text: 'Vue' },
  { id: 'ff', label: 'Avance rapide', code: 'KeyX', on: 'ff', text: 'Accélérer' },
  { id: 'fly', label: 'Caméra libre', code: 'KeyF', on: 'spec', text: 'Libre' }, { id: 'cine', label: 'Vue cinématique', code: 'KeyK', on: 'spec', text: 'Ciné' },
  { id: 'freeze', label: 'Figer la partie', code: 'KeyP', on: 'spec', text: 'Figer' },
  { id: 'cls', label: 'Changer de classe', on: 'cls', text: 'Classes' },
  { id: 'pause', label: 'Pause', on: 'always' },
];
// panels of the HUD that answer to a finger
const PANELS = '.nv-streaks .t, .gr-slot, .nv-slots .s, .nv-mm, .nv-bigmap, .nv-top, .nv-lamp, .nv-bombpill, .nv-pickup';

export function createTouch(ctx) {
  const input = ctx.input, body = document.body;
  let lastTouch = TOUCH; // was the last pointer used a finger?
  const el = document.createElement('div'); el.id = 'nv-touch'; el.className = 'nv-hud';
  el.innerHTML = '<div class="stick"><i class="run"></i><i class="ring"></i><i class="nub"></i></div>'
    + BUTTONS.map(b => `<div class="b ${b.id}" data-b="${b.id}" role="button" aria-label="${b.label}">${ICON[b.id]}${b.text ? `<span>${b.text}</span>` : ''}</div>`).join('');
  const turn = document.createElement('section'); turn.className = 'nv-turn'; turn.innerHTML = `${svg('<rect x="7" y="2.500" width="10" height="19" rx="2"/><path d="M11 18.500h2"/>')}<b>Tournez votre téléphone</b><span>Le jeu se joue à l'horizontale.</span>`;
  body.append(el, turn);
  const stickEl = el.querySelector('.stick'), nub = el.querySelector('.nub');
  const btn = Object.fromEntries(BUTTONS.map(b => [b.id, { ...b, el: el.querySelector(`[data-b="${b.id}"]`), shown: null }]));

  const layout = createLayout({ touchEl: el }); // places, sizes and opacity chosen by the player

  const fingers = new Map(); // pointerId -> { kind: 'stick' | 'look' | 'press', x, y, x0, y0, t0, look, up() }
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const tap = code => { key('keydown', code); key('keyup', code); };
  const hold = code => { key('keydown', code); return () => key('keyup', code); };
  const nothing = () => {};

  // ---------------------------------------------------------------- what a finger landing on something does; returns what lifting it does
  function pressButton(id) {
    if (id === 'fire') { input.fireDown = input.firePressed = true; return () => { input.fireDown = false; }; }
    if (id === 'aim') { input.aimDown = !input.aimDown; return nothing; }
    if (id === 'next') { input.firePressed = true; return nothing; }
    if (id === 'cls') return () => { stopped = performance.now(); ctx.classMenu.open(); };
    if (id === 'pause') return () => { stopped = performance.now(); input.exitLock(); };
    return hold(btn[id].code);
  }
  function grenadeCode(slot) {
    const k = slot.dataset.k; if (ITEMS[k]?.slot === 'lethal') return 'KeyV';
    const tacticals = [...slot.parentElement.children].filter(s => !s.hidden && ITEMS[s.dataset.k]?.slot === 'tactical');
    return (tacticals.length > 1 && GRENADES[k]?.code) || 'KeyG';
  }
  function pressPanel(p) {
    if (p.matches('.t')) { const r = ctx.streaks.list.find(x => x.id === p.dataset.id); if (r) tap(r.code); return nothing; }
    if (p.matches('.gr-slot')) return hold(grenadeCode(p));
    if (p.matches('.s')) { tap(p.parentElement.children[0] === p ? 'Digit1' : 'Digit2'); return nothing; }
    if (p.matches('.nv-top')) return hold('Tab');
    if (p.matches('.nv-lamp')) { tap('KeyF'); return nothing; }
    if (p.matches('.nv-bombpill')) { tap('KeyH'); return nothing; }
    if (p.matches('.nv-pickup')) return hold('KeyE');
    if (!ctx.strike?.aiming) tap('KeyN'); // minimap, whole map
    return nothing;
  }

  // ---------------------------------------------------------------- fingers
  const watching = () => !ctx.player?.alive || !!ctx.replay || !!ctx.spectator?.on;
  function down(e) {
    if (e.pointerType === 'mouse') { if (!TOUCH) lastTouch = false; return; }
    lastTouch = true; if (!input.touchLocked) return;
    const t = e.target instanceof Element ? e.target : body;
    const f = { kind: 'look', look: true, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, up: nothing, el: null };
    const b = t.closest('[data-b]'), p = !b && t.closest(PANELS);
    if (b || p) {
      f.kind = 'press'; f.el = b || p; f.el.classList.add('down');
      f.look = b ? !!btn[b.dataset.b].look : p.matches('.gr-slot'); // the map under the finger while a strike is aimed: it moves the target
      if (p && p.matches('.nv-bigmap') && ctx.strike?.aiming) f.look = true;
      f.up = b ? pressButton(b.dataset.b) : pressPanel(p);
    } else if (!stick && !ctx.strike?.aiming && !stickEl.matches('.off') && onStick(e.clientX, e.clientY)) {
      f.kind = 'stick'; f.look = false; stick = f; if (layout.fixed) { f.x0 = home.x; f.y0 = home.y; } placeStick(f.x0, f.y0); if (layout.fixed) moveStick(f.x - f.x0, f.y - f.y0); f.up = () => { stick = null; moveStick(0, 0); placeStick(); };
    }
    fingers.set(e.pointerId, f);
  }
  function move(e) {
    const f = fingers.get(e.pointerId); if (!f) return;
    // every sample since the last event: some browsers send one event per frame
    const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (f === stick) { moveStick(f.x - f.x0, f.y - f.y0); return; }
    if (!f.look) return;
    if (ctx.strike?.aiming) { input.padDX = (input.padDX || 0) + dx; input.padDY = (input.padDY || 0) + dy; input.mouseDX += dx; input.mouseDY += dy; return; } // the target follows the finger on the map
    const k = LOOK * (1 + FAST * Math.min(1, Math.hypot(dx, dy) / 40)) * slow;
    input.mouseDX += dx * k; input.mouseDY += dy * k * (input.invertY ? -1 : 1);
  }
  function lift(e) {
    const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId);
    f.el?.classList.remove('down'); f.up();
    // dead, killcam, spectator: a tap on the picture is the click that skips or shows the next one
    if (e.type === 'pointerup' && f.kind !== 'press' && input.touchLocked && watching() && e.timeStamp - f.t0 < TAP.ms && Math.hypot(f.x - f.x0, f.y - f.y0) < TAP.px) input.firePressed = true;
  }
  addEventListener('pointerdown', down, true); addEventListener('pointermove', move, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, lift, true);
  // in game the page is neither scrolled nor zoomed, and the browser makes no mouse click out of a finger
  for (const t of ['touchstart', 'touchmove']) addEventListener(t, e => { if (input.touchLocked && e.cancelable) e.preventDefault(); }, { passive: false, capture: true });
  // the finger that pressed Pause or Classes must not also press what the menu puts under it
  let stopped = -1e9;
  addEventListener('click', e => { if (performance.now() - stopped < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
  addEventListener('gesturestart', e => e.preventDefault()); // iOS: pinch

  // ---------------------------------------------------------------- stick
  let stick = null, slow = 1, runKey = false;
  const home = { x: 0, y: 0 }; // its resting place
  // does a finger landing there take the stick? Fixed: on it. Otherwise anywhere on its side of the screen, and the stick comes to the finger
  function onStick(x, y) {
    const r = stickEl.getBoundingClientRect(); home.x = r.left; home.y = r.top;
    if (layout.fixed) return Math.hypot(x - home.x, y - home.y) < STICK_R * layout.stickScale() + 26;
    return (home.x < innerWidth / 2 ? x < Math.max(innerWidth * 0.42, home.x + 70) : x > Math.min(innerWidth * 0.58, home.x - 70)) && y > Math.min(innerHeight * 0.3, home.y - 110);
  }
  function placeStick(x, y) { // no argument: back to its resting place (touch.css)
    stickEl.classList.toggle('held', x != null);
    stickEl.style.left = x == null ? '' : `${x}px`; stickEl.style.top = x == null ? '' : `${y}px`; stickEl.style.bottom = x == null ? '' : 'auto';
  }
  function moveStick(dx, dy) {
    const size = layout.stickScale(); dx /= size; dy /= size; // a larger stick has a longer way to go
    const d = Math.hypot(dx, dy), far = d / STICK_R, k = d > STICK_R ? STICK_R / d : 1, on = far > 0.15;
    nub.style.transform = `translate(${(dx * k).toFixed(1)}px, ${(dy * k).toFixed(1)}px)`;
    const run = on && far > SPRINT_AT && -dy > Math.abs(dx);
    if (run && !runKey) input._crouched = false; // like the sprint key: stands up
    runKey = run; stickEl.classList.toggle('sprint', run);
    input.stick = on ? { x: dx * k / STICK_R, y: dy * k / STICK_R, walk: far < WALK_BELOW, run } : null;
  }
  function releaseAll() {
    for (const f of fingers.values()) { f.el?.classList.remove('down'); if (f.el !== btn.pause.el && f.el !== btn.cls.el) f.up(); }
    fingers.clear(); stick = null; moveStick(0, 0); placeStick(); input.fireDown = input.aimDown = false;
  }

  // ---------------------------------------------------------------- start, pause
  input.touchRecent = () => lastTouch;
  const upright = matchMedia('(orientation: portrait)');
  const stop = () => { if (input.touchLocked) input.exitLock(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  upright.addEventListener?.('change', () => { if (upright.matches && PHONE) stop(); });
  document.addEventListener('pointerlockchange', () => { body.classList.toggle('nv-touching', input.touchLocked); if (!input.touchLocked) releaseAll(); });
  body.classList.toggle('nv-touch', TOUCH);
  addEventListener('pointerdown', () => body.classList.toggle('nv-touch', lastTouch), true);
  // full screen comes from the home screen icon (public/manifest.webmanifest); the menu says so (touch.css). Not from requestFullscreen():
  // iPhones do not have it, and Chrome drops the 1100 px page width while it lasts.
  if (PHONE && !STANDALONE) body.classList.add(IOS ? 'nv-ios-tab' : 'nv-tab');

  const show = (b, v) => { if (b.shown !== v) { b.shown = v; b.el.classList.toggle('on', v); } };
  const mark = (b, v) => { if (b.lit !== v) { b.lit = v; b.el.classList.toggle('lit', v); } };
  const pickup = () => !!body.querySelector(':scope > .nv-pickup.on');
  return {
    layout,
    get playing() { return input.touchLocked; },
    update() {
      if (!input.touchLocked) return;
      const g = ctx.game, p = ctx.player, spec = !!ctx.spectator?.on, alive = !!p?.alive && !spec && !ctx.replay;
      const use = alive && (!!g?.useAction || /^Maintenir/.test(g?.useLabel || '') || pickup());
      const state = { always: true, cls: !!ctx.classMenu?.available && !ctx.replay, alive, use, spec, dead: !spec && !p?.alive && !!p?.spectating && !ctx.replay, ff: !!ctx.fastForward?.available && !ctx.replay };
      const fly = spec && ctx.spectator.free, car = alive && !!ctx.rcxd?.driving; // the RC-XD: stick, look, fire, jump
      for (const id in btn) if (id !== 'jump' && id !== 'crouch') show(btn[id], !(car && NO_CAR.includes(id)) && btn[id].on.split(' ').some(k => state[k]));
      show(btn.jump, alive || fly); show(btn.crouch, (alive && !car) || fly);
      stickEl.classList.toggle('off', !(alive || fly) || !!ctx.strike?.aiming);
      mark(btn.aim, input.aimDown); mark(btn.crouch, input.crouch); mark(btn.freeze, spec && !!ctx.spectator.frozen);
      slow = alive && ctx.gamepad.aimAssist && fingers.size && onEnemy(ctx) ? 0.55 : 1;
    },
  };
}
