// Bots module: AI soldiers (allies + enemies) for Search & Destroy. See docs/decisions/bots.md.
import { armTeams } from './arms.js';
import * as THREE from 'three';
import { NavGrid } from './nav.js';
import { Bot, DIFFICULTY } from './bot.js';
import { SKILLS, SKILL_IDS } from './skill.js';
import { openMap } from './style.js';
import { Brain } from './brain.js';
import { createBotLamps } from './lamps.js';
import { wrapPathCache, takePathBudget, PATH_BUDGET } from './pathcache.js';
import { createSpatialGrid } from './spatial.js';
export { DIFFICULTY, SKILLS, SKILL_IDS };

const _oc = new THREE.Vector3();
// hitbox segment index -> body part (see Bot.updateHitboxes: torso, 2x(thigh, shin), 2x(upper arm, forearm))
const SEG_PART = ['torso', 'thigh', 'shin', 'thigh', 'shin', 'upperArm', 'foreArm', 'upperArm', 'foreArm'];
function assignWeapons(list, ctx) {
  armTeams(list);
}

// ray (o + t d, t in [0,max]) vs capsule segment [a,b] radius r -> t or -1 (approximate entry point)
function rayCapsule(o, d, max, a, b, r) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z;
  const A = d.x * d.x + d.y * d.y + d.z * d.z, B = d.x * ux + d.y * uy + d.z * uz, Cc = ux * ux + uy * uy + uz * uz;
  const D = d.x * wx + d.y * wy + d.z * wz, E = ux * wx + uy * wy + uz * wz, den = A * Cc - B * B;
  let s = den > 1e-9 ? (B * E - Cc * D) / den : 0; s = Math.max(0, Math.min(max, s));
  let u = Cc > 1e-9 ? (E + B * s) / Cc : 0; u = Math.max(0, Math.min(1, u));
  s = Math.max(0, Math.min(max, (B * u - D) / A));
  const px = o.x + d.x * s - (a.x + ux * u), py = o.y + d.y * s - (a.y + uy * u), pz = o.z + d.z * s - (a.z + uz * u);
  const dist2 = px * px + py * py + pz * pz; if (dist2 > r * r) return -1;
  return Math.max(0, s - Math.sqrt(r * r - dist2));
}
function raySphere(o, d, max, c, r) {
  _oc.subVectors(o, c); const b = _oc.dot(d), cc = _oc.lengthSq() - r * r, h = b * b - cc;
  if (h < 0) return -1; const t = -b - Math.sqrt(h); return t >= 0 && t <= max ? t : (cc < 0 ? 0 : -1);
}

