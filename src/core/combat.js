import { friends } from './teams.js';
// Central damage pipeline. Every hit (player or bot) goes through ctx.combat.applyDamage.
export class Combat {
  constructor(ctx) { this.ctx = ctx; this.friendlyFire = true; this.friendlyFireScale = 1; }
  // target, attacker: Actor. opts: { headshot, fromPos (Vector3), weapon }
  applyDamage(target, amount, attacker, opts = {}) {
    const { ctx } = this;
    if (!target || !target.alive) return false;
    const friendly = friends(attacker, target);
    if (friendly && !this.friendlyFire) return false;
    if (target.protectedUntil > ctx.time && attacker && attacker !== target) return false; // just respawned (game/respawn.js)
    if (friendly) {
      amount *= this.friendlyFireScale;
      ctx.events.emit('friendly:fire', { attacker, target, amount });
      if (attacker.isPlayer && ctx.time - (this._ffToast || -9) > 2) { this._ffToast = ctx.time; ctx.events.emit('hud:toast', { text: `Tir allié sur ${target.name} !`, kind: 'warn' }); }
    }
    // body armour (competitive mode: target.armor 0..100, target.helmet). opts.pen = share of the damage that goes through
    // the vest (weapon armour ratio); the vest absorbs half of the rest. Legs are never covered, the head only with a helmet.
    if (target.armor > 0 && !opts.explosion && opts.part !== 'thigh' && opts.part !== 'shin' && (!opts.headshot || target.helmet)) {
      const through = amount * (opts.pen ?? 0.775);
      let absorbed = (amount - through) * 0.5;
      if (absorbed > target.armor) { absorbed = target.armor; amount = amount - target.armor * 2; } else amount = through;
      target.armor = Math.max(0, target.armor - absorbed);
      if (target.armor <= 0) target.helmet = false;
      opts.armorHit = true;
    }
    const before = target.health;
    target.health = Math.max(0, target.health - amount);
    // damage dealt to enemies (scoreboard DÉG column): only what the target actually lost, no friendly fire / self damage
    if (attacker?.stats && attacker !== target && !friendly) attacker.stats.damage = (attacker.stats.damage || 0) + (before - target.health);
    const killed = target.health <= 0;
    if (target.isPlayer) ctx.events.emit('player:damaged', { amount, fromPos: opts.fromPos || attacker?.position, attacker });
    if (killed) {
      target.alive = false;
      target.onDeath?.(attacker, opts);
      ctx.events.emit('actor:killed', { killer: attacker, victim: target, headshot: !!opts.headshot, weapon: opts.weapon });
      if (target.isPlayer) ctx.events.emit('player:died', { killer: attacker });
    }
    return killed;
  }
}
