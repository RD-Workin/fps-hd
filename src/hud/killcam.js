// Killcam: the last moments before the player's death, seen through the killer's eyes with his weapon in hand (hud/fpview.js).
// 1. lead: the recorded action, the killer's bullets fly slowly enough to be followed (hud/bullets.js);
// 2. flight: the world freezes on the fatal shot while its bullet crosses to the player;
// 3. hold: the gun is lowered and the player falls, the line of the shot stays.
// Bots shoot with odds, not exactly where they look: around each shot the replayed view is turned to what was shot at (gaze).
// The whole replay fits in the respawn delay of the mode, so the fatal shot is always shown. Outside view only for what the
// killer's eyes cannot show, blasts and throwing knives: the arc, from a place that sees it. See docs/decisions/killcam.md.
// Self-contained recorder: ring buffer of actor transforms (30 Hz, preallocated) + every shot with its real end point.
// While it plays, ctx.replay is set: live bots do not pose their model, live shots make no effect or sound.
// Final killcam (playBest, after the end banner): the best action of the match, by anybody on anybody. Every kill is scored
// with the ones the same killer made just before; the best one so far is kept as a clip, a copy of the recorder's last seconds.
// Killcam of the round (playRound, Recherche & Destruction, between two rounds): same replay, of the last kill of the round.
import { silent, noFlash } from '../weapon/attachments.js';
import { TOUCH } from '../core/device.js';
import { camoFor, attFor } from '../weapon/camoskin.js';
import { ITEMS, ITEM_ICONS } from '../gear/items.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { iconFor } from './weaponicons.js';
import { WEAPONS } from '../weapon/index.js';
import { cardArt } from './cards/index.js';
import { cardFor } from '../career/cards.js';
import { createBadges } from './badge.js';
import { createBullets } from './bullets.js';
import { createFpView } from './fpview.js';
import { SoldierModel } from '../soldiers/index.js';
import { REWARD } from '../game/streakInfo.js';
import { friends, foes } from '../core/teams.js';

const HZ = 30, SPAN = 21.5, SLOTS = Math.ceil(HZ * SPAN) + 2, MAXA = 100, F = 9; // x y z yaw pitch height(0 = dead) reload ready ads(player, -1: bot)
const falls = w => w === 'strike' || w === 'lightning'; // comes from the sky
const far = w => w === 'heli' || w === 'pack';           // done by a machine or a zombie away from its owner: nothing to show from his side
export const KC = {
  DELAY: 0.6,                // s between the death and the replay
  LEAD: 2.6, LEAD_FRAG: 3,   // s of history shown at most
  SLOW: 0.4,                 // last recorded seconds before the shot, at half speed
  HOLD: 1.6, HOLD_MIN: 0.8,  // s after the impact
  MARGIN: 0.2,               // s kept before the respawn
  SPEED: 110,                // m/s of the replayed bullets
  AIM: 0.5,                  // s around a shot during which the killer's view is on his target
  SIZE: 0.2,                 // of the screen height: the victim at least, once the world is frozen
};
// the best action of the match: kills by the same actor at most GAP s apart, SPAN s in all
export const BEST = { GAP: 6, SPAN: 18, LEAD: 2.2, AFTER: 0.8, BEFORE: 1.6, // AFTER / BEFORE: s kept around each kill, the replay cuts what lies between
  KILL: 100, MULTI: 60, HEAD: 35, FAR: 1.2, FAR_FROM: 15, FAR_MAX: 50, LOW_HP: 25, STRIKE: -20, PLAYER: 15, PLAYER_RUN: 60 };
export function scoreAction(kills, hp, byPlayer) {
  let s = (kills.length - 1) * BEST.MULTI * kills.length / 2 + (hp < 30 ? BEST.LOW_HP : 0) + (byPlayer ? (kills.length > 1 ? BEST.PLAYER_RUN : BEST.PLAYER) : 0);
  for (const k of kills) s += BEST.KILL + (k.hs ? BEST.HEAD : 0) + (k.strike ? BEST.STRIKE : k.frag ? 0 : clamp(k.dist - BEST.FAR_FROM, 0, BEST.FAR_MAX) * BEST.FAR);
  return s;
}
const TITLE = ['', 'ÉLIMINATION', 'DOUBLE ÉLIMINATION', 'TRIPLE ÉLIMINATION', 'QUADRUPLE ÉLIMINATION'];
const COL = { killer: [1.5, 0.03, 0.01], player: [0.02, 0.5, 1.3], other: [0.75, 0.6, 0.35], frag: [1.8, 0.35, 0.02] };
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

