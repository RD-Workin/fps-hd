// HUD — Opération Nova. DOM overlay in #hud: menus (main/pause/end), crosshair, hitmarkers, damage arcs,
// killfeed, score/clock, ammo/health, bomb, plant/defuse, banners, scoreboard, minimap, sound control.
// Reads ctx state each frame (writes the DOM only on change) and listens to bus events. See docs/decisions/hud.md.
import './hud.css';
import { ICONS } from './icons.js';
import { iconFor } from './weaponicons.js';
import { ITEM_ICONS } from '../gear/items.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { createMinimap } from './minimap.js';
import { createBigMap } from './bigmap.js';
import { createKillcam } from './killcam.js';
import { createSpecView } from './specview.js';
import { createClassMenu } from './classmenu.js';
import { createBotSetup } from './botsetup.js';
import { createLobbyUi } from './lobby.js';
import { createPadNav } from './padnav.js';
import { createZonesHud } from './zones.js';
import { createEscHud } from './escouade.js';
import { createGunHud, gunName } from './gungame.js';
import { createStreaksHud } from './streaks.js';
import { REWARD } from '../game/streakInfo.js';
import { createNukeHud } from './nuke.js';
import { createSpectate } from './spectate.js';
import { cardArt } from './cards/index.js';
import { cardFor } from '../career/cards.js';
import { createFastForward } from './fastforward.js';
import { squadColor, squadOf } from '../core/teams.js';
import { createBadges } from './badge.js';
import { createCareerUi } from './career.js';
import { createPerksHud } from './perks.js';
import { createMenu, menuMarkup, modeName, MODES } from './menu.js';
import { PHONE } from '../core/device.js';
import { LS_HUD as LS_KEY, MAP, MAPS, FORCED, PLAYING, RESUME, mapFor, loadMap, leaveMap, currentId } from '../world/maps/index.js';

const WX_LABEL = { rain: 'PLUIE', storm: 'ORAGE', fog: 'BROUILLARD' };
const WX_RANDOM = ['clear', 'clear', 'rain', 'storm', 'fog'];
const ROUND_STREAK = ['', '', 'DOUBLE ÉLIMINATION', 'TRIPLE ÉLIMINATION', 'QUADRUPLE ÉLIMINATION', 'AS — ÉQUIPE RASÉE'];
const ARC_N = 4;
const ARC_R = 150, ARC_SPAN = 0.42; // px, radians (half-span)

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = t => { t = Math.max(0, Math.ceil(t || 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };
const dec = v => (+v).toFixed(1).replace('.', ',');
const load = () => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch { return {}; } };
const save = o => { try { localStorage.setItem(LS_KEY, JSON.stringify(o)); } catch { /* private mode */ } };

function arcPath() {
  const c = 170, a0 = -Math.PI / 2 - ARC_SPAN, a1 = -Math.PI / 2 + ARC_SPAN;
  const p = (a, r) => `${(c + Math.cos(a) * r).toFixed(1)} ${(c + Math.sin(a) * r).toFixed(1)}`;
  return `<path d="M${p(a0, ARC_R)} A${ARC_R} ${ARC_R} 0 0 1 ${p(a1, ARC_R)} L${p(a1, ARC_R - 14)} A${ARC_R - 14} ${ARC_R - 14} 0 0 0 ${p(a0, ARC_R - 14)}Z" fill="url(#nvdg)"/>` +
    `<path d="M${p(-Math.PI / 2, ARC_R + 12)} l-9 12 h18z" fill="#ff3b4a"/>`;
}

// menu COMMANDES: keys that cannot be changed, and the groups of the ones that can (canonical codes of core/keybinds.js,
// anything not listed goes to the last group)
const FIXED_KEYS = [['Clic gauche', 'Tirer'], ['Clic droit', 'Viser · grenade en main : lancer court'], ['1 / 2 / molette', 'Arme principale / pistolet'], ['Bouton latéral souris', 'Coup de couteau'], ['M', 'Couper le son'], ['Échap', 'Pause']];
const KEY_GROUPS = [['Déplacement', ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'KeyZ', 'KeyC', 'Space']], ['Combat', ['KeyR', 'KeyE', 'IntlBackslash', 'KeyV', 'KeyG', 'KeyT', 'KeyX', 'KeyH']], ['Équipement et affichage', []]];
const XH_COLORS = { white: '#ffffff', green: '#4dff7c', cyan: '#4fe3ff', yellow: '#ffe14d', pink: '#ff5cc8' };

function markup() {
  const arcs = Array.from({ length: ARC_N }, () =>
    `<svg class="nv-arc" viewBox="0 0 340 340"><defs><radialGradient id="nvdg" cx="170" cy="170" r="${ARC_R}" gradientUnits="userSpaceOnUse">` +
    `<stop offset=".88" stop-color="#ff2a3a" stop-opacity=".25"/><stop offset="1" stop-color="#ff4050" stop-opacity=".95"/></radialGradient></defs>${arcPath()}</svg>`).join('');
  return `
<div class="nv-game">
  <div class="nv-vignette"></div><div class="nv-flash"></div><div class="nv-dead-tint"></div>
  <div class="nv-tags"></div>
  <div class="nv-dmg nv-alive-only">${arcs}</div>
  <div class="nv-center nv-alive-only">
    <div class="nv-xh"><i class="v"></i><i class="v"></i><i class="h"></i><i class="h"></i><i class="dot"></i></div>
    <div class="nv-hm"><i></i><i></i><i></i><i></i><span class="sk">${ICONS.skull}</span></div>
    <svg class="nv-reload" viewBox="0 0 60 60"><circle class="bg" cx="30" cy="30" r="26"/><circle class="fg" cx="30" cy="30" r="26" transform="rotate(-90 30 30)"/></svg>
  </div>
  <div class="nv-prompt nv-alive-only"></div>
  <div class="nv-kills"></div>
  <div class="nv-points"></div>
  <div class="nv-top nv-shadow">
    <div class="nv-tm us"><div class="row"><span class="side">ALLIÉS</span><div class="nv-wins"></div><span class="sc nv-num">0</span></div><div class="nv-alive"></div></div>
    <div class="nv-clock"><span class="rd">MANCHE 1</span><span class="tm nv-num">1:45</span><span class="bt nv-num">${ICONS.bomb}<span>40.0</span></span><span class="ph"></span></div>
    <div class="nv-tm them"><div class="row"><span class="side">ENNEMIS</span><div class="nv-wins"></div><span class="sc nv-num">0</span></div><div class="nv-alive"></div></div>
  </div>
  <div class="nv-zmarks"></div>
  <div class="nv-zones nv-shadow"></div>
  <div class="nv-flags nv-shadow"><div class="f us"></div><div class="f them"></div></div>
  <div class="nv-kf nv-shadow"></div>
  <div class="nv-toasts"></div>
  <div class="nv-earn" role="status"></div>
  <div class="nv-banner"><div class="band"><div class="k"></div><div class="t"></div><div class="s"></div></div></div>
  <div class="nv-freeze nv-shadow"><div class="l">DÉBUT DE LA MANCHE DANS</div><div class="n nv-num">4</div></div>
  <div class="nv-mm"><div class="nv-mm-wrap"><canvas></canvas><div class="nv-mm-n"><span>N</span></div></div><div class="nv-mm-zone nv-shadow"></div></div>
  <div class="nv-bombpill nv-alive-only">${ICONS.bomb}<span class="lb">BOMBE</span></div>
  <div class="nv-lamp nv-alive-only nv-shadow"><i></i><span class="l">LAMPE</span><kbd>F</kbd></div>
  <div class="nv-hp nv-alive-only nv-shadow"><div class="num nv-num">${ICONS.cross}<span>100</span></div>
    <div class="lbl"><span>SANTÉ</span><span class="st"></span></div><div class="bar"><i class="ghost"></i><i class="fill"></i><i class="ticks"></i></div><div class="stam"><i></i></div></div>
  <div class="nv-sound">${ICONS.speaker}</div>
  <div class="nv-am nv-alive-only nv-shadow"><div class="top"><span class="wi">${iconFor('rifle', 'sm')}</span><span class="wn">NV-4</span></div>
    <div class="main"><span class="mag nv-num">30</span><span class="res nv-num"><small>/</small><span>90</span></span></div><div class="nv-pips"></div></div>
  <div class="nv-use nv-alive-only nv-shadow"><div class="lab"></div><div class="bar"><i></i></div><div class="pct">0 %</div></div>
  <div class="nv-death nv-shadow"><div class="band"><div class="k">VOUS ÊTES MORT</div><div class="t"></div><div class="r"></div><div class="h"></div></div><div class="cd"></div></div>
  <div class="nv-sb"><div class="hd"><h2>TABLEAU DES SCORES</h2><div class="meta"></div></div><div class="tb"></div></div>
</div>
${menuMarkup()}`;
}

