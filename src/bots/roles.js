// Recherche & Destruction: who stands where, and who avenges whom (docs/decisions/bots.md).
//
// Positions (`setup`, `place`): a side that holds a site used to stand on it, 3 m apart. Here a site gets up to 14 posts, some on it,
// some on the streets that lead to it, each one watching a way in, chosen so that two posts watch the same place from
// different angles (crossfire) and none is within GAP m of another. One bot per post, kept until the bot dies or leaves.
//   'hold' = defenders before the plant, facing the attackers' streets · 'post' = attackers taking the site, then guarding the bomb
// Trades (`onKill`): when a team-mate falls, the one or two closest bots go for the killer at once, before he can move on.
import { misfit, streetOpen } from './style.js';
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const GAP = 8.5; // m between two posts of a site (x reach on a small map, see gap())
const RINGS = ['in', 'in', 'out', 'in', 'out', 'out', 'out', 'in', 'out', 'out', 'out', 'in', 'out', 'out']; // which kind each post is, in the order they are filled
const TRADE = { ATK: 20, DEF: 14 }; // m from the fallen team-mate; a defender does not leave its post from farther away

export class Roles {
  constructor(brain) { this.brain = brain; this.pool = new Map(); this.reset(); }
  reset() { this.streets = null; this.sets = new Map(); this.taken = new Map(); }

  // the candidates of a site, scored once per map and per starting side (~10 ms); each round draws its own posts from them
  candidates(site, side) {
    const B = this.brain, nav = B.mgr.nav, from = B.spawnCenter(side === 'hold' ? 'ATK' : 'DEF');
    if (this.nav !== nav) { this.nav = nav; this.pool.clear(); }
    const key = side + site.name + Math.round(from.x / 20) + ',' + Math.round(from.z / 20); if (this.pool.has(key)) return this.pool.get(key);
    const reach = B.ctx.world?.nav?.reach ?? 1, phys = B.ctx.physics, V = B.ctx.THREE.Vector3, c = site.center, ways = [];
    for (const r of B.autoRoutes(from, site)) { // points of every street that comes in, 9 to 32 m before the site
      let acc = 0, next = site.radius + 4; const pts = [...r].reverse().map(([x, z]) => ({ x, z }));
      for (let i = 1; i < pts.length && acc < 32 * reach + site.radius; i++) {
        const L = hd(pts[i], pts[i - 1]);
        for (; next <= acc + L; next += 10 * Math.max(0.7, reach)) { const k = (next - acc) / L, p = nav.snap(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * k, pts[i - 1].z + (pts[i].z - pts[i - 1].z) * k); if (p && ways.every(w => hd(w, p) > 4)) ways.push(p); }
        acc += L;
      }
    }
    const eye = (p, h) => new V(p.x, B.fy(p.x, p.z) + h, p.z), at = ways.map(w => eye(w, 1.3)), centre = eye(c, 1), hand = side === 'hold' ? B.ctx.world?.nav?.holds?.[site.name] || [] : [], out = [];
    const R = site.radius + 24 * Math.max(0.7, reach);
    for (let k = 0; k < 150 + hand.length; k++) {
      const h = hand[k - 150], p = h ? { x: h.x, z: h.z } : nav.randomPointNear(c.x, c.z, k < 60 ? site.radius + 5 : R, Math.random, 1); if (!p) continue;
      const e = eye(p, 1.5), d = hd(p, c), sees = [];
      ways.forEach((w, i) => { const q = hd(w, p); if (q > 5 && q < 40 * reach + 5 && phys.lineOfSight(e, at[i])) sees.push(i); });
      if (!sees.length) continue;
      const kind = d < site.radius + 6 ? 'in' : 'out', bomb = phys.lineOfSight(e, centre), far = i => Math.abs(hd(ways[i], p) - 18 * reach);
      const look = sees.reduce((a, b) => (far(b) < far(a) ? b : a)), long = sees.reduce((a, b) => (hd(ways[b], p) > hd(ways[a], p) ? b : a));
      out.push({ x: p.x, z: p.z, kind, look: { x: ways[look].x, z: ways[look].z }, far: { x: ways[long].x, z: ways[long].z }, way: look, score: (nav.clearance(p.x, p.z) <= 3 ? 1.5 : 0) + Math.min(3, sees.length) * 0.5 + (bomb ? 0.8 : 0) + (h ? 1.5 : 0) });
    }
    out.ways = ways; this.pool.set(key, out); return out;
  }

  get gap() { return GAP * Math.max(0.75, this.brain.ctx.world?.nav?.reach ?? 1); }
  setup(site, side) {
    const key = side + site.name; if (this.sets.has(key)) return this.sets.get(key);
    const all = this.candidates(site, side).map(p => ({ ...p, luck: Math.random() * 1.2 })), out = [];
    for (const gap of [this.gap, this.gap * 0.6]) { // tight place: closer posts rather than none
      if (out.length >= 10) break;
      for (const kind of RINGS.slice(out.length)) {
        let best = null, bs = -Infinity;
        for (const p of all) {
          let v = p.score + p.luck - (p.kind === kind ? 0 : 4), ok = true;
          for (const o of out) {
            if (hd(o, p) < gap) { ok = false; break; }
            if (o.way !== p.way) continue;
            const a = Math.abs(Math.atan2(o.x - p.look.x, o.z - p.look.z) - Math.atan2(p.x - p.look.x, p.z - p.look.z)), ang = Math.min(a, 2 * Math.PI - a);
            v += ang > 0.7 ? 0.8 : -1.2; // another angle on the same place: good; the same line: useless
          }
          if (ok && v > bs) { bs = v; best = p; }
        }
        if (!best) break;
        out.push(best);
      }
    }
    this.sets.set(key, out); return out;
  }
  // freeze time: one site per brain tick, so the go does not pay them all
  warm() {
    for (const side of ['hold', 'post']) for (const s of this.brain.sites()) if (!this.sets.has(side + s.name)) { this.setup(s, side); return; }
  }

