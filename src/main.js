import * as THREE from 'three';
import './core/assets.js'; // before every module that loads a file when it is read (weapon/hdskin.js, game/bombModel.js)
import { PHONE } from './core/device.js';
import { EventBus } from './core/events.js';
import { Input } from './core/input.js';
import { Physics } from './core/physics.js';
import { Player } from './core/player.js';
import { Combat } from './core/combat.js';
import { createWorld } from './world/index.js';
import { createWeapon } from './weapon/index.js';
import { createBots } from './bots/index.js';
import { createGame } from './game/index.js';
import { createSpectator } from './spectator/index.js';
import { createStreaks } from './game/streaks.js';
import { createCareer } from './career/index.js';
import { createHud } from './hud/index.js';
import { createAudio } from './audio/index.js';
import { createGrenades } from './grenades/index.js';
import { createPlaced } from './gear/placed.js';
import { createBeacons } from './gear/beacon.js';
import { preloadSoldiers } from './soldiers/index.js';
import { chunkStatics } from './core/chunks.js';
import { createGamepad } from './core/gamepad.js';
import { createTouch } from './touch/index.js';
import { preloadCamos } from './weapon/camoskin.js';
import { weapon3p } from './soldiers/weapons3p.js';
import { loading } from './core/loading.js';
import { bombReady } from './game/bombModel.js';
import { hdWeapons } from './weapon/hdskin.js';

// ---- renderer / scene / camera (shared) ----
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); // budget: see docs/PERF.md
renderer.setSize(app.clientWidth || innerWidth, app.clientHeight || innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.03, 600);
camera.rotation.order = 'YXZ';
scene.add(camera); // so the viewmodel (child of camera) renders

const ctx = {
  THREE, renderer, scene, camera,
  events: new EventBus(),
  input: new Input(renderer.domElement),
  physics: new Physics(),
  time: 0,          // seconds since start (game clock, paused when paused)
  paused: true,
  loading: true,    // loading screen up: nothing is simulated or drawn (see start() below)
  actors: [],       // [player, ...bots] — every Actor
  effects: null,    // set by weapon module (impacts/tracers/muzzle), optional for others
};
ctx.combat = new Combat(ctx);
ctx.gamepad = createGamepad(ctx); // manette: drives ctx.input in game, ctx.gamepad.nav in menus (core/gamepad.js)
ctx.input.padRecent = () => ctx.gamepad.connected && ctx.gamepad.lastUse > (ctx.lastMouseUse ?? -1e9);
ctx.player = new Player(ctx);

preloadSoldiers(renderer);        // start fetching the HD soldier glb right away
ctx.world = createWorld(ctx);     // map, lights, sky, post-processing, colliders, spawns, sites
ctx.worldChunks = chunkStatics(scene, { bounds: ctx.world.bounds, noAO: ctx.world.noAO, ...ctx.world.chunks }); // perf: map-wide static meshes split into 96 m tiles so frustum culling works (core/chunks.js)
ctx.weapon = createWeapon(ctx);   // viewmodel, shooting, recoil, reload, effects
ctx.bots = createBots(ctx);       // AI actors
ctx.spectator = createSpectator(ctx); // match between bots only: free camera or one bot followed
ctx.game = createGame(ctx);       // Search & Destroy rules
createStreaks(ctx);               // kill streak rewards: ctx.streaks, ctx.drone, ctx.supply, ctx.strike, ctx.nuke
ctx.gear = createPlaced(ctx);     // Claymores and detectors laid on the ground
ctx.beacons = createBeacons(ctx); // tactical beacons: where their owner comes back (gear/beacon.js)
ctx.grenades = createGrenades(ctx); // grenades and other items of the classes (player keys V, G, T; bots use them too)
ctx.audio = createAudio(ctx);     // Web Audio: weapon, steps, bomb, UI (mute: M)
ctx.career = createCareer(ctx);   // profiles, XP and levels, combat statistics (after the game: reads its results)
ctx.hud = createHud(ctx);         // DOM HUD, minimap, hitmarkers, menus

ctx.touch = createTouch(ctx);     // phones and tablets: drives ctx.input, buttons over the HUD (last: it reads everybody)

ctx.refreshActors = () => { ctx.actors = ctx.spectator.on ? [...ctx.bots.list] : [ctx.player, ...ctx.bots.list]; };
ctx.refreshActors();
ctx.game.init?.();
window.__ctx = ctx; window.__THREE = THREE; // debug

// Night and rain change the lights / shaders: compile them in the menu, not at the first frame of the round.
const warmShaders = () => { if (!ctx.loading) ctx.world.prewarm(); };
ctx.events.on('world:night', () => setTimeout(warmShaders, 0));
ctx.events.on('world:weather', () => setTimeout(warmShaders, 0));

