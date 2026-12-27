// Player's classes, outside the modes that impose their weapon: five of them, each with a name, a primary
// weapon and its attachments (attachments.js), a pistol, a lethal and a tactical item (gear/items.js), three kill streak rewards (game/streakInfo.js). Edited in the menu (hud/classes.js), chosen there or in the
// in-game picker (round countdown, and while waiting to respawn: wheel, ← → , left click during the countdown, D-pad).
// Remembered in localStorage 'nova.classes'. The choice applies at every round start / respawn.
// Locked by the level of the player and of each weapon (career/unlocks.js): a class asking for a locked weapon carries a stand-in until then. `classes`,
// `current` and `active` are what can be played; `wanted(i)` is the class as saved.
// API: ctx.weapon.loadout = { classes, index, current, active (the class of this life), select(i), edit(i, patch), on (classes
// are used by the mode being played), items, primary, setPrimary(id), icon(id), pistolFor(team) }
// Event 'loadout:change' {index, primary}. Also draws the two weapon slots above the ammo panel (1 / 2).
import { TOUCH } from '../core/device.js';
import { DEFAULT_PISTOL } from './arsenal.js';
import { iconFor } from '../hud/weaponicons.js';
import { ATTACH, SLOTS, cleanAttach, fitAttach } from './attachments.js';
import { classAt, playerLevel, weaponLevel, attachLevel, gunOf } from '../career/unlocks.js';
import { cleanPicks } from '../game/streakInfo.js';
import { ITEMS, LETHALS, TACTICALS, ITEM_ICONS } from '../gear/items.js';

const KEY = 'nova.classes', OLD = 'nova.weapon'; // OLD: the single weapon chosen before the classes existed
export const PRIMARIES = ['rifle', 'kr7', 'c2', 'faucon', 'mistral', 'frelon', 'vega', 'guepard', 'rafale', 'vipere', 'brisant', 'tonnerre', 'enclume', 'rempart', 'sr3', 'orage', 'sniper', 'colosse'];
export const PISTOLS = ['p9', 'g45', 'm50', 'lynx', 'guepe'];
export const NAME_MAX = 16;
export const DEFAULTS = [
  { name: 'Assaut', primary: 'rifle', secondary: 'p9', lethal: 'frag', tactical: 'flash', streaks: ['drone', 'supply', 'strike'] },
  { name: 'Éclaireur', primary: 'frelon', secondary: 'g45', lethal: 'sticky', tactical: 'stim', streaks: ['drone', 'rcxd', 'lightning'] },
  { name: 'Tireur', primary: 'sniper', secondary: 'm50', lethal: 'claymore', tactical: 'sensor', streaks: ['drone', 'strike', 'heli'] },
  { name: 'Défense', primary: 'enclume', secondary: 'p9', lethal: 'claymore', tactical: 'smoke', streaks: ['supply', 'vest', 'heli'] },
  { name: 'Rupture', primary: 'brisant', secondary: 'g45', lethal: 'knife', tactical: 'beacon', streaks: ['rcxd', 'vest', 'pack'] },
];
export const pistolFor = team => DEFAULT_PISTOL[team] || 'p9';
const FIELDS = { primary: PRIMARIES, secondary: PISTOLS, lethal: LETHALS, tactical: TACTICALS };
const cleanName = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
// a saved class with an unknown item (other version of the game) falls back on the default one, field by field
const clean = (c, d) => { const o = { name: cleanName(c?.name) || d.name }; for (const f in FIELDS) o[f] = FIELDS[f].includes(c?.[f]) ? c[f] : d[f]; o.attach = cleanAttach(c?.attach); o.streaks = cleanPicks(c?.streaks, d.streaks); return o; };
function load() {
  let s = null, old = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); old = localStorage.getItem(OLD); } catch { /* private mode or damaged */ }
  const classes = DEFAULTS.map((d, i) => clean(s?.list?.[i], d));
  if (!s && PRIMARIES.includes(old)) classes[0].primary = old;
  return { classes, index: DEFAULTS[s?.index] ? s.index : 0 };
}

