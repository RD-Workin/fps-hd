import { friends, foes } from './teams.js';
import { isStreakKill } from '../game/streakInfo.js';
// Central damage pipeline. Every hit (player or bot) goes through ctx.combat.applyDamage.
export class Combat {
  constructor(ctx) {
    this.ctx = ctx; this.friendlyFire = true; this.friendlyFireScale = 1;
    this.wounds = new WeakMap(); // target -> those who wounded it since its last life: assists. Not by a kill streak reward
    ctx.events.on('round:start', () => { this.wounds = new WeakMap(); });
  }
  // target, attacker: Actor. opts: { headshot, fromPos (Vector3), weapon }
  applyDamage(target, amount, attacker, opts = {}) {
    const { ctx } = this;
    if (!target || !target.alive || ctx.replay?.round) return false; // killcam of the round: nobody is hurt behind it
    // RC-XD, helicopter, zombie of a pack (game/targets.js): no score, no friendly fire
    if (target.takeHit) return attacker === target.owner || friends(attacker, target.owner) ? false : !!target.takeHit(amount, attacker, opts);
    const friendly = friends(attacker, target);
    if (friendly && !this.friendlyFire) return false;
    if (target.protectedUntil > ctx.time && attacker && attacker !== target) return false; // just respawned (game/respawn.js)
    if (friendly) {
      amount *= this.friendlyFireScale;
      ctx.events.emit('friendly:fire', { attacker, target, amount });
      if (attacker.isPlayer && ctx.time - (this._ffToast || -9) > 2) { this._ffToast = ctx.time; ctx.events.emit('hud:toast', { text: `Tir allié sur ${target.name} !`, kind: 'warn' }); }
    }
    amount *= ctx.perks?.armor(target, opts.weapon) ?? 1; // Résistance (gear/perks.js)
    const before = target.health + (target.shield || 0);
    if (target.shield > 0) { // ballistic vest (game/vest.js): worn out before the health
      const kept = Math.min(target.shield, amount); target.shield -= kept;
      ctx.events.emit('shield:hit', { actor: target, attacker, left: target.shield, fromPos: opts.fromPos });
      target.health = Math.max(0, target.health - (amount - kept));
    } else target.health = Math.max(0, target.health - amount);
    // damage dealt to enemies (scoreboard DÉG column): only what the target actually lost, no friendly fire / self damage
    if (attacker?.stats && attacker !== target && !friendly) attacker.stats.damage = (attacker.stats.damage || 0) + (before - target.health - (target.shield || 0));
    if (attacker && attacker !== target && !friendly) ctx.events.emit('damage:dealt', { attacker, target, amount: before - target.health - (target.shield || 0), weapon: opts.weapon }); // career, weapon by weapon
    const killed = target.health <= 0;
    if (target.isPlayer) ctx.events.emit('player:damaged', { amount, fromPos: opts.fromPos || attacker?.position, attacker });
    if (!killed && attacker && attacker !== target && !isStreakKill(opts.weapon)) { let w = this.wounds.get(target); if (!w) this.wounds.set(target, w = new Set()); w.add(attacker); }
    if (killed) {
      const helped = [...(this.wounds.get(target) || [])].filter(a => a !== attacker && foes(a, target)); this.wounds.delete(target); // before the events: Infecté changes the side of the victim
      target.alive = false; target.shield = 0;
      target.onDeath?.(attacker, opts);
      ctx.events.emit('actor:killed', { killer: attacker, victim: target, headshot: !!opts.headshot, weapon: opts.weapon });
      for (const a of helped) ctx.events.emit('actor:assist', { actor: a, victim: target, killer: attacker }); // scoreboard, career, kill streaks
      if (target.isPlayer) ctx.events.emit('player:died', { killer: attacker });
    }
    return killed;
  }
}
