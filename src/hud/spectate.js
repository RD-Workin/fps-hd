// Screen of the spectator mode (spectator/index.js): names, health and activity of every bot through the walls, path,
// objective and target of the bot followed, his card, the list of the bots, the keys, and messages that take no side.
// See docs/decisions/spectator.md.
import { cardArt } from './cards/index.js';
import { cardFor } from '../career/cards.js';
import { createBadges } from './badge.js';
import { squadColor, squadOf } from '../core/teams.js';
import './spectate.css';
import { iconFor } from './weaponicons.js';
import { WEAPONS } from '../weapon/index.js';
import { actionOf, orderOf, seenBy } from '../spectator/describe.js';

const BLUE = '#40d9ff', ORANGE = '#ff8a5c', NEAR = 0.12;
const RANGE = { name: 90, act: 32 }; // m: beyond, a dot only; beyond, no activity
const m1 = v => v.toFixed(1).replace('.', ',');

// h: { esc, stat(actor), extra(actor), say(kind, over, title, sub, seconds, urgent), note(text, kind), keyLabel }
export function createSpectate(ctx, root, h) {
  const S = ctx.spectator, THREE = ctx.THREE, { esc, stat, extra, say, note } = h, game = root.querySelector('.nv-game');
  const cv = document.createElement('canvas'); cv.className = 'nv-spo'; game.prepend(cv);
  const g = cv.getContext('2d');
  const el = document.createElement('div'); el.className = 'nv-spect nv-shadow';
  el.innerHTML = '<i class="dot"></i><div class="still">PARTIE FIGÉE</div><div class="bot"><div class="cd"></div><div class="in"></div></div><div class="cine"><div class="cd"></div><div class="in"></div></div><div class="list"></div><div class="keys"></div>';
  game.insertBefore(el, game.querySelector('.nv-sb'));
  const $ = s => el.querySelector(s), botEl = $('.bot'), listEl = $('.list'), keysEl = $('.keys'), cineEl = $('.cine'), stillEl = $('.still'), dotEl = $('.dot');
  const badge = createBadges(ctx), cineBadge = createBadges(ctx);
  const put = (e, v) => { if (e._v !== v) { e._v = v; e.innerHTML = v; } };
  // the calling card stays apart from the numbers, rewritten ten times a second: its drawing would start its moves again each time
  const fillCard = (box, t, v) => { put(box.firstChild, cardArt(cardFor(ctx, t))); put(box.lastChild, v); };
  const blue = a => (ctx.game.mode === 'inf' ? !ctx.game.isInfected(a) : a.team === ctx.player.team && !a.ffa), colour = a => squadColor(ctx, a.team) || (blue(a) ? BLUE : ORANGE);
  const face = getComputedStyle(root).fontFamily || 'sans-serif';
  const inSight = new Map(); let sightT = 0, sightFor = null, quiet = 0, wasCine = false; // broadcast view: names of those the camera sees; s since the keys were shown
  let W = 0, H = 0, dpr = 1, acc = 1, on = null;

  // ---------------------------------------------------------------- drawing in the world
  const a = new THREE.Vector3(), b = new THREE.Vector3(), inv = new THREE.Matrix4(), pr = new THREE.Matrix4();
  const px = v => { const w = -v.z; v.applyMatrix4(pr); v.x = (v.x * 0.5 + 0.5) * W; v.y = (-v.y * 0.5 + 0.5) * H; v.w = w; return v; };
  function point(x, y, z) { a.set(x, y, z).applyMatrix4(inv); return a.z > -NEAR ? null : px(a); }
  // a line in the world, cut where it goes behind the camera
  function line(x0, y0, z0, x1, y1, z1) {
    a.set(x0, y0, z0).applyMatrix4(inv); b.set(x1, y1, z1).applyMatrix4(inv);
    if (a.z > -NEAR && b.z > -NEAR) return;
    if (a.z > -NEAR) a.lerp(b, (a.z + NEAR) / (a.z - b.z)); else if (b.z > -NEAR) b.lerp(a, (b.z + NEAR) / (b.z - a.z));
    px(a); px(b); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  }
  const text = (t, x, y, col, size, weight = 600) => {
    g.font = `${weight} ${size}px ${face}`; g.lineWidth = 3; g.strokeStyle = 'rgba(0, 8, 14, .75)'; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y);
  };
  const floor = (x, z, y) => ctx.world?.nav?.floorAt?.(x, z, y) ?? y;

  function drawPlan(t) {
    const P = t.position, y0 = P.y + 0.15;
    // way he follows, then the place he was sent to
    if (t.path?.length && t.act !== 'fight' && t.act !== 'hold') {
      g.strokeStyle = 'rgba(255, 255, 255, .85)'; g.lineWidth = 2; g.setLineDash([7, 5]);
      let x = P.x, y = y0, z = P.z;
      for (let i = t.pathI || 0; i < t.path.length; i++) { const q = t.path[i], qy = (q.y ?? floor(q.x, q.z, y)) + 0.15; line(x, y, z, q.x, qy, q.z); x = q.x; y = qy; z = q.z; }
      g.setLineDash([]);
    }
    if (t.goal) {
      const gy = t.goal.y ?? floor(t.goal.x, t.goal.z, P.y), q = point(t.goal.x, gy + 0.1, t.goal.z);
      if (q) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.ellipse(q.x, q.y, 11, 6, 0, 0, 7); g.stroke(); text(`objectif · ${Math.round(Math.hypot(t.goal.x - P.x, t.goal.z - P.z))} m`, q.x, q.y + 19, '#fff', 14); }
    }
    // line to his target: solid when he sees it, else a mark where he saw it last
    const e = t.target;
    if (e?.alive) {
      const see = t.isVisible(e), ey = P.y + (t.eyeHeight ?? 1.6) - 0.2;
      if (see) { if (S.view === 'fps') return; /* through his eyes: his sights say it */ g.strokeStyle = 'rgba(255, 70, 70, .9)'; g.lineWidth = 2.5; line(P.x, ey, P.z, e.position.x, e.position.y + 1.2, e.position.z); }
      else if (t.lastKnown) {
        const k = t.lastKnown, q = (g.strokeStyle = 'rgba(255, 207, 77, .8)', g.lineWidth = 2, g.setLineDash([3, 5]), line(P.x, ey, P.z, k.x, k.y + 1.2, k.z), g.setLineDash([]), point(k.x, k.y + 1.2, k.z));
        if (q) text(`? ${e.name || 'zombie'}, vu il y a ${m1(Math.max(0, ctx.time - t.lastKnownT))} s`, q.x, q.y, '#ffcf4d', 15);
      }
    }
  }
  function look() { // (rays: five times a second)
    if (sightT < 0.2 && sightFor === S.shot) return; sightT = 0; sightFor = S.shot; inSight.clear();
    for (const o of S.actors) if (o.alive && o.position.distanceTo(ctx.camera.position) < 60) inSight.set(o, ctx.physics.lineOfSight(ctx.camera.position, a.copy(o.position).setY(o.position.y + (o.height || 1.8) - 0.2)));
  }
  function drawNames(t) {
    const cam = ctx.camera.position, fps = !S.free && S.view === 'fps', used = []; if (S.cine) look();
    const all = S.actors.filter(o => o.alive && !(fps && o === t) && (!S.cine || inSight.get(o))).map(o => ({ o, d: o.position.distanceTo(cam) })).sort((p, q) => (q.o === t) - (p.o === t) || p.d - q.d);
    for (const { o, d } of all) {
      const q = point(o.position.x, o.position.y + (o.height || 1.8) + 0.3, o.position.z); if (!q || q.x < -60 || q.x > W + 60 || q.y < -30 || q.y > H + 30) continue;
      const col = colour(o), mine = o === t, x = q.x, y = q.y;
      const hidden = d > RANGE.name && !mine || used.some(u => Math.abs(u[0] - x) < 58 && Math.abs(u[1] - y) < 26);
      if (hidden) { g.fillStyle = col; g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill(); g.globalAlpha = 1; continue; }
      used.push([x, y]);
      const size = mine ? 18 : d < 25 ? 16 : 14, w = d < 40 || mine ? 40 : 26;
      if (S.analysis && !S.cine && (mine || d < RANGE.act)) text(actionOf(ctx, o), x, y - 10 - size, mine ? '#fff' : 'rgba(230, 238, 244, .85)', 13, 500);
      text(`${o.hasBomb ? '● ' : ''}${o.hasFlag ? '⚑ ' : ''}${o.name}`, x, y - 8, mine ? '#fff' : col, size, 700);
      g.fillStyle = 'rgba(0, 8, 14, .7)'; g.fillRect(x - w / 2 - 1, y, w + 2, 5); g.fillStyle = o.health < 35 ? '#ff4b55' : col; g.fillRect(x - w / 2, y + 1, w * Math.max(0, Math.min(1, o.health / 100)), 3);
    }
  }
  function draw(t) {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    if (W !== innerWidth || H !== innerHeight || d !== dpr) { W = innerWidth; H = innerHeight; dpr = d; cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    if (ctx.replay || ctx.nuke?.viewing || !S.analysis || root.classList.contains('is-bigmap')) return;
    ctx.camera.updateMatrixWorld(); inv.copy(ctx.camera.matrixWorld).invert(); pr.copy(ctx.camera.projectionMatrix);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    if (t?.alive && !S.free && !S.cine) drawPlan(t);
    drawNames(S.free ? null : t);
  }

  // ---------------------------------------------------------------- card of the bot, list, keys
  const team = o => { const G = ctx.game; return o.ffa ? '' : sideName(o.team) + (['sd', 'ctf'].includes(G.mode) ? ` · ${blue(o) ? 'Bleus' : 'Orange'}` : ''); };
  function sideName(t) {
    const m = ctx.game.mode; if (m === 'ctf') return t === 'DEF' ? 'Citadelle' : 'Port';
    if (m === 'inf') return t === 'DEF' ? 'Infectés' : 'Survivants';
    if (m === 'zombie') return 'Escouade';
    return m === 'sd' ? (t === 'DEF' ? 'Défense' : 'Attaque') : squadColor(ctx, t) ? `Équipe ${squadOf(t).name}` : t === ctx.player.team ? 'Bleus' : 'Orange';
  }
  function card(t) {
    const s = stat(t), W0 = WEAPONS[t.weaponId], e = t.target, see = e?.alive && t.isVisible(e), rows = [];
    const size = t.wstats?.mag ?? 0, dist = e?.position ? Math.round(e.position.distanceTo(t.position)) : 0, others = seenBy(t);
    const back = t[ctx.game.mode === 'gun' ? 'ffa' : ctx.game.mode]?.respawnAt;
    rows.push(['Action', t.alive ? actionOf(ctx, t) : back != null ? `Mort, revient dans ${m1(Math.max(0, back - ctx.time))} s` : 'Mort']);
    if (S.analysis && t.alive) {
      const o = orderOf(ctx, t); if (o) rows.push(['Ordre', o]);
      rows.push(['Cible', !e?.alive ? 'Aucune' : `${e.name || 'Zombie'} à ${dist} m, ${see ? 'en vue' : `vue il y a ${m1(Math.max(0, ctx.time - t.targetSeenAt))} s`}${others > 1 ? ` (${others} ennemis en vue)` : ''}`]);
      rows.push(['Vitesse', `${m1(t.moveSpeed || 0)} m/s${t.crouching ? ', accroupi' : ''}`]);
    }
    const hp = t.alive ? Math.max(0, Math.round(t.health)) : 0;
    return `<div class="hd"><b style="color:${colour(t)}">${badge(t)}${esc(t.name)}</b><span>${team(t)}</span></div><div class="hp"><i style="width:${hp}%;background:${hp < 35 ? '#ff4b55' : colour(t)}"></i></div>`
      + `<div class="st"><span><b>${hp}</b> PV</span><span>${iconFor(t.weaponId, 'sm')}<b>${esc(W0?.name || (t.melee ? 'Couteau' : ''))}</b></span>${size && !t.melee ? `<span>${t.reloadT >= 0 ? '<b class="rl">recharge</b>' : `<b>${t.mag}</b> / ${size}`}</span>` : ''}</div>`
      + `<div class="st"><span><b>${s.kills}</b> élim.</span><span><b>${s.deaths}</b> morts</span><span><b>${extra(t).assists}</b> assist.</span><span><b>${Math.round(s.damage || 0)}</b> dégâts</span></div>`
      + `<dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  }
  // broadcast view: one line for the bot on the screen, and why he is there
  function strip(t) {
    const s = stat(t), W0 = WEAPONS[t.weaponId], hp = t.alive ? Math.max(0, Math.round(t.health)) : 0, w = S.shot?.why, tm = team(t);
    return `${w ? `<div class="why">${esc(w)}</div>` : ''}<div class="who"><b style="color:${colour(t)}">${cineBadge(t)}${esc(t.name)}</b>${tm ? `<span>${tm}</span>` : ''}</div><div class="hp"><i style="width:${hp}%;background:${hp < 35 ? '#ff4b55' : colour(t)}"></i></div>`
      + `<div class="st"><span><b>${hp}</b> PV</span><span>${iconFor(t.weaponId, 'sm')}<b>${esc(W0?.name || (t.melee ? 'Couteau' : ''))}</b></span><span><b>${s.kills}</b> élim.</span><span><b>${s.deaths}</b> morts</span></div>`;
  }
  function list(all) {
    const n = all.length, room = Math.max(6, Math.floor((innerHeight - 330) / 27)), i = S.list.index, from = Math.max(0, Math.min(i - (room >> 1), n - room));
    return `<div class="h">BOTS<span>${n}</span></div>${from > 0 ? '<div class="more">…</div>' : ''}` + all.slice(from, from + room).map((o, k) => {
      const s = stat(o); return `<div class="r${from + k === i ? ' sel' : ''}${o.alive ? '' : ' dead'}${o === S.target ? ' cur' : ''}"><b style="color:${colour(o)}">${esc(o.name)}</b><span>${o.alive ? Math.round(o.health) + ' PV' : 'mort'}</span><span>${s.kills} / ${s.deaths}</span></div>`;
    }).join('') + (from + room < n ? '<div class="more">…</div>' : '');
  }
  function keys() {
    const pad = ctx.input.padLocked, K = (k, l) => `<span><kbd>${k}</kbd>${l}</span>`, L = c => esc(h.keyLabel(c));
    if (S.cine) return K(pad ? 'RT' : 'Clic', 'plan suivant') + K(pad ? 'LT' : 'Clic D', 'suivre ce bot') + (pad ? '' : K('K', 'quitter la vue cinématique')) + K(pad ? 'X' : 'P', S.frozen ? 'reprendre' : 'figer') + K(pad ? 'LB' : L('KeyG'), S.analysis ? 'masquer les noms' : 'afficher les noms');
    if (S.list.open) return K(pad ? 'Stick D' : 'Molette', 'choisir') + K(pad ? 'RT' : 'Clic', 'suivre') + K(pad ? 'RB' : 'L', 'fermer');
    const more = K(pad ? 'RB' : 'L', 'liste') + K(pad ? 'X' : 'P', S.frozen ? 'reprendre' : 'figer') + K(pad ? 'L3' : L('KeyX'), 'accélérer') + K(pad ? 'LB' : L('KeyG'), S.analysis ? 'masquer l’analyse' : 'afficher l’analyse');
    if (S.free) return (pad ? K('Sticks', 'voler') + K('A / B', 'monter / descendre') : K(['KeyW', 'KeyA', 'KeyS', 'KeyD'].map(L).join(''), 'voler') + K(`${L('Space')} / ${L('KeyC')}`, 'monter / descendre') + K('Molette', `vitesse ${Math.round(S.speed)} m/s`)) + K(pad ? 'RT' : 'Clic', 'suivre le bot visé') + (pad ? K('↓', 'vue cinématique') : K(L('KeyF'), 'revenir au bot') + K('K', 'vue cinématique')) + more;
    return K(pad ? 'RT / LT' : 'Clic G / D', 'bot suivant / précédent') + K(pad ? 'Y' : L('KeyV'), S.view === 'fps' ? 'vue extérieure' : 'vue de ses yeux') + K(pad ? '↓' : L('KeyF'), 'caméra libre') + (pad ? '' : K('K', 'vue cinématique')) + more;
  }

  // ---------------------------------------------------------------- messages: same events as the player's, without « vous »
  const ev = (n, f) => ctx.events.on(n, p => { if (S.on) f(p || {}); });
  const sites = () => (ctx.world?.bombSites || []).map(s => s.name).join(', '), B = v => `<b>${v}</b>`;
  ev('round:start', ({ round, mode }) => {
    const G = ctx.game, n = S.actors.length, both = (t, sub = '') => say('gold', 'SPECTATEUR', t, sub || `${B(S.actors.filter(blue).length)} contre ${B(S.actors.filter(o => !blue(o)).length)}`, 2.8);
    if (mode === 'ffa' || mode === 'gun') both(mode === 'gun' ? 'COURSE AUX ARMES' : 'MÊLÉE GÉNÉRALE', `${B(n)} bots, chacun pour soi`);
    else if (mode === 'tdm') both('MATCH À MORT'); else if (mode === 'dom') both('DOMINATION'); else if (mode === 'esc') both('ESCOUADE', G.relays.length > 2 ? `${B(G.relays.length)} équipes de ${B(Math.round(n / G.relays.length))}` : ''); else if (mode === 'zombie') both('ZOMBIES', `${B(n)} bots contre la horde`);
    else if (mode === 'inf') both('INFECTÉ', `Un infecté dans ${B(G.rules.PICK)} s · arme des survivants : ${B(esc(WEAPONS[G.gun]?.name || ''))}`);
    else say('gold', `MANCHE ${round ?? G.round}`, `BLEUS : ${sideName(ctx.player.team).toUpperCase()}`, mode === 'ctf' || G.mode === 'ctf' ? `Premier à ${B(G.capsToWin)} captures` : `Sites en jeu : ${B(esc(sites()))}`, 2.8);
  });
  ev('round:end', ({ weWon, reason, mvp, matchOver }) => { if (!matchOver) say(weWon ? 'win' : 'lose', esc(reason || '').toUpperCase(), weWon ? 'MANCHE AUX BLEUS' : 'MANCHE AUX ORANGE', mvp ? `Meilleur bot : ${B(esc(mvp.name))}` : '', 3, true); });
  ev('sides:swap', () => note('Les équipes changent de camp', 'gold'));
  ev('bomb:pickup', ({ actor }) => note(`${actor?.name} porte la bombe`)); ev('bomb:dropped', ({ actor }) => note(`${actor?.name || 'Le porteur'} a lâché la bombe`, 'warn'));
  ev('bomb:planted', ({ site, actor }) => say('alert', 'BOMBE POSÉE', `SITE ${esc(site)}`, `Par ${B(esc(actor?.name || '?'))}`, 2.4, true)); ev('bomb:defused', ({ actor }) => note(`${actor?.name} a désamorcé la bombe`, 'gold'));
  const flag = t => `le drapeau ${t === 'DEF' ? 'de la citadelle' : 'du port'}`;
  ev('flag:taken', ({ team: t, actor }) => note(`${actor?.name} a pris ${flag(t)}`, 'warn')); ev('flag:dropped', ({ team: t }) => note(`${flag(t).replace('le', 'Le')} est au sol`));
  ev('flag:returned', ({ team: t }) => note(`${flag(t).replace('le', 'Le')} est revenu à sa base`));
  ev('flag:captured', ({ actor, weScored, caps: c }) => say(weScored ? 'win' : 'lose', 'DRAPEAU CAPTURÉ', weScored ? 'CAPTURE DES BLEUS' : 'CAPTURE DES ORANGE', `${esc(actor?.name)} · ${B(`${c?.us ?? 0} — ${c?.them ?? 0}`)}`, 2.4, true));
  ev('ctf:overtime', () => say('gold', 'TEMPS ÉCOULÉ', 'PROLONGATION', 'La prochaine capture l’emporte', 2.6, true)); ev('ctf:out', ({ actor }) => note(`${actor?.name} n’a plus de vie`));
  ev('zone:captured', ({ zone, team: t }) => note(`Zone ${zone.name} prise par les ${sideName(t)}`, 'gold')); ev('zone:neutral', ({ zone, from }) => note(`Zone ${zone.name} perdue par les ${sideName(from)}`));
  ev('zombie:wave', ({ wave, count }) => say('alert', `VAGUE ${wave}`, 'ILS ARRIVENT', `${B(count)} zombies`, 2.4, true)); ev('zombie:cleared', ({ wave, next }) => say('win', `VAGUE ${wave} REPOUSSÉE`, 'RÉPIT', `Prochaine vague dans ${B(next)} s`, 2.6, true));
  ev('inf:first', ({ actor, count = 1 }) => say('alert', count > 1 ? 'PREMIERS INFECTÉS' : 'PREMIER INFECTÉ', count > 1 ? `${count} INFECTÉS` : esc(actor?.name || '').toUpperCase(), count > 1 ? 'Couteau seulement' : 'Il garde son arme tant qu’il est seul', 3, true));
  ev('inf:turned', ({ actor }) => note(`${actor?.name} rejoint les infectés`, 'warn')); ev('inf:last', ({ actor }) => say('gold', 'DERNIER SURVIVANT', esc(actor?.name || '').toUpperCase(), 'Les infectés le voient sur leur carte', 3, true));
  ev('gun:level', ({ actor, last }) => { if (last) note(`${actor.name} est à la dernière arme`, 'gold'); });
  for (const [e, t] of [['drone:launch', 'lance un drone'], ['rcxd:launch', 'lance un RC-XD'], ['supply:drop', 'pose une caisse de ravitaillement'], ['vest:on', 'enfile une veste balistique'], ['heli:launch', 'appelle un hélicoptère de combat'], ['pack:launch', 'lâche une meute de zombies'], ['nuke:launch', 'lance une nuke']]) ev(e, ({ actor }) => note(`${actor?.name} ${t}`, 'gold'));
  ev('strike:call', ({ actor, kind }) => note(`${actor?.name} demande ${kind === 'lightning' ? 'un foudroiement' : 'une frappe de mortier'}`, 'gold'));
  ev('target:down', ({ kind, attacker }) => { if (kind === 'heli') note(`Hélicoptère abattu${attacker ? ` par ${attacker.name}` : ''}`, 'gold'); });

  // ---------------------------------------------------------------- end of the match, pause
  const solo = () => ['ffa', 'gun'].includes(ctx.game.mode);
  function result(won) {
    const G = ctx.game, R = G.lastResult || {}, nuke = R.reason === 'Nuke' ? ' · nuke' : '';
    if (solo()) return { title: `${G.winner?.name || '?'} GAGNE`.toUpperCase(), us: R.score?.us ?? 0, them: R.score?.them ?? 0, note: `Scores du vainqueur et du deuxième${nuke}`, blue: true };
    if (G.mode === 'zombie') return { title: 'SUBMERGÉS', us: G.zombie.wave, them: G.zombie.kills, note: 'Vague atteinte · zombies éliminés', blue: false };
    if (G.mode === 'inf') return { title: R.winner === 'ATK' ? 'LES SURVIVANTS GAGNENT' : 'LES INFECTÉS GAGNENT', us: R.survivors ?? 0, them: G.infectedCount, note: `Survivants et infectés à la fin${nuke}`, blue: R.winner === 'ATK' };
    if (G.mode === 'esc' && G.relays.length > 2) return { title: `L'ÉQUIPE ${squadOf(R.winner).name} GAGNE`.toUpperCase(), us: G.inPlay(R.winner), them: G.relays.length, note: `Survivants du vainqueur, nombre d'équipes${nuke}`, blue: true };
    return { title: won ? 'LES BLEUS GAGNENT' : 'LES ORANGE GAGNENT', us: G.score.us, them: G.score.them, note: `${G.mode === 'esc' ? 'Joueurs encore en jeu' : 'Score des bleus et des orange'}${nuke}`, blue: won };
  }
  const score = o => stat(o).score ?? 0;

  return {
    update(dt) {
      const show = S.on && !!ctx.game?.started;
      if (show !== on) { on = show; root.classList.toggle('is-spectate', on); if (!on) { g.clearRect(0, 0, W, H); root.classList.remove('is-cine'); } }
      if (!on) return;
      const t = S.target, over = ctx.game.phase === 'over', replay = !!ctx.replay || ctx.nuke?.viewing; sightT += dt; draw(t);
      el.classList.toggle('off', !!replay || over || ctx.paused);
      if ((acc += dt) < 0.1) return; acc = 0;
      const cine = S.cine && !!t; quiet = cine && wasCine && !S.frozen ? quiet + 0.1 : 0; wasCine = cine; root.classList.toggle('is-cine', cine);
      cineEl.classList.toggle('on', cine && !(S.shot?.kind === 'aerial')); if (cine) fillCard(cineEl, t, strip(t));
      botEl.classList.toggle('on', !!t && !S.free && !cine); if (t && !S.free && !cine) fillCard(botEl, t, card(t));
      keysEl.classList.toggle('hush', quiet > 6);
      listEl.classList.toggle('on', S.list.open); if (S.list.open) put(listEl, list(S.actors));
      put(keysEl, keys()); stillEl.classList.toggle('on', S.frozen); dotEl.classList.toggle('on', S.free);
    },
    refresh() { acc = 1; },
    endBanner(won) { const r = result(won); say(r.blue ? 'win' : 'lose', 'FIN DE LA PARTIE', esc(r.title), `${r.note} : ${B(`${r.us} — ${r.them}`)}`, 3.2, true); },
    endScreen(box, grid, won) {
      const r = result(won), best = [...S.actors].sort((p, q) => score(q) - score(p) || stat(q).kills - stat(p).kills)[0];
      box.className = 'nv-result ' + (r.blue ? 'win' : 'lose'); const w = (s, v) => { box.querySelector(s).textContent = v; };
      w('.r', r.title); w('.u', r.us); w('.t', r.them); w('.note', r.note);
      if (!best) { grid.innerHTML = ''; return; }
      const s = stat(best);
      grid.innerHTML = [[esc(best.name), 'Meilleur bot'], [s.kills, 'Ses éliminations'], [s.deaths, 'Ses morts'], [extra(best).assists, 'Ses assistances'], [extra(best).hs, 'Ses tirs à la tête'], [Math.round(s.damage || 0), 'Ses dégâts']]
        .map(([v, l]) => `<div class="nv-stat"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
    },
    pauseInfo() {
      const G = ctx.game, sc = `<b class="u">${G.score?.us ?? 0}</b> — <b class="t">${G.score?.them ?? 0}</b>`;
      return [['Vous regardez', B(S.free || !S.target ? 'Caméra libre' : esc(S.target.name))], ...(G.mode === 'zombie' ? [['Vague', B(G.zombie.wave)]] : solo() ? [['En tête', B(esc(G.lead?.name || '—'))]] : [[G.mode === 'inf' ? 'Survivants — infectés' : 'Bleus — orange', sc]])];
    },
  };
}
