// Escouade: who defends the team's relay, who goes for the enemy's, who fetches the parcels. Every 0.4 s each team shares its
// living bots: a few stay around the relay (more when it is attacked), one goes for each parcel,
// the others walk to an enemy relay by the streets of lanes.js, take a spot in sight of it under the range of the bullets and
// empty their weapon on it. A team that has lost its own relay attacks all together (allin). An enemy team without a relay is hunted down. Fights themselves stay in bot.js.
// See docs/decisions/escouade.md.
import { LETHALS } from '../gear/items.js';

const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const KEEP = 22;       // m: how much closer somebody else must be to take a job over
const NEAR = 22;       // m from the enemy relay: the bot looks for a firing spot instead of travelling
const HOME = 45;       // m from its relay: a bot that comes back when it is attacked
const EARLY = 14;      // s before the end of the installation: the attackers leave the centre
const FETCH = 60;      // m: farther than that a parcel is left to the others
const PACK = 9;        // m: a team that attacks together is around its point when most of it is that close
const NADE = [6, 20];  // m from the relay at which a bot throws what it has at it

// What was tuned by making teams of bots play each other: scripts/bots/escouade.cjs, `duel`
export const PLAY = {
  guards: 0.17,          // share of the team that stays home
  rally: 46,             // m from the enemy relay (less on a small map): attackers wait there for one another,
  group: 1, lag: 14,     // how many go in together, s after which one goes anyway
  focus: 0,              // 1: with several enemy relays standing, the whole team goes for the same one
  drive: 14,             // m: on its way, an attacker answers enemies farther than that without stopping, 0: it stops for all of them
  wary: 0,               // how much an attacker avoids the streets where team-mates have just been killed (one death = that many bots on that street)
  dash: 1,               // 1: sprint while nobody is around
  zeal: 0.6,             // share of the attackers who shoot at the relay before the enemies around it
  save: 1,               // 1: the attackers keep their explosives for the relay
  smoke: 0,              // 1: smoke on the relay's defenders when the group goes in
  wave: 0,               // those who come back wait at home for this many others,
  waveLag: 8,            // s at most
  allin: 1,              // 1: its own relay is down, nobody comes back any more: the whole team goes for one enemy relay, side by side
  gather: 20, pace: 9,   //    s at most to get together, then to wait for the last ones at each point of the way
  forward: 0.6,          //    where it gets together: 0 in the middle of its members, 1 as far forward as that
  lead: 0,               // guards sent to attack when the enemy's relay is this much weaker than theirs (share of its health), 0: never
};

export class RelayPlay {
  constructor(brain) { this.brain = brain; this.plays = {}; this.reset(); }
  play(team) { return this.plays[team] || PLAY; }
  // explosives of an attacker: for the relay, not for the soldiers around it
  saves(b) { return this.play(b.team).save > 0 && this.job.get(b)?.what === 'attack' && !!this.job.get(b).goal?.alive; }
  reset() { this.job = new Map(); this.trips = new Map(); this.posts = new Map(); this.spots = new Map(); this.wars = new Map(); this.last = new Map(); this.falls = []; this.packs = new Map(); }

  assign(all) {
    const { ctx, lanes, mgr } = this.brain, g = ctx.game; lanes.build();
    if (!g.relays?.length || !lanes.zones.length) return;
    const hunters = [], t = ctx.time; // where bots have just been killed
    for (const b of this.last.keys()) if (!b.alive) { this.falls.push({ team: b.team, k: this.last.get(b), t }); this.last.delete(b); }
    for (const b of all) this.last.set(b, lanes.zoneAt(b.position));
    this.falls = this.falls.filter(f => t - f.t < 45);
    for (const r of g.relays) {
      const bots = all.filter(b => b.team === r.team); if (!bots.length) continue;
      const enemies = g.relays.filter(o => o !== r && o.alive), seen = [...(mgr.intel[r.team] || [])].filter(([e, i]) => e.alive && ctx.time - i.t < 4).map(([, i]) => i.pos);
      if (!r.alive && enemies.length && bots.length > 1 && this.play(r.team).allin) { this.allin(bots, r, enemies); continue; }
      this.packs.delete(r.team); this.share(bots, r, enemies, seen);
      for (const b of bots) {
        const j = this.job.get(b).what;
        if (j === 'fetch' && this.fetch(b)) continue;
        if (j === 'guard') this.guard(b, r, seen);
        else if (g.setupLeft > EARLY) this.wait(b, bots); // the relays cannot be hurt yet: hold the centre, where the first parcel falls
        else if (enemies.length) this.attack(b, this.target(b, enemies), bots);
        else hunters.push(b);
      }
    }
    if (hunters.length) lanes.assign(hunters);
  }

