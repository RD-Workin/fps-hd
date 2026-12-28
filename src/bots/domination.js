// Domination: who goes to which zone, and what he does there. Every 0.4 s each team shares its living bots between the
// zones: a few keep the zones it holds, the others go for the best zone to take (or answer an attack). A bot keeps its zone
// as long as that zone still needs him. On the way he follows the streets of lanes.js, so the team does not walk in a single
// file. Fights themselves stay in bot.js. See docs/decisions/domination.md.
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const NEAR = 16;       // m outside the ring: from here on the bot plays the zone instead of travelling
const INSIDE = 3;      // bots standing in the ring to take a zone (more would not go faster)
const STICKY = 30;     // m: how much closer another zone must be for a bot to change
const RAID = 90;       // m: same, for a bot sent to the zone his team is after; or he would drop it for the zones he walks past
const FAR = 0.15;      // weight of the distance when a team picks its target: more, and nobody ever goes for the zone next to the enemy's start
const AROUND = 14;     // m outside a ring: a bot on its way to another zone rather goes round
const PACE = 0.45;     // s per metre (straight line) to reach a zone through the streets, fights on the way included
const PLAYER = 12;     // m outside the ring: the human player counts as one of those holding or taking the zone

export class ZonePlay {
  constructor(brain) { this.brain = brain; this.reset(); }
  reset() { this.aim = new Map(); this.job = new Map(); this.trips = new Map(); this.posts = new Map(); this.rings = new Map(); this.guards = new Map(); }

  assign(bots, team) {
    const { ctx, lanes, mgr } = this.brain, zones = ctx.game.zones || []; lanes.build();
    if (!zones.length || !lanes.zones.length || !bots.length) return;
    const seen = [...(mgr.intel[team] || [])].filter(([e, i]) => e.alive && ctx.time - i.t < 5).map(([, i]) => i.pos);
    const state = zones.map(z => ({ z, mine: z.owner === team, near: seen.filter(p => hd(p, z.center) < z.radius + 14),
      // everybody sees on the HUD that a zone is being taken: so do the bots
      attacked: z.owner === team && (z.contested || !!z.pull) }));
    this.share(bots, team, state);
    const groups = new Map(state.map(s => [s, []]));
    for (const b of bots) groups.get(state.find(s => s.z === this.job.get(b).zone)).push(b);
    for (const [s, list] of groups) {
      const there = [];
      for (const b of list) if (hd(b.position, s.z.center) < s.z.radius + NEAR) there.push(b); else this.travel(b, s.z, list);
      this.play(there, s);
    }
  }

  // number of bots per zone, then who
  share(bots, team, state) {
    const held = state.filter(s => s.mine).length, me = this.brain.ctx.player;
    for (const s of state) {
      s.d = bots.reduce((m, b) => m + hd(b.position, s.z.center), 0) / bots.length;
      s.w = s.mine ? (s.attacked ? 2.4 : s.near.length ? 1.6 : 1) : held >= 2 ? 1.5 : 2.2; // two zones win the match: the third is a bonus
    }
    // behind (the others hold more zones): most of the team goes for one of theirs, a small group keeps the other one busy
    const goals = state.filter(s => !s.mine);
    if (held < 2 && goals.some(s => s.z.owner)) { const main = this.target(goals, team); for (const s of goals) s.w = s === main ? 4 : 1.3; }
    // the player already deals with a zone
    if (me?.alive && me.team === team) for (const s of state) if (hd(me.position, s.z.center) < s.z.radius + PLAYER) s.w = Math.max(0.5, s.w - 0.4);
    const sum = state.reduce((n, s) => n + s.w, 0);
    for (const s of state) { const q = s.w / sum * bots.length; s.n = Math.floor(q); s.rest = q - s.n; }
    let left = bots.length - state.reduce((n, s) => n + s.n, 0);
    for (const s of [...state].sort((a, b) => b.rest - a.rest)) if (left-- > 0) s.n++;
    // closest pairs first; a bot counts as closer to the zone it already has
    const A = this.aim.get(team), after = A && this.brain.ctx.time < A.until ? A.zone : null, pairs = [];
    for (const b of bots) for (const s of state) {
      const j = this.job.get(b), kept = j && j.at === b.spawnedAt && j.zone === s.z;
      pairs.push({ b, s, d: hd(b.position, s.z.center) - (kept ? (s.z === after && !s.mine ? RAID : STICKY) : 0) });
    }
    pairs.sort((a, b) => a.d - b.d);
    const done = new Set();
    for (const { b, s } of pairs) {
      if (done.has(b) || s.n <= 0) continue;
      done.add(b); s.n--;
      const j = this.job.get(b);
      if (!j || j.zone !== s.z || j.at !== b.spawnedAt) { this.job.set(b, { zone: s.z, at: b.spawnedAt }); this.trips.delete(b); this.posts.delete(b); }
    }
  }

  // zone the team concentrates on, kept long enough to walk there and fight for it: close, nobody holding it yet or few enemies seen on it
  target(goals, team) {
    const t = this.brain.ctx.time, A = this.aim.get(team), kept = A && t < A.until && goals.find(s => s.z === A.zone);
    if (kept) return kept;
    const cost = new Map(goals.map(s => [s, s.d * FAR + s.near.length * 8 - (s.z.owner ? 0 : 20) + (A?.zone === s.z ? 25 : 0) + rand(0, 45)])); // not the same one again after a failure
    const best = goals.reduce((a, b) => (cost.get(b) < cost.get(a) ? b : a));
    this.aim.set(team, { zone: best.z, until: t + rand(20, 35) + best.d * PACE }); return best;
  }

