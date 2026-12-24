// Career on screen: page CARRIÈRE of the menu, « Qui joue ? » window (first launch, several profiles, change, rename), chip
// of the top bar and XP earned on the end screen. The numbers come from ctx.career (src/career). See docs/decisions/career.md.
import './career.css';
import { WEAPONS } from '../weapon/index.js';
import { MAPS } from '../world/maps/index.js';
import { levelOf } from '../career/levels.js';
import { NAME_MAX, PROFILES_MAX } from '../career/store.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const int = n => Math.round(n || 0).toLocaleString('fr-FR');
const pct = (a, b) => (b ? `${Math.min(100, Math.round(a / b * 100))} %` : '—');
const ratio = (k, d) => (k || d ? (k / Math.max(1, d)).toFixed(2).replace('.', ',') : '—');
const plural = (n, one, many = one + 's') => `${int(n)} ${n > 1 ? many : one}`;
const duration = s => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
const ago = t => {
  const d = new Date(t), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(new Date()) - day(d)) / 864e5);
  return n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : n < 7 ? `il y a ${n} jours` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
};
const OTHER = { frag: 'Grenade', strike: 'Frappe de mortier' };
const badge = n => `<span class="nv-lvl"><b>${n}</b></span>`;
const xpLine = l => (l.max ? 'Niveau maximum atteint' : `${int(l.into)} / ${int(l.need)} XP`);

export const careerPage = '<section class="nv-page nv-career" data-page="career"></section>';
export const careerChip = '<button class="nv-chip" data-act="goto" data-page="career" title="Votre carrière"></button>';
export const profileGate = `<div class="nv-gate" role="dialog" aria-modal="true" aria-labelledby="nv-gate-t"><div class="box">
  <h2 id="nv-gate-t"></h2><p></p><div class="list"></div>
  <form autocomplete="off"><input type="text" maxlength="${NAME_MAX}" spellcheck="false" autocomplete="off" aria-label="Votre pseudo"><button class="ok" type="submit"></button></form>
  <div class="err" role="alert"></div><button class="back" type="button">Retour</button></div></div>`;

