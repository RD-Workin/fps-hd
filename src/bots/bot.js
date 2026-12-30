// Bot actor: implements the Actor interface + combat AI (perception, human-like aim, bursts, strafing, cover,
// hunting) and executes the objective goal given by the team brain (brain.js).
import { botCamo } from './camos.js';
import { PERK } from '../gear/perks.js';
import { botAttach, tuned, perked } from './kits.js';
import { botClass } from './classes.js';
import { considerGear } from '../gear/bots.js';
import * as THREE from 'three';
import { SoldierModel, DIM } from '../soldiers/index.js';
import { SKILLS } from './skill.js';
import { nightSight, NIGHT_SIGHT } from './lamps.js';
import { foes, friends } from '../core/teams.js';
import { wound } from '../game/targets.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { STYLES, familyOf, onDuty, openMap } from './style.js';
import { QUIET, quietDamage } from '../weapon/attachments.js';
const NORMAL = SKILLS.normal;

export const DIFFICULTY = {
  reaction: [0.25, 0.55], accuracy: 0.55, trackMin: 0.35, trackTime: 1.4, damage: 25, headDamage: 60, headshotChance: 0.1,
  fov: 110 * Math.PI / 180, view: 70, hearing: 38, stepHearing: 11, sprint: 6.2, burst: [3, 6], shotInterval: 0.1, pause: [0.25, 0.6],
  mag: 30, reload: 2.4, run: 5.0, walk: 2.6, tac: 3.6, crouch: 1.7, turnRate: 7.5, falloffStart: 30,
  holdCone: 0.55, holdReact: 0.5, holdPreAim: 0.7, // holder's advantage (stationary + already facing): balance bench
};
// Sniper bots: single aimed shots, slow bolt, deadly at range, weak up close (hits: 85 body / 150 head)
export const SNIPER = {
  ...DIFFICULTY, accuracy: 0.6, damage: 85, headDamage: 150, headshotChance: 0.16, burst: [1, 1], shotInterval: 1.45, pause: [0.15, 0.5],
  mag: 5, reload: 3.0, falloffStart: 999, reaction: [0.35, 0.7],
};
// Arsenal (weapon/arsenal.js) -> bot weapon stats, built on top of DIFFICULTY / SNIPER. Bot damage keeps the bench
// ratio of the NV-4 (bots 25 body / 60 head for a 30-damage rifle) so the balance of the other modes carries over.
const ARSENAL_STATS = {};
export function botWeaponStats(id) {
  if (ARSENAL_STATS[id]) return ARSENAL_STATS[id];
  const d = ARSENAL[id]; if (!d) return null;
  const B = d.bot || {};
  let st;
  if (B.sniper) st = { ...SNIPER, ...(d.model ? { damage: B.damage, headDamage: B.headDamage, shotInterval: B.shotInterval, mag: B.mag, reload: B.reload } : {}) };
  else if (!d.model) st = DIFFICULTY; // NV-4
  else {
    st = { ...DIFFICULTY, damage: d.dmg * 25 / 30, headDamage: d.dmg * d.headMult * 0.6, mag: d.magSize, reload: d.reloadEmpty,
      shotInterval: B.interval ?? d.interval, burst: B.burst ?? DIFFICULTY.burst, accuracy: B.accuracy ?? DIFFICULTY.accuracy, rangeK: B.rangeK ?? 55 };
    if (d.burst) { st.salvo = d.burst.shots; st.pauseMin = d.burst.pause; st.pause = [d.burst.pause * 1.2, d.burst.pause * 2.4]; } // same bursts as the player's
    if (B.shotgun) { // 9 pellets: the share that lands falls with distance (one shot up close)
      const full = d.dmg * d.pellets * 25 / 30;
      st.dmgAt = (dist, head) => full * THREE.MathUtils.clamp(1.15 - dist / 14, 0.05, 1) * (head ? 1.4 : 1);
      st.rangeK = 999;
    }
  }
  st.pen = d.pen;
  return (ARSENAL_STATS[id] = st);
}
const UP = new THREE.Vector3(0, 1, 0);
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
let nextId = 1;
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// knife of the bots: m at which the arm starts, m it reaches, m of difference in height, s before it lands, s between two
const BLOW = { start: 1.45, reach: 1.6, up: 1.7, delay: 0.13, every: 1, dmg: 400 }, INF_RUN = 6.6;
// Weapon of the second slot (classes.js), s to change. near: marksman, m under which it comes out, over which the rifle comes back · far: the
// same the other way for a short weapon with Double arsenal · empty: m under which somebody out of rounds draws his pistol, given up over `drop`
const SIDEARM = { in: 10, out: 15, farIn: { smg: 28, shotgun: 20 }, farOut: 13, empty: 12, drop: 20, draw: 0.45 }, DEALT = ['gun', 'inf', 'zombie'];
const GIVEN = ['gun', 'inf']; // modes that give the weapons: no class at all
const STEPS = 14; // m within which somebody running up with a knife is noticed, even from behind

export class Bot {
  constructor(ctx, mgr, { name, team, ally, seat = name, level = null, luck = null }) { // seat, level, luck: multiplayer/identity.js
    this.ctx = ctx; this.mgr = mgr;
    this.id = 'bot' + nextId++; this.name = name; this.seat = seat; this.level = level; this.team = team; this.ally = !!ally; this.isPlayer = false; this.isBot = true;
    this.alive = true; this.health = 100; this.position = new THREE.Vector3(); this.velocity = new THREE.Vector3();
    this.radius = 0.35; this.height = 1.8; this.hasBomb = false; this.lastShotTime = -100; this.frozen = false;
    this.yaw = 0; this.pitch = 0; this.moveSpeed = 0; this.onGround = true;
    this.model = new SoldierModel(team, ctx); ctx.scene.add(this.model.root);
    this.hb = { head: new THREE.Vector3(), hips: new THREE.Vector3(), neck: new THREE.Vector3(), segs: [] };
    for (let i = 0; i < 9; i++) this.hb.segs.push({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.08 });
    this.luck = luck || [Math.random(), Math.random()]; this.camo = null;
    this.percT = Math.random() * 0.12; this.resetAI();
  }
  get skill() { return this.mgr.skillFor?.(this) ?? NORMAL; }
  get wstats() { return this.worn || this.ws || (this.weapon === 'sniper' ? SNIPER : DIFFICULTY); }
  attOf(id) { return GIVEN.includes(this.ctx.game?.mode) ? null : botAttach(id, this.skill.gear ?? 0, this.luck[1], this.luck[0]); }
  // 'rifle' | 'sniper', or any arsenal id (this.weaponId; this.weapon stays 'rifle' | 'sniper' for the AI / audio)
  // `swap`: from one weapon of his class to the other; otherwise a new weapon, and the class that goes with it
  setWeapon(id, swap = false) {
    const d = ARSENAL[id]; this.mainId = null; this.family = familyOf(d || { cat: id === 'sniper' ? 'sniper' : 'rifle' });
    this.weaponId = d ? id : id === 'sniper' ? 'sniper' : 'rifle';
    this.melee = id === 'knife'; if (this.melee) this.weaponId = id; // Infecté: no gun at all, see chase()
    this.weapon = d ? (d.cat === 'sniper' ? 'sniper' : 'rifle') : id === 'sniper' ? 'sniper' : 'rifle';
    this.weaponDef = d || null;
    this.ws = d?.model ? botWeaponStats(id) : null;
    if (!swap) { this.cls = this.melee || GIVEN.includes(this.ctx.game?.mode) ? null : botClass(this.weaponId); this.sideMag = null; }
    this.camo = botCamo(this.skill.camos, ...this.luck);
    this.att = this.melee ? null : this.attOf(this.weaponId); if (this.cls && !swap) this.cls.attach = this.att; this.worn = null; if (this.att) this.worn = tuned(this.wstats, this.weaponId, this.att); // what is seen on it is what it does
    if (this.cls) { const w = perked(this.wstats, this.ctx.perks?.of(this) || []); if (w !== this.wstats) this.worn = w; }
    this.noFlash = !!this.worn?.noFlash;
    this.model.setWeapon?.(this.weaponId, this.camo, this.att); this.mag = this.wstats.mag; this.reloadT = -1;
  }
  // how he plays it (style.js); one who does not know better plays it like an assault rifle, and so does everybody against zombies or knives
  get style() { return !['inf', 'zombie'].includes(this.ctx.game?.mode) && this.wits < (this.skill.craft ?? 1) ? STYLES[this.family] || STYLES.rifle : STYLES.rifle; }
  // The other weapon of his class: a marksman caught at close range, a short weapon that sees far with Double arsenal, a magazine that
  // runs dry in front of somebody. The first one comes back once it is over (its magazine is kept).
  sidearm(engaged, dist, t) {
    if (this.mainId) {
      if (engaged ? (this.why === 'near' ? dist < SIDEARM.out : this.why === 'far' ? dist > SIDEARM.farOut : dist < SIDEARM.drop) : t - this.targetSeenAt < 1.5) return;
      const mag = this.mainMag; this.sideMag = this.mag; this.setWeapon(this.mainId, true); this.mag = mag;
    } else {
      if (!this.cls || !engaged || DEALT.includes(this.ctx.game?.mode)) return;
      const other = this.cls.secondary, two = this.cls.perk2 === 'arsenal', skilled = this.wits < (this.skill.craft ?? 1);
      const why = this.family === 'sniper' ? (dist <= SIDEARM.in && this.style.duel === 'scope' ? 'near' : null)
        : two && skilled && dist > SIDEARM.farIn[this.family] ? 'far' : !two && skilled && this.mag <= 0 && dist < SIDEARM.empty ? 'empty' : null;
      if (!why) return;
      const id = this.weaponId, mag = this.mag, f = this.family; this.setWeapon(other, true); this.why = why; this.mainId = id; this.mainMag = mag;
      if (this.sideMag != null) this.mag = Math.min(this.sideMag, this.mag); if (why !== 'far') this.family = f;
    }
    this.burstLeft = 0; this.nextShot = Math.max(this.nextShot, t + SIDEARM.draw);
  }
  // another place 4 to 9 m away that still sees `at`, close enough to what he guards
  shiftSpot(at, goal) {
    const nav = this.mgr.nav, P = this.position, L = goal?.anchor, R = Math.min(goal?.huntRange ?? 25, 12); if (!nav) return null;
    for (let k = 0; k < 8; k++) {
      const p = nav.randomPointNear(P.x, P.z, 9, Math.random, 1, 6, P.y), d = p ? hdist(p, P) : 0; if (d < 4 || (L && hdist(p, L) > R)) continue;
      if (this.ctx.physics.lineOfSight(_a.set(p.x, P.y + 1.5, p.z), _b.set(at.x, (at.y || 0) + 1.3, at.z))) return { x: p.x, z: p.z, y: P.y };
    }
    return null;
  }
  get eyeHeight() { return this.height - 0.15; }
  getEyePosition(out = new THREE.Vector3()) { return out.copy(this.position).setY(this.position.y + this.eyeHeight); }

