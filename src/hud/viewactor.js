// Actor the player is looking through: himself, or once dead the actor followed by the spectator camera
// (core/player.js updateSpectator), or the RC-XD he drives (game/rcxd.js). The minimap and the whole map are centred on / oriented by it.
export function viewActor(ctx) {
  const p = ctx.player;
  if (ctx.rcxd?.car) return ctx.rcxd.car;
  return p && !p.alive && p.spectating ? p.spectating : p;
}
