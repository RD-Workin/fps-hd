// HUD of the kill streak rewards (game/streaks.js): a tile per reward (kills towards it, its key once ready, the time
// left while it works), the toasts and the interface sounds.
import './streaks.css';

const svg = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const LOOK = {
  drone: { label: 'DRONE', name: 'drone', icon: svg('<path d="M9 10h6v4H9zM9 10 5.5 7M15 10l3.5-3M9 14l-3.5 3M15 14l3.5 3"/><path d="M2.5 7h6M15.5 7h6M2.5 17h6M15.5 17h6"/>') },
  supply: { label: 'CAISSE', name: 'caisse de ravitaillement', icon: svg('<path d="M3 8h18v11H3zM3 8l2-3h14l2 3M12 10.5v6M9 13.5h6"/>') },
  strike: { label: 'FRAPPE', name: 'frappe de mortier', icon: svg('<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>') },
};

export function createStreaksHud(ctx, root, { toast, keyLabel }) {
  const S = ctx.streaks, ev = ctx.events;
  const el = document.createElement('div'); el.className = 'nv-streaks nv-shadow';
  el.innerHTML = S.list.map(r => `<div class="t" data-id="${r.id}">${LOOK[r.id].icon}<span class="l">${LOOK[r.id].label}</span><span class="v"></span><i class="bar"></i></div>`).join('');
  (root.querySelector('.nv-game') || root).appendChild(el);
  const tiles = S.list.map((r, i) => ({ r, el: el.children[i], v: el.children[i].querySelector('.v'), bar: el.children[i].querySelector('.bar'), sig: '' }));
  const sound = rate => ctx.audio?.play?.('keypad', { bus: 'ui', send: 0, prio: 5, rate });
  const keyName = r => (ctx.input?.padLocked ? '↓' : keyLabel(r.code));

  ev.on('streak:ready', ({ id, streak }) => { const r = S.list.find(x => x.id === id); toast(`${streak} éliminations d'affilée : ${LOOK[id].name} (${keyName(r)})`, 'gold'); sound(1.3); });
  ev.on('drone:launch', ({ duration }) => { toast(`Drone en vol : ennemis visibles sur la carte pendant ${duration} s`, 'gold'); sound(1.6); });
  ev.on('drone:end', () => sound(0.7));
  ev.on('supply:taken', ({ comp }) => toast(comp ? 'Munitions, gilet et casque au complet' : 'Munitions et grenades au complet · restez près de la caisse pour vous soigner', 'gold'));
  ev.on('strike:aim', () => sound(1.6));
  ev.on('strike:call', ({ close }) => { if (close) toast('Frappe en approche : vous êtes dans la zone, à couvert !', 'warn'); else toast('Frappe en approche', 'gold'); sound(1); });

  let shown = null, fly = null;
  return {
    update() {
      const g = ctx.game, on = S.enabled && !!g?.started && g.phase !== 'over' && (!!ctx.player?.alive || S.list.some(r => ctx[r.id].active));
      if (on !== shown) el.classList.toggle('on', shown = on);
      if (ctx.drone.active !== fly) root.classList.toggle('is-drone', fly = ctx.drone.active);
      if (!on) return;
      for (const t of tiles) {
        const m = ctx[t.r.id], n = S.stock[t.r.id], act = m.active, ready = !act && n > 0;
        const v = act ? `${Math.ceil(m.timeLeft)} s` : ready ? `<kbd>${keyName(t.r).replace(/[&<]/g, c => (c === '&' ? '&amp;' : '&lt;'))}</kbd>${n > 1 ? `×${n}` : ''}` : `${S.count % t.r.kills} / ${t.r.kills}`;
        if (v !== t.sig) { t.sig = v; t.v.innerHTML = v; t.el.className = 't' + (act ? ' act' : ready ? ' ready' : ''); } // DOM writes on change only
        if (act) t.bar.style.transform = `scaleX(${Math.min(1, m.timeLeft / m.duration).toFixed(3)})`;
      }
    },
  };
}