export function createKillcam(ctx, hudRoot, { esc, ICONS }) {
  const THREE = ctx.THREE;
  if (!THREE) return { update() {}, active: false };
  const buf = Array.from({ length: SLOTS }, () => ({ t: -1, acts: null, n: 0, d: new Float32Array(MAXA * F) }));
  let head = -1, recAcc = 0;
  let shots = [], nades = []; // {t, shooter, hit, target, origin?, end?, dir?} ; {owner, t0, t1, g, pts: [{t, p}]}
  const V = () => new THREE.Vector3(), v1 = V(), v2 = V(), v3 = V(), UP = new THREE.Vector3(0, 1, 0);

  // ---------------------------------------------------------------- UI
  const el = document.createElement('div');
  el.className = 'nv-kc';
  el.innerHTML = `<div class="bar t"></div><div class="bar b"></div>
    <div class="mk foe"><b></b><em></em><i></i></div><div class="mk you"><b>VOUS</b><i></i></div><div class="mk nade"><b>GRENADE</b><i></i></div>
    <div class="cut"></div><div class="xh"></div><div class="tag"><i></i><span></span></div>
    <div class="info"><div class="cd"></div><div class="k">ÉLIMINÉ PAR</div><div class="who"></div><div class="wpn"></div><div class="row"></div><div class="also"></div><div class="prog"><i></i></div></div>
    <div class="skip">${TOUCH ? 'TOUCHEZ POUR PASSER' : '<kbd>ESPACE</kbd> / <kbd>CLIC</kbd> PASSER'}</div>`;
  hudRoot.querySelector('.nv-game')?.appendChild(el);
  const $ = s => el.querySelector(s);
  const badge = createBadges(ctx), whoEl = $('.who'), rowEl = $('.row'), wpnEl = $('.wpn'), alsoEl = $('.also'), progEl = $('.prog i'), foeEl = $('.mk.foe'), youEl = $('.mk.you'), nadeEl = $('.mk.nade'), tagEl = $('.tag span'), cutEl = $('.cut'), kEl = $('.info .k'), cardEl = $('.info .cd');

  // ---------------------------------------------------------------- stand-ins and bullets
  // The killer and the player are played by two soldiers of our own: the real killer may be dead, respawned or rearmed by now.
  const stands = {};
  const stand = (key, team, weapon, who, att = attFor(ctx, who, weapon)) => {
    try {
      const s = stands[key] ||= Object.assign(new SoldierModel(team, ctx), {});
      if (!s.root.parent) ctx.scene.add(s.root);
      s.variant = who?.model?.variant ?? 0; // same zombie as the actor he plays (mode Infecté); the player is the first one, like his arms
      s.setTeam(team); s.reset(); s.setWeapon?.(weapon, camoFor(ctx, who, weapon), att); s.root.visible = false;
      return s;
    } catch (e) { console.warn('[killcam] soldier', e); return null; }
  };
  const bullets = createBullets(ctx);
  const rig = createFpView(ctx, hudRoot); // weapon, arms and scope of the killer

  // ---------------------------------------------------------------- recording
  function record() {
    const acts = ctx.actors || [];
    head = (head + 1) % SLOTS;
    const s = buf[head], n = Math.min(acts.length, MAXA), d = s.d, w = ctx.weapon;
    s.t = ctx.time; s.acts = acts; s.n = n;
    for (let i = 0; i < n; i++) {
      const a = acts[i], o = i * F, p = a.position;
      d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z;
      d[o + 3] = a.yaw ?? 0;
      d[o + 4] = (a.isPlayer ? a.pitch : a.aimPitch ?? a.pitch) ?? 0;
      d[o + 5] = a.alive ? (a.height || 1.8) : 0;
      d[o + 6] = a.isPlayer ? (w?.reloading ? w.reloadProgress || 0 : -1) : a.reloadT >= 0 && a.wstats?.reload ? a.reloadT / a.wstats.reload : -1;
      d[o + 7] = a.isPlayer ? 1 : a.ready ?? 1;
      d[o + 8] = a.isPlayer ? w?.adsK || 0 : -1;
    }
    for (const n of nades) if (n.t1 == null) n.pts.push({ t: ctx.time, p: n.g.pos.clone() });
  }
  // copy of the recorder from t0 on: a replay reads only its clip, the recorder goes on behind it
  function clipFrom(t0) {
    const frames = [], lists = new Map(), wids = new Map(), teams = new Map(), allies = new Set();
    for (let k = SLOTS - 1; k >= 0; k--) {
      const f = buf[(head - k + SLOTS) % SLOTS]; if (f.t < t0 || f.t < roundAt) continue;
      if (!lists.has(f.acts)) lists.set(f.acts, f.acts.slice());
      frames.push({ t: f.t, acts: lists.get(f.acts), n: f.n, d: f.d.slice(0, f.n * F) });
    }
    for (const a of ctx.actors || []) { wids.set(a, a.isPlayer ? ctx.weapon?.current : a.weaponId); teams.set(a, a.team); if (a.isPlayer || friends(a, ctx.player)) allies.add(a); }
    return { frames, wids, teams, allies, shots: shots.filter(s => s.t >= t0), nades: nades.filter(n => n.t1 == null || n.t1 >= t0).map(n => ({ ...n, pts: n.pts.slice() })) };
  }
  const pushShot = s => { shots.push(s); if (shots.length > 4000) shots.splice(0, 1000); };
  ctx.events.on('bot:fire', ({ bot, hit, target, origin, end } = {}) => { if (bot) pushShot({ t: ctx.time, shooter: bot, hit: !!hit, target, origin, end, att: bot.att, wid: bot.weaponId }); });
  let mine = null; // the player's hits come just before his shot
  ctx.events.on('weapon:hit', ({ actor, point, killed, weapon } = {}) => { if (WEAPONS[weapon] && point && (killed || mine?.t !== ctx.time || !mine.killed)) mine = { t: ctx.time, actor, point: point.clone(), killed }; });
  ctx.events.on('weapon:fire', ({ origin, dir, att, weapon } = {}) => {
    if (!dir) return; const h = mine?.t === ctx.time ? mine : null; mine = null;
    pushShot({ t: ctx.time, shooter: ctx.player, hit: !!h, target: h?.actor, origin: origin?.clone(), end: h?.point, dir: dir.clone(), att, wid: weapon }); // att: attachments of his class (weapon/attachments.js)
  });
  ctx.events.on('grenade:throw', ({ actor, kind, pos } = {}) => {
    const g = (kind === 'frag' || kind === 'sticky' || kind === 'knife') && ctx.grenades?.projectiles.at(-1); if (!g) return;
    nades = nades.filter(n => ctx.time - n.t0 < SPAN + 2); nades.push({ owner: actor, blade: kind === 'knife', t0: ctx.time, t1: null, g, pts: [{ t: ctx.time, p: pos.clone() }] });
  });
  ctx.events.on('grenade:frag', ({ pos } = {}) => { // popped: the one that is no longer flying
    const flying = ctx.grenades?.projectiles || [];
    for (const n of nades) if (n.t1 == null && !flying.includes(n.g)) { n.t1 = ctx.time; n.pts.push({ t: ctx.time, p: pos.clone() }); }
  });

  // throwing knife: its flight ends in somebody or in a wall
  for (const e of ['knife:hit', 'knife:stick']) ctx.events.on(e, ({ pos } = {}) => { const n = nades.findLast(n => n.blade && n.t1 == null && n.g.pos.distanceTo(pos) < 1.5); if (n) { n.t1 = ctx.time; n.pts.push({ t: ctx.time, p: pos.clone() }); } });

  // mortar shell (game/strike.js, before its damage): kept as a throw that falls from the sky
  ctx.events.on('strike:impact', ({ pos, weapon } = {}) => {
    if (!pos || !falls(weapon)) return; const t = ctx.time, N = 12, pts = [];
    for (let i = 0; i <= N; i++) { const k = 1 - i / N; pts.push({ t: t - k * 0.5, p: V().set(pos.x + 14 * k, pos.y + 45 * k, pos.z + 9 * k) }); }
    nades = nades.filter(n => t - n.t0 < SPAN + 2); nades.push({ strike: true, t0: t - 0.5, t1: t, pts });
  });

  // ---------------------------------------------------------------- the death
  let roundAt = -1;
  let kc = null, pending = null, jumpHeld = false, lastHit = {}, hp = 100;
  let hurt = new Map(); // attacker -> {n, dmg} during this life
  ctx.events.on('player:damaged', ({ amount = 0, attacker } = {}) => {
    const dmg = Math.min(amount, hp); hp -= dmg; if (!attacker || attacker === ctx.player) return;
    const h = hurt.get(attacker) || { n: 0, dmg: 0 }; h.n++; h.dmg += dmg; hurt.set(attacker, h);
  });
  // sent just before 'player:died'
  ctx.events.on('actor:killed', ({ killer, victim, headshot, weapon } = {}) => { 
    const blade = weapon === 'throwknife', how = { hs: !!headshot, strike: falls(weapon), blade, frag: blade || (weapon !== 'knife' && !!ITEMS[weapon]) || falls(weapon) || weapon === 'rcxd', wid: weapon }; // frag: any blast, or anything thrown (blade: throwing knife)
    how.melee = weapon === 'knife'; if (victim?.isPlayer) lastHit = how;
    noteKill(killer, victim, how); noteLast(killer, victim, how);
  });
  ctx.events.on('player:died', ({ killer } = {}) => {
    if (closing || !killer || killer.isPlayer || killer.isZombie || !killer.position || ctx.game?.phase === 'over' || far(lastHit.wid)) return;
    pending = { killer, victim: ctx.player, kills: [], team: killer.team, at: ctx.time, wait: KC.DELAY, dist: Math.round(killer.position.distanceTo(ctx.player.position)), hp: Math.max(0, Math.round(killer.health ?? 100)), ...lastHit, hurt };
    if (!pending.frag) rig.newState(rig.widOf({ weaponId: WEAPONS[pending.wid] ? pending.wid : killer.weaponId })); // built before the replay starts
    record(); // the exact moment of the shot
  });

  // ---------------------------------------------------------------- the best action of the match
  const runs = new Map(); // killer -> his last kills, close to each other
  let best = null, cand = null; // cand: kept at the end of the frame, once its shot is recorded
  let lastKill = null, lastCand = null, closing = false; // the same for the last kill of the round; closing: the round is over, its killcam comes
  function noteKill(killer, victim, how) {
    runs.delete(victim);
    if (ctx.game?.mode === 'sd' && how.frag && killer && !killer.alive && ctx.game.phase === 'live' && foes(killer, victim) && !far(how.wid)) // his grenade outlived him
      lastCand = { killer, hp: 0, kills: [{ t: ctx.time, victim, dist: Math.round(killer.position.distanceTo(victim.position)), ...how, wid: REWARD[how.wid] || ITEMS[how.wid] ? how.wid : null }] };
    if (ctx.game?.phase !== 'live' || !killer?.alive || !foes(killer, victim) || victim.isZombie || killer.isZombie || far(how.wid)) return;
    const t = ctx.time; let run = runs.get(killer);
    if (!run || t - run.at(-1).t > BEST.GAP) runs.set(killer, run = []);
    run.push({ t, victim, dist: Math.round(killer.position.distanceTo(victim.position)), ...how, wid: WEAPONS[how.wid] || REWARD[how.wid] ? how.wid : null });
    while (t - run[0].t > BEST.SPAN) run.shift();
    const hp = Math.max(0, Math.round(killer.health ?? 100)), score = scoreAction(run, hp, !!killer.isPlayer);
    if (ctx.game.mode === 'sd') lastCand = { killer, hp, kills: run.slice() };
    if (score > Math.max(best?.score ?? 0, cand?.score ?? 0)) cand = { killer, hp, score, kills: run.slice() };
  }
  // Infecté won by the infected: the replay is always the death of the last survivor, whoever or whatever killed him
  function noteLast(killer, victim, how) {
    if (ctx.game?.mode !== 'inf' || ctx.game.phase !== 'live' || victim?.team !== 'ATK' || (ctx.actors || []).some(a => a.alive && a.team === 'ATK')) return;
    const by = killer?.position && killer !== victim ? killer : null, k = { t: ctx.time, victim, ...how, wid: WEAPONS[how.wid] || REWARD[how.wid] ? how.wid : null, dist: by ? Math.round(by.position.distanceTo(victim.position)) : 0, ...(by ? null : { frag: true, melee: false, fell: !how.frag }) };
    cand = { last: true, self: !by, killer: by || victim, hp: Math.max(0, Math.round(by?.health ?? 0)), score: Infinity, kills: [k] };
  }
  function keep(c) { // -> the action with its clip, or null
    const k = c.kills;
    const clip = clipFrom(k[0].t - (k[0].frag ? KC.LEAD_FRAG : BEST.LEAD) - 0.05), end = k.at(-1); // killed the moment he came back: nothing to show
    if (clip.frames.length > (c.last ? 1 : 10) && lerpActor(sample(clip.frames, end.t - 1e-4), end.victim, {})) return { ...c, clip };
    return null;
  }
  function keepKills() {
    record(); if (cand) best = keep(cand) || best; if (lastCand) lastKill = keep(lastCand) || lastKill;
    cand = lastCand = null;
  }
  ctx.events.on('round:end', ({ matchOver } = {}) => {
    if (ctx.game?.mode !== 'sd' || matchOver || !(lastCand || lastKill)) return;
    closing = true; if ((lastCand || lastKill).kills.at(-1).victim.isPlayer) { pending = null; if (!kc?.final) stop(); } // the player's own death, not shown twice
  });
  ctx.events.on('round:start', ({ round } = {}) => { runs.clear(); cand = lastCand = lastKill = null; closing = false; roundAt = ctx.time; if (round === 1) best = null; });

  const abort = () => { pending = null; stop(); };
  for (const e of ['round:start', 'player:respawn', 'match:end']) ctx.events.on(e, abort);

  // ---------------------------------------------------------------- reading the buffer
  function sample(frames, t) {
    let i = frames.length - 1; while (i > 0 && frames[i].t > t) i--;
    const A = frames[i], B = frames[i + 1] || A;
    return { A, B, f: B.t > A.t ? clamp((t - A.t) / (B.t - A.t), 0, 1) : 0 };
  }
  // out = {x, y, z, yaw, pitch, h, spd, vx, vz, reload, ready}, or null if not in the frame / dead / just respawned elsewhere
  function lerpActor(sm, actor, out) {
    const ia = sm.A.acts?.indexOf(actor) ?? -1, ib = sm.B.acts?.indexOf(actor) ?? -1;
    if (ia < 0 || ia >= sm.A.n) return null;
    const da = sm.A.d, oa = ia * F; if (!da[oa + 5]) return null;
    const two = ib >= 0 && ib < sm.B.n, db = two ? sm.B.d : da, ob = two ? ib * F : oa;
    const f = Math.hypot(db[ob] - da[oa], db[ob + 2] - da[oa + 2]) > 3 ? 0 : sm.f, mix = k => da[oa + k] + (db[ob + k] - da[oa + k]) * f;
    out.x = mix(0); out.y = mix(1); out.z = mix(2);
    let dy = db[ob + 3] - da[oa + 3]; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    out.yaw = da[oa + 3] + dy * f; out.pitch = mix(4); out.h = db[ob + 5] ? mix(5) : da[oa + 5];
    out.reload = da[oa + 6]; out.ready = mix(7); out.ads = da[oa + 8];
    const span = f || sm.f === 0 ? sm.B.t - sm.A.t : 0;
    out.vx = span > 0 ? (db[ob] - da[oa]) / span : 0; out.vz = span > 0 ? (db[ob + 2] - da[oa + 2]) / span : 0;
    out.spd = Math.hypot(out.vx, out.vz);
    return out;
  }
  const poseOf = (r, dt, fired, st = {}) => { // recorded state -> soldier pose (body-local move direction from the velocity)
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw), m = r.spd > 0.2;
    return Object.assign(st, { dt, pos: (st.pos || V()).set(r.x, r.y, r.z), yaw: r.yaw, pitch: r.pitch, speed: r.spd, moveX: m ? (r.vx * c - r.vz * s) / r.spd : 0, moveZ: m ? (r.vx * s + r.vz * c) / r.spd : -1,
      crouch: r.h < 1.55 ? 1 : 0, ready: r.ready, reload: r.reload, headYaw: 0, fired });
  };

  // ---------------------------------------------------------------- camera
  function arm(from, off, out) {
    const L = off.length(); off.divideScalar(L);
    const w = ctx.physics?.raycast?.(from, off, L + 0.25), d = w ? Math.max(0.05, w.distance - 0.25) : L;
    out.copy(from).addScaledVector(off, Math.min(L, d)); return Math.min(1, d / L);
  }
  const sees = (a, b) => (ctx.physics?.lineOfSight?.(a, b) ?? true) ? 1 : 0;
  function pickBlast(blast, you, h) { // frag: a place that sees the blast and the player, the thrower's side of the arc if possible
    const mid = V().lerpVectors(blast, you, 0.5); mid.y = Math.max(blast.y, you.y) + 0.2;
    let best = null, bs = -1; const p = V(), th = V().subVectors(h, mid).setY(0).normalize();
    for (const R of [7, 4.5]) for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, free = arm(mid, v1.set(Math.cos(a) * R, R * 0.17, Math.sin(a) * R), p); // low: leaves are not in the collision shape
      const s = (sees(p, you) + sees(p, blast)) * 1.5 + free * (R > 5 ? 1.3 : 1) - (Math.cos(a) * th.x + Math.sin(a) * th.z) * 0.9; // the thrower faces the camera, behind the player
      if (s > bs) { bs = s; best = p.clone(); }
    }
    return { pos: best, look: mid };
  }

  // ---------------------------------------------------------------- start / stop
  function start(p) {
    const killer = p.killer, vic = p.victim, t1 = p.at, clip = p.clip || clipFrom(t1 - KC.LEAD_FRAG - 0.05), { shots, nades } = clip;
    if (!clip.frames.length) return;
    const sm1 = sample(clip.frames, t1 - 1e-4), oldest = clip.frames[0].t, pl = ctx.player, ally = a => clip.allies.has(a);
    const k1 = lerpActor(sm1, killer, {}) || { x: killer.position.x, y: killer.position.y, z: killer.position.z, yaw: killer.yaw ?? 0, pitch: 0, h: 1.8, spd: 0, vx: 0, vz: 0, reload: -1, ready: 1 };
    const y1 = lerpActor(sm1, vic, {}); if (!y1) return;
    const nade = p.frag ? nades.findLast(n => (p.strike ? n.strike : n.owner === killer && !!n.blade === !!p.blade) && n.t1 != null && Math.abs(n.t1 - t1) < 0.1) : null;
    const shot = p.frag ? null : shots.findLast(s => s.shooter === killer && s.target === vic && s.hit && Math.abs(s.t - t1) < 0.05);
    // time budget: everything fits before the respawn
    const back = p.final ? [] : [pl.ffa, pl.ctf, pl[ctx.game?.mode]].map(s => s?.respawnAt).filter(t => t > ctx.time);
    const budget = back.length ? Math.min(...back) - ctx.time - KC.MARGIN : Infinity;
    const eyeK = new THREE.Vector3(k1.x, k1.y + k1.h - 0.15, k1.z), chest = new THREE.Vector3(y1.x, y1.y + y1.h * 0.7, y1.z), dist = eyeK.distanceTo(chest);
    const flight = p.frag || p.melee ? 0 : clamp(0.35 + dist * 0.013, 0.4, 1);
    const hold = clamp((budget - flight) * 0.36, KC.HOLD_MIN, KC.HOLD);
    const slow = p.frag ? 0 : KC.SLOW, room = budget - flight - hold - slow; // s of real time for the lead
    if (room < 0.2) return;
    const want = Math.min(p.final ? Infinity : p.frag ? KC.LEAD_FRAG : KC.LEAD, t1 - oldest), rate = p.frag ? clamp(want / room, 1, 1.6) : 1, t0 = t1 - Math.min(want, room * rate);
    const wid = WEAPONS[p.wid] ? p.wid : WEAPONS[clip.wids.get(killer)] ? clip.wids.get(killer) : 'rifle'; // the weapon of the kill: he may have changed since (Course aux armes)
    const K = kc = {
      ...p, wid, t0, t1, T: t0, rate, flight, hold, slow, dist3: dist, eyeK, chest, phase: 'lead', clock: 0, total: (t1 - t0) / rate + slow + flight + hold,
      shotIdx: shots.filter(s => s.t < t0).length, roots: new Map(), end: shot?.end?.clone() || chest.clone(), nade,
      foe: stand('foe', p.team, p.frag ? (clip.wids.get(killer) || 'rifle') : wid, killer), you: stand('you', clip.teams.get(vic) || vic.team, clip.wids.get(vic) || 'rifle', vic),
      clip, shots, col: { foe: COL.killer, you: COL.player },
      fp: null, blast: null, snap: true, k: k1, y: y1, foeFired: false, youFired: false, fatal: null,
    };
    K.att = shot?.att ?? shots.findLast(s => s.shooter === killer && s.wid === wid)?.att; if (K.foe && wid === K.foe.weaponId && !p.frag) K.foe.setWeapon(wid, K.foe.camo, K.att); if (!p.frag) K.fp = eyesOf(K);
    if (p.frag) K.blast = pickBlast(nade ? nade.pts.at(-1).p : chest, chest, eyeK);
    ctx.replay = { mute: true, final: !!p.final, round: !!p.round };
    if (p.final) startFinal(K, ally);
    const nameOf = a => (a.isPlayer ? 'VOUS' : a.name || 'Ennemi');
    tagEl.textContent = p.last ? 'DERNIER SURVIVANT' : p.round ? 'KILLCAM DE LA MANCHE' : p.final ? 'ACTION DE LA PARTIE' : 'KILLCAM'; el.classList.toggle('final', !!p.final);
    el.classList.toggle('ally', !!p.final && ally(killer)); // colours: whose side the killer is on
    kEl.textContent = p.self ? 'TOMBÉ SEUL' : !p.final || p.last ? 'ÉLIMINÉ PAR' : p.kills.length === 1 && p.hs ? 'TIR À LA TÊTE' : TITLE[p.kills.length] || `${p.kills.length} ÉLIMINATIONS D'AFFILÉE`;
    whoEl.innerHTML = `${badge(killer)}<span>${esc(nameOf(killer))}</span>`; foeEl.firstChild.textContent = nameOf(killer); youEl.firstChild.textContent = nameOf(vic); foeEl.children[1].textContent = `à ${p.dist} m`;
    cardEl.hidden = !!p.self || !!killer.isZombie && ctx.game?.mode === 'zombie'; cardEl.innerHTML = cardEl.hidden ? '' : cardArt(cardFor(ctx, killer));
    const W = WEAPONS[wid] || {}, A = ARSENAL[wid] || {}, me = p.hurt.get(killer), also = [...p.hurt].filter(([a]) => a !== killer).sort((a, b) => b[1].dmg - a[1].dmg);
    nadeEl.firstChild.textContent = p.wid === 'lightning' ? 'BOMBE' : p.strike ? 'OBUS' : p.wid === 'rcxd' ? 'RC-XD' : p.blade ? 'COUTEAU' : ITEMS[p.wid]?.label || 'GRENADE';
    wpnEl.innerHTML = REWARD[p.wid] ? `${REWARD[p.wid].icon}<div><b>${REWARD[p.wid].name}</b><small>${p.wid === 'strike' ? 'tir indirect' : p.wid === 'lightning' ? 'bombes d\'avion' : 'voiture piégée'}</small></div>` : p.blade ? `${iconFor('throwknife')}<div><b>Couteau de lancer</b><small>lancé à la main</small></div>` : p.frag ? `${ITEM_ICONS[p.wid] || ICONS.frag}<div><b>${ITEMS[p.wid]?.name || 'Grenade'}</b><small>${p.wid === 'claymore' ? 'mine posée au sol' : 'explosion'}</small></div>`
      : `${iconFor(wid)}<div><b>${esc(W.name || A.name || 'NV-4')}</b><small>${esc(A.label || W.label || '')}</small></div>`;
    rowEl.innerHTML = `<span><b>${p.dist}</b> m</span>` + (me ? `<span>${p.frag || p.melee ? '' : `<b>${me.n}</b> balle${me.n > 1 ? 's' : ''} · `}<b>${Math.round(me.dmg)}</b> dégâts</span>` : '') +
      `<span>${ICONS.cross}<b>${p.hp}</b> PV restants</span>${p.hs ? `<span class="hs">${ICONS.skull}<b>TÊTE</b></span>` : ''}`;
    for (const e of [wpnEl, rowEl, alsoEl]) e.hidden = !!p.self && (e !== wpnEl || !!p.fell); // nobody killed him: only his name
    const hs = p.kills.filter(k => k.hs).length;
    alsoEl.innerHTML = p.final ? (p.kills.length > 1 ? `${hs ? `<b>${hs}</b> tir${hs > 1 ? 's' : ''} à la tête · ` : ''}Victimes : ${p.kills.slice(-5).map(k => `<b>${esc(k.victim.isPlayer ? 'vous' : k.victim.name || 'Ennemi')}</b>`).join(', ')}` : `Victime : <b>${esc(vic.isPlayer ? 'vous' : vic.name || 'Ennemi')}</b>`)
      : also.length ? 'Aussi touché par ' + also.slice(0, 2).map(([a, h]) => `<b>${esc(a.name || 'Ennemi')}</b> (${Math.round(h.dmg)})`).join(', ') : '';
    el.classList.add('on'); hudRoot.classList.add('is-killcam');
  }
  const playBest = () => playFinal(best), playRound = () => playFinal(lastKill, true);
  function playFinal(b, round = false) { // false: no kill worth showing in this match / round
    pending = null; stop(); if (!b) return false;
    const k = b.kills.at(-1); start({ ...b, ...k, at: k.t, team: b.clip.teams.get(b.killer), hurt: new Map(), final: true, round });
    return !!kc;
  }

  // ---------------------------------------------------------------- final killcam: everybody plays his part again
  // The fighters of that moment may be dead, rearmed or on the other side by now: their models get their weapon and uniform
  // back, fall when they fell, and are put back as they were at the end.
  function startFinal(K, ally) {
    K.cast = new Map(); if (!ally(K.killer)) K.col = { foe: COL.killer, you: COL.player }; else K.col = { foe: COL.player, you: COL.killer };
    const guns = K.kills.filter(k => !k.frag && !k.melee).at(-1); K.blastFrom = guns ? guns.t + 0.4 : -1;
    if (guns && K.blast) { K.gun = guns; K.fp = eyesOf(K); } // shots, then a blast
    K.blows = K.kills.slice(0, -1).filter(k => k.melee);
    K.cuts = []; // dead time of a slow run
    for (let i = 1; i < K.kills.length; i++) {
      const from = K.kills[i - 1].t + BEST.AFTER, to = K.kills[i].t - (K.kills[i].frag ? KC.LEAD_FRAG : BEST.BEFORE);
      if (to - from > 0.5) { K.cuts.push({ from, to }); K.total -= to - from; }
    }
    K.booms = K.clip.nades.filter(n => !n.blade && n.t1 != null && n.t1 > K.t0 && n.t1 < K.t1 - 1e-3).sort((a, b) => a.t1 - b.t1);
    K.hidden = new Map(); ctx.effects?.clear?.(); ctx.grenades?.reset?.(); // nothing of the end of the match over it (smoke, nuke cloud)
    hudRoot.classList.add('is-finalcam'); document.body.classList.add('nv-finalcam');
  }
  function castOf(K, a) {
    let c = K.cast.get(a); if (c) return c;
    const { wids, teams } = K.clip, m = a.isPlayer ? stand('extra', teams.get(a), wids.get(a) || 'rifle', a) : a.model;
    K.cast.set(a, c = { m, r: null, dead: false, own: a.isPlayer ? null : { team: a.team, wid: a.weaponId }, st: {} });
    if (m && !a.isPlayer) { if (teams.get(a) && teams.get(a) !== m.team) m.setTeam(teams.get(a)); if (wids.get(a) && wids.get(a) !== m.weaponId) m.setWeapon?.(wids.get(a), a.camo, a.attOf?.(wids.get(a))); m.reset(); }
    return c;
  }
  const fallFrom = (r, p) => { v1.set(r.x - p.x, 0, r.z - p.z); if (v1.lengthSq() < 1e-4) v1.set(0, 0, 1); v1.normalize().applyAxisAngle(UP, -r.yaw); return Math.atan2(v1.x, v1.z); };
  function playCast(K, sm, rdt, dt, frozen) {
    for (const a of ctx.actors || []) {
      const live = a.model?.root; if (live && !K.roots.has(live)) K.roots.set(live, { a, v: live.visible });
      if (a === K.killer || a === K.victim) { if (live) live.visible = false; continue; }
      if (!live && !a.isPlayer) continue;
      const c = castOf(K, a), root = c.m?.root; if (!root) continue;
      const shot = K.impact && K.kills.some(k => k.victim === a && k.t > K.t1 - 1e-3), r = shot ? null : lerpActor(sm, a, tmp); // same blast as the last victim
      if (r) { if (c.dead) { c.m.reset(); c.dead = false; } c.r = Object.assign(c.r || {}, r); }
      else if (c.r && !c.dead) { c.dead = true; c.m.kill(fallFrom(c.r, shot && K.nade ? K.nade.pts.at(-1).p : K.k)); }
      root.visible = !!c.r;
      const step = c.dead && K.phase === 'hold' ? dt * 0.8 : rdt; // no pose while the world is frozen
      if (c.r && (step > 0 || !c.posed)) { c.posed = true; if (c.dead) { c.r.spd = 0; } c.m.pose(poseOf(c.r, Math.max(step, 1e-3), !!c.fired, c.st)); c.fired = false; }
    }
    for (const o of ctx.camera.children) if (o.isGroup) { if (!K.hidden.has(o)) K.hidden.set(o, o.visible); o.visible = false; } // weapon in hand (not the lights)
    while (K.booms.length && K.booms[0].t1 <= K.T) { const n = K.booms.shift(); boom(n.pts.at(-1).p.clone(), n.strike); }
  }
  function endFinal(K) {
    for (const [a, c] of K.cast) {
      if (!c.own || !c.m) continue;
      if (!a.alive) { c.m.root.visible = false; continue; } // his corpse is not where he fell in the replay
      if (c.m.team !== c.own.team) c.m.setTeam(c.own.team); if (c.m.weaponId !== c.own.wid) c.m.setWeapon?.(c.own.wid, a.camo, a.att); if (c.dead) c.m.reset();
    }
    for (const [o, v] of K.hidden) o.visible = v;
    hudRoot.classList.remove('is-finalcam'); document.body.classList.remove('nv-finalcam');
  }
  function stop() {
    if (!kc) return;
    const K = kc; kc = null; ctx.replay = null;
    if (K.final) endFinal(K);
    if (K.fp) rig.hide(K.fp);
    for (const [m, s] of K.roots) { m.visible = K.final && !s.a.alive ? false : s.v; try { if (s.a.alive && s.a.poseState) s.a.model.pose(s.a.poseState(0)); } catch { /* bots module changed */ } }
    for (const s of Object.values(stands)) s.root.visible = false;
    bullets.clear();
    for (const m of [foeEl, youEl, nadeEl]) m.style.opacity = 0;
    const cam = ctx.camera, fov = ctx.fovHip || 75; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    el.classList.remove('on', 'slow', 'eyes'); hudRoot.classList.remove('is-killcam');
    if (ctx.player) ctx.player._specSnap = true; // spectator camera snaps instead of sliding from the replay
  }

  // ---------------------------------------------------------------- replayed shots
  const fx = fn => { const r = ctx.replay; if (!r || !ctx.effects) return; r.mute = false; try { fn(ctx.effects); } finally { r.mute = true; } };
  const muzzleOf = (st, r, out) => (st?.muzzle?.getWorldPosition ? st.muzzle.getWorldPosition(out) : out.set(r.x, r.y + 1.4, r.z));
  function sound(K, pos, slow, att) {
    const snd = WEAPONS[K.wid]?.sound;
    try { ctx.audio?.play?.(silent(att) ? 'silenced' : snd?.name || (K.wid === 'sniper' ? 'sniper' : 'rifle'), { pos, occlude: false, gain: 0.9 * (snd?.gain ?? 1), prio: 4, max: 4, send: 0.3, pitchVar: 0.03, rate: (snd?.rate ?? 1) * (slow ? 0.75 : 1) }); } catch { /* audio not ready */ }
  }
  function boom(p, strike) {
    fx(e => (strike ? e.shell : e.frag)?.(p)); try { ctx.audio?.play?.('explosion', { pos: p, gain: 0.7, prio: 5 }); } catch { /* audio not ready */ }
  }
  function splash(b, hit) { // where a bullet lands: blood on a hit, a puff on the wall behind a miss
    const dir = V().subVectors(b.to, b.from).normalize();
    if (hit) return fx(e => e.blood?.(b.to.clone(), dir));
    const w = ctx.physics?.raycast?.(V().copy(b.to).addScaledVector(dir, -0.4), dir, 0.8);
    if (w) fx(e => e.impact?.(w.point.clone(), w.normal.clone(), w.collider?.material || 'concrete'));
  }
  function fire(K, s) {
    const mine = s.shooter === K.victim, foe = s.shooter === K.killer, from = V();
    if (foe) { if (K.eyes) barrel(K, from); else muzzleOf(K.foe, K.k, from); K.foeFired = true; sound(K, from.clone(), false, s.att); }
    else if (mine) { muzzleOf(K.you, K.y, from); K.youFired = true; }
    else if (s.origin) { from.copy(s.origin); const c = K.cast?.get(s.shooter); if (c) { c.fired = true; if (s.shooter.isPlayer && c.r) muzzleOf(c.m, c.r, from); } } else return;
    const to = s.end ? s.end : (d => ctx.physics?.raycast?.(from, d, 120)?.point || V().copy(from).addScaledVector(d, 120))(s.dir);
    const L = from.distanceTo(to);
    bullets.spawn({ from, to, dur: Math.max(0.05, L / KC.SPEED), color: foe ? K.col.foe : mine ? K.col.you : COL.other, width: foe ? 5 : mine ? 3.5 : 2.2, life: foe ? 0.9 : 0.35, onHit: b => splash(b, s.hit) });
    if (foe && K.eyes) rig.fire(K.fp); else if ((foe || mine) && !noFlash(s.att)) fx(e => e.muzzleFlash?.(from.clone(), V().subVectors(to, from).normalize()));
  }

  // ---------------------------------------------------------------- one frame
  const tmp = {}, stFoe = {}, stYou = {}, stBot = {};
  function play(dt) {
    const K = kc; K.clock += dt;
    let rdt = 0; // recorded time that goes by
    if (K.phase === 'lead') {
      rdt = Math.min(K.t1 - K.T, dt * (K.t1 - K.T < K.slow + 1e-6 ? 0.5 : K.rate)); K.T += rdt;
      if (K.cuts?.length && K.T >= K.cuts[0].from) {
        K.T = K.cuts.shift().to; K.snap = true; bullets.clear(); cutEl.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out' });
        while (K.shotIdx < K.shots.length && K.shots[K.shotIdx].t <= K.T) K.shotIdx++;
        while (K.booms.length && K.booms[0].t1 <= K.T) K.booms.shift();
      }
      if (K.t1 - K.T < 1e-4) { K.phase = K.frag || K.melee ? 'hold' : 'flight'; K.pt = 0; K.impact = false; }
    } else K.pt += dt;
    const sm = sample(K.clip.frames, Math.min(K.T, K.t1 - 1e-4));
    if (lerpActor(sm, K.killer, tmp)) Object.assign(K.k, tmp);
    if (lerpActor(sm, K.victim, tmp)) Object.assign(K.y, tmp);
    const frozen = K.phase !== 'lead';
    // --- the others, at their recorded place; hidden if they were not alive there at that time
    if (K.final) playCast(K, sm, rdt, dt, frozen);
    else if (!frozen || K.snap) for (const a of ctx.actors || []) {
      const m = a.model?.root; if (!m || a.isPlayer) continue;
      if (!K.roots.has(m)) K.roots.set(m, { a, v: m.visible });
      const r = a === K.killer ? null : lerpActor(sm, a, tmp);
      if (!a.alive) { if (a === K.killer || r) m.visible = false; else m.visible = K.roots.get(m).v; continue; } // a corpse lies there only once he is dead
      m.visible = !!r;
      if (r && a.poseState && a.model.pose) a.model.pose(poseOf(r, rdt, false, stBot));
    }
    camera(K, dt); // before the shots: they leave from the weapon on screen
    // --- shots recorded since the last frame, the fatal one apart
    while (K.shotIdx < K.shots.length && K.shots[K.shotIdx].t <= K.T + 1e-4) {
      const s = K.shots[K.shotIdx++]; if (s.t < K.t1 - 1e-3) fire(K, s);
    }
    // --- the two stand-ins
    const you = K.you, foe = K.foe;
    // no pose while the world is frozen: with dt = 0 the mixer leaves the bones alone and the pose would add up on itself
    while (K.blows?.length && K.T >= K.blows[0].t - 0.13) { K.blows.shift(); if (K.eyes && !frozen) rig.swing(K.fp); } // earlier kills of the run
    if (K.melee && !K.swung && K.t1 - K.T < 0.13) { K.swung = K.foeFired = true; if (K.eyes) rig.swing(K.fp); } // the arm starts before the blow lands
    if (foe && (!frozen || !K.still || K.melee)) {
      K.still = frozen; foe.root.visible = !K.eyes && !K.self; foe.pose(poseOf(K.k, Math.max(K.melee && frozen ? dt * 0.6 : rdt, 1e-3), K.foeFired || (frozen && !K.frag && !K.melee), stFoe)); K.foeFired = false;
    }
    if (frozen && !K.frag && !K.melee && !K.fatal) {
      const from = K.eyes ? barrel(K, V()) : muzzleOf(foe, K.k, V());
      K.fatal = bullets.spawn({ from, to: K.end, color: K.col.foe, width: 7, keep: true, onHit: b => splash(b, true) });
      if (K.eyes) rig.fire(K.fp); else if (!noFlash(K.att)) fx(e => e.muzzleFlash?.(from.clone(), V().subVectors(K.end, from).normalize()));
      sound(K, from.clone(), true, K.att);
    }
    if (K.phase === 'flight') { K.fatal.p = Math.min(1, K.pt / K.flight); if (K.fatal.p >= 1) { K.phase = 'hold'; K.pt = 0; } }
    if (K.phase === 'hold' && !K.impact) {
      K.impact = true;
      if (K.melee) { fx(e => e.blood?.(K.chest.clone(), V().subVectors(K.chest, K.eyeK).normalize())); try { ctx.audio?.play?.('stab', { pos: K.chest, gain: 0.9, prio: 5 }); } catch { /* audio not ready */ } }
      if (K.frag && (!K.self || K.nade)) { const p = (K.nade?.pts.at(-1).p || K.chest).clone(); if (K.blade) fx(e => e.blood?.(p, V().subVectors(p, K.eyeK).normalize())); else boom(p, K.strike); }
      const o = K.frag && K.nade ? K.nade.pts.at(-1).p : K.eyeK;
      you?.kill(fallFrom(K.y, o));
    }
    if (you && K.phase !== 'flight') { you.root.visible = true; you.pose(poseOf(K.y, K.phase === 'hold' ? dt * 0.8 : rdt, K.youFired, stYou)); K.youFired = false; }
    grenade(K);
    bullets.update(dt);
    marks(K);
    progEl.style.transform = `scaleX(${Math.min(1, K.clock / K.total).toFixed(3)})`;
    el.classList.toggle('slow', !K.frag && (K.phase === 'flight' || (K.phase === 'lead' && K.t1 - K.T < K.slow)));
    if (K.phase === 'hold' && K.pt >= K.hold) stop(); else K.snap = false;
  }

  // ---------------------------------------------------------------- the killer's eyes
  function eyesOf(K) {
    const wid = K.gun?.wid || (K.frag || K.melee ? /* melee: the knife, or the gun he kept in hand (weapon/quickknife.js) */ K.clip.wids.get(K.killer) : K.wid);
    K.mine = K.shots.filter(s => s.shooter === K.killer); K.vy = K.k.yaw; K.vp = K.k.pitch;
    return rig.newState(rig.widOf({ weaponId: wid }), K.team, K.mine.findLast(s => s.wid === wid)?.att ?? null, camoFor(ctx, K.killer, wid), camoFor(ctx, K.killer, 'knife'));
  }
  const barrel = (K, out) => { // muzzle on screen; through the scope the bullet leaves from just under the eye
    const m = K.fp.kit?.vm?.muzzle; if (m && !K.fp.scoped) return rig.vmWorld(m, out);
    ctx.camera.getWorldDirection(v1); out.copy(ctx.camera.position).addScaledVector(v1, 0.6); out.y -= 0.08; return out;
  };
  const near = (dt, span) => smooth(1 - Math.abs(dt) / span), goal = V(), at = {};
  // point the killer looks at -> goal; returns how much (0: his own recorded view), and says if he aims
  function gaze(K, sm) {
    const y = K.y, bot = !(K.k.ads >= 0), left = K.t1 - K.T;
    K.aims = bot ? false : K.k.ads > 0.4;
    if (K.phase === 'hold') { // follows the body to the ground
      K.aims = K.fp.ads > 0.5 && rig.isScoped(K.fp); /* the scope stays on him */ goal.copy(K.melee ? K.chest : K.end); v1.set(y.x, y.y + 0.45, y.z); goal.lerp(v1, 0.75 * smooth((K.pt - 0.1) / 0.8)); return 1;
    }
    if (K.phase === 'flight') { goal.copy(K.end); K.aims = rig.isScoped(K.fp) && (bot || K.aims); return 1; } // iron sights are lowered: the gun would hide the bullet and its target
    let w = 0;
    if (bot && K.melee) { w = near(left, 0.8); goal.set(y.x, y.y + y.h * 0.72, y.z); return w; }
    if (bot) {
      let prev = null, next = null; for (const s of K.mine) { if (s.t <= K.T) prev = s; else { next = s; break; } }
      const a = prev ? K.T - prev.t : 9, b = next ? next.t - K.T : 9, s = a < b ? prev : next;
      if (s) {
        w = near(Math.min(a, b), KC.AIM); K.aims = b < 0.45 || a < 0.4;
        const q = s.target && lerpActor(sm, s.target, at); if (q) goal.set(q.x, q.y + q.h * 0.72, q.z); else if (s.end) goal.copy(s.end); else w = 0;
      }
    }
    if (!K.frag && left < 0.3) { const f = smooth(1 - left / 0.3); if (w > 0.01) goal.lerp(K.end, f); else goal.copy(K.end); w = Math.max(w, f); } // the last shot, exactly
    return w;
  }
  function eyes(K, dt, sm) {
    const k = K.k, w = gaze(K, sm), ey = k.y + Math.max(1, k.h - 0.15), turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
    let yaw = k.yaw, pitch = k.pitch;
    if (w > 0) { const dx = goal.x - k.x, dy = goal.y - ey, dz = goal.z - k.z, d = Math.hypot(dx, dz); if (d > 0.2) { yaw += turn(yaw, Math.atan2(-dx, -dz)) * w; pitch += (clamp(Math.atan2(dy, d), -1.2, 1.2) - pitch) * w; } }
    const f = K.snap ? 1 : Math.min(1, dt * (K.phase === 'hold' ? 9 : 22)); K.vy += turn(K.vy, yaw) * f; K.vp += (pitch - K.vp) * f;
    st1.x = k.x; st1.y = k.y; st1.z = k.z; st1.h = k.h; st1.yaw = K.vy; st1.pitch = K.vp; st1.spd = K.phase === 'lead' ? k.spd : 0;
    rig.drive(K.fp, st1, K.aims && K.fp.wid !== 'knife', dt, K.phase === 'lead' ? k.reload : -1);
    if (K.phase !== 'lead' && !K.fp.scoped) { // far away: a slight zoom, so that the victim can be read
      const cam = ctx.camera, z = 2 * THREE.MathUtils.radToDeg(Math.atan(1.8 / (2 * Math.max(K.dist3, 1) * KC.SIZE))), to = Math.min(cam.fov, clamp(z, 16, 75));
      K.zoom = Math.min(1, (K.zoom || 0) + dt / 0.35); cam.fov += (to - cam.fov) * smooth(K.zoom); cam.updateProjectionMatrix();
    }
    el.classList.toggle('dot', K.fp.ads < 0.5 && !K.melee && K.phase !== 'hold');
    ctx.camera.updateMatrixWorld();
  }
  const st1 = {};

  // the one to watch: the last victim, or in a run of kills the next one to fall (a moment longer once he is down)
  function aim(K) {
    const k = K.kills.length > 1 && K.phase === 'lead' ? K.kills.find(q => q.t > K.T - 0.35) : null;
    return (K.aimed = !k || k.victim === K.victim ? K.y : K.cast?.get(k.victim)?.r || K.y);
  }
  function camera(K, dt) {
    const cam = ctx.camera; aim(K);
    const on = !!K.fp && !(K.blast && K.T >= K.blastFrom);
    if (on !== K.eyes) { K.eyes = on; el.classList.toggle('eyes', on); if (on) rig.show(K.fp); else if (K.fp) rig.hide(K.fp); }
    if (on) return eyes(K, dt, sample(K.clip.frames, Math.min(K.T, K.t1 - 1e-4)));
    if (!K.blast) return;
    cam.position.copy(K.blast.pos); cam.up.set(0, 1, 0); cam.lookAt(K.blast.look);
    if (cam.fov !== 62) { cam.fov = 62; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }
  function grenade(K) { // arc of the throw, one trail segment per recorded point
    if (!K.nade) return;
    const P = K.nade.pts; K.ni ??= Math.max(1, P.findIndex(p => p.t >= K.t0));
    while (K.ni < P.length && P[K.ni].t <= K.T + 1e-3) { const b = bullets.spawn({ from: P[K.ni - 1].p, to: P[K.ni].p, color: COL.frag, width: 6, life: 2.2, dur: 0.001 }); b.age = 1; K.ni++; }
  }
  // names above the two soldiers, on screen even through a wall; `edge`: kept on the border of the screen, on his side
  function mark(m, x, y, z, on, edge = false) {
    v1.set(x, y, z).applyMatrix4(ctx.camera.matrixWorldInverse); const behind = v1.z > -0.1;
    if (behind) v1.z = Math.min(-0.1, -v1.z); // mirrored: keeps left / right
    v1.applyMatrix4(ctx.camera.projectionMatrix); if (behind) v1.y = -1;
    const off = behind || Math.abs(v1.x) > 0.98 || Math.abs(v1.y) > 1, ok = on && (!off || edge);
    m.style.opacity = ok ? 1 : 0; m.classList.toggle('off', off);
    if (ok) m.style.transform = `translate(${((clamp(v1.x, -0.88, off ? 0.4 : 0.98) * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-clamp(v1.y, off ? -0.6 : -1, 0.68) * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`;
  }
  function marks(K) {
    mark(foeEl, K.k.x, K.k.y + K.k.h + 0.22, K.k.z, !K.eyes && !K.self, true);
    const y = K.aimed || K.y, who = K.kills.find(k => k.victim !== K.victim && K.cast?.get(k.victim)?.r === y)?.victim || K.victim;
    if (who !== K.named) { K.named = who; youEl.firstChild.textContent = who.isPlayer ? 'VOUS' : who.name || 'Ennemi'; }
    mark(youEl, y.x, y.y + y.h + 0.22 - (K.impact ? smooth(K.pt / 1.3) * 1.3 : 0), y.z, true);
    const P = K.nade?.pts, g = P?.[Math.min(P.length - 1, (K.ni ?? 1) - 1)]?.p;
    mark(nadeEl, g?.x ?? 0, (g?.y ?? 0) + 0.25, g?.z ?? 0, !!g && K.T >= K.nade.t0 && !K.impact);
  }

  return {
    get active() { return !!kc; },
    get state() { return kc; }, // tests
    get best() { return best; },
    get lastKill() { return lastKill; },
    playBest, playRound, abort,
    update(dt) {
      if (ctx.paused) return;
      const p = ctx.player, input = ctx.input;
      if (kc && !kc.final && ctx.nuke?.viewing) stop();
      if (p?.alive) { if (kc && !kc.final) stop(); pending = null; hp = p.health; if (hp >= 100 && hurt.size) hurt = new Map(); }
      if ((recAcc += dt) >= 1 / HZ) { recAcc = 0; record(); }
      if (cand || lastCand) keepKills();
      const jump = !!input?.jump, pressed = input?.firePressed || (jump && !jumpHeld);
      jumpHeld = jump;
      if (pending && (pending.wait -= dt) <= 0) { const q = pending; pending = null; hurt = new Map(); start(q); }
      if (kc) { if (pressed && (!kc.final || kc.clock > 0.5)) stop(); // final: not the last shots of the match
        else play(dt); }
    },
  };
}
