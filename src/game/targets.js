// What the kill streak rewards put on the map and that can be shot: RC-XD, helicopter, zombies of the pack. They are not in
// ctx.actors (no score, no respawn, no nav), but weapons, blasts and the eyes of the bots find them here.
// A target looks like an actor: { position (feet), height, alive, team and owner, getEyePosition(out), moveSpeed } plus
//   takeHit(amount, attacker, opts) -> destroyed: called by core/combat.js instead of the damage of an actor
//   machine: sparks instead of blood · air: flies, never chased on foot · mark: its sign on the maps
//   aimK: how much smaller than a soldier it is for the aim of the bots (1 = the same)
// add({ get list(), raycast(o, d, max, skip) -> {actor, distance, point, part} | null }) declares a family of targets.
import { foes } from '../core/teams.js';

export function createTargets(ctx) {
  const families = [];
  const T = {
    add(f) { families.push(f); },
    get list() { const out = []; for (const f of families) for (const t of f.list) if (t.alive) out.push(t); return out; },
    // those a given actor may shoot at
    against: a => T.list.filter(t => foes(t.owner, a)),
    raycast(o, d, max, skip) {
      let best = null, bt = max; skip ||= t => !foes(t.owner, ctx.player); // bullets of the player go through what belongs to his side
      for (const f of families) { const h = f.raycast(o, d, bt, skip); if (h && h.distance < bt) { bt = h.distance; best = h; } }
      return best;
    },
    // signs for the maps: all those of the player's side, the enemy helicopter, the others only under a drone
    get marks() { return T.list.filter(t => !foes(t.owner, ctx.player) || t.air || ctx.drone?.active || ctx.spectator?.on).map(t => ({ x: t.position.x, z: t.position.z, yaw: t.yaw || 0, kind: t.mark, foe: foes(t.owner, ctx.player) })); },
  };
  const bots = ctx.bots, actors = bots.raycast;
  bots.raycast = (o, d, max = 1000, skip = null, pad = 0) => { const a = actors.call(bots, o, d, max, skip, pad); return T.raycast(o, d, a ? a.distance : max, skip) || a; };
  return T;
}
// what a hit throws: sparks from a machine, blood from a body
export function wound(ctx, actor, point, dir) {
  if (actor?.machine) ctx.effects?.impact?.(point, dir.clone().negate(), 'metal'); else ctx.effects?.blood?.(point, dir);
}
// ray against a sphere: distance or -1
export function raySphere(o, d, max, c, r) {
  const x = o.x - c.x, y = o.y - c.y, z = o.z - c.z, b = x * d.x + y * d.y + z * d.z, q = x * x + y * y + z * z - r * r, h = b * b - q;
  if (h < 0) return -1; const t = -b - Math.sqrt(h); return t >= 0 && t <= max ? t : q < 0 ? 0 : -1;
}
