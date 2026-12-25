// Tactical beacon (balise tactique): put on the ground, it is where its owner comes back after his next death. Shared
// equipment, for every mode with respawns (game/quietSpawns.js and game/ctf.js ask it first). See docs/decisions/beacon.md.
// ctx.beacons = { list, of(actor) -> {pos, yaw, at} | null, place(actor) -> bool (replaces the one he had), take(actor) ->
//   {pos, yaw} | null (used up, unless the mode has beaconStays), remove(actor), destroy(beacon, by), clear(), update(dt) }
// Events: 'beacon:placed' {actor, pos}, 'beacon:used' {actor, pos}, 'beacon:destroyed' {actor, by, pos}
import * as THREE from 'three';
import { foes, friends } from '../core/teams.js';

const HIT_R = 0.2, BLAST = 4, KICK = 1.3; // m: bullet radius around the device, blast that breaks it, a foe's boot
const MINE = 0x54e0ff, THEIRS = 0xff4a30;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

// a small box on three feet, an antenna and a lamp. Also what the player holds before putting it down (grenades/index.js).
export function buildBeacon() {
  const g = new THREE.Group(), mat = (color, roughness, metalness, x) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...x });
  const shell = mat(0x4a5038, 0.7, 0.2), dark = mat(0x17191b, 0.8, 0.3), metal = mat(0x8a8d90, 0.35, 0.85), lamp = mat(0x0a1216, 0.3, 0, { emissive: MINE, emissiveIntensity: 2 });
  const add = (geo, m, x, y, z, rx = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  add(new THREE.CylinderGeometry(0.062, 0.074, 0.05, 20), shell, 0, 0.055, 0);
  add(new THREE.CylinderGeometry(0.064, 0.064, 0.012, 20), dark, 0, 0.083, 0);
  add(new THREE.CylinderGeometry(0.078, 0.078, 0.01, 20), dark, 0, 0.033, 0);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3, f = add(new THREE.BoxGeometry(0.018, 0.012, 0.075), metal, Math.sin(a) * 0.085, 0.017, Math.cos(a) * 0.085); f.rotation.set(0.42, a, 0, 'YXZ'); }
  const light = add(new THREE.SphereGeometry(0.024, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), lamp, 0, 0.089, 0);
  add(new THREE.CylinderGeometry(0.0022, 0.003, 0.2, 6), metal, 0.05, 0.185, 0, 0, -0.06);
  add(new THREE.SphereGeometry(0.0055, 8, 6), dark, 0.056, 0.287, 0);
  add(new THREE.BoxGeometry(0.03, 0.012, 0.004), metal, 0, 0.056, 0.069);
  g.userData.lamp = light;
  return g;
}
let glowTex = null;
function glow() {
  if (!glowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
}

export function createBeacons(ctx) {
  const { scene, events, physics } = ctx, byActor = new Map(), pool = [];
  const model = () => {
    const m = pool.pop() || (() => { const g = buildBeacon(), s = glow(); g.userData.lamp.material = g.userData.lamp.material.clone(); s.position.y = 0.11; g.add(s); g.userData.glow = s; g.traverse(o => { if (o.isMesh) o.receiveShadow = true; }); return g; })();
    scene.add(m); return m;
  };
  function drop(b) { byActor.delete(b.actor); scene.remove(b.mesh); pool.push(b.mesh); }
  let kickT = 0;

  const api = {
    get list() { return [...byActor.values()]; },
    of(actor) { return byActor.get(actor) || null; },
    /** at his feet; false when he is not standing on something */
    place(actor) {
      const p = actor?.position; if (!p || !actor.alive || (actor.isPlayer && !actor.onGround)) return false;
      const old = byActor.get(actor); if (old) drop(old);
      const yaw = actor.yaw ?? 0, pos = p.clone(), at = p.clone();
      // the device goes one step ahead when there is room on the same floor; the respawn is where he stood
      const dir = _a.set(-Math.sin(yaw), 0, -Math.cos(yaw)), eye = _b.copy(p); eye.y += 0.35;
      if (!physics.raycast(eye, dir, 0.8)) {
        at.addScaledVector(dir, 0.6); eye.copy(at); eye.y += 0.6;
        const g = physics.raycast(eye, _a.set(0, -1, 0), 1.1);
        if (g && Math.abs(g.point.y - p.y) < 0.3) at.y = g.point.y; else at.copy(p);
      }
      const mesh = model(); mesh.position.copy(at); mesh.rotation.y = yaw;
      byActor.set(actor, { actor, pos, yaw, at, mesh, t: ctx.time });
      events.emit('beacon:placed', { actor, pos: at.clone() });
      return true;
    },
    /** the respawn point of `actor`, or null. Called by the modes when somebody comes back. */
    take(actor) {
      const b = byActor.get(actor); if (!b) return null;
      if (!ctx.game?.beaconStays) drop(b);
      events.emit('beacon:used', { actor, pos: b.at.clone() });
      return { pos: b.pos.clone(), yaw: b.yaw };
    },
    remove(actor) { const b = byActor.get(actor); if (b) drop(b); },
    destroy(b, by) {
      if (byActor.get(b.actor) !== b) return; drop(b);
      ctx.effects?.impact?.(b.at.clone().setY(b.at.y + 0.08), new THREE.Vector3(0, 1, 0), 'metal');
      events.emit('beacon:destroyed', { actor: b.actor, by, pos: b.at.clone() });
      if (b.actor.isPlayer) events.emit('hud:toast', { text: 'Balise détruite', kind: 'warn' });
      else if (by?.isPlayer) events.emit('hud:toast', { text: `Balise de ${b.actor.name} détruite` });
    },
    /** what a bullet or a blade does to the opponents' beacons on its way: origin, direction, reach (m) */
    hit(origin, dir, reach, by) {
      for (const b of byActor.values()) {
        if (!foes(b.actor, by)) continue;
        const c = _a.copy(b.at); c.y += 0.08; const s = _b.subVectors(c, origin).dot(dir);
        if (s < 0 || s > reach + HIT_R || c.distanceToSquared(_b.copy(origin).addScaledVector(dir, s)) > HIT_R * HIT_R) continue;
        const w = physics.raycast(origin, dir, s); if (w && w.distance < s - HIT_R) continue;
        api.destroy(b, by);
      }
    },
    clear() { for (const b of [...byActor.values()]) drop(b); },
    update(dt) {
      if (!byActor.size) return;
      const pl = ctx.player, k = ctx.time % 1.1, on = k < 0.55 ? 1 : 0.18;
      for (const b of byActor.values()) {
        const col = b.actor === pl || friends(b.actor, pl) ? MINE : THEIRS, lamp = b.mesh.userData.lamp.material, s = b.mesh.userData.glow;
        lamp.emissive.setHex(col); lamp.emissiveIntensity = 3 * on; s.material.color.setHex(col); s.material.opacity = 0.75 * on; s.scale.setScalar(0.34 + 0.08 * on);
      }
      if ((kickT -= dt) > 0) return; kickT = 0.3; // a bot walking past one breaks it (the player shoots it)
      for (const b of [...byActor.values()]) for (const a of ctx.bots?.list || []) {
        if (a.alive && foes(a, b.actor) && Math.abs(a.position.y - b.at.y) < 1.2 && Math.hypot(a.position.x - b.at.x, a.position.z - b.at.z) < KICK) { api.destroy(b, a); break; }
      }
    },
  };
  events.on('round:start', api.clear);
  events.on('weapon:fire', ({ origin, dir } = {}) => { if (origin && dir && byActor.size) api.hit(origin, dir, 120, ctx.player); });
  const blast = r => ({ pos, thrower } = {}) => { if (pos) for (const b of [...byActor.values()]) if (b.at.distanceTo(pos) < r && b.actor !== thrower && !friends(b.actor, thrower)) api.destroy(b, thrower); };
  events.on('grenade:frag', blast(BLAST)); events.on('strike:impact', blast(BLAST + 2));
  return api;
}
