// Statistics of the page Profil: the tab « Armes » (each weapon: ratio, accuracy, pace, distance; what kills the player), the last matches
// drawn one by one and the results map by map. Pure views: profile in, HTML out (hud/career.js puts them on the page). The numbers are
// kept by career/arms.js. Also the number formats and the names of what kills, shared with career.js. See docs/decisions/career.md.
import './careerstats.css';
import { WEAPONS } from '../weapon/index.js';
import { MAPS } from '../world/maps/index.js';
import { REWARDS } from '../game/streakInfo.js';
import { blankArm } from '../career/store.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const int = n => Math.round(n || 0).toLocaleString('fr-FR');
export const pct = (a, b) => (b ? `${Math.min(100, Math.round(a / b * 100))} %` : '—');
const dec = (n, d = 2) => n.toFixed(d).replace('.', ',');
export const ratio = (k, d) => (k || d ? dec(k / Math.max(1, d)) : '—');
export const plural = (n, one, many = one + 's') => `${int(n)} ${n > 1 ? many : one}`;
export const duration = s => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
export const OTHER = { frag: 'Grenade', sticky: 'Grenade collante', claymore: 'Claymore', throwknife: 'Couteau de lancer', knife: 'Couteau', ...Object.fromEntries(REWARDS.map(r => [r.id, r.name])) };
export const gun = w => `<img alt="" src="${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${w}.webp">`;
const nameOf = w => WEAPONS[w]?.name || OTHER[w], pic = w => (WEAPONS[w] || w === 'throwknife' ? gun(w) : '');
const kd = (k, d) => k / Math.max(1, d);

