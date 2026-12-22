// HUD of the recon drone (game/drone.js): one pill above the health panel — kills towards the next drone, then
// « DRONE PRÊT » with its key, then the time left — plus the toasts and sounds of its three events.
import './drone.css';
import { DRONE } from '../game/drone.js';

const ICON = '<svg viewBox="0 0 24 24"><path d="M9 10h6v4H9zM9 10 5.5 7M15 10l3.5-3M9 14l-3.5 3M15 14l3.5 3"/><path d="M2.5 7h6M15.5 7h6M2.5 17h6M15.5 17h6"/></svg>';

export function createDroneHud(ctx, root, { toast, keyLabel }) {
  const el = document.createElement('div'); el.className = 'nv-drone nv-shadow';
  el.innerHTML = `${ICON}<span class="l"></span><span class="pips">${'<i></i>'.repeat(DRONE.KILLS)}</span><kbd></kbd><i class="bar"></i>`;
  (root.querySelector('.nv-game') || root).appendChild(el);
  const label = el.querySelector('.l'), pips = el.querySelector('.pips'), key = el.querySelector('kbd'), bar = el.querySelector('.bar');
  const sound = rate => ctx.audio?.play?.('keypad', { bus: 'ui', send: 0, prio: 5, rate });
  const keyName = () => (ctx.input?.padLocked ? '↓' : keyLabel('KeyQ'));

  ctx.events.on('drone:ready', ({ streak }) => { toast(`${streak} éliminations d'affilée : drone prêt (${keyName()})`, 'gold'); sound(1.3); });
  ctx.events.on('drone:launch', ({ duration }) => { toast(`Drone en vol : ennemis visibles sur la carte pendant ${duration} s`, 'gold'); sound(1.6); });
  ctx.events.on('drone:end', () => sound(0.7));

  let sig = '';
  return {
    update() {
      const d = ctx.drone, g = ctx.game; if (!d) return;
      const fly = d.active, alive = !!ctx.player?.alive;
      const on = d.enabled && !!g?.started && g.phase !== 'over' && (alive || fly);
      const ready = !fly && d.charges > 0;
      const text = fly ? `DRONE ${Math.ceil(d.timeLeft)} s` : ready ? `DRONE PRÊT${d.charges > 1 ? ` ×${d.charges}` : ''}` : 'DRONE';
      const k = ready ? keyName() : '';
      const s = [on, fly, ready, text, k, d.progress].join('|');
      if (s !== sig) { // DOM writes on change only
        sig = s;
        el.classList.toggle('on', on); el.classList.toggle('fly', fly); el.classList.toggle('ready', ready);
        root.classList.toggle('is-drone', fly);
        label.textContent = text; key.textContent = k;
        pips.classList.toggle('hide', fly);
        [...pips.children].forEach((i, n) => i.classList.toggle('on', n < d.progress));
      }
      if (fly) bar.style.transform = `scaleX(${(d.timeLeft / DRONE.DURATION).toFixed(3)})`;
    },
  };
}
