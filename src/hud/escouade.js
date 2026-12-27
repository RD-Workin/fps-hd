// Escouade on the HUD: health of the relays under the score, markers of the relays and of the parcels in the world, messages.
// drawEsc is shared by the minimap and the whole map. Rules: game/escouade.js, game/parcels.js.
import { markerAt, markerFrame } from './zones.js';
import { squadColor, squadOf } from '../core/teams.js';

const ALLY = '#40d9ff', ENEMY = '#ff5a3c', GOLD = '#ffcf4d';
const RELAY = '<svg viewBox="0 0 24 24"><path d="M12 10v11M8 21h8M9 21l3-11 3 11"/><circle cx="12" cy="7" r="1.6"/><path d="M7.5 11a6 6 0 0 1 0-8M16.5 11a6 6 0 0 0 0-8"/></svg>';
const PEOPLE = '<svg class="m" viewBox="0 0 24 24"><circle cx="12" cy="7" r="4"/><path d="M5 21v-3a7 7 0 0 1 14 0v3"/></svg>';
const BOX = '<svg viewBox="0 0 24 24"><path d="M4 9h16v11H4zM4 9l2-4h12l2 4M12 5v15M4 13.5h16"/></svg>';
const times = k => `×${k.toFixed(2).replace(/0$/, '').replace(/\.0?$/, '').replace('.', ',')}`;
export const num = n => Math.ceil(n).toLocaleString('fr-FR');

// at(point, edge) -> [x, y] on the canvas, kept `edge` px inside its rim; s: size of the icons
export function drawEsc(ctx, g, mine, at, s) {
  const G = ctx.game, now = performance.now();
  g.save(); g.lineJoin = 'round';
  for (const r of G.relays) {
    const [x, y] = at(r.position, s + 4), col = squadColor(ctx, r.team) || (r.team === mine ? ALLY : ENEMY), hit = r.alive && ctx.time - r.hitAt < 4;
    if (hit) { const q = now / 500 % 1; g.strokeStyle = r.team === mine ? '#ff3b4a' : col; g.lineWidth = 2.5; g.globalAlpha = 1 - q; g.beginPath(); g.arc(x, y, s + 12 * q, 0, 7); g.stroke(); }
    g.globalAlpha = r.alive ? 1 : 0.5; g.fillStyle = 'rgba(6, 12, 18, .85)'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255, 255, 255, .22)'; g.lineWidth = 2.5; g.stroke();
    g.strokeStyle = G.setupLeft > 0 ? GOLD : col; g.beginPath(); g.arc(x, y, s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.hp / r.max); if (r.alive) g.stroke();
    g.strokeStyle = g.fillStyle = hit && now % 400 < 200 ? '#fff' : col; g.lineWidth = 1.6; const k = s / 9;
    if (r.alive) { g.beginPath(); g.moveTo(x - 3 * k, y + 5 * k); g.lineTo(x, y - 2 * k); g.lineTo(x + 3 * k, y + 5 * k); g.stroke(); g.beginPath(); g.arc(x, y - 3 * k, 1.5 * k, 0, 7); g.fill(); g.beginPath(); g.arc(x, y - 3 * k, 4 * k, -0.7, 0.7); g.stroke(); g.beginPath(); g.arc(x, y - 3 * k, 4 * k, Math.PI - 0.7, Math.PI + 0.7); g.stroke(); }
    else { g.lineWidth = 2.2; g.beginPath(); g.moveTo(x - 4 * k, y - 4 * k); g.lineTo(x + 4 * k, y + 4 * k); g.moveTo(x + 4 * k, y - 4 * k); g.lineTo(x - 4 * k, y + 4 * k); g.stroke(); }
  }
  for (const c of G.parcels) {
    const [x, y] = at(c.position, s + 2), k = s / 9, on = c.here || now % 500 < 300;
    g.globalAlpha = on ? 1 : 0.35; g.fillStyle = c.here ? GOLD : 'rgba(6, 12, 18, .85)'; g.strokeStyle = c.here ? 'rgba(30, 18, 0, .9)' : GOLD; g.lineWidth = 1.6;
    g.beginPath(); g.rect(x - 5 * k, y - 4.5 * k, 10 * k, 9 * k); g.fill(); g.stroke(); g.beginPath(); g.moveTo(x, y - 4.5 * k); g.lineTo(x, y + 4.5 * k); g.moveTo(x - 5 * k, y - 1 * k); g.lineTo(x + 5 * k, y - 1 * k); g.stroke();
  }
  g.restore();
}

