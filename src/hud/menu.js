// Menus (home, pause, end of match): markup, pages, moving background, choice of the mode, of the map and of the rules. The
// settings themselves (values, saving, applying to the game) stay in hud/index.js, which finds its controls through
// [data-set]. One decision per page, « back » = one step. See docs/decisions/menu.md.
//   JOUER      home (JOUER + what will be played) > fam (kind of game) > mode > map, and home > rules > bots (each bot: hud/botsetup.js)
//   CLASSES    arms > gun (the weapon) > slot (what a slot can hold): hud/classes.js, hud/armory/
//   CARRIÈRE   level and combat statistics of the profile (hud/career.js)
//   RÉGLAGES   image / controls and keys / crosshair / gamepad / sound
import './menu.css';
import { ICONS } from './icons.js';
import { classesPages, createClassesUi } from './classes.js';
import { botsPage } from './botsetup.js';
import { createBackdrop } from './backdrop.js';
import { careerPage, careerChip, profileGate } from './career.js';
import { MAPS, MAP, mapFor } from '../world/maps/index.js';
import { MODE_NAMES } from '../game/modeNames.js';

const ASSET = f => `${import.meta.env?.BASE_URL ?? './'}assets/ui/${f}`;

// order = order of the list. img: public/assets/ui/modes/<id>.jpg (made by scripts/menu/shots.cjs)
export const MODES = [
  { id: 'sd', name: MODE_NAMES.sd, tag: 'Posez la bombe ou empêchez-la. Une vie par manche.',
    text: () => 'Les attaquants posent la bombe sur le site A ou B, les défenseurs les en empêchent ou la désamorcent. Pas de réapparition avant la manche suivante. La première équipe à 4 manches gagne.' },
  { id: 'tdm', name: MODE_NAMES.tdm, tag: 'Éliminez, réapparaissez, recommencez.',
    text: s => `Deux équipes, pas de limite de vies. Une élimination rapporte 100 points, la première équipe à ${fmt(s.tscore)} points gagne.` },
  { id: 'dom', name: MODE_NAMES.dom, tag: 'Prenez les zones A, B et C, et tenez-les.',
    text: s => `Trois zones à prendre en restant dedans. Chaque zone tenue rapporte 1 point par seconde à votre équipe, les éliminations ne rapportent rien. La première équipe à ${fmt(s.dscore)} points gagne.` },
  { id: 'ctf', name: MODE_NAMES.ctf, tag: 'Volez leur drapeau, protégez le vôtre.',
    text: s => `Ramenez le drapeau adverse à votre base pour marquer. ${s.ccaps} capture${s.ccaps > 1 ? 's' : ''} ou le meilleur score après ${s.cmin} min gagnent la manche, en deux manches gagnantes. Chaque mort coûte une vie.` },
  { id: 'esc', name: MODE_NAMES.esc, tag: 'Détruisez leur antenne, protégez la vôtre.',
    text: s => `Chaque équipe a une antenne dans sa base. Tant qu'elle est debout, vous revenez ${s.escBack} s après chaque mort. Détruite, plus personne ne revient. La dernière équipe en vie gagne.` },
  { id: 'ffa', name: MODE_NAMES.ffa, tag: 'Chacun pour soi, le premier au score gagne.',
    text: s => `Chacun pour soi, bots compris. Chaque élimination rapporte 100 points et vous réapparaissez quelques secondes après chaque mort. Le premier joueur à ${fmt(s.fscore)} points gagne.` },
  { id: 'gun', name: MODE_NAMES.gun, tag: 'Chaque élimination vous donne l\'arme suivante.',
    text: () => 'Chacun pour soi, bots compris. Tout le monde commence avec la même arme et chaque élimination donne la suivante. Au couteau, vous ne gagnez pas d\'arme mais votre victime recule d\'une. Sinon, mourir ne fait rien perdre. Le premier à réussir une élimination avec chacune des 12 armes gagne.' },
  { id: 'inf', name: MODE_NAMES.inf, tag: 'Survivez, ou rejoignez-les.',
    text: s => `Tout le monde commence survivant. Après 10 secondes, ${s.infK > 1 ? s.infK + ' joueurs deviennent infectés' : "l'un de vous devient infecté"}, contre ${s.infN} survivant${s.infN > 1 ? 's' : ''}. Chaque mort passe chez les infectés, avec couteau, couteau à lancer et balise. Un seul survivant encore debout après ${s.infMin} min suffit pour gagner.` },
  { id: 'zombie', name: MODE_NAMES.zombie, tag: 'Tenez le plus de vagues possible.',
    text: () => 'Les morts sortent de la mer par vagues de plus en plus dures. Munitions illimitées, et vos alliés tiennent la position avec vous.' },
];
// kinds of game, first page of the choice of the mode. pic: mode whose picture stands for the family
const FAMILIES = [
  { id: 'team', name: 'En équipe', tag: 'Deux camps, un objectif ou un score.', pic: 'dom', modes: ['tdm', 'dom', 'esc', 'sd', 'ctf'] },
  { id: 'solo', name: 'Chacun pour soi', tag: 'Tout le monde est votre ennemi.', pic: 'ffa', modes: ['ffa', 'gun'] },
  { id: 'horde', name: 'Survie', tag: 'Tenez face aux infectés ou aux morts.', pic: 'zombie', modes: ['inf', 'zombie'] },
];
const MAP_TEXT = {
  port: ['Grande carte', 'Un port de pêche, ses ruelles et sa citadelle. Des combats longs, jusqu’à 40 contre 40.'],
  ruines: ['Petite carte', 'Des rues barricadées autour d’une tour d’horloge. Ça se joue vite et de près, jusqu’à 10 contre 10.'],
  ville: ['Carte moyenne', 'Un centre-ville au coucher du soleil, trois passerelles et une voie rapide où l’on passe dessous. Jusqu’à 20 contre 20.'],
  archipel: ['Très grande carte', 'Huit îles autour d’un lagon, des pontons, des bancs de sable et un phare au milieu. Jusqu’à 20 contre 20, ou 8 équipes en Escouade.'],
};
const GONE = { comp: 'Compétitif' }; // removed modes, still in the results of the profiles
export const modeName = id => MODES.find(m => m.id === id)?.name || GONE[id] || '';
const fmt = n => Number(n || 0).toLocaleString('fr-FR');

