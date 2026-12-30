// Player's classes, outside the modes that impose their weapon: five of them, each with a name, a primary
// weapon and a pistol with their attachments (attachments.js: `attach` and `attach2`), a lethal and a tactical item (gear/items.js), three kill streak rewards (game/streakInfo.js), three perks (gear/perks.js).
// Edited and chosen in the menu (hud/classes.js), also during
// a game, over the match (hud/classmenu.js). Two slots are open from the start, the three others come with the weapon they are made for (slotLock). Remembered in localStorage 'nova.classes'. The choice applies at every round start / respawn.
// Locked by the level of the player and of each weapon (career/unlocks.js): a class asking for a locked weapon carries a stand-in until then. `classes`,
// `current` and `active` are what can be played; `wanted(i)` is the class as saved.
// API: ctx.weapon.loadout = { classes, index, current, active (the class of this life), select(i), edit(i, patch), slotLock(i), on (classes
// are used by the mode being played), items, primary, setPrimary(id), icon(id), pistolFor(team) }
// Event 'loadout:change' {index, primary}. Also draws the two weapon slots above the ammo panel (1 / 2).
import { TOUCH } from '../core/device.js';
import { DEFAULT_PISTOL } from './arsenal.js';
import { iconFor } from '../hud/weaponicons.js';
import { SLOTS, cleanAttach } from './attachments.js';
import { classAt, playerLevel, weaponLevel, attachLevel, gunOf } from '../career/unlocks.js';
import { cleanPicks } from '../game/streakInfo.js';
import { LETHALS, TACTICALS } from '../gear/items.js';
import { PERK_SLOTS, perksIn, perksOf, perkLevel } from '../gear/perks.js';

const KEY = 'nova.classes', OLD = 'nova.weapon'; // OLD: the single weapon chosen before the classes existed
export const PRIMARIES = ['rifle', 'kr7', 'c2', 'faucon', 'mistral', 'trident', 'frelon', 'vega', 'guepard', 'rafale', 'vipere', 'murene', 'brisant', 'tonnerre', 'enclume', 'rempart', 'sr3', 'orage', 'sniper', 'colosse'];
export const PISTOLS = ['p9', 'g45', 'm50', 'lynx', 'guepe'];
export const NAME_MAX = 16;
const HELD = [['primary', 'attach'], ['secondary', 'attach2']]; // the two weapons and their attachments
export const DEFAULTS = [
  { name: 'Assaut', primary: 'rifle', secondary: 'p9', lethal: 'frag', tactical: 'flash', second: 'frelon', perk1: 'pilleur', perk2: 'resistance', perk3: 'instinct', streaks: ['drone', 'supply', 'strike'] },
  { name: 'Éclaireur', primary: 'frelon', secondary: 'g45', lethal: 'sticky', tactical: 'stim', second: 'rifle', perk1: 'sprinteur', perk2: 'assassin', perk3: 'silence', streaks: ['drone', 'rcxd', 'lightning'] },
  { name: 'Tireur', primary: 'sr3', secondary: 'm50', lethal: 'claymore', tactical: 'sensor', second: 'frelon', perk1: 'pilleur', perk2: 'assassin', perk3: 'silence', streaks: ['drone', 'strike', 'heli'] },
  { name: 'Défense', primary: 'enclume', secondary: 'p9', lethal: 'claymore', tactical: 'smoke', second: 'frelon', perk1: 'pilleur', perk2: 'resistance', perk3: 'instinct', streaks: ['supply', 'vest', 'heli'] },
  { name: 'Rupture', primary: 'brisant', secondary: 'g45', lethal: 'knife', tactical: 'beacon', second: 'rifle', perk1: 'sprinteur', perk2: 'resistance', perk3: 'silence', streaks: ['rcxd', 'vest', 'pack'] },
];
// order on screen: the slots open from the start, then the others as they come. The index of a slot, saved, never changes
export const SLOT_ORDER = DEFAULTS.map((_, i) => i).sort((a, b) => weaponLevel(DEFAULTS[a].primary) - weaponLevel(DEFAULTS[b].primary) || a - b);
export const pistolFor = team => DEFAULT_PISTOL[team] || 'p9';
const FIELDS = { primary: PRIMARIES, secondary: PISTOLS, lethal: LETHALS, tactical: TACTICALS, second: PRIMARIES, ...Object.fromEntries(Object.keys(PERK_SLOTS).map(s => [s, perksIn(s).map(p => p.id)])) };
const cleanName = v => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
// a saved class with an unknown item (other version of the game) falls back on the default one, field by field
const clean = (c, d) => { const o = { name: cleanName(c?.name) || d.name }; for (const f in FIELDS) o[f] = FIELDS[f].includes(c?.[f]) ? c[f] : d[f]; o.attach = cleanAttach(c?.attach); o.attach2 = cleanAttach(c?.attach2); o.attach3 = cleanAttach(c?.attach3); o.streaks = cleanPicks(c?.streaks, d.streaks); return o; };
function load() {
  let s = null, old = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); old = localStorage.getItem(OLD); } catch { /* private mode or damaged */ }
  const classes = DEFAULTS.map((d, i) => clean(s?.list?.[i], d));
  if (!s && PRIMARIES.includes(old)) classes[0].primary = old;
  return { classes, index: DEFAULTS[s?.index] ? s.index : 0 };
}

