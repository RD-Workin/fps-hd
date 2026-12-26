// Screen of the nuke (game/nuke.js): countdown under the score, red when an enemy launched it, then a white flash (CSS) that
// hides the cut to a camera above the town, from where the explosion is watched until the match is over.
import './nuke.css';
import { friends } from '../core/teams.js';

export function createNukeHud(ctx, root) {
  const box = document.createElement('div'); box.className = 'nv-nuke nv-shadow';
  box.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.2"/><path d="M12 8.2 9.3 3.4a10 10 0 0 1 5.4 0zM8.7 13.9l-5.5.1a10 10 0 0 0 2.7 4.6zM15.3 13.9l5.5.1a10 10 0 0 1-2.7 4.6z"/></svg><div><small></small><b></b></div>';
  const flash = document.createElement('div'); flash.className = 'nv-nuke-flash';
  root.append(flash, box);
  const who = box.querySelector('small'), num = box.querySelector('b');
  let on = false, sig = '', anims = [];
  const clear = () => { for (const a of anims) a.cancel(); anims = []; };
  ctx.events.on('nuke:blast', () => {
    clear();
    anims = [flash.animate([{ opacity: 0, background: '#fff' }, { opacity: 1, background: '#fff', offset: 0.02 }, { opacity: 1, background: '#fff', offset: 0.1 }, { opacity: 0.55, background: '#ffc98a', offset: 0.3 }, { opacity: 0.28, background: '#e8853a', offset: 0.6 }, { opacity: 0, background: '#b8622a' }], { duration: 7000, easing: 'linear' })];
  });
  ctx.events.on('round:start', clear);
  // camera on the side of the player, high enough to see over the roofs, slowly moving away
  let view = null;
  function look() {
    const N = ctx.nuke, cam = ctx.camera;
    if (!N?.viewing) { if (view) { for (const [o, v] of view.hidden) o.visible = v; view = null; root.classList.remove('is-nuke'); document.body.classList.remove('nv-nukeview'); } return; }
    if (!view) {
      const p = ctx.player.position; view = { angle: Math.atan2(p.x - N.pos.x, p.z - N.pos.z), hidden: new Map() }; root.classList.add('is-nuke'); document.body.classList.add('nv-nukeview');
    }
    for (const o of cam.children) if (o.isGroup) { if (!view.hidden.has(o)) view.hidden.set(o, o.visible); o.visible = false; } // weapon in hand (not the lights)
    const t = N.since, d = 104 + 3 * t, k = 0.9 * Math.exp(-t / 1.6); // k: shake
    cam.position.set(N.pos.x + Math.sin(view.angle) * d + Math.sin(t * 61) * k, 36 + t + Math.sin(t * 47) * k, N.pos.z + Math.cos(view.angle) * d);
    cam.up.set(0, 1, 0); cam.lookAt(N.pos.x, 44, N.pos.z);
  }
  return {
    update() {
      look();
      const a = ctx.nuke?.owner; if (!!a !== on) { box.classList.toggle('on', on = !!a); root.classList.toggle('is-nuke-count', on); }
      if (!a) return;
      const mine = a.isPlayer || friends(a, ctx.player), left = Math.ceil(ctx.nuke.timeLeft), s = `${mine}${a.name}${left}`;
      if (s === sig) return; sig = s;
      box.classList.toggle('foe', !mine);
      who.textContent = ctx.spectator?.on ? `NUKE · ${a.name}` : a.isPlayer ? 'VOTRE NUKE' : mine ? `NUKE ALLIÉE · ${a.name}` : `NUKE ENNEMIE · ${a.name}`; num.textContent = left;
      num.animate([{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
    },
  };
}
