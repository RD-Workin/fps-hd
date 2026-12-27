// Kill streaks: enemies killed in a row without dying earn rewards, each one every `kills` kills: recon drone (3,
// game/drone.js), supply crate (5, game/supply.js), mortar strike (7, game/strike.js), nuke (25, game/nuke.js: wins the match).
// Same rules for the player and for the bots, who use theirs through game/botStreaks.js.
// A reward is kept until used, even after a death; only the count restarts. This file owns the count, the stock and the
// keys; each reward owns its rules (canLaunch, launch, update, cancel). Not in Zombies nor in Course aux armes (game.noStreaks).
// A mode may keep only some of them, for some players: game.rewardFor(id, actor) (Infecté: the nuke, for the survivors). HUD: hud/streaks.js.
// game.noKillRewards (Escouade): kills give nothing, the rewards come from elsewhere through streaks.give.
// See docs/decisions/streaks.md.
import { foes } from '../core/teams.js';
import { createDrone } from './drone.js';
import { createSupply } from './supply.js';
import { createStrike } from './strike.js';
import { createNuke } from './nuke.js';
import { createBotStreaks } from './botStreaks.js';

export const REWARDS = [
  { id: 'drone', kills: 3, code: 'KeyQ' },  // A on AZERTY
  { id: 'supply', kills: 5, code: 'KeyY' },
  { id: 'strike', kills: 7, code: 'KeyU' },
  { id: 'nuke', kills: 25, code: 'KeyI' },
];

export function createStreaks(ctx) {
  let all = new Map(); // actor -> {count, stock}, for this match
  const of = a => { let s = all.get(a); if (!s) all.set(a, s = { count: 0, stock: Object.fromEntries(REWARDS.map(r => [r.id, 0])), at: 0 }); return s; }; // at: time of the last reward
  const streaks = {
    list: REWARDS,
    get enabled() { return ctx.game?.mode !== 'zombie' && !ctx.game?.noStreaks; },
    of,
    allowed: (id, a) => ctx.game?.rewardFor?.(id, a) ?? true,
    get count() { return of(ctx.player).count; }, // the player's
    get stock() { return of(ctx.player).stock; },
    // common conditions of every reward: one in stock, round running, owner alive
    ready(id, a = ctx.player) { return this.enabled && this.allowed(id, a) && of(a).stock[id] > 0 && ctx.game?.phase === 'live' && !!a?.alive; },
    spend(id, a = ctx.player) { of(a).stock[id]--; },
    // one more in stock, not earned by kills (a parcel of Escouade); `launch` of the reward then uses it as usual
    give(a, id) { const s = of(a); s.stock[id]++; s.at = ctx.time; if (a.isPlayer) ctx.events.emit('streak:ready', { id, streak: 0, stock: s.stock[id], given: true }); },
    // a nuke that the target score leaves no time to earn (20 kills win a default Mêlée générale) is not shown
    possible(r) { const g = ctx.game; return this.allowed(r.id, ctx.player) && !(g?.rules?.KILL && g.scoreToWin / g.rules.KILL <= r.kills); },
    // gamepad: reward used now by the D-pad (core/gamepad.js), the nuke before the others
    get next() { return ctx.nuke.canLaunch ? REWARDS.find(r => r.id === 'nuke') : REWARDS.find(r => ctx[r.id].canLaunch) || null; },
    update(dt) { for (const r of REWARDS) ctx[r.id].update(dt); if (streaks.enabled) bots.update(); },
  };
  ctx.streaks = streaks;
  ctx.drone = createDrone(ctx); ctx.supply = createSupply(ctx); ctx.strike = createStrike(ctx); ctx.nuke = createNuke(ctx);
  const bots = createBotStreaks(ctx);

  ctx.events.on('actor:killed', ({ killer, victim, weapon } = {}) => {
    if (victim) of(victim).count = 0;
    if (!streaks.enabled || !killer?.alive || !foes(killer, victim)) return; // e.g. own grenade going off after death
    if (weapon === 'strike') return; // a strike does not pay for the next one
    const s = of(killer); s.count++;
    if (ctx.game?.noKillRewards) return;
    for (const r of REWARDS) if (s.count % r.kills === 0 && streaks.allowed(r.id, killer)) {
      s.stock[r.id]++; s.at = ctx.time;
      if (killer.isPlayer) ctx.events.emit('streak:ready', { id: r.id, streak: s.count, stock: s.stock[r.id] });
    }
  });
  const cancel = () => { for (const r of REWARDS) if (r.id !== 'nuke') ctx[r.id].cancel(); };
  ctx.events.on('round:start', ({ round } = {}) => {
    cancel(); // not the nuke: its countdown goes on from one round to the next
    if (round === 1) { all = new Map(); ctx.nuke.reset(); bots.reset(); } // new match
  });
  ctx.events.on('match:end', () => { cancel(); ctx.nuke.cancel(); });
  addEventListener('keydown', e => {
    if (e.repeat || ctx.paused || !ctx.input.locked) return;
    const r = REWARDS.find(x => x.code === e.code); if (r) ctx[r.id].launch();
  });
  return streaks;
}
