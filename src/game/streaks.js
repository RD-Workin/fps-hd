// Kill streaks: enemies killed in a row without dying earn rewards, each one at `kills` kills. Prices, keys and texts:
// game/streakInfo.js; the rules of each reward are in its own file, on ctx[id] (canLaunch, launch, update, cancel, active, timeLeft).
// The player earns the three rewards of his class (weapon/loadout.js) and the nuke; every bot has three of its own, drawn at
// the start of the match, and the nuke. They use them through game/botStreaks.js.
// One earned is locked until the other rewards of the class have been earned once too; then all are open
// again and the count towards them restarts from zero. ASSISTS assists count as one kill towards them, not
// towards the nuke. A death opens everything again as well. The nuke is apart: every 25 kills in a row, whatever the others.
// A reward is kept until used, even after a death; only the count and the locks restart. This file owns the count, the stock and the
// keys. Not in Zombies nor in Course aux armes (game.noStreaks).
// A mode may keep only some of them, for some players: game.rewardFor(id, actor) (Infecté: the nuke, for the survivors). HUD: hud/streaks.js.
// game.noKillRewards (Escouade): kills give nothing, the rewards come from elsewhere through streaks.give.
// See docs/decisions/streaks.md.
import { foes } from '../core/teams.js';
import { REWARDS, REWARD, CHOICES, PICKS, SLOT_KEYS, isStreakKill } from './streakInfo.js';
import { PERK } from '../gear/perks.js';
import { createTargets } from './targets.js';
import { createDrone } from './drone.js';
import { createRcxd } from './rcxd.js';
import { createSupply } from './supply.js';
import { createVest } from './vest.js';
import { createStrikes } from './strike.js';
import { createHeli } from './heli.js';
import { createPack, PACK } from './pack.js';
import { createNuke } from './nuke.js';
import { createBotStreaks } from './botStreaks.js';

export { REWARDS };
const ASSISTS = 2; // as many as one kill
const draw = () => { const a = [...CHOICES]; while (a.length > PICKS) a.splice(Math.random() * a.length | 0, 1); return a; };

