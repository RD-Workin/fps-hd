// Recon drone: every DRONE.KILLS enemies killed in a row without dying earns the player one drone. Launched with KeyQ
// (A on AZERTY, rebindable) it shows every living enemy on the minimap and the whole map for DRONE.DURATION seconds.
// Works in every mode with an enemy team or opponents; not in Zombies, whose horde is always on the map.
// The HUD part is hud/drone.js, the dots are drawn by hud/minimap.js and hud/bigmap.js. See docs/decisions/drone.md.
import { foes } from '../core/teams.js';

export const DRONE = { KILLS: 3, DURATION: 15 }; // kills in a row for one drone, seconds of flight (game clock)

export function createDrone(ctx) {
  const ev = (n, p) => ctx.events.emit(n, p);
  let streak = 0, charges = 0, until = 0; // until: ctx.time at which the drone in flight ends, 0 = none

  const drone = {
    get enabled() { return ctx.game?.mode !== 'zombie'; },
    get streak() { return streak; },
    get progress() { return streak % DRONE.KILLS; }, // kills towards the next drone
    get charges() { return charges; },
    get active() { return until > 0; },
    get timeLeft() { return until ? Math.max(0, until - ctx.time) : 0; },
    get canLaunch() { return this.enabled && charges > 0 && !until && ctx.game?.phase === 'live' && !!ctx.player?.alive; },
    launch() {
      if (!this.canLaunch) return false;
      charges--; until = ctx.time + DRONE.DURATION;
      ev('drone:launch', { duration: DRONE.DURATION });
      return true;
    },
    update() { if (until && ctx.time >= until) stop(); },
  };
  function stop() { if (!until) return; until = 0; ev('drone:end', {}); }

  ctx.events.on('actor:killed', ({ killer, victim } = {}) => {
    if (victim?.isPlayer) { streak = 0; return; } // drones already earned are kept
    if (!drone.enabled || !killer?.isPlayer || !killer.alive || !foes(killer, victim)) return; // e.g. own grenade going off after death
    if (++streak % DRONE.KILLS === 0) { charges++; ev('drone:ready', { charges, streak }); }
  });
  ctx.events.on('round:start', ({ round } = {}) => {
    stop();
    if (round === 1) { streak = 0; charges = 0; } // new match
  });
  ctx.events.on('match:end', stop);
  addEventListener('keydown', e => { if (e.code === 'KeyQ' && !e.repeat && !ctx.paused && ctx.input.locked) drone.launch(); });
  return drone;
}
