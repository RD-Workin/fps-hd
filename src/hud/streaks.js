// HUD of the kill streak rewards (game/streaks.js): a tile per reward (kills towards it, its key once ready, the time
// left while it works, « fait » when it waits for the others of the class), the toasts and the interface sounds. Rewards used by the bots are announced too.
import './streaks.css';
import { friends } from '../core/teams.js';
import { REWARD, SLOT_KEYS } from '../game/streakInfo.js';

const LOOK = REWARD, lower = r => r.name.charAt(0).toLowerCase() + r.name.slice(1);
const said = r => (r.id === 'nuke' ? 'nuke, qui gagne la partie' : /^RC/.test(r.name) ? r.name : lower(r));

export function createStreaksHud(ctx, root, { toast, keyLabel }) {
  const S = ctx.streaks, ev = ctx.events;
  const el = document.createElement('div'); el.className = 'nv-streaks nv-shadow';
  el.innerHTML = S.list.map(r => `<div class="t" data-id="${r.id}">${LOOK[r.id].icon}<span class="l">${LOOK[r.id].label}</span><span class="v"></span><i class="bar"></i></div>`).join('');
  (root.querySelector('.nv-game') || root).appendChild(el);
  const tiles = S.list.map((r, i) => ({ r, el: el.children[i], v: el.children[i].querySelector('.v'), bar: el.children[i].querySelector('.bar'), sig: '' }));
  // points of the ballistic vest, over the health
  const vest = document.createElement('div'); vest.className = 'nv-vest'; vest.innerHTML = `${LOOK.vest.icon}<b></b><i><u></u></i>`; (root.querySelector('.nv-game') || root).appendChild(vest);
  const vestN = vest.querySelector('b'), vestK = vest.querySelector('u'); let vestV = -1;
  // while the RC-XD is driven
  const rc = document.createElement('div'); rc.className = 'nv-rc nv-shadow'; rc.innerHTML = '<div class="k"></div><i><u></u></i>'; (root.querySelector('.nv-game') || root).appendChild(rc);
  const rcK = rc.querySelector('.k'), rcBar = rc.querySelector('u'); let rcOn = false;
  const sound = rate => ctx.audio?.play?.('keypad', { bus: 'ui', send: 0, prio: 5, rate });
  // key of its place in the line, which moves up when the ones before are used
  const keyName = (id, line = S.queue) => {
    if (ctx.input?.touchLocked) return 'PRÊT';
    const n = line.indexOf(id); if (n < 0) return 'ATTEND'; // somebody else is using the only one
    return ctx.input?.padLocked ? (S.next === id ? '↓' : 'PRÊT') : SLOT_KEYS[n] ? keyLabel(SLOT_KEYS[n]) : 'PRÊT';
  };

  ev.on('streak:ready', ({ id, streak, given }) => { const r = REWARD[id]; toast(`${given ? ctx.game?.noKillRewards ? 'Dans le colis' : 'Trouvé' : `Série de ${streak}`} : ${said(r)} (${ctx.input?.touchLocked ? 'touchez son icône' : keyName(id)})`, 'gold'); sound(1.3); });
  ev.on('streak:renew', () => toast('Toutes vos séries ont été obtenues : elles sont à nouveau disponibles', 'gold'));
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
  ev.on('strike:pick', ({ left }) => toast(left > 1 ? `Encore ${left} cibles` : 'Dernière cible', 'gold'));
  // the player's own, a teammate's, an enemy's
  const tell = (actor, mine, ours, theirs) => { const us = actor.isPlayer || ally(actor); toast(actor.isPlayer ? mine : us ? ours : theirs, us ? 'gold' : 'warn'); sound(us || ctx.spectator?.on ? 1.3 : 0.5); };
  ev.on('rcxd:launch', ({ actor }) => { if (actor.isPlayer) sound(1.6); else if (!ally(actor) && actor.position.distanceTo(ctx.player.position) < 60) tell(actor, '', '', `RC-XD ennemi (${actor.name}) : tirez dessus avant qu'il arrive`); });
  ev.on('vest:on', ({ actor }) => { if (actor.isPlayer) tell(actor, 'Veste balistique : 100 points de bouclier'); });
  ev.on('heli:launch', ({ actor, duration }) => tell(actor, `Votre hélicoptère arrive : ${duration} s de tir sur les ennemis à découvert`, `Hélicoptère allié (${actor.name})`, `Hélicoptère ennemi (${actor.name}) : à l'abri, ou abattez-le`));
  ev.on('pack:launch', ({ actor }) => tell(actor, 'Votre meute est lâchée', `Meute de zombies alliée (${actor.name})`, `Meute de zombies ennemie (${actor.name}) : elle vous cherche`));
  ev.on('target:down', ({ kind, owner, attacker }) => {
    if (kind === 'heli') { const ours = owner === ctx.player || ally(owner), by = attacker ? ` par ${attacker.isPlayer ? 'vous' : attacker.name}` : ''; toast(`Hélicoptère ${ours ? (owner.isPlayer ? 'perdu : le vôtre a été abattu' : 'allié abattu') : 'ennemi abattu'}${by}`, ours ? 'warn' : 'gold'); } else if (kind === 'rcxd' && (owner.isPlayer || attacker?.isPlayer)) toast(owner.isPlayer ? 'Votre RC-XD a été détruit' : 'RC-XD détruit', owner.isPlayer ? 'warn' : 'gold');
  });
  ev.on('strike:call', ({ actor, close, kind }) => {
    const jets = kind === 'lightning', name = jets ? 'Foudroiement' : 'Frappe de mortier';
    if (!actor.isPlayer) { // an enemy one is only announced to whoever is under it
      if (ally(actor)) toast(`${name} ${jets ? 'allié' : 'alliée'} (${actor.name})`, 'gold'); else if (close) toast(`${jets ? 'Avions ennemis' : 'Frappe ennemie'} sur votre position : à couvert !`, 'warn'); else return;
      sound(1); return;
    }
    if (close) toast(`${name} en approche : vous êtes dans la zone, à couvert !`, 'warn'); else toast(`${name} en approche`, 'gold'); sound(1);
  });
  ev.on('nuke:launch', ({ actor }) => { if (actor.isPlayer) toast('Nuke lancée : tenez jusqu\'à l\'explosion', 'gold'); else if (ally(actor)) toast(`${actor.name} a lancé une nuke : la victoire est à vous`, 'gold'); else toast(`${actor.name} a lancé une nuke : finissez la partie avant l\'explosion !`, 'warn'); });

  let shown = null, fly = null;
  return {
    update() {
      const g = ctx.game, on = S.enabled && !!g?.started && g.phase !== 'over' && (!!ctx.player?.alive || S.list.some(r => ctx[r.id].active));
      if (on !== shown) el.classList.toggle('on', shown = on);
      const sh = ctx.player?.alive ? Math.ceil(ctx.player.shield || 0) : 0;
      if (sh !== vestV) { vestV = sh; vest.classList.toggle('on', sh > 0); vestN.textContent = sh; vestK.style.transform = `scaleX(${Math.min(1, sh / 100)})`; }
      const car = ctx.rcxd.driving;
      if (car !== rcOn) {
        rcOn = car; root.classList.toggle('is-rc', car); document.body.classList.toggle('nv-rcview', car);
        if (car) { const pad = ctx.input?.padLocked; rcK.innerHTML = ctx.input?.touchLocked ? '<b>Tir</b> exploser' : `<b>${pad ? 'RT' : 'Clic gauche'}</b> exploser <b>${pad ? 'A' : 'Espace'}</b> sauter`; }
      }
      if (car) rcBar.style.transform = `scaleX(${(ctx.rcxd.timeLeft / ctx.rcxd.duration).toFixed(3)})`;
      if (ctx.drone.active !== fly) root.classList.toggle('is-drone', fly = ctx.drone.active);
      if (!on) return;
      const line = S.queue;
      for (const t of tiles) {
        const off = !S.possible(t.r) || (g.noKillRewards && !S.stock[t.r.id] && !ctx[t.r.id].active); if (off !== t.off) t.el.style.display = (t.off = off) ? 'none' : '';
        if (off) continue;
        const m = ctx[t.r.id], n = S.stock[t.r.id], act = m.active, ready = !act && n > 0, done = !act && !ready && S.locked(t.r.id);
        const v = act ? `${Math.ceil(m.timeLeft)}${m.suffix ?? ' s'}` : ready ? `<kbd>${keyName(t.r.id, line).replace(/[&<]/g, c => (c === '&' ? '&amp;' : '&lt;'))}</kbd>${n > 1 ? `×${n}` : ''}` : done ? '✓ fait' : `${S.toward(t.r.id)}${t.r.id !== 'nuke' && S.half() ? '½' : ''} / ${S.price(t.r.id)}`;
        if (v !== t.sig) { t.sig = v; t.v.innerHTML = v; t.el.className = 't' + (act ? ' act' : ready ? ' ready' : done ? ' done' : ''); } // DOM writes on change only
        if (act) t.bar.style.transform = `scaleX(${Math.min(1, m.timeLeft / m.duration).toFixed(3)})`;
      }
    },
  };
}
