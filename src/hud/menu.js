// Menus (home, pause, end of match): markup, game-mode list, pages and weapon choice. The settings themselves (values,
// saving, applying to the game) stay in hud/index.js, which finds its controls through [data-set]. See docs/decisions/menu.md.
//   JOUER      modes on the left, the selected mode's picture behind, its settings and the big JOUER button on the right
//   ARMES      primary weapon used in every mode except Compétitif, Course aux armes and Infecté (ctx.weapon.loadout)
//   CARRIÈRE   level and combat statistics of the profile (hud/career.js)
//   COMMANDES  mouse settings + every key, click to rebind
//   RÉGLAGES   image / crosshair / gamepad / sound
import './menu.css';
import { ICONS } from './icons.js';
import { WEAPONS } from '../weapon/index.js';
import { careerPage, careerChip, profileGate } from './career.js';
import { MAPS, MAP, mapFor } from '../world/maps/index.js';

const ASSET = f => `${import.meta.env?.BASE_URL ?? './'}assets/ui/${f}`;

// order = order of the list. img: public/assets/ui/modes/<id>.jpg (made by scripts/menu/shots.cjs)
export const MODES = [
  { id: 'sd', name: 'Recherche & Destruction', tag: 'Posez la bombe ou empêchez-la. Une vie par manche.',
    text: () => 'Les attaquants posent la bombe sur le site A ou B, les défenseurs les en empêchent ou la désamorcent. Pas de réapparition avant la manche suivante. La première équipe à 4 manches gagne.' },
  { id: 'comp', name: 'Compétitif', tag: 'La bombe, avec de l\'argent et une boutique.',
    text: s => `Comme Recherche & Destruction, mais vous achetez armes et équipement avec l'argent gagné à chaque manche. La première équipe à ${s.cformat} manches gagne.` },
  { id: 'tdm', name: 'Match à mort par équipe', tag: 'Éliminez, réapparaissez, recommencez.',
    text: s => `Deux équipes, pas de limite de vies. Une élimination rapporte 100 points, la première équipe à ${fmt(s.tscore)} points gagne.` },
  { id: 'dom', name: 'Domination', tag: 'Prenez les zones A, B et C, et tenez-les.',
    text: s => `Trois zones à prendre en restant dedans. Chaque zone tenue rapporte 1 point par seconde à votre équipe, les éliminations ne rapportent rien. La première équipe à ${fmt(s.dscore)} points gagne.` },
  { id: 'ctf', name: 'Capture du drapeau', tag: 'Volez leur drapeau, protégez le vôtre.',
    text: s => `Ramenez le drapeau adverse à votre base pour marquer. ${s.ccaps} capture${s.ccaps > 1 ? 's' : ''} ou le meilleur score après ${s.cmin} min gagnent la manche, en deux manches gagnantes. Chaque mort coûte une vie.` },
  { id: 'ffa', name: 'Mêlée générale', tag: 'Chacun pour soi, le premier au score gagne.',
    text: s => `Chacun pour soi, bots compris. Chaque élimination rapporte 100 points et vous réapparaissez quelques secondes après chaque mort. Le premier joueur à ${fmt(s.fscore)} points gagne.` },
  { id: 'gun', name: 'Course aux armes', tag: 'Chaque élimination vous donne l\'arme suivante.',
    text: () => 'Chacun pour soi, bots compris. Tout le monde commence avec la même arme et chaque élimination donne la suivante. Mourir ne fait rien perdre. Le premier à réussir une élimination avec chacune des 12 armes gagne.' },
  { id: 'inf', name: 'Infecté', tag: 'Survivez, ou rejoignez-les.',
    text: s => `Un infecté contre ${s.infN} survivant${s.infN > 1 ? 's' : ''}. Chaque mort passe chez les infectés, qui n'ont qu'un couteau, un couteau à lancer et une balise. Un seul survivant encore debout après ${s.infMin} min suffit pour gagner.` },
  { id: 'zombie', name: 'Zombies', tag: 'Tenez le plus de vagues possible.',
    text: () => 'Les morts sortent de la mer par vagues de plus en plus dures. Munitions illimitées, et vos alliés tiennent la position avec vous.' },
];
export const modeName = id => MODES.find(m => m.id === id)?.name || '';
const fmt = n => Number(n || 0).toLocaleString('fr-FR');

