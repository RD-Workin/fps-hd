// Rebindable keys. Every module keeps listening to its canonical code (KeyG = smoke, KeyC = crouch…); this layer sits in
// front of them (first capture listener on window, installed by core/input.js) and rewrites the physical key pressed into
// the canonical code of the action bound to it. The click of the mouse wheel is one more physical key, 'MouseMiddle'. Saved in localStorage 'nova.keys' as { canonical: physical }.
import { SLOT_KEYS } from '../game/streakInfo.js';

export const ACTIONS = [
  { code: 'KeyW', label: 'Avancer' }, { code: 'KeyS', label: 'Reculer' }, { code: 'KeyA', label: 'Aller à gauche' }, { code: 'KeyD', label: 'Aller à droite' },
  { code: 'ShiftLeft', label: 'Sprinter' }, { code: 'KeyZ', label: 'Marcher sans bruit' }, { code: 'KeyC', label: 'S\'accroupir' }, { code: 'Space', label: 'Sauter' },
  { code: 'KeyR', label: 'Recharger' }, { code: 'KeyE', label: 'Poser / désamorcer / ramasser' },
  { code: 'IntlBackslash', label: 'Coup de couteau' },
  { code: 'KeyV', label: 'Équipement létal · mort : vue FPS' }, { code: 'KeyG', label: 'Équipement tactique · fumigène' }, { code: 'KeyT', label: 'Équipement tactique · flash' },
  ...SLOT_KEYS.map((code, i) => ({ code, label: i ? `${i + 1}e série d'éliminations prête` : '1re série d\'éliminations prête' })),
  { code: 'KeyP', label: 'Changer de classe' }, { code: 'KeyF', label: 'Lampe (nuit)' }, { code: 'KeyN', label: 'Dézoomer la carte' },
  { code: 'KeyX', label: 'Mort : avance rapide' }, { code: 'KeyH', label: 'Lâcher la bombe' }, { code: 'Tab', label: 'Scores' },
];
const LS = 'nova.keys', CODES = new Set(ACTIONS.map(a => a.code));
const RESERVED = new Set(['Escape', 'F3', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight']);
// labels when the browser cannot tell the layout: AZERTY, like the rest of the interface
const AZERTY = { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!' };
const NAMED = { Space: 'Espace', Tab: 'Tab', ShiftLeft: 'Maj', ShiftRight: 'Maj D', ControlLeft: 'Ctrl', ControlRight: 'Ctrl D', AltLeft: 'Alt', AltRight: 'Alt Gr', CapsLock: 'Verr. maj', Enter: 'Entrée',
  Backspace: 'Retour', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', IntlBackslash: '<', Backquote: '²', MouseMiddle: 'Clic molette' };

// name of a physical key, for the player; layout: the browser's own map of the keyboard, when it gives one
export const keyName = (p, layout) => NAMED[p] || p.match(/^Digit(\d)/)?.[1] || layout?.get(p)?.toUpperCase() || AZERTY[p] || p.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Pavé ');
// the keys the player changed: { canonical: physical }
export function savedKeys() {
  const map = {};
  try { const s = JSON.parse(localStorage.getItem(LS)) || {}; for (const k in s) if (CODES.has(k) && typeof s[k] === 'string') map[k] = s[k]; } catch { /* private mode */ }
  // a key taken before it became the default of an action: that action gets the one left free, as when keys are swapped
  for (const c of Object.keys(map)) { const p = map[c]; if (p !== c && CODES.has(p) && !map[p] && !Object.values(map).includes(c)) map[p] = c; }
  return map;
}

export function createKeybinds() {
  let map = savedKeys(), layout = null, capture = null;
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(map)); } catch { /* private mode */ } };
  const keyOf = c => map[c] ?? c;                                   // physical key of an action
  const actionOf = p => { for (const c of CODES) if (keyOf(c) === p) return c; return null; };
  const binds = {
    actions: ACTIONS, keyOf,
    onChange: null, // set by the HUD
    label(c) {
      return keyName(keyOf(c), layout);
    },
    // bind an action; a key already used by another action is swapped with it
    set(c, p) {
      if (!CODES.has(c) || RESERVED.has(p)) return false;
      const old = keyOf(c), other = actionOf(p);
      if (other && other !== c) map[other] = old;
      map[c] = p; for (const k in map) if (map[k] === k) delete map[k];
      save(); binds.onChange?.(); return true;
    },
    reset() { map = {}; save(); binds.onChange?.(); },
    captureNext(fn) { capture = fn; }, // next key pressed (or click of the wheel) goes to fn(code), null = cancelled (Escape)
  };
  navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; binds.onChange?.(); }, () => {});
  const translate = e => {
    if (!e.isTrusted) return; // gamepad and our own rewritten events
    if (capture && e.type === 'keydown') {
      e.preventDefault(); e.stopImmediatePropagation();
      const f = capture; capture = null; f(e.code === 'Escape' ? null : e.code); return;
    }
    if (e.target?.type === 'text') return; // typing a name
    const c = actionOf(e.code);
    if (c === e.code || (!c && !CODES.has(e.code))) return; // untouched key
    e.stopImmediatePropagation(); e.preventDefault();
    if (c) dispatchEvent(new KeyboardEvent(e.type, { code: c, key: c, repeat: e.repeat, bubbles: true }));
  };
  addEventListener('keydown', translate, true); addEventListener('keyup', translate, true);
  // the event goes on (the other listeners ignore this button), only the scrolling of the page by the browser is stopped
  const wheelClick = e => {
    if (e.button !== 1 || !e.isTrusted) return;
    e.preventDefault();
    if (capture && e.type === 'mousedown') { const f = capture; capture = null; f('MouseMiddle'); return; }
    const c = actionOf('MouseMiddle');
    if (c) dispatchEvent(new KeyboardEvent(e.type === 'mousedown' ? 'keydown' : 'keyup', { code: c, key: c, bubbles: true }));
  };
  addEventListener('mousedown', wheelClick, true); addEventListener('mouseup', wheelClick, true);
  return binds;
}
