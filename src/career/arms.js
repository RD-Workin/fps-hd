// What the player does with each weapon, for the page « Armes » of his profile (hud/careerstats.js), and what kills him.
// profile.arms = { <weapon>: { kills, hs, deaths, shots, hits, damage, time, dist, far } }: deaths = with it in hand, time = seconds in hand and
// alive, dist = metres of all the kills added up, far = the longest. profile.killedBy = { <weapon>: n }. profile.armsSince: day it began (29 Dec. 2026
// for the oldest profiles, whose earlier kills are only in profile.weapons). Zombies never count, as in the rest of the statistics.
// Only listens to the bus; `live()` says whether the current match counts.
import { friends, foes } from '../core/teams.js';
import { WEAPONS } from '../weapon/index.js';
import { blankArm } from './store.js';

export function createArms(ctx, profile, live) {
  const ev = ctx.events, me = ctx.player, on = () => !!profile() && live();
  const arm = id => (profile().arms[id] ||= blankArm()), isGun = id => WEAPONS[id] && !WEAPONS[id].melee;
  let held = null, up = false, at = 0, counted = false; // weapon in hand, alive, since when; the shot being fired has already hit somebody
  // time with the weapon that was in hand until now, then the one in hand from now on
  function tick(alive = up) {
    const dt = ctx.time - at; at = ctx.time;
    if (on() && up && held && dt > 0) arm(held).time += dt;
    held = ctx.weapon?.current || null; up = alive;
  }
  ev.on('weapon:equip', () => tick());
  ev.on('player:respawn', () => tick(true));
  ev.on('round:start', () => tick(false)); ev.on('round:live', () => tick(true)); // waiting for the round does not count
  // one hit per shot at most, even when the pellets of a shotgun reach three men: `weapon:hit` comes before the `weapon:fire` of its shot
  ev.on('weapon:hit', ({ weapon, actor } = {}) => { if (!on() || counted || !isGun(weapon) || friends(me, actor?.owner || actor)) return; counted = true; arm(weapon).hits++; });
  ev.on('weapon:fire', ({ weapon } = {}) => { counted = false; if (on() && isGun(weapon)) arm(weapon).shots++; });
  ev.on('damage:dealt', ({ attacker, target, amount, weapon } = {}) => { if (on() && attacker === me && weapon && !target.isZombie) arm(weapon).damage += amount; });
  ev.on('actor:killed', ({ killer, victim, headshot, weapon } = {}) => {
    if (!victim) return;
    if (victim === me) {
      tick(false); if (!on()) return;
      if (held) arm(held).deaths++;
      if (killer && killer !== me && weapon) profile().killedBy[weapon] = (profile().killedBy[weapon] || 0) + 1;
    } else if (on() && killer === me && weapon && !victim.isZombie && foes(me, victim)) {
      const a = arm(weapon), d = Math.hypot(victim.position.x - me.position.x, victim.position.z - me.position.z);
      a.kills++; if (headshot) a.hs++; a.dist += d; a.far = Math.max(a.far, d);
    }
  });
  return { tick, start(alive = false) { at = ctx.time; held = ctx.weapon?.current || null; up = alive; counted = false; } };
}