  // jobs: 'guard' | 'fetch' | 'attack', kept as long as nobody else is clearly better placed
  share(bots, r, enemies, seen) {
    const { ctx } = this.brain, g = ctx.game, t = ctx.time, P = this.play(r.team), now = b => { const j = this.job.get(b); return j && j.at === b.spawnedAt ? j.what : null; };
    const set = (b, what, parcel = null) => { const j = this.job.get(b); if (!j || j.at !== b.spawnedAt || j.what !== what || j.parcel !== parcel) { this.job.set(b, { what, parcel, at: b.spawnedAt }); this.trips.delete(b); this.posts.delete(b); } };
    const free = new Set(bots), pick = (n, score, what, parcel) => { for (const b of [...free].sort((x, y) => score(x) - score(y)).slice(0, n)) { free.delete(b); set(b, what, parcel); } };
    if (r.alive) {
      const near = seen.filter(p => hd(p, r.position) < 26).length, hit = t - r.hitAt < 7;
      let n = Math.max(1, Math.round(bots.length * P.guards)); if (!enemies.length) n = Math.max(1, Math.round(n / 2));
      if (P.lead && enemies.some(e => e.hp / e.max < r.hp / r.max - P.lead)) n = 1; // about to win the race
      if (hit || near) { const back = bots.filter(b => hd(b.position, r.position) < HOME).length; n = Math.min(bots.length, Math.max(n, Math.min(back, hit ? near + 3 : near + 2))); }
      pick(n, b => hd(b.position, r.position) - (now(b) === 'guard' ? KEEP : 0) + (b.style?.home || 0), 'guard');
    }
    // one bot per parcel; not the player's, when he is already on it
    const me = ctx.player, wanted = g.parcels.filter(c => (c.here || c.left < 9) && !(me?.alive && me.team === r.team && hd(me.position, c.position) < 14));
    for (const c of wanted) {
      const list = [...free].filter(b => hd(b.position, c.position) < FETCH); if (!list.length || free.size < 2) continue;
      const b = list.reduce((x, y) => { const s = q => hd(q.position, c.position) - (this.job.get(q)?.parcel === c ? KEEP : 0); return s(y) < s(x) ? y : x; });
      free.delete(b); set(b, 'fetch', c);
    }
    for (const b of free) set(b, 'attack');
  }
  // ---------------------------------------------------------------- the last attack: one relay, one way, everybody together
  // They get together around the one in the middle, then go from zone to zone; the point moves on once most of them are there, so that
  // the first ones wait for the last and a fight on the way is fought by all. In front of the relay each takes a firing spot, as usual.
  allin(bots, own, enemies) {
    const { ctx, lanes } = this.brain, t = ctx.time, P = this.play(own.team); let q = this.packs.get(own.team);
    const far = p => bots.reduce((s, b) => s + hd(b.position, p), 0) / bots.length;
    if (!q || !q.r.alive) { // which one: close to the team, already damaged, few defenders left. Kept until it falls
      const cost = r => far(r.position) + 80 * r.hp / r.max + 8 * ctx.game.inPlay(r.team);
      const r = enemies.reduce((x, y) => (cost(y) < cost(x) ? y : x)), meet = b => far(b.position) + P.forward * hd(b.position, r.position), mid = bots.reduce((x, y) => (meet(y) < meet(x) ? y : x)); // not far back: those already in front do not walk home
      this.packs.set(own.team, q = { r, p: { x: mid.position.x, z: mid.position.z, y: mid.position.y }, way: null, i: 0, until: t + P.gather, in: false });
    }
    const r = q.r, there = bots.filter(b => hd(b.position, q.p) < PACK).length, need = Math.ceil(bots.length * 0.7);
    if (!q.in && (there >= need || t > q.until)) {
      const from = lanes.zoneAt(q.p); if (!q.way) q.way = lanes.route(from, lanes.zoneAt(r.position), this.danger(own.team)) || []; else q.i++;
      while (q.i < q.way.length && hd(lanes.zones[q.way[q.i]], q.p) < 6) q.i++;
      const z = lanes.zones[q.way[q.i]];
      if (!z || hd(z, r.position) < NEAR || hd(q.p, r.position) < NEAR + 4) q.in = true; else { q.p = { x: z.x, z: z.z, y: z.y }; q.until = t + P.pace + hd(z, bots[0].position) / 8; }
    }
    for (const b of bots) {
      const j = this.job.get(b); if (j?.what !== 'attack' || j.at !== b.spawnedAt || j.pack !== q) { this.job.set(b, { what: 'attack', at: b.spawnedAt, parcel: null, goal: r, gone: true, pack: q }); this.trips.delete(b); this.posts.delete(b); }
      if (q.in || hd(b.position, r.position) < NEAR) { this.attack(b, r, bots); continue; }
      const d = hd(b.position, q.p); if (d > 30) { this.travel(b, q.p, bots, 10); continue; } // comes from far: by the streets
      const m = this.job.get(b); this.trips.delete(b); if (m.of !== q.p) { m.of = q.p; m.s = this.brain.mgr.nav.randomPointNear(q.p.x, q.p.z, 4, Math.random, 1, 24, q.p.y) || q.p; }
      b.goal = { x: m.s.x, z: m.s.z, y: q.p.y, tol: 1.2, speed: 'run', look: r.aim, anchor: q.p, huntRange: 14 };
    }
  }
  // streets where the team has just lost somebody
  danger(team) { const load = new Float32Array(this.brain.lanes.zones.length); for (const f of this.falls) if (f.team === team) load[f.k] += 2; return load; }