const seg = (set, opts, cls = '') => `<div class="nv-seg ${cls}" data-set="${set}">${opts.map(([v, l]) => `<button data-v="${v}">${l}</button>`).join('')}</div>`;
const range = (set, min, max, step) => `<div class="nv-range"><input type="range" data-set="${set}" min="${min}" max="${max}" step="${step}"><output></output></div>`;
const TEAMS = 'sd tdm dom ctf';
// one setting of the page « Règles de la partie ». modes: the ones that use it; live: applied at once, so also offered during a game
const row = (modes, label, control, live = false) => `<div class="nv-row" data-for="${modes}"${live ? ' data-live' : ''}><label>${label}</label>${control}</div>`;
// a choice made with pictures: the strip under the mouse (or the focus) opens and shows its text
const strip = (attrs, img, name, tag, text) => `<button ${attrs}><img alt="" loading="lazy" src="${img}"><span class="tx"><b>${name}</b><small>${tag}</small>${text ? `<span class="more"><span>${text}</span></span>` : ''}</span></button>`;
const link = (page, label, cls) => `<button data-act="goto" data-page="${page}" class="${cls}"><small>${label}</small><b></b></button>`;
const back = '<button class="nv-bk" data-act="back">Retour</button>';
const set = (label, control, hint = '') => `<label>${label}${hint ? `<small>${hint}</small>` : ''}</label>${control}`;

const PAD_KEYS = [
  ['Stick G', 'Se déplacer (incliner peu = marcher)'], ['Stick D', 'Regarder'], ['RT', 'Tirer'], ['LT', 'Viser'], ['A', 'Sauter'], ['B', 'S\'accroupir'],
  ['X', 'Recharger'], ['Y', 'Poser / désamorcer (maintenir)'], ['LB / RB', 'Équipement tactique (maintenir)'], ['R3', 'Coup de couteau · maintenir : équipement létal'], ['← / →', 'Arme principale / pistolet'],
  ['↑', 'Dézoomer la carte · maintenir : changer de classe'], ['↓', 'Récompense de série prête · sinon, ou maintenu : lampe (nuit)'], ['Vue', 'Scores'], ['L3', 'En courant : sprint · mort : avance rapide'], ['Menu', 'Pause'],
];

