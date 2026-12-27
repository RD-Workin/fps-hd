// What the bots shout, from where they stand: reloading, enemy seen, man down... Heard from both sides: an enemy who reloads
// close by gives himself away. Each bot keeps one voice; the player's side and the others do not share theirs.
import { friends, foes } from '../core/teams.js';

export const CALLOUTS = {
  EAR: { ally: 38, enemy: 22 },  // m from the camera: beyond, he is not heard, and does not take the turn of another
  VOICES: 2, GAP: 0.45,          // at most so many at once, s between two starts
  SAME: 2.2,                     // s before the same bot speaks again
  // s before anyone of the same side says the same kind of thing again
  REST: { reload: 3, contact: 5, kill: 5, manDown: 8, hurt: 6, frag: 4, smoke: 6, flash: 6, blind: 6, zombie: 9, friendly: 3 },
};
const C = CALLOUTS;

export function createCallouts(ctx, { ac, play, has, count, volume }) {
  const E = ctx.events, st = new WeakMap(), talking = [], rest = new Map();
  let nextAt = 0, tick = 0, turn = 0;
  const camPos = new ctx.THREE.Vector3(), pos = new ctx.THREE.Vector3();
  const of = b => {
    let s = st.get(b); if (s) return s;
    const ours = ctx.game?.mode === 'zombie' || !b.ffa && b.team === ctx.player?.team, cut = Math.ceil(count * 0.6), n = turn++; // the first voices for us, the last ones for them
    st.set(b, s = { voice: b.ffa ? n % count : ours ? n % cut : cut + n % (count - cut), rate: 0.95 + (n * 7 % 5) * 0.025, at: -1e9, hp: b.health, reload: false, target: null, seenAt: -1e9 });
    return s;
  };
  const mute = b => !b?.isBot || !b.alive || b.melee || ctx.game?.isInfected?.(b); // the infected have nothing left to say
  const reach = b => (ctx.game?.mode === 'zombie' || !b.ffa && b.team === ctx.player?.team ? C.EAR.ally : C.EAR.enemy);
  // kind: what it is about (turns); line: words, `kind` by default
  function shout(b, kind, { line = kind, delay = 0, odds = 1 } = {}) {
    if (mute(b) || ctx.game?.phase !== 'live' || ctx.replay?.mute || ac.state !== 'running' || !volume() || Math.random() > odds) return false;
    const now = ac.currentTime, s = of(b), key = (b.ffa ? 'ffa' : b.team) + kind, name = `vox:${s.voice}:${line}`;
    if (now < nextAt || now - s.at < C.SAME || now < (rest.get(key) ?? 0) || talking.length >= C.VOICES || !has(name)) return false;
    ctx.camera.getWorldPosition(camPos); b.getEyePosition(pos);
    const d = camPos.distanceTo(pos); if (d > reach(b)) return false;
    const hidden = d > 1.5 && !ctx.physics.lineOfSight(camPos, pos);
    // behind a wall: duller, but still understood. A shout carries further than a footstep, hence the gain rising with distance
    const v = play(name, { pos, bus: 'vox', prio: 4, max: 1, delay, rate: s.rate, pitchVar: 0.012, gain: (hidden ? 0.75 : 1) * Math.sqrt(Math.max(1, d / 3)), occlude: false, lp: hidden ? 2600 : 20000, send: 0.14 * volume() });
    if (!v) return false;
    s.at = now; nextAt = now + delay + C.GAP; rest.set(key, now + (C.REST[kind] ?? 3));
    talking.push({ b, v, src: v.src }); api.last = { bot: b, line, d }; api.count++;
    return true;
  }
  const nearest = (p, r, ok) => { let best = null, bd = r; for (const b of ctx.bots?.list || []) if (!mute(b) && ok(b)) { const d = b.position.distanceTo(p); if (d < bd) { bd = d; best = b; } } return best; };
  const near = (b, r) => ctx.actors.some(a => a.alive && friends(a, b) && a.position.distanceTo(b.position) < r); // somebody to talk to

  function spotted(b, e) {
    if (e.isZombie) return shout(b, 'zombie', { odds: 0.5, delay: 0.2 });
    const place = ctx.game?.zoneAt?.(e)?.name || (ctx.game?.mode === 'sd' || ctx.game?.mode === 'comp' ? ctx.game.siteAt?.(e.position)?.name ?? ctx.game.siteAt?.(e.position) : null);
    const up = e.position.y - b.position.y; // a roof or a window, not the top of a sloping street
    const line = e.weapon === 'sniper' || e.isPlayer && ctx.weapon?.def?.cat === 'sniper' ? 'sniper' : up > 3 && up > e.position.distanceTo(b.position) * 0.2 ? 'above' : /^[ABC]$/.test(place) ? 'contact' + place : 'contact';
    return shout(b, 'contact', { line, delay: 0.15 + Math.random() * 0.2 });
  }
  function watch() {
    for (const b of ctx.bots?.list || []) {
      const s = of(b), t = ctx.time;
      if (!b.alive) { s.hp = 0; s.reload = false; s.target = null; continue; }
      const reload = b.reloadT >= 0, hit = s.hp - b.health, e = b.target;
      // a magazine changed in the middle of a fight, not the one topped up on the way
      if (reload && !s.reload && t - Math.max(b.lastKnownT ?? -1e9, b.targetSeenAt ?? -1e9) < 5 && near(b, 25)) shout(b, 'reload', { delay: 0.1 });
      else if (hit >= 25 && b.health > 0) shout(b, 'hurt', { odds: 0.5, delay: 0.15 });
      else if (e && e !== s.target && t - s.seenAt > 6 && near(b, 40)) spotted(b, e);
      if (e) s.seenAt = t; s.target = e; s.reload = reload; s.hp = b.health;
    }
  }

  E.on('actor:killed', ({ killer, victim } = {}) => {
    if (!victim) return;
    if (killer && foes(killer, victim)) shout(killer, 'kill', { odds: victim.isZombie ? 0.08 : 0.55, delay: 0.45 });
    if (!victim.isZombie && !victim.ffa) { const b = nearest(victim.position, 15, b => friends(b, victim)); if (b) shout(b, 'manDown', { odds: 0.7, delay: 0.7 }); }
  });
  E.on('grenade:throw', ({ actor, kind } = {}) => { const k = kind === 'sticky' ? 'frag' : kind; if (C.REST[k] && ['frag', 'smoke', 'flash'].includes(k) && near(actor, 25)) shout(actor, k); });
  E.on('grenade:flashed', ({ actor, amount } = {}) => { if (amount > 0.5) shout(actor, 'blind', { delay: 0.3 }); });
  E.on('bomb:planting', ({ actor } = {}) => shout(actor, 'plant'));
  E.on('bomb:defusing', ({ actor } = {}) => shout(actor, 'defuse'));
  E.on('flag:taken', ({ actor } = {}) => shout(actor, 'flag', { delay: 0.2 }));
  E.on('friendly:fire', ({ attacker, target } = {}) => { if (attacker?.isPlayer) shout(target, 'friendly', { delay: 0.1 }); });
  E.on('round:start', () => { rest.clear(); nextAt = 0; });

  const api = {
    shout, last: null, count: 0, voiceOf: b => of(b).voice,
    update(dt) {
      const now = ac.currentTime;
      for (let i = talking.length - 1; i >= 0; i--) {
        const { b, v, src } = talking[i];
        if (v.src !== src || now >= v.end) { talking.splice(i, 1); continue; }
        if (!b.alive || ctx.replay?.mute) { v.g.gain.setTargetAtTime(0, now, 0.03); v.end = Math.min(v.end, now + 0.2); talking.splice(i, 1); continue; } // cut short
        const p = v.panner; b.getEyePosition(pos);
        if (p.positionX) { p.positionX.setTargetAtTime(pos.x, now, 0.03); p.positionY.setTargetAtTime(pos.y, now, 0.03); p.positionZ.setTargetAtTime(pos.z, now, 0.03); }
      }
      if ((tick -= dt) > 0) return; tick = 0.1;
      if (ctx.game?.phase === 'live') watch();
    },
  };
  return api;
}