  resetAI() {
    this.wits = Math.random(); this.lurkUntil = 0; this.nest = null; this.nestGo = 0; this.nestShots = 0; this.nestMax = 3;
    this.mag = this.wstats.mag; this.reloadT = -1; this.target = null; this.targetSeenAt = -100; this.reactUntil = 0; this.trackStart = 0;
    this.lastKnown = null; this.lastKnownT = -100; this.alertT = -100; this.seen = new Map();
    this.burstLeft = 0; this.shotIdx = 0; this.nextShot = 0; this.aimHead = false;
    this.path = null; this.pathI = 0; this.pathGoal = null; this.repathT = 0; this.stuckT = 0; this.stuckN = 0; this.escape = null; this.stuckPos = this.position.clone();
    this.goal = null; this.prey = null; this.strikeAt = 0; this.stalled = 0; this.cover = null; this.coverUntil = 0; this.recoverUntil = 0; this.flank = null; this.trade = null; this.crowdT = 0; this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = 0;
    this.crouching = false; this.crouchUntil = 0; this.using = false; this.fired = false; this.scanPhase = Math.random() * 6;
    this.aimYaw = this.yaw; this.aimPitch = 0; this.lookYaw = this.yaw; this.ready = 0.3;
    // grenades: flash blindness, a throw being wound up, looking away from our own flash, push after a flash
    this.blindUntil = 0; this.blindAmt = 0; this.throwPlan = null; this.avertUntil = 0; this.avertYaw = 0; this.pushUntil = 0;
    this.lastThrowT = -100; this.nadeT = rand(0.5, 1.5); this.fleeUntil = 0; this.fleeTo = null;
  }
  // Infecté: runs at his prey and strikes. The blow lands a moment after the arm has started, on whoever is still there.
  chase(t) {
    const P = this.position, p = this.prey?.alive && foes(this, this.prey) ? this.prey : this.target, g = this.goal, ph = this.ctx.physics;
    if (this.strikeAt && t >= this.strikeAt) { this.strikeAt = 0; this.stab(); }
    if (!p?.alive) return { dest: g, look: null };
    let near = p, nd = hdist(p.position, P); // somebody else on the way is just as good
    for (const a of this.ctx.actors) if (a !== p && a.alive && foes(this, a)) { const d = hdist(a.position, P); if (d < Math.min(nd, 4)) { nd = d; near = a; } }
    const q = near.position, dy = q.y - P.y, see = nd < 14 && ph.lineOfSight(this.getEyePosition(_a), _b.copy(q).setY(q.y + 1.1));
    if (see && nd < BLOW.start && Math.abs(dy) < BLOW.up && t > this.nextShot && !this.strikeAt) { this.strikeAt = t + BLOW.delay; this.nextShot = t + BLOW.every; this.fired = true; this.protectedUntil = 0; this.ctx.events.emit('weapon:melee', { actor: this }); }
    const straight = see && nd < 6 && Math.abs(dy) < 0.6 && this.mgr.nav?.los(P.x, P.z, q.x, q.z, P.y);
    return { dest: straight ? { x: q.x, z: q.z, direct: true } : near === p && g ? g : { x: q.x, z: q.z, y: q.y }, look: see ? q : null, weave: see && nd > 7 };
  }
  stab() {
    const eye = this.getEyePosition(new THREE.Vector3()); let who = null, wd = BLOW.reach;
    for (const a of this.ctx.actors) {
      if (!a.alive || !foes(this, a) || Math.abs(a.position.y - this.position.y) > BLOW.up) continue;
      const d = hdist(a.position, this.position); if (d > wd || (d > 0.7 && Math.abs(angDiff(this.aimYaw, yawTo(a.position.x - this.position.x, a.position.z - this.position.z))) > 1) || !this.ctx.physics.lineOfSight(eye, _b.copy(a.position).setY(a.position.y + 1.1))) continue;
      wd = d; who = a;
    }
    if (!who) return;
    const pt = who.position.clone(); pt.y += 1.25; const dir = pt.clone().sub(eye).normalize();
    this.ctx.combat.applyDamage(who, BLOW.dmg, this, { fromPos: eye, pen: 1, weapon: 'knife' });
    this.ctx.effects?.blood?.(pt, dir); this.ctx.events.emit('knife:hit', { pos: pt, actor: who });
  }
  get blind() { return this.ctx.time < this.blindUntil; }
  // flash grenade (src/grenades): amount 0..1, blind until `until`
  onFlashed(amount, until) {
    this.blindUntil = Math.max(this.blindUntil, until); this.blindAmt = amount; this.seen.clear();
    this.throwPlan = null; this.burstLeft = 0; this.blindJitter = rand(-1, 1);
  }
  // a frag landed next to him (src/grenades): run out of the blast, out of its sight if there is cover
  dodge(pos, left) {
    if (this.using || this.blind || Math.random() > this.skill.dodge) return;
    const nav = this.mgr.nav; if (!nav) return;
    let best = null, bs = -Infinity;
    for (let k = 0; k < 12; k++) {
      const p = nav.randomPointNear(this.position.x, this.position.z, 7, Math.random, 1, 6, this.position.y); if (!p) continue;
      const run = Math.hypot(p.x - this.position.x, p.z - this.position.z); if (run > left * 5 + 1.5) continue;
      const s = Math.min(9, Math.hypot(p.x - pos.x, p.z - pos.z)) - run * 0.15 + (this.ctx.physics.lineOfSight(_a.copy(pos).setY(pos.y + 0.3), _b.set(p.x, this.position.y + 1, p.z)) ? 0 : 5);
      if (s > bs) { bs = s; best = p; }
    }
    if (best) { this.fleeTo = { x: best.x, z: best.z, y: this.position.y }; this.fleeUntil = this.ctx.time + left + 0.15; this.throwPlan = null; }
  }
  // Wind up a grenade throw toward `target` ({x, y?, z}); returns false if no throw reaches it.
  requestThrow(kind, target, opts = {}) {
    const G = this.ctx.grenades; if (!G || !this.alive || this.throwPlan || this.blind || !G.inventory(this)[kind]) return false;
    const s = G.solveThrow(this, kind, target, opts); if (!s) return false;
    const t = this.ctx.time;
    this.throwPlan = { kind, vel: s.vel, yaw: s.yaw, pitch: s.pitch, end: s.end, at: t + (opts.delay ?? 0) + rand(0.35, 0.55), expire: t + (opts.delay ?? 0) + 2.5, push: !!opts.push };
    this.lastThrowT = t;
    return true;
  }
  // Opportunistic grenades (every ~0.6 s): flash a corner where an enemy was just heard/seen before peeking it;
  // smoke the line of fire when hurt and falling back to cover.
  considerGrenades(engaged, goal) {
    const G = this.ctx.grenades, t = this.ctx.time; if (!G || this.throwPlan || this.using || t - this.lastThrowT < 7) return;
    if (goal?.kind === 'plant' && this.hasBomb) return;
    const inv = G.inventory(this);
    if (engaged && inv.smoke && this.health < 50 && G.teamReady(this.team, 'smoke', 6)) {
      const tp = this.target.position, d = tp.distanceTo(this.position);
      if (d > 10 && d < 45 && Math.random() < 0.45) {
        const k = THREE.MathUtils.clamp(rand(0.3, 0.45), 4 / d, 0.6);
        this.requestThrow('smoke', { x: this.position.x + (tp.x - this.position.x) * k, y: this.position.y, z: this.position.z + (tp.z - this.position.z) * k });
      }
      return;
    }
    // frag: an enemy dug in behind something, a few seconds after losing sight of him, no teammate around
    const nade = inv.frag ? 'frag' : 'sticky';
    if (!engaged && !this.ctx.bots.brain.relayPlay.saves(this) && inv[nade] && this.lastKnown && t - this.lastKnownT < 4 && G.teamReady(this.team, 'frag', 5) && Math.random() < 0.35) {
      const lk = this.lastKnown, d = Math.hypot(lk.x - this.position.x, lk.z - this.position.z);
      if (d > 11 && d < 28 && !this.ctx.physics.lineOfSight(this.getEyePosition(_a), _b.set(lk.x, (lk.y || 0) + 1.5, lk.z)) &&
        !this.ctx.actors.some(a => a.alive && friends(this, a) && a.position.distanceTo(lk) < 9) && this.requestThrow(nade, lk)) return;
    }
    if (!engaged && inv.flash && this.lastKnown && t - this.lastKnownT < 3 && G.teamReady(this.team, 'flash', 4) && Math.random() < 0.3) {
      const lk = this.lastKnown, d = Math.hypot(lk.x - this.position.x, lk.z - this.position.z);
      if (d < 7 || d > 24) return;
      if (this.ctx.physics.lineOfSight(this.getEyePosition(_a), _b.set(lk.x, (lk.y || 0) + 1.5, lk.z))) return; // in plain sight: just shoot
      this.requestThrow('flash', lk, { victimEye: new THREE.Vector3(lk.x, (lk.y || 0) + 1.6, lk.z), push: true });
    }
  }
  spawn(pos, yaw, team) {
    if (team) this.team = team; this.model.setTeam(this.team); // always: teams flip at half-time / side choice
    this.position.copy(pos); this.velocity.set(0, 0, 0); this.yaw = this.aimYaw = this.lookYaw = yaw; this.pitch = this.aimPitch = 0;
    if (this.mainId) this.setWeapon(this.mainId, true); this.sideMag = null;
    this.health = 100; this.shield = 0; this.alive = true; this.height = 1.8; this.hasBomb = false;
    this.resetAI(); this.model.reset(); this.model.root.visible = true;
    this.model.pose(this.poseState(0));
  }
  onDeath(killer) {
    this.using = false; this.velocity.set(0, 0, 0); this.moveSpeed = 0;
    const from = killer?.position || this.position; _a.subVectors(this.position, from); _a.y = 0;
    if (_a.lengthSq() < 1e-4) _a.set(Math.random() - 0.5, 0, Math.random() - 0.5);
    _a.normalize().applyAxisAngle(UP, -this.yaw);
    this.model.kill(Math.atan2(_a.x, _a.z) + rand(-0.35, 0.35));
  }
  // Called when hit by an enemy (bot shots + 'weapon:hit' from the player)
  onHit(attacker) {
    if (!this.alive || !attacker) return;
    this.alertT = this.ctx.time; this.lastKnown = attacker.position.clone(); this.lastKnownT = this.ctx.time;
    if (!this.target || !this.isVisible(this.target)) { this.lookYaw = yawTo(attacker.position.x - this.position.x, attacker.position.z - this.position.z); }
    if (this.health < 45 && !this.cover) this.coverUntil = 0;
  }
  isVisible(a) { return (this.ctx.time - (this.seen.get(a) ?? -100)) < 0.3; }