const SHOWN = 2; // with more than two teams: how many enemy relays are marked in the world, the closest ones (the map shows them all)

export function createEscHud(ctx, root, { toast, banner, points, hit }) {
  const host = root.querySelector('.nv-game') || root, bar = document.createElement('div'), layer = document.createElement('div');
  bar.className = 'nv-esc nv-shadow'; layer.className = 'nv-emarks'; host.prepend(layer); host.append(bar);
  const on = () => ctx.game?.mode === 'esc', mine = t => t === ctx.player?.team, watching = () => !!ctx.spectator?.on, many = () => ctx.game.relays.length > 2, name = t => squadOf(t).name;
  let tiles = new Map(), marks = new Map(), dealt = 0, dealtAt = 0;

  function tile(r) {
    let t = tiles.get(r); if (t) return t;
    const el = document.createElement('div'); el.innerHTML = `${RELAY}<span></span><b></b>${many() ? `<em>${PEOPLE}<i></i></em>` : ''}`; mine(r.team) ? bar.prepend(el) : bar.append(el);
    tiles.set(r, t = { el, l: el.querySelector('span'), v: el.querySelector('b'), n: el.querySelector('i'), sig: '' }); return t;
  }
  function mark(key, icon, kind) {
    let m = marks.get(key); if (m) return m;
    const el = document.createElement('div'); el.className = `nv-zm ${kind}`; el.innerHTML = `<b></b><div class="nv-z">${icon}</div><small></small>`; layer.append(el);
    marks.set(key, m = { el, act: el.querySelector('b'), z: el.querySelector('.nv-z'), dist: el.querySelector('small'), txt: '', cls: '' }); return m;
  }
  function put(m, p, up, used, txt, cls, k = 100) {
    const { x, y, d, near } = markerAt(ctx, p, up, used);
    m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`; m.el.style.opacity = d < 7 ? 0 : near || ctx.weapon?.aiming ? 0.3 : 0.9;
    const s = `${txt}|${Math.round(d)} m`; if (s !== m.txt) { m.txt = s; [m.act.textContent, m.dist.textContent] = s.split('|'); }
    const c = cls + '|' + Math.round(k); if (c !== m.cls) { m.cls = c; m.z.className = `nv-z ${cls}`; m.z.style.setProperty('--k', Math.round(k) + '%'); m.z.style.setProperty('--p', 'var(--c)'); }
  }

  const ev = (n, f) => ctx.events.on(n, e => { if (on()) f(e || {}); });
  ev('relay:open', () => banner('gold', 'ANTENNES ACTIVES', 'À L\'ASSAUT', (many() ? 'Détruisez les antennes des autres équipes' : 'Détruisez l\'antenne ennemie') + ' à moins de <b>12 m</b>, ou à l\'explosif : dégâts <b>×3</b>', 3));
  ev('relay:attacked', ({ relay }) => { if (mine(relay.team) && !watching()) toast('Votre antenne est attaquée !', 'warn'); });
  ev('relay:weaker', ({ k }) => toast(`Antennes fragilisées : dégâts ${times(k)}`, 'gold'));
  ev('relay:destroyed', ({ relay, by }) => {
    const ours = mine(relay.team), whose = name(relay.team), who = by?.isPlayer ? 'vous' : by?.name || '?';
    if (watching()) toast(`Antenne ${whose} détruite par ${who}`, 'gold');
    else if (ours) banner('lose', 'VOTRE ANTENNE EST DÉTRUITE', 'PLUS DE RETOUR', 'Chaque mort est définitive. Restez en vie, vous pouvez encore gagner', 4);
    else if (many() && !mine(by?.team)) toast(`Antenne ${whose} détruite par l'équipe ${name(by?.team)}`, 'gold');
    else if (many()) banner('win', `ANTENNE ${whose.toUpperCase()} DÉTRUITE`, 'PLUS DE RENFORTS', `Détruite par <b>${who.replace(/[<>&]/g, '')}</b> · encore <b>${ctx.game.inPlay(relay.team)}</b> en vie dans l'équipe ${whose}`, 4);
    else banner('win', 'ANTENNE ENNEMIE DÉTRUITE', 'PLUS DE RENFORTS', `Détruite par <b>${who.replace(/[<>&]/g, '')}</b> · éliminez les survivants`, 4);
    if (by?.isPlayer) points(ctx.game.rules.KILL_SCORE, 'ANTENNE');
    if (ctx.game.bare) toast('Plus aucune antenne : les survivants apparaissent sur la carte toutes les 10 s', 'gold');
  });
  ev('squad:out', ({ team, left }) => { if (!mine(team) || watching()) toast(`Équipe ${name(team)} éliminée : encore ${left} équipes`, 'gold'); });
  ev('relay:hit', ({ by, dmg }) => { if (!by?.isPlayer) return; hit(); if (ctx.time - dealtAt > 2 || ctx.time < dealtAt) dealt = 0; dealt += dmg; dealtAt = ctx.time; });
  ev('parcel:coming', ({ left }) => toast(`Un colis arrive au centre dans ${Math.round(left)} s`, 'gold'));
  ev('parcel:landed', () => toast('Colis au sol : une série de kills à l\'intérieur', 'gold'));
  ev('parcel:opened', ({ actor }) => { if (!actor.isPlayer) toast(`${actor.name} a ouvert un colis`, mine(actor.team) ? 'gold' : 'warn'); });

  return {
    num, times,
    update() {
      const g = ctx.game, show = on() && g.started && g.phase !== 'over' && g.relays.length > 0;
      bar.classList.toggle('on', show); layer.style.display = show && ctx.camera ? '' : 'none';
      for (const [r, t] of tiles) if (!show || !g.relays.includes(r)) { t.el.remove(); tiles.delete(r); }
      for (const [k, m] of marks) if (!show || !(g.relays.includes(k) || g.parcels.includes(k))) { m.el.remove(); marks.delete(k); }
      if (!show) return;
      const lots = many(), me = ctx.camera.position, near = lots && g.relays.filter(r => r.alive && !mine(r.team)).sort((a, b) => a.position.distanceToSquared(me) - b.position.distanceToSquared(me)).slice(0, SHOWN);
      bar.classList.toggle('many', lots); bar.classList.toggle('lots', g.relays.length > 4);
      markerFrame(ctx); const used = [], safe = g.phase === 'freeze' || g.setupLeft > 0;
      for (const r of g.relays) {
        const us = mine(r.team), t = tile(r), col = squadColor(ctx, r.team), left = lots ? g.inPlay(r.team) : 0, k = r.hp / r.max * 100, hot = r.alive && ctx.time - r.hitAt < 2;
        const v = lots ? (r.alive ? Math.ceil(k) + '\u202f%' : g.relays.length > 4 ? '✕' : left ? 'DÉTRUITE' : 'ÉLIMINÉE') : !r.alive ? 'DÉTRUITE' : !us && ctx.time - dealtAt < 1.2 && ctx.time >= dealtAt && dealt > 0 ? `${num(r.hp)} · −${num(dealt)}` : num(r.hp), sig = [v, us, safe, hot, Math.round(k), left].join();
        if (sig !== t.sig) {
          t.sig = sig; t.el.className = `r ${us ? 'us' : 'them'}${!r.alive ? ' dead' : safe ? ' safe' : hot ? ' hit' : ''}`; t.el.style.setProperty('--k', k.toFixed(1) + '%'); t.v.textContent = v;
          if (lots) { t.el.classList.toggle('out', !left); t.el.style.setProperty('--c', col); t.n.textContent = left; t.l.textContent = us && !watching() ? 'VOUS' : ''; t.el.title = `Équipe ${name(r.team)}`; }
          else t.l.textContent = watching() ? (us ? 'ANTENNE BLEUE' : 'ANTENNE ORANGE') : us ? 'VOTRE ANTENNE' : 'ANTENNE ENNEMIE';
        }
        const m = mark(r, RELAY, 'relay'), seen = r.alive && (!lots || us || near.includes(r)); m.el.style.display = seen ? '' : 'none'; if (col) { m.z.style.setProperty('--c', col); m.z.style.color = col; }
        if (seen) put(m, r.position, 3.1, used, watching() ? '' : us ? (hot ? 'DÉFENDRE' : '') : safe ? 'PROTÉGÉE' : 'DÉTRUIRE', `${us ? 'us' : 'them'}${hot ? ' busy' : ''}`, k);
      }
      for (const c of g.parcels) put(mark(c, BOX, 'parcel'), c.position, 1.6, used, c.here ? 'COLIS' : `COLIS · ${Math.ceil(c.left)} s`, c.here ? '' : 'busy');
    },
  };
}
