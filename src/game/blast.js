// Explosion of a kill streak reward (mortar shell, bomb, RC-XD): full damage up to `core` m, nothing beyond `radius`, stopped
// by walls. The teammates of its owner are spared, the owner is not. spec: { radius, core, damage, weapon }
import * as THREE from 'three';
import { friends } from '../core/teams.js';

const chest = new THREE.Vector3(), head = new THREE.Vector3();
export function blast(ctx, p, owner, { radius, core, damage, weapon }) {
  const { physics, events } = ctx;
  for (const c of physics.colliders.filter(c => (c.breakable || c.debris) && c.box.distanceToPoint(p) < 4)) events.emit('weapon:impact', { collider: c, point: p.clone(), dmg: 200, by: null });
  for (const a of [...ctx.actors, ...ctx.targets.list]) {
    if (!a.alive || friends(a, owner) || a.owner === owner) continue;
    chest.copy(a.position); chest.y += (a.height || 1.8) * 0.55;
    const d = chest.distanceTo(p); if (d > radius) continue;
    head.copy(a.position); head.y += (a.height || 1.8) - 0.15;
    if (!physics.lineOfSight(p, chest) && !physics.lineOfSight(p, head)) continue;
    const killed = ctx.combat.applyDamage(a, damage * Math.min(1, (radius - d) / (radius - core)), owner, { fromPos: p.clone(), weapon, pen: 0.6 });
    if (!a.isPlayer && !owner.isPlayer) a.onHit?.(owner);
    if (!a.isPlayer && owner.isPlayer) events.emit('weapon:hit', { actor: a, headshot: false, killed, point: chest.clone(), weapon });
  }
}
