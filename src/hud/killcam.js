// Killcam: the last moments before the player's death, seen from behind the killer's shoulder, with the player in frame.
// 1. lead: the recorded action, the killer's bullets fly slowly enough to be followed (hud/bullets.js);
// 2. flight: the world freezes on the fatal shot while its bullet crosses to the player (from far away the camera follows it);
// 3. hold: the player falls, the line of the shot stays.
// The whole replay fits in the respawn delay of the mode, so the fatal shot is always shown. A death by a blast (frag,
// mortar shell) shows its arc from a place that sees the blast. Why not through the killer's eyes: see docs/decisions/killcam.md.
// Self-contained recorder: ring buffer of actor transforms (30 Hz, preallocated) + every shot with its real end point.
// While it plays, ctx.replay is set: live bots do not pose their model, live shots make no effect or sound.
import { ARSENAL } from '../weapon/arsenal.js';
import { iconFor } from './weaponicons.js';
import { WEAPONS } from '../weapon/index.js';
import { createBullets } from './bullets.js';
import { SoldierModel } from '../soldiers/index.js';

const HZ = 30, SPAN = 5.5, SLOTS = Math.ceil(HZ * SPAN) + 2, MAXA = 100, F = 8; // x y z yaw pitch height(0 = dead) reload ready
export const KC = {
  DELAY: 0.6,                // s between the death and the replay
  LEAD: 2.6, LEAD_FRAG: 3,   // s of history shown at most
  SLOW: 0.4,                 // last recorded seconds before the shot, at half speed
  HOLD: 1.6, HOLD_MIN: 0.8,  // s after the impact
  MARGIN: 0.2,               // s kept before the respawn
  SPEED: 110,                // m/s of the replayed bullets
  FOLLOW: 16,                // m: the camera follows the fatal bullet beyond this distance
};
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
    <div class="tag"><i></i>KILLCAM</div>
    <div class="info"><div class="k">ÉLIMINÉ PAR</div><div class="who"></div><div class="wpn"></div><div class="row"></div><div class="also"></div><div class="prog"><i></i></div></div>
    <div class="skip"><kbd>ESPACE</kbd> / <kbd>CLIC</kbd> PASSER</div>`;
  hudRoot.querySelector('.nv-game')?.appendChild(el);
  const $ = s => el.querySelector(s);
  const whoEl = $('.who'), rowEl = $('.row'), wpnEl = $('.wpn'), alsoEl = $('.also'), progEl = $('.prog i'), foeEl = $('.mk.foe'), youEl = $('.mk.you'), nadeEl = $('.mk.nade');

  // ---------------------------------------------------------------- stand-ins and bullets
  // The killer and the player are played by two soldiers of our own: the real killer may be dead, respawned or rearmed by now.
  const stands = {};
  const stand = (key, team, weapon) => {
    try {
      const s = stands[key] ||= Object.assign(new SoldierModel(team, ctx), {});
      if (!s.root.parent) ctx.scene.add(s.root);
      s.setTeam(team); s.reset(); s.setWeapon?.(weapon); s.root.visible = false;
      return s;
    } catch (e) { console.warn('[killcam] soldier', e); return null; }
  };
  const bullets = createBullets(ctx);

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
    }
    for (const n of nades) if (n.t1 == null) n.pts.push({ t: ctx.time, p: n.g.pos.clone() });
  }
  const pushShot = s => { shots.push(s); if (shots.length > 600) shots.splice(0, 200); };
  ctx.events.on('bot:fire', ({ bot, hit, target, origin, end } = {}) => { if (bot) pushShot({ t: ctx.time, shooter: bot, hit: !!hit, target, origin, end }); });
  ctx.events.on('weapon:fire', ({ dir } = {}) => { if (dir) pushShot({ t: ctx.time, shooter: ctx.player, hit: false, dir: dir.clone() }); });
  ctx.events.on('grenade:throw', ({ actor, kind, pos } = {}) => {
    const g = kind === 'frag' && ctx.grenades?.projectiles.at(-1); if (!g) return;
    nades = nades.filter(n => ctx.time - n.t0 < 8); nades.push({ owner: actor, t0: ctx.time, t1: null, g, pts: [{ t: ctx.time, p: pos.clone() }] });
  });
  ctx.events.on('grenade:frag', ({ pos } = {}) => { // popped: the one that is no longer flying
    const flying = ctx.grenades?.projectiles || [];
    for (const n of nades) if (n.t1 == null && !flying.includes(n.g)) { n.t1 = ctx.time; n.pts.push({ t: ctx.time, p: pos.clone() }); }
  });

  // mortar shell (game/strike.js, before its damage): kept as a throw that falls from the sky
  ctx.events.on('strike:impact', ({ pos } = {}) => {
    if (!pos) return; const t = ctx.time, N = 12, pts = [];
    for (let i = 0; i <= N; i++) { const k = 1 - i / N; pts.push({ t: t - k * 0.5, p: V().set(pos.x + 14 * k, pos.y + 45 * k, pos.z + 9 * k) }); }
    nades = nades.filter(n => t - n.t0 < 8); nades.push({ strike: true, t0: t - 0.5, t1: t, pts });
  });

  // ---------------------------------------------------------------- the death
  let kc = null, pending = null, jumpHeld = false, lastHit = {}, hp = 100;
  let hurt = new Map(); // attacker -> {n, dmg} during this life
  ctx.events.on('player:damaged', ({ amount = 0, attacker } = {}) => {
    const dmg = Math.min(amount, hp); hp -= dmg; if (!attacker || attacker === ctx.player) return;
    const h = hurt.get(attacker) || { n: 0, dmg: 0 }; h.n++; h.dmg += dmg; hurt.set(attacker, h);
  });
  // sent just before 'player:died'
  ctx.events.on('actor:killed', ({ victim, headshot, weapon } = {}) => { if (victim?.isPlayer) lastHit = { /* frag: any blast */ hs: !!headshot, strike: weapon === 'strike', frag: weapon === 'frag' || weapon === 'strike', wid: weapon }; });
  ctx.events.on('player:died', ({ killer } = {}) => {
    if (!killer || killer.isPlayer || killer.isZombie || !killer.position || ctx.game?.phase === 'over') return;
    pending = { killer, team: killer.team, at: ctx.time, wait: KC.DELAY, dist: Math.round(killer.position.distanceTo(ctx.player.position)), hp: Math.max(0, Math.round(killer.health ?? 100)), ...lastHit, hurt };
    record(); // the exact moment of the shot
  });
  const abort = () => { pending = null; stop(); };
  for (const e of ['round:start', 'player:respawn', 'match:end']) ctx.events.on(e, abort);

  // ---------------------------------------------------------------- reading the buffer
  function sample(t) {
    let a = -1, b = -1;
    for (let k = 0; k < SLOTS; k++) {
      const i = (head - k + SLOTS) % SLOTS, s = buf[i];
      if (s.t < 0) break;
      if (s.t <= t) { a = i; break; }
      b = i;
    }
    if (a < 0) a = b; if (b < 0) b = a;
    const A = buf[a], B = buf[b];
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
    out.reload = da[oa + 6]; out.ready = mix(7);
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
  // over the shoulder of `h` (head) towards `to`; shortened in front of walls. Returns the free share of the wanted arm.
  function shoulder(h, to, c, out) {
    const f = v1.subVectors(to, h); f.y = clamp(f.y, -0.35 * Math.hypot(f.x, f.z), 0.35 * Math.hypot(f.x, f.z)); f.normalize();
    v2.crossVectors(f, UP).normalize();
    v3.set(0, 0, 0).addScaledVector(f, -c.back).addScaledVector(v2, c.side); v3.y += c.up;
    return arm(h, v3, out);
  }
  function arm(from, off, out) {
    const L = off.length(); off.divideScalar(L);
    const w = ctx.physics?.raycast?.(from, off, L + 0.25), d = w ? Math.max(0.05, w.distance - 0.25) : L;
    out.copy(from).addScaledVector(off, Math.min(L, d)); return Math.min(1, d / L);
  }
  const sees = (a, b) => (ctx.physics?.lineOfSight?.(a, b) ?? true) ? 1 : 0;
  function pickShoulder(h, to, end) { // the one with room behind the killer and the point hit in sight (the chest may be behind cover)
    let best = null, bs = -1; const p = V();
    for (const back of [2.7, 1.9]) for (const up of [0.35, 0.95]) for (const side of [0.85, -0.85]) {
      const c = { back, up, side }, free = shoulder(h, to, c, p), s = sees(p, end) * 2 + sees(p, to) * 0.5 + free + (back > 2 ? 0.3 : 0) + (up < 0.5 ? 0.15 : 0) + (side > 0 ? 0.05 : 0);
      if (free > 0.45 && s > bs) { bs = s; best = c; }
    }
    return best; // null: no room at all, seen from the killer's eyes
  }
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
    const killer = p.killer, pl = ctx.player, t1 = p.at, sm1 = sample(t1 - 1e-4);
    const oldest = buf.reduce((m, s) => (s.t >= 0 && s.t < m ? s.t : m), Infinity);
    const k1 = lerpActor(sm1, killer, {}) || { x: killer.position.x, y: killer.position.y, z: killer.position.z, yaw: killer.yaw ?? 0, pitch: 0, h: 1.8, spd: 0, vx: 0, vz: 0, reload: -1, ready: 1 };
    const y1 = lerpActor(sm1, pl, {}); if (!y1) return;
    const nade = p.frag ? nades.findLast(n => (p.strike ? n.strike : n.owner === killer) && n.t1 != null && Math.abs(n.t1 - t1) < 0.1) : null;
    const shot = p.frag ? null : shots.findLast(s => s.shooter === killer && s.target === pl && s.hit && Math.abs(s.t - t1) < 0.05);
    // time budget: everything fits before the respawn
    const back = [pl.ffa, pl.ctf, pl[ctx.game?.mode]].map(s => s?.respawnAt).filter(t => t > ctx.time);
    const budget = back.length ? Math.min(...back) - ctx.time - KC.MARGIN : Infinity;
    const eyeK = new THREE.Vector3(k1.x, k1.y + k1.h - 0.15, k1.z), chest = new THREE.Vector3(y1.x, y1.y + y1.h * 0.7, y1.z), dist = eyeK.distanceTo(chest);
    const flight = p.frag ? 0 : clamp(0.35 + dist * 0.013, 0.4, 1);
    const hold = clamp((budget - flight) * 0.36, KC.HOLD_MIN, KC.HOLD);
    const slow = p.frag ? 0 : KC.SLOW, room = budget - flight - hold - slow; // s of real time for the lead
    if (room < 0.2) return;
    const want = Math.min(p.frag ? KC.LEAD_FRAG : KC.LEAD, t1 - oldest), rate = p.frag ? clamp(want / room, 1, 1.6) : 1, t0 = t1 - Math.min(want, room * rate);
    const wid = WEAPONS[p.wid] ? p.wid : WEAPONS[killer.weaponId] ? killer.weaponId : 'rifle'; // the weapon of the kill: he may have changed since (Course aux armes)
    const K = kc = {
      ...p, wid, t0, t1, T: t0, rate, flight, hold, slow, dist3: dist, eyeK, chest, phase: 'lead', clock: 0, total: (t1 - t0) / rate + slow + flight + hold,
      shotIdx: shots.findIndex(s => s.t >= t0), roots: new Map(), end: shot?.end?.clone() || chest.clone(), nade,
      foe: stand('foe', p.team, p.frag ? (killer.weaponId || 'rifle') : wid), you: stand('you', pl.team, ctx.weapon?.current || 'rifle'),
      cam: p.frag ? null : pickShoulder(eyeK, chest, shot?.end || chest), blast: null, snap: true, k: k1, y: y1, foeFired: false, youFired: false, fatal: null,
    };
    if (p.frag) K.blast = pickBlast(nade ? nade.pts.at(-1).p : chest, chest, eyeK);
    ctx.replay = { mute: true };
    whoEl.textContent = killer.name || 'Ennemi'; foeEl.firstChild.textContent = killer.name || 'Ennemi'; foeEl.children[1].textContent = `à ${p.dist} m`;
    const W = WEAPONS[wid] || {}, A = ARSENAL[wid] || {}, me = p.hurt.get(killer), also = [...p.hurt].filter(([a]) => a !== killer).sort((a, b) => b[1].dmg - a[1].dmg);
    nadeEl.firstChild.textContent = p.strike ? 'OBUS' : 'GRENADE';
    wpnEl.innerHTML = p.strike ? `${ICONS.bomb}<div><b>Frappe de mortier</b><small>tir indirect</small></div>` : p.frag ? `${ICONS.frag}<div><b>Grenade</b><small>à fragmentation</small></div>`
      : `${iconFor(wid)}<div><b>${esc(W.name || A.name || 'NV-4')}</b><small>${esc(A.label || W.label || '')}</small></div>`;
    rowEl.innerHTML = `<span><b>${p.dist}</b> m</span>` + (me ? `<span>${p.frag ? '' : `<b>${me.n}</b> balle${me.n > 1 ? 's' : ''} · `}<b>${Math.round(me.dmg)}</b> dégâts</span>` : '') +
      `<span>${ICONS.cross}<b>${p.hp}</b> PV restants</span>${p.hs ? `<span class="hs">${ICONS.skull}<b>TÊTE</b></span>` : ''}`;
    alsoEl.innerHTML = also.length ? 'Aussi touché par ' + also.slice(0, 2).map(([a, h]) => `<b>${esc(a.name || 'Ennemi')}</b> (${Math.round(h.dmg)})`).join(', ') : '';
    el.classList.add('on'); hudRoot.classList.add('is-killcam');
  }
  function stop() {
    if (!kc) return;
    const K = kc; kc = null; ctx.replay = null;
    for (const [m, s] of K.roots) { m.visible = s.v; try { if (s.a.alive && s.a.poseState) s.a.model.pose(s.a.poseState(0)); } catch { /* bots module changed */ } }
    for (const s of Object.values(stands)) s.root.visible = false;
    bullets.clear();
    for (const m of [foeEl, youEl, nadeEl]) m.style.opacity = 0;
    const cam = ctx.camera, fov = ctx.fovHip || 75; if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    el.classList.remove('on', 'slow'); hudRoot.classList.remove('is-killcam');
    if (ctx.player) ctx.player._specSnap = true; // spectator camera snaps instead of sliding from the replay
  }

  // ---------------------------------------------------------------- replayed shots
  const fx = fn => { const r = ctx.replay; if (!r || !ctx.effects) return; r.mute = false; try { fn(ctx.effects); } finally { r.mute = true; } };
  const muzzleOf = (st, r, out) => (st?.muzzle?.getWorldPosition ? st.muzzle.getWorldPosition(out) : out.set(r.x, r.y + 1.4, r.z));
  function sound(K, pos, slow) {
    const snd = WEAPONS[K.wid]?.sound;
    try { ctx.audio?.play?.(snd?.name || (K.wid === 'sniper' ? 'sniper' : 'rifle'), { pos, occlude: false, gain: 0.9 * (snd?.gain ?? 1), prio: 4, max: 4, send: 0.3, pitchVar: 0.03, rate: (snd?.rate ?? 1) * (slow ? 0.75 : 1) }); } catch { /* audio not ready */ }
  }
  function splash(b, hit) { // where a bullet lands: blood on a hit, a puff on the wall behind a miss
    const dir = V().subVectors(b.to, b.from).normalize();
    if (hit) return fx(e => e.blood?.(b.to.clone(), dir));
    const w = ctx.physics?.raycast?.(V().copy(b.to).addScaledVector(dir, -0.4), dir, 0.8);
    if (w) fx(e => e.impact?.(w.point.clone(), w.normal.clone(), w.collider?.material || 'concrete'));
  }
  function fire(K, s) {
    const mine = s.shooter === ctx.player, foe = s.shooter === K.killer, from = V();
    if (foe) { muzzleOf(K.foe, K.k, from); K.foeFired = true; sound(K, from.clone(), false); }
    else if (mine) { muzzleOf(K.you, K.y, from); K.youFired = true; }
    else if (s.origin) from.copy(s.origin); else return;
    const to = s.end ? s.end : (d => ctx.physics?.raycast?.(from, d, 120)?.point || V().copy(from).addScaledVector(d, 120))(s.dir);
    const L = from.distanceTo(to);
    bullets.spawn({ from, to, dur: Math.max(0.05, L / KC.SPEED), color: foe ? COL.killer : mine ? COL.player : COL.other, width: foe ? 5 : mine ? 3.5 : 2.2, life: foe ? 0.9 : 0.35, onHit: b => splash(b, s.hit) });
    if (foe || mine) fx(e => e.muzzleFlash?.(from.clone(), V().subVectors(to, from).normalize()));
  }

  // ---------------------------------------------------------------- one frame
  const tmp = {}, stFoe = {}, stYou = {}, stBot = {}, camP = V(), look = V(), lookAt = V(), hd = V(), bp = V();
  function play(dt) {
    const K = kc; K.clock += dt;
    let rdt = 0; // recorded time that goes by
    if (K.phase === 'lead') {
      rdt = Math.min(K.t1 - K.T, dt * (K.t1 - K.T < K.slow + 1e-6 ? 0.5 : K.rate)); K.T += rdt;
      if (K.t1 - K.T < 1e-4) { K.phase = K.frag ? 'hold' : 'flight'; K.pt = 0; K.impact = false; }
    } else K.pt += dt;
    const sm = sample(Math.min(K.T, K.t1 - 1e-4));
    if (lerpActor(sm, K.killer, tmp)) Object.assign(K.k, tmp);
    if (lerpActor(sm, ctx.player, tmp)) Object.assign(K.y, tmp);
    const frozen = K.phase !== 'lead';
    // --- the others, at their recorded place; hidden if they were not alive there at that time
    if (!frozen || K.snap) for (const a of ctx.actors || []) {
      const m = a.model?.root; if (!m || a.isPlayer) continue;
      if (!K.roots.has(m)) K.roots.set(m, { a, v: m.visible });
      const r = a === K.killer ? null : lerpActor(sm, a, tmp);
      if (!a.alive) { if (a === K.killer || r) m.visible = false; else m.visible = K.roots.get(m).v; continue; } // a corpse lies there only once he is dead
      m.visible = !!r;
      if (r && a.poseState && a.model.pose) a.model.pose(poseOf(r, rdt, false, stBot));
    }
    // --- shots recorded since the last frame, the fatal one apart
    while (K.shotIdx >= 0 && K.shotIdx < shots.length && shots[K.shotIdx].t <= K.T + 1e-4) {
      const s = shots[K.shotIdx++]; if (s.t < K.t1 - 1e-3) fire(K, s);
    }
    // --- the two stand-ins
    const you = K.you, foe = K.foe;
    // no pose while the world is frozen: with dt = 0 the mixer leaves the bones alone and the pose would add up on itself
    if (foe && (!frozen || !K.still)) {
      K.still = frozen; foe.root.visible = !!(K.cam || K.blast); foe.pose(poseOf(K.k, Math.max(rdt, 1e-3), K.foeFired || (frozen && !K.frag), stFoe)); K.foeFired = false;
    }
    if (frozen && !K.frag && !K.fatal) {
      const from = muzzleOf(foe, K.k, V());
      K.fatal = bullets.spawn({ from, to: K.end, color: COL.killer, width: 7, keep: true, onHit: b => splash(b, true) });
      fx(e => e.muzzleFlash?.(from.clone(), V().subVectors(K.end, from).normalize()));
      sound(K, from.clone(), true);
    }
    if (K.phase === 'flight') { K.fatal.p = Math.min(1, K.pt / K.flight); if (K.fatal.p >= 1) { K.phase = 'hold'; K.pt = 0; } }
    if (K.phase === 'hold' && !K.impact) {
      K.impact = true;
      if (K.frag) { const p = (K.nade?.pts.at(-1).p || K.chest).clone(); fx(e => (K.strike ? e.shell : e.frag)?.(p)); try { ctx.audio?.play?.('explosion', { pos: p, gain: 0.7, prio: 5 }); } catch { /* audio not ready */ } }
      const o = K.frag && K.nade ? K.nade.pts.at(-1).p : K.eyeK;
      v1.set(K.y.x - o.x, 0, K.y.z - o.z); if (v1.lengthSq() < 1e-4) v1.set(0, 0, 1);
      v1.normalize().applyAxisAngle(UP, -K.y.yaw); you?.kill(Math.atan2(v1.x, v1.z));
    }
    if (you && K.phase !== 'flight') { you.root.visible = true; you.pose(poseOf(K.y, K.phase === 'hold' ? dt * 0.8 : rdt, K.youFired, stYou)); K.youFired = false; }
    camera(K, dt);
    grenade(K);
    bullets.update(dt);
    marks(K);
    progEl.style.transform = `scaleX(${Math.min(1, K.clock / K.total).toFixed(3)})`;
    el.classList.toggle('slow', !K.frag && (K.phase === 'flight' || (K.phase === 'lead' && K.t1 - K.T < K.slow)));
    if (K.phase === 'hold' && K.pt >= K.hold) stop(); else K.snap = false;
  }

  function camera(K, dt) {
    const cam = ctx.camera, k = K.k, y = K.y, to = look.set(y.x, y.y + y.h * 0.7, y.z); let fov;
    hd.set(k.x, k.y + k.h - 0.05, k.z);
    if (K.blast) { camP.copy(K.blast.pos); lookAt.copy(K.blast.look); fov = 62; }
    else {
      if (K.cam) shoulder(hd, to, K.cam, camP); else camP.copy(hd);
      lookAt.copy(to);
      const size = d => clamp(2 * THREE.MathUtils.radToDeg(Math.atan(1.8 / (2 * Math.max(d, 1) * 0.16))), 42, 58); // the player at ~16 % of the screen height
      fov = size(camP.distanceTo(to));
      if (K.dist3 > KC.FOLLOW && K.fatal) { // ride behind the fatal bullet, stop short of the player
        const b = K.fatal, L = b.len, f = v1.subVectors(b.to, b.from).normalize(), s = clamp(b.p * L - 2.4, 0, L - 5), w = smooth(b.p / 0.3);
        bp.copy(b.from).addScaledVector(f, s); v2.crossVectors(f, UP).normalize();
        arm(bp, v3.set(0, 0.3, 0).addScaledVector(v2, 0.45), bp);
        camP.lerp(bp, w); fov += (52 - fov) * smooth(b.p);
      }
    }
    if (K.snap || !K.camP) K.camP = camP.clone();
    else K.camP.lerp(camP, K.fatal && K.dist3 > KC.FOLLOW ? 1 : Math.min(1, dt * 10)); // smooths the killer's steps and wall contacts
    if (K.snap || !K.look) { K.look = lookAt.clone(); K.fov = fov; } else { K.look.lerp(lookAt, Math.min(1, dt * 10)); K.fov += (fov - K.fov) * Math.min(1, dt * 8); }
    cam.position.copy(K.camP); cam.up.set(0, 1, 0); cam.lookAt(K.look);
    if (Math.abs(cam.fov - K.fov) > 0.01) { cam.fov = K.fov; cam.updateProjectionMatrix(); }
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
    mark(foeEl, K.k.x, K.k.y + K.k.h + (K.cam ? -0.02 : 0.22), K.k.z, !!(K.cam || K.blast), true);
    mark(youEl, K.y.x, K.y.y + K.y.h + 0.22 - (K.impact ? smooth(K.pt / 1.3) * 1.3 : 0), K.y.z, true);
    const P = K.nade?.pts, g = P?.[Math.min(P.length - 1, (K.ni ?? 1) - 1)]?.p;
    mark(nadeEl, g?.x ?? 0, (g?.y ?? 0) + 0.25, g?.z ?? 0, !!g && K.T >= K.nade.t0 && !K.impact);
  }

  return {
    get active() { return !!kc; },
    get state() { return kc; }, // tests
    update(dt) {
      if (ctx.paused) return;
      const p = ctx.player, input = ctx.input;
      if (p?.alive) { if (kc) stop(); pending = null; hp = p.health; if (hp >= 100 && hurt.size) hurt = new Map(); }
      if ((recAcc += dt) >= 1 / HZ && !kc) { recAcc = 0; record(); }
      const jump = !!input?.jump, pressed = input?.firePressed || (jump && !jumpHeld);
      jumpHeld = jump;
      if (pending && (pending.wait -= dt) <= 0) { const q = pending; pending = null; hurt = new Map(); start(q); }
      if (kc) { if (pressed) stop(); else play(dt); }
    },
  };
}
