// Course aux armes (gun game): the Mêlée générale (ffa.js: spawns, respawns, ranking) with one weapon at a time. Everybody
// starts with the first weapon of LADDER, every kill gives the next one, a death costs nothing, and the first player with a
// kill at each weapon wins. The level is the number of kills, so scoreOf(a) = weapons done and scoreToWin = LADDER.length.
// No frag grenades and no kill streak rewards: every kill comes from the weapon in hand. See docs/decisions/gungame.md.
import { createFfa } from './ffa.js';

// easy weapons first, then the ones that ask for aim, pistols last
export const LADDER = ['vega', 'frelon', 'brisant', 'c2', 'rifle', 'kr7', 'enclume', 'sr3', 'sniper', 'm50', 'g45', 'p9'];
const BOT_DRAW = 0.6; // s before a bot fires its new weapon (the player has the draw animation)

export function createGunGame(ctx, sd, options = {}) {
  let built = 0;
  const levelOf = a => Math.min(a?.stats?.kills || 0, LADDER.length - 1); // index in LADDER
  const game = createFfa(ctx, sd, options, {
    id: 'gun', rules: { KILL: 1, SCORE: LADDER.length }, fixedScore: true,
    arm(bots) {
      for (const a of ctx.actors || []) if (a.ffa) a.ffa.level = 0;
      for (const b of bots) b.setWeapon?.(LADDER[0]);
    },
    // countdown: the viewmodels still missing are built one per frame, not at the kill that gives them
    freeze() { if (built < LADDER.length) ctx.weapon?.prepare?.(LADDER[built++]); },
    // Weapons change here and not in the kill event, which fires in the middle of the shot of the old weapon.
    live() {
      for (const a of ctx.actors || []) {
        const s = a.ffa; if (!s) continue;
        const level = levelOf(a), id = LADDER[level];
        if (level !== s.level) { s.level = level; ctx.events?.emit?.('gun:level', { actor: a, level, weapon: id, last: level === LADDER.length - 1 }); }
        if (!a.alive) continue; // handed out at the respawn
        if (a.isPlayer) { if (ctx.weapon?.current !== id && !ctx.grenades?.busy) ctx.weapon?.arm?.(id); }
        else if (a.weaponId !== id) { a.setWeapon?.(id); a.burstLeft = 0; a.nextShot = Math.max(a.nextShot || 0, ctx.time + BOT_DRAW); }
      }
    },
  });
  return Object.assign(game, {
    ladder: LADDER, levelOf,
    weaponFor: a => LADDER[levelOf(a)], // read by weapon/index.js: replaces the weapon chosen in the menu
    infiniteAmmo: true,                 // no second weapon to fall back on
    noStreaks: true,
    grenadeKit: () => ({ frag: 0, smoke: 1, flash: 1 }),
  });
}
