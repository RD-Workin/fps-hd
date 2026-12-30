// RC-XD (kill streak reward, game/streaks.js): a small car carrying a charge. The player drives it for DURATION seconds, his
// soldier standing still where he was: he can be killed meanwhile, which sets the charge off. Left click, its tile again or the
// end of the battery do too. A bot's car finds its way by itself to the closest enemy. One bullet destroys it (no blast).
// View from behind the car: this file moves the camera after the player and the weapon have been updated (main.js).
import * as THREE from 'three';
import { friends, foes } from '../core/teams.js';
import { blast } from './blast.js';
import { raySphere } from './targets.js';
import { buildCar } from './streakModels.js';

export const RCXD = { DURATION: 25, SPEED: 10.5, BOT_SPEED: 8, JUMP: 6.4, RADIUS: 6, CORE: 2.2, DAMAGE: 165, HEALTH: 1, POOL: 4 }; // s, m/s, m/s, m/s, m, m, max damage
const SIZE = { r: 0.24, h: 0.4 };
const UP = new THREE.Vector3(0, 1, 0);

export function createRcxd(ctx) {
  const { events, physics } = ctx, cars = [];
  for (let i = 0; i < RCXD.POOL; i++) {
    const m = buildCar(); ctx.scene.add(m.root);
    const c = {
      id: `rcxd${i}`, name: 'RC-XD', m, mark: 'car', machine: true, aimK: 0.3, alive: false, owner: null, team: '', ffa: null, height: SIZE.h, health: 0,
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, moveSpeed: 0, until: 0, ground: true, roll: 0, steer: 0, tilt: 0, path: null, step: 0, prey: null, thinkAt: 0, stuck: 0,
      getEyePosition: (out = new THREE.Vector3()) => out.copy(c.position).setY(c.position.y + 0.25),
      takeHit(amount, by) { if (!c.alive) return false; c.health -= amount; if (c.health > 0) return false; lost(c, by); return true; },
    };
    cars.push(c);
  }
  const of = a => cars.find(c => c.alive && c.owner === a) || null;
  const V = new THREE.Vector3(), D = new THREE.Vector3(), eye = new THREE.Vector3(), want = new THREE.Vector3();
  let mine = null, held = false, look = { yaw: 0, pitch: 0 }, hidden = null, snap = true;

  ctx.targets.add({
    get list() { return cars; },
    raycast(o, d, max, skip) {
      let best = null;
      for (const c of cars) if (c.alive && !skip(c)) { V.copy(c.position).y += 0.18; const t = raySphere(o, d, max, V, 0.3); if (t >= 0) { max = t; best = { actor: c, distance: t, point: o.clone().addScaledVector(d, t), headshot: false, part: 'torso' }; } }
      return best;
    },
  });

  function start(a) {
    const c = cars.find(x => !x.alive); if (!c) return false;
    D.set(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)); eye.copy(a.position); eye.y += 0.35;
    const wall = physics.raycast(eye, D, 1.4), d = wall ? Math.max(0, wall.distance - 0.4) : 1;
    Object.assign(c, { alive: true, owner: a, team: a.team, ffa: a.ffa, health: RCXD.HEALTH, yaw: a.yaw, until: ctx.time + RCXD.DURATION, path: null, step: 0, prey: null, thinkAt: 0, stuck: 0, roll: 0, steer: 0, tilt: 0, ground: true });
    c.position.copy(a.position).addScaledVector(D, d); c.position.y += 0.05; c.velocity.set(0, 0, 0);
    c.m.led.material.color.setHex(a.isPlayer || friends(a, ctx.player) ? 0x40d9ff : 0xff3a2a); c.m.root.visible = true;
    if (a.isPlayer) { mine = c; held = true; look = { yaw: a.yaw, pitch: -0.2 }; snap = true; }
    ctx.streaks.spend('rcxd', a);
    events.emit('rcxd:launch', { actor: a, car: c });
    return true;
  }
  function gone(c) { c.alive = false; c.m.root.visible = false; if (c === mine) release(); }
  function release() {
    mine = null; const p = ctx.player, ph = ctx.game?.phase;
    if (p.alive && ph === 'live') p.frozen = false;
    if (hidden) { for (const [o, v] of hidden) o.visible = v; hidden = null; }
    events.emit('rcxd:end', {});
  }
  function boom(c) {
    const p = c.position.clone(); p.y += 0.25; const owner = c.owner;
    if (c === mine) held = true; // the click that sets it off must not fire the weapon
    gone(c); ctx.effects?.shell?.(p); events.emit('strike:impact', { pos: p.clone(), weapon: 'rcxd', owner });
    blast(ctx, p, owner, { radius: RCXD.RADIUS, core: RCXD.CORE, damage: RCXD.DAMAGE, weapon: 'rcxd' });
  }
  function lost(c, by) {
    const p = c.position.clone(); p.y += 0.2; gone(c); ctx.effects?.frag?.(p);
    events.emit('target:down', { target: c, kind: 'rcxd', owner: c.owner, attacker: by, pos: p });
  }
  // wx, wz: wanted speed; the wheels pull it there, less in the air
  function drive(c, dt, wx, wz, hop) {
    const k = 1 - Math.exp(-(c.ground ? 7 : 1.2) * dt), v = c.velocity, x0 = c.position.x, z0 = c.position.z, y0 = c.position.y;
    v.x += (wx - v.x) * k; v.z += (wz - v.z) * k;
    if (hop && c.ground) { v.y = RCXD.JUMP; events.emit('rcxd:hop', { pos: c.position }); }
    c.ground = physics.moveActor(c.position, v, dt, SIZE.r, SIZE.h).onGround;
    const B = ctx.world?.bounds; if (B) { c.position.x = Math.min(B.maxX - 0.4, Math.max(B.minX + 0.4, c.position.x)); c.position.z = Math.min(B.maxZ - 0.4, Math.max(B.minZ + 0.4, c.position.z)); }
    c.moveSpeed = Math.hypot(c.position.x - x0, c.position.z - z0) / Math.max(dt, 1e-4);
    const climb = c.ground ? Math.atan2(c.position.y - y0, Math.max(0.02, c.moveSpeed * dt)) : Math.max(-0.5, Math.min(0.5, v.y * 0.07));
    c.tilt += (Math.max(-0.6, Math.min(0.6, climb)) - c.tilt) * Math.min(1, dt * 9);
  }
  function show(c, dt) {
    const m = c.m, ahead = -(c.velocity.x * Math.sin(c.yaw) + c.velocity.z * Math.cos(c.yaw)); c.roll -= ahead * dt / 0.085;
    m.root.position.copy(c.position); m.root.rotation.y = c.yaw; m.hull.rotation.x = c.tilt; m.hull.position.y = c.moveSpeed > 1 ? Math.abs(Math.sin(ctx.time * 31 + c.yaw)) * 0.006 : 0;
    m.hull.rotation.z = Math.max(-0.12, Math.min(0.12, -c.steer * 0.12));
    for (const w of m.wheels) { w.mesh.rotation.x = c.roll; if (w.front) w.hinge.rotation.y = c.steer * 0.5; }
    const left = c.until - ctx.time; m.led.visible = left > 5 || Math.sin(ctx.time * (left > 2 ? 14 : 30)) > 0;
  }
  const turnTo = (c, yaw, rate, dt) => { let d = (yaw - c.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; c.steer += (Math.max(-1, Math.min(1, d * 2.5)) - c.steer) * Math.min(1, dt * 12); c.yaw += Math.max(-rate * dt, Math.min(rate * dt, d * Math.min(1, dt * 12))); };

  function driven(c, dt) {
    const inp = ctx.input, p = ctx.player, inv = 1;
    p.frozen = true; inp.aimDown = false;
    look.yaw -= inp.mouseDX * inp.sensitivity; look.pitch = Math.max(-0.75, Math.min(0.45, look.pitch - inp.mouseDY * inp.sensitivity * inv));
    turnTo(c, look.yaw, 7, dt);
    const f = inp.forward - inp.back, s = inp.right - inp.left, sin = Math.sin(look.yaw), cos = Math.cos(look.yaw), n = Math.hypot(f, s * 0.6) || 1, sp = f < 0 ? RCXD.SPEED * 0.6 : RCXD.SPEED;
    drive(c, dt, (-sin * f + cos * s * 0.6) / n * sp * Math.min(1, n), (-cos * f - sin * s * 0.6) / n * sp * Math.min(1, n), inp.jumpPressed);
    if (inp.firePressed && !held) boom(c);
  }
  // bot: along the path of the navigation to the closest enemy
  function guided(c, dt) {
    const P = c.position, nav = ctx.bots?.nav;
    if (ctx.time >= c.thinkAt) {
      c.thinkAt = ctx.time + 0.9; let bd = Infinity; c.prey = null;
      for (const a of ctx.actors) if (a.alive && foes(a, c.owner) && !ctx.perks?.has(a, 'angle') && !(a.protectedUntil > ctx.time)) { const d = a.position.distanceTo(P); if (d < bd) { bd = d; c.prey = a; } }
      if (c.prey && nav) { c.path = nav.findPath(P.x, P.z, c.prey.position.x, c.prey.position.z, undefined, undefined, P.y, c.prey.position.y) || null; c.step = 0; }
    }
    const e = c.prey; let tx = 0, tz = 0;
    if (e?.alive) {
      const d = P.distanceTo(e.position), see = d < 9 && physics.lineOfSight(V.copy(P).setY(P.y + 0.3), D.copy(e.position).setY(e.position.y + 0.7));
      if (see && d < 1.9) { boom(c); return; }
      let q = see && Math.abs(e.position.y - P.y) < 0.6 ? e.position : null;
      while (!q && c.path && c.step < c.path.length) { const w = c.path[c.step]; if (Math.hypot(w.x - P.x, w.z - P.z) < 0.6) c.step++; else q = w; }
      if (q) { tx = q.x - P.x; tz = q.z - P.z; }
    }
    const l = Math.hypot(tx, tz) || 1; if (tx || tz) turnTo(c, Math.atan2(-tx, -tz), 8, dt);
    drive(c, dt, tx / l * RCXD.BOT_SPEED, tz / l * RCXD.BOT_SPEED, c.stuck > 0.25);
    c.stuck = (tx || tz) && c.moveSpeed < 1.5 ? c.stuck + dt : 0;
    if (c.stuck > 1.5) { c.stuck = 0; c.thinkAt = 0; }
  }
  // behind the car, never through a wall; weapon and hands out of the picture
  function film(c, dt) {
    const cam = ctx.camera; hidden ||= new Map();
    for (const o of cam.children) if (o.isGroup) { if (!hidden.has(o)) hidden.set(o, o.visible); o.visible = false; }
    eye.copy(c.position).y += 0.55;
    D.set(Math.sin(look.yaw) * Math.cos(look.pitch), -Math.sin(look.pitch) + 0.12, Math.cos(look.yaw) * Math.cos(look.pitch)).normalize();
    const hit = physics.raycast(eye, D, 2.3), back = hit ? Math.max(0.35, hit.distance - 0.2) : 2.1;
    want.copy(eye).addScaledVector(D, back);
    if (snap) { cam.position.copy(want); snap = false; } else cam.position.copy(want);
    cam.up.copy(UP); cam.lookAt(V.copy(eye).addScaledVector(D, -4));
  }

  return {
    list: cars,
    get driving() { return !!mine; },
    get car() { return mine; },
    get blocksFire() { return !!mine || held; },
    get active() { return !!mine; },
    get timeLeft() { return mine ? Math.max(0, mine.until - ctx.time) : 0; },
    duration: RCXD.DURATION,
    can(a) { return !of(a) && cars.some(c => !c.alive) && ctx.streaks.ready('rcxd', a) && !a.frozen; },
    get taken() { return cars.every(c => c.alive); },
    get canLaunch() { return this.can(ctx.player) && !ctx.strike?.aiming && !ctx.grenades?.busy; },
    launch(a = ctx.player) {
      if (a.isPlayer) { if (mine) { boom(mine); return true; } if (!this.canLaunch) return false; }
      return this.can(a) && start(a);
    },
    cancel() { for (const c of cars) if (c.alive) gone(c); },
    update(dt) {
      if (held && !mine && !ctx.input.fireDown) held = false; else if (held && mine && !ctx.input.fireDown) held = false;
      for (const c of cars) {
        if (!c.alive) continue;
        const live = ctx.game?.phase === 'live';
        if (!live) { gone(c); continue; }
        if (ctx.time >= c.until || !c.owner.alive) { boom(c); continue; }
        if (c === mine) driven(c, dt); else guided(c, dt);
        if (c.alive) show(c, dt);
      }
      if (mine && !ctx.replay) film(mine, dt);
    },
  };
}
