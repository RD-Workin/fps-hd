// Who is on whose side. Team play: same `team` field. Mêlée générale (free-for-all, src/game/ffa.js): every actor carries
// an `ffa` state object and has no teammate at all, whatever its `team` field says (the team only picks the uniform).
export const friends = (a, b) => !!a && !!b && a !== b && a.team === b.team && !a.ffa && !b.ffa;
export const foes = (a, b) => !!a && !!b && a !== b && !friends(a, b);
// Both sides change places. The player goes with his squad even when he only watches (spectator/: he is not in ctx.actors).
export function swapTeams(ctx) {
  const all = ctx.actors || [], p = ctx.player, other = t => (t === 'ATK' ? 'DEF' : 'ATK');
  for (const a of all) a.team = other(a.team);
  if (p && !all.includes(p)) p.team = other(p.team);
}
// Spectator mode: one more bot, in the player's place
export const seat = ctx => (ctx.spectator?.on ? 1 : 0);