const seg = (set, opts, cls = '') => `<div class="nv-seg ${cls}" data-set="${set}">${opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`;
const range = (set, min, max, step) => `<div class="nv-range"><input type="range" data-set="${set}" min="${min}" max="${max}" step="${step}"><output></output></div>`;
const TEAMS = 'sd comp tdm dom ctf';
// one setting of the game panel. for: modes that use it; adv: modes where it sits under « Plus d'options »; live: also in the pause menu
const row = (modes, label, control, { adv = '', live = false } = {}) => `<div class="nv-row" data-for="${modes}" data-adv="${adv}"${live ? ' data-live' : ''}><label>${label}</label>${control}</div>`;
const set = (label, control, hint = '') => `<label>${label}${hint ? `<small>${hint}</small>` : ''}</label>${control}`;

const PAD_KEYS = [
  ['Stick G', 'Se déplacer (incliner peu = marcher)'], ['Stick D', 'Regarder'], ['RT', 'Tirer'], ['LT', 'Viser'], ['A', 'Sauter'], ['B', 'S\'accroupir'],
  ['X', 'Recharger'], ['Y', 'Poser / désamorcer (maintenir)'], ['LB', 'Fumigène (maintenir)'], ['RB', 'Flash (maintenir)'], ['R3', 'Grenade (maintenir) · boutique (Compétitif)'], ['← / →', 'Arme principale / pistolet'],
  ['↑', 'Dézoomer la carte'], ['↓', 'Récompense de série prête · sinon, ou maintenu : lampe (nuit)'], ['Vue', 'Scores'], ['L3', 'En courant : sprint · arrêté : lâcher l\'arme · mort : avance rapide'], ['Menu', 'Pause'],
];

