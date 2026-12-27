// Spectator mode: a match between bots only, watched without playing in it. See docs/decisions/spectator.md.
// While `on`, the player is out of the match: not in ctx.actors, never spawned, alive = false; a bot takes his place in the
// roster (`seat`, core/teams.js). His position follows the camera, so the minimap and the sounds stay right.
//   ctx.spectator = { on, set(on), takeDirty(), free, view 'tps' | 'fps', target, frozen, analysis, list, follow(actor), update(dt),
//                     cine, shot }   cine: the broadcast view chooses the bot and the camera by itself (director.js)
// Camera: free flight, or one bot followed from behind (the mouse turns around him) or through his eyes (hud/specview.js).
// Screen (names, paths, card of the bot, list): hud/spectate.js.
import * as THREE from 'three';
import { createDirector } from './director.js';

const FREE = { speed: 11, min: 2, max: 60, fast: 3, ease: 9, margin: 30, top: 110 }; // m/s, × with Shift, m around the map
const ORBIT = { dist: 3.2, min: 1.4, max: 14, side: 0.45, up: 0.35 };
const CORPSE = 3;                     // s spent on a dead bot who will not come back before the next one is shown
const PICK = 0.12;                    // rad around the centre of the screen: bot picked by a click from the free camera
const LIST_PX = 24;                   // px of mouse for one row of the list
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = THREE.MathUtils.clamp;

