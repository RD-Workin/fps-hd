// Health that recovers out of combat, so a won fight is not a death sentence against the next enemy: every mode except
// Compétitif (zombies have their own values, zombie.js). Modes with respawns (Capture du drapeau, Mêlée générale, Match à
// mort par équipe) also get a short protection when coming back. Same rules for the bots.
export const RESPAWN = { protect: 2, regenDelay: 6, regen: 14 }; // s, s without damage, HP/s

export function createRespawnRules(ctx, active) {
  const hurtAt = new WeakMap();
  const off = a => { if (a) a.protectedUntil = 0; };
  // firing gives the protection up
  ctx.events?.on?.('weapon:fire', () => off(ctx.player));
  ctx.events?.on?.('bot:fire', ({ bot } = {}) => off(bot));
  ctx.events?.on?.('grenade:throw', ({ actor } = {}) => off(actor));
  const last = new WeakMap(); // actor -> health seen at the previous tick (any drop = damage taken)
  return {
    protect(a) { a.protectedUntil = ctx.time + RESPAWN.protect; hurtAt.delete(a); last.set(a, a.health); },
    update(dt) {
      if (!active()) return;
      for (const a of ctx.actors || []) {
        if (!a.alive) { last.delete(a); continue; }
        if (a.health < (last.get(a) ?? 100) - 0.01) hurtAt.set(a, ctx.time);
        if (a.health < 100 && ctx.time - (hurtAt.get(a) ?? -99) > RESPAWN.regenDelay) a.health = Math.min(100, a.health + RESPAWN.regen * dt);
        last.set(a, a.health);
      }
    },
  };
}