  target(b, enemies) { // the weakest of the close ones; with a single one left, that one
    if (this.play(b.team).focus && enemies.length > 1) return (this.job.get(b).goal = this.aimed(b.team, enemies));
    const j = this.job.get(b); if (j.goal?.alive && enemies.includes(j.goal)) return j.goal;
    return (j.goal = enemies.reduce((x, y) => { const s = r => hd(r.position, b.position) + 60 * r.hp / r.max; return s(y) < s(x) ? y : x; }));
  }

  // the relay the team agreed on, for a while: the closest to its own, the weaker the better, and rather one nobody else is after
  aimed(team, enemies) {
    const { ctx } = this.brain, t = ctx.time; let q = this.wars.get(team); if (q && enemies.includes(q.r) && t < q.until) return q.r;
    const own = ctx.game.relayOf(team).position, cost = r => hd(r.position, own) + 80 * r.hp / r.max + Math.random() * 25 - (q?.r === r ? 30 : 0);
    const r = enemies.map(r => [cost(r), r]).reduce((x, y) => (y[0] < x[0] ? y : x))[1]; this.wars.set(team, { r, until: t + 90 }); return r;
  }

  // street by street, by a way few team-mates are already using (same as Domination)
  travel(b, to, mates, huntRange = 16) {
    const { ctx, lanes } = this.brain, t = ctx.time; let r = this.trips.get(b);
    if (r && r.end !== to) r = null;
    if (r) {
      if (hd(b.position, r.p) < 3 || (r.i < r.way.length - 1 && lanes.zoneAt(b.position) === r.way[r.i + 1])) lanes.step(r, t);
      if (t > r.until && !(b.target && b.isVisible(b.target))) r = null; // held up: another way
    }
    if (!r || r.i >= r.way.length) {
      const load = new Float32Array(lanes.zones.length), P = this.play(b.team); if (P.wary) for (const f of this.falls) if (f.team === b.team) load[f.k] += P.wary;
      for (const o of mates) { const q = o !== b && this.trips.get(o); if (q) for (let i = q.i; i < q.way.length; i++) load[q.way[i]]++; }
      const from = lanes.zoneAt(b.position), way = lanes.route(from, lanes.zoneAt(to), load, b);
      r = { way: way?.length ? way : [from], i: 0, end: to }; lanes.aim(r, t); this.trips.set(b, r);
    }
    b.goal = { x: r.p.x, z: r.p.z, y: r.p.y, tol: 2, speed: this.play(b.team).dash ? 'sprint' : 'run', huntRange, spread: true, push: this.drives(b) };
  }