  // street by street towards the zone, by a way few team-mates are already using
  travel(b, zone, mates) {
    const { ctx, lanes } = this.brain, t = ctx.time;
    let r = this.trips.get(b);
    if (r) {
      if (hd(b.position, r.p) < 3 || (r.i < r.way.length - 1 && lanes.zoneAt(b.position) === r.way[r.i + 1])) lanes.step(r, t);
      if (t > r.until && !(b.target && b.isVisible(b.target))) r = null; // held up: another way
    }
    if (!r || r.i >= r.way.length) {
      const load = new Uint8Array(lanes.zones.length);
      for (const o of mates) { const q = o !== b && this.trips.get(o); if (q) for (let i = q.i; i < q.way.length; i++) load[q.way[i]]++; }
      // round the other zones: whoever is sent to the far one would otherwise stop and fight in the middle of the map
      for (const o of ctx.game.zones) if (o !== zone) lanes.zones.forEach((q, k) => { if (hd(q, o.center) < o.radius + AROUND) load[k] += 3; });
      const from = lanes.zoneAt(b.position), way = lanes.route(from, lanes.zoneAt(zone.center), load, b);
      r = { way: way?.length ? way : [from], i: 0, end: { x: zone.center.x, z: zone.center.z } };
      lanes.aim(r, t); this.trips.set(b, r);
    }
    b.goal = { x: r.p.x, z: r.p.z, tol: 2, speed: 'run', huntRange: 18 };
  }

  // spots inside the ring, spread out, on ground one can walk to
  ring(z) {
    let R = this.rings.get(z.name); if (R) return R;
    const nav = this.brain.mgr.nav; R = [];
    for (let k = 0; k < 120 && R.length < 10; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * (z.radius - 1.2), x = z.center.x + Math.cos(a) * d, y = z.center.z + Math.sin(a) * d;
      if (nav.isWalkable(x, y) && Math.abs(this.brain.fy(x, y) - z.center.y) < 1.6 && R.every(p => hd(p, { x, z: y }) > 2)) R.push({ x, z: y });
    }
    if (!R.length) R.push({ x: z.center.x, z: z.center.z });
    this.rings.set(z.name, R); return R;
  }
  // own spot of a bot at the zone, the least used one of the list; kept until `until`
  post(b, kind, spots, hold) {
    const t = this.brain.ctx.time; let p = this.posts.get(b);
    if (p && p.kind === kind && t < p.until) return p.s;
    const used = new Set(); for (const [o, q] of this.posts) if (o !== b && o.alive) used.add(q.s);
    const free = spots.filter(s => !used.has(s) && s !== p?.s), from = free.length ? free : spots;
    p = { kind, s: from[Math.random() * from.length | 0], until: t + hold };
    this.posts.set(b, p); return p.s;
  }

  // where to keep a zone from: cover around it, and the map's firing posts that watch it
  guard(z) {
    const B = this.brain, base = B.guardAround(z.center, 'def'), posts = B.ctx.world?.nav?.posts; if (!posts) return base;
    let G = this.guards.get(z.name); if (G?.base === base) return G.list;
    G = { base, list: [...base, ...posts.filter(p => hd(p, z.center) > z.radius && hd(p, z.center) < z.radius + 14 && hd(p.look, z.center) < z.radius + 3)] };
    this.guards.set(z.name, G); return G.list;
  }

  play(list, s) {
    if (!list.length) return;
    const { z } = s, c = z.center, take = !s.mine || s.attacked, threat = s.near.length ? s.near.reduce((a, b) => (hd(b, c) < hd(a, c) ? b : a)) : null;
    const guard = this.guard(z);
    const away = p => { const dx = p.x - c.x, dz = p.z - c.z, L = Math.hypot(dx, dz) || 1; return { x: p.x + dx / L * 12, z: p.z + dz / L * 12 }; }; // watch the streets, not the flag
    // who stands in the ring: the closest, rather those with a short weapon; the marksmen cover, unless nobody else is there
    const to = b => hd(b.position, c) + (b.style?.inside || 0);
    list.sort((a, b) => to(a) - to(b)).forEach((b, i) => {
      this.trips.delete(b);
      if (take && i < INSIDE) { // the zone only turns with somebody in it
        const p = this.post(b, 'in', this.ring(z), 60), into = hd(b.position, p) < 1.2;
        b.goal = { x: p.x, z: p.z, tol: 1, speed: 'run', push: !into, look: threat || away(p), crouch: into && i % 2 === 0, anchor: c, huntRange: 4, noCover: true };
        return;
      }
      if (s.attacked && threat) { b.goal = { x: threat.x, z: threat.z, tol: 2, speed: 'run', anchor: c, huntRange: z.radius + 16 }; return; }
      // cover from around the zone, changing place now and then
      const p = this.post(b, 'guard', guard, rand(14, 26));
      b.goal = { x: p.x, z: p.z, tol: 1, speed: hd(b.position, p) < 10 ? 'tac' : 'run', look: threat || away(p), crouch: i % 2 === 0, anchor: c, huntRange: z.radius + 10 };
    });
  }
}
