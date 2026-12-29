// Bombardments (kill streak rewards, game/streaks.js): the mortar strike (ctx.strike, one target) and the « Foudroiement »
// (ctx.lightning, three targets, a jet drops its bombs on each). First press: the whole map opens and the mouse (right stick)
// moves the target on it, the player can still walk. Left click picks a target, the last one fires; right click takes back the
// last target, then cancels, the key again cancels (reward kept). What falls bursts on the first thing under the sky: whoever is
// under a roof or behind a wall is safe. Teammates of the caller are spared, the caller is not. Bots call it on points without
// the map (game/botStreaks.js). Drawing of the targets: hud/bigmap.js, minimap.js.
import * as THREE from 'three';
import { friends } from '../core/teams.js';
import { blast } from './blast.js';
import { buildJet } from './streakModels.js';

// s, s, m, m, m, max damage. TARGETS: to pick on the map
export const STRIKE = { id: 'strike', TARGETS: 1, SHELLS: 6, DELAY: 2.5, GAP: 0.45, SPREAD: 7, RADIUS: 7.5, CORE: 2.5, DAMAGE: 150 };
// SHELLS bombs per target, in a line LINE m apart along the path of the jet; STAGGER s between two jets
export const LIGHTNING = { id: 'lightning', TARGETS: 3, SHELLS: 3, DELAY: 3, GAP: 0.12, STAGGER: 0.35, SPREAD: 5, LINE: 4.5, RADIUS: 7.5, CORE: 3, DAMAGE: 170 };
const WHISTLE = 0.9;    // s: heard before each burst
const SKY = 80;         // m: height the shells come from
const GAIN = 1.4;       // cursor px per mouse px
const JET = { SPEED: 150, HEIGHT: 46, AHEAD: 2.2, AFTER: 2.5 }; // m/s, m, s seen before and after its target

