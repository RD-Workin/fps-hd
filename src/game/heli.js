// Combat helicopter (kill streak reward, game/streaks.js): flies by itself around the enemies of its owner for DURATION
// seconds and fires bursts at those it sees; roofs, walls and smoke hide them. One in the air at a time, whoever called it.
// It is a target like another for its enemies (game/targets.js): HEALTH points, then it spins down and burns on the ground.
import * as THREE from 'three';
import { friends, foes } from '../core/teams.js';
import { raySphere } from './targets.js';
import { buildHeli } from './streakModels.js';

export const HELI = {
  DURATION: 40, HEALTH: 1100, BOT_K: 0.6,        // s, points, part of the damage of the bots that counts (forty of them shoot at it)
  IN: 4.5, OUT: 5,                               // s to come and to leave
  ORBIT: 20, TURN: 0.34, HIGH: 17, CLEAR: 8,     // m around its prey, rad/s, m above the street at least, m above the roofs
  BURST: 9, RATE: 0.085, PAUSE: 1.5, LOCK: 0.6,  // shots, s between two, s between two bursts, s between seeing somebody and firing
  HIT: 0.36, DAMAGE: 15, VIEW: 75,               // chance of a bullet, points, m
};
const FAR = 130; // m: where it comes from

export function createHeli(ctx) {
  const { events, physics } = ctx, M = buildHeli(); ctx.scene.add(M.root);
  const V = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), muzzle = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0), dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const h = {
    id: 'heli', name: 'Hélicoptère', mark: 'heli', machine: true, air: true, aimK: 0.9, alive: false, owner: null, team: '', ffa: null, height: 2.6, health: 0, position: M.root.position, velocity: new THREE.Vector3(), yaw: 0, moveSpeed: 0,
    getEyePosition: (out = new THREE.Vector3()) => out.copy(M.root.position).setY(M.root.position.y + 0.8),
    takeHit(amount, by) {
      if (!h.alive) return false;
      h.health -= amount * (by?.isPlayer ? 1 : HELI.BOT_K); if (h.health > 0) return false;
      h.alive = false; state = 'fall'; t = 0; events.emit('target:down', { target: h, kind: 'heli', owner: h.owner, attacker: by, pos: h.position.clone() }); return true;
    },
  };
  let state = 'off', t = 0, until = 0, angle = 0, floor = 0, scanAt = 0, prey = null, shots = 0, shotAt = 0, smokeAt = 0, bank = 0, nose = 0;
  const center = new THREE.Vector3(), goal = new THREE.Vector3(), start = new THREE.Vector3();
  const SPOTS = [[0, 0.2, -2.6, 1.05], [0, 0.35, -0.6, 1.25], [0, 0.4, 1.2, 1.15], [0, 0.6, 3.2, 0.6], [0, 0.85, 5, 0.45], [0, 1, 6.9, 0.6], [0, 2, 0, 0.45]];
  ctx.targets.add({
    get list() { return h.owner ? [h] : []; },
    raycast(o, d, max, skip) {
      if (!h.alive || skip(h) || raySphere(o, d, max, M.root.position, 9) < 0) return null;
      let best = null;
      for (const [x, y, z, r] of SPOTS) { const k = raySphere(o, d, max, V.set(x, y, z).applyQuaternion(M.root.quaternion).add(M.root.position), r); if (k >= 0) { max = k; best = k; } }
      return best === null ? null : { actor: h, distance: best, point: o.clone().addScaledVector(d, best), headshot: false, part: 'torso' };
    },
  });
  const prays = () => ctx.actors.filter(a => a.alive && foes(a, h.owner) && !ctx.perks?.has(a, 'angle'));
  // middle of its enemies, the closest ones first: it moves on when they do
  function aimCenter(k) {
    const list = prays(); if (!list.length) return; const W = ctx.world?.bounds; let x = 0, z = 0, n = 0;
    for (const a of list) { const w = 1 / (12 + Math.hypot(a.position.x - center.x, a.position.z - center.z)); x += a.position.x * w; z += a.position.z * w; n += w; }
    x /= n; z /= n; if (W) { x = Math.min(W.maxX - 12, Math.max(W.minX + 12, x)); z = Math.min(W.maxZ - 12, Math.max(W.minZ + 12, z)); }
    center.x += (x - center.x) * k; center.z += (z - center.z) * k;
  }
  // roofs under the machine and a little ahead of it
  function roofs() {
    let top = 0; for (const [a, r] of [[0, 1], [0.35, 1], [0.7, 1], [0.2, 0.75], [0.2, 1.25]]) { const c = physics.raycast(V.set(center.x + Math.sin(angle + a) * HELI.ORBIT * r, 90, center.z + Math.cos(angle + a) * HELI.ORBIT * r), down, 95); if (c) top = Math.max(top, c.point.y); }
    return Math.max(HELI.HIGH, top + HELI.CLEAR);
  }
  const sees = a => { M.root.localToWorld(muzzle.copy(M.muzzle)); A.copy(a.position); A.y += (a.height || 1.8) * 0.7; return muzzle.distanceTo(A) < HELI.VIEW && !(a.protectedUntil > ctx.time) && physics.lineOfSight(muzzle, A) && !ctx.grenades?.blocksSight?.(muzzle, A); };
  function look() {
    if (prey?.alive && sees(prey) && shots > 0) return;
    let best = null, bd = Infinity; for (const a of prays()) { const d = a.position.distanceTo(h.position) + (a === prey ? 6 : 0); if (d < bd && sees(a)) { bd = d; best = a; } } // somebody else than last time
    if (best && !prey) shotAt = Math.max(shotAt, ctx.time + HELI.LOCK);
    prey = best;
  }
  function shoot() {
    if (!prey?.alive || ctx.time < shotAt) return;
    if (shots <= 0) shots = HELI.BURST;
    shots--; shotAt = ctx.time + (shots ? HELI.RATE : HELI.PAUSE * (0.8 + Math.random() * 0.4));
    if (!sees(prey)) { if (!shots) prey = null; return; }
    const hit = Math.random() < HELI.HIT * (prey.moveSpeed > 4 ? 0.75 : 1), to = B.copy(A);
    if (!hit) { to.x += (Math.random() - 0.5) * 2.6; to.z += (Math.random() - 0.5) * 2.6; to.y -= 1.2; dir.subVectors(to, muzzle).normalize(); const w = physics.raycast(muzzle, dir, 120); if (w) { to.copy(w.point); ctx.effects?.impact?.(w.point, w.normal, w.collider?.material || 'concrete'); } }
    ctx.effects?.tracer?.(muzzle.clone(), to.clone()); ctx.effects?.muzzleFlash?.(muzzle.clone(), dir.subVectors(to, muzzle).normalize().clone());
    events.emit('heli:fire', { pos: muzzle.clone(), to: to.clone() });
    if (!hit) return;
    const killed = ctx.combat.applyDamage(prey, HELI.DAMAGE, h.owner, { fromPos: muzzle.clone(), weapon: 'heli', pen: 0.5 });
    ctx.effects?.blood?.(to.clone(), dir.clone());
    if (killed) { prey = null; shots = 0; }
  }
  function off() { state = 'off'; h.alive = false; h.owner = null; M.root.visible = false; prey = null; shots = 0; events.emit('heli:gone', {}); }
  function place(dt, x, y, z, yaw) {
    const p = h.position; h.velocity.set(x - p.x, y - p.y, z - p.z).multiplyScalar(1 / Math.max(dt, 1e-4)); p.set(x, y, z);
    let d = (yaw - h.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; h.yaw += d * Math.min(1, dt * 1.6);
    const s = Math.sin(h.yaw), c = Math.cos(h.yaw), ahead = -(h.velocity.x * s + h.velocity.z * c), side = h.velocity.x * c - h.velocity.z * s;
    nose += (-Math.max(-0.3, Math.min(0.3, ahead * 0.012)) - nose) * Math.min(1, dt * 2); bank += (-Math.max(-0.3, Math.min(0.3, side * 0.02)) - bank) * Math.min(1, dt * 2);
    M.root.rotation.set(nose, h.yaw, bank, 'YXZ');
  }
  return {
    get unit() { return h; },
    get flying() { return state !== 'off'; },
    get active() { return h.alive && h.owner === ctx.player && state !== 'out'; },
    get timeLeft() { return Math.max(0, until - ctx.time); },
    duration: HELI.DURATION,
    can: a => state === 'off' && ctx.streaks.ready('heli', a),
    get taken() { return state !== 'off'; }, // one in the sky at a time
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) return false;
      ctx.streaks.spend('heli', a);
      Object.assign(h, { owner: a, team: a.team, ffa: a.ffa, health: HELI.HEALTH, alive: true });
      center.set(0, 0, 0); aimCenter(1); angle = Math.random() * Math.PI * 2; floor = 40; bank = nose = 0; prey = null; shots = 0; scanAt = 0;
      start.set(center.x + Math.sin(angle - 0.9) * FAR, 55, center.z + Math.cos(angle - 0.9) * FAR); h.position.copy(start);
      h.yaw = Math.atan2(start.x - center.x, start.z - center.z); state = 'in'; t = 0; until = ctx.time + HELI.IN + HELI.DURATION; M.root.visible = true;
      M.side.color.setHex(a.isPlayer || friends(a, ctx.player) ? 0x40d9ff : 0xff3a2a);
      events.emit('heli:launch', { actor: a, duration: HELI.DURATION });
      return true;
    },
    cancel() { if (state !== 'off') off(); },
    update(dt) {
      if (state === 'off') return;
      t += dt; M.rotor.rotation.y -= dt * 34; M.tail.rotation.x += dt * 47; M.beacon.visible = ctx.time % 1.1 < 0.12;
      const p = h.position;
      if (state === 'fall') { // spinning, on fire, down to whatever is below
        h.velocity.y -= 11 * dt; h.velocity.x *= 1 - dt * 0.4; h.velocity.z *= 1 - dt * 0.4; h.yaw += dt * Math.min(7, 1.5 + t * 4); p.addScaledVector(h.velocity, dt);
        M.root.rotation.set(nose - Math.min(0.35, t * 0.2), h.yaw, bank + Math.sin(t * 5) * 0.15, 'YXZ');
        if ((smokeAt -= dt) <= 0) { smokeAt = 0.05; ctx.effects?.wreck?.(p); }
        const g = physics.raycast(V.copy(p).setY(p.y + 1.5), down, 60);
        if (t > 6 || p.y < -2 || (g && p.y - g.point.y < 1.2)) { const at = g ? g.point.clone() : p.clone(); ctx.effects?.explosion?.(at); events.emit('strike:impact', { pos: at, weapon: 'heli', big: true }); off(); }
        return;
      }
      if (ctx.game?.phase !== 'live' && state !== 'out') { state = 'out'; t = 0; start.copy(p); }
      angle += HELI.TURN * dt; aimCenter(Math.min(1, dt * 0.35)); floor += (roofs() - floor) * Math.min(1, dt * 1.4);
      goal.set(center.x + Math.sin(angle) * HELI.ORBIT, floor + Math.sin(ctx.time * 0.9) * 0.5, center.z + Math.cos(angle) * HELI.ORBIT);
      if (state === 'in') {
        const k = Math.min(1, t / HELI.IN), e = 1 - (1 - k) ** 2; V.lerpVectors(start, goal, e); place(dt, V.x, V.y, V.z, Math.atan2(p.x - goal.x, p.z - goal.z));
        if (k >= 1) state = 'hunt'; return;
      }
      if (state === 'out') {
        const k = t / HELI.OUT; dir.set(Math.sin(angle), 0, Math.cos(angle)); V.copy(p).addScaledVector(dir, dt * 45 * Math.min(1, k * 2)); V.y += dt * 7; place(dt, V.x, V.y, V.z, Math.atan2(-dir.x, -dir.z));
        if (k >= 1) off(); return;
      }
      const tail = prey?.alive ? prey.position : center; place(dt, goal.x, p.y + (goal.y - p.y) * Math.min(1, dt * 2), goal.z, Math.atan2(p.x - tail.x, p.z - tail.z));
      if (h.health < HELI.HEALTH * 0.45 && (smokeAt -= dt) <= 0) { smokeAt = 0.12; ctx.effects?.wreck?.(p, h.health < HELI.HEALTH * 0.2); }
      if (ctx.time >= until) { state = 'out'; t = 0; prey = null; return; }
      M.root.updateMatrixWorld();
      if (ctx.time >= scanAt) { scanAt = ctx.time + 0.25; look(); }
      shoot();
    },
  };
}
