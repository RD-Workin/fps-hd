// Mortar strike (kill streak reward, game/streaks.js). First press: the whole map opens and the mouse (right stick) moves
// the target on it, the player can still walk. Left click fires, right click or the key again cancels (reward kept).
// SHELLS shells then fall one by one around the target. They burst on the first thing under the sky: whoever is under a
// roof or behind a wall is safe. Teammates are spared, the player is not. Drawing of the target: hud/bigmap.js, minimap.js.
import * as THREE from 'three';
import { friends } from '../core/teams.js';

export const STRIKE = { SHELLS: 6, DELAY: 2.5, GAP: 0.45, SPREAD: 7, RADIUS: 7.5, CORE: 2.5, DAMAGE: 150 }; // s, s, m, m, m, max damage
const WHISTLE = 0.9;    // s: heard before each burst
const SKY = 80;         // m: height the shells come from
const GAIN = 1.4;       // cursor px per mouse px

export function createStrike(ctx) {
  const { events, physics } = ctx;
  const cursor = { x: 0, z: 0 }, target = new THREE.Vector3();
  const view = { minX: -60, maxX: 60, minZ: -50, maxZ: 50, scale: 6 }; // map shown and its px per meter (hud/bigmap.js)
  const shells = [];    // {pos, at, heard, seen}
  const down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3(), chest = new THREE.Vector3(), head = new THREE.Vector3();
  let aiming = false, held = false, warned = false, start = 0, end = 0;

  // first surface under the sky
  function surface(x, z) { const h = physics.raycast(from.set(x, SKY, z), down, SKY + 5); return h ? h.point.clone() : new THREE.Vector3(x, 0, z); }
  // random point of the zone, streets rather than roofs when there is one
  function impactPoint(first) {
    let best = null;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, r = first && !k ? 0 : Math.sqrt(Math.random()) * STRIKE.SPREAD;
      const p = surface(target.x + Math.cos(a) * r, target.z + Math.sin(a) * r);
      if (!best || p.y < best.y) best = p;
      if (p.y < 1.6) break;
    }
    return best;
  }
  function fire() {
    aiming = false; held = true; // the click that confirms must not fire the weapon
    ctx.streaks.spend('strike');
    target.set(cursor.x, 0, cursor.z); warned = false; start = ctx.time;
    for (let i = 0; i < STRIKE.SHELLS; i++) shells.push({ pos: impactPoint(i === 0), at: ctx.time + STRIKE.DELAY + i * STRIKE.GAP, heard: false, seen: false });
    end = shells[shells.length - 1].at;
    const p = ctx.player.position;
    events.emit('strike:call', { pos: target.clone(), close: Math.hypot(p.x - target.x, p.z - target.z) < STRIKE.SPREAD + STRIKE.RADIUS });
  }
  function burst(pos) {
    const p = pos.clone(); p.y += 0.3;
    ctx.effects?.shell?.(p);
    events.emit('strike:impact', { pos: p.clone() });
    for (const c of physics.colliders.filter(c => (c.breakable || c.debris) && c.box.distanceToPoint(p) < 4)) events.emit('weapon:impact', { collider: c, point: p.clone(), dmg: 200, by: null });
    for (const a of ctx.actors) {
      if (!a.alive || friends(a, ctx.player)) continue;
      chest.copy(a.position); chest.y += (a.height || 1.8) * 0.55;
      const d = chest.distanceTo(p); if (d > STRIKE.RADIUS) continue;
      head.copy(a.position); head.y += (a.height || 1.8) - 0.15;
      if (!physics.lineOfSight(p, chest) && !physics.lineOfSight(p, head)) continue;
      const killed = ctx.combat.applyDamage(a, STRIKE.DAMAGE * Math.min(1, (STRIKE.RADIUS - d) / (STRIKE.RADIUS - STRIKE.CORE)), ctx.player, { fromPos: p.clone(), weapon: 'strike', pen: 0.6 });
      if (!a.isPlayer) events.emit('weapon:hit', { actor: a, headshot: false, killed, point: chest.clone(), weapon: 'strike' });
    }
  }
  function close() { if (aiming) { aiming = false; held = true; } }
  events.on('player:died', close);

  return {
    cursor, view, target, radius: STRIKE.SPREAD + STRIKE.RADIUS * 0.5, // circle shown on the maps
    get aiming() { return aiming; },
    get blocksFire() { return aiming || held; },
    get active() { return shells.length > 0; },
    get timeLeft() { return shells.length ? Math.max(0, end - ctx.time) : 0; },
    get duration() { return Math.max(0.1, end - start); },
    get canLaunch() { return !shells.length && ctx.streaks.ready('strike'); },
    launch() {
      if (aiming) { close(); return false; }
      if (!this.canLaunch || ctx.grenades?.busy || ctx.shop?.open) return false;
      aiming = true; ctx.input.aimDown = false;
      cursor.x = ctx.player.position.x; cursor.z = ctx.player.position.z;
      events.emit('strike:aim', {});
      return true;
    },
    cancel() { close(); shells.length = 0; },
    // after weapon.update and before input.endFrame: the inputs of this frame are still there
    update() {
      const inp = ctx.input;
      if (aiming) {
        if (!ctx.streaks.ready('strike')) close();
        else {
          const px = inp.padDX || 0, py = inp.padDY || 0, inv = inp.invertY ? -1 : 1; // the map is never inverted
          cursor.x += ((inp.mouseDX - px) * GAIN + px) / view.scale; cursor.z += ((inp.mouseDY - py) * GAIN + py) * inv / view.scale;
          cursor.x = Math.min(view.maxX, Math.max(view.minX, cursor.x)); cursor.z = Math.min(view.maxZ, Math.max(view.minZ, cursor.z));
          if (inp.firePressed) fire(); else if (inp.aimDown) { inp.aimDown = false; close(); }
        }
      } else if (held && !inp.fireDown) held = false;
      if (!shells.length) return;
      if (!warned && ctx.time > start + 0.7) { // enemies hear it coming: those quick enough run (same reflex as a grenade)
        warned = true;
        for (const b of ctx.bots?.list || []) if (b.alive && !friends(b, ctx.player) && Math.hypot(b.position.x - target.x, b.position.z - target.z) < STRIKE.SPREAD + 3) b.dodge?.(target, STRIKE.DELAY - 0.7);
      }
      for (let i = 0; i < shells.length; i++) {
        const s = shells[i];
        if (!s.heard && ctx.time >= s.at - WHISTLE) { s.heard = true; events.emit('strike:shell', { pos: s.pos.clone() }); }
        if (!s.seen && ctx.time >= s.at - 0.26) { s.seen = true; ctx.effects?.shellFall?.(s.pos); }
        if (ctx.time >= s.at) { shells.splice(i--, 1); burst(s.pos); if (ctx.game?.phase === 'over') return; }
      }
    },
  };
}