export function createStreaks(ctx) {
  let all = new Map(); // actor -> {count, assists, run, got, stock}, for this match; count: kills in a row; run: kills and pairs of assists since the rewards were last open; got: those locked; order: in stock, the oldest first
  const of = a => { let s = all.get(a); if (!s) all.set(a, s = { count: 0, assists: 0, run: 0, got: new Set(), order: [], stock: Object.fromEntries(REWARDS.map(r => [r.id, 0])), at: 0, picks: a.isPlayer ? null : draw() }); return s; }; // at: time of the last reward
  const picksOf = a => (a.isPlayer ? null : a.cls?.streaks || of(a).picks) || (ctx.weapon?.loadout?.on !== false && ctx.weapon?.loadout?.active?.streaks) || CHOICES;
  const chosen = (id, a) => id === 'nuke' || picksOf(a).includes(id);
  const price = (id, a = ctx.player) => REWARD[id].kills - (id !== 'nuke' && ctx.perks?.has(a, 'raccourci') ? PERK.CHEAPER : 0);
  // all those he can earn are locked: they open again. Also when a change of class between two rounds leaves only locked ones
  const renew = (a, s) => { const ids = picksOf(a).filter(id => streaks.allowed(id, a)); if (!s.got.size || !ids.every(id => s.got.has(id))) return false; s.got.clear(); s.run = 0; return ids.length > 1; };
  const add = (s, id) => { s.stock[id]++; s.at = ctx.time; if (!s.order.includes(id)) s.order.push(id); };
  const streaks = {
    list: REWARDS,
    get enabled() { return ctx.game?.mode !== 'zombie' && !ctx.game?.noStreaks; },
    of,
    allowed: (id, a) => ctx.game?.rewardFor?.(id, a) ?? true,
    // earned by this actor: chosen in his class. One already in stock can be used whatever the class.
    picked: (id, a = ctx.player) => chosen(id, a),
    // earned already, waiting for the others of the class (never the nuke); kills towards it
    locked: (id, a = ctx.player) => of(a).got.has(id),
    price, // kills it asks from this actor
    toward(id, a = ctx.player) { const s = of(a), k = price(id, a); return id === 'nuke' ? s.count % k : Math.min(s.run, k); },
    half: (a = ctx.player) => of(a).assists % ASSISTS > 0, // an assist waits for the next one
    // one more in stock, not earned by kills (e.g. found in a crate); `launch` of the reward then uses it as usual
    give(a, id) { const s = of(a); add(s, id); if (id === 'pack') ctx.pack.warm(); if (a.isPlayer) ctx.events.emit('streak:ready', { id, streak: 0, stock: s.stock[id], given: true }); },
    get count() { return of(ctx.player).count; }, // the player's
    get stock() { return of(ctx.player).stock; },
    // common conditions of every reward: one in stock, round running, owner alive
    ready(id, a = ctx.player) { return this.enabled && this.allowed(id, a) && of(a).stock[id] > 0 && ctx.game?.phase === 'live' && !!a?.alive; },
    spend(id, a = ctx.player) { const s = of(a); s.stock[id]--; s.order = s.order.filter(x => x !== id); if (s.stock[id] > 0) s.order.push(id); },
    // the player's rewards waiting to be used, the oldest first: place 1 is the first key. Not the one at work already, nor one
    // that only one can use at a time and somebody else is using (`taken`)
    get queue() {
      const s = of(ctx.player), at = id => { const i = s.order.indexOf(id); return i < 0 ? REWARDS.length : i; };
      return REWARDS.map(r => r.id).filter(id => s.stock[id] > 0 && this.allowed(id, ctx.player) && !ctx[id].active && !ctx[id].taken).sort((a, b) => at(a) - at(b));
    },
    // used by the player whatever its place: its tile under the finger, the D-pad (again: closes the map of a strike)
    launch(id) { return !!id && this.enabled && ctx[id].launch(); },
    // shown on the HUD: those of the class and those in stock or at work;
    // a nuke that the target score leaves no time to earn (20 kills win a default Mêlée générale) is not shown
    possible(r) { const g = ctx.game; return this.allowed(r.id, ctx.player) && (chosen(r.id, ctx.player) || this.stock[r.id] > 0 || ctx[r.id].active) && !(g?.rules?.KILL && g.scoreToWin / g.rules.KILL <= r.kills); },
    // gamepad: reward used now by the D-pad (core/gamepad.js): the nuke, else the first of the line
    get next() { return ctx.nuke.canLaunch ? 'nuke' : this.queue.find(id => this.ready(id)) || ''; },
    update(dt) { for (const r of REWARDS) ctx[r.id].update(dt); if (streaks.enabled) bots.update(); },
  };
  ctx.streaks = streaks;
  ctx.targets = createTargets(ctx);
  ctx.drone = createDrone(ctx); ctx.rcxd = createRcxd(ctx); ctx.supply = createSupply(ctx); ctx.vest = createVest(ctx); Object.assign(ctx, createStrikes(ctx));
  ctx.heli = createHeli(ctx); ctx.pack = createPack(ctx); ctx.nuke = createNuke(ctx);
  const bots = createBotStreaks(ctx);

  function reward(a, s, id) {
    add(s, id); if (id !== 'nuke') s.got.add(id);
    ctx.events.emit('streak:earned', { actor: a, id });
    if (a.isPlayer) ctx.events.emit('streak:ready', { id, streak: price(id, a), stock: s.stock[id] });
  }
  // one step towards the rewards of the class
  function advance(a, s) {
    renew(a, s); s.run++;
    const open = id => id !== 'nuke' && !s.got.has(id) && chosen(id, a) && streaks.allowed(id, a);
    if (s.run >= price('pack', a) - PACK.WARM && open('pack')) ctx.pack.warm(); // fetches the models
    for (const r of REWARDS) if (open(r.id) && s.run >= price(r.id, a)) reward(a, s, r.id);
    if (renew(a, s) && a.isPlayer) ctx.events.emit('streak:renew');
  }
  ctx.events.on('actor:killed', ({ killer, victim, weapon } = {}) => {
    if (victim) { const v = of(victim); v.count = v.assists = v.run = 0; v.got.clear(); }
    if (!streaks.enabled || !killer?.alive || !foes(killer, victim)) return; // e.g. own grenade going off after death
    if (isStreakKill(weapon)) return; // a strike does not pay for the next one
    const s = of(killer); s.count++;
    if (ctx.game?.noKillRewards) return;
    if (s.count % REWARD.nuke.kills === 0 && streaks.allowed('nuke', killer)) reward(killer, s, 'nuke');
    advance(killer, s);
  });
  ctx.events.on('actor:assist', ({ actor, victim }) => {
    if (!streaks.enabled || !actor.alive || victim.isZombie || ctx.game?.noKillRewards) return;
    const s = of(actor); if (++s.assists % ASSISTS === 0) advance(actor, s);
  });
  const cancel = () => { for (const r of REWARDS) if (r.id !== 'nuke') ctx[r.id].cancel(); };
  ctx.events.on('round:start', ({ round } = {}) => {
    cancel(); // not the nuke: its countdown goes on from one round to the next
    if (round === 1) { all = new Map(); ctx.nuke.reset(); bots.reset(); } // new match
  });
  ctx.events.on('match:end', () => { cancel(); ctx.nuke.cancel(); });
  addEventListener('keydown', e => {
    if (e.repeat || ctx.paused || !ctx.input.locked) return;
    const n = SLOT_KEYS.indexOf(e.code); if (n >= 0) streaks.launch(streaks.queue[n]);
  });
  return streaks;
}