export function createHud(ctx) {
  const root = document.getElementById('hud');
  if (!document.querySelector('link[data-nv-fonts]')) {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.dataset.nvFonts = '1';
    l.href = 'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700;800&family=Barlow:wght@400;500&family=Rajdhani:wght@600;700&display=swap';
    document.head.appendChild(l);
  }
  root.className = 'nv-hud is-mainmenu';
  root.innerHTML = markup();
  const $ = s => root.querySelector(s), $$ = s => [...root.querySelectorAll(s)];
  const ev = ctx.events, input = ctx.input;
  const E = {
    vignette: $('.nv-vignette'), flash: $('.nv-flash'), xh: $('.nv-center .nv-xh'), xhL: $$('.nv-center .nv-xh i'), hm: $('.nv-hm'),
    reload: $('.nv-reload'), reloadFg: $('.nv-reload .fg'), prompt: $('.nv-prompt'), kills: $('.nv-kills'), points: $('.nv-points'),
    arcs: $$('.nv-arc'), us: $('.nv-tm.us'), them: $('.nv-tm.them'), clock: $('.nv-clock'), rd: $('.nv-clock .rd'), tm: $('.nv-clock .tm'),
    bt: $('.nv-clock .bt span'), ph: $('.nv-clock .ph'), kf: $('.nv-kf'), toasts: $('.nv-toasts'), banner: $('.nv-banner'),
    freeze: $('.nv-freeze'), freezeN: $('.nv-freeze .n'), bombpill: $('.nv-bombpill'), hp: $('.nv-hp'), hpNum: $('.nv-hp .num span'),
    hpSt: $('.nv-hp .st'), stam: $('.nv-hp .stam'), stamFill: $('.nv-hp .stam i'), lampK: $('.nv-lamp kbd'),
    aimT: $('[data-set="aimT"]'), crouchT: $('[data-set="crouchT"]'), adsSens: $('[data-set="adsSens"]'), binds: $('.nv-binds'), bindReset: $('.nv-bind-reset'),
    xhColor: $('[data-set="xhColor"]'), xhLen: $('[data-set="xhLen"]'), xhThick: $('[data-set="xhThick"]'), xhDot: $('[data-set="xhDot"]'), xhDyn: $('[data-set="xhDyn"]'), xhPrev: $('.nv-xhp .nv-xh'), hpFill: $('.nv-hp .fill'), hpGhost: $('.nv-hp .ghost'), sound: $('.nv-sound'), am: $('.nv-am'),
    wn: $('.nv-am .wn'), wi: $('.nv-am .wi'), mag: $('.nv-am .mag'), res: $('.nv-am .res span'), pips: $('.nv-pips'), use: $('.nv-use'), useLab: $('.nv-use .lab'),
    useBar: $('.nv-use .bar'), useFill: $('.nv-use .bar i'), usePct: $('.nv-use .pct'), deathT: $('.nv-death .t'), deathH: $('.nv-death .h'), deathCd: $('.nv-death .cd'),
    sb: $('.nv-sb'), sbMeta: $('.nv-sb .meta'), sbTb: $('.nv-sb .tb'), menu: $('.nv-menu'), note: $('.nv-note'), pinfo: $('.nv-pinfo'),
    sbEnd: $('.nv-sb-end'), sbEndMeta: $('.nv-sb-end .meta'), sbEndTb: $('.nv-sb-end .tb'),
    result: $('.nv-result'), statgrid: $('.nv-statgrid'),
    mutes: $$('.nv-mute'), sens: $('[data-set="sens"]'), vol: $('[data-set="vol"]'), quality: $('[data-set="quality"]'), fps: $('[data-set="fps"]'), side: $('[data-set="side"]'), skill: $('[data-set="skill"]'), night: $('[data-set="night"]'), lamp: $('.nv-lamp'), allies: $('[data-set="allies"]'), enemies: $('[data-set="enemies"]'), perfwarn: $('.nv-perfwarn'), preset: $('[data-set="preset"]'), rtime: $('[data-set="rtime"]'), btime: $('[data-set="btime"]'),
    watch: $('[data-set="watch"]'), tscore: $('[data-set="tscore"]'), dscore: $('[data-set="dscore"]'), escN: $('[data-set="escN"]'), escT: $('[data-set="escT"]'), escBack: $('[data-set="escBack"]'), zprog: $('[data-set="zprog"]'), ccaps: $('[data-set="ccaps"]'), cmin: $('[data-set="cmin"]'), cstep: $('[data-set="cstep"]'), clives: $('[data-set="clives"]'), fbots: $('[data-set="fbots"]'), infN: $('[data-set="infN"]'), infK: $('[data-set="infK"]'), infMin: $('[data-set="infMin"]'), fscore: $('[data-set="fscore"]'),
    flags: $('.nv-flags'), flagUs: $('.nv-flags .us'), flagThem: $('.nv-flags .them'), deathK: $('.nv-death .k'), deathR: $('.nv-death .r'),
    weather: $('[data-set="weather"]'), rscale: $('[data-set="rscale"]'), fov: $('[data-set="fov"]'), invY: $('[data-set="invY"]'), padSens: $('[data-set="padSens"]'),
    assist: $('[data-set="assist"]'), vib: $('[data-set="vib"]'), music: $('[data-set="music"]'), voice: $('[data-set="voice"]'), opts: $('.nv-opts'), padSt: $('.nv-padst'),
    bombLb: $('.nv-bombpill .lb'), legObj: $('.nv-sb-leg .obj'),
  };
  const RC = 2 * Math.PI * 26;
  E.reloadFg.style.strokeDasharray = RC;

  // ---------------------------------------------------------------- write-on-change helpers
  const cache = new WeakMap();
  const memo = (el, k, v) => { let m = cache.get(el); if (!m) cache.set(el, m = {}); if (m[k] === v) return false; m[k] = v; return true; };
  const text = (el, v) => { if (memo(el, 't', v)) el.textContent = v; };
  const html = (el, v) => { if (memo(el, 'h', v)) el.innerHTML = v; };
  const cls = (el, c, on) => { if (memo(el, 'c:' + c, !!on)) el.classList.toggle(c, !!on); };
  const tf = (el, v) => { if (memo(el, 'tf', v)) el.style.transform = v; };
  const op = (el, v) => { v = Math.round(v * 100) / 100; if (memo(el, 'op', v)) el.style.opacity = v; };

  // ---------------------------------------------------------------- state
  const settings = { obj: 'auto', night: 'day', skill: 'normal', bots: null, mode: 'sd', map: 'port', zallies: 3, zprog: 'both', ccaps: 3, cmin: 10, cstep: 0, clives: 0, fbots: 11, infN: 11, infK: 1, fscore: 2000, infMin: 5, tscore: 5000, dscore: 500, escN: 6, escT: 2, escBack: 12, rtime: 0, btime: 0, allies: 9, enemies: 10, side: 'ATK', quality: 'high', weather: 'clear', rscale: 100, fov: 75, invY: 0, padSens: 3.2, assist: 1, vib: 1, adsSens: 100, aimT: 0, crouchT: 0, xhColor: 'white', xhLen: 9, xhThick: 2, xhDot: 1, xhDyn: 1, sens: +((input?.sensitivity ?? 0.0022) * 1000).toFixed(1), ...(PHONE ? { quality: 'low', allies: 4, enemies: 5, fbots: 9 } : {}), ...load() };
  if (!MODES.some(m => m.id === settings.mode)) settings.mode = 'sd'; // the last mode played has been removed since (Compétitif)
  if (!settings.v) { settings.escT = 2; for (const k of ['cformat', 'small', 'polar', 'grand']) delete settings[k]; settings.v = 2; } // saved by the menus of before the lobby: sizes kept per map, a number of teams only one map could take
  { const b = settings.bots || {}; settings.bots = { on: !!b.on, lv: { ...b.lv }, camp: { ...b.camp } }; } // bots set one by one (botsetup.js)
  settings.map = FORCED ? MAP.id : currentId(settings.map); // ?carte= (tests)
  let lobby = null; // hud/lobby.js: the map is voted there, so the settings are about the lobby, not about a map
  const mapNow = () => mapFor(settings.mode, settings.map), escT = () => +settings.escT, escMax = () => ({ 2: 10, 4: 8, 8: 4 })[escT()], escN = () => Math.min(escMax(), settings.escN), // number of teams, soldiers in each (32 on the map at most, once there are more than two teams)
    size = () => (settings.mode === 'esc' ? { allies: escN() - 1, enemies: escN() * (escT() - 1) } : settings); // Escouade: its own equal teams
  // once the map is voted, its limits are the ones of the settings
  const MAXT = () => (lobby?.bots && MAP.teamMax) || 40, MAXF = () => (lobby?.bots && MAP.ffaMax) || 39;
  const infN = () => Math.min(MAXF(), settings.infN); // Infecté: survivors
  const infKMax = () => Math.max(1, Math.min(10, MAXF() + 1 - infN())), infK = () => Math.min(infKMax(), settings.infK); // infected at the start: what is left for them
  const alone = m => m === 'ffa' || m === 'gun' || m === 'inf';
  const hasRoom = m => (settings.mode === 'esc' ? escT() === 2 || !!m.squads?.includes(escT()) : alone(settings.mode) ? (settings.mode === 'inf' ? infN() + infK() - 1 : settings.fbots) <= (m.ffaMax ?? 39) : Math.max(settings.allies + 1, settings.enemies) <= (m.teamMax ?? 40));
  const onMap = (n, max) => Math.min(n, max); // behind the menu, the map loaded may be smaller than the lobby
  let lastSpec = '';
  const tally = new Map(); // actor -> {kills, deaths}  (fallback when actor.stats missing)
  const me = { shots: 0, hits: 0, hs: 0, kills: 0, deaths: 0, roundKills: 0 };
  let menuMode = 'main', kick = 0, hpGhost = 100, lastHp = 100, sbTimer = 0, killerName = '';
  const dmg = []; // {el, from:{x,z}, t}
  for (const el of E.arcs) dmg.push({ el, from: null, t: 9 });
  // what is only on screen during a match does not exist in the page of the menus (menumain.js)
  const inMatch = (name, make) => { if (!PLAYING) return null; try { return make(); } catch (e) { console.warn('[hud]', name, e); return null; } };
  const killcam = inMatch('killcam', () => createKillcam(ctx, root, { esc, ICONS }));
  const specView = inMatch('specview', () => createSpecView(ctx, root, { esc, ICONS }));
  const ff = inMatch('fast-forward', () => createFastForward(ctx)); // X held while dead
  const minimap = inMatch('minimap', () => createMinimap(ctx, $('.nv-mm canvas'), $('.nv-mm-zone')));
  const bigmap = inMatch('bigmap', () => createBigMap(ctx, $('.nv-game') || root));
  // N: minimap zoom cycle — close → wide → whole map (bigmap panel) → close
  let mapZoom = 0;
  addEventListener('keydown', e => {
    if (e.code !== 'KeyN' || e.repeat) return; const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA')) return;
    mapZoom = (mapZoom + 1) % 3; minimap?.setZoom?.(mapZoom === 1 ? 0.36 : 1); bigmap?.show?.(mapZoom === 2);
  });
  const isAlly = a => a && ctx.player && (ctx.game?.isAlly ? ctx.game.isAlly(a) : a.team === ctx.player.team);
  const stat = a => a.stats || tally.get(a) || { kills: 0, deaths: 0 };
  // HUD-side extra stats (game.stats has no assists / headshots): actor -> {assists, hs}
  const extra = new Map();
  const ex = a => { let e = extra.get(a); if (!e) extra.set(a, e = { assists: 0, hs: 0 }); return e; };
  ev.on('actor:assist', ({ actor, victim, killer }) => { if (!victim.isZombie || killer?.isPlayer) ex(actor).assists++; }); // core/combat.js
  ev.on('round:start', ({ round } = {}) => { if ((round ?? ctx.game?.round) === 1) extra.clear(); });

  // ---------------------------------------------------------------- settings
  const zmode = () => (ctx.game?.mode ?? settings.mode) === 'zombie';
  function applyCrosshair() {
    const c = XH_COLORS[settings.xhColor] || XH_COLORS.white;
    for (const el of [E.xh, E.xhPrev]) { el.style.setProperty('--xc', c); el.style.setProperty('--xl', settings.xhLen + 'px'); el.style.setProperty('--xt', settings.xhThick + 'px'); el.classList.toggle('nodot', !settings.xhDot); }
    placeCrosshair([...E.xhPrev.children], 7);
  }
  function placeCrosshair([vt, vb, hl, hr], gap) {
    const L = settings.xhLen, h = settings.xhThick / 2;
    tf(vt, `translate(${-h}px, ${(-gap - L).toFixed(1)}px)`); tf(vb, `translate(${-h}px, ${gap.toFixed(1)}px)`);
    tf(hl, `translate(${(-gap - L).toFixed(1)}px, ${-h}px)`); tf(hr, `translate(${gap.toFixed(1)}px, ${-h}px)`);
  }
  // keys: help lists, HUD hints and the rebinding panel follow the current bindings
  const keyL = c => input?.binds?.label(c) ?? c.replace('Key', '');
  function renderKeys() {
    const row = a => `<button class="nv-bind" data-code="${a.code}" data-sfx><span>${esc(a.label)}</span><kbd>${esc(keyL(a.code))}</kbd></button>`;
    const acts = input?.binds?.actions || [], listed = new Set(KEY_GROUPS.flatMap(g => g[1]));
    E.binds.innerHTML = KEY_GROUPS.map(([name, codes], i) => { const last = i === KEY_GROUPS.length - 1;
      return `<div class="g"><h3>${name}</h3>${acts.filter(a => (last ? !listed.has(a.code) : codes.includes(a.code))).map(row).join('')}${last ? FIXED_KEYS.map(([k, l]) => `<div class="nv-bind fixed"><span>${l}</span><kbd>${k}</kbd></div>`).join('') : ''}</div>`; }).join('');
    E.lampK.textContent = keyL('KeyF');
    ev.emit('keys:changed');
  }
  // how a message of the game names a key: on a touch screen, the button that does the same
  const FINGER = { KeyV: 'Équipement létal', KeyG: 'Tactique' };
  const hintL = c => (input?.touchLocked && FINGER[c]) || keyL(c);
  if (input?.binds) input.binds.onChange = renderKeys;
  E.binds.addEventListener('click', e => {
    const b = e.target.closest('button.nv-bind'); if (!b) return;
    for (const o of E.binds.querySelectorAll('.nv-bind')) o.classList.remove('wait');
    b.classList.add('wait'); b.querySelector('kbd').textContent = 'Appuyez…'; b.blur();
    input.binds.captureNext(p => { const refused = p && !input.binds.set(b.dataset.code, p); E.note.classList.remove('err'); if (refused) { E.note.textContent = 'Cette touche est réservée, choisissez-en une autre.'; E.note.classList.add('err'); } else E.note.textContent = ''; renderKeys(); });
  });
  E.bindReset.addEventListener('click', () => { input?.binds?.reset(); });
  renderKeys();
  function applySettings() {
    if (input) input.sensitivity = settings.sens * 0.001;
    try { ctx.game?.setBotPlan?.(lobby?.bots ? { who: lobby.bots.roster() } : null); } catch (e) { console.warn('[hud] bots', e); } // first: the roster is built with it
    try { ctx.game?.setMode?.(settings.mode); ctx.game?.setZombieProgression?.(settings.zprog); ctx.game?.setZombieAllies?.(settings.zallies); } catch (e) { console.warn('[hud] mode', e); }
    try { if (ctx.world?.renderScale !== settings.rscale / 100) ctx.world?.setRenderScale?.(settings.rscale / 100); } catch (e) { console.warn('[hud] renderScale', e); }
    try { if (ctx.world?.quality !== settings.quality) ctx.world?.setQuality?.(settings.quality); } catch (e) { console.warn('[hud] setQuality', e); }
    for (const b of E.quality.children) b.classList.toggle('on', b.dataset.v === settings.quality);
    ctx.fovHip = settings.fov;
    ctx.adsSens = settings.adsSens / 100;
    if (input) { if (input.aimToggle !== !!settings.aimT) input.aimDown = false; input.aimToggle = !!settings.aimT; if (input.crouchToggle !== !!settings.crouchT) input._crouched = false; input.crouchToggle = !!settings.crouchT; }
    for (const k of ['aimT', 'crouchT', 'xhDot', 'xhDyn', 'xhColor']) for (const b of E[k].children) b.classList.toggle('on', b.dataset.v === String(settings[k]));
    applyCrosshair();
    if (input) input.invertY = !!settings.invY;
    if (ctx.gamepad) { ctx.gamepad.sens = settings.padSens; ctx.gamepad.aimAssist = !!settings.assist; ctx.gamepad.vibration = !!settings.vib; }
    for (const [el, v] of [[E.invY, settings.invY], [E.assist, settings.assist], [E.vib, settings.vib]]) for (const b of el.children) b.classList.toggle('on', +b.dataset.v === +v);
    for (const [el, v, mn, mx, f] of [[E.rscale, settings.rscale, 50, 100, v => v + ' %'], [E.fov, settings.fov, 60, 100, v => v + '°'], [E.padSens, settings.padSens, 1, 8, dec], [E.adsSens, settings.adsSens, 40, 200, v => v + ' %'], [E.xhLen, settings.xhLen, 0, 18, v => v], [E.xhThick, settings.xhThick, 1, 4, v => v]]) {
      el.value = v; el.nextElementSibling.value = f(v); el.style.setProperty('--p', ((v - mn) / (mx - mn) * 100) + '%');
    }
    applyWeather(false);
    for (const b of E.fps.children) b.classList.toggle('on', b.dataset.v === (ctx.perf?.on ? '1' : '0'));
    try { ctx.game?.setTeamSizes?.(onMap(size().allies, (MAP.teamMax ?? 40) - 1), onMap(size().enemies, MAP.teamMax ?? 40)); } catch (e) { console.warn('[hud] team sizes', e); }
    for (const [el, v, mn, mx] of [[E.allies, settings.mode === 'zombie' ? settings.zallies : size().allies, 0, settings.mode === 'zombie' ? 19 : MAXT() - 1], [E.enemies, size().enemies, 1, MAXT()]]) {
      el.max = mx; el.value = v; el.nextElementSibling.value = v; el.style.setProperty('--p', ((v - mn) / (mx - mn) * 100) + '%');
    }
    { const { allies, enemies } = size(), sizes = [5, 6, 8, 10, 12, 16, 20, 40].filter(n => n <= MAXT()), small = lobby?.open && settings.mode !== 'esc' && !alone(settings.mode) ? MAPS.filter(m => (!m.modes || m.modes.includes(settings.mode)) && !hasRoom(m)).map(m => m.name) : [], n = allies + enemies + 1, t = `${allies + 1} contre ${enemies}`;
      // 40c40: bots far from the player think less often and are drawn simplified (docs/decisions/scale.md)
      const preset = allies + 1 === enemies && sizes.includes(enemies);
      E.perfwarn.textContent = n > 60 ? 'Grande bataille : prenez la qualité Basse sur un PC portable' : n > 32 ? 'Lourd : pour un PC puissant, ou en qualité Basse' : n > 24 ? 'Peut ramer sur un PC modeste' : '';
      if (!preset) E.perfwarn.textContent = `${t}. ${E.perfwarn.textContent}`;
      if (small.length) E.perfwarn.textContent += ` Trop nombreux pour : ${small.join(', ')}.`;
      E.perfwarn.classList.toggle('warn', n > 24);
      for (const b of E.preset.children) { b.hidden = !sizes.includes(+b.dataset.v); b.classList.toggle('on', +b.dataset.v === allies + 1 && +b.dataset.v === enemies); } }
    try { ctx.game?.setTimings?.(settings.rtime || null, settings.btime || null); } catch (e) { console.warn('[hud] timings', e); }
    try { ctx.game?.setObjectiveMode?.(settings.obj); } catch (e) { console.warn('[hud] objectives', e); }
    { const auto = ctx.game?.autoTimings?.() || { round: 105, bomb: 40 }, mmss = v => `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`;
      for (const [el, v, mn, mx, a, f] of [[E.rtime, settings.rtime, 45, 300, auto.round, mmss], [E.btime, settings.btime, 20, 90, auto.bomb, v => v + ' s']]) {
        el.value = v || mn; el.nextElementSibling.value = v ? f(v) : `Auto ${f(a)}`; el.style.setProperty('--p', (((v || mn) - mn) / (mx - mn) * 100) + '%');
      } }
    try { if (!!ctx.world?.night !== (settings.night === 'night')) ctx.world?.setNight?.(settings.night === 'night'); } catch (e) { console.warn('[hud] night', e); }
    for (const b of E.night.children) b.classList.toggle('on', b.dataset.v === settings.night);
    try { settings.skill = ctx.bots?.setSkill?.(settings.skill) ?? settings.skill; } catch (e) { console.warn('[hud] skill', e); }
    for (const b of E.skill.children) b.classList.toggle('on', b.dataset.v === (settings.bots.on ? 'adv' : settings.skill));
    try { ctx.game?.setPreferredSide?.(settings.side); } catch (e) { console.warn('[hud] side', e); }
    for (const b of E.side.children) b.classList.toggle('on', b.dataset.v === settings.side);
    applyMode();
    E.sens.value = settings.sens; E.sens.nextElementSibling.value = dec(settings.sens);
    E.sens.style.setProperty('--p', ((settings.sens - 0.4) / 5.6 * 100) + '%');
  }
  // Météo: fixed choice, or « aléatoire » = drawn at each new game (JOUER / RECOMMENCER / REJOUER)
  function applyWeather(reroll) {
    for (const b of E.weather.children) b.classList.toggle('on', b.dataset.v === settings.weather);
    const W = ctx.world; if (!W?.setWeather) return;
    let k = settings.weather;
    if (k === 'random') { if (!reroll) return; k = WX_RANDOM[(Math.random() * WX_RANDOM.length) | 0]; }
    try { if (W.weather?.kind !== k) W.setWeather(k); } catch (e) { console.warn('[hud] weather', e); }
  }
  // game mode (Recherche & Destruction / Capture du drapeau): menu texts, CTF settings rows, side labels
  const isCtf = () => ctx.game?.mode === 'ctf';
  const isGun = () => ctx.game?.mode === 'gun'; // Course aux armes: a Mêlée générale where the score counts weapons
  const isFfa = () => ctx.game?.mode === 'ffa' || isGun();
  const isInf = () => ctx.game?.mode === 'inf';
  const isDom = () => ctx.game?.mode === 'dom';
  const isEsc = () => ctx.game?.mode === 'esc', manyTeams = () => isEsc() && ctx.game.relays?.length > 2; // Escouade with 4 or 8 teams: each has its colour
  const isTdm = () => ctx.game?.mode === 'tdm' || isDom() || isEsc(); // two teams, no rounds
  const ord = n => (n === 1 ? '1er' : `${n}e`);
  function applyMode() {
    try { ctx.game?.setMode?.(settings.mode); } catch (e) { console.warn('[hud] mode', e); }
    try { ctx.game?.setCtfSettings?.({ caps: settings.ccaps, minutes: settings.cmin, step: settings.cstep || null, lives: settings.clives || null }); } catch (e) { console.warn('[hud] ctf', e); }
    try { ctx.game?.setTdmSettings?.({ score: settings.tscore }); } catch (e) { console.warn('[hud] tdm', e); }
    try { ctx.game?.setDomSettings?.({ score: settings.dscore }); } catch (e) { console.warn('[hud] dom', e); }
    try { ctx.game?.setEscSettings?.({ respawn: settings.escBack, squads: MAP.squads?.includes(escT()) ? escT() : 2 }); } catch (e) { console.warn('[hud] esc', e); }
    for (const b of E.escT.children) b.classList.toggle('on', +b.dataset.v === escT());
    for (const [el, v, mn, mx, f] of [[E.escN, escN(), escT() === 8 ? 3 : 4, escMax(), v => (escT() > 2 ? `${escT()} fois ${v}` : `${v} contre ${v}`)], [E.escBack, settings.escBack, 8, 20, v => v + ' s']]) { el.min = mn; el.max = mx; el.value = v; el.nextElementSibling.value = f(v); el.style.setProperty('--p', ((v - mn) / (mx - mn) * 100) + '%'); }
    const ctf = settings.mode === 'ctf';
    const [b0, b1] = E.side.children; b0.textContent = ctf ? 'Port' : 'Attaque'; b1.textContent = ctf ? 'Citadelle' : 'Défense';
    const n = Math.max(size().allies + 1, size().enemies);
    E.legObj.textContent = ctf ? 'OBJ captures + drapeaux rendus' : settings.mode === 'dom' ? 'OBJ zones prises' : settings.mode === 'esc' ? 'OBJ antennes détruites' : 'OBJ poses + désamorçages';
    // CTF sliders (0 = automatic from the team size)
    const g = ctx.game, auto = { step: Math.round(2 * n / 5 * 10) / 10, lives: Math.max(3, Math.round(9.5 - 0.27 * n)) };
    const rows = [[E.ccaps, settings.ccaps, 1, 7, v => String(v)], [E.cmin, settings.cmin, 3, 20, v => v + ' min'],
      [E.cstep, settings.cstep, 0, 12, v => (v ? `+${v} s` : `Auto +${auto.step} s`)], [E.clives, settings.clives, 0, 15, v => (v ? String(v) : `Auto ${auto.lives}`)]];
    for (const [el, v, mn, mx, f] of rows) { el.value = v; el.nextElementSibling.value = f(v); el.style.setProperty('--p', ((v - mn) / Math.max(1, mx - mn) * 100) + '%'); }
    // Zombies: wave progression
    for (const b of E.zprog.children) b.classList.toggle('on', b.dataset.v === settings.zprog);
    // Mêlée générale
    try { ctx.game?.setFfaSettings?.({ bots: onMap(settings.fbots, MAP.ffaMax ?? 39), score: settings.fscore }); } catch (e) { console.warn('[hud] ffa', e); }
    E.fbots.max = MAXF(); E.fbots.value = E.fbots.nextElementSibling.value = settings.fbots; E.fbots.style.setProperty('--p', ((settings.fbots - 1) / (MAXF() - 1) * 100) + '%');
    for (const b of E.fscore.children) b.classList.toggle('on', +b.dataset.v === settings.fscore);
    // Infecté
    try { ctx.game?.setInfSettings?.({ survivors: onMap(infN(), (MAP.ffaMax ?? 39) - infK() + 1), infected: infK(), minutes: settings.infMin }); } catch (e) { console.warn('[hud] inf', e); }
    E.infN.max = MAXF(); E.infK.max = infKMax();
    for (const [el, v, mn, mx, f] of [[E.infN, infN(), 1, MAXF(), v => v], [E.infK, infK(), 1, infKMax(), v => v], [E.infMin, settings.infMin, 1, 20, v => v + ' min']]) { el.value = v; el.nextElementSibling.value = f(v); el.style.setProperty('--p', ((v - mn) / (mx - mn) * 100) + '%'); }
    // Match à mort, Domination: target score
    for (const k of ['tscore', 'dscore']) for (const b of E[k].children) b.classList.toggle('on', +b.dataset.v === settings[k]);
    try { ctx.bots?.setLevels?.(lobby?.bots?.levels() ?? null); } catch (e) { console.warn('[hud] levels', e); }
    menu?.refresh(settings);
  }
  function reflectAudio() {
    const a = ctx.audio, muted = !!a?.muted, v = Math.round((a?.volume ?? 1) * 100);
    for (const b of E.mutes) b.classList.toggle('muted', muted);
    E.sound.classList.toggle('muted', muted); E.sound.classList.toggle('on', muted);
    E.vol.value = v; E.vol.nextElementSibling.value = v; E.vol.style.setProperty('--p', v + '%');
    for (const k of ['music', 'voice']) { const v = Math.round((a?.[k + 'Volume'] ?? 1) * 100); E[k].value = v; E[k].nextElementSibling.value = v; E[k].style.setProperty('--p', v + '%'); }
  }
  E.fps.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { ctx.perf?.set(v === '1'); applySettings(); } });
  ctx.events?.on?.('perf:toggle', () => { for (const b of E.fps.children) b.classList.toggle('on', b.dataset.v === (ctx.perf?.on ? '1' : '0')); });
  E.quality.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings.quality = v; save(settings); applySettings(); } });
  E.xhColor.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings.xhColor = v; save(settings); applySettings(); } });
  for (const k of ['adsSens', 'xhLen', 'xhThick']) E[k].addEventListener('input', () => { settings[k] = +E[k].value; save(settings); applySettings(); });
  E.weather.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (!v || v === settings.weather) return; settings.weather = v; save(settings); applyWeather(true); menu.refresh(settings); if (ctx.game?.started) systemToast(`Météo : ${(WX_LABEL[ctx.world?.weather?.kind] || 'DÉGAGÉ').toLowerCase()}`); });
  for (const k of ['invY', 'assist', 'vib', 'aimT', 'crouchT', 'xhDot', 'xhDyn']) E[k].addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v != null) { settings[k] = +v; save(settings); applySettings(); if (k === 'vib' && +v) ctx.gamepad?.rumble?.(0.5, 0.5, 200); } });
  for (const k of ['rscale', 'fov', 'padSens']) {
    E[k].addEventListener('input', () => { settings[k] = +E[k].value; E[k].nextElementSibling.value = k === 'rscale' ? E[k].value + ' %' : k === 'fov' ? E[k].value + '°' : dec(E[k].value); E[k].style.setProperty('--p', ((E[k].value - E[k].min) / (E[k].max - E[k].min) * 100) + '%'); if (k !== 'rscale') { save(settings); applySettings(); } });
    E[k].addEventListener('change', () => { settings[k] = +E[k].value; save(settings); applySettings(); }); // resolution: re-allocates the render targets, only on release
  }
  E.music.addEventListener('input', () => { ctx.audio?.setMusicVolume?.(E.music.value / 100); reflectAudio(); });
  E.voice.addEventListener('input', () => { ctx.audio?.setVoiceVolume?.(E.voice.value / 100); reflectAudio(); });
  // ---------------------------------------------------------------- settings panel (RÉGLAGES): tabs, open / close
  const tabs = $$('.nv-tabs [data-tab]'), panes = $$('.nv-opts [data-pane]');
  function setTab(t) { for (const b of tabs) b.classList.toggle('on', b.dataset.tab === t); for (const p of panes) p.classList.toggle('on', p.dataset.pane === t); }
  for (const b of tabs) b.addEventListener('click', () => setTab(b.dataset.tab));
  setTab('gfx');
  function reflectPad() {
    const g = ctx.gamepad;
    E.padSt.textContent = g?.connected ? `Connectée : ${g.name}` : 'Aucune manette détectée : branchez-la puis appuyez sur un bouton';
    E.padSt.classList.toggle('ok', !!g?.connected);
  }
  ev.on('gamepad:connected', reflectPad); ev.on('gamepad:disconnected', reflectPad);
  let career = null;
  let padNav = null;
  const botSetup = createBotSetup(ctx, root, { settings, size, escT, max: MAXT, live: () => menuMode === 'pause', mode: () => (menuMode === 'pause' && ctx.game?.mode) || settings.mode,
    alias: (seat, lv) => lobby?.room?.alias(seat, lv), extra: () => (lobby?.watch ? 1 : 0),
    changed: teams => { save(settings); if (teams) applySettings(); else applyMode(); }, focus: el => padNav?.set(el) });
  const menu = createMenu(ctx, root, { act: menuAct, setMode, reflectPad, bots: () => botSetup, lobby: () => lobby, career: () => career?.render(), moved: () => padNav?.moved() });
  career = createCareerUi(ctx, root, { modeName });
  function setMode(m) { settings.mode = m; save(settings); applySettings(); }
  lobby = createLobbyUi(ctx, root, { menu, modeName, focus: el => padNav.set(el), lineup: () => botSetup.lineup(), hasRoom,
    apply: () => applySettings(), setMap(id) { settings.map = id; save(settings); },
    results: () => lastMatch(), start(watch, by) { const g = ctx.game; ctx.spectator?.set(watch); applySettings(); resetLocal(); applyWeather(true); if (g.started) g.restart(); else g.start(); input.enter(by); } });
  padNav = createPadNav(ctx, root, { page: () => menu.page, tab: d => menu.cycle(d),
    modal: () => career.open,
    back: () => { if (career.open) career.back(); else if (E.sbEnd.classList.contains('on')) pinEnd(false); else if (!menu.back()) { if (menuMode === 'pause') menuAct('resume'); else if (menuMode === 'live') menuAct('game'); } },
    play: () => menuAct(menuMode === 'live' ? 'game' : menuMode === 'pause' ? 'resume' : menuMode === 'end' ? 'replay' : 'play') });
  E.side.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings.side = v; save(settings); applySettings(); if (ctx.game?.started) systemToast('Camp appliqué à la prochaine partie'); } });
  E.skill.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { const adv = b.dataset.v === 'adv'; settings.bots.on = adv; if (!adv) settings.skill = b.dataset.v; save(settings); applySettings(); if (ctx.game?.started && !adv) systemToast(`Niveau des bots : ${b.textContent}`); } });
  E.night.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v && v !== settings.night) { settings.night = v; save(settings); applySettings(); if (ctx.game?.started) systemToast(v === 'night' ? `Ops de nuit : lampe torche sur ${keyL('KeyF')}` : 'Retour au jour'); } });
  E.zprog.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings.zprog = v; save(settings); applySettings(); if (ctx.game?.started && zmode()) toast('Appliqué à partir de la prochaine vague'); } });
  E.sens.addEventListener('input', () => { settings.sens = +E.sens.value; save(settings); applySettings(); });
  for (const k of ['allies', 'enemies']) E[k].addEventListener('change', () => { if (k === 'allies' && settings.mode === 'zombie') settings.zallies = +E[k].value; else size()[k] = +E[k].value; save(settings); applySettings(); if (ctx.game?.started) systemToast('Effectifs appliqués à la prochaine partie (Recommencer)'); });
  E.preset.addEventListener('click', e => { const n = +e.target.closest('button')?.dataset.v; if (!n) return; size().allies = n - 1; size().enemies = n; save(settings); applySettings(); if (ctx.game?.started) systemToast('Effectifs appliqués à la prochaine partie (Recommencer)'); });
  for (const k of ['allies', 'enemies']) E[k].addEventListener('input', () => { E[k].nextElementSibling.value = E[k].value; });
  for (const [k, auto] of [['rtime', 45], ['btime', 20]]) E[k].addEventListener('input', () => { const v = +E[k].value; settings[k] = v <= auto ? 0 : v; save(settings); applySettings(); });
  for (const k of ['rtime', 'btime']) E[k].addEventListener('change', () => { if (ctx.game?.started) systemToast('Durées appliquées à la prochaine manche'); });
  E.vol.addEventListener('input', () => { ctx.audio?.setVolume?.(E.vol.value / 100); reflectAudio(); });
  for (const k of ['tscore', 'dscore', 'fscore']) E[k].addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings[k] = +v; save(settings); applyMode(); } });
  for (const k of ['ccaps', 'cmin', 'cstep', 'clives']) {
    E[k].addEventListener('input', () => { settings[k] = +E[k].value; save(settings); applyMode(); });
    E[k].addEventListener('change', () => { if (ctx.game?.started) systemToast('Réglage appliqué à la prochaine manche'); });
  }
  E.fbots.addEventListener('input', () => { settings.fbots = +E.fbots.value; save(settings); E.fbots.nextElementSibling.value = E.fbots.value; });
  E.infN.addEventListener('input', () => { settings.infN = +E.infN.value; save(settings); E.infN.nextElementSibling.value = E.infN.value; });
  E.infK.addEventListener('input', () => { settings.infK = +E.infK.value; save(settings); E.infK.nextElementSibling.value = E.infK.value; });
  E.infMin.addEventListener('input', () => { settings.infMin = +E.infMin.value; save(settings); applyMode(); });
  for (const k of ['infN', 'infK', 'infMin']) E[k].addEventListener('change', () => { applyMode(); if (ctx.game?.started) systemToast('Réglage appliqué à la prochaine partie'); });
  E.escT.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) { settings.escT = +v; save(settings); applySettings(); if (ctx.game?.started) systemToast('Appliqué à la prochaine partie (Recommencer)'); } });
  for (const k of ['escN', 'escBack']) {
    E[k].addEventListener('input', () => { settings[k] = +E[k].value; save(settings); applyMode(); });
    E[k].addEventListener('change', () => { applySettings(); if (ctx.game?.started) systemToast(k === 'escN' ? 'Effectifs appliqués à la prochaine partie (Recommencer)' : 'Appliqué à la prochaine mort'); });
  }
  E.fbots.addEventListener('change', applyMode); // rebuilds the roster: once, when the slider is released
  for (const b of E.mutes) b.addEventListener('click', () => { ctx.audio?.toggleMute?.(); reflectAudio(); });
  ev.on('audio:muted', ({ muted } = {}) => { reflectAudio(); if (!ctx.paused) systemToast(muted ? 'Son coupé' : 'Son activé', muted ? 'warn' : ''); });
  ev.on('audio:volume', reflectAudio);
  applySettings(); reflectAudio();

  // ---------------------------------------------------------------- menus
  function showMenu(mode) {
    menuMode = mode;
    if (mode !== 'end') { E.sbEnd.classList.remove('on'); E.sbEnd.dataset.pinned = ''; }
    menu.show(mode);
    if (!mode) { root.classList.remove('is-mainmenu'); return; }
    root.classList.toggle('is-mainmenu', mode === 'main');
    E.note.textContent = ''; E.note.classList.remove('err');
    const g = ctx.game;
    if (mode === 'pause') {
      const p = ctx.player, sc = `<b class="u">${g?.score?.us ?? 0}</b> — <b class="t">${g?.score?.them ?? 0}</b>`, b = v => `<b>${v}</b>`;
      const info = isGun() ? [['Armes finies', b(`${g.scoreOf(p)} / ${g.scoreToWin}`)], ['Arme', b(esc(gunName(g.weaponFor(p))))], ['Place', b(g.placeOf(p) ? ord(g.placeOf(p)) : '—')]]
        : isFfa() ? [['Vos points', b(g.scoreOf(p))], ['Objectif', b(g.scoreToWin)], ['Place', b(g.placeOf(p) ? ord(g.placeOf(p)) : '—')], ['Éliminations', b(p?.stats?.kills ?? 0)]]
        : zmode() ? [['Vague', b(g?.zombie?.wave ?? 0)], ['Zombies éliminés', b(g?.zombie?.kills ?? 0)]]
        : isInf() ? [['Survivants', b(g.survivorCount)], ['Infectés', b(g.infectedCount)], ['Camp', b(g.isInfected(p) ? 'Infecté' : 'Survivant')], ['Éliminations', b(p?.stats?.kills ?? 0)]]
        : isEsc() ? [['En jeu', manyTeams() ? b(g.inPlay(p.team)) : sc], ...(manyTeams() ? [['Équipes en jeu', b(g.relays.filter(r => g.inPlay(r.team)).length + ' sur ' + g.relays.length)]] : []), ...(g.relays || []).filter(r => !manyTeams() || r.team === p?.team).map(r => [r.team === p?.team ? 'Votre antenne' : 'Antenne ennemie', b(r.alive ? escHud.num(r.hp) + ' PV' : 'Détruite')]), ['Éliminations', b(p?.stats?.kills ?? 0)]]
        : isTdm() ? [['Score', sc], ['Objectif', b(g.scoreToWin)], ['Éliminations', b(p?.stats?.kills ?? 0)]]
        : [['Manche', b(g?.round ?? 1)], ['Score', sc], ...(isCtf() ? [['Captures', `<b class="u">${g?.caps?.us ?? 0}</b> — <b class="t">${g?.caps?.them ?? 0}</b>`]] : []),
          ['Camp', b(isCtf() ? (p?.team === 'DEF' ? 'Citadelle' : 'Port') : p?.team === 'DEF' ? 'Défense' : 'Attaque')]];
      if (watching()) info.splice(0, info.length, ...spectate.pauseInfo());
      E.pinfo.innerHTML = `<p>${esc(modeName(g?.mode))}</p>` + info.map(([l, v]) => `<div><small>${l}</small>${v}</div>`).join('');
    } else if (mode === 'end' && watching()) {
      spectate.endScreen(E.result, E.statgrid, endWon); career.xpPanel();
    } else if (mode === 'end') {
      const won = endWon; // not the score: a nuke wins with fewer points
      E.result.className = 'nv-result ' + (won ? 'win' : 'lose');
      E.result.querySelector('.r').textContent = won ? 'VICTOIRE' : 'DÉFAITE';
      E.result.querySelector('.u').textContent = g?.score?.us ?? 0;
      E.result.querySelector('.t').textContent = g?.score?.them ?? 0;
      E.result.querySelector('.note').textContent = endNuke ? (won ? 'Victoire par la nuke, quel que soit le score' : 'La nuke ennemie a mis fin à la partie') : won ? 'Mission accomplie, la ville est à vous' : 'L\'escouade adverse l\'emporte';
      if (zmode()) {
        E.result.className = 'nv-result lose zm'; E.result.querySelector('.r').textContent = 'SUBMERGÉS';
        E.result.querySelector('.u').textContent = g?.zombie?.wave ?? 0; E.result.querySelector('.t').textContent = g?.zombie?.kills ?? 0;
        const w = g?.zombie?.wave ?? 0, k = g?.zombie?.kills ?? 0; let rec = null; // best run kept in this browser
        try { rec = JSON.parse(localStorage.getItem('nova.zrecord')); } catch { /* private mode */ }
        const best = !rec || w > rec.wave || (w === rec.wave && k > rec.kills);
        if (best) try { localStorage.setItem('nova.zrecord', JSON.stringify({ wave: w, kills: k })); } catch { /* private mode */ }
        E.result.querySelector('.note').textContent = `Vague atteinte · zombies éliminés. ` + (best ? 'Nouveau record !' : `Record : vague ${rec.wave}, ${rec.kills} éliminés`);
      }
      if (isFfa()) {
        const pl = g.lastResult?.place ?? g.placeOf(ctx.player) ?? 0, sc = g.lastResult?.score ?? g.score;
        E.result.className = 'nv-result ffa ' + (pl === 1 ? 'win' : 'lose');
        E.result.querySelector('.r').textContent = pl === 1 ? 'VICTOIRE' : `${ord(pl).toUpperCase()} PLACE`;
        E.result.querySelector('.u').textContent = sc.us; E.result.querySelector('.t').textContent = sc.them;
        E.result.querySelector('.note').textContent = isGun() ? (pl === 1 ? 'Vos armes finies et celles du deuxième' : `Vos armes finies et celles du vainqueur, ${g.lastResult?.winner || '?'}`) : pl === 1 ? 'Vos points et ceux du deuxième' : `Vos points et ceux du vainqueur, ${g.lastResult?.winner || '?'}`;
      }
      if (isInf()) {
        const R = g.lastResult, n = R?.survivors ?? 0;
        E.result.querySelector('.u').textContent = n; E.result.querySelector('.t').textContent = g.infectedCount;
        E.result.querySelector('.note').textContent = 'Survivants et infectés à la fin. ' + (endNuke ? 'La nuke a sauvé les survivants' : R?.winner === 'ATK' ? (n > 1 ? `${n} survivants ont tenu jusqu'au bout` : 'Un seul survivant a tenu jusqu\'au bout') : R?.lastSurvivor?.isPlayer ? 'Vous étiez le dernier survivant' : `Dernier survivant : ${R?.lastSurvivor?.name || '?'}`);
      }
      if (manyTeams()) { E.result.querySelector('.u').textContent = ord(g.placeOf(ctx.player.team)); E.result.querySelector('.t').textContent = g.relays.length; }
      if (isEsc()) E.result.querySelector('.note').textContent = manyTeams() ? 'Votre place, nombre d\'équipes. ' + (won ? 'Dernière équipe en vie' : `Votre équipe est éliminée, l'équipe ${squadOf(g.lastResult?.winner).name} était en tête`) : 'Joueurs encore en jeu. ' + (endNuke ? 'La nuke a terminé la partie' : g.relayOf(ctx.player.team)?.alive ? 'Votre antenne est restée debout' : won ? 'Gagné sans antenne' : 'Votre antenne est tombée');
      const p = ctx.player, s = p ? stat(p) : me, kills = s.kills ?? me.kills, deaths = s.deaths ?? me.deaths;
      const cells = [
        [kills, 'Éliminations'], [deaths, 'Morts'], [(kills / Math.max(1, deaths)).toFixed(2).replace('.', ','), 'Éliminations par mort'],
        [me.kills ? Math.round(me.hs / me.kills * 100) + '%' : '0%', 'Tirs à la tête'],
        [me.shots ? Math.round(me.hits / me.shots * 100) + '%' : '—', 'Précision'], isGun() ? [Math.round(p?.stats?.damage || 0), 'Dégâts infligés'] : [p?.stats?.score ?? kills * 100, 'Score'],
      ];
      E.statgrid.innerHTML = cells.map(([v, l]) => `<div class="nv-stat"><div class="v">${v}</div><div class="l">${l}</div></div>`).join('');
      career.xpPanel();
    }
  }
  let endWon = false, endNuke = false;
  function lock() { try { input?.requestLock?.(); } catch { /* handled by pointerlockerror */ } }
  // buttons of the menus (hud/menu.js)
  function menuAct(a) {
    const g = ctx.game;
    if (lobby.act(a, menuMode)) return;
    if (a === 'game') ctx.classMenu.close(); // classes open during the match
    else if (a === 'resume') lock();
    else if (a === 'play' || a === 'watch') { // Zombies; the other modes start from the lobby. watch: bots only (spectator/index.js)
      if (!menu.zombies) return; // Menu button of the gamepad, on another page
      if (!PLAYING || mapNow() !== MAP) { save(settings); loadMap({ page: 'zombie', watch: a === 'watch', by: input.device }); return; }
      playZombies(a === 'watch');
    } else if (a === 'replay' || a === 'restart') restart();
    else if (a === 'modes') leaveMap();
    else if (a === 'scores') pinEnd(!E.sbEnd.classList.contains('on'));
  }
  function playZombies(watch, by) { ctx.spectator?.set(watch); applyWeather(true); ctx.game.start(); input.enter(by); }
  // the map asked for by the menus has just been loaded: straight into the match. In a tab left in the background, when the player comes back
  if (RESUME?.play) ev.on('game:ready', function begin() {
    if (document.hidden) { document.addEventListener('visibilitychange', begin, { once: true }); return; }
    if (RESUME.page === 'zombie') playZombies(!!RESUME.watch, RESUME.by); else ev.emit('game:start', { by: RESUME.by });
  });
  // the browser only gives the mouse after a click or a key: the match goes on meanwhile, with a line that says so (core/input.js, handsFree)
  const grab = document.createElement('p'); grab.className = 'nv-grab'; grab.textContent = 'Cliquez pour capturer la souris'; root.append(grab);
  document.addEventListener('pointerlockchange', () => { const on = !!input?.handsFree && !input.padLocked; grab.classList.toggle('on', on); document.documentElement.classList.toggle('nv-nocursor', on); });
  function restart() {
    const g = ctx.game;
    if (!g?.restart) { location.reload(); return; }
    resetLocal(); applyWeather(true); g.restart(); lock();
  }
  document.addEventListener('pointerlockerror', () => {
    if (!E.menu.classList.contains('on')) return;
    E.note.textContent = 'Le navigateur bloque la souris un court instant — cliquez à nouveau.'; E.note.classList.add('err');
  });
  ev.on('game:paused', () => { if (ending) { ending = null; killcam?.abort?.(); } showMenu(ctx.game?.phase === 'over' ? 'end' : (ctx.game?.started ? 'pause' : 'main')); });
  ev.on('game:resumed', () => showMenu(null));
  // end of the match: (explosion of the nuke), result banner, best action of the match (hud/killcam.js), end screen
  let ending = null; // {banner, next} in game time
  ev.on('match:end', ({ weWon } = {}) => {
    endWon = !!weWon; endNuke = ctx.game?.lastResult?.reason === 'Nuke';
    const t = ctx.time + (ctx.nuke?.showLeft || 0); ending = { banner: t, next: t + (killcam?.best ? 2.9 : 3.4), replay: false };
  });
  ev.on('round:start', () => { ending = null; });
  function updateEnding() {
    if (!ending || ctx.paused) return;
    if (ctx.game?.phase !== 'over') { ending = null; return; }
    if (ending.banner != null && ctx.time >= ending.banner) { ending.banner = null; endBanner(endWon); }
    if (ctx.time < ending.next || killcam?.active) return;
    if (!ending.replay) { ending.replay = true; if (killcam?.playBest?.()) return; }
    ending = null; if (input?.locked) input.exitLock(); else showMenu('end');
  }
  // Recherche & Destruction, between two rounds: result banner, killcam of the round (its last kill), next round
  let roundCam = null; // {at, limit, on} in game time
  ev.on('round:end', ({ matchOver } = {}) => { roundCam = !matchOver && ctx.game?.mode === 'sd' ? { at: ctx.time + 2.9, limit: ctx.time + 10, on: false } : null; });
  ev.on('round:start', () => { roundCam = null; });
  function startRoundCam() {
    const g = ctx.game; if (!roundCam || roundCam.on || ctx.paused) return;
    if (g?.phase !== 'post' || ctx.nuke?.owner || ctx.nuke?.viewing) { roundCam = null; if (g) g.replayHold = null; return; }
    if (ctx.time < roundCam.at) return;
    if (killcam?.active && ctx.time < roundCam.limit) { g.replayHold = 'wait'; return; } // the player still watches his own death
    if (killcam?.playRound?.()) { roundCam.on = true; g.replayHold = 'play'; } else { roundCam = null; g.replayHold = null; }
  }
  function endRoundCam() { if (roundCam?.on && !killcam.active && !ctx.paused) { roundCam = null; ctx.game.endReplay(); } } // over or skipped
  function endBanner(weWon) {
    if (watching()) { spectate.endBanner(weWon); return; }
    if (isFfa()) { const g = ctx.game, pl = g.placeOf(ctx.player), w = g.winner; banner(weWon ? 'win' : 'lose', isGun() ? 'FIN DE LA COURSE' : 'FIN DE LA MÊLÉE', weWon ? 'VICTOIRE' : `${ord(pl).toUpperCase()} PLACE`, `Vainqueur : <b>${esc(w?.isPlayer ? 'vous' : w?.name || '?')}</b> · ${isGun() ? `<b>${g.scoreOf(ctx.player)}</b> armes finies sur <b>${g.scoreToWin}</b>` : `<b>${g.scoreOf(w)}</b> points`}`, 3.2, true); }
    else if (zmode()) banner('lose', 'FIN DE PARTIE', 'SUBMERGÉS', `Vague <b>${ctx.game?.zombie?.wave ?? 0}</b> · <b>${ctx.game?.zombie?.kills ?? 0}</b> zombies éliminés`, 3.2, true);
    else if (isInf()) { const R = ctx.game.lastResult || {}; banner(weWon ? 'win' : 'lose', endNuke ? 'NUKE' : R.winner === 'ATK' ? 'TEMPS ÉCOULÉ' : 'PLUS AUCUN SURVIVANT', R.winner === 'ATK' ? 'LES SURVIVANTS GAGNENT' : 'LES INFECTÉS GAGNENT', R.winner === 'ATK' ? `<b>${R.survivors}</b> encore debout` : `Dernier survivant : <b>${esc(R.lastSurvivor?.isPlayer ? 'vous' : R.lastSurvivor?.name || '?')}</b>`, 3.2, true); }
    else banner(weWon ? 'win' : 'lose', 'FIN DU MATCH', weWon ? 'VICTOIRE' : 'DÉFAITE', manyTeams() ? (weWon ? `Dernière équipe en vie sur <b>${ctx.game.relays.length}</b>` : `Votre équipe finit <b>${ord(ctx.game.placeOf(ctx.player.team))}</b> sur <b>${ctx.game.relays.length}</b>`) : isEsc() ? `Dernière équipe en vie : encore <b>${Math.max(ctx.game.score.us, ctx.game.score.them)}</b> en jeu` : `Score final <b>${ctx.game?.score?.us ?? 0} — ${ctx.game?.score?.them ?? 0}</b>${endNuke ? ' · <b>NUKE</b>' : ''}`, 3.2, true);
  }
  ctx.classMenu = createClassMenu(ctx, { show: showMenu });
  showMenu('main'); career.start();

  // ---------------------------------------------------------------- feedback: hitmarkers, kills, points
  const anim = (el, frames, opts) => { try { return el.animate(frames, opts); } catch { return null; } };
  ev.on('weapon:fire', () => { me.shots++; kick = Math.min(kick + 5, 18); });
  function hitMark(killed, headshot) {
    const hm = E.hm;
    hm.classList.toggle('kill', !!killed); hm.classList.toggle('hs', !!headshot);
    const s0 = killed ? 1.7 : 1.3, s1 = killed ? 1.1 : 0.9;
    anim(hm, [{ opacity: 1, transform: `scale(${s0}) rotate(45deg)` }, { opacity: 1, transform: `scale(${s1}) rotate(45deg)`, offset: 0.25 },
      { opacity: 0, transform: `scale(${s1}) rotate(45deg)` }], { duration: killed ? 520 : 260, easing: 'ease-out' });
  }
  let shotKill = false, shotHead = false, burst = null; // burst: points of the kills of one and the same instant
  ev.on('weapon:hit', ({ actor, headshot, killed, weapon, also } = {}) => {
    if (!also) { me.hits++; shotKill = shotHead = false; } // also: another body on the way of the same bullet (weapon/pierce.js)
    if (killed && headshot) shotHead = true;
    if (killed || !shotKill) hitMark(killed, headshot || shotHead); shotKill ||= !!killed; // a wound behind a kill keeps the mark of the kill, a kill behind a headshot its gold
    if (!killed) return;
    me.kills++; me.roundKills++; if (headshot) me.hs++;
    const row = document.createElement('div');
    row.className = 'nv-kill-name' + (headshot ? ' hs' : '');
    row.innerHTML = `${ICONS.skull}<span class="lbl">${headshot ? 'TIR À LA TÊTE' : 'ÉLIMINÉ'}</span><span class="who">${esc(actor?.name || 'Ennemi')}</span>`;
    E.kills.prepend(row);
    while (E.kills.children.length > 3) E.kills.lastChild.remove();
    anim(row, [{ opacity: 0, transform: 'translateY(6px) scale(1.15)' }, { opacity: 1, transform: 'none', offset: 0.12 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2200 })
      ?.finished.then(() => row.remove(), () => {});
    const st = (isFfa() || isTdm() || isInf()) && me.roundKills >= 5 ? `SÉRIE DE ${me.roundKills}` : ROUND_STREAK[Math.min(me.roundKills, 5)];
    if (st) {
      const s = document.createElement('div'); s.className = 'nv-kill-streak'; s.textContent = st; E.kills.appendChild(s);
      anim(s, [{ opacity: 0, letterSpacing: '.6em' }, { opacity: 1, letterSpacing: '.3em', offset: 0.15 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 2400 })
        ?.finished.then(() => s.remove(), () => {});
    }
    if (isGun() && weapon === 'knife') { showPoints(0, '', gunBack ? `−1 ARME<small>${esc(actor?.name || 'Ennemi')}</small>` : 'DÉJÀ À LA PREMIÈRE ARME'); return; }
    // several at once (one bullet, one grenade): their points would be drawn on top of each other, so they are added up
    if (burst?.t !== ctx.time) burst = { t: ctx.time, n: 0, hs: 0, el: null };
    burst.el?.remove(); burst.n += headshot && !isTdm() && !isFfa() && !isInf() ? 150 : 100; if (headshot) burst.hs++;
    burst.el = showPoints(burst.n, isInf() && ctx.player.team === 'ATK' ? 'MUNITIONS' : burst.hs > 1 ? `TÊTE ×${burst.hs}` : burst.hs ? 'TÊTE' : '');
  });
  let gunBack = false; ev.on('gun:back', e => { if (e.by?.isPlayer) gunBack = e.back; }); // just before 'weapon:hit'
  function showPoints(n, label = '', text = '') {
    const pt = document.createElement('div');
    pt.className = 'nv-pt';
    pt.innerHTML = text ? text : isGun() ? (ctx.game.scoreOf(ctx.player) < ctx.game.scoreToWin ? gunName(ctx.game.weaponFor(ctx.player)) : '') : `+${n}${label ? `<small>${label}</small>` : ''}`;
    E.points.appendChild(pt);
    anim(pt, [{ opacity: 0, transform: 'translate(-6px, 6px) scale(.7)' }, { opacity: 1, transform: 'scale(1.15)', offset: 0.12 },
      { opacity: 1, transform: 'translateY(-14px)', offset: 0.7 }, { opacity: 0, transform: 'translateY(-26px)' }], { duration: 1300, easing: 'ease-out' })
      ?.finished.then(() => pt.remove(), () => {});
    return pt;
  }

  // ---------------------------------------------------------------- damage direction
  ev.on('player:damaged', ({ amount = 10, fromPos } = {}) => {
    anim(E.flash, [{ opacity: Math.min(0.9, 0.25 + amount / 60) }, { opacity: 0 }], { duration: 420, easing: 'ease-out' });
    if (!fromPos) return;
    // reuse an arc already pointing roughly there, else the oldest
    let slot = dmg.reduce((a, b) => (b.t > a.t ? b : a));
    for (const d of dmg) if (d.from && d.t < 1.4 && Math.hypot(d.from.x - fromPos.x, d.from.z - fromPos.z) < 2.5) { slot = d; break; }
    slot.from = { x: fromPos.x, z: fromPos.z }; slot.t = 0; slot.amp = Math.min(1, 0.55 + amount / 50);
  });
  function updateArcs(dt) {
    const p = ctx.player;
    for (const d of dmg) {
      d.t += dt;
      if (!d.from || d.t > 1.8 || !p) { if (d.from) { op(d.el, 0); d.from = null; } continue; }
      const dx = d.from.x - p.position.x, dz = d.from.z - p.position.z, y = p.yaw || 0;
      const ang = Math.atan2(dx * Math.cos(y) - dz * Math.sin(y), -dx * Math.sin(y) - dz * Math.cos(y));
      const k = d.t < 0.12 ? 1 + (0.12 - d.t) * 2 : 1;
      tf(d.el, `rotate(${(ang * 57.2958).toFixed(1)}deg) scale(${k.toFixed(2)})`);
      op(d.el, d.amp * (d.t < 1 ? 1 : 1 - (d.t - 1) / 0.8));
    }
  }

  // ---------------------------------------------------------------- killfeed / death / tally
  ev.on('actor:killed', ({ killer, victim, headshot, weapon } = {}) => {
    if (!victim) return;
    if (victim.isZombie && !killer?.isPlayer) { if (killer) { let t = tally.get(killer); if (!t) tally.set(killer, t = { kills: 0, deaths: 0 }); t.kills++; } return; } // zombie mode: feed only shows the player's kills
    if (killer && headshot) ex(killer).hs++;
    for (const [a, k] of [[victim, 'deaths'], [killer, 'kills']]) {
      if (!a) continue; let t = tally.get(a); if (!t) tally.set(a, t = { kills: 0, deaths: 0 }); t[k]++;
    }
    const c = a => { const k = squadColor(ctx, a.team); return (isAlly(a) ? 'a' : 'e') + (k ? `" style="color:${k}` : ''); };
    const e = document.createElement('div');
    e.className = 'nv-kf-e' + (killer?.isPlayer || victim.isPlayer ? ' me' : '');
    e.innerHTML = (killer && killer !== victim ? `<span class="${c(killer)}">${esc(killer.name)}</span>${REWARD[weapon] ? REWARD[weapon].icon.replace('<svg', '<svg class="nv-rw"') : ARSENAL[weapon] || weapon === 'knife' || weapon === 'throwknife' ? iconFor(weapon) : ITEM_ICONS[weapon] || ICONS.rifle}` : ITEM_ICONS[weapon] || ICONS.bomb) +
      (headshot ? ICONS.skull : '') + `<span class="${c(victim)}">${esc(victim.name)}</span>`;
    E.kf.appendChild(e);
    while (E.kf.children.length > 6) E.kf.firstChild.remove();
    setTimeout(() => { e.classList.add('gone'); setTimeout(() => e.remove(), 650); }, 5000);
    if (victim.isPlayer) { me.deaths++; killerName = killer?.name || ''; }
  });
  const killerBadge = createBadges(ctx), watchedBadge = createBadges(ctx);
  ev.on('player:died', ({ killer } = {}) => {
    html(E.deathT, killer && !killer.isPlayer ? `Éliminé par ${killerBadge(killer)}<b>${esc(killer.name)}</b>` : killer?.isPlayer ? 'Tué par vous-même' : 'Tué par l\'explosion');
    if (killer?.isZombie) { html(E.deathH, 'Vous revenez quand la vague est repoussée — observez vos coéquipiers'); return; }
    html(E.deathH, killer?.alive ? `Santé restante de l'adversaire : <b>${Math.max(0, Math.round(killer.health))}</b>` : isCtf() || isFfa() || isTdm() || isInf() ? '' : 'Observez vos coéquipiers jusqu\'à la fin de la manche');
    if (isFfa() || isTdm() || isInf()) me.roundKills = 0; // kill streaks count per life
  });

  // ---------------------------------------------------------------- toasts & banners
  // spectator mode: these messages talk to the player, spectate.js has its own
  const watching = () => !!ctx.spectator?.on;
  function toast(msg, kind) { if (!watching()) systemToast(msg, kind); }
  function systemToast(msg, kind = '') {
    const t = document.createElement('div'); t.className = 'nv-toast ' + kind; t.textContent = msg;
    E.toasts.appendChild(t);
    while (E.toasts.children.length > 3) E.toasts.firstChild.remove();
    setTimeout(() => { t.classList.add('gone'); setTimeout(() => t.remove(), 520); }, 2600);
  }
  const zonesHud = inMatch('zonesHud', () => createZonesHud(ctx, root, { toast, points: showPoints }));
  const escHud = inMatch('escHud', () => createEscHud(ctx, root, { toast, banner, points: showPoints, hit: () => hitMark(false, false) }));
  const streaksHud = inMatch('streaksHud', () => createStreaksHud(ctx, root, { toast, keyLabel: keyL }));
  const nukeHud = inMatch('nukeHud', () => createNukeHud(ctx, root));
  const gunHud = inMatch('gunHud', () => createGunHud(ctx, root, { toast }));
  const spectate = inMatch('spectate', () => createSpectate(ctx, root, { esc, stat, extra: ex, say, note: systemToast, keyLabel: keyL }));
  const bq = []; let bTimer = 0, bOn = false;
  function banner(...a) { if (!watching()) say(...a); }
  function say(kind, k, t, s, dur = 2.6, urgent = false) {
    const b = { kind, k, t, s, dur };
    if (urgent) { bq.length = 0; bTimer = 0; }
    bq.push(b);
  }
  function updateBanner(dt) {
    bTimer -= dt;
    if (bTimer > 0) return;
    if (bOn) { E.banner.classList.remove('on'); bOn = false; bTimer = 0.35; return; }
    const b = bq.shift(); if (!b) return;
    E.banner.className = 'nv-banner ' + b.kind;
    E.banner.querySelector('.k').textContent = b.k; E.banner.querySelector('.t').textContent = b.t;
    E.banner.querySelector('.s').innerHTML = b.s || '';
    void E.banner.offsetWidth; E.banner.classList.add('on'); bOn = true; bTimer = b.dur;
  }
  ev.on('hud:toast', ({ text: t } = {}) => t && toast(t));
  ev.on('round:start', ({ round, playerTeam, mode } = {}) => {
    const g = ctx.game, atk = (playerTeam || ctx.player?.team) === 'ATK';
    me.roundKills = 0; killerName = ''; hpGhost = lastHp = 100;
    for (const d of dmg) { d.from = null; op(d.el, 0); }
    if (mode === 'ffa') { banner('gold', 'MÊLÉE GÉNÉRALE', `PREMIER À ${g.scoreToWin}`, `<b>${(ctx.actors || []).length}</b> joueurs, chacun pour soi · <b>${g.rules.KILL}</b> points par élimination`, 3); return; }
    if (mode === 'dom') { banner('gold', 'DOMINATION', `PREMIER À ${g.scoreToWin}`, 'Restez dans les zones <b>A</b>, <b>B</b> et <b>C</b> pour les prendre · <b>1</b> point par seconde et par zone', 3.4); return; }
    if (mode === 'esc') { banner('gold', manyTeams() ? `ESCOUADE · ${g.relays.length} ÉQUIPES` : 'ESCOUADE', 'GARDEZ L\'ANTENNE', `Tant qu'elle tient, votre équipe revient · antennes protégées <b>${g.rules.SETUP} s</b>${g.noKillRewards ? ' · des colis tombent au centre' : ''}`, 4.5); return; }
    if (mode === 'gun') { banner('gold', 'COURSE AUX ARMES', `${g.scoreToWin} ARMES À FINIR`, `<b>${(ctx.actors || []).length}</b> joueurs, chacun pour soi · une élimination = l'arme suivante · au couteau, la victime recule d'une arme`, 3); return; }
    if (mode === 'inf') {
      banner('gold', 'INFECTÉ', `${g.settings.infected > 1 ? g.settings.infected + ' INFECTÉS' : 'UN INFECTÉ'} DANS ${g.rules.PICK} S`, `Trouvez des alliés, puis tenez <b>${settings.infMin} min</b> · tout le monde a l'arme <b>${esc(ARSENAL[g.gun]?.name || '')}</b>`, 4);
      return;
    }
    if (mode === 'tdm') { const n = t => (ctx.actors || []).filter(a => isAlly(a) === t).length; banner('gold', 'MATCH À MORT PAR ÉQUIPE', `PREMIER À ${g.scoreToWin}`, `<b>${n(true)}</b> contre <b>${n(false)}</b> · <b>${g.rules.KILL}</b> points par élimination`, 3); return; }
    if (mode === 'zombie') { banner('alert', 'MODE ZOMBIES', 'TENEZ LA VILLE', 'Ils sortent de la mer, au <b>port</b> — trouvez une position', 2.8); return; }
    const mp = g?.isMatchPoint ? ' · <b>BALLE DE MATCH</b>' : '';
    if (isCtf()) {
      banner(atk ? 'atk' : 'def', `MANCHE ${round ?? g?.round ?? ''} / 3`, atk ? 'CÔTÉ PORT' : 'CÔTÉ CITADELLE',
        `Ramenez le drapeau ${atk ? 'de la citadelle' : 'du port'} à votre base · premier à <b>${g?.capsToWin ?? 3}</b>` + (round === 3 ? ' · <b>MANCHE DÉCISIVE</b>' : mp), 3);
      return;
    }
    banner(atk ? 'atk' : 'def', `MANCHE ${round ?? g?.round ?? ''}`, atk ? 'ATTAQUE' : 'DÉFENSE',
      (() => { const n = (ctx.world?.bombSites || []).map(s => `<b>${s.name}</b>`), last = n.pop() || '<b>A</b>', l = n.length ? n.join(', ') : '';
        return atk ? `Posez la charge sur le site ${l ? l + ' ou ' : ''}${last}` : `Protégez ${l ? 'les sites ' + l + ' et ' : 'le site '}${last}`; })() + mp, 2.8);
  });
  // ---------------------------------------------------------------- infecté
  ev.on('inf:first', ({ actor, count = 1 } = {}) => {
    if (actor?.isPlayer && count > 1) banner('alert', 'PREMIERS INFECTÉS', 'VOUS ÊTES INFECTÉ', `${input?.touchLocked ? 'Tir' : 'Clic'} : couteau · <b>${esc(hintL('KeyV'))}</b> : lancer un couteau · <b>${esc(hintL('KeyG'))}</b> : balise de retour`, 3.8, true);
    else if (actor?.isPlayer) banner('alert', 'PREMIER INFECTÉ', 'VOUS ÊTES INFECTÉ', `Vous gardez votre arme tant que vous êtes seul, ensuite le couteau · <b>${esc(hintL('KeyV'))}</b> : lancer un couteau`, 3.8, true);
    else if (!watching()) banner('alert', count > 1 ? 'PREMIERS INFECTÉS' : 'PREMIER INFECTÉ', count > 1 ? `${count} INFECTÉS` : esc(actor?.name || '').toUpperCase(), `Survivez <b>${settings.infMin} min</b>`, 2.8, true);
  });
  ev.on('inf:bonus', ({ points } = {}) => { if (!watching()) showPoints(points, 'SURVIVANT'); });
  ev.on('inf:turned', ({ actor } = {}) => { if (actor?.isPlayer) banner('alert', 'INFECTÉ', 'VOUS ÊTES INFECTÉ', `${input?.touchLocked ? 'Tir' : 'Clic'} : couteau · <b>${esc(hintL('KeyV'))}</b> : lancer un couteau · <b>${esc(hintL('KeyG'))}</b> : balise de retour`, 3.4, true); });
  ev.on('inf:knife', ({ actor } = {}) => { if (actor?.isPlayer) banner('alert', 'VOUS N\'ÊTES PLUS SEUL', 'COUTEAU SEULEMENT', `${input?.touchLocked ? 'Tir' : 'Clic'} : couteau · <b>${esc(hintL('KeyV'))}</b> : lancer un couteau · <b>${esc(hintL('KeyG'))}</b> : balise de retour`, 3.4, true); });
  ev.on('inf:last', ({ actor } = {}) => {
    if (actor?.isPlayer) banner('alert', 'DERNIER SURVIVANT', 'VOUS ÊTES SEUL', 'Les infectés vous voient sur leur carte. Bougez !', 3.2, true);
    else banner('gold', 'DERNIER SURVIVANT', esc(actor?.name || '').toUpperCase(), 'Sa position est affichée sur votre carte', 3.2, true);
  });
  ev.on('round:end', ({ weWon, reason, mvp, matchOver, caps } = {}) => {
    if (matchOver) return; // match:end shows its own banner
    banner(weWon ? 'win' : 'lose', esc(reason || 'FIN DE MANCHE').toUpperCase(), weWon ? 'MANCHE GAGNÉE' : 'MANCHE PERDUE',
      (isCtf() && caps ? `Captures <b>${caps.us} — ${caps.them}</b>${mvp ? ' · ' : ''}` : '') + (mvp ? `MVP : <b>${esc(mvp.name)}</b>` : ''), 3.2, true);
  });
  ev.on('zombie:wave', ({ wave, count, speed } = {}) => { me.roundKills = 0; banner('alert', `VAGUE ${wave}`, 'ILS ARRIVENT', `<b>${count}</b> zombies · vitesse <b>${(speed / 5.6 * 100).toFixed(0)} %</b> d'un humain`, 2.6, true); });
  ev.on('zombie:cleared', ({ wave, next } = {}) => banner('win', `VAGUE ${wave} REPOUSSÉE`, 'RÉPIT', `Vos coéquipiers tombés reviennent · prochaine vague dans <b>${next}</b> s`, 3, true));
  ev.on('sides:swap', () => isCtf() ? banner('gold', 'NOUVELLE MANCHE', 'CHANGEMENT DE CAMP', 'Les équipes échangent le port et la citadelle', 2.6)
    : banner('gold', 'MI-TEMPS', 'CHANGEMENT DE CAMP', 'Les équipes échangent attaque et défense', 2.6));
  // ---------------------------------------------------------------- capture du drapeau
  const who = a => (a?.isPlayer ? 'Vous' : esc(a?.name || '?'));
  ev.on('flag:taken', ({ team, actor } = {}) => {
    if (actor?.isPlayer) { toast('Vous avez le drapeau ennemi — ramenez-le à votre base !', 'gold'); return; }
    if (team === ctx.player?.team) toast(`${actor?.name || 'Un ennemi'} a pris votre drapeau !`, 'warn');
    else toast(`${actor?.name || 'Un allié'} a pris le drapeau ennemi`, 'gold');
  });
  ev.on('flag:dropped', ({ team } = {}) => toast(team === ctx.player?.team ? 'Votre drapeau est au sol — touchez-le pour le renvoyer' : 'Le drapeau ennemi est au sol !', team === ctx.player?.team ? 'warn' : ''));
  ev.on('flag:returned', ({ team, actor, auto } = {}) => toast(team === ctx.player?.team ? (auto ? 'Votre drapeau est revenu à la base' : `${actor?.isPlayer ? 'Vous avez' : (actor?.name || 'Un allié') + ' a'} renvoyé votre drapeau`) : 'Le drapeau ennemi est revenu à sa base'));
  ev.on('flag:captured', ({ actor, weScored, caps } = {}) => {
    const c = caps || ctx.game?.caps || { us: 0, them: 0 };
    banner(weScored ? 'win' : 'lose', weScored ? 'DRAPEAU CAPTURÉ' : 'DRAPEAU PERDU', weScored ? 'CAPTURE ALLIÉE' : 'CAPTURE ENNEMIE',
      `${who(actor)} · <b>${c.us} — ${c.them}</b>`, 2.4, true);
  });
  ev.on('ctf:overtime', () => banner('gold', 'TEMPS ÉCOULÉ', 'PROLONGATION', 'La prochaine capture l\'emporte', 2.6, true));
  ev.on('ctf:out', ({ actor } = {}) => { if (actor && !actor.isPlayer) toast(`${actor.name} n'a plus de vie`, isAlly(actor) ? 'warn' : ''); });
  ev.on('bomb:planted', ({ site } = {}) => banner('alert', 'ALERTE', 'CHARGE POSÉE', site ? `Site <b>${esc(site)}</b> — ${ctx.player?.team === 'DEF' ? 'désamorcez-la !' : 'défendez-la !'}` : '', 2.4, true));
  ev.on('bomb:defused', () => toast('Charge désamorcée', 'gold'));
  ev.on('bomb:pickup', ({ actor } = {}) => { if (actor?.isPlayer) toast('Vous portez la charge', 'gold'); else if (isAlly(actor)) toast(`${actor.name} porte la charge`); });
  ev.on('bomb:dropped', ({ actor } = {}) => { if (isAlly(actor) || actor?.isPlayer) toast('Charge lâchée !', 'warn'); });

  // ---------------------------------------------------------------- scoreboard
  const sides = () => (watching() ? ['BLEUS', 'ORANGE'] : ['ALLIÉS', 'ENNEMIS']);
  const liveBadge = createBadges(ctx), endBadge = createBadges(ctx);
  // the match that ends, for the ranking of the lobby: best player first
  function lastMatch() {
    const g = ctx.game, solo = isFfa(), all = solo ? g.standings() : ctx.actors.filter(a => !a.isPlayer || !watching()).sort((a, b) => scoreOf(b) - scoreOf(a) || stat(b).kills - stat(a).kills);
    return { map: MAP.id, won: watching() ? null : endWon, list: all.map(a => ({ name: a.name, me: a.isPlayer, kills: stat(a).kills, deaths: stat(a).deaths, score: solo ? g.scoreOf(a) : scoreOf(a) })) };
  }
  const scoreOf = a => stat(a).score ?? stat(a).kills * 100;
  function matchMvp() {
    let best = null;
    for (const a of ctx.actors || []) if (!best || scoreOf(a) > scoreOf(best) || (scoreOf(a) === scoreOf(best) && stat(a).kills > stat(best).kills)) best = a;
    return best && scoreOf(best) > 0 ? best : null;
  }
  // Rows the live board can show without leaving the screen (gap rows included). Row height measured on the last build.
  const SB_TOP = 3; // leaders always listed above the window around the player
  let sbRowH = 0;
  function sbRows(tbEl) {
    const td = tbEl.querySelector('td.n');
    if (td?.offsetHeight) sbRowH = td.offsetHeight + 3; // + border-spacing
    return Math.max(SB_TOP + 6, Math.floor((innerHeight * 0.92 - 130) / (sbRowH || 30)));
  }
  // Mêlée générale: one ranking for everybody, by score
  function buildFfaScoreboard(metaEl, tbEl, final) {
    const g = ctx.game, list = g.standings(), gun = isGun() && !final;
    const row = (a, i) => {
      const s = stat(a), x = extra.get(a) || { assists: 0, hs: 0 }, win = final && a === g.winner;
      return `<tr class="${a.alive || final ? '' : 'dead'} ${a.isPlayer ? 'me' : ''} ${win ? 'mvp' : ''}"><td class="n"><div class="nm"><span class="rk">${i + 1}</span><span class="st"></span>${(final ? endBadge : liveBadge)(a)}<span class="nmt">${esc(a.name)}</span>` +
        `${win ? '<b class="mvpb">VAINQUEUR</b>' : ''}</div></td>` +
        `<td class="num">${s.kills}</td><td class="num">${x.assists}</td><td class="num">${s.deaths}</td><td class="num">${x.hs}</td><td class="num">${Math.round(s.damage || 0)}</td><td class="num sc">${g.scoreOf(a)}</td>${gun ? `<td class="num gw">${gunName(g.weaponFor(a))}</td>` : ''}</tr>`;
    };
    html(metaEl, `PREMIER À <b>${g.scoreToWin}</b> &nbsp; ${watching() ? `BOTS <b>${list.length}</b>` : `VOTRE PLACE <b class="u">${ord(g.placeOf(ctx.player))}</b> / ${list.length}`}` + (final && g.winner ? ` &nbsp; VAINQUEUR <b class="g">${esc(g.winner.name)}</b>` : ''));
    html(tbEl, `<div class="cols ffa"><table class="us"><tr><th class="team">CLASSEMENT${gun ? '' : ' · CHACUN POUR SOI'}</th><th>É</th><th>A</th><th>M</th><th>TÊTE</th><th>DÉG</th><th>${isGun() ? 'ARMES' : 'SCORE'}</th>${gun ? '<th class="gw">EN MAIN</th>' : ''}</tr>${list.map(row).join('')}</table></div>`);
  }
  function buildScoreboard(metaEl = E.sbMeta, tbEl = E.sbTb, final = false) {
    const g = ctx.game, p = ctx.player, actors = ctx.actors || [], mvp = final ? matchMvp() : null, inf = isInf(), tdm = isTdm() || inf, noObj = tdm && !isDom() && !isEsc();
    if (isFfa()) return buildFfaScoreboard(metaEl, tbEl, final);
    const sorted = list => list.sort((a, b) => scoreOf(b) - scoreOf(a) || stat(b).kills - stat(a).kills);
    const mine = a => (inf ? g.isInfected(a) === g.isInfected(p) : isAlly(a)), ours = sorted(actors.filter(mine)), theirs = sorted(actors.filter(a => !mine(a)));
    const row = (a, i) => {
      const s = stat(a), x = extra.get(a) || { assists: 0, hs: 0 }, isMvp = a === mvp;
      return `<tr class="${a.alive || final ? '' : 'dead'} ${a.isPlayer ? 'me' : ''} ${isMvp ? 'mvp' : ''}${squadColor(ctx, a.team) ? ` sq" style="--tc:${squadColor(ctx, a.team)}` : ''}"><td class="n"><div class="nm"><span class="rk">${i + 1}</span><span class="st"></span>${(final ? endBadge : liveBadge)(a)}<span class="nmt">${esc(a.name)}</span>` +
        `${isMvp ? '<b class="mvpb">MVP</b>' : ''}${!final && a.hasBomb && (isAlly(a) || watching()) ? ICONS.bomb : ''}${!final && a.hasFlag ? '<b class="flagb">⚑</b>' : ''}` +
        `${!final && a.ctf ? `<small class="lives${a.ctf.out ? ' out' : ''}">${a.ctf.out ? 'ÉLIMINÉ' : a.ctf.lives + ' VIE' + (a.ctf.lives > 1 ? 'S' : '')}</small>` : ''}</div></td>` +
        `<td class="num">${s.kills}</td><td class="num">${x.assists}</td><td class="num">${s.deaths}</td><td class="num">${x.hs}</td><td class="num">${Math.round(s.damage || 0)}</td>` +
        `${noObj ? '' : `<td class="num">${(s.plants || 0) + (s.defuses || 0) + (s.captures || 0) + (s.returns || 0)}</td>`}<td class="num">${s.mvps || 0}</td><td class="num sc">${scoreOf(a)}</td></tr>`;
    };
    // Live board (Tab) in big battles (40c40): too many rows for the screen, so each column shows the top of the ranking,
    // then a window centred on the player's rank (same ranks on both sides, rows stay aligned), "··· n" rows for the cut parts.
    // The final board shows every row and scrolls to the player instead (toggleEndScores).
    const meIdx = Math.max(0, ours.findIndex(a => a.isPlayer)), cap = final ? Infinity : sbRows(tbEl);
    const gap = n => `<tr class="gap"><td colspan="9">··· ${n} joueur${n > 1 ? 's' : ''}</td></tr>`;
    const rows = list => {
      const L = list.length, all = () => list.map(row).join('');
      if (L <= cap) return all();
      const c = Math.min(meIdx, L - 1), W = cap - SB_TOP - 2, start = Math.max(0, Math.min(c - (W >> 1), L - W));
      const seg = (a, b) => list.slice(a, b).map((x, k) => row(x, a + k)).join('');
      if (start <= SB_TOP + 1) return seg(0, cap - 1) + gap(L - (cap - 1)); // player near the top: no middle cut
      if (start + W >= L - 1) { const from = L - (cap - SB_TOP - 1); return seg(0, SB_TOP) + gap(from - SB_TOP) + seg(from, L); } // near the bottom
      return seg(0, SB_TOP) + gap(start - SB_TOP) + seg(start, start + W) + gap(L - start - W);
    };
    const tbl = (k, name, list) => `<table class="${k}"><tr><th class="team">${name}</th><th>É</th><th>A</th><th>M</th><th>TÊTE</th><th>DÉG</th>${noObj ? '' : '<th>OBJ</th>'}<th>MVP</th><th>SCORE</th></tr>${rows(list)}</table>`;
    const side = t => (isCtf() ? (t === 'DEF' ? 'CITADELLE' : 'PORT') : t === 'DEF' ? 'DÉFENSE' : 'ATTAQUE');
    const lbl = inf ? (g.isInfected(p) ? ['INFECTÉS', 'SURVIVANTS'] : ['SURVIVANTS', 'INFECTÉS']) : final || tdm ? sides() : watching() ? [`BLEUS · ${side(p?.team)}`, `ORANGE · ${side(p?.team === 'ATK' ? 'DEF' : 'ATK')}`] : [`ALLIÉS · ${side(p?.team)}`, `ENNEMIS · ${side(p?.team === 'ATK' ? 'DEF' : 'ATK')}`];
    html(metaEl, (final ? (mvp ? `MVP DU MATCH <b class="g">${esc(mvp.name)}</b> &nbsp; ` : '') : inf ? `TEMPS RESTANT <b>${fmtTime(g.roundTimeLeft)}</b> &nbsp; ` : isEsc() ? 'EN JEU &nbsp; ' : tdm ? `PREMIER À <b>${g.scoreToWin}</b> &nbsp; ` : `MANCHE <b>${g?.round ?? 1}</b> &nbsp; `) +
      `<b class="u">${g?.score?.us ?? 0}</b> — <b class="t">${g?.score?.them ?? 0}</b>` + (isCtf() && !final ? ` &nbsp; CAPTURES <b class="u">${g.caps.us}</b> — <b class="t">${g.caps.them}</b>` : ''));
    html(tbEl, `<div class="cols">${tbl('us', lbl[0], ours)}${tbl('them', lbl[1], theirs)}</div>`);
  }
  function toggleEndScores(on) {
    on = on ?? !E.sbEnd.classList.contains('on');
    if (on) buildScoreboard(E.sbEndMeta, E.sbEndTb, true);
    E.sbEnd.classList.toggle('on', on);
    if (on) { // long list (40c40): open scrolled so the player's row sits in the middle
      const me = E.sbEndTb.querySelector('tr.me'), box = E.sbEnd;
      box.scrollTop = 0;
      if (me && box.scrollHeight > box.clientHeight) box.scrollTop = me.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - me.offsetHeight) / 2;
    }
  }
  const pinEnd = on => { E.sbEnd.dataset.pinned = on ? '1' : ''; toggleEndScores(on); };
  E.sbEnd.querySelector('.nv-sb-x').addEventListener('click', () => pinEnd(false));
  addEventListener('keydown', e => { if (e.code === 'Escape' && E.sbEnd.classList.contains('on')) pinEnd(false); });

  // ---------------------------------------------------------------- per-round reset (restart)
  function resetLocal() {
    tally.clear(); extra.clear(); Object.assign(me, { shots: 0, hits: 0, hs: 0, kills: 0, deaths: 0, roundKills: 0 });
    E.kf.innerHTML = ''; bq.length = 0;
  }

  // ---------------------------------------------------------------- static-ish builders
  let pipsN = -1, aliveSig = '', winsN = -1;
  function buildPips(n) { pipsN = n; E.pips.innerHTML = '<i></i>'.repeat(Math.min(n, 40)); }
  function updateTop() {
    const g = ctx.game, p = ctx.player; if (!g || !p) return;
    cls(root, 'is-zombie', g.mode === 'zombie'); cls(root, 'is-ffa', isFfa()); cls(root, 'is-gun', isGun()); cls(root, 'is-tdm', isTdm()); cls(root, 'is-inf', isInf()); cls(root, 'is-melee', !!ctx.weapon?.def?.melee);
    escHud.update(); zonesHud.update(); // in every mode: it also hides the zones when Domination is left
    if (g.mode === 'zombie') return updateTopZombie(g, p);
    if (isFfa()) return updateTopFfa(g, p);
    if (isTdm()) return updateTopTdm(g);
    if (isInf()) return updateTopInf(g, p);
    const ctf = isCtf();
    const rtw = g.roundsToWin ?? 4;
    if (winsN !== rtw) { winsN = rtw; for (const t of [E.us, E.them]) t.querySelector('.nv-wins').innerHTML = '<i></i>'.repeat(rtw); }
    // CTF: big number = captures of the round, diamonds = rounds won (BO3)
    for (const [el, sc, big] of [[E.us, g.score?.us ?? 0, ctf ? g.caps?.us : null], [E.them, g.score?.them ?? 0, ctf ? g.caps?.them : null]]) {
      text(el.querySelector('.sc'), String(big ?? sc));
      el.querySelectorAll('.nv-wins i').forEach((i, k) => cls(i, 'on', k < sc));
    }
    const sideName = t => (ctf ? (t === 'DEF' ? 'CITADELLE' : 'PORT') : t === 'DEF' ? 'DÉFENSE' : 'ATTAQUE');
    text(E.us.querySelector('.side'), sideName(p.team));
    text(E.them.querySelector('.side'), sideName(p.team === 'DEF' ? 'ATK' : 'DEF'));
    cls(E.flags, 'on', ctf && g.phase !== 'over');
    if (ctf) updateFlags(g, p);
    const actors = ctx.actors || [];
    const ours = actors.filter(isAlly), theirs = actors.filter(a => !isAlly(a));
    const st = a => (a.alive ? 1 : a.ctf?.out ? 2 : 0);
    const sig = ours.map(a => (a.isPlayer ? 'p' : '') + st(a)).join('') + '|' + theirs.map(st).join('');
    if (sig !== aliveSig) {
      aliveSig = sig;
      const ic = (a) => `<span class="${a.alive ? '' : 'dead'} ${a.ctf?.out ? 'out' : ''} ${a.isPlayer ? 'me' : ''}">${ICONS.person}</span>`;
      E.us.querySelector('.nv-alive').innerHTML = ours.map(ic).join('');
      E.them.querySelector('.nv-alive').innerHTML = theirs.map(ic).join('');
    }
    // clock
    const planted = g.bomb?.state === 'planted';
    text(E.rd, ctf ? `MANCHE ${g.round ?? 1} / 3` : `MANCHE ${g.round ?? 1}`);
    cls(E.clock, 'planted', planted);
    if (planted) {
      const bt = Math.max(0, g.bomb.timeLeft ?? 0);
      text(E.bt, bt < 10 ? bt.toFixed(1) : fmtTime(bt));
      cls(E.clock, 'fast', bt < 10);
    }
    const rt = g.roundTimeLeft ?? 0;
    text(E.tm, fmtTime(rt));
    cls(E.tm, 'low', g.phase === 'live' && !planted && rt < (ctf ? 30 : 10));
    const ph = ctf ? ({ freeze: `PRÉPARATION · ${Math.max(1, Math.ceil(g.phaseTimeLeft ?? 0))}`, post: 'FIN DE MANCHE', over: 'FIN DU MATCH' }[g.phase]
      || (g.overtime ? 'PROLONGATION' : g.round === 3 ? `DÉCISIVE · ${g.capsToWin} CAPTURES` : `PREMIER À ${g.capsToWin}`)) : { freeze: `PRÉPARATION · ${Math.max(1, Math.ceil(g.freezeTimeLeft ?? g.phaseTimeLeft ?? 0))}`, post: 'FIN DE MANCHE', over: 'FIN DU MATCH' }[g.phase] || (planted ? `SITE ${g.bomb.site || ''}` : (g.isMatchPoint ? 'BALLE DE MATCH' : ''));
    text(E.ph, ph);
  }

  function updateTopZombie(g, p) {
    const Z = g.zombie, actors = ctx.actors || [], ours = actors.filter(a => !a.isZombie);
    text(E.us.querySelector('.side'), 'ESCOUADE'); text(E.them.querySelector('.side'), 'ZOMBIES');
    text(E.us.querySelector('.sc'), String(ours.filter(a => a.alive).length));
    text(E.them.querySelector('.sc'), String(Z?.remaining ?? 0));
    const sig = 'z' + ours.map(a => (a.isPlayer ? 'p' : '') + (a.alive ? 1 : 0)).join('');
    if (sig !== aliveSig) { aliveSig = sig; E.us.querySelector('.nv-alive').innerHTML = ours.map(a => `<span class="${a.alive ? '' : 'dead'} ${a.isPlayer ? 'me' : ''}">${ICONS.person}</span>`).join(''); E.them.querySelector('.nv-alive').innerHTML = ''; }
    cls(E.clock, 'planted', false);
    const brk = Z?.state === 'break' || g.phase === 'freeze';
    text(E.rd, Z?.wave ? `VAGUE ${Z.wave}` : 'ZOMBIES');
    if (brk && g.phase === 'live') { text(E.tm, fmtTime(Z.timer)); cls(E.tm, 'low', Z.timer < 4); text(E.ph, `PROCHAINE VAGUE`); }
    else if (g.phase === 'freeze') { text(E.tm, fmtTime(g.phaseTimeLeft)); cls(E.tm, 'low', false); text(E.ph, `PRÉPARATION · ${Math.max(1, Math.ceil(g.phaseTimeLeft || 0))}`); }
    else { text(E.tm, String(Z?.remaining ?? 0)); cls(E.tm, 'low', false); text(E.ph, g.phase === 'over' ? 'FIN DE PARTIE' : 'ZOMBIES RESTANTS'); }
  }

  // score with a bar towards the target (modes won at a score)
  function scoreBar(el, name, score, target) {
    text(el.querySelector('.side'), name); text(el.querySelector('.sc'), String(score));
    const k = Math.min(100, score / target * 100).toFixed(1) + '%';
    if (memo(el, 'bar', k)) el.style.setProperty('--k', k);
  }
  function scoreClock(g, title, live) {
    cls(E.clock, 'planted', false); cls(E.flags, 'on', false); cls(E.tm, 'low', false);
    text(E.rd, title); text(E.tm, fmtTime(g.phase === 'freeze' ? g.phaseTimeLeft : g.elapsed));
    text(E.ph, g.phase === 'freeze' ? `PRÉPARATION · ${Math.max(1, Math.ceil(g.phaseTimeLeft || 0))}` : g.phase === 'over' ? 'FIN DU MATCH' : live);
  }
  // Mêlée générale: left = you, right = the best of the others
  function updateTopFfa(g, p) {
    const r = g.rival, me = g.lead; // spectator: the first two
    scoreBar(E.us, me === p ? `VOUS · ${ord(g.placeOf(p))}` : me?.name.toUpperCase() || '—', g.scoreOf(me), g.scoreToWin);
    scoreBar(E.them, r ? r.name.toUpperCase() : '—', g.scoreOf(r), g.scoreToWin);
    if (aliveSig !== 'f') { aliveSig = 'f'; for (const el of [E.us, E.them]) el.querySelector('.nv-alive').innerHTML = ''; }
    if (isGun()) scoreClock(g, 'COURSE AUX ARMES', `${g.scoreToWin} ARMES`);
    else scoreClock(g, 'MÊLÉE GÉNÉRALE', `PREMIER À ${g.scoreToWin}`);
  }

  // Match à mort par équipe: team scores with a bar towards the target, elapsed time (there is no time limit)
  function updateTopTdm(g) {
    const esc = isEsc(), actors = ctx.actors || [], teams = [[E.us, sides()[0], g.score.us, actors.filter(isAlly)], [E.them, sides()[1], g.score.them, actors.filter(a => !isAlly(a))]];
    for (const [el, name, score] of teams) { const n = esc && teams.find(t => t[0] === el)[3].length; scoreBar(el, name, score, esc ? n || 1 : g.scoreToWin); }
    const sig = 't' + teams.map(t => t[3].map(a => (a.isPlayer ? 'p' : '') + (a.alive ? 1 : 0)).join('')).join('|');
    if (sig !== aliveSig) {
      aliveSig = sig;
      for (const [el, , , list] of teams) el.querySelector('.nv-alive').innerHTML = esc && manyTeams() && el === E.them ? '' : list.map(a => `<span class="${a.alive ? '' : 'dead'} ${a.isPlayer ? 'me' : ''}">${ICONS.person}</span>`).join('');
    }
    if (esc) { scoreClock(g, 'ESCOUADE', g.setupLeft > 0 ? `INSTALLATION · ${Math.ceil(g.setupLeft)}` : g.bare ? 'DERNIERS SURVIVANTS' : g.power() > 1 ? `DÉGÂTS ANTENNES ${escHud.times(g.power())}` : manyTeams() ? `${g.relays.filter(r => g.inPlay(r.team)).length} ÉQUIPES EN JEU` : 'DÉTRUISEZ L\'ANTENNE'); return; }
    scoreClock(g, isDom() ? 'DOMINATION' : 'MATCH À MORT', `PREMIER À ${g.scoreToWin}`);
  }

  // Infecté: how many are left on each side (yours on the left), time the survivors still have to hold
  function updateTopInf(g, p) {
    const sick = g.isInfected(p), n = (ctx.actors || []).length || 1, S = g.score;
    scoreBar(E.us, sick ? 'INFECTÉS' : 'SURVIVANTS', S.us, n); scoreBar(E.them, sick ? 'SURVIVANTS' : 'INFECTÉS', S.them, n);
    if (aliveSig !== 'i') { aliveSig = 'i'; for (const el of [E.us, E.them]) el.querySelector('.nv-alive').innerHTML = ''; }
    scoreClock(g, 'INFECTÉ', g.last ? 'DERNIER SURVIVANT' : watching() ? 'TEMPS RESTANT' : sick ? 'ÉLIMINEZ-LES TOUS' : 'TENEZ BON');
    if (g.phase === 'live' && !g.first) { text(E.tm, String(Math.ceil(g.pickLeft))); cls(E.tm, 'low', g.pickLeft < 4); text(E.ph, 'AVANT L\'INFECTION'); }
    else if (g.phase !== 'freeze') { text(E.tm, fmtTime(g.roundTimeLeft)); cls(E.tm, 'low', g.phase === 'live' && g.roundTimeLeft < 30); }
  }

  // CTF: state of both flags + lives left per team, under the score
  function flagState(F, ours) {
    if (!F) return '';
    if (F.state === 'base') return 'À LA BASE';
    if (F.state === 'carried') return F.carrier?.isPlayer ? 'C\'EST VOUS QUI LE PORTEZ' : `PRIS PAR <b>${esc(F.carrier?.name || '?')}</b>`;
    return `AU SOL · <b>${Math.max(0, Math.ceil(F.returnLeft || 0))} s</b>`;
  }
  function updateFlags(g, p) {
    const mine = p.team, theirs = mine === 'ATK' ? 'DEF' : 'ATK', F = g.flags || {};
    for (const [el, team, lbl] of [[E.flagUs, mine, watching() ? 'DRAPEAU BLEU' : 'NOTRE DRAPEAU'], [E.flagThem, theirs, watching() ? 'DRAPEAU ORANGE' : 'DRAPEAU ENNEMI']]) {
      const f = F[team];
      html(el, `<i class="fi">⚑</i><span class="l">${lbl}</span><span class="v">${flagState(f)}</span><span class="lv">VIES <b>${g.livesLeft?.(team) ?? 0}</b></span>`);
      cls(el, 'away', f?.state !== 'base'); cls(el, 'drop', f?.state === 'dropped');
    }
  }
  // death screen: respawn countdown / out of lives
  function updateRespawn(g, p) {
    const s = !g?.started ? null : isFfa() ? p?.ffa : isCtf() ? p?.ctf : isTdm() || isInf() ? p?.[g.mode] : null;
    if (!s || p.alive) { html(E.deathR, ''); text(E.deathK, 'VOUS ÊTES MORT'); return; }
    if (s.out && isEsc()) { text(E.deathK, 'ÉLIMINÉ'); html(E.deathR, 'Votre antenne est détruite : plus de retour. Votre équipe peut encore gagner'); return; }
    if (s.out) { text(E.deathK, 'ÉLIMINÉ POUR LA MANCHE'); html(E.deathR, 'Plus de vie — attendez la manche suivante'); return; }
    text(E.deathK, 'VOUS ÊTES MORT');
    if (s.respawnAt != null) html(E.deathR, `${isInf() && p.team === 'ATK' ? 'Vous rejoignez les infectés' : 'Réapparition'} dans <b>${Math.max(0, ctx.time < s.respawnAt ? (s.respawnAt - ctx.time) : 0).toFixed(1)} s</b>` + (s.lives != null ? ` · ${s.lives} vie${s.lives > 1 ? 's' : ''} restante${s.lives > 1 ? 's' : ''}` : ''));
    else html(E.deathR, '');
  }

  // ---------------------------------------------------------------- ally name tags (projected above heads)
  const tagsEl = $('.nv-tags'), tags = new Map(); // actor -> {el, name, bomb, los, losT}
  const tv = ctx.THREE ? new ctx.THREE.Vector3() : null, eye = ctx.THREE ? new ctx.THREE.Vector3() : null;
  const perksHud = createPerksHud(ctx);
  function updateTags(dt) {
    const cam = ctx.camera, p = ctx.player;
    if (!tv || !cam || !p) return;
    cam.updateMatrixWorld();
    cam.getWorldPosition(eye);
    const W = innerWidth, H = innerHeight, seen = new Set();
    for (const a of watching() ? [] : ctx.actors || []) { // (spectator: hud/spectate.js)
      if (a.isPlayer || !a.alive || !isAlly(a) || !a.position || a === specView?.target) continue;
      seen.add(a);
      let t = tags.get(a);
      if (!t) {
        const el = document.createElement('div'); el.className = 'nv-tag-n';
        el.innerHTML = `<span class="nm"></span><i></i>`; tagsEl.appendChild(el);
        tags.set(a, t = { el, nm: el.firstChild, los: true, losT: Math.random() * 0.2 });
      }
      text(t.nm, a.name || 'Allié'); cls(t.el, 'bomb', !!a.hasBomb); cls(t.el, 'flag', !!a.hasFlag);
      tv.set(a.position.x, a.position.y + (a.height || 1.8) + 0.32, a.position.z);
      const d = tv.distanceTo(eye);
      if ((t.losT -= dt) <= 0) { t.losT = 0.2; t.los = ctx.physics?.lineOfSight ? !!ctx.physics.lineOfSight(eye, tv) : true; }
      tv.project(cam);
      if (tv.z > 1 || tv.z < -1 || Math.abs(tv.x) > 1.2 || Math.abs(tv.y) > 1.2) { op(t.el, 0); continue; }
      const x = (tv.x * 0.5 + 0.5) * W, y = (-tv.y * 0.5 + 0.5) * H;
      const sc = Math.max(0.62, Math.min(1, 14 / Math.max(d, 1)) * 0.38 + 0.62);
      tf(t.el, `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${sc.toFixed(2)})`);
      op(t.el, (t.los ? 1 : 0.5) * (d > 60 ? Math.max(0, 1 - (d - 60) / 20) : 1));
      cls(t.el, 'hid', !t.los);
    }
    for (const [a, t] of tags) if (!seen.has(a)) { t.el.remove(); tags.delete(a); }
  }

  // ---------------------------------------------------------------- frame
  let tAcc = 0;
  function update(dt) {
    padNav.update(dt);
    ff?.update();
    const g = ctx.game, p = ctx.player, w = ctx.weapon;
    tAcc += dt;
    updateBanner(dt);
    if (!g?.started) spectate?.update(0);
    if (menuMode === 'main' && !g?.started) return;
    const alive = !!p?.alive;
    cls(root, 'is-dead', !!g?.started && !alive && g.phase !== 'over');
    updateRespawn(g, p);
    // spectator first-person view (before the name tags: they must be projected with the camera that gets rendered)
    if (!ctx.paused) { try { specView?.update(dt, { killcam: !!killcam?.active, view: watching() ? ctx.spectator.view : null }); } catch (e) { console.warn('[hud] specview', e); } }
    { const sp = !alive ? ctx.player?.spectating : null; const key = sp ? sp.name + '|' + (specView?.mode || '') : '';
      if (key !== lastSpec) { lastSpec = key; html(E.deathCd, sp ? cardArt(cardFor(ctx, sp)) : ''); if (sp) html(E.deathH, `Spectateur : ${watchedBadge(sp)}<b>${esc(sp.name)}</b>${input?.touchLocked ? '' : ` — clic gauche ou Espace : ${isFfa() ? 'joueur' : 'allié'} suivant · V ou clic droit : vue ${specView?.mode === 'fps' ? '3e personne' : 'FPS'}${isFfa() ? '' : ' · maintenir X : avance rapide'}`}`); } }

    // crosshair
    kick = Math.max(0, kick - dt * 60);
    const fov = (ctx.camera?.fov ?? 75) * Math.PI / 360;
    const spread = w?.spread ?? 0.01;
    const gap = Math.min(80, 4 + Math.tan(spread) * (innerHeight / 2) / Math.tan(fov) + kick);
    placeCrosshair(E.xhL, settings.xhDyn ? gap : 6);
    cls(E.xh, 'hidden', !alive || !!w?.reloading || (w?.sprintK ?? 0) > 0.4 || g?.phase === 'over' || g?.phase === 'freeze');
    cls(E.xh, 'aim', !!w?.aiming);

    // reload ring + prompts
    cls(E.reload, 'on', !!w?.reloading);
    if (w?.reloading) E.reloadFg.style.strokeDashoffset = (RC * (1 - (w.reloadProgress || 0))).toFixed(1);
    let pr = '', warn = false;
    if (w && alive && !w.def?.melee) {
      if (w.mag === 0 && w.reserve === 0) { pr = 'PLUS DE MUNITIONS'; warn = true; }
      else if (w.mag === 0 && !w.reloading) pr = `<kbd>${esc(keyL('KeyR'))}</kbd>RECHARGER`;
      else if (!w.reloading && w.mag <= (w.magSize || 30) * 0.2) { pr = 'MUNITIONS FAIBLES'; warn = true; }
    }
    html(E.prompt, pr); cls(E.prompt, 'on', !!pr); cls(E.prompt, 'warn', warn);

    // ammo
    if (w) {
      const ms = w.magSize || 30;
      if (ms !== pipsN) buildPips(ms);
      text(E.wn, w.name || 'NV-4'); if (memo(E.wi, 'w', w.current)) E.wi.innerHTML = iconFor(w.current, 'sm');
      text(E.mag, String(w.mag ?? 0)); text(E.res, ctx.game?.infiniteAmmo ? '∞' : String(w.reserve ?? 0));
      if (memo(E.pips, 'm', w.mag)) [...E.pips.children].forEach((i, k) => i.classList.toggle('e', k >= ms - (w.mag ?? 0) ? false : true));
      cls(E.am, 'low', (w.mag ?? 0) <= ms * 0.25); cls(E.am, 'reloading', !!w.reloading);
    }

    // health
    if (p) {
      const h = Math.max(0, Math.round(p.health ?? 0));
      if (h > lastHp) hpGhost = h;
      lastHp = h;
      hpGhost = hpGhost > h ? Math.max(h, hpGhost - dt * 45) : h;
      text(E.hpNum, String(h)); text(E.hpSt, p.protectedUntil > ctx.time ? 'PROTÉGÉ' : h < 30 ? 'CRITIQUE' : '');
      const st = p.stamina ?? 1; cls(E.stam, 'on', st < 0.995); cls(E.stam, 'low', !!p._winded || st < 0.2); tf(E.stamFill, `scaleX(${st.toFixed(2)})`);
      tf(E.hpFill, `scaleX(${(h / 100).toFixed(3)})`); tf(E.hpGhost, `scaleX(${(hpGhost / 100).toFixed(3)})`);
      cls(E.hp, 'low', h < 30); cls(E.hp, 'mid', h >= 30 && h < 60);
      op(E.vignette, alive && h < 60 ? (60 - h) / 60 * 0.95 : 0);
      cls(E.vignette, 'pulse', alive && h < 30);
      cls(E.bombpill, 'on', alive && (!!p.hasBomb || !!p.hasFlag));
      text(E.bombLb, p.hasFlag ? 'DRAPEAU' : 'BOMBE'); cls(E.bombpill, 'flag', !!p.hasFlag);
      cls(E.lamp, 'on', alive && !!ctx.world?.night); cls(E.lamp, 'lit', !!p.lampOn);
    }

    // use / plant / defuse
    if (g) {
      const prog = g.useProgress || 0, lab = (g.useLabel || '').replace('Maintenir E ', input?.touchLocked ? 'Maintenir le bouton ' : `Maintenir ${keyL('KeyE')} `);
      text(E.useLab, lab); cls(E.useLab, 'on', !!lab && alive);
      cls(E.useBar, 'on', prog > 0); cls(E.useBar, 'def', g.useAction === 'defuse');
      if (prog > 0) { tf(E.useFill, `scaleX(${prog.toFixed(3)})`); text(E.usePct, Math.floor(prog * 100) + ' %'); }
      // freeze countdown
      const fz = g.phase === 'freeze';
      cls(E.freeze, 'on', fz); cls(root, 'is-freeze', fz);
      if (fz) text(E.freezeN, String(Math.max(1, Math.ceil(g.freezeTimeLeft ?? g.phaseTimeLeft ?? 0))));
      updateTop();
      if (g.phase === 'over' && !ending && input?.locked && tAcc > 0 && !matchExitScheduled) { matchExitScheduled = true; setTimeout(() => input.locked && input.exitLock(), 3600); } // mouse taken again on the end screen
      if (g.phase !== 'over') matchExitScheduled = false;
    }

    // scoreboard
    const tab = !!input?.scoreboard, showSb = tab && !ctx.paused;
    cls(E.sb, 'on', showSb);
    if (showSb && (sbTimer -= dt) <= 0) { sbTimer = 0.25; buildScoreboard(); }
    if (menuMode === 'end' && memo(E.sbEnd, 'tab', tab)) { if (tab) toggleEndScores(true); else if (!E.sbEnd.dataset.pinned) toggleEndScores(false); }

    updateArcs(dt);
    updateTags(dt); perksHud.update(dt);
    nukeHud.update(); updateEnding(); startRoundCam(); killcam?.update(dt); endRoundCam(); // both views move the camera: the replay has the last word
    if (!ctx.paused || menuMode !== 'main') minimap?.update?.(dt);
    bigmap?.update?.(dt);
    spectate.update(dt); // last: names and lines follow the final camera
    streaksHud.update(); gunHud.update();
    if (memo(root, 'bigmap', !!bigmap?.open)) root.classList.toggle('is-bigmap', !!bigmap?.open);
  }
  let matchExitScheduled = false;

  return { update, toast, banner, showMenu, killcam, menu, lobby, get coversScene() { return menu.covers; } };
}
