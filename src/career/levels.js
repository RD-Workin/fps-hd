// Career levels. What they unlock in the classes is in unlocks.js.
export const MAX_LEVEL = 50;
// XP per action. Domination / CTF objectives pay well: they do not always come with kills.
export const XP = { KILL: 100, HEADSHOT: 25, ASSIST: 25, ZOMBIE: 15, HELI: 200, WAVE: 150, BOMB: 150, FLAG: 300, FLAG_BACK: 50, ZONE: 100, MATCH: 250, WIN: 500 };
const RANKS = ['Soldat', 'Première classe', 'Caporal', 'Sergent', 'Adjudant', 'Major', 'Lieutenant', 'Capitaine', 'Commandant', 'Colonel', 'Général']; // one every 5 levels

const need = level => 1000 + 250 * (level - 1); // XP from this level to the next one
export const rankOf = level => RANKS[Math.min(RANKS.length - 1, Math.floor(level / 5))];

// level of who is in the match: the profile for the player, multiplayer/identity.js for a bot; null when it has none
export const actorLevel = (ctx, a) => (a?.isPlayer ? ctx.career?.profile && levelOf(ctx.career.profile.xp).level : a?.level) || null;

// total XP -> { level, into: XP inside the level, need, k: 0..1, rank, next: { rank, level } | null }
export function levelOf(xp) {
  let level = 1, into = Math.max(0, xp || 0);
  while (level < MAX_LEVEL && into >= need(level)) into -= need(level++);
  const max = level === MAX_LEVEL, up = (Math.floor(level / 5) + 1) * 5;
  return { level, max, into, need: need(level), k: max ? 1 : into / need(level), rank: rankOf(level), next: max ? null : { rank: rankOf(up), level: up } };
}
