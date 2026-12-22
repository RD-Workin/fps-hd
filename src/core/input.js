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
    this.padRecent = () => false;  // set by the gamepad module: was the pad the last device used?
    this.sensitivity = 0.0022;
    this.invertY = false;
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
      if (!this.locked) return;
      if (e.button === 0) { this.fireDown = true; this.firePressed = true; }
      if (e.button === 2) this.aimDown = this.aimToggle ? !this.aimDown : true;
    });
    addEventListener('mouseup', e => { if (e.button === 0) this.fireDown = false; if (e.button === 2 && !this.aimToggle) this.aimDown = false; });
    addEventListener('mousemove', e => { if (this.mouseLocked) { this.mouseDX += e.movementX; this.mouseDY += e.movementY * (this.invertY ? -1 : 1); } });
    document.addEventListener('pointerlockchange', () => { this.mouseLocked = document.pointerLockElement === this.dom; if (!this.locked) { this.fireDown = false; this.aimDown = false; } });
    // Échap leaves gamepad play too (the browser handles it for pointer lock)
    addEventListener('keydown', e => { if (e.code === 'Escape' && this.padLocked && !this.mouseLocked) this.exitLock(); });
  }
  // "locked" = in game (not paused): pointer lock, or gamepad play
  get locked() { return this.mouseLocked || this.padLocked; }
  _lockChanged() { document.dispatchEvent(new Event('pointerlockchange')); } // main.js / HUD / modules listen to this one
  requestLock() {
    if (this.padRecent()) { if (!this.padLocked) { this.padLocked = true; this._lockChanged(); } return; }
    try { const p = this.dom.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => this.dom.requestPointerLock()); } catch { this.dom.requestPointerLock(); }
  }
  exitLock() {
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.padLocked) { this.padLocked = false; this._lockChanged(); }
  }
  down(...codes) { return codes.some(c => this.keys.has(c)); }
  get forward() { return this.down('KeyW', 'ArrowUp') ? 1 : 0; }
  get back() { return this.down('KeyS', 'ArrowDown') ? 1 : 0; }
  get left() { return this.down('KeyA', 'ArrowLeft') ? 1 : 0; }
  get right() { return this.down('KeyD', 'ArrowRight') ? 1 : 0; }
  get jump() { return this.down('Space'); }
  get crouch() { return this.crouchToggle ? this._crouched : this.down('KeyC', 'ControlLeft'); }
  get walk() { return this.down('KeyZ'); }
  get sprint() { return this.down('ShiftLeft'); }
  get use() { return this.down('KeyE'); } // F = flashlight (Ops de nuit, weapon/flashlight.js)
  get scoreboard() { return this.down('Tab'); }
  endFrame() { this.mouseDX = 0; this.mouseDY = 0; this.padDX = 0; this.padDY = 0; this.firePressed = false; this.reloadPressed = false; this.jumpPressed = false; }
}
