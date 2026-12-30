// Recon drone (kill streak reward, game/streaks.js): for DRONE.DURATION seconds the owner's side knows where every living
// enemy is. For the player and his team: dots on the minimap and the whole map (hud/minimap.js, hud/bigmap.js). For bots:
// those not fighting already turn towards an enemy close by, as if a teammate had called him out. One drone per side.
import { friends, foes } from '../core/teams.js';

export const DRONE = { DURATION: 15, CALL: 2.5, RANGE: 32 }; // s of flight (game clock), s between two callouts to a bot, m

export function createDrone(ctx) {
  let flights = []; // {owner, until}
  const over = a => flights.find(f => f.owner === a || friends(f.owner, a)) || null; // drone working for this actor
  let callAt = 0;
  return {
    get active() { return !!over(ctx.player); },
    get timeLeft() { const f = over(ctx.player); return f ? Math.max(0, f.until - ctx.time) : 0; },
    duration: DRONE.DURATION,
    covers: a => !!over(a),
    can(a) { return !over(a) && ctx.streaks.ready('drone', a); },
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) return false;
      ctx.streaks.spend('drone', a); flights.push({ owner: a, until: ctx.time + DRONE.DURATION });
      ctx.events.emit('drone:launch', { actor: a, duration: DRONE.DURATION });
      return true;
    },
    cancel() { const gone = flights; flights = []; for (const f of gone) ctx.events.emit('drone:end', { actor: f.owner }); },
    update() {
      if (!flights.length) return;
      for (const f of flights.filter(x => ctx.time >= x.until)) { flights.splice(flights.indexOf(f), 1); ctx.events.emit('drone:end', { actor: f.owner }); }
      if (ctx.time < callAt || ctx.game?.phase !== 'live') return;
      callAt = ctx.time + DRONE.CALL;
      for (const b of ctx.bots?.list || []) {
        if (!b.alive || b.target || !over(b)) continue;
        let best = null, bd = DRONE.RANGE;
        for (const e of ctx.actors) if (e.alive && foes(e, b) && !ctx.perks?.hidden(e)) { const d = e.position.distanceTo(b.position); if (d < bd) { bd = d; best = e; } }
        if (best) { b.lastKnown = best.position.clone(); b.lastKnownT = b.alertT = ctx.time; }
      }
    },
  };
}
