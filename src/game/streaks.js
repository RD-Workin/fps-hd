// Kill streaks: enemies killed by the player in a row without dying earn rewards, each one every `kills` kills:
// recon drone (3, game/drone.js), supply crate (5, game/supply.js), mortar strike (7, game/strike.js).
// A reward is kept until used, even after a death; only the count restarts. This file owns the count, the stock and the
// keys; each reward owns its rules (canLaunch, launch, update, cancel). Not in Zombies nor in Course aux armes (game.noStreaks). HUD: hud/streaks.js.
// See docs/decisions/streaks.md.
import { foes } from '../core/teams.js';
import { createDrone } from './drone.js';
import { createSupply } from './supply.js';
import { createStrike } from './strike.js';

export const REWARDS = [
  { id: 'drone', kills: 3, code: 'KeyQ' },  // A on AZERTY
  { id: 'supply', kills: 5, code: 'KeyY' },
  { id: 'strike', kills: 7, code: 'KeyU' },
];

export function createStreaks(ctx) {
  let count = 0;
  const stock = Object.fromEntries(REWARDS.map(r => [r.id, 0]));
  const streaks = {
    list: REWARDS,
    get enabled() { return ctx.game?.mode !== 'zombie' && !ctx.game?.noStreaks; },
    get count() { return count; },
    stock,
    // common conditions of every reward: one in stock, round running, player alive
    ready(id) { return this.enabled && stock[id] > 0 && ctx.game?.phase === 'live' && !!ctx.player?.alive; },
    spend(id) { stock[id]--; },
    // gamepad: first reward that can be used now (core/gamepad.js)
    get next() { return REWARDS.find(r => ctx[r.id].canLaunch) || null; },
    update(dt) { for (const r of REWARDS) ctx[r.id].update(dt); },
  };
  ctx.streaks = streaks;
  ctx.drone = createDrone(ctx); ctx.supply = createSupply(ctx); ctx.strike = createStrike(ctx);

  ctx.events.on('actor:killed', ({ killer, victim, weapon } = {}) => {
    if (victim?.isPlayer) { count = 0; return; }
    if (!streaks.enabled || !killer?.isPlayer || !killer.alive || !foes(killer, victim)) return; // e.g. own grenade going off after death
    if (weapon === 'strike') return; // a strike does not pay for the next one
    count++;
    for (const r of REWARDS) if (count % r.kills === 0) { stock[r.id]++; ctx.events.emit('streak:ready', { id: r.id, streak: count, stock: stock[r.id] }); }
  });
  const cancel = () => { for (const r of REWARDS) ctx[r.id].cancel(); };
  ctx.events.on('round:start', ({ round } = {}) => {
    cancel();
    if (round === 1) { count = 0; for (const r of REWARDS) stock[r.id] = 0; } // new match
  });
  ctx.events.on('match:end', cancel);
  addEventListener('keydown', e => {
    if (e.repeat || ctx.paused || !ctx.input.locked) return;
    const r = REWARDS.find(x => x.code === e.code); if (r) ctx[r.id].launch();
  });
  return streaks;
}
