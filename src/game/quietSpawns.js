// Respawn spots for the modes where people come back anywhere on the Citadelle (Mêlée générale, Match à mort par équipe, Domination).
// Pool: walkable ground cells connected to the defenders' yard (flood fill on the bots' nav grid), at least 1 m from any
// wall. Each (re)spawn draws a few candidates and keeps the one far from the living opponents and out of their sight; in a
// team mode, being near a team-mate counts too, so nobody comes back alone at the other end of the map.
import * as THREE from 'three';
import { foes } from '../core/teams.js';

const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const DRAWS = 28, SAFE = 45; // candidates per spawn; m beyond which an opponent does not matter any more

// Walkable ground cells of the Citadelle (or of the whole map when it has no core), one out of three
export function openGround(ctx) {
  const world = ctx.world || {}, nav = ctx.bots?.nav, b = world.coreBounds || world.bounds;
  const out = [];
  if (!nav?.blocked || !b) return out;
  const seed = world.spawns?.DEF?.[0]?.pos || new THREE.Vector3(0, 0, -40);
  let s = nav.index(seed.x, seed.z); if (s < 0 || nav.blocked[s]) s = nav.nearestWalkable?.(s) ?? -1;
  if (s < 0) return out;
  const w = nav.w, h = nav.h, seen = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0; q[qt++] = s; seen[s] = 1;
  while (qh < qt) {
    const i = q[qh++], x = i % w, z = (i / w) | 0;
    const cx = nav.centerX(i), cz = nav.centerZ(i);
    if (nav.clear[i] >= 2 && (x + z) % 3 === 0) out.push({ x: cx, z: cz });
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= w || nz >= h) continue;
      const j = nz * w + nx; if (seen[j] || nav.blocked[j]) continue;
      const jx = nav.centerX(j), jz = nav.centerZ(j);
      if (jx < b.minX || jx > b.maxX || jz < b.minZ || jz > b.maxZ) continue;
      seen[j] = 1; q[qt++] = j;
    }
  }
  return out;
}

export function createQuietSpawns(ctx, { nearMates = false, bias = null, area = null } = {}) {
  let pool = null; // computed once per match
  // area(actor, cells): the part of the ground he may come back on (Escouade: around his team's relay)
  const world = () => ctx.world || {}, actors = () => ctx.actors || [];
  const eye = new THREE.Vector3(), at = new THREE.Vector3();

  function fallback() {
    const sp = [...(world().spawns?.ATK || []), ...(world().spawns?.DEF || [])];
    return sp[Math.random() * sp.length | 0] || { pos: new THREE.Vector3(), yaw: 0 };
  }
  return {
    reset() { pool = null; },
    // taken: spots already given in this batch (kept apart like opponents in the free-for-all, just not stacked in a team)
    pick(a, taken = []) {
      const beacon = ctx.beacons?.take(a); if (beacon) return beacon; // his tactical beacon first (gear/beacon.js)
      if (!pool?.length) pool = openGround(ctx); // the nav grid exists once the bots ran a frame (or on round:start)
      if (!pool.length) return fallback();
      const cells = area?.(a, pool) || pool;
      const floorAt = world().nav?.floorAt;
      const alive = actors().filter(o => o !== a && o.alive), against = alive.filter(o => foes(a, o) || !nearMates);
      const threats = against.map(o => o.position).concat(nearMates ? [] : taken);
      const mates = nearMates ? alive.filter(o => !foes(a, o)).map(o => o.position).concat(taken) : [];
      let best = null, bs = -Infinity;
      for (let k = 0; k < DRAWS; k++) {
        const c = cells[Math.random() * cells.length | 0];
        let dmin = 80; for (const o of threats) dmin = Math.min(dmin, hd(o, c));
        let sc = Math.min(dmin, SAFE) + Math.random() * 6;
        if (mates.length) {
          // a team-mate within reach, but no crowd: everybody coming back at the same place is how a team ends up in a heap
          let dm = Infinity, close = 0; for (const m of mates) { const d = hd(m, c); dm = Math.min(dm, d); if (d < 15) close++; }
          sc -= (dm < 1.5 ? 20 : Math.min(10, Math.max(0, dm - 20) * 0.3)) + Math.max(0, close - 1) * 8;
        }
        if (bias) sc += bias(a, c); // objectives of the mode (Domination: come back near the zones held)
        if (dmin < SAFE && ctx.physics?.lineOfSight) { // seen by somebody close enough to shoot: a lot worse
          at.set(c.x, (floorAt?.(c.x, c.z) ?? 0) + 1.5, c.z);
          for (const o of against) {
            if (hd(o.position, c) > SAFE) continue;
            (o.getEyePosition ? o.getEyePosition(eye) : eye.copy(o.position).setY(o.position.y + 1.6));
            if (ctx.physics.lineOfSight(eye, at)) { sc -= 30; break; }
          }
        }
        if (sc > bs) { bs = sc; best = c; }
      }
      const pos = new THREE.Vector3(best.x, floorAt?.(best.x, best.z) ?? 0, best.z);
      // face the middle of the map
      const cb = world().coreBounds || { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
      const yaw = Math.atan2(-((cb.minX + cb.maxX) / 2 - pos.x), -((cb.minZ + cb.maxZ) / 2 - pos.z));
      return { pos, yaw };
    },
  };
}