export function createBots(ctx) {
  const mgr = {
    list: [], nav: null, navCount: -1, budget: 0, intel: { ATK: new Map(), DEF: new Map() },
    // up to 3 A* per frame, but stop once ~2 ms went into path-finding this frame (long cross-map paths at round start
    // used to stack 3 x 6 ms in one frame = visible hitch); a bot that waits a frame keeps following its previous path
    pathSpent: 0,
    grid: createSpatialGrid(), // spatial.js (perf / 40c40)
    near(x, z, r, cb) { return this.grid.near(x, z, r, cb); },
    inBox(minX, minZ, maxX, maxZ, cb) { return this.grid.inBox(minX, minZ, maxX, maxZ, cb); },
    takePathBudget() { return takePathBudget(this); }, // pathcache.js (perf / 40c40)
    // difficulty: the team facing the player plays `level`, the player's own team always 'normal'
    level: 'normal',
    // bots set one by one in the menu (hud/botsetup.js): name -> level or 'rand' (drawn for each match), null = off
    levels: null, drawn: new Map(), mid: new Map(),
    skillFor(bot) {
      let l = this.levels?.[bot.name];
      if (l === 'rand') { l = this.drawn.get(bot.name); if (!l) this.drawn.set(bot.name, l = SKILL_IDS[Math.random() * SKILL_IDS.length | 0]); }
      if (SKILLS[l]) return SKILLS[l];
      const pt = ctx.player?.team; return pt && bot.team !== pt ? SKILLS[this.level] : SKILLS.normal;
    },
    // decisions a team takes as one (rotations, regrouping): the level in the middle of its bots
    skillForTeam(team) {
      if (!this.levels) return this.skillFor({ team });
      let m = this.mid.get(team);
      if (!m || Math.abs(ctx.time - m.t) > 2) {
        const all = this.list.filter(b => b.team === team).map(b => this.skillFor(b)).sort((a, b) => a.accuracy - b.accuracy);
        this.mid.set(team, m = { t: ctx.time, S: all[all.length >> 1] || this.skillFor({ team }) });
      }
      return m.S;
    },
    report(team, enemy) { (this.intel[team] ||= new Map()).set(enemy, { pos: enemy.position.clone(), t: ctx.time }); },
    // nearest walkable point (≤ 10 m) hidden from the threat, preferably hugging cover
    findCover(bot, threat) {
      const nav = this.nav; if (!nav) return null;
      const T = new THREE.Vector3(threat.x, (threat.y || 0) + 1.5, threat.z), P = new THREE.Vector3(), fy = (x, z) => ctx.world?.nav?.floorAt?.(x, z) ?? 0;
      const cands = [];
      for (let k = 0; k < 18; k++) {
        const p = nav.randomPointNear(bot.position.x, bot.position.z, 10, Math.random, 1); if (!p) continue;
        if (Math.hypot(p.x - threat.x, p.z - threat.z) < 5) continue;
        p.s = Math.hypot(p.x - bot.position.x, p.z - bot.position.z) + (nav.clearance(p.x, p.z) <= 2 ? -2 : 0); cands.push(p);
      }
      cands.sort((a, b) => a.s - b.s); // best first: a sight line costs far more than the rest, stop at the first hidden one
      for (const p of cands) if (!ctx.physics.lineOfSight(P.set(p.x, fy(p.x, p.z) + 1.1, p.z), T)) return p;
      return null;
    },
  };
  const brain = new Brain(ctx, mgr);
  mgr.lamps = createBotLamps(ctx, mgr); // Ops de nuit: weapon lights + night perception (lamps.js)
  ctx.events?.on?.('world:night', e => mgr.lamps.setNight(e?.on));
  if (ctx.world?.night) mgr.lamps.setNight(true);

  function ensureNav() {
    // multi-level maps export obstacles relative to the local floor (world.nav.colliders); flat maps use physics
    const cols = ctx.world?.nav?.colliders ?? ctx.physics.colliders;
    if (mgr.nav && cols.length === mgr.navCount) return;
    syncNav(ctx, cols);
    let b = ctx.world?.bounds;
    if (!b) { b = { minX: -60, maxX: 60, minZ: -50, maxZ: 50 }; }
    mgr.nav = wrapPathCache(new NavGrid(cols, b, { cell: 0.5, radius: 0.4 })); mgr.navCount = cols.length;
    mgr.nav.setLinks([...findLinks(ctx, mgr.nav), ...mgr.nav.setTunnels(tunnels(ctx, mgr.nav))]);
    mgr.nav.setLayers?.(storeyLayers(ctx.world?.nav?.storeys)); openMap(mgr.nav);
    brain.spotCache.clear();
  }

  ctx.events?.on?.('round:start', e => { if (e?.round === 1) mgr.drawn.clear(); mgr.mid.clear(); ensureNav(); assignWeapons(mgr.list, ctx); brain.roundStart(); for (const m of Object.values(mgr.intel)) m.clear(); });
  ctx.events?.on?.('actor:killed', e => { if (ctx.game?.mode === 'sd' && ctx.game.phase === 'live') brain.roles.onKill(e?.killer, e?.victim); });
  ctx.events?.on?.('weapon:hit', e => e?.actor?.isBot && e.actor.onHit(ctx.player));
  ctx.events?.on?.('sides:swap', () => { brain.spotCache.clear(); });
  ctx.events?.on?.('world:objectives', () => { brain.spotCache.clear(); }); // grand map: active sites / spawns changed

  const bots = {
    list: mgr.list,
    difficulty: DIFFICULTY,
    skills: SKILLS,
    get skill() { return mgr.level; },
    // 'easy' | 'normal' | 'veteran' — live: applies from the next perception tick
    setSkill(level) { if (SKILLS[level]) mgr.level = level; return mgr.level; },
    /** { name: 'easy' | 'normal' | 'veteran' | 'rand' }, or null: back to one level for the whole other side. Live too */
    setLevels(map) { mgr.levels = map || null; mgr.mid.clear(); },
    skillOf: bot => mgr.skillFor(bot),
    get nav() { return mgr.nav; },
    // Zombie mode: {targets(bot) -> zombies to perceive, goals(aliveBots) -> sets bot.goal, closeAware (m, 360° awareness)}; null = S&D
    setZombieHooks(h) { mgr.targetsFor = h?.targets || null; mgr.goalProvider = h?.goals || null; mgr.closeAware = h?.closeAware || 0; },
    get brain() { return brain; },
    setup(roster) {
      for (const b of mgr.list) b.dispose();
      mgr.list.length = 0;
      for (const r of roster || []) mgr.list.push(new Bot(ctx, mgr, r));
      assignWeapons(mgr.list, ctx);
      brain.roundStart();
    },
    update(dt) {
      ensureNav();
      mgr.budget = PATH_BUDGET.count; mgr.pathSpent = 0;
      mgr.grid.rebuild(ctx.actors); // spatial.js: mgr.near / mgr.inBox for the bots this frame
      brain.update(dt);
      for (const b of mgr.list) b.update(dt);
      mgr.lamps.update(dt);
    },
    get lamps() { return mgr.lamps; },
    // hitboxes: head sphere + torso/limb capsules from the animated bones
    // skip(actor): not hit; pad: m added around the body (thrown and melee blades)
    raycast(origin, dir, maxDist = 1000, skip = null, pad = 0) {
      let best = null, bt = maxDist;
      for (const b of mgr.list) {
        if (!b.alive || skip?.(b)) continue;
        const hb = b.hb;
        // broad phase: sphere around the body
        _oc.copy(b.position); _oc.y += 0.9;
        if (raySphere(origin, dir, bt, _oc.clone(), 1.3 + pad) < 0) continue;
        let t = raySphere(origin, dir, bt, hb.head, 0.14 + pad), head = t >= 0, part = 'head';
        if (!head) t = Infinity;
        hb.segs.forEach((s, i) => { const ts = rayCapsule(origin, dir, bt, s.a, s.b, s.r + pad); if (ts >= 0 && ts < t - 0.02) { t = ts; head = false; part = SEG_PART[i]; } });
        if (t < bt) { bt = t; best = { actor: b, distance: t, point: origin.clone().addScaledVector(dir, t), headshot: head, part }; }
      }
      return best;
    },
  };
  if (typeof window !== 'undefined' && /[?&]bottest/.test(location.search)) import('./selftest.js').then(m => m.install(ctx));
  return bots;
}

