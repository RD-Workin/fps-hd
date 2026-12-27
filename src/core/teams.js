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

// Escouade with more than two teams: the player's one is always 'ATK', the others come from this list. Name in French, feminine
// (« équipe verte »), and colour on the screen; the player's own team is always the blue of the allies.
export const SQUADS = [
  { id: 'ATK', name: 'bleue', color: '#40d9ff' }, { id: 'DEF', name: 'orange', color: '#ff8a3c' }, { id: 'E3', name: 'verte', color: '#6fe06a' }, { id: 'E4', name: 'violette', color: '#b48cff' },
  { id: 'E5', name: 'rouge', color: '#ff4b55' }, { id: 'E6', name: 'rose', color: '#ff93d2' }, { id: 'E7', name: 'blanche', color: '#eef3f6' }, { id: 'E8', name: 'jaune', color: '#f2ee5c' },
];
export const squadOf = team => SQUADS.find(s => s.id === team) || SQUADS[1];
// the soldiers have two uniforms: one for the player's side, one for everybody else
export const uniform = team => (team === 'ATK' || team === 'ZOM' ? team : 'DEF');
// colour of a team on the player's screen while more than two are playing, null otherwise (allies blue, enemies red)
export const squadColor = (ctx, team) => (ctx.game?.mode === 'esc' && ctx.game.relays?.length > 2 ? squadOf(team).color : null);
