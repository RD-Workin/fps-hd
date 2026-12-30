// Bullets go through bodies (Romain, 30 Dec. 2026: « comme sur Call of », to line up several enemies with one bullet).
// Only bodies of the other side are gone through: a teammate, a machine (game/targets.js) or a wall stops the bullet.
import { friends, foes } from '../core/teams.js';

const KEEP = { sniper: 0.85, heavy: 0.75, rifle: 0.65, smg: 0.5, pistol: 0.5 }, PELLET = 0.4; // share of the damage left after each body
const STOP = 0.3; // under that share the bullet stays in the body
export const keepOf = def => def.through ?? (def.pellets > 1 ? PELLET : KEEP[def.cat] ?? 0.5);

// Bodies hit by one bullet, nearest first: { hits: [{ ...bots.raycast, k }], k }. hit.k: share of the damage for that body;
// k: share left once past the last one, 0 = stopped there. max: distance of the wall behind.
export function pierce(ctx, def, o, d, max) {
  const hits = [], done = new Set(), me = ctx.player, keep = keepOf(def); let k = 1;
  const skip = a => done.has(a) || (a.owner && !foes(a.owner, me)); // what belongs to his side does not stop his bullets
  while (k >= STOP) {
    const h = ctx.bots?.raycast?.(o, d, max, skip); if (!h) return { hits, k };
    const mate = friends(me, h.actor);
    if (mate && hits.length && !ctx.combat.friendlyFire) break; // behind an enemy, nothing to tell the player
    hits.push({ ...h, k }); done.add(h.actor);
    if (mate || h.actor.machine) break;
    k *= keep;
  }
  return { hits, k: 0 };
}