export function createStrikes(ctx) {
  const { events, physics } = ctx;
  const cursor = { x: 0, z: 0 };
  const view = { minX: -60, maxX: 60, minZ: -50, maxZ: 50, scale: 6 }; // map shown and its px per meter (hud/bigmap.js)
  const calls = [];     // one per target {kind, owner, target, start, at, end, warned, close}: `close` = the player is in the zone
  const shells = [];    // {pos, at, heard, seen, call}
  const jets = [0, 1, 2].map(() => { const root = buildJet().root; ctx.scene.add(root); return { root, call: null, dir: new THREE.Vector3(), heard: false }; });
  const down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3();
  let aiming = null, held = false; // aiming: kind of strike whose target is being picked
  let marks = [];       // targets already picked
  const endOf = K => K.DELAY + (K.TARGETS - 1) * (K.STAGGER || 0) + (K.SHELLS - 1) * K.GAP;
  const own = K => calls.findLast(c => c.owner === ctx.player && c.kind === K) || null;
  const reach = K => K.SPREAD + K.RADIUS * 0.5; // circle shown on the maps

  // first surface under the sky
  function surface(x, z) { const h = physics.raycast(from.set(x, SKY, z), down, SKY + 5); return h ? h.point.clone() : new THREE.Vector3(x, 0, z); }
  // random point of the zone, streets rather than roofs when there is one
  function impactPoint(target, first) {
    let best = null;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, r = first && !k ? 0 : Math.sqrt(Math.random()) * STRIKE.SPREAD;
      const p = surface(target.x + Math.cos(a) * r, target.z + Math.sin(a) * r);
      if (!best || p.y < best.y) best = p;
      if (p.y < 1.6) break;
    }
    return best;
  }
  function call(K, owner, spots) {
    ctx.streaks.spend(K.id, owner);
    const p = ctx.player.position, way = Math.random() * Math.PI * 2; // the three jets fly in formation
    let close = false; const list = [];
    spots.forEach((at, n) => {
      const target = new THREE.Vector3(at.x, 0, at.z), first = ctx.time + K.DELAY + n * (K.STAGGER || 0);
      const c = { kind: K, owner, target, start: ctx.time, at: first, end: first + (K.SHELLS - 1) * K.GAP, warned: false,
        close: !friends(owner, ctx.player) && Math.hypot(p.x - target.x, p.z - target.z) < K.SPREAD + K.RADIUS }; // nobody spares the player but his team
      calls.push(c); list.push(c); close ||= c.close;
      const jet = K === LIGHTNING ? jets[n] : null; if (jet) { jet.call = c; jet.heard = false; jet.dir.set(Math.sin(way), 0, Math.cos(way)); }
      for (let i = 0; i < K.SHELLS; i++) {
        const pos = jet ? surface(target.x + jet.dir.x * (i - 1) * K.LINE, target.z + jet.dir.z * (i - 1) * K.LINE) : impactPoint(target, i === 0);
        shells.push({ pos, at: first + i * K.GAP, heard: false, seen: false, call: c });
      }
    });
    events.emit('strike:call', { actor: owner, kind: K.id, pos: list[0].target.clone(), close });
  }
  function pick() {
    const K = aiming; marks.push({ x: cursor.x, z: cursor.z });
    if (marks.length < K.TARGETS) { events.emit('strike:pick', { kind: K.id, left: K.TARGETS - marks.length }); return; }
    const spots = marks; aiming = null; marks = []; held = true; // the click that confirms must not fire the weapon
    call(K, ctx.player, spots);
  }
  function burst(s) {
    const p = s.pos.clone(), K = s.call.kind; p.y += 0.3;
    ctx.effects?.shell?.(p);
    events.emit('strike:impact', { pos: p.clone(), weapon: K.id, owner: s.call.owner });
    blast(ctx, p, s.call.owner, { radius: K.RADIUS, core: K.CORE, damage: K.DAMAGE, weapon: K.id });
  }
  function close() { if (aiming) { aiming = null; marks = []; held = true; } }
  events.on('player:died', close);
  function fly() {
    for (const j of jets) {
      if (!j.call) continue;
      const t = ctx.time - j.call.at; // over its target at 0
      if (t > JET.AFTER || t < -JET.AHEAD) { j.root.visible = false; if (t > 0) j.call = null; continue; }
      const p = j.root.position.copy(j.call.target).addScaledVector(j.dir, (t + 0.35) * JET.SPEED); p.y = JET.HEIGHT + Math.max(0, t) ** 2 * 9;
      j.root.rotation.set(Math.max(0, t) * 0.12, Math.atan2(-j.dir.x, -j.dir.z), 0, 'YXZ'); j.root.visible = true;
      if (!j.heard && t > -1.5) { j.heard = true; events.emit('strike:jet', { pos: j.call.target.clone().setY(JET.HEIGHT) }); }
    }
  }

  // one reward: same interface as the others (game/streaks.js), the map and the calls are shared
  const reward = K => ({
    get active() { return !!own(K); }, // the player's own
    get timeLeft() { const c = own(K); return c ? Math.max(0, c.end - ctx.time) : 0; },
    duration: endOf(K),
    get busy() { return calls.some(c => c.kind === K); },
    get taken() { return K === LIGHTNING && this.busy; }, // three jets, for one call
    get canLaunch() { return !own(K) && ctx.streaks.ready(K.id); },
    // spots: one per target, the last one repeated when there are fewer
    callFor(bot, spots) {
      if (this.busy || !ctx.streaks.ready(K.id, bot)) return false;
      const all = [].concat(spots); while (all.length < K.TARGETS) all.push(all[all.length - 1]);
      call(K, bot, all); return true;
    },
    launch() {
      if (aiming) { const same = aiming === K; close(); if (same) return false; }
      if (!this.canLaunch || this.taken || ctx.grenades?.busy || ctx.rcxd?.driving) return false;
      aiming = K; marks = []; held = false; ctx.input.aimDown = false;
      cursor.x = ctx.player.position.x; cursor.z = ctx.player.position.z;
      events.emit('strike:aim', { kind: K.id });
      return true;
    },
    cancel() { close(); for (let i = shells.length - 1; i >= 0; i--) if (shells[i].call.kind === K) shells.splice(i, 1); for (let i = calls.length - 1; i >= 0; i--) if (calls[i].kind === K) calls.splice(i, 1); if (K === LIGHTNING) for (const j of jets) { j.call = null; j.root.visible = false; } },
    update() {},
  });
  const strike = Object.defineProperties(reward(STRIKE), Object.getOwnPropertyDescriptors({
    cursor, view,
    get aiming() { return !!aiming; },
    get aimingId() { return aiming?.id || null; },
    get left() { return aiming ? aiming.TARGETS - marks.length : 0; }, // targets still to pick
    get marks() { return marks; },
    get radius() { return reach(aiming || STRIKE); },
    get blocksFire() { return !!aiming || held; },
    // zones on the maps: those of the player's side, and an enemy one falling on him
    get zones() { return calls.filter(c => c.close || c.owner === ctx.player || friends(c.owner, ctx.player)).map(c => ({ x: c.target.x, z: c.target.z, r: reach(c.kind), foe: c.owner !== ctx.player && !friends(c.owner, ctx.player) })); },
    // after weapon.update and before input.endFrame: the inputs of this frame are still there
    update() {
      const inp = ctx.input;
      if (aiming) {
        if (!ctx.streaks.ready(aiming.id)) close();
        else {
          const px = inp.padDX || 0, py = inp.padDY || 0, inv = inp.invertY ? -1 : 1; // the map is never inverted
          cursor.x += ((inp.mouseDX - px) * GAIN + px) / view.scale; cursor.z += ((inp.mouseDY - py) * GAIN + py) * inv / view.scale;
          cursor.x = Math.min(view.maxX, Math.max(view.minX, cursor.x)); cursor.z = Math.min(view.maxZ, Math.max(view.minZ, cursor.z));
          if (inp.firePressed) pick(); else if (inp.aimDown) { inp.aimDown = false; if (marks.length) marks.pop(); else close(); }
        }
      } else if (held && !inp.fireDown) held = false;
      fly();
      if (!calls.length) return;
      for (const c of calls) if (!c.warned && ctx.time > c.start + 0.7) { // its enemies hear it coming: those quick enough run (same reflex as a grenade)
        c.warned = true;
        for (const b of ctx.bots?.list || []) if (b.alive && !friends(b, c.owner) && Math.hypot(b.position.x - c.target.x, b.position.z - c.target.z) < c.kind.SPREAD + 3) b.dodge?.(c.target, c.at - c.start - 0.7);
      }
      for (let i = 0; i < shells.length; i++) {
        const s = shells[i];
        if (!s.heard && ctx.time >= s.at - WHISTLE) { s.heard = true; events.emit('strike:shell', { pos: s.pos.clone() }); }
        if (!s.seen && ctx.time >= s.at - 0.26) { s.seen = true; ctx.effects?.shellFall?.(s.pos); }
        if (ctx.time >= s.at) { shells.splice(i--, 1); burst(s); if (ctx.game?.phase === 'over') return; }
      }
      for (let i = calls.length - 1; i >= 0; i--) if (!shells.some(s => s.call === calls[i])) calls.splice(i, 1);
    },
  }));
  return { strike, lightning: reward(LIGHTNING) };
}
