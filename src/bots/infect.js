// Infecté (game/infected.js): what the bots of each side do. See docs/decisions/infected.md.
// - Infected: always know where every survivor is. Each one hunts the closest, less so when others are already on him, sprints,
//   puts his beacon near them, throws his knife from a distance or at somebody out of reach, and goes back for it.
// - Survivors: two or three groups at as many places, back to back, moving every minute or so; the first one stays with the
//   player. Whoever is near a team-mate in trouble turns to his attacker, and comes over if he cannot see him.
// Goals every 0.4 s (brain.js); the blow itself and the chase are in Bot.melee().
import { openGround } from '../game/quietSpawns.js';

const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), rand = (a, b) => a + Math.random() * (b - a);
const CROWD = 7;          // m added to the distance of a survivor per infected already on him
const STICK = 6;          // m: the prey changes only for one that much closer
const BEACON = [10, 26];  // m from the prey: where the beacon goes, out of his sight
const BEACON_FAR = 42;    // m: a beacon farther than that from every survivor is worth moving
const THROW = [5, 22];    // m
const HOLD = [40, 75];    // s before a group of survivors moves
const placesFor = n => (n >= 8 ? 3 : n >= 4 ? 2 : 1); // groups, each at its own place
const HELP = 22, CLOSE = 9; // m: a team-mate that close is helped; an infected that close to him makes the others come over
const WITH_PLAYER = 12;   // m: the player's group follows beyond this

export class Infection {
  constructor(brain) { this.brain = brain; this.reset(); }
  reset() { this.groups = []; this.ground = null; }
  get ctx() { return this.brain.ctx; }

  assign(bots) {
    const actors = this.ctx.actors.filter(a => a.alive), prey = actors.filter(a => a.team === 'ATK');
    this.hunt(bots.filter(b => b.team === 'DEF'), prey);
    this.hold(bots.filter(b => b.team === 'ATK'), actors.filter(a => a.team === 'DEF'));
  }

  // ------------------------------------------------------------ infected
  hunt(list, prey) {
    const { ctx } = this, G = ctx.grenades, t = ctx.time, load = new Map(); if (!prey.length) return;
    for (const b of list) {
      let best = null, bs = Infinity;
      for (const p of prey) { const s = hd(p.position, b.position) + Math.abs(p.position.y - b.position.y) * 2 + (load.get(p) || 0) * CROWD - (p === b.prey ? STICK : 0); if (s < bs) { bs = s; best = p; } }
      b.prey = best; load.set(best, (load.get(best) || 0) + 1);
      const p = best.position, d = hd(p, b.position), eye = b.getEyePosition(), chest = p.clone(); chest.y += (best.height || 1.8) * 0.65;
      b.goal = { x: p.x, z: p.z, y: p.y, tol: b.melee ? 0.4 : 2, speed: 'sprint', huntRange: 200, noCover: true };
      if (!b.melee) continue;
      const it = G.inventory(b), sees = d < 40 && ctx.physics.lineOfSight(eye, chest), old = ctx.beacons.of(b);
      if (it.beacon && !sees && d > BEACON[0] && d < BEACON[1] && b.onGround && (!old || Math.min(...prey.map(q => hd(q.position, old.pos))) > BEACON_FAR) && Math.random() < 0.35) G.putBeacon(b);
      // not reachable on foot (on a crate, a ledge…): he stays below him without getting closer
      const above = Math.abs(p.y - b.position.y) > 1.3 && d < 6; b.stalled = above ? (b.stalled || 0) + 0.4 : 0;
      if (it.knife && sees && t > (b.knifeAt || 0) && (d > THROW[0] && d < THROW[1] || b.stalled > 0.8) && Math.random() < (b.stalled > 0.8 ? 0.9 : 0.08)) this.throwKnife(b, best, chest, d);
      // empty-handed: back to a knife lying close by, unless somebody is at hand
      if (!it.knife && d > 9) { let k = null, kd = 7; for (const q of G.knives) { const e = hd(q.pos, b.position); if (e < kd && Math.abs(q.pos.y - b.position.y) < 1.8) { kd = e; k = q; } } if (k) b.goal = { x: k.pos.x, z: k.pos.z, y: b.position.y, tol: 0.3, speed: 'sprint' }; }
    }
  }
  throwKnife(b, who, at, d) {
    const G = this.ctx.grenades, T = d / 25, v = who.velocity, e = d * 0.055 / Math.max(0.5, b.skill.accuracy); // leads him, with an error that grows with the distance
    at.x += (v?.x || 0) * T * rand(0.6, 1.1) + rand(-e, e); at.z += (v?.z || 0) * T * rand(0.6, 1.1) + rand(-e, e); at.y += rand(-e, e) * 0.5;
    const s = G.solveThrow(b, 'knife', at); if (!s) return;
    b.knifeAt = this.ctx.time + rand(2, 4); if (G.throwFrom(b, 'knife', s.vel)) { b.fired = b.swung = true; b.aimYaw = s.yaw; }
  }