// The picture always has the size of #app as it is laid out, checked at each frame. Not `resize` + innerWidth: an iPhone coming back
// to the game can report the size of the other orientation, and send nothing when it is right again (3D view enlarged and cut).
const drawn = new THREE.Vector2();
function fit() {
  const w = app.clientWidth, h = app.clientHeight; if (!w || !h) return;
  renderer.getSize(drawn); const aspect = w / h;
  if (camera.aspect !== aspect) { camera.aspect = aspect; camera.updateProjectionMatrix(); }
  if (drawn.x === w && drawn.y === h) return;
  renderer.setSize(w, h, false); ctx.world.resize(w, h);
}

// WebGL context loss (driver reset, GPU memory exhausted, GPU process crash): without this the canvas just stays black.
// three keeps the scene; on restore it re-uploads what it needs, the world re-bakes its shadows. Meanwhile a message
// instead of a black screen, and the frame loop skips rendering. ?ctxloss=N simulates a loss N s after load (test).
let contextLost = false, lostAt = 0, ctxNote = null;
const ctxMessage = (text) => {
  if (!ctxNote) ctxNote = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:200;background:#0b0d10;color:#d8d2c4;font:600 18px/1.4 system-ui,sans-serif;text-align:center;pointer-events:none' });
  ctxNote.textContent = text; if (text) document.body.appendChild(ctxNote); else ctxNote.remove();
};
renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); // lets the browser restore the context
  contextLost = true; lostAt = performance.now(); ctx.contextLosses = (ctx.contextLosses || 0) + 1;
  console.warn('[main] WebGL context lost');
  ctxMessage('Récupération de l\u2019affichage\u2026');
  setTimeout(() => { if (contextLost && performance.now() - lostAt > 7900) ctxMessage('L\u2019affichage ne revient pas : recharge la page (F5).'); }, 8000);
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  console.warn('[main] WebGL context restored after', Math.round(performance.now() - lostAt), 'ms');
  contextLost = false; ctxMessage('');
  ctx.world.onContextRestored?.();
  ctx.events.emit('world:contextRestored');
}, false);
{ const m = /[?&]ctxloss=(\d+)/.exec(location.search); if (m) setTimeout(() => { const ext = renderer.getContext().getExtension('WEBGL_lose_context'); ext?.loseContext(); setTimeout(() => ext?.restoreContext(), 1500); }, +m[1] * 1000); }

// last device used (mouse / keyboard vs gamepad): JOUER / REPRENDRE then uses pointer lock or gamepad play
for (const t of ['mousedown', 'keydown']) addEventListener(t, e => { if (e.isTrusted) ctx.lastMouseUse = performance.now(); }, { capture: true });
// Pause handling: the HUD shows the menu while not locked (except the classes during a game: hud/classmenu.js).
document.addEventListener('pointerlockchange', () => {
  ctx.paused = !ctx.input.locked && !ctx.input.browsing;
  if (ctx.input.browsing) return; // the classes are open over the match, which goes on
  ctx.events.emit(ctx.paused ? 'game:paused' : 'game:resumed');
});

// Perf overlay: F3 or ?fps — fps, frame ms, draw calls, triangles, bots ms (see docs/PERF.md)
// Perf overlay (docs/PERF.md): F3, ?fps or menu « Compteur d'i/s ». Average fps, worst frame and 1 % low over the last
// 2 s, frame ms, draw calls, triangles, bots ms, pixel ratio. ctx.perf.set(on) (HUD), state kept in localStorage.
const perf = { on: /[?&]fps/.test(location.search), el: null, frames: 0, acc: 0, botsMs: 0, hist: new Float32Array(240), hn: 0 };
try { if (localStorage.getItem('nova.fps') === '1') perf.on = true; } catch { /* private mode */ }
ctx.perf = {
  get on() { return perf.on; },
  set(on) { perf.on = !!on; if (perf.el) perf.el.style.display = perf.on ? 'block' : 'none'; try { localStorage.setItem('nova.fps', perf.on ? '1' : '0'); } catch { /* ignore */ } ctx.events.emit('perf:toggle', { on: perf.on }); },
};
ctx.events.emit('perf:toggle', { on: perf.on }); // the HUD (created above) shows the saved state
addEventListener('keydown', e => { if (e.code === 'F3') { e.preventDefault(); ctx.perf.set(!perf.on); } });
function perfTick(dt, botsMs) {
  if (!perf.on) return;
  if (!perf.el) { perf.el = Object.assign(document.createElement('div'), { style: 'position:fixed;right:8px;top:50%;z-index:99;font:12px/1.35 monospace;color:#9f9;background:#000a;padding:6px 8px;pointer-events:none;white-space:pre' }); document.body.appendChild(perf.el); }
  perf.frames++; perf.acc += dt; perf.botsMs += botsMs;
  perf.hist[perf.hn++ % perf.hist.length] = dt;
  if (perf.acc >= 0.5) {
    const i = renderer.info.render, n = Math.min(perf.hn, perf.hist.length), h = Array.from(perf.hist.subarray(0, n)).sort((x, y) => y - x);
    const worst = h[0] * 1000, low1 = 1 / (h[Math.floor(n * 0.01)] || 1), fps = perf.frames / perf.acc;
    perf.el.style.color = fps >= 55 ? '#9f9' : fps >= 40 ? '#fd6' : '#f77';
    perf.el.textContent = `${fps.toFixed(0)} i/s  ${(perf.acc / perf.frames * 1000).toFixed(1)} ms\n1 % bas ${low1.toFixed(0)} i/s  pire ${worst.toFixed(0)} ms\ndraw ${i.calls}  tri ${(i.triangles / 1000).toFixed(0)}k\nbots ${(perf.botsMs / perf.frames).toFixed(2)} ms  px ${renderer.getPixelRatio().toFixed(2)}\nacteurs ${ctx.actors.length}`;
    perf.frames = 0; perf.acc = 0; perf.botsMs = 0;
  }
}