export function menuMarkup() {
  return `
<div class="nv-menu" data-page="home">
  <div class="nv-menu-bg"></div>
  <header class="nv-mtop">
    <div class="nv-logo">${ICONS.emblem}<span>OPÉRATION <b>NOVA</b></span></div>
    <div class="nv-live"><b>Changer de classe</b><span></span><button data-act="game">Retour au jeu <kbd></kbd></button></div>
    <kbd class="nv-pk">LB</kbd>
    <nav class="nv-nav">
      <button data-page="home" class="on"><span>Jouer</span></button>
      <button data-page="arms">Classes</button>
      <button data-page="career">Carrière</button>
      <button data-page="opts">Réglages</button>
    </nav>
    <kbd class="nv-pk">RB</kbd>
    ${careerChip}
    <button class="nv-mute nv-menu-mute" data-sfx title="Couper le son (M)" aria-label="Couper le son">${ICONS.speaker}</button>
  </header>

  <main class="nv-mbody">
    <section class="nv-page nv-home" data-page="home">
      <div class="nv-lobby">
        <h1 class="nv-lm"></h1>
        <p class="nv-lp"></p>
        <button class="nv-play" data-act="play">Jouer</button>
        <button class="nv-back" data-act="resume">Reprendre la partie en cours</button>
        <div class="nv-links">
          ${link('fam', 'Mode de jeu', 'lk-mode')}
          ${link('map', 'Carte', 'lk-map')}
          ${link('rules', 'Règles de la partie', 'lk-rules')}
          ${link('arms', 'Votre classe', 'lk-arms')}
          <button class="nv-watch" data-act="watch"><small>Regarder les bots jouer</small></button>
        </div>
      </div>
      <div class="nv-pause">
        <h1>Pause</h1>
        <div class="nv-pinfo"></div>
        <div class="nv-acts">
          <button class="go" data-act="resume">Reprendre</button>
          <button data-act="goto" data-page="arms">Changer de classe</button>
          <button data-act="goto" data-page="rules">Difficulté et météo</button>
          <button data-act="goto" data-page="opts" data-to="keys">Commandes</button>
          <button data-act="goto" data-page="opts" data-to="gfx">Réglages</button>
          <button data-act="restart">Recommencer la partie</button>
          <button data-act="modes">Quitter vers l'accueil</button>
        </div>
      </div>
      <div class="nv-end">
        <div class="nv-result"><h1 class="r"></h1><div class="fs nv-num"><span class="u">0</span><span class="sep">—</span><span class="t">0</span></div><div class="note"></div></div>
        <div class="nv-statgrid"></div>
        <div class="nv-xpwon" hidden></div>
        <div class="nv-acts">
          <button class="go" data-act="replay">Rejouer</button>
          <button data-act="scores" data-sfx>Tableau des scores</button>
          <button data-act="modes">Retour à l'accueil</button>
        </div>
      </div>
    </section>

    <section class="nv-page nv-pick" data-page="fam">
      <div class="nv-hd">${back}<h2>Mode de jeu</h2></div>
      <div class="nv-strips nv-fams">${FAMILIES.map(f => strip(`data-fam="${f.id}"`, ASSET(`modes/${f.pic}.jpg`), f.name, f.tag, f.modes.map(modeName).join(', '))).join('')}</div>
    </section>

    <section class="nv-page nv-pick" data-page="mode">
      <div class="nv-hd">${back}<h2></h2></div>
      <div class="nv-modes" data-set="mode">${FAMILIES.map(f => `<div class="nv-strips" data-fam="${f.id}">${f.modes.map(id => MODES.find(m => m.id === id)).map(m => strip(`data-v="${m.id}"`, ASSET(`modes/${m.id}.jpg`), m.name, m.tag, ' ')).join('')}</div>`).join('')}</div>
    </section>

    <section class="nv-page nv-pick" data-page="map">
      <div class="nv-hd">${back}<h2>Carte</h2><p></p></div>
      <div class="nv-strips" data-set="map">${MAPS.map(m => strip(`data-v="${m.id}"`, ASSET(`maps/${m.id}.jpg`), m.name, MAP_TEXT[m.id]?.[0] || '', MAP_TEXT[m.id]?.[1] || '')).join('')}</div>
    </section>

    <section class="nv-page nv-rules" data-page="rules">
      <div class="nv-hd">${back}<h2>Règles de la partie</h2><p></p></div>
      <div class="nv-tabs"><button data-rules="game">Partie</button><button data-rules="mood">Ambiance</button><button data-rules="adv">Avancé</button></div>
      <div class="nv-rows">
        <div data-group="game">
          ${row(TEAMS, 'Taille des équipes', seg('preset', [5, 6, 8, 10, 12, 16, 20, 40].map(n => [n, `${n} c ${n}`])) + '<div class="nv-perfwarn"></div>')}
          ${row('tdm', 'Score à atteindre', seg('tscore', [[3000, '3 000'], [5000, '5 000'], [7500, '7 500'], [10000, '10 000']]))}
          ${row('dom', 'Score à atteindre', seg('dscore', [[250, '250'], [500, '500'], [750, '750'], [1000, '1 000']]))}
          ${row('esc', 'Nombre d\'équipes', seg('escT', [[2, '2'], [4, '4'], [8, '8']]))}
          ${row('esc', 'Taille des équipes', range('escN', 4, 10, 1))}
          ${row('esc', 'Retour en jeu après', range('escBack', 8, 20, 1))}
          ${row('ctf', 'Captures pour gagner', range('ccaps', 1, 7, 1))}
          ${row('ffa gun', 'Adversaires', range('fbots', 1, 39, 1))}
          ${row('inf', 'Survivants au départ', range('infN', 1, 39, 1))}
          ${row('inf', 'Infectés au départ', range('infK', 1, 10, 1))}
          ${row('inf', 'Tenir pendant', range('infMin', 1, 20, 1))}
          ${row('ffa', 'Score à atteindre', seg('fscore', [[1000, '1 000'], [2000, '2 000'], [3000, '3 000'], [5000, '5 000']]))}
          ${row('zombie', 'La difficulté monte par', seg('zprog', [['count', 'Nombre'], ['speed', 'Vitesse'], ['both', 'Les deux']]))}
          ${row(TEAMS + ' esc ffa gun inf', 'Niveau des ennemis', seg('skill', [['easy', 'Recrue'], ['normal', 'Normal'], ['veteran', 'Vétéran'], ['adv', 'Avancé']]) + '<div class="nv-botsum"></div>', true)}
          ${row(TEAMS + ' zombie', '<span class="al">Bots alliés</span>', range('allies', 0, 39, 1))}
        </div>
        <div data-group="mood">
          ${row(TEAMS + ' esc ffa gun inf zombie', 'Moment', seg('night', [['day', 'Jour'], ['night', 'Nuit']]), true)}
          ${row(TEAMS + ' esc ffa gun inf zombie', 'Météo', seg('weather', [['clear', 'Dégagé'], ['rain', 'Pluie'], ['storm', 'Orage'], ['fog', 'Brouillard'], ['random', 'Au hasard']]), true)}
        </div>
        <div data-group="adv">
          ${row(TEAMS, 'Bots adverses', range('enemies', 1, 40, 1))}
          ${row(TEAMS + ' esc', 'Camp de départ', seg('side', [['ATK', 'Attaque'], ['DEF', 'Défense'], ['RND', 'Au hasard']]))}
          ${row('sd', 'Durée d\'une manche', range('rtime', 45, 300, 15))}
          ${row('sd', 'Minuterie de la bombe', range('btime', 20, 90, 5))}
          ${row('ctf', 'Durée d\'une manche', range('cmin', 3, 20, 1))}
          ${row('ctf', 'Attente en plus à chaque mort', range('cstep', 0, 12, 1))}
          ${row('ctf', 'Vies par manche', range('clives', 0, 15, 1))}
        </div>
      </div>
    </section>

    ${botsPage}

    ${classesPages}

    ${careerPage}

    <section class="nv-page nv-opts" data-page="opts">
      <div class="nv-tabs"><button data-tab="gfx" class="on">Image</button><button data-tab="touch">Tactile</button><button data-tab="keys">Commandes</button><button data-tab="xh">Réticule</button><button data-tab="pad">Manette</button><button data-tab="snd">Son</button></div>
      <div class="nv-panes">
        <div class="nv-set" data-pane="gfx">
          ${set('Qualité graphique', seg('quality', [['low', 'Basse'], ['medium', 'Moyenne'], ['high', 'Haute']]), 'Basse : ombres fixes, sans halo lumineux. Moyenne : sans occlusion ambiante. Haute : tout')}
          ${set('Résolution de rendu', range('rscale', 50, 100, 5), 'En dessous de 100 %, l\'image est agrandie : plus fluide sur un PC portable')}
          ${set('Champ de vision', range('fov', 60, 100, 1))}
          ${set('Compteur d\'images par seconde', seg('fps', [[0, 'Masqué'], [1, 'Affiché']]), 'Aussi avec F3 en jeu')}
        </div>
        <div class="nv-set" data-pane="touch">
          ${set('Disposition des commandes', '<button class="nv-tlay" data-sfx>Modifier</button>', 'Déplacer le joystick et les boutons, changer leur taille et leur opacité')}
          ${set('Joystick', seg('stickMode', [[0, 'Suit le pouce'], [1, 'Fixe']]), 'Suit le pouce : il vient là où vous posez le doigt')}
        </div>
        <div class="nv-keysp" data-pane="keys">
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
          ${set('Voix', range('voice', 0, 100, 1), 'Annonceur et soldats, en anglais')}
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

// h: { act(name) } actions handled by the HUD (play, resume, replay, restart, modes, scores), { reflectPad(), career() } refreshed
// when their page opens, { bots() } the page of the bots one by one, { moved() } after every change of page (the focus of the gamepad follows)
export function createMenu(ctx, root, h) {
  const el = root.querySelector('.nv-menu'), $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const nav = $$('.nv-nav button'), pages = $$('.nv-page'), rows = $$('.nv-row');
  const ROOT = { fam: 'home', mode: 'home', map: 'home', rules: 'home', bots: 'home', gun: 'arms', slot: 'arms' }; // tab of the top bar a page belongs to
  let page = 'home', trail = [], state = null, settings = {}, mode = 'sd', fam = 'team', group = 'game';
  const backdrop = createBackdrop($('.nv-menu-bg'), ASSET);
  const paused = () => state === 'pause';

  // ---------------------------------------------------------------- pages. trail: the pages « back » goes through
  function show(p, dir) {
    page = p; el.dataset.page = p; el.dataset.dir = dir;
    const top = ROOT[p] || p;
    for (const b of nav) { const on = b.dataset.page === top; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); }
    for (const s of pages) { const on = s.dataset.page === p; s.classList.toggle('on', on); if (on) s.scrollTop = 0; }
    el.classList.toggle('root', p === 'home' && !paused());
    if (p === 'opts') h.reflectPad(); else if (p === 'career') h.career(); else if (p === 'rules') layoutRows(); else if (p === 'bots') h.bots()?.render(); else if (classes?.pages.includes(p)) classes.open(p);
    h.moved?.();
  }
  function goto(p, to) {
    if (ROOT[p] === 'arms' || p === 'arms') { if (!classes) p = 'home'; }
    if (p === 'mode') { fam = to || fam; for (const s of $$('.nv-modes .nv-strips')) s.hidden = s.dataset.fam !== fam; $('[data-page="mode"] h2').textContent = FAMILIES.find(f => f.id === fam).name; }
    if (p === 'opts' && to) $(`.nv-tabs [data-tab="${to}"]`)?.click();
    if (p === page) return;
    const sub = ROOT[p] && p !== 'home'; // a page of the top bar starts a new trail
    trail = sub ? [...trail, page] : p === 'home' ? [] : ['home'];
    show(p, 'fwd');
  }
  const home = () => { trail = []; show('home', 'back'); };
  function back() { if (page === 'home' || (state === 'live' && page === 'arms')) return false; show(trail.pop() || 'home', 'back'); if (page === 'home') trail = []; return true; }
  const cycle = d => { if (state === 'live') return; const list = nav.filter(b => !b.hidden), top = ROOT[page] || page, i = list.findIndex(b => b.dataset.page === top); goto(list[(i + d + list.length) % list.length].dataset.page); };

  let armed = null, armedT = 0; // « Recommencer » asks for a second click: it throws the current game away
  const disarm = () => { if (armed) { armed.textContent = armed.dataset.l; armed.classList.remove('sure'); armed = null; } };
  // the settings listen on their own boxes (hud/index.js), so they are already saved when a click gets here
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (b !== armed) disarm(); if (!b) return;
    if (b.parentElement?.classList.contains('nv-nav') || b.dataset.act === 'goto') { goto(b.dataset.page, b.dataset.to); return; }
    if (b.closest('.nv-fams')) { goto('mode', b.dataset.fam); return; }
    if (b.closest('.nv-modes')) { if (mapsOf(mode).length > 1) goto('map'); else home(); return; }
    if (b.parentElement?.dataset.set === 'map') { home(); return; }
    if (b.dataset.v === 'adv') { goto('bots'); return; }
    if (b.dataset.rules) { group = b.dataset.rules; layoutRows(); return; }
    const a = b.dataset.act; if (!a) return;
    if (a === 'back') { back(); return; }
    if (a === 'restart' && armed !== b) { armed = b; b.dataset.l = b.textContent; b.textContent = 'Confirmer : recommencer à zéro ?'; b.classList.add('sure'); clearTimeout(armedT); armedT = setTimeout(disarm, 4000); return; }
    disarm(); h.act(a);
  });
  addEventListener('keydown', e => { if (e.code === 'Escape' && state && !e.defaultPrevented && !root.querySelector('.nv-sb-end.on, .nv-gate.on') && !back() && state === 'live') h.act('game'); });

  // ---------------------------------------------------------------- what will be played
  const mapsOf = m => MAPS.filter(x => !x.modes || x.modes.includes(m));
  const label = (set, v) => $(`[data-set="${set}"] [data-v="${v}"]`)?.textContent || '';
  // Escouade: the number of teams only where the map has room for more than two, and then no side to choose
  const fits = r => { const many = mode === 'esc' && mapFor('esc', settings.map).squads, has = k => r.querySelector(`[data-set="${k}"]`); return !(mode === 'esc' && ((has('escT') && !many) || (has('side') && many && +settings.escT > 2))); };
  function layoutRows() {
    const live = paused(), uses = r => r.dataset.for.split(' ').includes(mode) && fits(r) && (!live || r.dataset.live != null), count = {};
    for (const r of rows) { r.hidden = !uses(r); if (!r.hidden) { const g = r.parentElement.dataset.group; count[g] = (count[g] || 0) + 1; } }
    if (!count[group]) group = 'game';
    for (const b of $$('[data-rules]')) { b.hidden = !count[b.dataset.rules]; const on = b.dataset.rules === group; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    for (const g of $$('[data-group]')) g.hidden = !live && g.dataset.group !== group;
    $('.nv-rules').classList.toggle('live', live);
    $('.nv-rules h2').textContent = live ? 'Difficulté et météo' : 'Règles de la partie'; $('.nv-rules .nv-hd p').textContent = live ? 'Appliqué tout de suite.' : modeName(mode);
  }
  function summary(s) { // « 10 contre 10, Normal », then the mood only when it is not the plain one
    const T = mapFor(s.mode, s.map).teams, sz = (T && s[T.key]) || s, out = [];
    if (s.mode === 'zombie') out.push(`${s.zallies} allié${s.zallies > 1 ? 's' : ''}`);
    else if (s.mode === 'ffa' || s.mode === 'gun') out.push(`${sz.fbots} adversaire${sz.fbots > 1 ? 's' : ''}`);
    else if (s.mode === 'inf') out.push(`${s.infN} survivant${s.infN > 1 ? 's' : ''}`);
    else if (s.mode === 'esc') { const T = mapFor('esc', s.map).squads ? +s.escT : 2, n = Math.min({ 2: 10, 4: 8, 8: 4 }[T], s.escN); out.push(T > 2 ? `${T} équipes de ${n}` : `${n} contre ${n}`); }
    else out.push(`${sz.allies + 1} contre ${sz.enemies}`);
    if (s.mode !== 'zombie') out.push(s.bots.on ? 'bots réglés un par un' : label('skill', s.skill).toLowerCase());
    if (s.night === 'night') out.push('nuit'); if (s.weather !== 'clear') out.push(s.weather === 'random' ? 'météo au hasard' : label('weather', s.weather).toLowerCase());
    return out.join(', ');
  }
  function refresh(s = settings) {
    settings = s; mode = paused() ? ctx.game?.mode ?? s.mode : s.mode;
    const M = MODES.find(m => m.id === s.mode) || MODES[0], maps = mapsOf(M.id), m = mapFor(M.id, s.map), other = m !== MAP; // the map chosen may not be the one loaded: JOUER then loads it first (hud/index.js)
    for (const b of $$('.nv-modes button')) { const on = b.dataset.v === M.id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.querySelector('.more span').textContent = MODES.find(x => x.id === b.dataset.v).text(s); }
    for (const b of $('.nv-fams').children) b.classList.toggle('on', FAMILIES.find(f => f.id === b.dataset.fam).modes.includes(M.id));
    for (const b of $('[data-set="map"]').children) b.hidden = !maps.some(x => x.id === b.dataset.v);
    $('[data-page="map"] .nv-hd p').textContent = M.name;
    $('.nv-lm').textContent = M.name; $('.nv-lp').textContent = M.tag;
    $('.lk-mode b').textContent = M.name; $('.lk-map b').textContent = m.name; $('.lk-map').disabled = maps.length < 2; $('.lk-rules b').textContent = summary(s);
    $('.nv-play').textContent = other ? 'Charger la carte' : 'Jouer'; $('.nv-watch').hidden = other;
    $('.nv-row .al').textContent = mode === 'zombie' ? 'Alliés avec vous' : 'Bots alliés';
    backdrop.set(maps.length > 1 ? `maps/${m.id}` : `modes/${M.id}`, s); // a mode with its own map has its own picture
    { const B = h.bots(), t = s.bots.on && B?.summary(); $('.nv-botsum').textContent = t ? `Bots réglés un par un : ${t}.` : ''; if (page === 'bots') B?.render(); }
    layoutRows(); weapon();
  }

  // ---------------------------------------------------------------- classes (hud/classes.js)
  const classes = ctx.weapon?.loadout?.items ? createClassesUi(ctx, el, { goto, back }) : null;
  nav.find(b => b.dataset.page === 'arms').hidden = !classes;
  function weapon() {
    const own = mode !== 'gun' && mode !== 'inf', b = $('.lk-arms');
    b.disabled = !classes || !own; b.querySelector('b').textContent = !own ? (mode === 'inf' ? 'Arme tirée au hasard' : 'Armes imposées') : classes ? classes.name() : '';
    $('.nv-acts [data-page="arms"]').hidden = !classes || !own || !!ctx.spectator?.on;
  }
  ctx.events.on('loadout:change', weapon);
  const pad = () => el.classList.toggle('pad', !!ctx.gamepad?.connected);
  ctx.events.on('gamepad:connected', pad); ctx.events.on('gamepad:disconnected', pad); pad();
  home();

  return {
    goto, back, cycle, refresh,
    get page() { return page; },
    // the home menu hides the whole map behind a picture: main.js then stops drawing it at full speed
    get covers() { return state === 'main' && backdrop.ready; },
    // state: 'main' | 'pause' | 'end' | 'live' (only the classes, over the match: classmenu.js) | null (closed)
    show(s) {
      disarm();
      document.body.classList.toggle('nv-menuopen', !!s); document.body.classList.toggle('nv-menulive', s === 'live');
      state = s; el.classList.remove('main', 'pause', 'end', 'live'); el.classList.toggle('on', !!s); backdrop.run(s === 'main'); if (!s) return;
      el.classList.add(s); el.classList.toggle('running', s === 'main' && !!ctx.game?.started && ctx.game.phase !== 'over');
      nav[0].firstElementChild.textContent = s === 'pause' ? 'Partie' : s === 'end' ? 'Résultat' : 'Jouer';
      home(); refresh();
      if (s === 'live') { trail = []; show('arms', 'fwd'); $('.nv-live kbd').textContent = ctx.input.binds?.label('KeyP') ?? ''; $('.nv-live span').textContent = ctx.game.phase === 'freeze' && ctx.player.alive ? 'La classe choisie s\'applique tout de suite.' : `La partie continue. La classe choisie arrive à votre prochaine ${ctx.game.mode === 'sd' ? 'manche' : 'vie'}.`; }
    },
  };
}
