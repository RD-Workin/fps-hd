// Manette (Gamepad API, « standard » mapping: Xbox / PlayStation / most USB pads). Polled once per frame from main.js.
//
// In game the pad drives ctx.input exactly like the keyboard + mouse: held buttons put their key code in input.keys,
// one-shot actions dispatch a synthetic keydown/keyup on window (grenades, lamp, weapon choice, map zoom, spectator…
// all keep their own listeners), the right stick feeds input.mouseDX/DY, the triggers fire / aim.
//   LS move (light tilt = walk, L3 = sprint until the stick is released) · RS aim · RT fire · LT aim down sights · A jump · B crouch · X reload · Y plant / defuse
//   (hold) + spectator view · LB smoke · RB flash · D-pad ← → weapon (buy time), ↑ map zoom, ↓ kill streak reward when one is ready (held: lamp), else lamp · View scores (hold) ·
//   Menu pause. R3 buy menu (Compétitif, hud/shop.js: then ← → = items 1 / 2, B / R3 closes), else tap = quick knife, held = lethal item). Light aim slow-down over an enemy (« Aide à la visée », off in the settings).
// Without pointer lock the game is paused: playing with the pad uses input.padLocked instead (input.requestLock() picks
// it when the pad was used last). In menus the HUD reads gamepad.nav (edge-triggered directions / buttons).
const DEAD = 0.16;
const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// buttons that become keyboard keys while playing: [button, code, key]
const KEYMAP = [
  [BTN.A, 'Space', ' '], [BTN.B, 'KeyC', 'c'], [BTN.X, 'KeyR', 'r'], [BTN.Y, 'KeyE', 'e'], [BTN.LB, 'KeyG', 'g'], [BTN.RB, 'KeyT', 't'],
  [BTN.LEFT, 'Digit1', '1'], [BTN.RIGHT, 'Digit2', '2'], [BTN.UP, 'KeyN', 'n'], [BTN.VIEW, 'Tab', 'Tab'], 
];

