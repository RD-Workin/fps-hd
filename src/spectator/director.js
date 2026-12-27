// Broadcast view of the spectator mode: picks what matters in the match right now and cuts between wide shots, tracking shots,
// duels seen from the side and the eyes of a bot, like the screen of a tournament. See docs/decisions/spectator.md.
//   director = { shot, start(), stop(), next(), update(dt) }   shot = { kind, actor, other, why }; kind 'eyes' = drawn by hud/specview.js
// Every outside camera is placed by trial: a few positions around the action, the ones that see it, the best of them.
import * as THREE from 'three';
import { foes } from '../core/teams.js';

const CUT = { min: 2.8, early: 2, max: 8.5, wide: 5.5, lead: 3, hidden: 0.45, kill: 1.5, death: 1.3 }; // s; lead: interest a new action needs over the one shown; early: least time before leaving a bot who has nothing to do
const WIDE_EVERY = 3;                 // close shots between two wide ones
const THINK = 0.2;                    // s between two looks at the match
const FORESEE = { range: 48, near: 3, ahead: 0.9 }; // m, opponents looked at per bot, s: who is about to come face to face
const RECENT = 7;                     // s during which kills make a series
const GAP = 0.35;                     // m between the camera and a wall
const clamp = THREE.MathUtils.clamp, rand = (a, b) => a + Math.random() * (b - a), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const deg = THREE.MathUtils.radToDeg, UP = new THREE.Vector3(0, 1, 0);

