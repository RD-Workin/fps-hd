// Input: physical key codes (event.code) so ZQSD on AZERTY == WASD on QWERTY.
// Z/W = forward, S = back, Q/A = left, D = right, Shift = sprint, W/Z (left of X) = walk silently, Space = jump, C/Ctrl = crouch,
// E (hold) = plant / defuse, F = flashlight (night). Left click = fire, right click (hold) = aim down sights, R = reload. Pointer lock on click.
import { createKeybinds } from './keybinds.js';
export class Input {
  constructor(dom) {
    this.dom = dom;
    this.binds = createKeybinds(); // first: rewrites rebound keys before every other listener
    this.aimToggle = false; this.crouchToggle = false; // settings: press once instead of holding
    this._crouched = false;        // crouch state in toggle mode
    this.jumpPressed = false;      // Space pressed this frame
    this.keys = new Set();
    this.mouseDX = 0; this.mouseDY = 0;
    this.fireDown = false;         // left button held
    this.firePressed = false;      // left button pressed this frame
    this.reloadPressed = false;    // R pressed this frame
    this.aimDown = false;          // right button held (ADS)
    this.mouseLocked = false;      // pointer lock (mouse + keyboard)
    this.padLocked = false;        // playing with the gamepad (core/gamepad.js): no pointer lock needed
    this.touchLocked = false;      // playing with the fingers (touch/index.js): no pointer lock either
    this.handsFree = false;        // the match has started by itself after the loading: played at once, the mouse is taken at the first click or key (browsers ask for one)
    this.browsing = false;         // choosing a class while the match goes on (hud/classmenu.js): not locked, not paused
    this.touchRecent = () => false; // set by the touch module
    this.stick = null;             // thumb on the touch stick: {x, y (-1..1, y down), walk, run}
    this.padRecent = () => false;  // set by the gamepad module: was the pad the last device used?
    this.sensitivity = 0.0022;
    this.invertY = false;
    // keys of the game do nothing meanwhile; the menu keeps its own (arrows, Enter, Escape)
    addEventListener('keydown', e => { if (this.browsing && e.code !== 'KeyP' && e.target?.type !== 'text' && this.binds.actions.some(a => a.code === e.code)) { if (e.code === 'Tab') return; e.stopImmediatePropagation(); } }, true);
    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (!e.repeat && this.locked) {
        if (e.code === 'KeyC' || e.code === 'ControlLeft') this._crouched = !this._crouched;
        else if (e.code === 'Space') { this.jumpPressed = true; this._crouched = false; } else if (e.code === 'ShiftLeft') { this._crouched = false; if (this.aimToggle) this.aimDown = false; }
      }
      if (e.code === 'KeyR' && !e.repeat && this.locked) this.reloadPressed = true; if (e.code === 'Space' || e.code === 'Tab') e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fireDown = false; this.aimDown = false; this._crouched = false; });
    addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousedown', e => {
      if (!this.locked || this.touchLocked) return; // (touch: browsers also send a mouse click for each tap)
      if (e.button === 0) { this.fireDown = true; this.firePressed = true; }
      if (e.button === 2) this.aimDown = this.aimToggle ? !this.aimDown : true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.fireDown = false; if (e.button === 2 && !this.aimToggle) this.aimDown = false; });
    addEventListener('mousemove', e => { if (this.mouseLocked || (this.handsFree && !this.touchLocked)) { this.mouseDX += e.movementX; this.mouseDY += e.movementY * (this.invertY ? -1 : 1); } });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && this.grabbing && !this.handsFree) { this.grabbing = false; document.exitPointerLock(); return; } // came too late: a menu has been opened meanwhile
      this.mouseLocked = document.pointerLockElement === this.dom; if (this.mouseLocked) this.browsing = this.handsFree = false; if (!this.locked) { this.fireDown = false; this.aimDown = false; } });
    // Échap opens the pause, P the classes: neither wants the mouse taken
    for (const t of ['mousedown', 'keydown']) addEventListener(t, e => { if (this.handsFree && e.isTrusted && !this.touchLocked && !['Escape', 'KeyP'].includes(e.code)) this.requestLock(true); });
    addEventListener('blur', () => { if (this.handsFree && !this.padLocked && !this.touchLocked) this.exitLock(); }); // as when a taken mouse is lost
    // Échap leaves gamepad play too (the browser handles it for pointer lock)
    addEventListener('keydown', e => { if (e.code === 'Escape' && (this.padLocked || this.touchLocked || this.handsFree) && !this.mouseLocked) this.exitLock(); });
  }
  // "locked" = in game (not paused): pointer lock, gamepad play or touch play
  get locked() { return this.mouseLocked || this.padLocked || this.touchLocked || this.handsFree; }
  get device() { return this.padRecent() ? 'pad' : this.touchRecent() ? 'touch' : 'mouse'; }
  _lockChanged() { document.dispatchEvent(new Event('pointerlockchange')); } // main.js / HUD / modules listen to this one
  requestLock(grab = false) { // grab: by the first click or key of a match that started by itself
    this.grabbing = grab;
    if (this.padRecent()) { if (!this.padLocked) { this.padLocked = true; this.browsing = false; this._lockChanged(); } return; }
    if (this.touchRecent()) { if (!this.touchLocked) { this.touchLocked = true; this.browsing = false; this._lockChanged(); } return; }
    try { const p = this.dom.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => this.dom.requestPointerLock()); } catch { this.dom.requestPointerLock(); }
  }
  // in the game without any click: device = what the player held before the page was reloaded with the map
  enter(device = this.device) {
    this.padLocked = device === 'pad'; this.touchLocked = device === 'touch'; this.handsFree = !this.touchLocked; this.browsing = false;
    this._lockChanged();
  }
  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.padLocked || this.touchLocked || this.handsFree) { this.padLocked = this.touchLocked = this.handsFree = false; this._lockChanged(); }
  }
  down(...codes) { return !this.browsing && codes.some(c => this.keys.has(c)); }
  // 0 or 1 with keys, anything in between with the touch stick
  get forward() { return this.stick ? Math.max(0, -this.stick.y) : this.down('KeyW', 'ArrowUp') ? 1 : 0; }
  get back() { return this.stick ? Math.max(0, this.stick.y) : this.down('KeyS', 'ArrowDown') ? 1 : 0; }
  get left() { return this.stick ? Math.max(0, -this.stick.x) : this.down('KeyA', 'ArrowLeft') ? 1 : 0; }
  get right() { return this.stick ? Math.max(0, this.stick.x) : this.down('KeyD', 'ArrowRight') ? 1 : 0; }
  get jump() { return this.down('Space'); }
  get crouch() { return this.crouchToggle || this.touchLocked ? this._crouched : this.down('KeyC', 'ControlLeft'); }
  get walk() { return !!this.stick?.walk || this.down('KeyZ'); }
  get sprint() { return !!this.stick?.run || this.down('ShiftLeft'); }
  get use() { return this.down('KeyE'); } // F = flashlight (Ops de nuit, weapon/flashlight.js)
  get scoreboard() { return this.down('Tab'); }
  endFrame() { this.mouseDX = 0; this.mouseDY = 0; this.padDX = 0; this.padDY = 0; this.firePressed = false; this.reloadPressed = false; this.jumpPressed = false; }
}