export function menuMarkup() {
  return `
<div class="nv-menu" data-page="home">
  <div class="nv-menu-bg"><img class="a" alt=""><img class="b" alt=""><i></i></div>
  <header class="nv-mtop">
    <div class="nv-logo">${ICONS.emblem}<span>OPÉRATION <b>NOVA</b></span></div>
    <kbd class="nv-pk">LB</kbd>
    <nav class="nv-nav">
      <button data-page="home" class="on"><span>Jouer</span></button>
      <button data-page="arms">Armes</button>
      <button data-page="career">Carrière</button>
      <button data-page="keys">Commandes</button>
      <button data-page="opts">Réglages</button>
    </nav>
    <kbd class="nv-pk">RB</kbd>
    ${careerChip}
    <button class="nv-mute nv-menu-mute" data-sfx title="Couper le son (M)" aria-label="Couper le son">${ICONS.speaker}</button>
  </header>

  <main class="nv-mbody">
    <section class="nv-page nv-home" data-page="home">
      <div class="nv-left">
        <div class="nv-modes" data-set="mode">${MODES.map(m => `<button data-v="${m.id}"><b>${m.name}</b><small>${m.tag}</small></button>`).join('')}</div>
        <div class="nv-pause">
          <h1>Pause</h1>
          <div class="nv-pinfo"></div>
          <div class="nv-acts">
            <button class="go" data-act="resume">Reprendre</button>
            <button data-act="goto" data-page="arms">Changer d'arme</button>
            <button data-act="goto" data-page="keys">Commandes</button>
            <button data-act="goto" data-page="opts">Réglages</button>
            <button data-act="restart">Recommencer la partie</button>
            <button data-act="modes">Changer de mode</button>
          </div>
        </div>
        <div class="nv-end">
          <div class="nv-result"><h1 class="r"></h1><div class="fs nv-num"><span class="u">0</span><span class="sep">—</span><span class="t">0</span></div><div class="note"></div></div>
          <div class="nv-statgrid"></div>
          <div class="nv-xpwon" hidden></div>
          <div class="nv-acts">
            <button class="go" data-act="replay">Rejouer</button>
            <button data-act="scores" data-sfx>Tableau des scores</button>
            <button data-act="modes">Changer de mode</button>
          </div>
        </div>
      </div>
      <aside class="nv-panel">
        <div class="nv-ph"><h2></h2><p></p></div>
        <div class="nv-rows">
          ${row('sd tdm dom ffa gun inf', 'Carte', seg('map', MAPS.map(m => [m.id, m.name])) + '<div class="nv-mapnote"></div>')}
          ${row(TEAMS, 'Taille des équipes', seg('preset', [5, 6, 8, 10, 12, 16, 20, 40].map(n => [n, `${n} c ${n}`])) + '<div class="nv-perfwarn"></div>')}
          ${row('comp', 'Durée du match', seg('cformat', [[4, 'Court · 4'], [7, 'Standard · 7'], [13, 'Long · 13']]))}
          ${row('tdm', 'Score à atteindre', seg('tscore', [[3000, '3 000'], [5000, '5 000'], [7500, '7 500'], [10000, '10 000']]))}
          ${row('dom', 'Score à atteindre', seg('dscore', [[250, '250'], [500, '500'], [750, '750'], [1000, '1 000']]))}
          ${row('ctf', 'Captures pour gagner', range('ccaps', 1, 7, 1))}
          ${row('ffa gun', 'Adversaires', range('fbots', 1, 39, 1))}
          ${row('inf', 'Survivants au départ', range('infN', 1, 39, 1))}
          ${row('inf', 'Tenir pendant', range('infMin', 1, 20, 1))}
          ${row('ffa', 'Score à atteindre', seg('fscore', [[1000, '1 000'], [2000, '2 000'], [3000, '3 000'], [5000, '5 000']]))}
          ${row('zombie', 'La difficulté monte par', seg('zprog', [['count', 'Nombre'], ['speed', 'Vitesse'], ['both', 'Les deux']]))}
          ${row(TEAMS + ' ffa gun inf', 'Niveau des ennemis', seg('skill', [['easy', 'Recrue'], ['normal', 'Normal'], ['veteran', 'Vétéran']]), { live: true })}
          ${row(TEAMS + ' zombie', '<span class="al">Bots alliés</span>', range('allies', 0, 39, 1), { adv: TEAMS })}
          ${row(TEAMS + ' ffa gun inf zombie', 'Moment', seg('night', [['day', 'Jour'], ['night', 'Nuit']]), { live: true })}
          ${row(TEAMS + ' ffa gun inf zombie', 'Météo', seg('weather', [['clear', 'Dégagé'], ['rain', 'Pluie'], ['storm', 'Orage'], ['fog', 'Brouillard'], ['random', 'Au hasard']], 'tight'), { live: true })}
          <button class="nv-more" data-act="more" data-sfx aria-expanded="false">Plus d'options</button>
          ${row(TEAMS, 'Bots adverses', range('enemies', 1, 40, 1), { adv: TEAMS })}
          ${row(TEAMS, 'Camp de départ', seg('side', [['ATK', 'Attaque'], ['DEF', 'Défense'], ['RND', 'Au hasard']]), { adv: TEAMS })}
          ${row('sd comp', 'Durée d\'une manche', range('rtime', 45, 300, 15), { adv: 'sd comp' })}
          ${row('sd comp', 'Minuterie de la bombe', range('btime', 20, 90, 5), { adv: 'sd comp' })}
          ${row('ctf', 'Durée d\'une manche', range('cmin', 3, 20, 1), { adv: 'ctf' })}
          ${row('ctf', 'Attente en plus à chaque mort', range('cstep', 0, 12, 1), { adv: 'ctf' })}
          ${row('ctf', 'Vies par manche', range('clives', 0, 15, 1), { adv: 'ctf' })}
        </div>
        <button class="nv-wpn" data-act="goto" data-page="arms"><img alt=""><span><small>Votre arme</small><b></b></span><em>Changer</em></button>
        <p class="nv-shopnote"></p>
        <div class="nv-go">
          <button class="nv-play" data-act="play">Jouer</button>
          <button class="nv-back" data-act="resume">Reprendre la partie en cours</button>
        </div>
      </aside>
    </section>

    <section class="nv-page nv-arms" data-page="arms">
      <div class="nv-wlist"></div>
      <div class="nv-wview">
        <div class="pic"><img alt=""></div>
        <h2></h2><p class="k"></p>
        <dl class="nv-wstats"></dl>
        <div class="nv-wsec"></div>
      </div>
    </section>

    ${careerPage}

    <section class="nv-page nv-keysp" data-page="keys">
      <div class="nv-mouse">
        <h2>Souris et visée</h2>
        <div class="nv-set">
          ${set('Sensibilité de la souris', range('sens', 0.4, 6, 0.1))}
          ${set('Sensibilité en visée', range('adsSens', 40, 200, 5), 'S\'ajoute au ralentissement normal du zoom')}
          ${set('Viser (clic droit)', seg('aimT', [[0, 'Maintenir'], [1, 'Basculer']]))}
          ${set('S\'accroupir', seg('crouchT', [[0, 'Maintenir'], [1, 'Basculer']]))}
          ${set('Inverser l\'axe vertical', seg('invY', [[0, 'Non'], [1, 'Oui']]), 'Souris et manette')}
        </div>
      </div>
      <div class="nv-keysr">
        <div class="hd"><h2>Touches</h2><p>Cliquez sur une touche pour la changer.</p><button class="nv-bind-reset" data-sfx>Touches par défaut</button></div>
        <div class="nv-binds"></div>
      </div>
    </section>

    <section class="nv-page nv-opts" data-page="opts">
      <div class="nv-tabs"><button data-tab="gfx" class="on">Image</button><button data-tab="xh">Réticule</button><button data-tab="pad">Manette</button><button data-tab="snd">Son</button><button data-act="goto" data-page="keys">Commandes</button></div>
      <div class="nv-panes">
        <div class="nv-set" data-pane="gfx">
          ${set('Qualité graphique', seg('quality', [['low', 'Basse'], ['medium', 'Moyenne'], ['high', 'Haute']]), 'Basse : ombres fixes, sans halo lumineux. Moyenne : sans occlusion ambiante. Haute : tout')}
          ${set('Résolution de rendu', range('rscale', 50, 100, 5), 'En dessous de 100 %, l\'image est agrandie : plus fluide sur un PC portable')}
          ${set('Champ de vision', range('fov', 60, 100, 1))}
          ${set('Compteur d\'images par seconde', seg('fps', [[0, 'Masqué'], [1, 'Affiché']]), 'Aussi avec F3 en jeu')}
        </div>
        <div class="nv-set" data-pane="xh">
          ${set('Aperçu', '<div class="nv-xhp"><div class="nv-xh"><i class="v"></i><i class="v"></i><i class="h"></i><i class="h"></i><i class="dot"></i></div></div>')}
          ${set('Couleur', seg('xhColor', [['white', 'Blanc'], ['green', 'Vert'], ['cyan', 'Cyan'], ['yellow', 'Jaune'], ['pink', 'Rose']]))}
          ${set('Longueur des traits', range('xhLen', 0, 18, 1))}
          ${set('Épaisseur', range('xhThick', 1, 4, 1))}
          ${set('Point central', seg('xhDot', [[0, 'Non'], [1, 'Oui']]))}
          ${set('Écartement', seg('xhDyn', [[1, 'Dynamique'], [0, 'Fixe']]), 'Dynamique : les traits montrent la dispersion réelle de l\'arme')}
        </div>
        <div class="nv-set" data-pane="pad">
          ${set('État', '<div class="nv-padst"></div>')}
          ${set('Sensibilité de la manette', range('padSens', 1, 8, 0.2))}
          ${set('Aide à la visée', seg('assist', [[0, 'Non'], [1, 'Oui']]), 'La visée ralentit sur un ennemi')}
          ${set('Vibrations', seg('vib', [[0, 'Non'], [1, 'Oui']]))}
          <div class="nv-keys nv-span">${PAD_KEYS.map(([k, l]) => `<div class="nv-key"><kbd>${k}</kbd><span>${l}</span></div>`).join('')}</div>
        </div>
        <div class="nv-set" data-pane="snd">
          ${set('Volume général', `<div class="nv-range"><input type="range" data-set="vol" min="0" max="100" step="1"><output></output><button class="nv-mute" data-sfx title="Couper le son (M)" aria-label="Couper le son">${ICONS.speaker}</button></div>`)}
          ${set('Musique', range('music', 0, 100, 1))}
        </div>
      </div>
    </section>
  </main>

  <footer class="nv-mfoot"><span class="kb"><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> naviguer</span><span class="kb"><kbd>Entrée</kbd> choisir</span><span class="kb bk"><kbd>Échap</kbd> retour</span>
    <span class="pd"><kbd>A</kbd> choisir</span><span class="pd bk"><kbd>B</kbd> retour</span><span class="pd"><kbd>Menu</kbd> jouer</span><div class="nv-note" role="status"></div></footer>
  ${profileGate}
  <div class="nv-sb nv-sb-end"><div class="hd"><h2>TABLEAU FINAL</h2><div class="meta"></div><button class="nv-sb-x" data-sfx title="Fermer (Échap)">✕</button></div><div class="tb"></div><div class="nv-sb-leg">É éliminations · A assistances · M morts · TÊTE éliminations à la tête · DÉG dégâts infligés · <span class="obj">OBJ poses + désamorçages</span> · MVP manches MVP</div></div>
</div>`;
}