const CSS = `
  .nv-loadout, .nv-slots { position: fixed; z-index: 6; font-family: var(--f-ui, 'Barlow Condensed', 'Arial Narrow', sans-serif); color: #e9eef3; }
  .nv-loadout { left: 50%; bottom: 206px; transform: translate(-50%, 12px); display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(960px, 94vw);
    visibility: hidden; opacity: 0; pointer-events: none; transition: opacity .2s, transform .2s, visibility .2s; }
  .nv-loadout.on { visibility: visible; opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .nv-loadout.dead { bottom: 12px; } /* one line above the cards: clear of the killcam panel */
  .nv-loadout.dead .t { display: none; } .nv-loadout.dead .h { order: -1; }
  .nv-loadout .t { font-size: 13px; letter-spacing: .32em; color: rgba(233,238,243,.85); font-weight: 600; text-shadow: 0 1px 3px #000; }
  .nv-loadout .row { display: grid; grid-template-columns: repeat(${DEFAULTS.length}, 1fr); gap: 6px; width: 100%; }
  .nv-loadout .c { padding: 7px 10px 8px; background: rgba(7,12,19,.72); cursor: pointer; border: 1px solid rgba(255,255,255,.08); min-width: 0; }
  .nv-loadout .c:hover { background: rgba(20,32,46,.85); }
  .nv-loadout .c.sel { background: rgba(20,62,78,.88); box-shadow: inset 0 0 0 1px rgba(64,217,255,.85); }
  .nv-loadout .n { font-size: 17px; font-weight: 700; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nv-loadout .g { display: flex; align-items: center; gap: 8px; margin-top: 4px; color: rgba(233,238,243,.78); } .nv-loadout .sel .g { color: #fff; }
  .nv-loadout .g .wpn-ico { flex: 1; min-width: 0; height: 30px; } .nv-loadout .g .nv-ico { flex: none; width: 15px; height: 20px; }
  .nv-loadout .h { font-size: 15px; letter-spacing: .03em; color: #e9eef3; background: rgba(7,12,19,.62); padding: 2px 12px; text-align: center; }
  .nv-loadout .h b { color: #40d9ff; font-weight: 700; }
  .nv-slots { right: 20px; bottom: 178px; display: none; gap: 6px; pointer-events: none; }
  .nv-slots.on { display: flex; }
  .nv-slots .s { display: flex; align-items: center; gap: 7px; padding: 4px 9px; background: rgba(7,12,19,.55); font-size: 13px; font-weight: 700; letter-spacing: .05em; opacity: .62; }
  .nv-slots .s.sel { opacity: 1; box-shadow: inset 0 -2px 0 #40d9ff; }
  .nv-slots svg { width: 38px; height: 16px; }
  .nv-slots kbd { font: 600 12px/16px var(--f-num, 'Rajdhani', monospace); min-width: 16px; text-align: center; border: 1px solid rgba(255,255,255,.4); border-radius: 3px; }
  @media (max-width: 760px) { .nv-loadout .g .nv-ico { display: none; } .nv-loadout .n { font-size: 13px; } .nv-loadout .c { padding: 5px 6px; } }`;

