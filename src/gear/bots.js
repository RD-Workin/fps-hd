// What the bots do with the items they place or use on themselves (bots/classes.js: botKit). Grenades that are thrown stay in
// bots/bot.js. Called by each bot at its own pace (considerGear, about every 0.6 s).
//  - Claymore, detector, beacon: laid while holding a place, or on the way through a passage narrower than 5 m, never in a fight.
//  - syringe: hurt, out of the enemy's sight.
import * as THREE from 'three';
import { friends } from '../core/teams.js';

const _o = new THREE.Vector3(), _d = new THREE.Vector3();
function narrow(ctx, b) {
  _o.copy(b.position); _o.y += 0.7; let w = 0;
  for (const s of [-1, 1]) { _d.set(Math.cos(b.yaw) * s, 0, -Math.sin(b.yaw) * s); w += ctx.physics.raycast(_o, _d, 5)?.distance ?? 5; }
  return w < 5;
}
export function considerGear(ctx, b, engaged) {
  const G = ctx.grenades, t = ctx.time; if (!G || !ctx.gear || b.using || b.throwPlan) return;
  const inv = G.inventory(b);
  if (inv.stim && b.health < 55 && !engaged && t - (b.targetSeenAt ?? -9) > 0.8) { G.heal(b); return; }
  const kind = inv.claymore ? 'claymore' : inv.sensor ? 'sensor' : inv.beacon ? 'beacon' : null;
  if (!kind || engaged || b.target || t - b.alertT < 3 || t - b.lastThrowT < 4) return;
  const still = b.moveSpeed < 0.4;
  if (Math.random() > (still ? 0.35 : 0.12) || (!still && !narrow(ctx, b))) return;
  if (kind === 'beacon') { if (G.putBeacon(b)) b.lastThrowT = t; return; }
  if (ctx.gear.list.some(i => i.kind === kind && (i.owner === b || friends(i.owner, b)) && i.pos.distanceTo(b.position) < 8)) return; // one is enough here
  // holding: the angle he watches. On the way: behind him, against those who follow
  const s = ctx.gear.spot(b, 0.85, still ? b.yaw : b.yaw + Math.PI);
  if (s && ctx.gear.place(b, kind, s)) { inv[kind]--; b.lastThrowT = t; }
}