// h: { act(name) } actions handled by the HUD (play, resume, replay, restart, modes, scores), { reflectPad(), career() } refreshed when their page opens
export function createMenu(ctx, root, h) {
  const el = root.querySelector('.nv-menu'), $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const nav = $$('.nv-nav button'), pages = $$('.nv-page'), rows = $$('.nv-row'), more = $('.nv-more');
  const [imgA, imgB] = $$('.nv-menu-bg img');
  let page = 'home', state = null, settings = {}, mode = 'sd', open = false, front = null, shownMode = '';

  // ---------------------------------------------------------------- pages
  function goto(p) {
    if (p === 'arms' && !ctx.weapon?.loadout?.items) p = 'home';
    page = p; el.dataset.page = p;
    for (const b of nav) { const on = b.dataset.page === p; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); }
    for (const s of pages) s.classList.toggle('on', s.dataset.page === p);
    el.classList.toggle('root', p === 'home' && state !== 'pause');
    if (p === 'opts') h.reflectPad(); else if (p === 'career') h.career();
  }
  const cycle = d => { const list = nav.filter(b => !b.hidden), i = list.findIndex(b => b.dataset.page === page); goto(list[(i + d + list.length) % list.length].dataset.page); };
  let armed = null, armedT = 0; // « Recommencer » asks for a second click: it throws the current game away
  const disarm = () => { if (armed) { armed.textContent = armed.dataset.l; armed.classList.remove('sure'); armed = null; } };
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (b !== armed) disarm(); if (!b) return;
    if (b.parentElement?.classList.contains('nv-nav') || b.dataset.act === 'goto') { goto(b.dataset.page); return; }
    const a = b.dataset.act; if (!a) return;
    if (a === 'more') { open = !open; layoutRows(); if (open) more.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }
    if (a === 'restart' && armed !== b) { armed = b; b.dataset.l = b.textContent; b.textContent = 'Confirmer : recommencer à zéro ?'; b.classList.add('sure'); clearTimeout(armedT); armedT = setTimeout(disarm, 4000); return; }
    disarm(); h.act(a);
  });
  addEventListener('keydown', e => { if (e.code === 'Escape' && state && page !== 'home' && !root.querySelector('.nv-sb-end.on')) goto('home'); });

  // ---------------------------------------------------------------- picture of the mode (cross-fade), home menu only
  function picture() {
    if (state !== 'main' || shownMode === mode) return;
    shownMode = mode;
    const next = front === imgA ? imgB : imgA, want = mode;
    next.src = ASSET(`modes/${mode}.jpg`);
    next.decode().then(() => { if (want !== shownMode) return; next.classList.add('on'); front?.classList.remove('on'); front = next; }, () => { /* the live view of the map stays visible */ });
  }
  function preloadPictures() { for (const m of MODES) new Image().src = ASSET(`modes/${m.id}.jpg`); }

  // ---------------------------------------------------------------- settings of the selected mode
  function layoutRows() {
    const paused = state === 'pause', uses = (r, k) => r.dataset[k].split(' ').includes(mode);
    let adv = 0;
    for (const r of rows) {
      const isAdv = uses(r, 'adv'); if (isAdv && uses(r, 'for')) adv++;
      r.hidden = !uses(r, 'for') || (paused ? r.dataset.live == null : isAdv && !open);
      r.style.order = isAdv ? 2 : 0;
    }
    more.hidden = paused || !adv; more.textContent = open ? 'Moins d\'options' : 'Plus d\'options'; more.setAttribute('aria-expanded', String(open)); more.classList.toggle('open', open);
  }
  function refresh(s = settings) {
    settings = s; mode = state === 'pause' ? ctx.game?.mode ?? s.mode : s.mode;
    const M = MODES.find(m => m.id === mode) || MODES[0];
    for (const b of $('.nv-modes').children) { const on = b.dataset.v === s.mode; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    $('.nv-ph h2').textContent = state === 'pause' ? 'Pendant la partie' : M.name;
    $('.nv-ph p').textContent = state === 'pause' ? 'Ces réglages changent tout de suite.' : M.text(s);
    $('.nv-row .al').textContent = mode === 'zombie' ? 'Alliés avec vous' : 'Bots alliés';
    el.classList.toggle('night', s.night === 'night');
    { // the map chosen here may not be the one loaded: JOUER then loads it first (hud/index.js)
      const m = mapFor(mode, s.map), other = m !== MAP && state !== 'pause';
      $('.nv-play').textContent = other ? 'Charger la carte' : 'Jouer';
      $('.nv-mapnote').textContent = { ruines: 'Petite carte nerveuse : des rues barricadées autour d’une tour d’horloge.', ville: 'Carte moyenne : un centre-ville au coucher du soleil, trois passerelles et une voie rapide où l’on passe dessous.' }[m.id] || '';
    }
    layoutRows(); picture(); weapon();
  }

  // ---------------------------------------------------------------- weapons
  const L = () => ctx.weapon?.loadout;
  const CATS = { rifle: 'Fusils', sniper: 'Précision', smg: 'Pistolets-mitrailleurs', heavy: 'Lourdes' };
  const pic = id => ASSET(`weapons/${id}.webp`);
  const cap = t => t.charAt(0) + t.slice(1).toLowerCase();
  const stats = id => { const d = WEAPONS[id], dmg = id === 'sniper' ? 150 : (d.dmg || 0) * (d.pellets || 1), rpm = Math.round(60 / d.interval); // SR-8: damage by body part, 150 in the chest
    const load = d.reloadTac || (d.shell ? d.shell.start + d.shell.per * d.magSize + d.shell.end : 0);
    return [['Dégâts par tir', d.pellets ? `${d.pellets} × ${d.dmg}` : dmg, Math.min(1, dmg / 150)], ['Cadence', `${rpm} / min`, Math.min(1, rpm / 800)], ['Chargeur', `${d.magSize} coups`, Math.min(1, d.magSize / 60)], ['Rechargement', `${load.toFixed(1).replace('.', ',')} s`, Math.max(0.08, 1 - load / 7)]]; };
  function buildWeapons() {
    const items = L()?.items, has = !!items?.length;
    nav.find(b => b.dataset.page === 'arms').hidden = !has;
    if (!has) return;
    $('.nv-wlist').innerHTML = Object.entries(CATS).map(([c, name]) => { const list = items.filter(d => d.cat === c); return list.length ? `<div class="g"><h3>${name}</h3><div>${list.map(d => `<button data-w="${d.id}"><img alt="" src="${pic(d.id)}"><b>${d.name}</b></button>`).join('')}</div></div>` : ''; }).join('');
    $('.nv-wsec').innerHTML = `<h3>Et toujours un pistolet, en deuxième arme</h3><div>${['ATK', 'DEF'].map(t => { const id = L().pistolFor(t); return `<span><img alt="" src="${pic(id)}"><b>${WEAPONS[id].name}</b><small>${t === 'ATK' ? 'en attaque' : 'en défense'}</small></span>`; }).join('')}</div>`;
  }
  $('.nv-wlist').addEventListener('click', e => { const id = e.target.closest('button')?.dataset.w; if (id) { L().setPrimary(id); weapon(); } });
  function weapon() {
    const has = !!L()?.items, comp = mode === 'comp', gun = mode === 'gun', inf = mode === 'inf', own = !comp && !gun && !inf, d = has && L().items.find(i => i.id === L().primary);
    $('.nv-wpn').hidden = !d || !own || state === 'pause'; $('.nv-shopnote').hidden = own || state === 'pause';
    $('.nv-shopnote').textContent = inf ? 'L\'arme des survivants est tirée au hasard à chaque partie, la même pour tous.' : gun ? 'Les armes sont imposées, dans le même ordre pour tout le monde. Munitions illimitées.' : 'Les armes s\'achètent en jeu, à la boutique (touche B).';
    $('.nv-acts [data-page="arms"]').hidden = !d || !own;
    if (!d) return;
    $('.nv-wpn img').src = pic(d.id); $('.nv-wpn b').textContent = d.name;
    for (const b of $$('.nv-wlist button')) { const on = b.dataset.w === d.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    $('.nv-wview .pic img').src = pic(d.id); $('.nv-wview h2').textContent = d.name; $('.nv-wview .k').textContent = `${cap(d.label)} · ${d.blurb}`;
    $('.nv-wstats').innerHTML = stats(d.id).map(([l, v, k]) => `<div><dt>${l}</dt><dd>${v}</dd><i style="--k:${(k * 100).toFixed(0)}%"></i></div>`).join('');
  }
  ctx.events.on('loadout:change', weapon);
  const pad = () => el.classList.toggle('pad', !!ctx.gamepad?.connected);
  ctx.events.on('gamepad:connected', pad); ctx.events.on('gamepad:disconnected', pad); pad();
  buildWeapons(); goto('home');
  if (typeof requestIdleCallback === 'function') requestIdleCallback(preloadPictures, { timeout: 8000 }); else setTimeout(preloadPictures, 4000);

  return {
    goto, cycle, refresh,
    get page() { return page; },
    // the home menu hides the whole map behind a picture: main.js then stops drawing it at full speed
    get covers() { return state === 'main' && !!front; },
    // state: 'main' | 'pause' | 'end' | null (closed)
    show(s) {
      disarm();
      document.body.classList.toggle('nv-menuopen', !!s);
      state = s; el.classList.remove('main', 'pause', 'end'); el.classList.toggle('on', !!s); if (!s) return;
      el.classList.add(s); el.classList.toggle('running', s === 'main' && !!ctx.game?.started && ctx.game.phase !== 'over');
      nav[0].firstElementChild.textContent = s === 'pause' ? 'Partie' : s === 'end' ? 'Résultat' : 'Jouer';
      goto('home'); refresh();
    },
  };
}