  // one post per bot: Map(bot -> post). The first posts (on the site) are always filled first.
  place(bots, site, side) {
    const posts = this.setup(site, side), key = side + site.name; let T = this.taken.get(key); if (!T) this.taken.set(key, T = new Map());
    const here = new Set(bots); for (const b of T.keys()) if (!here.has(b) || !b.alive) T.delete(b);
    const used = new Set(T.values()), n = Math.min(posts.length, bots.length);
    const reach = this.brain.ctx.world?.nav?.reach ?? 1;
    for (let i = 0; i < n; i++) {
      if (used.has(posts[i])) continue;
      let who = null, bd = Infinity; // the closest bot without a post; none left: one that holds a less important one and is not fighting
      for (const b of bots) if (!T.has(b)) { const d = hd(b.position, posts[i]) + misfit(b, posts[i], reach); if (d < bd) { bd = d; who = b; } }
      if (!who && i < 2) for (const b of bots) if (posts.indexOf(T.get(b)) >= Math.max(2, n) && !(b.target && b.isVisible(b.target))) { const d = hd(b.position, posts[i]); if (d < bd) { bd = d; who = b; } }
      if (who) { T.set(who, posts[i]); used.add(posts[i]); }
    }
    return T;
  }

  // start of the round: the defenders of a site leave by up to three streets instead of running there in one pack. Next point
  // of this bot's street, or null once it is close (or if it did not leave from the base).
  street(b, i, site) {
    const M = this.streets ||= new Map(); let r = M.get(b);
    if (!r || r.site !== site) {
      const from = this.brain.spawnCenter('DEF'), len = w => w.reduce((a, q, k) => a + (k ? Math.hypot(q[0] - w[k - 1][0], q[1] - w[k - 1][1]) : 0), 0);
      const all = this.brain.autoRoutes(from, site).map(way => ({ way, L: len(way) })), min = Math.min(...all.map(w => w.L)), ok = all.filter(w => w.L < min * 1.3 + 8); // no long detour
      const like = b.style?.open; if (like) for (const w of ok) w.open = like * streetOpen(this.brain.mgr.nav, w.way); // the narrow one, or the long one
      const mine = like ? ok.reduce((a, w) => (w.open < a.open ? w : a)) : ok[i % ok.length];
      M.set(b, r = { site, i: 0, way: ok.length > 1 && hd(b.position, from) < 25 ? mine.way : null });
    }
    if (!r.way) return null;
    while (r.i < r.way.length && hd(b.position, { x: r.way[r.i][0], z: r.way[r.i][1] }) < 4) r.i++;
    if (r.i >= r.way.length || hd({ x: r.way[r.i][0], z: r.way[r.i][1] }, site.center) < site.radius + 14 || hd(b.position, site.center) < site.radius + 18) { r.way = null; return null; }
    return { x: r.way[r.i][0], z: r.way[r.i][1] };
  }

  // retake: up to `n` places to gather, 14 to 26 m from the bomb, each on another street of the defenders (>= 14 m apart), the closest to them first
  gathers(site, bomb, from, n) {
    const reach = this.brain.ctx.world?.nav?.reach ?? 1, out = [];
    const ways = this.candidates(site, 'post').ways.filter(w => { const d = hd(w, bomb); return d > 14 * Math.max(0.7, reach) && d < 26; }).sort((a, b) => hd(a, from) - hd(b, from));
    for (const w of ways) { if (out.length >= n) break; if (hd(w, from) < 70 && out.every(o => hd(o, w) >= 14)) out.push(w); }
    return out;
  }

  onKill(killer, victim) {
    const { ctx, mgr } = this.brain, t = ctx.time; if (!killer?.alive || !victim || killer.team === victim.team || !killer.position) return;
    const P = victim.position, K = killer.position, R = TRADE[victim.team] ?? 14; if (hd(P, K) > 45) return;
    const near = mgr.list.filter(b => b.alive && b !== victim && b.team === victim.team && !b.hasBomb && !b.using && b.health > 30 && !b.goal?.use && !b.goal?.noHunt && !(b.target && b.isVisible(b.target)) && Math.abs(b.position.y - P.y) < 2 && hd(b.position, P) < R)
      .sort((a, b) => hd(a.position, P) - hd(b.position, P));
    let n = 0;
    for (const b of near) {
      if (n >= 2) break;
      if (Math.random() > (b.skill.trade ?? 1)) continue;
      n++; b.trade = { who: killer, x: K.x, y: K.y, z: K.z, until: t + 4 }; b.lastKnown = K.clone(); b.lastKnownT = b.alertT = t;
    }
  }
}