  // ------------------------------------------------------------ survivors
  hold(list, enemies) {
    const { ctx } = this, nav = this.brain.mgr.nav, t = ctx.time, pl = ctx.player;
    this.ground ||= openGround(ctx).filter(c => nav.clearance(c.x, c.z) >= 3); if (!this.ground.length) return;
    for (const g of this.groups) g.members = g.members.filter(b => b.alive && b.team === 'ATK');
    this.groups = this.groups.filter(g => g.members.length);
    const placed = new Set(this.groups.flatMap(g => g.members)), mate = pl?.alive && pl.team === 'ATK';
    const free = list.filter(b => !placed.has(b)).sort((a, b) => (mate ? hd(a.position, pl.position) - hd(b.position, pl.position) : 0));
    // no more groups than places: the smallest one joins the closest, nobody holds out alone
    const size = g => g.members.length, most = placesFor(list.length + (mate ? 1 : 0));
    while (this.groups.length > most || (this.groups.length > 1 && this.groups.some((g, i) => size(g) < 2 && !(mate && i === 0)))) {
      const g = this.groups.reduce((a, b) => (size(b) < size(a) ? b : a)), at = g.members[0].position; this.groups.splice(this.groups.indexOf(g), 1);
      this.groups.reduce((a, b) => (hd(b.members[0].position, at) < hd(a.members[0].position, at) ? b : a)).members.push(...g.members);
    }
    // everybody starts scattered: each group is made of people who are already close to each other
    for (let n = Math.max(1, most - this.groups.length); n > 0 && free.length; n--) {
      const at = free[0].position, k = Math.ceil(free.length / n); free.sort((a, b) => hd(a.position, at) - hd(b.position, at));
      this.groups.push({ members: free.splice(0, k), at: null, until: 0, posts: new Map() });
    }
    this.groups = this.groups.filter(g => g.members.length);
    this.groups.forEach((g, i) => {
      const withPlayer = mate && i === 0, c = g.members[0].position;
      if (withPlayer) { if (!g.at || hd(g.at, pl.position) > WITH_PLAYER) { g.at = { x: pl.position.x, z: pl.position.z }; g.posts.clear(); } }
      else if (!g.at || t > g.until) { g.at = this.position(c, enemies); g.until = t + rand(...HOLD); g.posts.clear(); }
      g.members.forEach((b, k) => {
        let p = g.posts.get(b);
        if (!p) { const q = nav.randomPointNear(g.at.x, g.at.z, 3 + g.members.length * 0.3, Math.random, 1) || g.at, a = (k / g.members.length) * Math.PI * 2 + g.at.x; g.posts.set(b, p = { x: q.x, z: q.z, look: { x: q.x + Math.cos(a) * 14, z: q.z + Math.sin(a) * 14 } }); }
        b.goal = { x: p.x, z: p.z, tol: 0.8, speed: 'run', look: p.look, anchor: p, huntRange: 6, noCover: true };
      });
    });
    this.help(list, enemies, mate ? [...list, pl] : list);
  }
  // team-mates close by look after each other, whatever their group (the player is one of them)
  help(list, enemies, all) {
    const { ctx } = this, t = ctx.time, alarms = [];
    for (const a of all) {
      let e = !a.isPlayer && a.target?.alive && a.isVisible(a.target) ? a.target : null, d = e ? hd(e.position, a.position) : CLOSE;
      for (const o of enemies) { const k = hd(o.position, a.position); if (k < d && Math.abs(o.position.y - a.position.y) < 2) { d = k; e = o; } }
      if (e) alarms.push({ a, e, d });
    }
    for (const b of list) {
      if (b.target) continue;
      let best = null, bd = HELP;
      for (const m of alarms) { const k = hd(m.a.position, b.position); if (m.a !== b && k < bd) { bd = k; best = m; } }
      if (!best) continue;
      b.lastKnown = best.e.position.clone(); b.lastKnownT = b.alertT = t; // turns that way
      if (best.d < CLOSE && bd > 4 && !ctx.physics.lineOfSight(b.getEyePosition(), best.e.getEyePosition())) { const p = best.a.position; b.goal = { x: p.x, z: p.z, y: p.y, tol: 3, speed: 'run', huntRange: 6, noCover: true }; }
    }
  }
  // a place to hold: away from the infected and from the other groups, not at the other end of the map
  position(from, enemies) {
    let best = null, bs = -Infinity;
    for (let k = 0; k < 24; k++) {
      const c = this.ground[Math.random() * this.ground.length | 0], d = hd(c, from); let s = -Math.abs(d - 25) * 0.4 + rand(0, 8);
      for (const e of enemies) s -= Math.max(0, 25 - hd(e.position, c)) * 1.5;
      for (const g of this.groups) if (g.at) s -= Math.max(0, 30 - hd(g.at, c)) * 1.5; // several places, not one
      if (s > bs) { bs = s; best = c; }
    }
    return { x: best.x, z: best.z };
  }
}
