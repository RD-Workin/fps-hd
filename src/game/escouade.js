// Escouade: each team has a relay (an armoured radio, « antenne » on the screen) in its base. While it stands, the team comes
// back; once it is destroyed, its dead stay dead. The last team with somebody alive wins. Match flow: teamScore.js.
// On a map with places for them, the kill rewards are in parcels that fall at the centre (parcels.js) and the kills give none, nor
// is there a nuke. On the others they are earned by killing, nuke included, as in the other modes.
// See docs/decisions/escouade.md.
//
// Damage to a relay: bullets fired from less than RANGE m, and the explosives soldiers carry, BLAST times stronger. Nothing else:
// the kill rewards never hurt it, and it is never repaired. The longer the match, the weaker the relays (power()).
// Teams, relays and parcels are lists given by the map (world.escouade), nothing here counts on there being two of them.
import * as THREE from 'three';
import { createTeamScore } from './teamScore.js';
import { createRelayVisuals } from './relayModel.js';
import { createParcels } from './parcels.js';
import { FRAG, STICKY } from '../grenades/index.js';
import { SQUADS } from '../core/teams.js';
import { CLAYMORE } from '../gear/placed.js';

export const ESC_RULES = {
  FREEZE: 4, SCORE: 1, MIN_SCORE: 1, MAX_SCORE: 1, STEP: 1, // (no score in this mode)
  RESPAWN: 12, MIN_RESPAWN: 8, MAX_RESPAWN: 20, // s
  HP: 0,             // per member of the team; 0: what the map says, or HP_EACH
  SETUP: 45,         // s at the start during which the relays cannot be hurt
  RANGE: 12,         // m: a bullet from farther does nothing
  BLAST: 3,          // grenades and mines, on top of their normal damage
  STRONG: 180, STEP_T: 60, STEP_K: 0.25, // from 3 min on, +25 % damage every minute
  NEAR: 15, FAR: 30, // m from the relay where a team comes back
  REVEAL: 10, SHOWN: 3, // no relay left: everybody is shown on the map for 3 s every 10 s
  ALERT: 8,          // s without damage before the team is warned again
  HIT_SCORE: 40, KILL_SCORE: 300, // individual score: a point per 40 damage, and for the last blow
};
const HP_EACH = 1500;
const BLASTS = { frag: FRAG, sticky: STICKY, claymore: CLAYMORE };
const SIZE = { w: 1, h: 2.2, d: 0.9 };
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createEscouade(ctx, sd, options = {}) {
  const R = { ...ESC_RULES, ...(options.rules || {}) };
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const visuals = options.noVisuals ? null : createRelayVisuals(ctx);
  const parcels = createParcels(ctx, { visuals: !options.noVisuals });
  const actors = () => ctx.actors || [];
  let bases = [], want = 2, places = [], relays = [], step = 0, bareAt = 0, areas = new Map(), last = null;

  // ---------------------------------------------------------------- relays
  // solid for the bullets, the soldiers and the bots' grid (boxes of world.nav.colliders sit on the local floor)
  // ---------------------------------------------------------------- teams
  // Two teams: the sides of the other modes. More, on a map that has the bases for them: the player's is ATK, his enemies are cut
  // in equal teams, and each match gives the bases again, in the same order around the map.
  const count = () => (ctx.world?.escouade?.more?.[want] ? want : 2);
  function join() { for (const a of actors()) if (a.team !== 'ATK') a.team = 'DEF'; } // back to two sides
  function split() {
    const me = ctx.player.team, n = count(); places = [];
    for (const a of actors()) if (a.team !== me) a.team = me === 'ATK' ? 'DEF' : 'ATK';
    bases = ctx.world?.escouade?.bases || [];
    if (n === 2) return false;
    const foes = actors().filter(a => a.team !== me), list = ctx.world.escouade.more[n], k = Math.random() * n | 0;
    for (const a of actors()) if (a.team === me) a.team = 'ATK';
    ctx.player.team = 'ATK'; // (a spectator is not in the list)
    foes.forEach((a, i) => { a.team = SQUADS[1 + Math.floor(i * (n - 1) / foes.length)].id; });
    bases = list.map((b, i) => ({ ...b, team: SQUADS[(i + k) % n].id }));
    return true;
  }

  function build() {
    clear(); const E = ctx.world?.escouade, HP = R.HP || (bases.length > 2 && E?.hpMany) || E?.hp || HP_EACH;
    for (const b of bases) {
      const n = actors().filter(a => a.team === b.team).length; if (!n) continue;
      const p = b.relay, turned = Math.abs(Math.sin(b.yaw)) > 0.7, x = (turned ? SIZE.d : SIZE.w) / 2, z = (turned ? SIZE.w : SIZE.d) / 2;
      const box = (y0, y1) => new THREE.Box3(new THREE.Vector3(p.x - x, y0, p.z - z), new THREE.Vector3(p.x + x, y1, p.z + z));
      const r = { team: b.team, base: b, position: p, yaw: b.yaw, max: HP * n, hp: HP * n, alive: true, hitAt: -1e9, aim: { x: p.x, y: p.y - 0.1, z: p.z }, // aim: look point of the bots (they add 1.3 m)
        collider: ctx.physics.add(box(p.y, p.y + SIZE.h), 'metal') };
      ctx.physics.solids.push(r.collider);
      const nav = ctx.world?.nav?.colliders; if (nav) nav.push(r.navBox = { box: box(0, SIZE.h), material: 'metal', mesh: null });
      relays.push(r);
    }
    game.relays = relays; areas = new Map();
  }
  function clear() {
    const drop = (list, c) => { const i = list ? list.indexOf(c) : -1; if (i >= 0) list.splice(i, 1); };
    for (const r of relays) { drop(ctx.physics.colliders, r.collider); drop(ctx.physics.solids, r.collider); drop(ctx.world?.nav?.colliders, r.navBox); }
    ctx.physics?.invalidate?.(); relays = game.relays = [];
  }
  const relayOf = team => relays.find(r => r.team === team) || null;
  const standing = team => !!relayOf(team)?.alive;
  // how much a hit counts at this moment of the match
  const power = () => 1 + R.STEP_K * Math.max(0, Math.floor((game.elapsed - R.STRONG) / R.STEP_T));

  function hurt(r, dmg, by) {
    if (game.phase !== 'live' || !r.alive || !by || by.team === r.team || !relayOf(by.team)) return false;
    if (game.elapsed < R.SETUP) { if (by.isPlayer) note('Antenne protégée pendant l\'installation'); return false; }
    dmg = Math.min(r.hp, dmg * power()); r.hp -= dmg;
    if (ctx.time - r.hitAt > R.ALERT) ev('relay:attacked', { relay: r, by });
    r.hitAt = ctx.time; r.lastBy = by;
    if (by.stats) { const n = (by.escDmg || 0) + dmg, k = Math.floor(n / R.HIT_SCORE); by.escDmg = n - k * R.HIT_SCORE; by.stats.score += k; } // whole points
    ev('relay:hit', { relay: r, by, dmg });
    if (r.hp <= 0.5) destroy(r, by);
    return true;
  }
  function destroy(r, by) {
    r.hp = 0; r.alive = false; r.deadAt = ctx.time;
    if (by.stats) { by.stats.score += R.KILL_SCORE; by.stats.captures = (by.stats.captures || 0) + 1; }
    for (const a of actors()) if (a.team === r.team) { ctx.beacons?.remove(a); if (!a.alive && a.esc) Object.assign(a.esc, { respawnAt: null, out: true }); }
    if (!relays.some(x => x.alive)) bareAt = ctx.time;
    ctx.effects?.frag?.(r.position.clone().setY(r.position.y + 1.2)); ctx.effects?.shake?.(Math.max(0, 0.8 - hd(ctx.player.position, r.position) / 40), 0.5);
    ev('relay:destroyed', { relay: r, by, team: r.team });
  }
  let noteAt = -9; // one message at a time to a player whose shots do nothing
  function note(text) { if (ctx.time - noteAt < 4 && ctx.time >= noteAt) return; noteAt = ctx.time; ev('hud:toast', { text, kind: 'warn' }); }

  const active = () => ctx.game?.mode === 'esc' && game.phase === 'live';
  ctx.events?.on?.('weapon:impact', ({ collider, dmg, by } = {}) => {
    if (!collider || !by || !active()) return;
    const r = relays.find(x => x.collider === collider); if (!r) return;
    if (hd(by.position, r.position) > R.RANGE) { if (by.isPlayer && r.alive && by.team !== r.team) note(`Trop loin : l'antenne se détruit à moins de ${R.RANGE} m`); return; }
    hurt(r, dmg || 0, by);
  });
  const at = new THREE.Vector3(), dir = new THREE.Vector3();
  ctx.events?.on?.('grenade:frag', ({ pos, thrower, kind } = {}) => {
    const B = BLASTS[kind]; if (!B || !pos || !active()) return;
    for (const r of relays) {
      const d = r.collider.box.distanceToPoint(pos); if (d > B.radius) continue;
      r.collider.box.getCenter(at); dir.subVectors(at, pos); const L = dir.length(); // a wall between them stops it
      if (L > 0.01) { const w = ctx.physics.raycast(pos, dir.divideScalar(L), L); if (w && w.collider !== r.collider) continue; }
      hurt(r, B.damage * R.BLAST * Math.min(1, (B.radius - d) / (B.radius - B.core)), thrower);
    }
  });

  // ---------------------------------------------------------------- coming back, winning
  // around the relay, on the team's own side; on a cramped map, closer to it rather than nowhere
  function spawnArea(a, cells) {
    let A = areas.get(a.team); if (A?.from === cells) return A.list;
    const r = relayOf(a.team), B = r?.base, ring = near => cells.filter(c => { const d = hd(c, r.position); return d >= near && d <= (B.far || R.FAR) && (!B.centre || hd(c, B.centre) < B.far) && relays.every(o => o === r || hd(c, o.position) > d + 10); });
    let list = r ? ring(B.near || R.NEAR) : cells; if (r && list.length < 12) list = ring(4);
    areas.set(a.team, A = { from: cells, list: list.length ? list : cells }); return A.list;
  }
  const inPlay = team => actors().filter(a => a.team === team && (a.alive || standing(team))).length;
  // places: the teams already out, the last one first
  function checkEnd() {
    const left = relays.filter(r => inPlay(r.team)).map(r => r.team), me = ctx.player?.team;
    for (const r of relays) if (!left.includes(r.team) && !places.includes(r.team)) { places.unshift(r.team); if (relays.length > 2) ev('squad:out', { team: r.team, left: left.length }); }
    // the player's team is out while others fight on: the match is over for him
    if (left.length > 1 && places.includes(me) && !ctx.spectator?.on && !game.playOn) {
      const rank = t => (standing(t) ? 100 : 0) + inPlay(t); return void game.win(left.reduce((x, y) => (rank(y) > rank(x) ? y : x)), 'Votre équipe est éliminée');
    }
    if (left.length === 1) game.win(left[0], 'Dernière équipe en vie');
    else if (!left.length) game.win(last || relays[0].team, 'Dernière équipe en vie'); // both fell in the same instant: the one whose last man died last
  }

  const game = createTeamScore(ctx, sd, {
    mode: 'esc', rules: R, spawnArea, score: inPlay,
    starts: () => Object.fromEntries(bases.map(b => [b.team, b.starts])),
    split, teams: () => (bases.length ? bases : ctx.world?.escouade?.bases || []).map(b => b.team),
    onStart() { step = 0; bareAt = 0; last = null; noteAt = -9; build(); parcels.reset(); game.scoreToWin = Infinity; },
    onLeave() { clear(); join(); bases = []; visuals?.hide(); parcels.clear(); game.useProgress = 0; game.useLabel = ''; game.useAction = null; },
    respawnAt(a) { last = a.team; if (standing(a.team)) return ctx.time + game.respawnDelay; if (a.esc) a.esc.out = true; ctx.beacons?.remove(a); return null; },
    tick(dt) {
      if (game.elapsed >= R.SETUP && game.elapsed - dt < R.SETUP) ev('relay:open', {});
      const k = power(); if (k !== step) { if (step) ev('relay:weaker', { k }); step = k; }
      parcels.tick(dt, game.elapsed);
      checkEnd();
    },
    after(dt) {
      parcels.after(dt); const ui = parcels.ui(ctx.player, game.phase); game.useProgress = ui.progress; game.useLabel = ui.label; game.useAction = ui.progress > 0 ? 'parcel' : null;
      visuals?.update(dt, relays, game.elapsed < R.SETUP);
    },
  });
  Object.assign(game, {
    relays, relayOf, power, inPlay, respawnDelay: R.RESPAWN,
    rewardFor: id => id !== 'nuke' || !game.noKillRewards,
    canHurt: (a, r) => r.alive && game.elapsed >= R.SETUP && hd(a.position, r.position) < R.RANGE - 0.3, // bots
    placeOf: team => { const i = places.indexOf(team); return i < 0 ? 1 : relays.length - places.length + i + 1; },
    setEscSettings({ respawn, squads } = {}) { if (squads) want = +squads; if (Number.isFinite(+respawn) && +respawn > 0) game.respawnDelay = Math.max(R.MIN_RESPAWN, Math.min(R.MAX_RESPAWN, +respawn)); },
    // no relay left on the map: nobody can hide
    revealed: a => !!a?.alive && bareAt > 0 && game.phase === 'live' && (ctx.time - bareAt) % R.REVEAL < R.SHOWN,
    parcels: parcels.list, parcelFor: parcels.near, actorUse: (a, dt) => (game.phase === 'live' ? parcels.open(a, dt) : 0),
  });
  Object.defineProperty(game, 'squads', { get: count }); // number of teams of the next match
  Object.defineProperty(game, 'bare', { get: () => bareAt > 0 });
  Object.defineProperty(game, 'noKillRewards', { get: () => !!ctx.world?.escouade?.parcels.length });
  Object.defineProperty(game, 'setupLeft', { get: () => (game.phase === 'live' ? Math.max(0, R.SETUP - game.elapsed) : 0) });
  return game;
}
