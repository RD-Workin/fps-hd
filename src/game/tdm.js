// Match à mort par équipe (team deathmatch): every enemy killed is worth KILL points for the team, the first team at the target
// score wins the match. Match flow, spawns and respawns: teamScore.js. See docs/decisions/tdm.md.
import { createTeamScore } from './teamScore.js';

export const TDM_RULES = { FREEZE: 4, RESPAWN: 4, KILL: 100, SCORE: 5000, MIN_SCORE: 500, MAX_SCORE: 50000, STEP: 100 };

export function createTdm(ctx, sd, options = {}) {
  const R = { ...TDM_RULES, ...(options.rules || {}) };
  const game = createTeamScore(ctx, sd, { mode: 'tdm', rules: R, onKill: killer => game.addPoints(killer.team, R.KILL) });
  return game;
}