const clock = new THREE.Clock();
let lastDraw = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (ctx.loading) return;
  fit();
  ctx.gamepad.update(dt);
  ctx.touch.update();
  // fast-forward (hud/fastforward.js): while the player is dead, holding X runs the simulation FF_STEPS times per frame
  // spectator: the match can be frozen while the camera moves
  const steps = !ctx.paused && ctx.fastForward?.active ? ctx.fastForward.steps : 1, still = ctx.spectator.on && ctx.spectator.frozen, simDt = still ? 0 : dt;
  for (let i = 0; i < steps; i++) {
    if (!ctx.paused && !still) {
      ctx.time += dt;
      ctx.player.update(dt);
      const tb = performance.now(); ctx.bots.update(dt); var botsMs = performance.now() - tb;
      ctx.weapon.update(dt);
      ctx.game.update(dt);
      ctx.streaks.update(dt);
      ctx.gear.update(dt);
    }
    if (i < steps - 1) { ctx.grenades.update(dt); ctx.beacons.update(dt); ctx.effects?.update?.(dt); }
  }
  ctx.spectator.update(dt);
  ctx.world.update?.(dt);
  ctx.grenades.update(simDt);
  ctx.beacons.update(ctx.paused ? 0 : simDt);
  ctx.effects?.update?.(simDt);
  ctx.audio.update?.(dt);
  ctx.hud.update(dt);
  ctx.input.endFrame();
  // home menu: a picture hides the map, twice a second is enough to keep shadows and shaders ready (quiet fan, smooth menu)
  if (ctx.hud.coversScene && performance.now() - lastDraw < 500) return;
  lastDraw = performance.now();
  if (!contextLost) ctx.world.render(dt);
  perfTick(dt, botsMs || 0);
}
frame();

// Loading screen -> menu. Everything the first round needs is loaded, sent to the GPU, compiled and drawn once behind the
// loading screen (four views around the menu camera: shadow bake, post-processing, driver pipelines), then the menu opens.
// Before, the menu came first and the temporary procedural map, the downloads and the shaders all ran behind it.
async function start() {
  const next = () => new Promise(r => { requestAnimationFrame(r); setTimeout(r, 1000); }); // the timeout: tab in the background
  await loading.wait(Promise.all([ctx.world.ready, preloadSoldiers(renderer), hdWeapons, bombReady, ctx.zombiesReady]));
  await next(); // skins and soldiers swapped in by their own callbacks
  // phones: not ready in advance, this builds every weapon of the game with three camouflages (300 MB)
  if (!PHONE) try { preloadCamos(renderer, scene, Object.keys(ctx.weapon.defs).map(id => weapon3p(id)).filter(Boolean)); } catch (e) { console.warn('[main] camouflages', e); }
  loading.step(0.05, 'Préparation des textures');
  const r = await Promise.race([
    ctx.world.prewarm({ budget: 40, onProgress: k => loading.step(0.05 + 0.35 * k, k < 1 ? 'Préparation des textures' : 'Préparation des lumières et des matériaux') }),
    new Promise(ok => setTimeout(ok, 60000, { textures: 0, materials: 0 })), // a lost WebGL context never reports its shaders ready
  ]);
  const rot = camera.quaternion.clone(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < 4; i++) {
    loading.step(0.75 + 0.06 * i, 'Dernières vérifications'); await next();
    camera.quaternion.copy(rot).premultiply(new THREE.Quaternion().setFromAxisAngle(up, i * Math.PI / 2));
    const hidden = i ? [] : camera.children.filter(o => !o.visible); // first view: with the weapon in hand
    for (const o of hidden) o.visible = true;
    if (!contextLost) ctx.world.render(0);
    for (const o of hidden) o.visible = false;
  }
  camera.quaternion.copy(rot); clock.getDelta();
  window.__prewarmed = r; console.log('[main] ready:', r.textures, 'textures,', r.materials, 'materials,', Math.round(performance.now()), 'ms');
}
start().catch(e => console.warn('[main] preparation', e)).then(() => { ctx.loading = false; loading.done(); });
