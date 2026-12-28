import { friends } from './teams.js';
// Central damage pipeline. Every hit (player or bot) goes through ctx.combat.applyDamage.
export class Combat {
  constructor(ctx) { this.ctx = ctx; this.friendlyFire = true; this.friendlyFireScale = 1; }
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
    const before = target.health + (target.shield || 0);
    if (target.shield > 0) { // ballistic vest (game/vest.js): worn out before the health
      const kept = Math.min(target.shield, amount); target.shield -= kept;
      ctx.events.emit('shield:hit', { actor: target, attacker, left: target.shield, fromPos: opts.fromPos });
      target.health = Math.max(0, target.health - (amount - kept));
    } else target.health = Math.max(0, target.health - amount);
    // damage dealt to enemies (scoreboard DÉG column): only what the target actually lost, no friendly fire / self damage
    if (attacker?.stats && attacker !== target && !friendly) attacker.stats.damage = (attacker.stats.damage || 0) + (before - target.health - (target.shield || 0));
    const killed = target.health <= 0;
    if (target.isPlayer) ctx.events.emit('player:damaged', { amount, fromPos: opts.fromPos || attacker?.position, attacker });
    if (killed) {
      target.alive = false; target.shield = 0;
      target.onDeath?.(attacker, opts);
      ctx.events.emit('actor:killed', { killer: attacker, victim: target, headshot: !!opts.headshot, weapon: opts.weapon });
      if (target.isPlayer) ctx.events.emit('player:died', { killer: attacker });
    }
    return killed;
  }
}