// ---------------------------------------------------------------- weapon by weapon
const GROUPS = [['all', 'Toutes'], ['rifle', 'Fusils d\'assaut'], ['smg', 'Mitraillettes'], ['heavy', 'Lourdes'], ['sniper', 'Précision'], ['pistol', 'Pistolets'], ['other', 'Autres']];
const groupOf = w => (WEAPONS[w] && !WEAPONS[w].melee && WEAPONS[w].cat) || 'other';
const isGun = w => groupOf(w) !== 'other';
// a weapon is held or it is not: a grenade kills while another weapon is in hand, so it has neither deaths nor time of its own
const isHeld = w => !!WEAPONS[w];
// columns: id, title, what it means, value to sort by (null: nothing to show yet), text
const COLS = [
  ['kills', 'Élim.', 'Éliminations depuis la création du profil', r => r.all.kills, r => int(r.all.kills)],
  ['deaths', 'Morts', 'Vos morts avec cette arme en main', r => (r.held && (r.time || r.deaths) ? r.deaths : null), r => int(r.deaths)],
  ['ratio', 'Ratio', 'Éliminations par mort', r => (r.held && (r.kills || r.deaths) ? kd(r.kills, r.deaths) : null), r => ratio(r.kills, r.deaths)],
  ['acc', 'Précision', 'Tirs qui touchent un adversaire', r => (r.shots ? r.hits / r.shots : null), r => pct(r.hits, r.shots)],
  ['hs', 'Tête', 'Éliminations d\'une balle dans la tête', r => (r.gun && r.all.kills ? r.all.hs / r.all.kills : null), r => pct(r.all.hs, r.all.kills)],
  ['pace', 'Élim./min', 'Éliminations par minute avec l\'arme en main', r => (r.held && r.time >= 30 ? r.kills / r.time * 60 : null), r => dec(r.kills / r.time * 60, 1)],
  ['damage', 'Dégâts', 'Dégâts infligés aux adversaires', r => r.damage || null, r => int(r.damage)],
  ['dist', 'Distance', 'Distance moyenne de vos éliminations', r => (r.kills ? r.dist / r.kills : null), r => `${int(r.dist / r.kills)} m`],
  ['time', 'En main', 'Temps passé avec l\'arme en main', r => (r.held && r.time ? r.time : null), r => duration(r.time)],
];
function rowsOf(p) {
  return [...new Set([...Object.keys(p.weapons), ...Object.keys(p.arms)])].filter(nameOf).map(w => {
    const a = p.arms[w] || blankArm(), old = p.weapons[w] || { kills: 0, hs: 0 };
    return { w, ...a, all: old, gun: isGun(w), held: isHeld(w) };
  }).filter(r => r.all.kills || r.deaths || r.shots);
}
// a weapon hardly used can have any ratio: the best ones are chosen among those used enough
const BESTS = [
  ['Meilleur ratio', 'ratio', r => r.held && r.kills + r.deaths >= 10, r => `${ratio(r.kills, r.deaths)} élimination${kd(r.kills, r.deaths) >= 2 ? 's' : ''} par mort`],
  ['La plus précise', 'acc', r => r.shots >= 50, r => `${pct(r.hits, r.shots)} de tirs au but`],
  ['Le meilleur rythme', 'pace', r => r.time >= 180 && r.kills >= 5, r => `${dec(r.kills / r.time * 60, 1)} élim. par minute`],
  ['Le plus de têtes', 'hs', r => r.gun && r.all.kills >= 10 && r.all.hs, r => `${pct(r.all.hs, r.all.kills)} des éliminations`],
];
const col = id => COLS.find(c => c[0] === id);
export function armsView(p, sort, group) {
  const rows = rowsOf(p); if (!rows.length) return '<h3>Vos armes</h3><p class="soft">Jouez une partie : chaque arme utilisée apparaîtra ici avec son ratio, sa précision et son rythme.</p>';
  const by = col(sort)[3], shown = rows.filter(r => group === 'all' || groupOf(r.w) === group).sort((a, b) => (by(b) ?? -1) - (by(a) ?? -1) || b.all.kills - a.all.kills);
  const top = Math.max(1, ...rows.map(r => col('ratio')[3](r) ?? 0)), groups = GROUPS.filter(([id]) => id === 'all' || rows.some(r => groupOf(r.w) === id));
  const cell = (r, [id, , , val, text]) => { const v = val(r); return `<td class="${id === sort ? 'by' : ''}">${v == null ? '<span class="no">—</span>' : text(r)}${id === 'ratio' && v != null ? `<i style="--k:${(v / top * 100).toFixed(0)}%"></i>` : ''}</td>`; };
  // the whole group: the kills made with nothing in hand (grenades) stay out of its ratio, pace and distance
  const sum = { ...blankArm(), all: { kills: 0, hs: 0 }, gunKills: 0, held: shown.some(r => r.held), gun: shown.some(r => r.gun) };
  for (const r of shown) { sum.all.kills += r.all.kills; sum.damage += r.damage; if (r.gun) { sum.gunKills += r.all.kills; sum.all.hs += r.all.hs; } if (r.held) for (const k of ['kills', 'deaths', 'shots', 'hits', 'time', 'dist']) sum[k] += r[k]; }
  const total = ([id, , , val, text]) => { const s = id === 'hs' ? { ...sum, all: { kills: sum.gunKills, hs: sum.all.hs } } : sum; return `<td>${val(s) == null ? '<span class="no">—</span>' : text(s)}</td>`; };
  const bests = BESTS.map(([title, id, ok, text]) => { const r = rows.filter(ok).sort((a, b) => col(id)[3](b) - col(id)[3](a))[0]; return r && `<div>${pic(r.w)}<small>${title}</small><b>${esc(nameOf(r.w))}</b><span>${text(r)}</span></div>`; }).filter(Boolean);
  const before = rows.some(r => r.all.kills > r.kills), since = new Date(p.armsSince).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `${bests.length ? `<h3>Vos points forts</h3><div class="bests">${bests.join('')}</div>` : ''}
    <h3>Arme par arme</h3>
    ${groups.length > 2 ? `<div class="kinds">${groups.map(([id, n]) => `<button data-group="${id}" class="${id === group ? 'on' : ''}" aria-pressed="${id === group}">${n}</button>`).join('')}</div>` : ''}
    <div class="wide"><table class="guntable"><thead><tr><th>Arme</th>${COLS.map(([id, t, tip]) => `<th aria-sort="${id === sort ? 'descending' : 'none'}"><button data-sort="${id}" class="${id === sort ? 'on' : ''}" title="${esc(tip)}">${t}</button></th>`).join('')}</tr></thead>
    <tbody>${shown.map(r => `<tr><td><span class="pic">${pic(r.w)}</span>${esc(nameOf(r.w))}</td>${COLS.map(c => cell(r, c)).join('')}</tr>`).join('')}</tbody>
    ${shown.length > 1 ? `<tfoot><tr><td>Ensemble</td>${COLS.map(total).join('')}</tr></tfoot>` : ''}</table></div>
    <p class="soft">Ratio : éliminations par mort avec l'arme en main. Choisissez une colonne pour classer vos armes.${before ? ` Vos éliminations et vos tirs à la tête sont comptés depuis le début ; le reste, ratio compris, depuis le ${since}.` : ''} Les zombies ne comptent pas.</p>
    ${killersView(p)}`;
}
function killersView(p) {
  const list = Object.entries(p.killedBy).filter(([w, n]) => n && nameOf(w)).sort((a, b) => b[1] - a[1]), all = list.reduce((n, [, k]) => n + k, 0);
  if (!all) return '';
  return `<h3>Ce qui vous élimine le plus</h3><ul class="killers">${list.slice(0, 6).map(([w, n]) => `<li><span class="pic">${pic(w)}</span><b>${esc(nameOf(w))}</b><i style="--k:${(n / list[0][1] * 100).toFixed(0)}%"></i><span>${int(n)} fois, ${pct(n, all)}</span></li>`).join('')}</ul>`;
}