  drives(b) { const m = this.play(b.team).drive; return m > 0 && this.job.get(b)?.what === 'attack' && !!b.target && b.health > 35 && hd(b.target.position, b.position) > m; }

  // spots from which a standing soldier hits the relay, inside the range of the bullets, spread out
  firing(r) {
    let S = this.spots.get(r); if (S) return S;
    const { mgr, ctx } = this.brain, nav = mgr.nav, V = ctx.THREE.Vector3, eye = new V(), dir = new V(), c = r.collider.box.getCenter(new V()), R = ctx.game.rules.RANGE - 1.5; S = [];
    for (let k = 0; k < 260 && S.length < 18; k++) {
      const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * (R - 3), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      if (!nav.isWalkable(x, z) || nav.clearance(x, z) < 2 || S.some(p => hd(p, { x, z }) < 2.2)) continue;
      eye.set(x, this.brain.fy(x, z) + 1.55, z); if (Math.abs(eye.y - 1.55 - r.position.y) > 2.5) continue;
      dir.subVectors(c, eye); const L = dir.length(), w = ctx.physics.raycast(eye, dir.divideScalar(L), L); if (w?.collider === r.collider) S.push({ x, z });
    }
    if (!S.length) S.push({ x: c.x, z: c.z }); this.spots.set(r, S); return S;
  }
  // own spot of a bot, the closest free one; another one after a while, so it does not stay in the same line of fire
  post(b, key, list, hold, close = true) {
    const t = this.brain.ctx.time; let p = this.posts.get(b); if (p && p.key === key && t < p.until) return p.s;
    const used = new Set(); for (const [o, q] of this.posts) if (o !== b && o.alive) used.add(q.s);
    const open = list.filter(s => !used.has(s) && s !== p?.s), from = open.length ? open : list;
    const s = close && !p ? from.reduce((x, y) => (hd(y, b.position) < hd(x, b.position) ? y : x)) : from[Math.random() * from.length | 0];
    this.posts.set(b, { key, s, until: t + hold }); return s;
  }

  attack(b, r, mates) {
    const { ctx } = this.brain, d = hd(b.position, r.position);
    if (d > NEAR && this.wave(b, r, d, mates)) return;
    if (d > NEAR) { if (!this.rally(b, r, d, mates)) this.travel(b, r.position, mates); return; }
    this.trips.delete(b);
    const p = this.post(b, r, this.firing(r), rand(9, 16)), G = ctx.grenades, inv = G?.inventory(b);
    if (inv && !b.throwPlan && (!b.target || this.play(b.team).save) && d > NADE[0] && d < NADE[1] && ctx.time - b.lastThrowT > 3) { const k = LETHALS.find(x => inv[x] > 0 && (x === 'frag' || x === 'sticky')); if (k && ctx.game.setupLeft < 2) b.requestThrow(k, r.position); }
    b.goal = { x: p.x, z: p.z, tol: 0.8, speed: 'run', look: r.aim, shoot: r, zeal: (this.job.get(b).zeal ??= Math.random() < this.play(b.team).zeal), push: d > ctx.game.rules.RANGE - 1, anchor: r.position, huntRange: 9, exact: true };
  }

  // just back in the game: leaves with the others who are back too. True while waiting.
  wave(b, r, d, mates) {
    const P = this.play(b.team), { ctx } = this.brain, j = this.job.get(b), own = ctx.game.relayOf(b.team), t = ctx.time;
    if (!P.wave || j.off || !own?.alive || ctx.game.setupLeft > 0) return false;
    if (hd(b.position, own.position) > 32 || t - b.spawnedAt > P.waveLag) { j.off = true; return false; }
    const here = mates.filter(o => { const k = this.job.get(o); return k?.what === 'attack' && !k.off && hd(o.position, own.position) < 34; });
    if (here.length >= P.wave) { for (const o of here) this.job.get(o).off = true; return false; }
    const s = this.post(b, 'home', this.brain.guardAround(own.position, 'def'), 20, false); b.goal = { x: s.x, z: s.z, tol: 1.5, speed: 'run', anchor: s, huntRange: 16 }; return true;
  }