  // ------------------------------------------------------------ perception
  perceive() {
    const { ctx } = this, D = DIFFICULTY, S = this.skill, t = ctx.time, eye = this.getEyePosition(_a);
    const night = !!this.mgr.lamps?.night;
    const blind = t < this.blindUntil, smoke = ctx.grenades;
    let best = null, bestScore = Infinity, bestDark = false;
    const lynx = !!ctx.perks?.has(this, 'lynx'), ears = ctx.perks?.has(this, 'demineur') ? PERK.BOT_EARS : 1;
    const extra = ctx.targets?.against(this); // RC-XD, helicopter, zombies of a pack (game/targets.js)
    const pool = this.mgr.targetsFor ? this.mgr.targetsFor(this) : extra?.length ? [...ctx.actors, ...extra] : ctx.actors; // zombie mode: nearest zombies only
    for (const e of pool) {
      if (!e.alive || e === this || (!e.owner && friends(this, e))) continue; // Mêlée générale: no teammate
      const dx = e.position.x - this.position.x, dz = e.position.z - this.position.z, d = Math.hypot(dx, dz);
      // hearing: gunshots + running footsteps
      const shotAgo = t - (e.lastShotTime ?? -100);
      const quiet = t - (e.quietShotTime ?? -100) < 0.25 && d < QUIET.hear * S.hearing; // silencer (weapon/attachments.js)
      const spd = e.moveSpeed ?? Math.hypot(e.velocity?.x || 0, e.velocity?.z || 0);
      if (quiet || (shotAgo < 0.25 && d < D.hearing * S.hearing) || (spd > 4 && !ctx.perks?.has(e, 'silence') && d < D.stepHearing * ears * S.hearing * (spd > 6.3 ? 1.5 : 1))) {
        if (!this.target || !this.isVisible(this.target)) {
          this.lastKnown = e.position.clone().add(_d.set(rand(-2, 2), 0, rand(-2, 2)).multiplyScalar(Math.min(1, d / 15)));
          this.lastKnownT = t; this.alertT = t;
        }
      }
      if (blind || d > D.view * S.view * (lynx && !ctx.perks.hidden(e) ? PERK.BOT_VIEW : 1) || d > (ctx.world?.visibility ?? Infinity)) continue; // fog / rain (world/weather.js)
      const known = this.isVisible(e);
      // Ops de nuit: an unlit enemy is only noticed close by; lamps, street lights and muzzle flashes give it away
      const ns = night ? nightSight(this, e, d, dx, dz, t, S) : null;
      if (ns && d > ns.range && !(known && d < ns.range * 1.5)) continue;
      const inFov = Math.abs(angDiff(this.aimYaw, yawTo(dx, dz))) < D.fov * S.fov / 2 || d < Math.max(e.melee ? STEPS : 2.5, this.mgr.closeAware || 0) || known || ns?.dazzle;
      if (!inFov) continue;
      // LOS to head then chest
      const head = e.getEyePosition ? e.getEyePosition(_b) : _b.copy(e.position).setY(e.position.y + 1.6);
      const inArm = d < 3; // inside a smoke, someone within arm's reach is still made out
      let vis = ctx.physics.lineOfSight(eye, head) && (inArm || !smoke?.blocksSight(eye, head));
      if (!vis) { _b.copy(e.position); _b.y += (e.height || 1.8) * 0.55; vis = ctx.physics.lineOfSight(eye, _b) && (inArm || !smoke?.blocksSight(eye, _b)); }
      if (!vis) continue;
      // distant & dark: small chance to miss a target in peripheral vision
      if (!known && d > 35 * S.view && Math.random() < S.peripheralMiss) continue;
      if (ns && !ns.lit && !known && d > 8 && Math.random() < NIGHT_SIGHT.darkMiss) continue; // a shape in the dark takes longer to pick out
      this.seen.set(e, t);
      if (!e.owner) this.mgr.report(this.team, e);
      const score = d * (e.air ? 1.8 : 1) * (e === this.target ? 0.6 : 1) * (shotAgo < 1 ? 0.8 : 1);
      if (score < bestScore) { bestScore = score; best = e; bestDark = !!ns && !ns.lit; }
    }
    if (best && best !== this.target) {
      const alerted = t - this.alertT < 4;
      // holder's advantage: a bot standing still that already faces the new target reacts faster and starts pre-aimed
      const fy = Math.atan2(-(best.position.x - this.position.x), -(best.position.z - this.position.z));
      let dAng = Math.abs(((fy - this.yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI);
      const holding = this.moveSpeed < 0.8 && dAng < D.holdCone;
      this.reactUntil = t + rand(...D.reaction) * S.reaction * (alerted ? 0.7 : 1) * (this.target ? 0.6 : 1) * (holding ? S.holdReact : 1) * (bestDark ? NIGHT_SIGHT.darkReact : 1);
      this.trackStart = this.reactUntil - (holding ? D.trackTime * S.trackTime * S.holdPreAim : 0); this.target = best; this.burstLeft = 0; this.shotIdx = 0;
    }
    if (this.target) {
      if (!this.target.alive) { this.target = null; }
      else if (this.isVisible(this.target)) { this.lastKnown = this.target.position.clone(); if (this.target.air) this.lastKnown.copy(this.position); this.lastKnownT = t; this.targetSeenAt = t; }
      else if (t - this.targetSeenAt > 3) this.target = null;
    }
    // somebody a Traceur of his side has wounded: what the drone does for him, nearer (game/drone.js)
    if (ctx.perks && !this.target && t - this.lastKnownT > 1) {
      let bd = 30; for (const e of ctx.actors) if (e.alive && foes(e, this) && ctx.perks.traced(e, this)) { const d = hdist(e.position, this.position); if (d < bd) { bd = d; this.lastKnown = e.position.clone(); this.lastKnownT = this.alertT = t; } }
    }
    // team callouts (veteran): no contact of its own -> check the freshest nearby enemy position a teammate reported
    if (S.shareIntel && !this.ffa && !this.target && t - this.lastKnownT > 2) {
      let bi = null, bd = 40;
      for (const [e, info] of this.mgr.intel[this.team] || []) {
        if (!e.alive || t - info.t > 1.5) continue;
        const d = Math.hypot(info.pos.x - this.position.x, info.pos.z - this.position.z); if (d < bd) { bd = d; bi = info; }
      }
      if (bi) { this.lastKnown = bi.pos.clone(); this.lastKnownT = t; this.alertT = t; }
    }
  }

  // in a fight with team-mates close by: the side (-1 / 1, see the strafe) with more room, 0 if nobody is in the way
  roomSide(tp) {
    const dx = tp.x - this.position.x, dz = tp.z - this.position.z, n = Math.hypot(dx, dz) || 1; let push = 0;
    this.mgr.near?.(this.position.x, this.position.z, 4.5, o => {
      if (o === this || !o.alive || !friends(this, o)) return false;
      const ox = this.position.x - o.position.x, oz = this.position.z - o.position.z, d = Math.hypot(ox, oz);
      if (d < 4.5) push += (-dz * ox + dx * oz) / n / (d + 0.5) * (1 - d / 4.5);
      return false;
    });
    return Math.abs(push) < 0.08 ? 0 : Math.sign(push);
  }
  // straight away from `tp`, or beside it when a wall is behind
  backOff(tp) {
    const P = this.position, nav = this.mgr.nav, a0 = Math.atan2(P.z - tp.z, P.x - tp.x), s = this.strafeDir || 1; if (!nav) return null;
    for (const a of [0, 0.5 * s, -0.5 * s, 1 * s, -1 * s, 1.5 * s, -1.5 * s]) { const x = P.x + Math.cos(a0 + a) * 1.6, z = P.z + Math.sin(a0 + a) * 1.6; if (nav.isWalkable(x, z, P.y) && nav.los(P.x, P.z, x, z, P.y)) return { x, z, direct: true }; }
    return null;
  }
  // three team-mates or more within 6 m (checked every half second)
  crowdedSpot(t) {
    if (t > (this.crowdT ?? 0)) {
      this.crowdT = t + 0.5; let n = 0;
      this.mgr.near?.(this.position.x, this.position.z, 6, o => { if (o !== this && o.alive && friends(this, o) && Math.hypot(o.position.x - this.position.x, o.position.z - this.position.z) < 6) n++; return false; });
      this.crowdFull = n >= 3;
    }
    return this.crowdFull;
  }
  // behind its cover, enemy out of sight: finish the reload, and let a wound heal for a moment (skill.recover)
  holdsCover(goal, S, t) {
    if (!this.cover) return false;
    if (t < this.lurkUntil && !goal?.noCover && !onDuty(this)) return (this.holding = true); // short weapon: let them come
    if (S.recover && !goal?.noCover && !goal?.push && !goal?.use && (this.reloadT >= 0 || (this.health < S.coverHp && t < this.recoverUntil))) return (this.holding = true);
    this.cover = null; return false;
  }
  // An enemy just went out of sight and a team-mate is already on him: come from the side instead of queueing behind the
  // mate. One spot per enemy position (6-11 m from it, 60-120 deg off our approach, in sight of it); null = go straight.
  flankSpot(S) {
    const lk = this.lastKnown, P = this.position, nav = this.mgr.nav; let F = this.flank;
    if (!F || F.who !== this.target || Math.hypot(F.lk.x - lk.x, F.lk.z - lk.z) > 6) {
      F = this.flank = { who: this.target, lk: { x: lk.x, z: lk.z }, p: null };
      const mine = Math.hypot(lk.x - P.x, lk.z - P.z);
      const mate = !this.ffa && nav && mine > 7 && Math.random() < S.flank && this.mgr.list.find(o => o !== this && o.alive && o.target === this.target && friends(this, o) && Math.hypot(o.position.x - lk.x, o.position.z - lk.z) < mine);
      if (mate) {
        const a0 = Math.atan2(P.z - lk.z, P.x - lk.x), am = Math.atan2(mate.position.z - lk.z, mate.position.x - lk.x), away = angDiff(am, a0) >= 0 ? 1 : -1;
        for (let k = 0; k < 8 && !F.p; k++) { // away from the mate first, then the other side
          const a = a0 + (k < 5 ? away : -away) * rand(1.05, 2.1), r = rand(6, 11), p = nav.snap(lk.x + Math.cos(a) * r, lk.z + Math.sin(a) * r);
          if (p && Math.hypot(p.x - P.x, p.z - P.z) < 24 && nav.los(p.x, p.z, lk.x, lk.z)) F.p = { x: p.x, z: p.z };
        }
      }
    }
    if (F.p && Math.hypot(F.p.x - P.x, F.p.z - P.z) < 1.5) F.p = null; // in place: close in
    return F.p;
  }

  // ------------------------------------------------------------ main update
  update(dt) {
    const { ctx } = this, t = ctx.time, game = ctx.game, D = this.wstats, S = this.skill;
    this.fired = !!this.swung; this.swung = false; // swung: a knife thrown since the last frame (infect.js)
    if (!this.alive) { if (!this.ctx.replay?.final) this.model.pose(this.poseState(dt)); this.updateHitboxes(); return; }
    const phase = game?.phase ?? 'live';
    const live = phase === 'live';
    if ((this.percT -= dt) <= 0) { this.percT = S.perceive; if (live || phase === 'post') this.perceive(); }
    if (this.reloadT >= 0) { this.reloadT += dt / (ctx.perks?.has(this, 'agile') ? PERK.RELOAD : 1); if (this.reloadT >= D.reload) { this.reloadT = -1; this.mag = D.mag; } }

    let engaged = live && this.target && this.isVisible(this.target);
    if (live && (this.mainId || engaged) && !this.throwPlan) this.sidearm(engaged, engaged ? this.target.position.distanceTo(this.position) : 99, t);
    // Escouade: with the enemy relay within range, some keep shooting at it as long as nobody is right on them
    if (engaged && this.goal?.zeal && this.health > 40 && this.target.position.distanceTo(this.position) > 9 && game.canHurt?.(this, this.goal.shoot)) engaged = false;
    this.holding = false; // behind its cover on purpose (scripts/bots/stuck.cjs)
    const goal = this.goal;
    let speed = 0, crouch = false, dest = null, look = null, faceMove = true, weave = false;

    // --- objective use (plant / defuse)
    let wantUse = live && goal?.use && this.inUseRange(goal);
    if (wantUse && engaged) {
      const prog = this.useProgress || 0, bomb = game.bomb;
      const commit = goal.kind === 'plant' || goal.kind === 'parcel' ? prog > 0.55 : (bomb?.timeLeft ?? 99) < (game.rules?.DEFUSE ?? 6) + 1.2 || prog > 0.6;
      if (!commit && this.target.position.distanceTo(this.position) < 30) wantUse = false;
    }
    if (wantUse) {
      this.useProgress = game.actorUse?.(this, dt) ?? 0; this.using = this.useProgress > 0;
    } else { this.using = false; this.useProgress = 0; }

    this.act = this.using ? 'use' : 'wait'; // what he is doing, for the spectator (spectator/describe.js)
    const locked = !live || (this.frozen && !this.using) || this.using;
    const blind = t < this.blindUntil, plan = this.throwPlan;
    if (plan && (t > plan.expire || !live)) this.throwPlan = null;
    if (live && !locked && !blind && !this.melee && (this.nadeT -= dt) <= 0) { this.nadeT = rand(0.5, 0.8); this.considerGrenades(engaged, goal); considerGear(ctx, this, engaged); }
    if (!this.using && !this.melee && this.mag < D.mag && this.reloadT < 0 && (this.mag === 0 || (!engaged && !this.sieging && this.mag < D.mag / 2 && t - this.targetSeenAt > 2))) this.reloadT = 0;

    const siege = live && !locked && !blind && !engaged && !this.melee && goal?.shoot && game.canHurt?.(this, goal.shoot) && this.reloadT < 0 ? goal.shoot : null; // Escouade: an enemy relay within range
    this.sieging = false;

    if (!locked && blind) {
      this.act = 'blind';
      // flashed: back away from the last threat, crouched, firing blind at where it was
      const lk = this.lastKnown;
      if (lk) {
        const dx = this.position.x - lk.x, dz = this.position.z - lk.z, n = Math.hypot(dx, dz) || 1, nav = this.mgr.nav;
        let sx = dx / n + (this.blindJitter || 0) * 0.6, sz = dz / n;
        if (nav && !nav.isWalkable(this.position.x + sx, this.position.z + sz, this.position.y)) { const tx = sx; sx = -sz; sz = tx; }
        dest = { x: this.position.x + sx * 2, z: this.position.z + sz * 2, direct: true }; speed = D.crouch; faceMove = false;
      }
      crouch = this.blindAmt > 0.5;
    } else if (!locked && t < this.fleeUntil && this.fleeTo) {
      this.act = 'flee'; dest = this.fleeTo; speed = D.run; if (engaged) faceMove = false;
    } else if (!locked && this.melee) {
      this.act = 'chase'; const c = this.chase(t); dest = c.dest; look = c.look; faceMove = !look; speed = INF_RUN; weave = c.weave;
    } else if (!locked && this.throwPlan) {
      this.act = 'throw'; dest = null; faceMove = false; // stand and throw
    } else if (!locked) {
      if (engaged) {
        this.act = 'fight';
        const tp = this.target.position, dist = tp.distanceTo(this.position), reach = ctx.world?.nav?.reach ?? 1; // small map: the same moves, closer
        look = tp;
        // the way of his weapon (style.js), unless the objective is his job right now
        const st = onDuty(this) || this.target.melee || this.target.owner || this.target.air ? STYLES.rifle : this.style, far = st.duel && dist > st.best * Math.max(0.8, reach), leash = hdist(tp, goal?.anchor || this.position) < (goal?.huntRange ?? 25);
        const there = !goal || hdist(goal, this.position) < (goal.tol ?? 1) + 1.5;
        // short weapon: at him when he is close, or busy with somebody else; otherwise the duel is lost in advance
        const open = this.target.target !== this || this.target.reloadT >= 0, rush = st.duel === 'rush' && far && leash && dist < (open ? 20 : 13), away = st.duel === 'rush' && far && !rush && !goal?.noCover;
        const lurk = away && (there || dist < 26) && t > this.lurkUntil + (there ? 0 : 5); // out of sight, let him come; on the way to somewhere, once in a while
        if (lurk) this.lurkUntil = t + 3;
        const needCover = (away && (there || t < this.lurkUntil)) || (this.health < S.coverHp || (S.coverOnReload && this.reloadT >= 0)) && !goal?.noCover;
        const pushing = goal?.push && Math.hypot(goal.x - this.position.x, goal.z - this.position.z) > (goal.tol ?? 1);
        if (pushing) { dest = goal; speed = D.run; faceMove = false; } // objective first (flag carrier / grab): run and gun
        else if (!needCover) this.cover = null;
        else if (t > this.coverUntil) { this.cover = this.mgr.findCover(this, tp); this.coverUntil = t + (this.cover ? 4 : 1); this.recoverUntil = t + S.recover; }
        // long-range duel and the spot is already full of team-mates: keep going, weapon on the enemy, instead of joining the line
        const full = !pushing && !needCover && goal && dist > (goal.spread ? 16 : 30 * reach) && this.weapon !== 'sniper' && this.crowdedSpot(t) && Math.hypot(goal.x - this.position.x, goal.z - this.position.z) > (goal.tol ?? 1) + 1;
        if (full) { dest = goal; speed = D.tac; faceMove = false; }
        const mv = pushing || needCover || this.target.melee ? null : this.duelMove(st, far, rush, away, tp, goal, t);
        if (mv) { this.act = mv.act; dest = mv.dest; speed = D.run; faceMove = false; }
        const back = !pushing && this.target.melee && dist < 11 ? this.backOff(tp) : null; // a knife is coming: give ground while firing
        if (back) { this.act = 'back'; dest = back; speed = D.run; faceMove = false; } else if (pushing || full || mv) { /* keep moving */ } else if (needCover && this.cover) {
          this.act = 'dive'; dest = this.cover; speed = D.run; faceMove = false;
          if (Math.hypot(this.cover.x - this.position.x, this.cover.z - this.position.z) < 0.6) { dest = null; crouch = true; this.coverUntil = Math.min(this.coverUntil, t + 0.8); } // still seen there: another one
        } else {
          // strafe (A-D) with random switching, crouch-spray at range
          if ((this.strafeT -= dt) <= 0) { const room = this.roomSide(tp); this.strafeT = room ? rand(0.8, 1.4) : rand(0.35, 1.0); this.strafeDir = goal?.stand || Math.random() < S.standStill ? 0 : room || (Math.random() < 0.5 ? -1 : 1); if (st.duel === 'anchor' && far) { this.crouchUntil = t + rand(1.5, 3); if (Math.random() < 0.6) this.strafeDir = 0; } else if (dist > 16 * reach && Math.random() < S.crouchSpray) this.crouchUntil = t + rand(0.8, 2); }
          crouch = t < this.crouchUntil;
          const aim = st.duel === 'scope' && far && this.reloadT < 0 && t > this.nextShot - 0.35; // steps aside while he works the bolt, stands still to shoot
          if (!crouch && this.strafeDir && !aim) {
            const dx = tp.x - this.position.x, dz = tp.z - this.position.z, n = Math.hypot(dx, dz) || 1;
            let sx = -dz / n * this.strafeDir, sz = dx / n * this.strafeDir;
            const nearer = st.duel === 'press' && far && leash && open ? 0.9 : dist > 28 * reach && !(far && st.duel !== 'press') ? 0.6 : 0; // close distance a bit; a short weapon more, a long one stays where it is
            sx += dx / n * nearer; sz += dz / n * nearer;
            const nav = this.mgr.nav;
            if (nav && !nav.isWalkable(this.position.x + sx * 0.9, this.position.z + sz * 0.9, this.position.y)) { this.strafeDir *= -1; sx = -sx; sz = -sz; }
            dest = { x: this.position.x + sx * 2, z: this.position.z + sz * 2, direct: true }; speed = D.walk * (ctx.perks?.has(this, 'rodeur') ? PERK.STRAFE : 1); faceMove = false;
          }
        }
      } else if (this.lastKnown && t < this.pushUntil) {
        this.act = 'push';
        // our flash just popped: rush the flashed spot
        dest = this.lastKnown; speed = D.run; look = this.lastKnown; faceMove = false;
        if (this.lastKnown.distanceTo(this.position) < 1.5) this.pushUntil = 0;
      } else if (this.trade && t < this.trade.until && this.trade.who.alive && this.reloadT < 0 && !goal?.noHunt) {
        this.act = 'trade';
        // a team-mate has just fallen (roles.js): straight at his killer, weapon on the spot he fired from
        const k = this.trade, d = Math.hypot(k.x - this.position.x, k.z - this.position.z);
        dest = k; speed = d > 9 ? D.run : D.tac; look = k; faceMove = false;
        if (d < 1.5) this.trade = null;
      } else if (this.holdsCover(goal, S, t)) {
        this.act = this.reloadT < 0 && t < this.lurkUntil ? 'lurk' : 'cover';
        // out of sight, reloading or hurt: stay down behind the cover, weapon on the spot the enemy will come from
        const c = this.cover, d = Math.hypot(c.x - this.position.x, c.z - this.position.z);
        if (d > 0.6) { dest = c; speed = D.run; } else crouch = true;
        if (this.lastKnown) { look = this.lastKnown; faceMove = false; }
      } else if (this.target && this.lastKnown && !this.mainId && t - this.targetSeenAt < this.style.watch && !onDuty(this) && hdist(this.lastKnown, this.position) > 10) {
        this.act = 'watch'; look = this.lastKnown; faceMove = false; crouch = t < this.crouchUntil; // long weapon: a moment on the place where he went, then on with the job
      } else if (this.target && this.lastKnown && t - this.lastKnownT < S.hunt && !goal?.noHunt && (this.mainId || onDuty(this) || hdist(this.lastKnown, this.position) < this.style.chase) && this.lastKnown.distanceTo(goal?.anchor || this.position) < (goal?.huntRange ?? 25)) {
        // hunt: pre-aim and walk to the last known position
        const side = this.flankSpot(S); this.act = side ? 'flank' : 'hunt';
        dest = side || this.lastKnown; speed = side || (this.style.duel === 'rush' && hdist(this.lastKnown, this.position) > 8) ? D.tac : D.walk; look = this.lastKnown; // short weapon: quick to the corner, slow round it
        faceMove = false;
        if (this.lastKnown.distanceTo(this.position) < 1.5) { this.target = null; }
      } else if (goal) {
        this.act = 'go';
        const runner = !!ctx.perks?.has(this, 'sprinteur') && hdist(goal, this.position) > 10; // sprints whatever the length of the way, and again sooner after a fight
        // a marksman who has changed place keeps the new one for a while when it is by his post
        const nest = this.nest && t < this.nest.until && goal.look && !onDuty(this) && hdist(this.nest, goal) < 10 && hdist(this.position, goal) < 12 ? this.nest : null;
        if (nest) { dest = hdist(nest, this.position) > 0.8 ? nest : null; speed = D.tac; look = goal.look; faceMove = false; if (!dest) { this.act = 'hold'; crouch = !!goal.crouch; } }
        else if (!(goal.use && this.inUseRange(goal))) { dest = goal; speed = goal.speed === 'walk' ? D.walk : goal.speed === 'tac' ? D.tac : (goal.speed === 'sprint' || runner && !goal.speed) && t - this.alertT > (runner ? 1 : 3) ? D.sprint : D.run; }
        if (goal.watch) { look = goal.watch; faceMove = false; } // fire-team sector: weapon up toward it while moving
        const arrived = Math.hypot(goal.x - this.position.x, goal.z - this.position.z) < (goal.tol ?? 1.0) && (goal.y == null || Math.abs(goal.y - this.position.y) < 1.5) && !nest; // storeys: same xz, other floor
        if (arrived) { this.act = 'hold'; dest = null; crouch = !!goal.crouch; if (goal.look) { look = goal.look; faceMove = false; } }
        if (!arrived && !nest && goal.look && Math.hypot(goal.x - this.position.x, goal.z - this.position.z) < 6) { look = goal.look; faceMove = false; }
        if (siege) { this.act = 'siege'; this.sieging = true; look = siege.aim; faceMove = false; }
        else if (t - this.alertT < 3 && this.lastKnown) { look = this.lastKnown; faceMove = false; }
      }
    }
    if (locked && this.using) crouch = true;

    if (this.escape && !locked) { if (t < this.escape.until) { dest = this.escape; speed = D.run; } else this.escape = null; }
    // --- movement
    const want = _c.set(0, 0, 0);
    if (dest && !locked) {
      const wp = dest.direct ? dest : this.followPath(dest);
      if (wp) {
        want.set(wp.x - this.position.x, 0, wp.z - this.position.z);
        const jump = wp.jump === 'up'; if (jump) crouch = false; // ledge shortcut: full speed, jump as soon as the feet touch
        const l = want.length(); if (l > 0.05) want.multiplyScalar((jump ? D.run : crouch ? D.crouch : speed) * (this.speedMul ?? 1) / l); else want.set(0, 0, 0);
        if (jump && this.onGround && l > 0.3) { this.velocity.y = 7.2; this.velocity.x = want.x; this.velocity.z = want.z; }
        this.jumpWp = wp.jump ? wp : null;
        if (weave && !jump && l > 0.05 && this.mgr.nav?.clearance(this.position.x, this.position.z, this.position.y) >= 3) { const k = Math.sin(t * 4.2 + this.scanPhase) * 0.45, wx = want.x; want.x += -want.z * k; want.z += wx * k; } // harder to hit
      }
      // separation from nearby actors (spatial grid: only the cells around): firm under 1.05 m, a light push up to 2.2 m
      // between team-mates so a group opens up as soon as the street allows it
      const sep = o => {
        if (o === this || !o.alive) return false;
        const dx = this.position.x - o.position.x, dz = this.position.z - o.position.z, d2 = dx * dx + dz * dz;
        if (d2 < 1.1 && d2 > 1e-4) { const f = (1.05 - Math.sqrt(d2)) * 4; want.x += dx * f; want.z += dz * f; }
        else if (d2 < 4.84 && d2 > 1 && friends(this, o)) { const d = Math.sqrt(d2), f = (2.2 - d) * 0.9 / d; want.x += dx * f; want.z += dz * f; }
        return false;
      };
      if (this.mgr.near) this.mgr.near(this.position.x, this.position.z, 2.3, sep); else for (const o of this.ctx.actors) sep(o);
    }
    const acc = 1 - Math.exp(-dt * 10);
    this.velocity.x += (want.x - this.velocity.x) * acc; this.velocity.z += (want.z - this.velocity.z) * acc;
    if (locked) { this.velocity.x = this.velocity.z = 0; }
    this.onGround = ctx.physics.moveActor(this.position, this.velocity, dt, this.radius, this.height).onGround;
    this.moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.crouching = crouch; this.height += ((crouch ? 1.3 : 1.8) - this.height) * (1 - Math.exp(-dt * 10));
    // caught on the edge of a door: wants to walk and does not move. Back to the middle of its nav cell, always clear of the walls
    if (dest && !locked && !dest.direct && want.lengthSq() > 1 && this.moveSpeed < 0.3 && this.onGround) {
      if ((this.snagT = (this.snagT || 0) + dt) > 0.4) {
        this.snagT = 0; const nav = this.mgr.nav, i = nav.index(this.position.x, this.position.z), x = nav.centerX(i), z = nav.centerZ(i);
        if (Math.hypot(x - this.position.x, z - this.position.z) > 0.05) this.escape = { x, z, direct: true, until: t + 0.25 };
      }
    } else this.snagT = 0;
    // stuck detection
    if (dest && !locked) {
      this.stuckT += dt;
      if (this.stuckT > 1.2) { if (this.stuckPos.distanceTo(this.position) < 0.35) { if (this.jumpWp?.link) this.jumpWp.link.cost += 30; this.path = null; this.repathT = 0; if (!dest.direct) this.position.x += rand(-0.05, 0.05); this.strafeDir *= -1; if (++this.stuckN > 1) this.wayOut(t); } else this.stuckN = 0; this.stuckT = 0; this.stuckPos.copy(this.position); }
    }

    // --- look / aim
    let wantYaw = this.aimYaw, wantPitch = 0;
    const eye = this.getEyePosition(_a);
    const scan = Math.sin(t * 0.55 + this.scanPhase) * 0.4;
    const pl = this.throwPlan;
    if (pl && !locked && !blind) {
      wantYaw = pl.yaw; wantPitch = pl.pitch;
    } else if (blind && !locked) {
      wantYaw = this.aimYaw + Math.sin(t * 2.3 + this.scanPhase) * 0.6 * dt * 4; wantPitch = -0.15;
    } else if (t < this.avertUntil && !engaged && !locked) {
      wantYaw = this.avertYaw; wantPitch = -0.2;
    } else if (engaged || look) {
      const p = engaged ? this.aimPoint(_b) : _b.set(look.x, (look.y ?? 0) + 1.3, look.z);
      wantYaw = yawTo(p.x - eye.x, p.z - eye.z); wantPitch = Math.atan2(p.y - eye.y, Math.hypot(p.x - eye.x, p.z - eye.z));
      if (!engaged && !dest && !this.using && !this.sieging) wantYaw += scan * 0.8; // hold an angle: scan around it
    } else if (faceMove && this.moveSpeed > 0.5) {
      wantYaw = yawTo(this.velocity.x, this.velocity.z); this.lookYaw = wantYaw;
    } else if (!locked) wantYaw = this.lookYaw + scan;
    const turn = D.turnRate * S.turnRate * dt * (engaged ? 1 : 0.7);
    const dy = angDiff(this.aimYaw, wantYaw); this.aimYaw += THREE.MathUtils.clamp(dy * Math.min(1, dt * 9), -turn, turn);
    this.aimPitch += THREE.MathUtils.clamp((wantPitch - this.aimPitch) * Math.min(1, dt * 8), -turn, turn);
    this.yaw = this.aimYaw;
    this.pitch = this.aimPitch;
    this.ready += ((engaged || (look && !faceMove) || this.using ? 1 : t - this.alertT < 5 ? 0.8 : 0.25) - this.ready) * Math.min(1, dt * 5);

    // --- throw (once turned toward the throw direction)
    if (pl && !locked && !blind && t >= pl.at && Math.abs(angDiff(this.aimYaw, pl.yaw)) < 0.25) {
      this.throwPlan = null;
      if (this.ctx.grenades?.throwFrom(this, pl.kind, pl.vel)) {
        this.ready = 0.1; this.lastThrowT = t;
        // own flash: look away until it pops if it will be in view, then push in
        if (pl.kind === 'flash') {
          if (pl.end && ctx.physics.lineOfSight(eye, pl.end)) { this.avertUntil = t + 1.75; this.avertYaw = pl.yaw + Math.PI + rand(-0.5, 0.5); }
          if (pl.push) this.pushUntil = t + 1.7 + 2.5;
        }
      }
    }
    // --- fire (a flashed bot sprays blind for a moment at where its target was)
    if (this.melee) { /* chase() */ } else if (engaged && !locked && this.reloadT < 0 && !this.throwPlan) this.tryFire(Math.abs(dy), eye);
    else if (this.sieging && !this.throwPlan) this.fireAt(siege, Math.abs(dy), eye);
    else if (blind && !locked && this.reloadT < 0 && this.target?.alive && t - this.targetSeenAt < 1.2) this.tryFire(0, eye, true);

    if (!this.ctx.replay) this.model.pose(this.poseState(dt)); // killcam on screen: it poses the soldiers at their recorded place
    this.updateHitboxes();
  }

  // Still held up after a new path: walk straight to a free spot close by, then path from there
  wayOut(t) {
    const nav = this.mgr.nav, P = this.position, ph = this.ctx.physics, a0 = Math.random() * Math.PI * 2, r = this.radius;
    for (let k = 0; k < 12; k++) {
      const a = a0 + k * Math.PI / 6, dx = Math.cos(a), dz = Math.sin(a), ok = d => ph._free(P.x + dx * d, P.y + 0.45, P.z + dz * d, r, 1.3, null);
      if (nav?.isWalkable(P.x + dx * 1.2, P.z + dz * 1.2, P.y) && ok(0.3) && ok(0.7) && ok(1.2)) { this.escape = { x: P.x + dx * 1.2, z: P.z + dz * 1.2, direct: true, until: t + 0.45 }; return; }
    }
  }

  inUseRange(goal) {
    const game = this.ctx.game, b = game?.bomb; if (!b) return false;
    if (goal.kind === 'parcel') return !!game.parcelFor?.(this); // Escouade
    if (goal.kind === 'plant') return this.hasBomb && !!game.siteAt?.(this.position) && Math.hypot(goal.x - this.position.x, goal.z - this.position.z) < 1.2;
    if (goal.kind === 'defuse') return b.state === 'planted' && b.position && Math.hypot(b.position.x - this.position.x, b.position.z - this.position.z) < 1.2;
    return false;
  }

  aimPoint(out) {
    const tg = this.target, h = tg.height || 1.8;
    if (this.aimHead && tg.getEyePosition) tg.getEyePosition(out); else out.copy(tg.position).setY(tg.position.y + h * 0.68);
    return out;
  }

  // Moves of a fight that come from the weapon: {act, dest}, or null for the usual side steps
  duelMove(st, far, rush, away, tp, goal, t) {
    if (!far) return null;
    if (rush) return { act: 'close', dest: { x: tp.x, z: tp.z, y: tp.y } }; // at him, by the way one can walk
    if (away) return { act: 'pass', dest: goal }; // too far for him: on with the job instead of a lost duel
    if (st.duel !== 'scope') return null;
    if (this.nestGo && t < this.nestGo && this.nest && hdist(this.nest, this.position) > 0.8) return { act: 'shift', dest: this.nest };
    if (this.nestShots < this.nestMax) return null;
    this.nestShots = 0; this.nestMax = 2 + Math.floor(Math.random() * 3); const p = this.shiftSpot(tp, goal);
    this.nest = p && { ...p, until: t + 14 }; this.nestGo = p ? t + 2.5 : 0; return p ? { act: 'shift', dest: this.nest } : null;
  }

  // true if a living teammate stands between `from` and `to` (within ~0.55 m of the line)
  allyInLine(from, to) {
    const dx = to.x - from.x, dz = to.z - from.z, len2 = dx * dx + dz * dz; if (len2 < 1e-4) return false;
    const hit = a => {
      if (a === this || a === this.target || !a.alive || !friends(this, a)) return false;
      const px = a.position.x - from.x, pz = a.position.z - from.z;
      const u = (px * dx + pz * dz) / len2; if (u <= 0.02 || u >= 0.98) return false;
      const ex = px - u * dx, ez = pz - u * dz; return ex * ex + ez * ez < 0.3;
    };
    // spatial grid: the cells of the segment's bounding box (padded by the 0.55 m corridor + frame drift)
    const w = Math.abs(to.x - from.x) + 1.6, h = Math.abs(to.z - from.z) + 1.6; // a long diagonal covers too many cells: scan the list
    if (this.mgr.inBox && (w / 4 + 1) * (h / 4 + 1) < 48) return this.mgr.inBox(Math.min(from.x, to.x) - 0.8, Math.min(from.z, to.z) - 0.8, Math.max(from.x, to.x) + 0.8, Math.max(from.z, to.z) + 0.8, hit);
    for (const a of this.ctx.actors) if (hit(a)) return true;
    return false;
  }

  tryFire(aimErr, eye, blindFire = false) {
    const D = this.wstats, S = this.skill, t = this.ctx.time, tg = this.target, sniper = this.weapon === 'sniper';
    if (blindFire && sniper) return;
    if (t < this.reactUntil || t < this.nextShot || this.mag <= 0) return;
    const dist = tg.position.distanceTo(this.position);
    if (dist > 18 && !blindFire && this.style.duel === 'rush') return; // a shotgun is wasted from there, and gives him away
    if (aimErr > (0.1 + 0.6 / Math.max(2, dist)) * S.aimTol) return; // still turning onto the target
    if (this.burstLeft <= 0) { this.burstLeft = D.salvo || Math.round(rand(...D.burst) + (dist < 10 && !sniper ? 3 : 0)); this.shotIdx = 0; this.aimHead = Math.random() < D.headshotChance * S.headshot * 2.5; }
    // probability-based hit model
    const tMin = Math.min(0.9, D.trackMin * S.trackMin), track = tMin + (1 - tMin) * THREE.MathUtils.clamp((t - this.trackStart) / (D.trackTime * S.trackTime), 0, 1);
    const distF = sniper ? THREE.MathUtils.clamp(1.1 - dist / 120, 0.5, 1.05) * (dist < 8 ? 0.7 : 1) : THREE.MathUtils.clamp(1.15 - dist / (D.rangeK ?? 55), 0.3, 1.1);
    const moveF = tg.melee ? 1 : // he comes straight on: easier to hit, and firing while stepping back costs nothing
       this.moveSpeed > 3 ? 0.55 : this.moveSpeed > 1 ? 0.8 : this.crouching ? 1.15 : 1;
    const ts = tg.moveSpeed ?? 0; const tMoveF = tg.melee ? 1.25 : ts > 4 ? 0.75 : ts > 2 ? 0.88 : 1;
    const hipF = dist < 10 && !sniper && this.moveSpeed > 1 && this.ctx.perks?.has(this, 'instinct') ? PERK.BOT_HIP : 1;
    const burstF = Math.max(0.6, 1 - this.shotIdx * 0.07);
    // flash: blind fire is mostly wasted, and aim stays shaky for a second after the sight comes back
    const flashF = blindFire ? 0.08 : t < this.blindUntil + 1.2 ? 0.55 : 1;
    const p = THREE.MathUtils.clamp(D.accuracy * S.accuracy * track * distF * moveF * tMoveF * burstF * hipF, 0.03, 0.92) * flashF * (tg.aimK ?? 1);
    const hit = Math.random() < p;
    const head = hit && this.aimHead && Math.random() < 0.5 + track * 0.3 && Math.random() < 0.45;
    const muzzle = this.model.muzzle.getWorldPosition(_d);
    const aimP = this.aimPoint(_b);
    if (this.allyInLine(eye, aimP)) { this.nextShot = t + 0.25; return; } // friendly fire is on: don't shoot through teammates
    const fx = this.ctx.effects;
    let end;
    if (hit) {
      end = head ? aimP : aimP.clone().add(_c.set(rand(-0.15, 0.15), rand(-0.25, 0.15), rand(-0.15, 0.15)));
      // Re-check line of sight at fire time: a shot into cover hits the cover, not the target.
      const toEnd = _c.subVectors(end, eye); const len = toEnd.length(); toEnd.divideScalar(len);
      const blocker = this.ctx.physics.raycast(eye, toEnd, len - 0.05);
      if (blocker) {
        end = blocker.point;
        fx?.impact?.(blocker.point, blocker.normal, blocker.collider?.material || 'concrete');
        this.ctx.events.emit('weapon:impact', { collider: blocker.collider, point: blocker.point, dmg: D.damage, by: this }); // breakables
        fx?.tracer?.(muzzle.clone(), end.clone());
        if (!D.noFlash) fx?.muzzleFlash?.(muzzle.clone(), _c.subVectors(end, muzzle).normalize().clone());
        this.ctx.events.emit('bot:fire', { bot: this, origin: muzzle.clone(), hit: false, target: tg, end: end.clone() });
        this.mag--; if (D.quiet) this.quietShotTime = t; else this.lastShotTime = t; this.fired = true; this.shotIdx++; this.burstLeft--; if (sniper) this.nestShots++;
        this.nextShot = t + D.shotInterval * rand(0.95, 1.15) + (this.burstLeft <= 0 ? Math.max(D.pauseMin || 0, rand(...D.pause) * S.pause * (dist < 10 ? 0.5 : 1)) : 0);
        return;
      }
      const dmg = D.dmgAt ? D.dmgAt(dist, head) : (head ? D.headDamage : D.damage) * (dist > D.falloffStart ? 0.85 : 1) * (D.quiet ? quietDamage(dist) : 1);
      const dir = _c.subVectors(end, eye).normalize();
      this.ctx.combat.applyDamage(tg, dmg, this, { headshot: head, fromPos: eye.clone(), pen: D.pen ?? this.weaponDef?.pen, weapon: this.weaponId });
      tg.onHit?.(this);
      wound(this.ctx, tg, end.clone(), dir.clone());
    } else {
      const dir = _c.subVectors(aimP, eye).normalize();
      const side = _b.crossVectors(dir, UP).normalize(), spread = rand(0.35, 1.1) / Math.max(4, dist) * (Math.random() < 0.5 ? -1 : 1);
      dir.addScaledVector(side, spread).addScaledVector(UP, rand(-0.6, 0.9) / Math.max(4, dist)).normalize();
      const hitW = this.ctx.physics.raycast(eye, dir, 200);
      end = hitW ? hitW.point : eye.clone().addScaledVector(dir, 120);
      if (hitW) { fx?.impact?.(hitW.point, hitW.normal, hitW.collider?.material || 'concrete'); this.ctx.events.emit('weapon:impact', { collider: hitW.collider, point: hitW.point, dmg: D.damage, by: this }); }
    }
    fx?.tracer?.(muzzle.clone(), end.clone ? end.clone() : end);
    if (!D.noFlash) fx?.muzzleFlash?.(muzzle.clone(), _c.subVectors(end, muzzle).normalize().clone());
    this.ctx.events.emit('bot:fire', { bot: this, origin: muzzle.clone(), hit, target: tg, end: end.clone() });
    this.mag--; if (D.quiet) this.quietShotTime = t; else this.lastShotTime = t; this.fired = true; this.shotIdx++; this.burstLeft--; if (sniper) this.nestShots++;
    this.nextShot = t + D.shotInterval * rand(0.95, 1.15) + (this.burstLeft <= 0 ? Math.max(D.pauseMin || 0, rand(...D.pause) * S.pause * (dist < 10 ? 0.5 : 1)) : 0);
  }

  // Escouade: long bursts at the middle of a relay (o.collider). It does not move, so there is nobody to track: the bullets go
  // where the weapon points, and what they do is up to the mode (game/escouade.js).
  fireAt(o, aimErr, eye) {
    const D = this.wstats, S = this.skill, t = this.ctx.time, fx = this.ctx.effects;
    if (t < this.nextShot || this.mag <= 0 || aimErr > 0.12) return;
    const to = o.collider.box.getCenter(_b); if (this.allyInLine(eye, to)) { this.nextShot = t + 0.25; return; }
    if (this.burstLeft <= 0) this.burstLeft = D.salvo || Math.round(rand(...D.burst) * 1.5);
    const dir = _c.subVectors(to, eye), L = dir.length(), miss = 0.5 / Math.max(3, L) / Math.max(0.5, S.accuracy);
    dir.divideScalar(L); dir.x += rand(-miss, miss); dir.y += rand(-miss, miss); dir.z += rand(-miss, miss); dir.normalize();
    const muzzle = this.model.muzzle.getWorldPosition(_d), w = this.ctx.physics.raycast(eye, dir, 60), end = w ? w.point.clone() : eye.clone().addScaledVector(dir, 60);
    if (w) { fx?.impact?.(w.point, w.normal, w.collider?.material || 'concrete'); this.ctx.events.emit('weapon:impact', { collider: w.collider, point: w.point, dmg: D.dmgAt ? D.dmgAt(L, false) / 2 : D.damage, by: this }); } // (shotgun: like the player's pellets on a wall)
    fx?.tracer?.(muzzle.clone(), end.clone()); if (!D.noFlash) fx?.muzzleFlash?.(muzzle.clone(), _c.subVectors(end, muzzle).normalize().clone());
    this.ctx.events.emit('bot:fire', { bot: this, origin: muzzle.clone(), hit: false, target: null, end });
    this.mag--; if (D.quiet) this.quietShotTime = t; else this.lastShotTime = t; this.fired = true; this.burstLeft--;
    this.nextShot = t + D.shotInterval * rand(0.95, 1.15) + (this.burstLeft <= 0 ? Math.max(D.pauseMin || 0, rand(...D.pause) * S.pause) : 0);
  }

  // follow an A* path toward dest; returns the next waypoint {x,z}
  followPath(dest) {
    const nav = this.mgr.nav; if (!nav) return dest;
    const t = this.ctx.time;
    const changed = !this.pathGoal || Math.hypot(this.pathGoal.x - dest.x, this.pathGoal.z - dest.z) > 1.2 || Math.abs((this.pathGoal.y ?? 0) - (dest.y ?? 0)) > 1.5;
    // goal slid a few metres (follow / formation goals move with the leader): if the path's end walks straight to the
    // new goal on the same level, retarget the end instead of a new A* (most of the 40c40 A* calls)
    if (changed && this.path?.length && this.pathGoal && Math.hypot(this.pathGoal.x - dest.x, this.pathGoal.z - dest.z) < 5 &&
      Math.abs((this.pathGoal.y ?? 0) - (dest.y ?? 0)) < 0.5 && Math.abs((dest.y ?? this.position.y) - this.position.y) < 1.5) {
      const L = this.path.length, from = L > 1 ? this.path[L - 2] : this.position;
      if (nav.los(from.x, from.z, dest.x, dest.z, this.position.y)) {
        this.path[L - 1] = { ...this.path[L - 1], x: dest.x, z: dest.z }; this.pathI = Math.min(this.pathI, L - 1);
        this.pathGoal = { x: dest.x, z: dest.z, y: dest.y }; this.mgr.pathPatched = (this.mgr.pathPatched || 0) + 1;
        return this.followPathStep();
      }
    }
    if ((changed || !this.path || t > this.repathT) && this.mgr.takePathBudget()) {
      const tp = performance.now(); this.path = nav.findPath(this.position.x, this.position.z, dest.x, dest.z, undefined, this.style.open > 0 && !onDuty(this) && this.act === 'go' ? openMap(nav).pen : undefined, this.position.y, dest.y); this.pathI = 0; this.mgr.pathSpent += performance.now() - tp;
      this.pathGoal = { x: dest.x, z: dest.z, y: dest.y }; this.repathT = t + rand(2.5, 4);
    }
    if (!this.path || !this.path.length) return changed ? null : dest;
    return this.followPathStep();
  }
  followPathStep() {
    while (this.pathI < this.path.length - 1 && Math.hypot(this.path[this.pathI].x - this.position.x, this.path[this.pathI].z - this.position.z) < 0.45) this.pathI++;
    const wp = this.path[this.pathI];
    if (this.pathI === this.path.length - 1 && Math.hypot(wp.x - this.position.x, wp.z - this.position.z) < 0.25) return null;
    return wp;
  }

  poseState(dt) {
    _d.copy(this.velocity).setY(0).applyAxisAngle(UP, -this.yaw); const l = _d.length() || 1;
    return {
      dt, pos: this.position, yaw: this.yaw, pitch: this.pitch, speed: this.moveSpeed, moveX: _d.x / l, moveZ: _d.z / l,
      crouch: this.crouching ? 1 : 0, ready: this.ready, reload: this.reloadT >= 0 ? this.reloadT / this.wstats.reload : -1,
      headYaw: 0, fired: this.fired,
    };
  }

  // world-space hitboxes from the animated bones
  updateHitboxes() {
    const m = this.model, hb = this.hb, s = hb.segs;
    m.neck.localToWorld(hb.head.set(0, 0.13, 0));
    hb.hips.setFromMatrixPosition(m.hips.matrixWorld); m.spine.localToWorld(hb.neck.set(0, 0.45, 0));
    s[0].a.copy(hb.hips); s[0].b.copy(hb.neck); s[0].r = 0.2;
    let k = 1;
    for (const l of m.legs) {
      s[k].a.setFromMatrixPosition(l.th.matrixWorld); s[k].b.setFromMatrixPosition(l.kn.matrixWorld); s[k].r = 0.095; k++;
      s[k].a.copy(s[k - 1].b); l.kn.localToWorld(s[k].b.set(0, -DIM.shinLen - 0.04, -0.04)); s[k].r = 0.085; k++;
    }
    for (const a of m.arms) {
      s[k].a.setFromMatrixPosition(a.sh.matrixWorld); s[k].b.setFromMatrixPosition(a.el.matrixWorld); s[k].r = 0.07; k++;
      s[k].a.copy(s[k - 1].b); a.el.localToWorld(s[k].b.set(0, -DIM.foreLen - 0.05, 0)); s[k].r = 0.06; k++;
    }
  }

  dispose() { this.ctx.scene.remove(this.model.root); }
}