export function createGamepad(ctx) {
  const input = ctx.input;
  const prev = new Array(17).fill(false);
  const held = new Set();          // key codes currently held by the pad
  const pad = {
    connected: false, name: '', lastUse: -1e9, aimAssist: true, vibration: true, sens: 3.2, // rad/s at full tilt
    nav: { up: 0, down: 0, left: 0, right: 0, a: 0, b: 0, x: 0, y: 0, lb: 0, rb: 0, menu: 0 }, // 1 on the frame it fires
    get active() { return this.connected && performance.now() - this.lastUse < 120000; },
    rumble(strong, weak, ms) {
      if (!this.vibration || !this.connected) return;
      const gp = current(); const a = gp?.vibrationActuator;
      try { a?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }); } catch { /* not supported */ }
    },
    update, BTN,
  };
  let idx = -1;
  const current = () => { const list = navigator.getGamepads?.() || []; if (idx >= 0 && list[idx]) return list[idx]; for (const g of list) if (g && g.connected) { idx = g.index; return g; } return null; };
  addEventListener('gamepadconnected', e => {
    idx = e.gamepad.index; pad.connected = true; pad.name = e.gamepad.id.replace(/\s*\(.*$/, '').slice(0, 40) || 'Manette';
    ctx.events.emit('hud:toast', { text: `Manette connectée : ${pad.name}` }); ctx.events.emit('gamepad:connected', { name: pad.name });
  });
  addEventListener('gamepaddisconnected', e => {
    if (e.gamepad.index !== idx) return;
    idx = -1; pad.connected = !!current(); releaseAll();
    if (input.padLocked) input.exitLock();
    ctx.events.emit('hud:toast', { text: 'Manette déconnectée', kind: 'warn' }); ctx.events.emit('gamepad:disconnected', {});
  });

  const key = (type, code, k) => dispatchEvent(new KeyboardEvent(type, { code, key: k, bubbles: true }));
  function press(code, k) { if (held.has(code)) return; held.add(code); key('keydown', code, k); }
  function release(code, k) { if (!held.has(code)) return; held.delete(code); key('keyup', code, k); }
  const tap = code => { key('keydown', code, ''); key('keyup', code, ''); };
  let r3T = -1; // R3: time held while it may still be a tap
  let downT = 0, downCode = ''; // D-pad ↓: time held, reward to launch on release
  function releaseAll() {
    downCode = ''; r3T = -1;
    for (const [, code, k] of KEYMAP) release(code, k);
    for (const c of ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'KeyZ', 'KeyX', 'KeyB', 'KeyV']) release(c, '');
    sprint = false;
    if (padFire) { input.fireDown = false; padFire = false; } if (padAim) { input.aimDown = false; padAim = false; }
  }
  const dz = v => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * (Math.abs(v) - DEAD) / (1 - DEAD));
  let padFire = false, padAim = false, sprint = false;
  const rep = { dir: '', t: 0 };
  const _o = new ctx.THREE.Vector3(), _d = new ctx.THREE.Vector3();

  // rumble on own shots / damage / explosion
  ctx.events.on('weapon:fire', e => { if (pad.active && input.locked) pad.rumble(e?.weapon === 'sniper' ? 0.6 : 0.18, e?.weapon === 'sniper' ? 0.4 : 0.35, e?.weapon === 'sniper' ? 140 : 60); });
  ctx.events.on('player:damaged', e => { if (pad.active && input.locked) pad.rumble(Math.min(1, 0.3 + (e?.amount || 20) / 60), 0.5, 180); });
  ctx.events.on('bomb:exploded', () => { if (pad.active) pad.rumble(1, 1, 700); });
  ctx.events.on('nuke:blast', () => { if (pad.active) pad.rumble(1, 1, 1500); });

  function update(dt) {
    for (const k in pad.nav) pad.nav[k] = 0;
    const gp = current();
    if (!gp) { if (pad.connected) { pad.connected = false; releaseAll(); } return; }
    if (!pad.connected) { pad.connected = true; pad.name = gp.id.replace(/\s*\(.*$/, '').slice(0, 40) || 'Manette'; }
    const b = i => { const x = gp.buttons[i]; return !!x && (x.pressed || x.value > 0.5); };
    const val = i => gp.buttons[i]?.value ?? 0;
    const now = gp.buttons.map((_, i) => b(i));
    const edge = i => now[i] && !prev[i];
    const lx = dz(gp.axes[0] || 0), ly = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    if (now.some(Boolean) || Math.hypot(gp.axes[0] || 0, gp.axes[1] || 0) > 0.3 || Math.hypot(gp.axes[2] || 0, gp.axes[3] || 0) > 0.3) pad.lastUse = performance.now();

    if (input.locked) { // pad play, or pad picked up while the mouse is locked
      if (edge(BTN.MENU)) { input.exitLock(); releaseAll(); prev.splice(0, now.length, ...now); return; }
      // movement: stick direction as keys (player.js normalizes the wish direction); light tilt = walk
      const mag = Math.hypot(lx, ly), alive = !!ctx.player?.alive;
      // L3: sprint while running (latched until the stick lets go), else drop the weapon / fast-forward once dead
      if (edge(BTN.L3) && alive && ly < -0.5) sprint = true;
      if (!alive || ly > -0.4) sprint = false;
      if (now[BTN.L3] && !sprint) press('KeyX', 'x'); else release('KeyX', 'x');
      // R3: buy menu during the buy time, else tap = quick knife, held = lethal item (thrown on release)
      const shopKey = ctx.shop?.open || !!ctx.game?.economy?.canBuyNow?.(ctx.player);
      if (edge(BTN.R3)) { if (shopKey || !alive) press(shopKey ? 'KeyB' : 'KeyV', ''); else r3T = 0; }
      else if (now[BTN.R3]) { if (r3T >= 0 && (r3T += dt) > 0.18) { r3T = -1; press('KeyV', ''); } }
      else { if (r3T >= 0) { r3T = -1; tap('IntlBackslash'); } release('KeyB', 'b'); release('KeyV', 'v'); }
      // D-pad ↓: tap = next kill streak reward when one is ready (or close the strike map), held or none ready = lamp
      if (edge(BTN.DOWN)) { downT = 0; downCode = ctx.strike?.aiming ? 'KeyU' : ctx.streaks?.next?.code || ''; if (!downCode) tap('KeyF'); }
      else if (now[BTN.DOWN] && downCode && (downT += dt) > 0.35) { downCode = ''; tap('KeyF'); }
      else if (!now[BTN.DOWN] && downCode) { const c = downCode; downCode = ''; tap(c); }
      for (const [code, on] of [['KeyW', ly < -0.35 * mag && mag > 0], ['KeyS', ly > 0.35 * mag && mag > 0], ['KeyA', lx < -0.35 * mag && mag > 0], ['KeyD', lx > 0.35 * mag && mag > 0], ['KeyZ', mag > 0 && mag < 0.55], ['ShiftLeft', sprint]]) {
        if (on) press(code, ''); else release(code, '');
      }
      // look: response curve (fine aim near the centre), aim slow-down over an enemy
      let k = pad.sens * dt / Math.max(1e-5, input.sensitivity);
      if (pad.aimAssist && (rx || ry) && ctx.player?.alive && ctx.bots?.raycast) {
        ctx.camera.getWorldPosition(_o); ctx.camera.getWorldDirection(_d);
        const h = ctx.bots.raycast(_o, _d, 80);
        if (h?.actor && h.actor.alive && !(ctx.game?.isAlly ? ctx.game.isAlly(h.actor) : h.actor.team === ctx.player.team)) k *= 0.55;
      }
      const pdx = Math.sign(rx) * rx * rx * k, pdy = Math.sign(ry) * ry * ry * k * (input.invertY ? -1 : 1);
      input.mouseDX += pdx; input.mouseDY += pdy; input.padDX = pdx; input.padDY = pdy; // padDX/DY: shop cursor (hud/shop.js)
      // triggers
      const fire = val(BTN.RT) > 0.45, aim = val(BTN.LT) > 0.35;
      if (fire && !padFire) { input.fireDown = true; input.firePressed = true; } else if (!fire && padFire) input.fireDown = false;
      if (aim !== padAim) input.aimDown = aim;
      padFire = fire; padAim = aim;
      for (const [i, code, kk] of KEYMAP) { if (now[i]) press(code, kk); else release(code, kk); }
      if (edge(BTN.Y) && !alive) key('keydown', 'KeyV', 'v'), key('keyup', 'KeyV', 'v'); // spectator: allied first-person view
    } else {
      if (held.size || padFire || padAim) releaseAll();
      // menus: edge-triggered navigation with auto-repeat on directions
      const dir = (now[BTN.UP] || ly < -0.6) ? 'up' : (now[BTN.DOWN] || ly > 0.6) ? 'down' : (now[BTN.LEFT] || lx < -0.6) ? 'left' : (now[BTN.RIGHT] || lx > 0.6) ? 'right' : '';
      if (dir !== rep.dir) { rep.dir = dir; rep.t = 0.38; if (dir) pad.nav[dir] = 1; }
      else if (dir && (rep.t -= dt) <= 0) { rep.t = 0.09; pad.nav[dir] = 1; }
      for (const [n, i] of [['a', BTN.A], ['b', BTN.B], ['x', BTN.X], ['y', BTN.Y], ['lb', BTN.LB], ['rb', BTN.RB], ['menu', BTN.MENU]]) if (edge(i)) pad.nav[n] = 1;
    }
    for (let i = 0; i < now.length; i++) prev[i] = now[i];
  }
  return pad;
}
