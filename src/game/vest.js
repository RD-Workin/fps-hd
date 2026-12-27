// Ballistic vest (kill streak reward, game/streaks.js): VEST.SHIELD points that every hit wears out before the health
// (core/combat.js). Kept until they are used up or until death. Bar above the health: hud/streaks.js.
export const VEST = { SHIELD: 100 };

export function createVest(ctx) {
  return {
    get active() { return ctx.player.shield > 0; },
    get timeLeft() { return ctx.player.shield; }, // points, not seconds (see `suffix`)
    duration: VEST.SHIELD, suffix: '',
    can: a => !(a.shield > 0) && ctx.streaks.ready('vest', a),
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) return false;
      ctx.streaks.spend('vest', a); a.shield = VEST.SHIELD;
      ctx.events.emit('vest:on', { actor: a });
      return true;
    },
    cancel() { ctx.player.shield = 0; for (const a of ctx.actors) a.shield = 0; },
    update() {},
  };
}
