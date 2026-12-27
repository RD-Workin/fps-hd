// Rebindable keys. Every module keeps listening to its canonical code (KeyG = smoke, KeyC = crouch…); this layer sits in
// front of them (first capture listener on window, installed by core/input.js) and rewrites the physical key pressed into
// the canonical code of the action bound to it. Saved in localStorage 'nova.keys' as { canonical: physical }.
export const ACTIONS = [
  { code: 'KeyW', label: 'Avancer' }, { code: 'KeyS', label: 'Reculer' }, { code: 'KeyA', label: 'Aller à gauche' }, { code: 'KeyD', label: 'Aller à droite' },
  { code: 'ShiftLeft', label: 'Sprinter' }, { code: 'KeyZ', label: 'Marcher sans bruit' }, { code: 'KeyC', label: 'S\'accroupir' }, { code: 'Space', label: 'Sauter' },
  { code: 'KeyR', label: 'Recharger' }, { code: 'KeyE', label: 'Poser / désamorcer / ramasser' },
  { code: 'IntlBackslash', label: 'Coup de couteau' },
  { code: 'KeyV', label: 'Équipement létal · mort : vue FPS' }, { code: 'KeyG', label: 'Équipement tactique · fumigène' }, { code: 'KeyT', label: 'Équipement tactique · flash' }, { code: 'KeyQ', label: 'Drone (3 éliminations d\'affilée)' },
  { code: 'KeyY', label: 'Caisse de ravitaillement (5 éliminations)' }, { code: 'KeyU', label: 'Frappe de mortier (7 éliminations)' }, { code: 'KeyI', label: 'Nuke (25 éliminations)' },
  { code: 'KeyF', label: 'Lampe (nuit)' }, { code: 'KeyN', label: 'Dézoomer la carte' }, { code: 'KeyB', label: 'Boutique (compétitif)' },
  { code: 'KeyX', label: 'Lâcher l\'arme · mort : avance rapide' }, { code: 'KeyH', label: 'Lâcher la bombe' }, { code: 'Tab', label: 'Scores' },
];
const LS = 'nova.keys', CODES = new Set(ACTIONS.map(a => a.code));
const RESERVED = new Set(['Escape', 'F3', 'F5', 'F11', 'F12', 'MetaLeft', 'MetaRight']);
// labels when the browser cannot tell the layout: AZERTY, like the rest of the interface
const AZERTY = { KeyQ: 'A', KeyA: 'Q', KeyW: 'Z', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!' };
const NAMED = { Space: 'Espace', Tab: 'Tab', ShiftLeft: 'Maj', ShiftRight: 'Maj D', ControlLeft: 'Ctrl', ControlRight: 'Ctrl D', AltLeft: 'Alt', AltRight: 'Alt Gr', CapsLock: 'Verr. maj', Enter: 'Entrée',
  Backspace: 'Retour', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', IntlBackslash: '<', Backquote: '²' };

export function createKeybinds() {
  let map = {}, layout = null, capture = null;
  try { const s = JSON.parse(localStorage.getItem(LS)) || {}; for (const k in s) if (CODES.has(k) && typeof s[k] === 'string') map[k] = s[k]; } catch { /* private mode */ }
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(map)); } catch { /* private mode */ } };
  const keyOf = c => map[c] ?? c;                                   // physical key of an action
  const actionOf = p => { for (const c of CODES) if (keyOf(c) === p) return c; return null; };
  const binds = {
    actions: ACTIONS, keyOf,
    onChange: null, // set by the HUD
    label(c) {
      const p = keyOf(c); if (NAMED[p]) return NAMED[p];
      const l = layout?.get(p); if (l) return l.toUpperCase();
      return AZERTY[p] || p.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Pavé ');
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
    captureNext(fn) { capture = fn; }, // next key pressed goes to fn(code), null = cancelled (Escape)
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
  return binds;
}
