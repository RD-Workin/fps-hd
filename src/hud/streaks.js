// HUD of the kill streak rewards (game/streaks.js): a tile per reward (kills towards it, its key once ready, the time
// left while it works), the toasts and the interface sounds. Rewards used by the bots are announced too.
import './streaks.css';
import { friends } from '../core/teams.js';

const svg = d => `<svg viewBox="0 0 24 24">${d}</svg>`;
const LOOK = {
  drone: { label: 'DRONE', name: 'drone', icon: svg('<path d="M9 10h6v4H9zM9 10 5.5 7M15 10l3.5-3M9 14l-3.5 3M15 14l3.5 3"/><path d="M2.5 7h6M15.5 7h6M2.5 17h6M15.5 17h6"/>') },
  supply: { label: 'CAISSE', name: 'caisse de ravitaillement', icon: svg('<path d="M3 8h18v11H3zM3 8l2-3h14l2 3M12 10.5v6M9 13.5h6"/>') },
  nuke: { label: 'NUKE', name: 'nuke, qui gagne la partie', icon: svg('<circle cx="12" cy="12" r="9"/><path d="M12 10 9.5 5.5a7 7 0 0 1 5 0zM10.3 13l-5.1.2a7 7 0 0 0 2.4 4.3zM13.7 13l5.1.2a7 7 0 0 1-2.4 4.3z" fill="currentColor" stroke="none"/>') },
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

  ev.on('streak:ready', ({ id, streak }) => { const r = S.list.find(x => x.id === id); toast(`${streak ? `${streak} éliminations d'affilée` : 'Dans le colis'} : ${LOOK[id].name} (${keyName(r)})`, 'gold'); sound(1.3); });
  const ally = a => friends(a, ctx.player);
  ev.on('drone:launch', ({ actor, duration }) => {
    if (actor.isPlayer) toast(`Drone en vol : ennemis visibles sur la carte pendant ${duration} s`, 'gold');
    else if (ally(actor)) toast(`Drone allié (${actor.name}) : ennemis visibles sur la carte pendant ${duration} s`, 'gold');
    else toast(`Drone ennemi (${actor.name}) : votre position est connue`, 'warn');
    sound(actor.isPlayer || ally(actor) || ctx.spectator?.on ? 1.6 : 0.5);
  });
  ev.on('drone:end', ({ actor }) => { if (actor.isPlayer || ally(actor)) sound(0.7); });
  ev.on('supply:drop', ({ actor }) => { if (ally(actor)) toast(`${actor.name} a posé une caisse de ravitaillement`, 'gold'); });
  ev.on('supply:taken', () => toast('Munitions et grenades au complet · restez près de la caisse pour vous soigner', 'gold'));
  ev.on('strike:aim', () => sound(1.6));
  ev.on('strike:call', ({ actor, close }) => {
    if (!actor.isPlayer) { // an enemy one is only announced to whoever is under it
      if (ally(actor)) toast(`Frappe de mortier alliée (${actor.name})`, 'gold'); else if (close) toast('Frappe ennemie sur votre position : à couvert !', 'warn'); else return;
      sound(1); return;
    }
    if (close) toast('Frappe en approche : vous êtes dans la zone, à couvert !', 'warn'); else toast('Frappe en approche', 'gold'); sound(1);
  });
  ev.on('nuke:launch', ({ actor }) => { if (actor.isPlayer) toast('Nuke lancée : tenez jusqu\'à l\'explosion', 'gold'); else if (ally(actor)) toast(`${actor.name} a lancé une nuke : la victoire est à vous`, 'gold'); else toast(`${actor.name} a lancé une nuke : finissez la partie avant l\'explosion !`, 'warn'); });

  let shown = null, fly = null;
  return {
    update() {
      const g = ctx.game, on = S.enabled && !!g?.started && g.phase !== 'over' && (!!ctx.player?.alive || S.list.some(r => ctx[r.id].active));
      if (on !== shown) el.classList.toggle('on', shown = on);
      if (ctx.drone.active !== fly) root.classList.toggle('is-drone', fly = ctx.drone.active);
      if (!on) return;
      for (const t of tiles) {
        const off = !S.possible(t.r) || (g.noKillRewards && !S.stock[t.r.id] && !ctx[t.r.id].active); if (off !== t.off) t.el.style.display = (t.off = off) ? 'none' : '';
        if (off) continue;
        const m = ctx[t.r.id], n = S.stock[t.r.id], act = m.active, ready = !act && n > 0;
        const v = act ? `${Math.ceil(m.timeLeft)} s` : ready ? `<kbd>${keyName(t.r).replace(/[&<]/g, c => (c === '&' ? '&amp;' : '&lt;'))}</kbd>${n > 1 ? `×${n}` : ''}` : `${S.count % t.r.kills} / ${t.r.kills}`;
        if (v !== t.sig) { t.sig = v; t.v.innerHTML = v; t.el.className = 't' + (act ? ' act' : ready ? ' ready' : ''); } // DOM writes on change only
        if (act) t.bar.style.transform = `scaleX(${Math.min(1, m.timeLeft / m.duration).toFixed(3)})`;
      }
    },
  };
}
