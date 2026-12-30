// Career on screen: page CARRIÈRE of the menu, « Qui joue ? » window (first launch, several profiles, change, rename), chip
// of the top bar, medals and levels won (in game, and on the end screen with the XP). The numbers come from ctx.career (src/career). See docs/decisions/career.md.
import './career.css';
import { WEAPONS } from '../weapon/index.js';
import { MAPS } from '../world/maps/index.js';
import { levelOf, rankOf, MAX_LEVEL } from '../career/levels.js';
import { TIER_NAMES, TIER_XP, DAILY_XP, DAILY_BONUS } from '../career/challenges.js';
import { camoName } from '../career/camos.js';
import { swatch } from '../weapon/camoskin.js';
import { PERKS, perksBetween, perksIn, PERK_SLOTS } from '../gear/perks.js';
import { WEAPON_UNLOCKS, weaponsBetween, attachBetween, gunOf, weaponLevel } from '../career/unlocks.js';
import { ATTACH, ATTACH_ICONS } from '../weapon/attachments.js';
import { insignia, medal } from './insignia.js';
import { CARD_GROUPS } from '../career/cards.js';
import { cardArt } from './cards/index.js';
import { esc, int, pct, ratio, plural, duration, OTHER, gun, armsView, formView, mapsView, bindTips } from './careerstats.js';
import { NAME_MAX, PROFILES_MAX } from '../career/store.js';