const CSS = `
  .nv-classhint, .nv-slots { position: fixed; z-index: 6; font-family: var(--f-ui, 'Barlow Condensed', 'Arial Narrow', sans-serif); color: #e9eef3; pointer-events: none; }
  .nv-classhint { left: 50%; bottom: 20px; transform: translateX(-50%); padding: 3px 12px 4px; font-size: 16px; white-space: nowrap; background: rgba(7,12,19,.62); opacity: 0; transition: opacity .2s; }
  .nv-classhint.on { opacity: 1; } .nv-classhint b { font-weight: 700; } .nv-classhint kbd { font: 600 13px/18px var(--f-num, 'Rajdhani', monospace); display: inline-block; min-width: 18px; text-align: center; margin-left: 10px; border: 1px solid rgba(255,255,255,.4); border-radius: 3px; }
  .nv-slots { right: 20px; bottom: 178px; display: none; gap: 6px; }
  .nv-slots.on { display: flex; }
  .nv-slots .s { display: flex; align-items: center; gap: 7px; padding: 4px 9px; background: rgba(7,12,19,.55); font-size: 13px; font-weight: 700; letter-spacing: .05em; opacity: .62; }
  .nv-slots .s.sel { opacity: 1; box-shadow: inset 0 -2px 0 #40d9ff; }
  .nv-slots svg { width: 38px; height: 16px; }
  .nv-slots kbd { font: 600 12px/16px var(--f-num, 'Rajdhani', monospace); min-width: 16px; text-align: center; border: 1px solid rgba(255,255,255,.4); border-radius: 3px; }`;