// modeName: id -> name of the game mode (hud/menu.js)
export function createCareerUi(ctx, root, { modeName }) {
  const el = root.querySelector('.nv-menu'), $ = s => el.querySelector(s), C = ctx.career;
  const page = $('.nv-career'), chip = $('.nv-chip'), gate = $('.nv-gate'), form = gate.querySelector('form'), field = form.querySelector('input');

  // ---------------------------------------------------------------- page
  const tile = ([v, l]) => `<div class="nv-stat"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  function render() {
    const p = C.profile; chip.hidden = !p; if (!p) return;
    const l = levelOf(p.xp), t = C.totals(), z = p.modes.zombie;
    chip.innerHTML = `${badge(l.level)}<span>${esc(p.name)}</span>`;
    const modes = Object.entries(p.modes).filter(([m, c]) => m !== 'zombie' && (c.matches || c.kills || c.deaths)).sort((a, b) => b[1].matches - a[1].matches || b[1].kills - a[1].kills);
    const arms = Object.entries(p.weapons).sort((a, b) => b[1].kills - a[1].kills).filter(([w, c]) => c.kills && (WEAPONS[w] || OTHER[w])).slice(0, 5);
    const outcome = r => (r.mode === 'zombie' ? `Vague ${r.wave}` : r.won ? 'Victoire' : r.place ? `${r.place}e place` : 'Défaite');
    const score = r => (r.mode === 'zombie' ? plural(r.kills, 'zombie') : `${int(r.us)} — ${int(r.them)}`);
    page.innerHTML = `
      <div class="who">
        <div class="id">${badge(l.level)}<div><h2>${esc(p.name)}</h2><span>${l.rank}</span></div></div>
        <div class="bar"><i style="--k:${(l.k * 100).toFixed(1)}%"></i></div>
        <p class="xp">${xpLine(l)}</p>
        ${l.next ? `<p class="soft">Prochain grade : ${l.next.rank}, au niveau ${l.next.level}.</p>` : ''}
        <div class="acts"><button data-p="switch">Changer de profil</button><button data-p="rename">Changer de pseudo</button></div>
        <p class="soft">Profil créé ${ago(p.created)}. Il est gardé dans ce navigateur, sur cet ordinateur.</p>
      </div>
      <div class="sum">
        <h3>Vos statistiques de combat</h3>
        <div class="tiles">${[[int(t.kills), 'Éliminations'], [int(t.deaths), 'Morts'], [ratio(t.kills, t.deaths), 'Éliminations par mort'], [int(t.assists), 'Assistances'],
          [pct(t.hits, t.shots), 'Précision'], [pct(t.hs, t.kills), 'Tirs à la tête'], [int(t.streak), 'Meilleure série'], [int(t.damage), 'Dégâts infligés'],
          [int(t.matches), 'Parties finies'], [pct(t.wins, t.matches), 'Victoires'], [int(t.obj), 'Objectifs'], [duration(t.time), 'Temps en jeu']].map(tile).join('')}</div>
        <h3>Par mode</h3>
        ${modes.length ? `<table><tr><th>Mode</th><th>Parties</th><th>Victoires</th><th>Éliminations</th><th>Morts</th><th>Élim. par mort</th></tr>${modes.map(([m, c]) =>
          `<tr><td>${esc(modeName(m) || m)}</td><td>${int(c.matches)}</td><td>${int(c.wins)}</td><td>${int(c.kills)}</td><td>${int(c.deaths)}</td><td>${ratio(c.kills, c.deaths)}</td></tr>`).join('')}</table>` : '<p class="soft">Vos résultats apparaîtront ici après votre première partie.</p>'}
        ${z && (z.kills || z.matches) ? `<p class="zom"><b>Zombies</b> ${z.wave ? `Record : vague ${int(z.wave)}. ` : ''}${plural(z.kills, 'zombie éliminé', 'zombies éliminés')} en ${plural(z.matches, 'partie')}. Comptés à part.</p>` : ''}
      </div>
      <div class="side">
        <h3>Armes les plus efficaces</h3>
        ${arms.length ? `<ul class="arms">${arms.map(([w, c]) => `<li>${WEAPONS[w] ? `<img alt="" src="${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${w}.webp">` : '<i></i>'}<b>${esc(WEAPONS[w]?.name || OTHER[w])}</b><span>${plural(c.kills, 'élimination')}</span></li>`).join('')}</ul>` : '<p class="soft">Aucune élimination pour le moment.</p>'}
        <h3>Dernières parties</h3>
        ${p.recent.length ? `<ul class="last">${p.recent.slice(0, 6).map(r => `<li class="${r.mode === 'zombie' ? '' : r.won ? 'win' : 'lose'}"><b>${outcome(r)}</b><span>${score(r)}</span><small>${esc(modeName(r.mode))}${r.map === 'port' ? '' : ` · ${esc(MAPS.find(m => m.id === r.map)?.name || '')}`}, ${ago(r.at)}</small><small>+${int(r.xp)} XP</small></li>`).join('')}</ul>` : '<p class="soft">Aucune partie terminée pour le moment.</p>'}
      </div>`;
  }
  page.addEventListener('click', e => { const a = e.target.closest('button')?.dataset.p; if (a) show(a === 'rename' ? 'rename' : 'pick'); });

  // ---------------------------------------------------------------- XP earned, on the end screen
  function xpPanel() {
    const box = $('.nv-xpwon'), m = C.match, p = C.profile; box.hidden = !p || !m?.over; if (box.hidden) return;
    const was = levelOf(m.from), l = levelOf(p.xp), up = l.level > was.level;
    box.innerHTML = `<div class="hd">${badge(l.level)}<div><b>${up ? `Niveau ${l.level} atteint` : `Niveau ${l.level}`}</b><span>${l.rank !== was.rank ? `Nouveau grade : ${l.rank}` : l.rank}</span></div><strong>+${int(m.xp)} XP</strong></div>
      <div class="bar"><i style="--k:${(up ? 0 : was.k * 100).toFixed(1)}%"></i></div>
      <p>${Object.entries(m.gains).map(([k, n]) => `${k} <b>+${int(n)}</b>`).join(' · ')}</p>`;
    const fill = box.querySelector('.bar i'); void fill.offsetWidth; fill.style.setProperty('--k', `${(l.k * 100).toFixed(1)}%`);
  }

  // ---------------------------------------------------------------- « Qui joue ? »
  let view = null, armed = null;
  function show(v) {
    if (v === 'pick' && !C.list.length) v = 'new';
    view = v; armed = null; gate.classList.toggle('on', !!v);
    for (const s of el.children) if (s !== gate) s.inert = !!v; // nothing behind can be reached
    if (!v) { render(); return; }
    const first = v === 'new' && !C.list.length, pick = v === 'pick', full = C.list.length >= PROFILES_MAX;
    gate.querySelector('h2').textContent = pick ? 'Qui joue ?' : v === 'rename' ? 'Changer de pseudo' : first ? 'Choisissez votre pseudo' : 'Nouveau profil';
    gate.querySelector('p').textContent = pick ? 'Chaque profil a son niveau et ses statistiques.' : v === 'rename' ? 'Votre niveau et vos statistiques ne changent pas.'
      : 'C\'est votre nom dans les scores. Votre niveau et vos statistiques seront enregistrés sous ce pseudo.';
    gate.querySelector('.list').innerHTML = !pick ? '' : [...C.list].sort((a, b) => (b === C.profile) - (a === C.profile) || b.played - a.played).map(p => {
      const l = levelOf(p.xp);
      return `<div class="row"><button data-id="${esc(p.id)}">${badge(l.level)}<span><b>${esc(p.name)}</b><small>${l.rank}${p.played ? `, a joué ${ago(p.played)}` : ', jamais joué'}</small></span></button><button class="del" data-del="${esc(p.id)}" aria-label="Supprimer le profil ${esc(p.name)}">Supprimer</button></div>`;
    }).join('') + (full ? `<p class="soft">${PROFILES_MAX} profils au maximum : supprimez-en un pour en créer un autre.</p>` : '<button class="add" data-new>Nouveau profil</button>');
    form.hidden = pick; form.querySelector('.ok').textContent = v === 'rename' ? 'Enregistrer' : 'Commencer';
    error(''); gate.querySelector('.back').hidden = !canClose();
    if (!pick) { // a name is always there: with a gamepad there is no keyboard to type one
      let n = 1; while (C.check(`Joueur ${n}`).error) n++;
      field.value = v === 'rename' ? C.profile.name : `Joueur ${n}`; field.focus(); field.select();
    } else gate.querySelector('[data-id]')?.focus();
  }
  const canClose = () => !!C.profile || (view === 'new' && C.list.length > 0);
  const back = () => { if (canClose()) show(C.profile ? (view === 'new' ? 'pick' : null) : 'pick'); };
  const error = t => { gate.querySelector('.err').textContent = t; field.setAttribute('aria-invalid', String(!!t)); };
  form.addEventListener('submit', e => { e.preventDefault(); const r = view === 'rename' ? C.rename(field.value) : C.create(field.value); if (r.error) { error(r.error); field.focus(); } else show(null); });
  field.addEventListener('input', () => error(''));
  gate.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b !== armed && armed) { armed.textContent = 'Supprimer'; armed.classList.remove('sure'); armed = null; }
    if (b.dataset.id) { C.select(b.dataset.id); show(null); } else if (b.dataset.new != null) show('new'); else if (b.classList.contains('back')) back();
    else if (b.dataset.del) {
      if (b !== armed && !b.classList.contains('sure')) { armed = b; b.textContent = 'Tout effacer ?'; b.classList.add('sure'); return; }
      C.remove(C.list.find(p => p.id === b.dataset.del)); show('pick');
    }
  });
  // typing must not reach the game's shortcuts (M mutes, N zooms the map…); arrows up / down still leave the field (padnav.js)
  field.addEventListener('keydown', e => { if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown' && e.code !== 'Escape') e.stopPropagation(); });
  gate.addEventListener('keydown', e => { if (e.code === 'Escape') { e.stopPropagation(); back(); } });

  ctx.events.on('career:profile', render); ctx.events.on('career:level', render); // the chip shows the level
  render();
  // start: once the menu is on screen (a hidden field cannot take the focus)
  return { render, xpPanel, back, start() { if (C.needsChoice) show('pick'); }, get open() { return !!view; } };
}