export function createSpectator(ctx) {
  const { player, camera, input } = ctx;
  const eye = new THREE.Vector3(), want = new THREE.Vector3(), dir = new THREE.Vector3(), vel = new THREE.Vector3(), look = new THREE.Vector3();
  let dirty = false, speed = FREE.speed, yaw = 0, pitch = 0, turn = 0, tilt = -0.12, dist = ORBIT.dist, back = 0, snap = true, deadT = 0, aimHeld = false, listAcc = 0;
  const actors = () => ctx.actors.filter(a => !a.isPlayer);
  const usable = () => S.on && !ctx.paused && input.locked && !ctx.replay && ctx.game?.phase !== 'over';

  const director = createDirector(ctx);
  const S = {
    on: false, cine: false, free: false, view: 'tps', target: null, frozen: false, analysis: true,
    list: { open: false, index: 0 },
    get speed() { return speed; },
    get shot() { return S.cine ? director.shot : null; },
    get actors() { return actors(); },
    // the roster is rebuilt with or without the player at the next start (game/index.js reads takeDirty)
    set(on) {
      on = !!on; if (on === S.on) return;
      S.on = on; dirty = true; S.direct(false); S.free = S.frozen = S.list.open = false; S.target = null; snap = true;
      Object.assign(player, { alive: !on, spectating: null, hasBomb: false, hasFlag: false, speedMul: 1, melee: false, moveSpeed: 0, stats: null });
      for (const k of ['ctf', 'ffa', 'tdm', 'dom', 'inf', 'esc']) player[k] = null;
      player.velocity.set(0, 0, 0);
    },
    takeDirty() { const d = dirty; dirty = false; return d; },
    follow(a) {
      if (!a) return;
      if (a !== S.target) { S.target = a; turn = 0; back = a.yaw || 0; }
      S.free = false; snap = true; deadT = 0;
    },
    cycle(d) {
      const all = actors(), n = all.length; if (!n) return;
      let i = all.indexOf(S.target); if (i < 0) i = d > 0 ? -1 : 0;
      for (let k = 1; k <= n; k++) { const a = all[(i + d * k + n * k) % n]; if (a.alive) { S.follow(a); return; } }
    },
    // broadcast view on / off; off: the bot on the screen is followed from outside
    direct(on = !S.cine) {
      if (on === S.cine) return; S.cine = on; S.view = 'tps'; S.free = S.list.open = false; snap = true; deadT = 0;
      if (on) director.start(); else { director.stop(); turn = 0; back = S.target?.yaw || 0; hipFov(); }
    },
    fly() {
      S.free = true; vel.set(0, 0, 0);
      camera.getWorldDirection(dir); yaw = Math.atan2(-dir.x, -dir.z); pitch = Math.asin(clamp(dir.y, -1, 1)); // goes on from where the camera is
    },
    toggleList(open = !S.list.open) {
      S.list.open = open; listAcc = 0; if (open) S.list.index = Math.max(0, actors().indexOf(S.target));
    },
    update(dt) {
      if (!S.on || ctx.paused || !ctx.game?.started) return;
      player.alive = false;
      const all = actors();
      if (!all.includes(S.target)) { S.target = null; S.follow(all.find(a => a.alive) || all[0]); }
      if (usable()) buttons(all);
      if (S.cine) { film(dt); return lod(); }
      const a = S.target;
      if (S.free || !a) flight(dt); else {
        if (a.alive) deadT = 0; else if (!comesBack(a) && (deadT += S.frozen ? 0 : dt) > CORPSE && ctx.game.phase === 'live') S.cycle(1);
        if (S.view === 'tps' || !S.target.alive || ctx.game.phase === 'over') orbit(dt, S.target);
      }
      const t = S.free ? null : S.target;
      player.spectating = t;
      if (t) { player.position.copy(t.position); player.yaw = t.yaw || 0; } else { player.position.copy(camera.position); player.position.y -= player.eyeHeight; player.yaw = yaw; }
      lod();
    },
  };

  // frozen: nobody poses the soldiers, their level of detail still follows the camera
  function lod() { if (S.frozen && !ctx.replay) for (const b of ctx.bots?.list || []) b.model?.updateLod?.(); }
  function hipFov() { const f = ctx.fovHip || 75; if (camera.fov !== f) { camera.fov = f; camera.updateProjectionMatrix(); } }
  function film(dt) {
    if (ctx.replay) return; // the last action of the match has its own cameras
    director.update(dt, S.frozen); const s = director.shot; if (!s) return;
    S.target = s.actor; S.view = s.kind === 'eyes' ? 'fps' : 'tps';
    player.spectating = s.actor; player.position.copy(s.actor.position); player.yaw = s.actor.yaw || 0;
  }

  // modes with respawns: the bot chosen is worth waiting for
  const comesBack = a => { const g = ctx.game, s = a[g.mode === 'gun' ? 'ffa' : g.mode]; return !!s && s.respawnAt != null; };

  function buttons(all) {
    const L = S.list, aim = input.padLocked && input.aimDown, prev = aim && !aimHeld; aimHeld = aim; // (mouse: 'mousedown' below)
    if (L.open) {
      listAcc += input.mouseDY; const n = Math.trunc(listAcc / LIST_PX);
      if (n) { listAcc -= n * LIST_PX; L.index = clamp(L.index + n, 0, all.length - 1); }
      if (input.firePressed) { S.follow(all[L.index]); S.toggleList(false); } else if (prev) S.toggleList(false);
      return;
    }
    if (S.cine) { if (input.firePressed) director.next(); else if (prev) S.direct(false); return; }
    if (input.firePressed) { if (S.free) S.follow(aimed(all) || S.target); else S.cycle(1); } else if (prev) S.cycle(-1);
    const k = input.sensitivity;
    if (S.free) { yaw = wrap(yaw - input.mouseDX * k); pitch = clamp(pitch - input.mouseDY * k, -1.55, 1.55); }
    else if (S.view === 'tps') { turn = wrap(turn - input.mouseDX * k); tilt = clamp(tilt - input.mouseDY * k, -1.45, 1.1); }
  }
  // the living bot closest to the centre of the screen
  function aimed(all) {
    camera.getWorldDirection(dir); let best = null, ba = PICK;
    for (const a of all) {
      if (!a.alive) continue;
      const v = want.copy(a.position).setY(a.position.y + 1.1).sub(camera.position), d = v.length(), ang = v.angleTo(dir) - 0.6 / Math.max(1, d);
      if (ang < ba) { ba = ang; best = a; }
    }
    return best;
  }
  function flight(dt) {
    const on = usable() && !S.list.open, cp = Math.cos(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw), f = on ? input.forward - input.back : 0, s = on ? input.right - input.left : 0;
    want.set(-sy * cp * f + cy * s, Math.sin(pitch) * f + (on ? (input.jump ? 1 : 0) - (input.down('KeyC', 'ControlLeft') ? 1 : 0) : 0), -cy * cp * f - sy * s);
    if (want.lengthSq() > 0) want.normalize().multiplyScalar(speed * (input.sprint ? FREE.fast : 1));
    vel.lerp(want, 1 - Math.exp(-dt * FREE.ease));
    const P = camera.position.addScaledVector(vel, dt), B = ctx.world?.bounds, m = FREE.margin;
    if (B) { P.x = clamp(P.x, B.minX - m, B.maxX + m); P.z = clamp(P.z, B.minZ - m, B.maxZ + m); }
    P.y = clamp(P.y, -4, FREE.top);
    camera.up.set(0, 1, 0); camera.rotation.set(pitch, yaw, 0, 'YXZ');
  }
  // behind his shoulder; the mouse turns around him and the view follows his own turns smoothly
  function orbit(dt, a) {
    const k = 1 - Math.exp(-dt * 7);
    back = wrap(back + wrap((a.yaw || 0) - back) * (snap ? 1 : a.alive ? k : 0));
    const y = back + turn, cp = Math.cos(tilt), near = Math.min(1, dist / ORBIT.dist);
    dir.set(-Math.sin(y) * cp, Math.sin(tilt), -Math.cos(y) * cp);
    eye.copy(a.position); eye.y += a.alive ? a.eyeHeight ?? 1.6 : 0.6;
    look.copy(eye).addScaledVector(want.set(Math.cos(y), 0, -Math.sin(y)), ORBIT.side * near); look.y += ORBIT.up * near;
    want.copy(look).addScaledVector(dir, -dist).sub(eye);
    const len = want.length(), hit = ctx.physics.raycast(eye, want.divideScalar(len), len + 0.25);
    want.multiplyScalar(hit ? Math.max(0.3, hit.distance - 0.25) : len).add(eye);
    if (snap) camera.position.copy(want); else camera.position.lerp(want, 1 - Math.exp(-dt * 16));
    snap = false;
    camera.up.set(0, 1, 0); camera.rotation.set(tilt, y, 0, 'YXZ');
  }

  addEventListener('keydown', e => {
    if (e.repeat || !usable()) return;
    switch (e.code) {
      case 'KeyK': S.direct(); break;
      case 'KeyF': // gamepad, no key left: the same button goes on to the broadcast view
        if (S.cine) { const pad = input.padLocked; S.direct(false); if (!pad) S.fly(); } else if (!S.free) S.fly(); else if (input.padLocked) S.direct(true); else S.follow(S.target); break;
      case 'KeyV': if (S.cine) S.direct(false); else if (S.free) S.follow(S.target); else { S.view = S.view === 'fps' ? 'tps' : 'fps'; snap = true; } break;
      case 'KeyG': S.analysis = !S.analysis; break;
      case 'KeyP': case 'KeyR': S.frozen = !S.frozen; break; // R: button X of the gamepad
      case 'KeyL': case 'KeyT': S.direct(false); S.toggleList(); break;       // T: button RB
      case 'Digit1': S.direct(false); S.cycle(-1); break;                      // D-pad
      case 'Digit2': S.direct(false); S.cycle(1); break;
      default:
    }
  });
  addEventListener('mousedown', e => { if (e.button === 2 && input.mouseLocked && usable()) { if (S.cine) S.direct(false); else if (S.list.open) S.toggleList(false); else if (!S.free) S.cycle(-1); } });
  addEventListener('wheel', e => {
    if (!usable() || !e.deltaY || S.cine) return; const d = Math.sign(e.deltaY);
    if (S.list.open) S.list.index = clamp(S.list.index + d, 0, actors().length - 1);
    else if (S.free) speed = clamp(speed * (d > 0 ? 0.8 : 1.25), FREE.min, FREE.max);
    else if (S.view === 'tps') dist = clamp(dist * (d > 0 ? 1.2 : 0.83), ORBIT.min, ORBIT.max);
  }, { passive: true });
  ctx.events.on('round:start', () => { snap = true; deadT = 0; });
  return S;
}
