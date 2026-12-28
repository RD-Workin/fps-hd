// Level of a player of the match, with its insignia (hud/insignia.js), next to a name: scoreboard, death screen, killcam, player watched.
// Same levels as in the lobby. '' for who has none (zombies, bots of a match started outside a lobby).
// const badge = createBadges(ctx) once per place on screen: the drawing is kept, so that the same text comes out as long as the level is
// the same, and its gradients are not shared with a drawing hidden elsewhere.
import { actorLevel } from '../career/levels.js';
import { insignia } from './insignia.js';

export function createBadges(ctx) {
  const drawn = new WeakMap(); // actor -> [level, html]
  return a => {
    const n = actorLevel(ctx, a); if (!n) return '';
    let d = drawn.get(a); if (d?.[0] !== n) drawn.set(a, d = [n, `<span class="nv-lvl nv-lvb" role="img" aria-label="Niveau ${n}">${insignia(n, true)}</span>`]);
    return d[1];
  };
}