// defs = WEAPONS (weapon/index.js); onPick() is called when the chosen class changes, weapon = the ctx.weapon object
export function createLoadout(ctx, defs, weapon, onPick) {
  let { classes: saved, index } = load(), profile = null;
  // weapon that opens a slot: the one it is made for, or the one the player already put in it if it comes sooner
  const keyOf = i => [DEFAULTS[i].primary, saved[i].primary].sort((a, b) => weaponLevel(a) - weaponLevel(b))[0], opensAt = i => weaponLevel(keyOf(i));
  const shut = i => opensAt(i) > playerLevel(profile), at = () => (shut(index) ? 0 : index); // the first slot is always open
  const playable = () => saved.map((c, i) => classAt(c, profile, opensAt(i)));
  let classes = playable();
  let active = { ...classes[at()] }, slotKey = '', hintKey = '';
  const items = PRIMARIES.map(id => { const d = defs[id]; return { id, name: d.name, label: d.label, blurb: d.blurb, cat: d.cat }; });
  const hint = document.createElement('div'); hint.className = 'nv-classhint'; // how to change, while there is time for it
  const slots = document.createElement('div'); slots.className = 'nv-hud nv-slots';
  const css = document.createElement('style'); css.textContent = CSS;
  document.body.append(css, hint, slots); // not #hud: the HUD rewrites its own markup after we are created
  const announce = () => { onPick(); ctx.events.emit('loadout:change', { index: at(), primary: classes[at()].primary }); };
  const changed = () => {
    classes = playable();
    try { localStorage.setItem(KEY, JSON.stringify({ index, list: saved })); } catch { /* private mode */ }
    announce();
  };
  // another profile, a new level of the player or of a weapon: the life being played keeps its weapons
  const relevel = (p = profile) => { profile = p; classes = playable(); announce(); };
  ctx.events.on('career:profile', e => relevel(e.profile)); ctx.events.on('career:level', () => relevel()); ctx.events.on('career:weapon', () => relevel());
  const api = {
    items, pistolFor, icon: iconFor,
    get classes() { return classes; }, get index() { return at(); }, get current() { return classes[at()]; },
    get active() { return active; },
    get level() { return playerLevel(profile); }, get profile() { return profile; },
    wanted: i => (classes[i].double ? { ...saved[i], secondary: saved[i].second, attach2: saved[i].attach3 } : saved[i]),
    // null when the slot is open, else { need, have, weapon: the one it comes with }
    slotLock: i => (shut(i) ? { need: opensAt(i), have: playerLevel(profile), weapon: keyOf(i) } : null),
    slotOf: weapon => { const i = SLOT_ORDER.find(k => opensAt(k) > 1 && keyOf(k) === weapon); return i === undefined ? null : classes[i]; }, // class that comes with a weapon
    // level still to be reached, 0 when available: by the player for a weapon, by the weapon for one of its attachments
    lockOf: (id, gun = null) => { const n = gun ? attachLevel(gun, id) : weaponLevel(id); return n > (gun ? gunOf(profile, gun).level : playerLevel(profile)) ? n : 0; },
    // a mode may impose the weapon (game.weaponFor)
    get on() { return !ctx.game?.weaponFor; },
    begin() { active = { ...classes[at()] }; return active; }, // a new life starts with the chosen class
    select(i) { if (!classes[i] || shut(i) || i === index) return; index = i; changed(); },
    edit(i, patch) {
      if (!saved[i] || shut(i) || [patch.primary, patch.secondary].some(id => id && api.lockOf(id)) || perksOf(patch).some(id => perkLevel(id) > playerLevel(profile)) || HELD.some(([w, a]) => Object.values(patch[a] || {}).some(id => id && api.lockOf(id, classes[i][w])))) return;
      const p = { ...patch }; // a place left as it was keeps the locked attachment it is waiting for
      const was = api.wanted(i);
      for (const [, a] of HELD) if (p[a]) p[a] = Object.fromEntries(SLOTS.map(([s]) => [s, (p[a][s] || null) === classes[i][a][s] ? was[a][s] : p[a][s]]));
      if (classes[i].double) for (const [seen, kept] of [['secondary', 'second'], ['attach2', 'attach3']]) if (seen in p) { p[kept] = p[seen]; delete p[seen]; }
      const c = clean({ ...saved[i], ...p }, DEFAULTS[i]);
      if (Object.keys(c).every(k => JSON.stringify(c[k]) === JSON.stringify(saved[i][k]))) return;
      saved[i] = c; changed();
    },
    get primary() { return classes[at()].primary; },
    setPrimary(id) { if (PRIMARIES.includes(id)) api.edit(at(), { primary: id }); },
    update() {
      const g = ctx.game, p = ctx.player, play = !!g?.started && !ctx.paused && api.on && !ctx.spectator?.on;
      const want = play && !TOUCH && !ctx.input.browsing && !ctx.replay && (p.alive ? g.phase === 'freeze' : g.phase === 'live') && !!ctx.classMenu?.available, said = want ? `${at()}|${classes[at()].name}|${ctx.input.binds.label('KeyP')}` : '';
      if (said !== hintKey) { hintKey = said; hint.classList.toggle('on', want); if (want) { hint.innerHTML = 'Classe <b></b> <kbd></kbd> changer'; hint.children[0].textContent = classes[at()].name; hint.children[1].textContent = ctx.input.binds.label('KeyP'); } }
      // weapon slots
      const s = play && p.alive && g.phase !== 'over' ? weapon.slots : null, key = s ? `${s.primary}|${s.secondary}|${weapon.current}` : '';
      if (key === slotKey) return; slotKey = key;
      slots.classList.toggle('on', !!s);
      if (s) slots.innerHTML = [s.primary, s.secondary].map((id, i) => `<div class="s${id === weapon.current ? ' sel' : ''}"><kbd>${i + 1}</kbd>${iconFor(id)}${defs[id].name}</div>`).join('');
    },
  };
  return api;
}