  // alone in front of a base one dies for nothing: wait out of sight of it until the others are there. True while waiting.
  rally(b, r, d, mates) {
    const { ctx, mgr } = this.brain, t = ctx.time, P = this.play(b.team), j = this.job.get(b), own = ctx.game.relayOf(b.team), far = Math.min(P.rally, hd(own.position, r.position) * 0.55);
    if (j.gone || d > far) return false;
    const pack = mates.filter(o => { const k = this.job.get(o); return k?.what === 'attack' && k.goal === r && hd(o.position, r.position) < far + 6; }), all = mates.filter(o => this.job.get(o)?.what === 'attack').length;
    j.since ??= t;
    if (pack.length >= Math.min(P.group, all) || t - j.since > P.lag) {
      for (const o of pack) this.job.get(o).gone = true;
      const s = P.smoke && pack.find(o => ctx.grenades?.inventory(o).smoke && !o.throwPlan && !o.target); if (s) s.requestThrow('smoke', { x: r.position.x + (s.position.x - r.position.x) * 0.3, y: r.position.y, z: r.position.z + (s.position.z - r.position.z) * 0.3 });
      return false;
    }
    j.hold ||= mgr.nav.randomPointNear(b.position.x, b.position.z, 5, Math.random, 1) || { x: b.position.x, z: b.position.z };
    b.goal = { x: j.hold.x, z: j.hold.z, tol: 1, speed: 'tac', look: r.aim, crouch: true, anchor: j.hold, huntRange: 14 }; return true;
  }

  guard(b, r, seen) {
    const c = r.position, near = seen.filter(p => hd(p, c) < 30), threat = near.length ? near.reduce((x, y) => (hd(y, c) < hd(x, c) ? y : x)) : null;
    if (hd(b.position, c) > 30) { this.travel(b, c, [], 14); return; }
    this.trips.delete(b);
    if (threat && this.brain.ctx.time - r.hitAt < 5) { b.goal = { x: threat.x, z: threat.z, tol: 2, speed: 'run', anchor: c, huntRange: 24 }; return; } // somebody is shooting at it: get him
    const p = this.post(b, 'home', this.brain.guardAround(c, 'def'), rand(12, 24), false), dx = p.x - c.x, dz = p.z - c.z, L = Math.hypot(dx, dz) || 1;
    b.goal = { x: p.x, z: p.z, tol: 1, speed: hd(b.position, p) < 10 ? 'tac' : 'run', look: threat || { x: p.x + dx / L * 12, z: p.z + dz / L * 12 }, crouch: (b.id?.charCodeAt?.(0) ?? 0) % 2 === 0, anchor: c, huntRange: 22 };
  }

  fetch(b) {
    const c = this.job.get(b).parcel; if (!this.brain.ctx.game.parcels.includes(c)) return false;
    const p = c.position, d = hd(b.position, p); if (d > 26) { this.travel(b, p, [], 12); return true; }
    this.trips.delete(b);
    if (c.here) b.goal = { x: p.x, z: p.z, y: p.y, tol: 1.1, speed: 'run', use: true, kind: 'parcel', anchor: p, huntRange: 8, push: d > 6, exact: true };
    else { const s = this.post(b, c, this.brain.guardAround(p, 'atk'), 20); b.goal = { x: s.x, z: s.z, tol: 1, speed: 'run', look: p, crouch: true, anchor: p, huntRange: 14 }; }
    return true;
  }
  wait(b, mates) {
    const places = this.brain.ctx.world.escouade.centre, j = this.job.get(b), p = (j.place ||= places[Math.random() * places.length | 0]);
    if (hd(b.position, p) > 16) { this.travel(b, p, mates); return; }
    const s = this.post(b, p, this.brain.guardAround(p, 'atk'), rand(8, 14)); b.goal = { x: s.x, z: s.z, tol: 1, speed: 'tac', look: { x: 2 * s.x - p.x, z: 2 * s.z - p.z }, anchor: p, huntRange: 16 };
  }
}