export function createDirector(ctx) {
  const { camera, events } = ctx, V = () => new THREE.Vector3();
  const pos = V(), look = V(), goal = V(), aim = V(), dir = V(), tmp = V(), tmp2 = V();
  let shot = null, age = 0, think = 0, hidden = 0, close = 0, last = [], hold = 0, clock = 0, snap = true, opening = false, after = null;
  const kills = new Map(), shown = new Map(); // actor -> times of his kills (match time) / last time on screen (director's clock)
  const was = new Map(), pace = new Map(), meets = new Map(); // actor -> where he was at the last look / his speed (m/s) / what the next second promises

  const actors = () => ctx.actors.filter(a => !a.isPlayer), sees = (a, b) => !!b?.alive && a.isVisible(b);
  const chest = (a, out) => out.copy(a.position).setY(a.position.y + (a.alive ? 1.2 : 0.4));
  const series = a => { const l = kills.get(a); return l ? l.filter(t => ctx.time - t < RECENT).length : 0; };
  const mates = a => (a.ffa ? 0 : actors().filter(b => b !== a && b.alive && !foes(a, b)).length);

  // ---------------------------------------------------------------- what matters
  // a fight lasts less than a second: the camera has to be there before it starts. Who has a clear line to an opponent, now or
  // where both will be in a moment, even if neither has seen the other yet.
  const heads = [V(), V()];
  function foresee(all, dt) {
    meets.clear(); const live = all.filter(a => a.alive), k = dt > 0 ? Math.min(FORESEE.ahead / dt, 8) : 0;
    for (const a of live) {
      const near = live.filter(b => foes(a, b) && b.position.distanceTo(a.position) < FORESEE.range).sort((p, q) => p.position.distanceToSquared(a.position) - q.position.distanceToSquared(a.position)).slice(0, FORESEE.near);
      for (const b of near) {
        if (meets.get(a) >= 3) break; let v = 0;
        for (const ahead of [0, k]) { [a, b].forEach((o, i) => { const w = was.get(o); heads[i].copy(o.position); if (w && ahead && w.distanceTo(o.position) < 3) heads[i].addScaledVector(tmp.subVectors(o.position, w), ahead); heads[i].y += 1.4; }); if (ctx.physics.lineOfSight(heads[0], heads[1])) { v = ahead ? 2.2 : 3; break; } }
        if (v) for (const o of [a, b]) meets.set(o, Math.max(v, meets.get(o) || 0));
      }
    }
    for (const a of all) { const w = was.get(a); if (w) { if (dt > 0) pace.set(a, (pace.get(a) || V()).subVectors(a.position, w).divideScalar(dt)); w.copy(a.position); } else was.set(a, a.position.clone()); }
  }
  function interest(a, all) {
    const g = ctx.game, e = a.target; let s = 0;
    if (a.act === 'use') s += 9;
    if (sees(a, e)) s += 4.5 + (e.target === a ? 2 : 0) + (e.health < 45 ? 1 : 0) + (a.health < 45 ? 1 : 0) + (ctx.time - a.lastShotTime < 0.7 ? 1.5 : 0);
    s += Math.min(3, series(a)) * 2;
    if (a.hasFlag) s += 4; if (a.hasBomb) s += 1.5;
    if (['flank', 'chase', 'push', 'trade'].includes(a.act)) s += 1.5;
    let d = 30; for (const b of all) if (b.alive && foes(a, b)) d = Math.min(d, b.position.distanceTo(a.position)); // about to meet
    s += (30 - d) / 10 + (meets.get(a) || 0);
    if (g.bomb?.state === 'planted' && g.bomb.position?.distanceTo(a.position) < 14) s += 2;
    if (g.mode === 'esc' && a.act === 'siege') s += 5;
    if (g.mode === 'dom') for (const z of g.zones || []) if (z.contested && z.center.distanceTo(a.position) < 12) s += 2;
    if (alone(a)) s += 3;
    if (clock - (shown.get(a) ?? -99) < 9 && a !== shot?.actor) s -= 1.5; // others too
    return s;
  }
  const alone = a => ['sd', 'inf'].includes(ctx.game.mode) && ctx.game.phase === 'live' && !(ctx.game.mode === 'inf' && a.team === 'DEF') && !mates(a);
  // the reason on the screen
  function why(a) {
    const g = ctx.game, n = series(a), e = a.target;
    if (!a.alive) return 'Éliminé';
    if (a.act === 'siege') return 'Tire sur l\'antenne';
    if (a.act === 'use') return a.goal?.kind === 'parcel' ? 'Ouvre un colis' : a.goal?.kind === 'defuse' ? 'Désamorce la bombe' : 'Pose la bombe';
    if (n > 1) return `${n} éliminations de suite`;
    if (a.hasFlag) return 'Porte le drapeau';
    if (alone(a)) return g.mode === 'inf' ? 'Dernier survivant' : `Seul contre ${actors().filter(b => b.alive && foes(a, b)).length}`;
    if (sees(a, e)) return e.isZombie ? 'Face à la horde' : `Duel contre ${e.name}`;
    if (a.hasBomb) return 'Porte la bombe';
    if (g.mode === 'gun' && g.lead === a) return 'En tête';
    return '';
  }

  // ---------------------------------------------------------------- where the camera can be
  // from `from`, m metres along `dir` (unit), stopped before a wall
  function reach(from, d, m) { const h = ctx.physics.raycast(from, d, m + GAP); return h ? Math.max(0, h.distance - GAP) : m; }
  // a wall right against the lens fills half of the picture: 1 when both sides are free
  const side = V();
  function open(p, centre) { let v = 1; for (const w of [-0.5, 0.5]) if (ctx.physics.raycast(p, side.subVectors(centre, p).applyAxisAngle(UP, w).normalize(), 2.5)) v *= 0.3; return v; }
  // best of n positions around `centre`: make(i, dir) gives the direction and returns the distance; note(p) its value or -1
  function place(centre, n, make, note, least = 0.7) {
    let best = -1; const p = tmp2;
    for (let i = 0; i < n; i++) {
      const m = make(i, dir); dir.normalize(); const r = reach(centre, dir, m); if (r < m * least) continue;
      p.copy(centre).addScaledVector(dir, r); let v = note(p); if (v > 0) v *= open(p, centre) * (0.85 + 0.3 * Math.random()); if (v > best) { best = v; goal.copy(p); }
    }
    return best > 0;
  }
  const clear = (p, a) => ctx.physics.lineOfSight(p, chest(a, tmp));
  // the same, and worth more if he will still be in sight in a moment
  const keeps = (p, a) => { if (!clear(p, a)) return -1; const v = pace.get(a); return v && v.length() < 12 && !ctx.physics.lineOfSight(p, chest(a, tmp).addScaledVector(v, 1.3)) ? 0.4 : 1; };
  const around = (a, r) => actors().filter(b => b.alive && b.position.distanceTo(a.position) < r);

  // each kind: setup(shot) false = impossible here; move(shot, dt) sets pos, look and returns the field of view
  const KINDS = {
    eyes: { setup: s => s.actor.alive },
    // both opponents from the side
    duel: {
      setup(s) {
        const a = s.actor, b = s.other; if (!b?.alive) return false;
        const d = a.position.distanceTo(b.position); if (d < 3 || d > 34) return false;
        const mid = chest(a, aim).add(chest(b, tmp)).multiplyScalar(0.5).clone(); mid.y += 0.5; const y = Math.atan2(b.position.x - a.position.x, b.position.z - a.position.z);
        if (!place(mid, 12, (i, v) => { const w = y + (i % 2 ? 1 : -1) * rand(1, 1.9); v.set(Math.sin(w), rand(0.08, 0.5), Math.cos(w)); return Math.max(4.5, d * rand(0.6, 0.95)); }, p => (clear(p, a) && clear(p, b) ? 1 : -1))) return false;
        s.at = goal.clone(); s.slide = V().subVectors(b.position, a.position).setY(0).normalize().multiplyScalar(0.35 * (Math.random() < 0.5 ? -1 : 1)); return true;
      },
      move(s, dt) {
        const a = s.actor, b = s.other; dolly(s, dt); pos.copy(s.at); chest(a, tmp).sub(pos).normalize(); chest(b, tmp2).sub(pos).normalize(); const span = tmp.angleTo(tmp2);
        look.addVectors(tmp, tmp2).normalize().multiplyScalar(10).add(pos); // halfway between the two on the picture, one can be much nearer
        return clamp(deg(span) / Math.max(1, camera.aspect) * 1.5 + 12, 28, 72);
      },
    },
    // over his shoulder, towards his opponent
    over: {
      setup: s => s.actor.alive && !!s.other?.alive && s.actor.position.distanceTo(s.other.position) > 3,
      move(s) {
        const a = s.actor, b = s.other; if (!a.alive) { pos.copy(s.last || camera.position); chest(a, look); return 46; } // he falls: the camera stays and looks down at him
        chest(b?.alive ? b : a, look); if (!b?.alive) { look.x -= Math.sin(a.yaw) * 8; look.z -= Math.cos(a.yaw) * 8; }
        tmp.copy(a.position); tmp.y += a.eyeHeight ?? 1.6; dir.subVectors(look, tmp); const l = Math.hypot(dir.x, dir.z) || 1, x = dir.x / l, z = dir.z / l;
        dir.set(-x * 2.8 - z * 0.7 * s.side, 0.25, -z * 2.8 + x * 0.7 * s.side); const m = dir.length(); dir.divideScalar(m); pos.copy(tmp).addScaledVector(dir, Math.max(0.4, reach(tmp, dir, m))); (s.last ||= V()).copy(pos); return 48;
      },
    },
    // the camera runs with him, ahead of him or at his side
    track: {
      setup(s) {
        const a = s.actor; if (!a.alive) return false; chest(a, aim);
        return place(aim, 8, (i, v) => { const w = rand(-1.7, 1.7); s.try = w; v.set(-Math.sin(a.yaw + w), rand(-0.05, 0.3), -Math.cos(a.yaw + w)); return rand(3.4, 5); }, () => 1, 0.8) && (s.off = V().subVectors(goal, aim).applyAxisAngle(UP, -a.yaw), s.yaw = a.yaw, true);
      },
      move(s, dt) {
        const a = s.actor; chest(a, look); s.yaw = wrap(s.yaw + wrap(a.yaw - s.yaw) * (1 - Math.exp(-dt * 1.4)));
        dir.copy(s.off).applyAxisAngle(UP, s.yaw); const m = dir.length(); dir.divideScalar(m); pos.copy(look).addScaledVector(dir, Math.max(0.8, reach(look, dir, m))); look.y -= 0.2; return 44;
      },
    },
    // fixed camera on his way, which turns to follow him
    fixed: {
      setup(s) {
        const a = s.actor, q = a.path?.[Math.min(a.path.length - 1, (a.pathI || 0) + 2)]; if (!a.alive) return false; chest(a, aim); const y = q ? Math.atan2(q.x - a.position.x, q.z - a.position.z) : a.yaw + Math.PI;
        if (!place(aim, 12, (i, v) => { const w = y + rand(-0.9, 0.9); v.set(Math.sin(w), rand(0, 0.3), Math.cos(w)); return rand(8, 15); }, p => keeps(p, a), 0.6)) return false;
        s.at = goal.clone(); s.slide = V().set(rand(-1, 1), 0, rand(-1, 1)).normalize().multiplyScalar(0.2); return true;
      },
      move(s, dt) { dolly(s, dt); pos.copy(s.at); chest(s.actor, look); return clamp(deg(2 * Math.atan(2.6 / Math.max(2, pos.distanceTo(look)))), 17, 52); },
    },
    // the action and everybody around it, from above
    wide: {
      setup(s) {
        const a = s.actor, near = around(a, 22); s.group = near; centre(s, aim); chest(a, tmp); aim.y = Math.max(aim.y, tmp.y);
        if (!place(aim, 22, (i, v) => { const w = rand(0, Math.PI * 2); v.set(Math.sin(w), rand(0.35, 0.95), Math.cos(w)); return rand(10, 21); }, p => keeps(p, a) * (1 + near.filter(b => b !== a && clear(p, b)).length), 0.75)) return false;
        s.at = goal.clone(); s.spin = rand(0.02, 0.045) * (Math.random() < 0.5 ? -1 : 1); return true;
      },
      move(s, dt) {
        centre(s, look); tmp.subVectors(s.at, look).applyAxisAngle(UP, s.spin * dt).add(look);
        if (ctx.physics.lineOfSight(s.at, tmp) && ctx.physics.lineOfSight(tmp, tmp2.subVectors(look, tmp).multiplyScalar(0.12).add(tmp))) s.at.copy(tmp); else s.spin = 0;
        pos.copy(s.at); return clamp(deg(tmp.subVectors(look, pos).angleTo(chest(s.actor, tmp2).sub(pos))) * 2.6, 44, 64); // wider when he leaves the group
      },
    },
    // opening of a round: high above, coming down to the soldiers
    aerial: {
      setup(s) {
        const B = ctx.world?.bounds, cx = B ? (B.minX + B.maxX) / 2 : 0, cz = B ? (B.minZ + B.maxZ) / 2 : 0;
        for (const a of [s.actor, ...actors().filter(b => b.alive && b !== s.actor)]) { // somebody who is not under a roof
          s.actor = a; s.group = around(a, 25); centre(s, aim);
          dir.set(aim.x - cx, 0, aim.z - cz); if (dir.lengthSq() < 9) dir.set(1, 0, 0); dir.normalize(); s.from = aim.clone().addScaledVector(dir, 30).setY(aim.y + 42); s.to = aim.clone().addScaledVector(dir, 15).setY(aim.y + 17);
          if (clear(s.from, a) && clear(s.to, a) && ctx.physics.lineOfSight(s.from, s.to)) return true;
        }
        return false;
      },
      move(s) { const k = clamp(age / CUT.max, 0, 1); pos.lerpVectors(s.from, s.to, k * k * (3 - 2 * k)); centre(s, look); return 52; },
    },
  };
  function centre(s, out) {
    out.set(0, 0, 0); let n = 0; for (const b of s.group) if (b.alive) { out.add(chest(b, tmp)); n++; }
    if (n) out.divideScalar(n); else chest(s.actor, out); return out.lerp(chest(s.actor, tmp), 0.4); // the hero of the shot counts more
  }
  // slow slide, which stops at a wall
  function dolly(s, dt) { tmp.copy(s.slide); const m = tmp.length(); if (!m) return; if (reach(s.at, tmp.divideScalar(m), 0.4) < 0.4) s.slide.set(0, 0, 0); else s.at.addScaledVector(s.slide, dt); }

  // ---------------------------------------------------------------- editing
  function order(a, busy) {
    if (opening) return ['aerial', 'wide', 'track'];
    const L = a.act === 'use' ? ['track', 'fixed', 'eyes'] : busy ? ['duel', 'eyes', 'over'] : ['track', 'fixed', 'eyes'];
    L.sort((p, q) => last.lastIndexOf(p) - last.lastIndexOf(q) || Math.random() - 0.5); // the one not seen for the longest time first
    if (close >= WIDE_EVERY && a.act !== 'use') L.unshift('wide'); else L.push('wide');
    return L;
  }
  function cut(a) {
    const other = sees(a, a.target) ? a.target : null;
    for (const kind of [...order(a, !!other), 'eyes']) {
      const s = { kind, actor: a, other, side: Math.random() < 0.5 ? 1 : -1, group: [] };
      if (!KINDS[kind].setup(s)) continue;
      shot = D.shot = s; s.why = why(s.actor); age = hidden = hold = 0; snap = true; after = null; shown.set(s.actor, clock);
      last.push(kind); if (last.length > 8) last.shift(); close = kind === 'wide' || kind === 'aerial' ? 0 : close + 1; opening = false; return true;
    }
    return false;
  }
  function choose(force) {
    const all = actors(); let best = null, bs = -99, cur = 0;
    for (const a of all) { if (!a.alive) continue; const s = interest(a, all); if (a === shot?.actor) cur = s; if (force && a === shot?.actor && all.length > 1) continue; if (s > bs) { bs = s; best = a; } }
    if (!best) return;
    const dead = !shot?.actor.alive, long = shot && age > (shot.kind === 'wide' ? CUT.wide : CUT.max), lost = hidden > CUT.hidden && age > 1.3;
    if (!shot || force || opening) { cut(best); return; }
    if (dead) { if (hold <= 0) cut(after?.alive && ctx.actors.includes(after) ? after : best); return; }
    if (hold > 0) return;
    if (long || lost || (best !== shot.actor && age > (cur < 4 ? CUT.early : CUT.min) && bs > cur + CUT.lead)) cut(best);
    // the duel is over: its two men no longer make a picture
    else if (age > CUT.min && ['duel', 'over'].includes(shot.kind) && !shot.other?.alive) cut(best);
  }
  events.on('actor:killed', ({ killer, victim } = {}) => {
    if (killer && killer !== victim) { const l = kills.get(killer) || []; l.push(ctx.time); if (l.length > 8) l.shift(); kills.set(killer, l); }
    if (!shot) return;
    if (victim === shot.actor) { hold = CUT.death; after = killer; } else if (killer === shot.actor || victim === shot.other) hold = Math.max(hold, CUT.kill); // the end of an action stays on the screen
  });
  const clean = () => { shot = D.shot = null; kills.clear(); shown.clear(); was.clear(); pace.clear(); opening = true; };
  events.on('round:start', clean);

  const D = {
    shot: null,
    start() { clean(); opening = ctx.game?.phase === 'freeze'; last = []; close = 0; },
    stop() { shot = D.shot = null; },
    next() { choose(true); },
    update(dt, still) {
      if (shot && !ctx.actors.includes(shot.actor)) clean();
      if (!still) { age += dt; clock += dt; hold -= dt; }
      if (!still || !shot) { think -= dt; if (think <= 0 || !shot) { if (ctx.game.phase !== 'over') foresee(actors(), THINK - think); think = THINK; if (ctx.game.phase !== 'over' || !shot) choose(false); if (shot) { const w = why(shot.actor); if (w) { shot.why = w; shot.whyT = age; } else if (age - (shot.whyT ?? 0) > 2) shot.why = ''; } } }
      if (!shot || shot.kind === 'eyes' && shot.actor.alive) return;
      if (shot.kind === 'eyes') { // he has just died: seen from outside, over the place where he fell
        shot.kind = 'wide'; shot.group = []; if (!KINDS.wide.setup(shot)) { shot.at = chest(shot.actor, V()).setY(shot.actor.position.y + 2.4); shot.at.x += 1.2; shot.spin = 0; } snap = true;
      }
      const fov = KINDS[shot.kind].move(shot, dt);
      if (snap) { camera.position.copy(pos); aim.copy(look); } else { camera.position.lerp(pos, 1 - Math.exp(-dt * (shot.kind === 'over' ? 9 : 6))); aim.lerp(look, 1 - Math.exp(-dt * 7)); }
      if ((shot.kind === 'over' || shot.kind === 'track') && shot.actor.alive) { // moving late behind him must not put the camera in a wall
        side.copy(shot.actor.position).y += 1.4; dir.subVectors(camera.position, side); const m = dir.length(); if (m > 0.1) camera.position.copy(side).addScaledVector(dir.divideScalar(m), Math.max(0.4, reach(side, dir, m)));
      }
      camera.up.set(0, 1, 0); camera.lookAt(aim);
      shot.fov = snap ? fov : shot.fov + (fov - shot.fov) * (1 - Math.exp(-dt * 2.5)); snap = false;
      if (Math.abs(camera.fov - shot.fov) > 0.01) { camera.fov = shot.fov; camera.updateProjectionMatrix(); }
      hidden = still || clear(camera.position, shot.actor) ? 0 : hidden + dt;
    },
  };
  return D;
}