// Props that got a physics box but no nav box (photoreal models replacing a kit prop, world/hdprops.js): bots ran against
// them for the whole round. Every physics box that blocks somebody standing on the terrain is added to the nav list.
// A box already covered costs nothing: all its cells are blocked, so only the missing ones are pushed.
// Under 1 m they may be the first step of a ramp: left alone.
function syncNav(ctx, cols) {
  const floorAt = ctx.world?.nav?.floorAt, B = ctx.world?.bounds; if (!floorAt || !B || cols === ctx.physics.colliders) return;
  const grid = new NavGrid(cols, B, { cell: 0.5, radius: 0.4 }), r = 0.3;
  for (const c of [...ctx.physics.colliders]) {
    const b = c.box; if (c.breakable || c.debris) continue; // they manage their own nav box
    let hit = null;
    for (let z = Math.max(0, grid.cellZ(b.min.z - r)), z1 = Math.min(grid.h - 1, grid.cellZ(b.max.z + r)); z <= z1 && hit == null; z++) {
      for (let x = Math.max(0, grid.cellX(b.min.x - r)), x1 = Math.min(grid.w - 1, grid.cellX(b.max.x + r)); x <= x1; x++) {
        const i = z * grid.w + x; if (grid.blocked[i]) continue;
        const X = grid.centerX(i), Z = grid.centerZ(i);
        if (X + r <= b.min.x || X - r >= b.max.x || Z + r <= b.min.z || Z - r >= b.max.z) continue;
        const f = floorAt(X, Z); if (f != null && b.max.y > f + 1 && b.min.y < f + 1.7) { hit = f; break; }
      }
    }
    if (hit != null) cols.push({ box: new THREE.Box3(new THREE.Vector3(b.min.x, 0, b.min.z), new THREE.Vector3(b.max.x, b.max.y - hit, b.max.z)), material: c.material });
  }
}

// Passages under the decks (world.nav.tunnels, [x0, x1, z0, z1], floor 0, open at both ends in z): their own small grid,
// made from the physics boxes, 1.5 m longer than the deck; exits = free points 1 m outside, about one per 2 m.
function tunnels(ctx, nav) {
  return (ctx.world?.nav?.tunnels || []).map(([x0, x1, z0, z1]) => {
    const M = 1.5, grid = new NavGrid(ctx.physics.colliders, { minX: x0 - 1, maxX: x1 + 1, minZ: z0 - M - 0.5, maxZ: z1 + M + 0.5 }, { cell: 0.5, radius: 0.35 });
    const exits = [z0 - 1, z1 + 1].map(z => { const out = []; for (let x = x0 + 1; x <= x1 - 1 + 1e-6; x += 2) if (grid.isWalkable(x, z) && nav.isWalkable(x, z)) out.push({ x, z }); return out; });
    return { rect: { x0, x1, z0, z1 }, y: 0, grid, exits };
  });
}

