// HUD of the Course aux armes (game/gungame.js): the 12 weapons under the score (done, in hand, to come, orange edge = best of the
// others) and the announcements when somebody reaches the last one.
import './gungame.css';
import { iconFor } from './weaponicons.js';
import { WEAPONS } from '../weapon/index.js';

export const gunName = id => WEAPONS[id]?.name || id;

export function createGunHud(ctx, root, { toast }) {
  const el = document.createElement('div'); el.className = 'nv-gun nv-shadow';
  el.innerHTML = '<div class="l"></div><div class="n"></div>';
  const game = root.querySelector('.nv-game') || root; game.insertBefore(el, game.querySelector('.nv-sb')); // under the scoreboard
  const list = el.firstChild, next = el.lastChild;
  let cells = null, sig = '';

  ctx.events.on('gun:level', ({ actor, last } = {}) => {
    if (last) toast(actor.isPlayer ? 'Dernière arme : encore une élimination pour gagner !' : `${actor.name} est à la dernière arme !`, actor.isPlayer ? 'gold' : 'warn');
  });
  return {
    update() {
      const g = ctx.game, on = g?.mode === 'gun' && !!g.started;
      const S = ctx.spectator, me = S?.on ? (!S.free && S.target) || g?.lead : ctx.player; // spectator: the bot followed
      const mine = on ? g.scoreOf(me) : 0, best = on ? g.levelOf(g.rival) : 0, s = on ? `${mine}|${best}` : '';
      if (s === sig) return; // DOM writes on change only
      sig = s; el.classList.toggle('on', on); if (!on) return;
      if (!cells) { list.innerHTML = g.ladder.map(id => `<i>${iconFor(id)}</i>`).join(''); cells = [...list.children]; }
      cells.forEach((c, i) => { c.className = (i < mine ? 'done' : i === mine ? 'cur' : '') + (i === best ? ' riv' : ''); });
      const id = g.ladder[mine + 1];
      next.innerHTML = mine >= g.ladder.length ? 'Toutes les armes sont finies' : id ? `Ensuite : <b>${gunName(id)}</b>` : '<b>Dernière arme</b>';
    },
  };
}