// ---------------------------------------------------------------- the last matches, one column each: its ratio
export function formView(p, { modeName, mapOf, ago }) {
  const list = p.recent.filter(r => r.mode !== 'zombie').slice(0, 20).reverse(); if (list.length < 3) return '';
  const val = r => kd(r.kills || 0, r.deaths || 0), sum = l => l.reduce((s, r) => [s[0] + (r.kills || 0), s[1] + (r.deaths || 0)], [0, 0]);
  const [k, d] = sum(list), mean = kd(k, d), last = list.slice(-5), now = kd(...sum(last)), top = Math.max(1, mean, ...list.map(val)) * 1.08;
  const trend = list.length < 8 ? '' : now > mean * 1.1 ? 'Vous êtes en progrès : ' : now < mean * 0.9 ? 'Un peu moins bien en ce moment : ' : 'Vous gardez votre rythme : ';
  return `<h3>Vos ${list.length} dernières parties</h3>
    <p class="soft">${trend ? `${trend}${dec(now)} élimination${now >= 2 ? 's' : ''} par mort sur les 5 dernières, ${dec(mean)} sur l'ensemble.` : 'Éliminations par mort, partie après partie.'}</p>
    <div class="form"><div class="plot">${list.map(r => `<button type="button" class="${r.won ? 'win' : 'lose'}" style="--k:${(val(r) / top * 100).toFixed(1)}%" data-tip="${esc(`${r.won ? 'Victoire' : r.place ? `${r.place}e place` : 'Défaite'} : ${dec(val(r))}|${plural(r.kills || 0, 'élimination')}, ${plural(r.deaths || 0, 'mort')}|${modeName(r.mode)}`)}${mapOf(r)}, ${ago(r.at)}" aria-label="${r.won ? 'Victoire' : 'Défaite'}, ratio ${dec(val(r))}"><i></i></button>`).join('')}
      <hr style="--k:${(mean / top * 100).toFixed(1)}%"><em style="--k:${(mean / top * 100).toFixed(1)}%">${dec(mean)}</em></div>
      <div class="key"><span class="win"><i></i>Victoire</span><span class="lose"><i></i>Défaite</span><span class="avg"><i></i>Moyenne</span><span class="dir">Plus récentes à droite</span></div><div class="tip" role="status"></div></div>`;
}
// what a column says, on the mouse and on the focus
export function bindTips(page) {
  const show = e => {
    const b = e.target.closest?.('.form [data-tip]'), tip = page.querySelector('.form .tip'); if (!tip) return;
    tip.classList.toggle('on', !!b); if (!b) return;
    const [head, ...lines] = b.dataset.tip.split('|'), box = tip.parentElement;
    tip.replaceChildren(...[['b', head], ...lines.map(l => ['span', l])].map(([t, x]) => Object.assign(document.createElement(t), { textContent: x })));
    tip.style.left = `${Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, b.offsetLeft + b.offsetWidth / 2 - tip.offsetWidth / 2))}px`;
  };
  for (const n of ['pointerover', 'focusin', 'click']) page.addEventListener(n, show);
}

// ---------------------------------------------------------------- map by map
export function mapsView(p) {
  const list = Object.entries(p.maps).map(([id, c]) => [MAPS.find(m => m.id === id)?.name, c]).filter(([n, c]) => n && c.matches).sort((a, b) => b[1].matches - a[1].matches);
  return list.length ? `<h3 class="sp">Par carte</h3><table><tr><th>Carte</th><th>Parties</th><th>Victoires</th><th>Éliminations</th><th>Morts</th><th>Élim. par mort</th></tr>${list.map(([n, c]) =>
    `<tr><td>${esc(n)}</td><td>${int(c.matches)}</td><td>${pct(c.wins, c.matches)}</td><td>${int(c.kills)}</td><td>${int(c.deaths)}</td><td>${ratio(c.kills, c.deaths)}</td></tr>`).join('')}</table>` : '';
}