// Multi-storey houses (world storeys.js): one small NavGrid per upper floor, walls along the inner rect, the stair hole and
// the stair going up blocked (bots take stairs only through the portals). Portal k joins floor k (bottom) and k+1 (top).
function storeyLayers(storeys) {
  if (!storeys?.length) return null;
  const box = (x0, z0, x1, z1, h = 1.6) => ({ box: { min: { x: x0, y: 0, z: z0 }, max: { x: x1, y: h, z: z1 } } });
  return storeys.map(({ house: h, layers, portals }) => {
    const rect = { x0: h.x0, x1: h.x1, z0: h.z0, z1: h.z1 }, floors = new Map(), H = { id: h.id, rect, floors, portals, base: h.base };
    for (const L of layers) {
      const r = L.rect, e = 0.05;
      const cols = [box(r.x0 - 0.3, r.z0 - 0.3, r.x1 + 0.3, r.z0 + e), box(r.x0 - 0.3, r.z1 - e, r.x1 + 0.3, r.z1 + 0.3),
        box(r.x0 - 0.3, r.z0, r.x0 + e, r.z1), box(r.x1 - e, r.z0, r.x1 + 0.3, r.z1), ...L.blocks.map(b => box(b.x0, b.z0, b.x1, b.z1))];
      const grid = new NavGrid(cols, { minX: r.x0 - 0.5, maxX: r.x1 + 0.5, minZ: r.z0 - 0.5, maxZ: r.z1 + 0.5 }, { cell: 0.5, radius: 0.35 });
      floors.set(L.k, { k: L.k, y: L.y, grid, rect: r, house: H });
    }
    return H;
  });
}

// Jump / drop links between two floor levels (multi-level maps only): scan the grid for two walkable cells separated by a
// ledge (1-4 blocked cells, floor difference 0.5-1.55 m), one candidate every 2 m, then keep those a simulated actor
// really crosses with the game physics (run + jump for the way up, plain walk for the drop).
const JUMP_V = 7.2;
function findLinks(ctx, nav) {
  const floorAt = ctx.world?.nav?.floorAt, phys = ctx.physics; if (!floorAt || !phys?.moveActor) return [];
  const out = [], pos = new THREE.Vector3(), vel = new THREE.Vector3(), w = nav.w, h = nav.h, bl = nav.blocked;
  const cross = (ax, az, fa, bx, bz, fb, up) => {
    const dx = bx - ax, dz = bz - az, d = Math.hypot(dx, dz), nx = -dz / d, nz = dx / d;
    for (const o of [0, -0.35, 0.35]) { // the bot never stands exactly on the start point
      pos.set(ax + nx * o, fa + 0.01, az + nz * o); vel.set(0, 0, 0); let og = true, ok = false;
      for (let i = 0; i < 40 && !ok; i++) {
        const ex = bx - pos.x, ez = bz - pos.z, e = Math.hypot(ex, ez);
        if (e < 0.4 && Math.abs(pos.y - fb) < 0.1) { ok = og; if (ok) break; }
        vel.x = e > 0.05 ? ex / e * 5 : 0; vel.z = e > 0.05 ? ez / e * 5 : 0;
        if (up && og && e > 0.3) vel.y = JUMP_V;
        og = phys.moveActor(pos, vel, 1 / 30, 0.35, 1.8).onGround;
      }
      if (!ok) return false;
    }
    return true;
  };
  for (let z = 2; z < h - 2; z++) for (let x = 2; x < w - 2; x++) {
    const i = z * w + x; if (bl[i]) continue;
    for (const [dx, dz] of [[1, 0], [0, 1]]) {
      if ((dx ? z : x) % 4) continue; // one candidate every 2 m along the ledge
      let k = 1; while (k <= 5 && bl[i + (dx + dz * w) * k]) k++;
      if (k < 2 || k > 5) continue;
      const j = i + (dx + dz * w) * k; if (j < 0 || j >= bl.length || bl[j]) continue;
      const ax = nav.centerX(i), az = nav.centerZ(i), bx = nav.centerX(j), bz = nav.centerZ(j), fa = floorAt(ax, az), fb = floorAt(bx, bz);
      if (fa == null || fb == null) continue;
      const dh = fb - fa; if (Math.abs(dh) < 0.5 || Math.abs(dh) > 1.55) continue;
      if (cross(ax, az, fa, bx, bz, fb, dh > 0)) out.push({ ax, az, bx, bz, up: dh > 0, cost: k + (dh > 0 ? 6 : 2) });
      if (cross(bx, bz, fb, ax, az, fa, dh < 0)) out.push({ ax: bx, az: bz, bx: ax, bz: az, up: dh < 0, cost: k + (dh < 0 ? 6 : 2) });
    }
  }
  return out;
}
