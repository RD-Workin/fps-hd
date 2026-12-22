// Recon drone (kill streak reward, game/streaks.js): shows every living enemy on the minimap and the whole map for
// DRONE.DURATION seconds. The dots are drawn by hud/minimap.js and hud/bigmap.js.
export const DRONE = { DURATION: 15 }; // seconds of flight (game clock)

export function createDrone(ctx) {
  let until = 0; // ctx.time at which the drone in flight ends, 0 = none
  return {
    get active() { return until > 0; },
    get timeLeft() { return until ? Math.max(0, until - ctx.time) : 0; },
    duration: DRONE.DURATION,
    get canLaunch() { return !until && ctx.streaks.ready('drone'); },
    launch() {
      if (!this.canLaunch) return false;
      ctx.streaks.spend('drone'); until = ctx.time + DRONE.DURATION;
      ctx.events.emit('drone:launch', { duration: DRONE.DURATION });
      return true;
    },
    cancel() { if (!until) return; until = 0; ctx.events.emit('drone:end', {}); },
    update() { if (until && ctx.time >= until) this.cancel(); },
  };
}