const ago = t => {
  const d = new Date(t), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(new Date()) - day(d)) / 864e5);
  return n <= 0 ? 'aujourd\'hui' : n === 1 ? 'hier' : n < 7 ? `il y a ${n} jours` : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}`;
};
const nextWeapon = level => WEAPON_UNLOCKS.find(u => u.level > level);
const badge = n => `<span class="nv-lvl">${insignia(n, true)}</span>`;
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
    const daily = C.daily(), won = daily.filter(c => c.done >= c.need).length;
    chip.innerHTML = `${badge(l.level)}<span class="n">${esc(p.name)}</span><span class="days">${daily.map((c, i) => `<i class="${i < won ? 'on' : ''}"></i>`).join('')}</span>`;
    chip.title = `Votre carrière. Défis du jour réussis : ${won} sur 3`;
    const modes = Object.entries(p.modes).filter(([m, c]) => m !== 'zombie' && (c.matches || c.kills || c.deaths)).sort((a, b) => b[1].matches - a[1].matches || b[1].kills - a[1].kills);
    const arms = Object.entries(p.weapons).sort((a, b) => b[1].kills - a[1].kills).filter(([w, c]) => c.kills && (WEAPONS[w] || OTHER[w])).slice(0, 5);
    const outcome = r => (r.mode === 'zombie' ? `Vague ${r.wave}` : r.won ? 'Victoire' : r.place ? `${r.place}e place` : 'Défaite');
    const mapOf = r => { const m = r.map !== 'port' && MAPS.find(m => m.id === r.map); return m ? ` · ${esc(m.name)}` : ''; }; // a map may have left the game since
    const score = r => (r.mode === 'zombie' ? plural(r.kills, 'zombie') : `${int(r.us)} — ${int(r.them)}`);
    const cards = C.cards(), medals = C.medals(), tiers = medals.reduce((n, m) => n + m.tier, 0);
    page.innerHTML = `
      <div class="who">
        ${cardArt(C.card)}
        <div class="id"><span class="ins">${insignia(l.level)}</span><div><h2>${esc(p.name)}</h2><span>${l.rank}</span></div></div>
        <div class="bar"><i style="--k:${(l.k * 100).toFixed(1)}%"></i></div>
        <p class="xp">${xpLine(l)}</p>
        ${l.next ? `<p class="soft">Prochain grade : ${l.next.rank}, au niveau ${l.next.level}.</p>` : ''}
        ${nextWeapon(l.level) ? `<p class="soft">Prochaine arme : ${esc(WEAPONS[nextWeapon(l.level).id].name)}, au niveau ${nextWeapon(l.level).level}.</p>` : ''}
        <h3 class="dh">Défis du jour <small>+${DAILY_XP} XP chacun</small></h3>
        <ul class="daily">${daily.map(c => `<li class="${c.done >= c.need ? 'ok' : ''}">${medal(c.glyph, c.done >= c.need ? 3 : 0)}<span>${esc(c.text)}</span><b>${c.done >= c.need ? 'Réussi' : `${int(c.done)} / ${c.need}`}</b><i style="--k:${(c.done / c.need * 100).toFixed(0)}%"></i></li>`).join('')}</ul>
        <p class="soft">${won === 3 ? 'Tous réussis. Trois nouveaux défis demain.' : `Les trois réussis : +${DAILY_BONUS} XP de plus. Ils changent chaque jour.`}</p>
        <div class="acts"><button data-p="switch">Changer de profil</button><button data-p="rename">Changer de pseudo</button></div>
        <p class="soft">Profil créé ${ago(p.created)}. Il est gardé dans ce navigateur, sur cet ordinateur.</p>
      </div>
      <div class="main">
      <div class="views">${[['stats', 'Statistiques'], ['arms', 'Armes'], ['cards', `Cartes <small>${cards.filter(k => k.won).length} / ${cards.length}</small>`], ['medals', `Médailles <small>${tiers} / ${medals.length * 4}</small>`], ['unlocks', `Déblocages <small>${[...WEAPON_UNLOCKS, ...PERKS].filter(u => u.level <= l.level).length} / ${WEAPON_UNLOCKS.length + PERKS.length}</small>`], ['ranks', 'Grades']].map(([v, n]) => `<button data-view="${v}" class="${v === tab ? 'on' : ''}" aria-pressed="${v === tab}">${n}</button>`).join('')}</div>
      ${tab === 'arms' ? `<div class="armsview">${armsView(p, sort, group)}</div>` : tab === 'cards' ? cardsView(cards) : tab === 'medals' ? medalsView(medals) : tab === 'unlocks' ? unlocksView(p, l.level) : tab === 'ranks' ? ranksView(l.level) : `<div class="cols"><div class="sum">
        <h3>Vos statistiques de combat</h3>
        <div class="tiles">${[[int(t.kills), 'Éliminations'], [int(t.deaths), 'Morts'], [ratio(t.kills, t.deaths), 'Éliminations par mort'], [int(t.assists), 'Assistances'],
          [pct(t.hits, t.shots), 'Précision'], [pct(t.hs, t.kills), 'Tirs à la tête'], [int(t.streak), 'Meilleure série'], [int(t.damage), 'Dégâts infligés'],
          [int(t.matches), 'Parties finies'], [pct(t.wins, t.matches), 'Victoires'], [int(t.obj), 'Objectifs'], [duration(t.time), 'Temps en jeu']].map(tile).join('')}</div>
        ${formView(p, { modeName, mapOf, ago })}
        <h3>Par mode</h3>
        ${modes.length ? `<table><tr><th>Mode</th><th>Parties</th><th>Victoires</th><th>Éliminations</th><th>Morts</th><th>Élim. par mort</th></tr>${modes.map(([m, c]) =>
          `<tr><td>${esc(modeName(m) || m)}</td><td>${int(c.matches)}</td><td>${int(c.wins)}</td><td>${int(c.kills)}</td><td>${int(c.deaths)}</td><td>${ratio(c.kills, c.deaths)}</td></tr>`).join('')}</table>` : '<p class="soft">Vos résultats apparaîtront ici après votre première partie.</p>'}
        ${mapsView(p)}
        ${z && (z.kills || z.matches) ? `<p class="zom"><b>Zombies</b> ${z.wave ? `Record : vague ${int(z.wave)}. ` : ''}${plural(z.kills, 'zombie éliminé', 'zombies éliminés')} en ${plural(z.matches, 'partie')}. Comptés à part.</p>` : ''}
      </div>
      <div class="side">
        <h3>Armes les plus efficaces</h3>
        ${arms.length ? `<ul class="arms">${arms.map(([w, c]) => `<li>${WEAPONS[w] ? gun(w) : '<i></i>'}<b>${esc(WEAPONS[w]?.name || OTHER[w])}</b><span>${plural(c.kills, 'élimination')}</span></li>`).join('')}</ul><button class="more" data-view="arms">Analyse par arme</button>` : '<p class="soft">Aucune élimination pour le moment.</p>'}
        <h3>Dernières parties</h3>
        ${p.recent.length ? `<ul class="last">${p.recent.slice(0, 6).map(r => `<li class="${r.mode === 'zombie' ? '' : r.won ? 'win' : 'lose'}"><b>${outcome(r)}</b><span>${score(r)}</span><small>${esc(modeName(r.mode))}${mapOf(r)}, ${ago(r.at)}</small><small>+${int(r.xp)} XP</small></li>`).join('')}</ul>` : '<p class="soft">Aucune partie terminée pour le moment.</p>'}
      </div></div>`}</div>`;
  }
  // some weapons bring a slot of class with them (weapon/loadout.js)
  const slotName = id => ctx.weapon?.loadout?.slotOf?.(id)?.name || '', withSlot = id => WEAPONS[id].name + (slotName(id) && ` et la classe ${slotName(id)}`);
  // the cards won can be worn, the others say what they ask for
  const cardsView = list => `<p class="soft">Votre carte se montre à ceux que vous éliminez. Chacune se gagne avec un défi.</p>${CARD_GROUPS.map(gr => `<h3>${gr}</h3><div class="nv-cards">${list.filter(k => k.group === gr).map(k =>
    `<button data-card="${k.id}" class="${k.on ? 'on' : k.won ? '' : 'off'}" aria-pressed="${k.on}"${k.won ? '' : ' aria-disabled="true"'}>${cardArt(k.id)}<span class="tx"><b>${esc(k.name)}</b>${k.on ? '<em>Portée</em>' : k.won ? '' : `<em>${int(k.n)} / ${int(k.need)}</em>`}<small>${esc(k.text)}</small>${k.won ? '' : `<i style="--k:${(k.n / k.need * 100).toFixed(0)}%"></i>`}</span></button>`).join('')}</div>`).join('')}`;
  const medalsView = list => ['Combat', 'Modes', 'Armes'].map(g => `<h3>${g}</h3><div class="medals">${list.filter(m => m.group === g).map(m => { const next = m.tiers[m.tier];
    return `<div class="${m.tier ? '' : 'off'}">${medal(m.glyph || m.id, m.tier)}<div><b>${esc(m.name)}</b><small>${esc(m.text)}</small><i style="--k:${(next ? Math.min(100, m.n / next * 100) : 100).toFixed(0)}%"></i><small>${next ? `${int(m.n)} / ${int(next)} pour ${['le bronze', 'l\'argent', 'l\'or', 'le diamant'][m.tier]}, +${int(TIER_XP[m.tier + 1])} XP` : `${int(m.n)}, palier maximum`}</small></div></div>`; }).join('')}</div>`).join('');
  // weapons in the order they come, then the level of each weapon that takes attachments
  const unlocksView = (p, level) => { const next = nextWeapon(level), guns = Object.keys(WEAPONS).filter(id => gunOf(p, id).max > 1).sort((a, b) => weaponLevel(a) - weaponLevel(b));
    return `<h3>Armes <small class="soft">par votre niveau</small></h3><div class="unlocks">${WEAPON_UNLOCKS.map(u => `<div class="${u.level <= level ? 'got' : u === next ? 'next' : 'off'}"><span class="pic">${gun(u.id)}</span><b>${esc(WEAPONS[u.id].name)}</b><small>${u.level <= level ? 'Débloquée' : `Niveau ${u.level}`}${slotName(u.id) && `, avec la classe ${esc(slotName(u.id))}`}</small></div>`).join('')}</div>
      <h3>Atouts <small class="soft">par votre niveau, un de chaque groupe par classe</small></h3><div class="unlocks perks">${Object.keys(PERK_SLOTS).flatMap(perksIn).map(u => `<div class="${u.level <= level ? 'got' : 'off'}" title="${esc(u.text)}"><span class="pic">${u.icon}</span><b>${esc(u.name)}</b><small>${PERK_SLOTS[u.slot]}, ${u.level <= level ? 'débloqué' : `niveau ${u.level}`}</small></div>`).join('')}</div>
      <h3>Accessoires <small class="soft">par le niveau de chaque arme, qui monte avec vos éliminations</small></h3><div class="guns">${guns.map(id => { const g = gunOf(p, id), shut = weaponLevel(id) > level;
        return `<div class="${shut ? 'off' : ''}"><span class="pic">${gun(id)}</span><div><b>${esc(WEAPONS[id].name)}</b><span>${g.level} / ${g.max}</span><i style="--k:${(g.k * 100).toFixed(0)}%"></i><small>${g.next ? `${ATTACH_ICONS[g.next.id]}Prochain : ${g.soon.map(k => ATTACH[k].name).join(', ')}` : 'Tous ses accessoires sont débloqués'}</small></div></div>`; }).join('')}</div>
      <p class="soft">Une arme encore verrouillée peut être ramassée sur un adversaire : elle prend alors des niveaux aussi. Les zombies ne comptent pas.</p>`; };
  const ranksView = level => `<div class="ranks">${Array.from({ length: MAX_LEVEL / 5 + 1 }, (_, i) => { const from = Math.max(1, i * 5), here = Math.floor(level / 5) === i;
    return `<div class="${here ? 'here' : level < from ? 'off' : ''}">${insignia(here ? level : from)}<b>${rankOf(from)}</b><small>${here ? 'Votre grade' : `Niveau ${from}`}</small></div>`; }).join('')}</div>`;
  let sort = 'kills', group = 'all'; // page Armes: column that orders the table, kind of weapon shown
  let tab = 'stats'; // view of the page: stats | arms | cards | medals | unlocks | ranks
  bindTips(page);
  page.addEventListener('click', e => {
    const b = e.target.closest('button'), v = b?.dataset.view; if (v) { tab = v; render(); page.scrollTop = 0; page.querySelector(`.views [data-view=${v}]`).focus({ preventScroll: true }); return; }
    for (const k of ['sort', 'group']) if (b?.dataset[k]) { const id = b.dataset[k], y = page.scrollTop, x = page.querySelector('.wide').scrollLeft; if (k === 'sort') sort = id; else group = id; page.querySelector('.armsview').innerHTML = armsView(C.profile, sort, group); page.scrollTop = y; page.querySelector('.wide').scrollLeft = x; page.querySelector(`[data-${k}=${id}]`)?.focus({ preventScroll: true }); return; }
    if (b?.dataset.card) { const id = b.dataset.card, y = page.scrollTop; C.wearCard(id); render(); page.scrollTop = y; page.querySelector(`[data-card=${id}]`).focus({ preventScroll: true }); return; }
    if (b?.dataset.p) show(b.dataset.p === 'rename' ? 'rename' : 'pick');
  });

  // ---------------------------------------------------------------- medal, challenge or level just won, during the game (one at a time)
  const card = root.querySelector('.nv-earn'), queue = []; let busy = false;
  function next() {
    const c = queue.shift(); busy = !!c; if (!c) return;
    card.innerHTML = `${c.svg}<div><b>${esc(c.title)}</b><span>${esc(c.text)}</span></div>`; card.classList.add('on');
    setTimeout(() => { card.classList.remove('on'); setTimeout(next, 350); }, 3200);
  }
  const win = c => { if (ctx.game?.phase === 'over' || ctx.paused) return; queue.push(c); if (!busy) next(); }; // the end screen lists them
  const tierLine = e => (e.medal ? `Médaille ${TIER_NAMES[e.tier].toLowerCase()}` : e.title);
  ctx.events.on('career:earned', e => win({ svg: medal(e.glyph, e.medal ? e.tier : 3), title: e.medal ? `${e.title} · ${TIER_NAMES[e.tier]}` : e.title, text: `${e.text} · +${int(e.xp)} XP` }));
  ctx.events.on('career:camo', e => win({ svg: `<img alt="" src="${swatch(e.camo.id)}">`, title: `Camouflage ${e.camo.name}`, text: `Débloqué sur ${camoName(e.weapon)}` }));
  ctx.events.on('career:card', ({ card }) => win({ svg: cardArt(card.id), title: `Carte « ${card.name} »`, text: card.text }));
  ctx.events.on('career:level', l => { const won = [...weaponsBetween(l.from, l.level).map(withSlot), ...perksBetween(l.from, l.level).map(p => `atout ${p.name}`)].join(', ');
    win({ svg: insignia(l.level), title: `Niveau ${l.level}`, text: [l.level % 5 ? l.rank : `Nouveau grade : ${l.rank}`, won && `Débloqué : ${won}`].filter(Boolean).join(' · ') }); });
  ctx.events.on('career:weapon', g => { const won = attachBetween(g.id, g.from, g.level); win({ svg: gun(g.id), title: `${WEAPONS[g.id].name} · niveau ${g.level}`, text: won.length ? `Débloqué : ${won.map(k => ATTACH[k].name).join(', ')}` : `Niveau ${g.level} sur ${gunOf(C.profile, g.id).max}` }); });

  // ---------------------------------------------------------------- XP earned, on the end screen
  function xpPanel() {
    const box = $('.nv-xpwon'), m = C.match, p = C.profile; box.hidden = !p || !m?.over; if (box.hidden) return;
    const won = m.earned.filter((e, i) => !e.medal || !m.earned.slice(i + 1).some(o => o.medal === e.medal)).sort((a, b) => b.xp - a.xp).slice(0, 6); // only the best tier of a medal
    const camos = [...m.camos].reverse().slice(0, 3); const cards = [...m.cards].sort((a, b) => b.rare - a.rare).slice(0, 3); won.length = Math.min(won.length, Math.max(0, 6 - camos.length - cards.length)); // the rarest come last
    const was = levelOf(m.from), l = levelOf(p.xp), up = l.level > was.level, fresh = [...weaponsBetween(was.level, l.level).map(id => [gun(id), withSlot(id)]), ...perksBetween(was.level, l.level).map(p => [p.icon, `Atout ${p.name}`]),
      ...Object.entries(m.guns).flatMap(([id, from]) => attachBetween(id, from, gunOf(p, id).level).map(k => [ATTACH_ICONS[k], `${ATTACH[k].name} (${WEAPONS[id].name})`]))];
    box.innerHTML = `<div class="hd"><span class="ins">${insignia(l.level)}</span><div><b>${up ? `Niveau ${l.level} atteint` : `Niveau ${l.level}`}</b><span>${l.rank !== was.rank ? `Nouveau grade : ${l.rank}` : l.rank}</span></div><strong>+${int(m.xp)} XP</strong></div>
      <div class="bar"><i style="--k:${(up ? 0 : was.k * 100).toFixed(1)}%"></i></div>
      ${fresh.length ? `<div class="new"><b>Débloqué</b>${fresh.slice(0, 5).map(([svg, n]) => `<span>${svg}${esc(n)}</span>`).join('')}${fresh.length > 5 ? `<span>et ${fresh.length - 5} de plus</span>` : ''}</div>` : ''}
      <p>${Object.entries(m.gains).map(([k, n]) => `${k} <b>+${int(n)}</b>`).join(' · ')}</p>${won.length + camos.length + cards.length ? `<ul>${cards.map(k => `<li title="${esc(k.text)}">${cardArt(k.id)}<b>${esc(k.name)}</b><small>Carte de visite</small></li>`).join('')}${camos.map(e => `<li><img alt="" src="${swatch(e.camo.id)}"><b>${e.camo.name}</b><small>Camouflage ${camoName(e.weapon)}</small></li>`).join('')}${won.map(e => `<li title="${esc(e.text)}">${medal(e.glyph, e.medal ? e.tier : 3)}<b>${esc(e.medal ? e.title : e.text)}</b><small>${tierLine(e)}</small></li>`).join('')}</ul>` : ''}`;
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
