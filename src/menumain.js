// The menus on their own: home, classes, profile, settings, lobby and its vote. No map, no soldier, no 3D view: ctx has neither world, game nor
// bots, and what reads them copes with it (`?.`). The voted map comes with main.js, in another loading of the page (world/maps/index.js).
import * as THREE from 'three';
import './core/assets.js';
import { EventBus } from './core/events.js';
import { Input } from './core/input.js';
import { Player } from './core/player.js';
import { WEAPONS } from './weapon/index.js';
import { createLoadout } from './weapon/loadout.js';
import { createCareer } from './career/index.js';
import { createHud } from './hud/index.js';
import { createAudio } from './audio/index.js';
import { createGamepad } from './core/gamepad.js';
import { createTouch } from './touch/index.js';
import { createPerf } from './core/perf.js';
import { loading } from './core/loading.js';

const ctx = {
  THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 600), // never drawn
  events: new EventBus(), input: new Input(document.getElementById('app')), time: 0, paused: true, loading: true, actors: [],
};
ctx.gamepad = createGamepad(ctx);
ctx.input.padRecent = () => ctx.gamepad.connected && ctx.gamepad.lastUse > (ctx.lastMouseUse ?? -1e9);
ctx.player = new Player(ctx); ctx.actors.push(ctx.player);
ctx.weapon = { defs: WEAPONS }; ctx.weapon.loadout = createLoadout(ctx, WEAPONS, ctx.weapon, () => {});
ctx.perf = createPerf(ctx.events);
ctx.audio = createAudio(ctx);
ctx.career = createCareer(ctx);
ctx.hud = createHud(ctx); ctx.events.emit('perf:toggle', { on: ctx.perf.on }); // the HUD shows the saved state
ctx.touch = createTouch(ctx);
window.__ctx = ctx; // debug
for (const t of ['mousedown', 'keydown']) addEventListener(t, e => { if (e.isTrusted) ctx.lastMouseUse = performance.now(); }, { capture: true });

let last = performance.now();
(function frame() {
  requestAnimationFrame(frame); const t = performance.now(), dt = Math.min((t - last) / 1000, 1 / 20); last = t;
  ctx.gamepad.update(dt); ctx.touch.update(); ctx.audio.update?.(dt); ctx.hud.update(dt); ctx.input.endFrame();
})();
ctx.loading = false; loading.done(); console.log('[menu] ready:', Math.round(performance.now()), 'ms');