// defs = WEAPONS (weapon/index.js); onPick() is called when the chosen class changes, weapon = the ctx.weapon object
export function createLoadout(ctx, defs, weapon, onPick) {
  let { classes: saved, index } = load(), profile = null, classes = saved.map(c => classAt(c, profile));
  let active = { ...classes[index] }, open = false, dead = false, slotKey = '';
  const items = PRIMARIES.map(id => { const d = defs[id]; return { id, name: d.name, label: d.label, blurb: d.blurb, cat: d.cat }; });
  const el = document.createElement('div'); el.className = 'nv-loadout';
  el.innerHTML = `<style>${CSS}</style><div class="t">CHOIX DE LA CLASSE</div>
  <div class="row">${classes.map((_, i) => `<div class="c" data-i="${i}" data-sfx><div class="n"></div><div class="g"></div></div>`).join('')}</div>
  <div class="h"></div>`;
  const slots = document.createElement('div'); slots.className = 'nv-hud nv-slots';
  document.body.append(el, slots); // not #hud: the HUD rewrites its own markup after we are created
  const cards = [...el.querySelectorAll('.c')], hint = el.querySelector('.h');
  const worn = k => { const f = fitAttach(k.primary, k.attach), l = SLOTS.map(([s]) => f[s]).filter(Boolean); return l.length ? ` (${l.map(a => ATTACH[a].name.toLowerCase()).join(', ')})` : ''; };
  const paint = () => {
    cards.forEach((c, i) => {
      const k = classes[i]; c.classList.toggle('sel', i === index);
      c.firstChild.textContent = k.name; c.lastChild.innerHTML = iconFor(k.primary) + ITEM_ICONS[k.lethal] + ITEM_ICONS[k.tactical];
    });
    const k = classes[index];
    hint.innerHTML = `${dead ? 'À la réapparition : ' : ''}<b>${defs[k.primary].name}</b>${worn(k)} · ${defs[k.secondary].name} · ${ITEMS[k.lethal].name} · ${ITEMS[k.tactical].name} (${TOUCH ? 'touchez une classe' : dead ? 'molette ou ← →' : 'molette, clic ou ← →'})`;
  };
  const announce = () => { paint(); onPick(); ctx.events.emit('loadout:change', { index, primary: classes[index].primary }); };
  const changed = () => {
    classes = saved.map(c => classAt(c, profile));
    try { localStorage.setItem(KEY, JSON.stringify({ index, list: saved })); } catch { /* private mode */ }
    announce();
  };
  // another profile, a new level of the player or of a weapon: the life being played keeps its weapons
  const relevel = (p = profile) => { profile = p; classes = saved.map(c => classAt(c, profile)); announce(); };
  ctx.events.on('career:profile', e => relevel(e.profile)); ctx.events.on('career:level', () => relevel()); ctx.events.on('career:weapon', () => relevel());
  const api = {
    items, pistolFor, icon: iconFor,
    get classes() { return classes; }, get index() { return index; }, get current() { return classes[index]; },
    get active() { return active; },
    get level() { return playerLevel(profile); }, get profile() { return profile; },
    wanted: i => saved[i],
    // level still to be reached, 0 when available: by the player for a weapon, by the weapon for one of its attachments
    lockOf: (id, gun = null) => { const n = gun ? attachLevel(gun, id) : weaponLevel(id); return n > (gun ? gunOf(profile, gun).level : playerLevel(profile)) ? n : 0; },
    get open() { return open; },
    // a mode may impose the weapon (game.weaponFor)
    get on() { return !ctx.game?.weaponFor; },
    begin() { active = { ...classes[index] }; return active; }, // a new life starts with the chosen class
    select(i) { if (!classes[i] || i === index) return; index = i; changed(); },
    edit(i, patch) {
      if (!saved[i] || [patch.primary, patch.secondary].some(id => id && api.lockOf(id)) || Object.values(patch.attach || {}).some(id => id && api.lockOf(id, classes[i].primary))) return;
      const p = { ...patch }, was = classes[i].attach; // a place left as it was keeps the locked attachment it is waiting for
      if (p.attach) p.attach = Object.fromEntries(SLOTS.map(([s]) => [s, (p.attach[s] || null) === was[s] ? saved[i].attach[s] : p.attach[s]]));
      const c = clean({ ...saved[i], ...p }, DEFAULTS[i]);
      if (Object.keys(c).every(k => JSON.stringify(c[k]) === JSON.stringify(saved[i][k]))) return;
      saved[i] = c; changed();
    },
    get primary() { return classes[index].primary; },
    setPrimary(id) { if (PRIMARIES.includes(id)) api.edit(index, { primary: id }); },
    update() {
      const g = ctx.game, p = ctx.player, play = !!g?.started && !ctx.paused && api.on && !ctx.spectator?.on;
      const life = g?.mode === 'ctf' ? p.ctf : null; // the only one with a limited number of lives
      const wait = play && !p.alive && g.phase === 'live' && g.mode !== 'sd' && !life?.out; // modes with respawns
      const want = wait || (play && p.alive && g.phase === 'freeze');
      if (want && wait !== dead) { dead = wait; el.classList.toggle('dead', dead); paint(); }
      if (want !== open) { open = want; el.classList.toggle('on', open); }
      // weapon slots
      const s = play && p.alive && g.phase !== 'over' ? weapon.slots : null, key = s ? `${s.primary}|${s.secondary}|${weapon.current}` : '';
      if (key === slotKey) return; slotKey = key;
      slots.classList.toggle('on', !!s);
      if (s) slots.innerHTML = [s.primary, s.secondary].map((id, i) => `<div class="s${id === weapon.current ? ' sel' : ''}"><kbd>${i + 1}</kbd>${iconFor(id)}${defs[id].name}</div>`).join('');
    },
  };
  const step = d => api.select((index + d + classes.length) % classes.length);
  const can = () => open && !ctx.paused;
  for (const c of cards) c.addEventListener('click', e => { e.stopPropagation(); if (can()) api.select(+c.dataset.i); });
  addEventListener('keydown', e => {
    if (!can() || e.repeat) return;
    // D-pad ← → reach us as synthetic 1 / 2 (core/gamepad.js); on the keyboard 1 / 2 stay the weapon slots
    const c = e.isTrusted ? e.code : { Digit1: 'ArrowLeft', Digit2: 'ArrowRight' }[e.code];
    if (c === 'ArrowLeft') step(-1); else if (c === 'ArrowRight') step(1);
  });
  addEventListener('wheel', e => { if (can() && ctx.input.locked && e.deltaY) step(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  // dead: a click goes to the next teammate watched
  addEventListener('mousedown', e => { if (can() && !dead && ctx.input.locked && !ctx.input.touchLocked && e.button === 0) step(1); });
  paint();
  return api;
}
