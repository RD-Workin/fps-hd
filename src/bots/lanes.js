// Match à mort par équipe: who goes where. Left to themselves the bots all take
// the shortest way to the nearest enemy, i.e. the middle of the map. Here the open ground is cut into zones about 16 m
// apart, linked when one can walk from one to the next; every bot follows a route of zones toward an enemy or a neglected
// corner of the map, and a zone costs more for each team-mate already routed through it. So the team uses every street,
// in ones and twos. Fights themselves stay in bot.js. See docs/decisions/tdm.md.
import { openGround } from '../game/quietSpawns.js';
import { foes } from '../core/teams.js';
import { openness } from './style.js';

const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const SPACING = 16;      // m between zone centres
const LOAD = 0.8;        // extra cost of a zone per team-mate routed through it, beyond the first (pairs are fine)
const DETOUR = 0.7;      // random extra cost of each zone, drawn per route: two bots with the same goal take different streets
const HUNTERS = 30;      // m: an enemy already hunted by a team-mate counts as that much farther away
const EXPLORE = 0.3;     // share of the routes that go to the zone the team has neglected the longest
const FIRST = 0.7;       // the same for the first route of a life on a map that names its places: the side spreads over the streets as it comes out of its base
const PATIENCE = 12;     // s without reaching the next zone: new route
const POSTED = 0.35;     // share of the routes that end at a firing post (maps that have some), at most a third of the side at once
const WATCH = [6, 12];   // s a post is held before moving on; nobody comes back to it for REST s
const REST = 15;

export class Lanes {
  constructor(brain) { this.brain = brain; this.nav = null; this.zones = []; this.reset(); }
  reset() { this.routes = new Map(); this.seen = new Map(); this.rest = new Map(); }

  // zones + links, once per nav grid
  build() {
    const { ctx, mgr } = this.brain, nav = mgr.nav;
    if (this.nav === nav) return;
    this.nav = nav; this.reset();
    const ground = openGround(ctx), Z = this.zones = [], given = ctx.world?.nav?.zones; if (!ground.length) return;
    // farthest-point sampling: evenly spread centres, whatever the shape of the map
    const far = new Float32Array(ground.length).fill(Infinity);
    if (given) for (const [x, z, k] of given) { const p = nav.snap(x, z); if (p) Z.push({ x: p.x, z: p.z, links: [], k }); } // a small map names its own places
    else for (let next = 0; ;) {
      const c = ground[next]; Z.push({ x: c.x, z: c.z, links: [] });
      let m = 0; for (let i = 0; i < ground.length; i++) { const d = hd(ground[i], c); if (d < far[i]) far[i] = d; if (far[i] > far[m]) m = i; }
      if (far[m] < SPACING) break;
      next = m;
    }
    // walk outward from all the centres at once: two zones are linked where their territories meet
    const w = nav.w, n = w * nav.h, own = this.own = new Int16Array(n).fill(-1), q = new Int32Array(n); let h = 0, t = 0;
    Z.forEach((c, k) => { const i = nav.index(c.x, c.z); own[i] = k; q[t++] = i; });
    const link = (a, b) => { if (!Z[a].links.includes(b)) { Z[a].links.push(b); Z[b].links.push(a); } };
    while (h < t) {
      const i = q[h++], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || nav.blocked[j]) continue;
        if (own[j] < 0) { own[j] = own[i]; q[t++] = j; } else if (own[j] !== own[i]) link(own[i], own[j]);
      }
    }
    if (nav.tunnels) for (const l of [...nav.links.values()].flat()) if (l.via) { const a = own[nav.index(l.ax, l.az)], b = own[nav.index(l.bx, l.bz)]; if (a >= 0 && b >= 0 && a !== b) link(a, b); } // under the decks
  }
  zoneAt(p) {
    const i = this.nav.nearestWalkable(this.nav.index(p.x, p.z), 8), k = i < 0 ? -1 : this.own[i];
    if (k >= 0) return k;
    let best = 0; this.zones.forEach((z, j) => { if (hd(z, p) < hd(this.zones[best], p)) best = j; }); return best;
  }

  // cheapest way through the zones (a few dozen: plain Dijkstra); `b`: the bot, whose weapon likes open ground or not (style.js)
  route(from, to, load, b = null) {
    const like = b?.style?.open || 0;
    const Z = this.zones, n = Z.length, cost = new Float32Array(n).fill(Infinity), prev = new Int16Array(n).fill(-1), done = new Uint8Array(n);
    const w = Z.map((z, k) => (1 + Math.random() * DETOUR + Math.max(0, load[k] - 1) * LOAD) * (z.k || 1) * (like ? Math.max(0.5, 1 + like * (z.open ??= openness(this.nav, z.x, z.z))) : 1));
    cost[from] = 0;
    for (;;) {
      let u = -1; for (let k = 0; k < n; k++) if (!done[k] && cost[k] < Infinity && (u < 0 || cost[k] < cost[u])) u = k;
      if (u < 0 || u === to) break;
      done[u] = 1;
      for (const v of Z[u].links) { const c = cost[u] + hd(Z[u], Z[v]) * w[v]; if (c < cost[v]) { cost[v] = c; prev[v] = u; } }
    }
    if (cost[to] === Infinity) return null;
    const out = []; for (let k = to; k !== from && k >= 0; k = prev[k]) out.unshift(k);
    return out;
  }

  assign(bots) {
    this.build(); if (!this.zones.length) return;
    const { ctx } = this.brain, t = ctx.time, reach = ctx.world?.nav?.reach ?? 1, all = (ctx.actors || []).filter(a => a.alive);
    for (const b of bots) { // zones walked through, per side
      const k = b._zone = this.zoneAt(b.position); let s = this.seen.get(b.team); if (!s) this.seen.set(b.team, s = new Float32Array(this.zones.length));
      s[k] = t;
    }
    const alive = new Set(bots); for (const b of this.routes.keys()) if (!alive.has(b)) this.routes.delete(b);
    for (const b of bots) {
      let r = this.routes.get(b);
      if (r && r.at === b.spawnedAt && r.post && r.i >= r.way.length - 1 && this.watch(b, r, t)) continue;
      if (r && r.at === b.spawnedAt) {
        if (hd(b.position, r.p) < 3 || (r.i < r.way.length - 1 && b._zone === r.way[r.i + 1])) this.step(r, t);
        if (t > r.until && !(b.target && b.isVisible(b.target))) r.i = r.way.length; // held up: another way
      }
      if (!r || r.at !== b.spawnedAt || r.i >= r.way.length) this.routes.set(b, r = this.plan(b, all, bots, t));
      let near = Infinity; for (const a of all) if (foes(a, b)) near = Math.min(near, hd(a.position, b.position));
      b.goal = { x: r.p.x, z: r.p.z, y: r.p.y, tol: 2, speed: near < 25 * reach ? 'tac' : 'run', huntRange: 30 * reach };
    }
  }
  // Capture du drapeau: every attacker of a side gets its own way to the flag, through the zones its team-mates use least
  toward(bots, mates, target) {
    this.build(); if (!this.zones.length) return false;
    const t = this.brain.ctx.time, to = this.zoneAt(target), going = new Set(bots), team = bots[0]?.team;
    for (const b of this.routes.keys()) if (!b.alive || (b.team === team && !going.has(b))) this.routes.delete(b);
    for (const b of mates) b._zone = this.zoneAt(b.position);
    for (const b of bots) {
      let r = this.routes.get(b);
      if (r && r.at === b.spawnedAt && r.to === to) {
        if (hd(b.position, r.p) < 3 || (r.i < r.way.length - 1 && b._zone === r.way[r.i + 1])) this.step(r, t);
        if (t > r.until && !(b.target && b.isVisible(b.target))) r.i = r.way.length; // held up: another way
        // a firefight with three team-mates already on the spot: go round by another street
        else if (b.target && b.crowdedSpot(t) && t > (b._peelT ?? 0) && r.i < r.way.length - 1) { b._peelT = t + 8; r.peel = r.way[r.i]; r.i = r.way.length; }
      }
      if (!r || r.at !== b.spawnedAt || r.to !== to || r.i >= r.way.length) {
        const load = this.load(b, mates); if (r?.peel) load[b._zone] = load[r.peel] = 12;
        const way = this.route(b._zone, to, load, b);
        r = { at: b.spawnedAt, to, way: way?.length ? way : [to], i: 0, end: target, prey: null }; this.aim(r, t); this.routes.set(b, r);
      }
      b.goal = { x: r.p.x, z: r.p.z, tol: 2, speed: 'run', huntRange: 16, spread: true };
    }
    return true;
  }
  // One bot per zone between r0 and r1 m from `base`, each on the free one closest to it; kept until `held` is emptied
  hold(bots, base, r0, r1, held) {
    this.build(); const Z = this.zones, ring = Z.map((_, k) => k).filter(k => { const d = hd(Z[k], base); return d > r0 && d < r1; });
    if (!ring.length) return false;
    const n = new Map(); for (const b of [...held.keys()]) if (!bots.includes(b)) held.delete(b); else n.set(held.get(b), (n.get(held.get(b)) || 0) + 1);
    for (const b of bots) {
      let k = held.get(b);
      if (k == null) {
        let bs = Infinity; for (const j of ring) { const v = hd(Z[j], b.position) + (n.get(j) || 0) * 60; if (v < bs) { bs = v; k = j; } }
        held.set(b, k); n.set(k, (n.get(k) || 0) + 1);
      }
      const z = Z[k], dx = z.x - base.x, dz = z.z - base.z, L = Math.hypot(dx, dz) || 1;
      b.goal = { x: z.x, z: z.z, tol: 1.5, speed: 'run', look: { x: z.x + dx / L * 12, z: z.z + dz / L * 12 }, anchor: z, huntRange: 25 };
    }
    return true;
  }
  // team-mates in each zone or on their way through it
  load(b, mates) {
    const load = new Uint8Array(this.zones.length);
    for (const o of mates) {
      if (o === b) continue;
      load[o._zone]++; const r = this.routes.get(o); if (!r) continue;
      for (let i = r.i; i < r.way.length; i++) if (r.way[i] !== o._zone) load[r.way[i]]++;
    }
    return load;
  }
  // at the end of a route to a firing post: walk to it, hold it for a while, then leave. False once it is over.
  watch(b, r, t) {
    const p = r.post, d = hd(b.position, p); r.t0 ??= t;
    if (d < 1 && r.leave == null) r.leave = t + rand(...WATCH);
    if (r.leave != null ? t > r.leave : t > r.t0 + PATIENCE) { this.rest.set(b.team + this.posts.indexOf(p), t + REST); r.post = null; r.i = r.way.length; return false; }
    b.goal = { x: p.x, z: p.z, tol: 0.6, speed: d < 8 ? 'tac' : 'run', look: p.look, crouch: p.crouch, anchor: p, huntRange: 8, exact: true };
    return true;
  }
  // a free post for this bot: near its way, not the one of a team-mate; null = no post now
  pickPost(b, bots, t) {
    const posts = this.posts; if (!posts.length || Math.random() > POSTED * (b.style?.posts ?? 1)) return null;
    const taken = new Set(), mates = bots.filter(o => o !== b && o.team === b.team); for (const o of mates) { const q = this.routes.get(o)?.post; if (q) taken.add(q); }
    if (taken.size >= Math.ceil((mates.length + 1) / 3)) return null;
    let best = null, bs = Infinity; const seen = this.seen.get(b.team); // rather where the side has not been for a while
    posts.forEach((p, k) => { if (taken.has(p) || (this.rest.get(b.team + k) || 0) > t) return; const v = hd(p, b.position) * 0.4 - Math.min(40, t - (seen?.[this.zoneAt(p)] || 0)) * 0.6 + rand(0, 25); if (v < bs) { bs = v; best = p; } });
    return best;
  }
  get posts() { return this.brain.ctx.world?.nav?.posts || []; }
  step(r, t) { r.i++; if (r.i < r.way.length) this.aim(r, t); }
  aim(r, t) { // not the exact centre: two bots in the same street do not walk in each other's steps
    const last = r.i === r.way.length - 1 && r.end, c = last || this.zones[r.way[r.i]];
    r.p = this.nav.randomPointNear(c.x, c.z, last ? 3 : 4, Math.random, 1, 24, c.y) || c; if (c.y != null) r.p = { ...r.p, y: c.y }; r.until = t + PATIENCE;
  }
  plan(b, all, bots, t) {
    const S = b.team, load = new Uint8Array(this.zones.length), hunted = new Map();
    for (const o of bots) {
      if (o === b || o.team !== S) continue;
      load[o._zone]++; const r = this.routes.get(o); if (!r) continue;
      for (let i = r.i; i < r.way.length; i++) if (r.way[i] !== o._zone) load[r.way[i]]++;
      if (r.prey) hunted.set(r.prey, (hunted.get(r.prey) || 0) + 1);
    }
    const enemies = all.filter(a => foes(a, b)), few = enemies.length <= 2;
    let to = -1, end = null, prey = null; const first = this.brain.ctx.world?.nav?.zones && this.routes.get(b)?.at !== b.spawnedAt, post = few || first ? null : this.pickPost(b, bots, t);
    if (post) { end = { x: post.x, z: post.z }; to = this.zoneAt(post); }
    else if (enemies.length && (few || Math.random() > (first ? FIRST : EXPLORE))) { // an enemy: near, and not already hunted by the others
      let bs = Infinity; for (const a of enemies) { const s = hd(a.position, b.position) + (hunted.get(a) || 0) * HUNTERS; if (s < bs) { bs = s; prey = a; } }
      const j = few ? 3 : Math.min(10, 2 + hd(prey.position, b.position) * 0.2); // roughly known, not exactly
      end = { x: prey.position.x + rand(-j, j), z: prey.position.z + rand(-j, j) }; to = this.zoneAt(end);
      { const p = prey.position; if (this.nav.layerAt(p.x, p.z, p.y)?.tunnel) end = { x: p.x, z: p.z, y: p.y }; } // under a deck: go below, not on it
    } else { // the zone neglected the longest by the side, rather not at the other end of the map
      const s = this.seen.get(S); let bs = Infinity;
      this.zones.forEach((z, k) => { const v = hd(z, b.position) * 0.5 - Math.min(60, t - s[k]) + load[k] * 20 + Math.random() * 15; if (k !== b._zone && v < bs) { bs = v; to = k; } });
    }
    const way = to < 0 ? null : this.route(b._zone, to, load, b), r = { at: b.spawnedAt, way: way?.length ? way : [b._zone], i: 0, end, prey, post };
    this.aim(r, t); return r;
  }
}
