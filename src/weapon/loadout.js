// Player's equipment outside Compétitif: a primary weapon of his choice (every primary of the arsenal) + the basic pistol
// of his side. The choice is remembered (localStorage 'nova.weapon') and applies at every round start / respawn.
// API (menus, other modes): ctx.weapon.loadout = { items, primary, setPrimary(id), icon(id), pistolFor(team) }, event
// 'loadout:change' {primary}. This file also draws the in-game picker (round countdown, and while waiting to respawn:
// wheel, ← → , left click during the countdown, D-pad) and the two weapon slots above the ammo panel (1 / 2).
import { DEFAULT_PISTOL } from './arsenal.js';
import { iconFor } from '../hud/weaponicons.js';

const KEY = 'nova.weapon';
export const PRIMARIES = ['rifle', 'kr7', 'c2', 'frelon', 'vega', 'brisant', 'enclume', 'sr3', 'sniper'];
export const pistolFor = team => DEFAULT_PISTOL[team] || 'p9';
export function loadPref() { try { const v = localStorage.getItem(KEY); return PRIMARIES.includes(v) ? v : PRIMARIES[0]; } catch { return PRIMARIES[0]; } }
function savePref(v) { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } }

const CSS = `
  .nv-loadout, .nv-slots { position: fixed; z-index: 6; font-family: var(--f-ui, 'Barlow Condensed', 'Arial Narrow', sans-serif); color: #e9eef3; }
  .nv-loadout { left: 50%; bottom: 206px; transform: translate(-50%, 12px); display: flex; flex-direction: column; align-items: center; gap: 8px; width: min(1080px, 94vw);
    visibility: hidden; opacity: 0; pointer-events: none; transition: opacity .2s, transform .2s, visibility .2s; }
  .nv-loadout.on { visibility: visible; opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .nv-loadout.dead { bottom: 12px; width: min(960px, 94vw); } /* one line above the cards: clear of the killcam panel */
  .nv-loadout.dead .t { display: none; } .nv-loadout.dead .h { order: -1; }
  .nv-loadout .t { font-size: 13px; letter-spacing: .32em; color: rgba(233,238,243,.85); font-weight: 600; text-shadow: 0 1px 3px #000; }
  .nv-loadout .row { display: grid; grid-template-columns: repeat(${PRIMARIES.length}, 1fr); gap: 6px; width: 100%; }
  .nv-loadout .c { padding: 8px 8px 7px; background: rgba(7,12,19,.72); cursor: pointer; border: 1px solid rgba(255,255,255,.08); text-align: center; min-width: 0; }
  .nv-loadout .c:hover { background: rgba(20,32,46,.85); }
  .nv-loadout .c.sel { background: rgba(20,62,78,.85); box-shadow: inset 0 0 0 1px rgba(64,217,255,.85); }
  .nv-loadout .c svg { width: 100%; height: 30px; color: rgba(233,238,243,.75); display: block; margin-bottom: 4px; }
  .nv-loadout .c.sel svg { color: #fff; }
  .nv-loadout .c .n { font-size: 14px; font-weight: 700; letter-spacing: .03em; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .nv-loadout .h { font-size: 14px; letter-spacing: .05em; color: #e9eef3; background: rgba(7,12,19,.62); padding: 2px 12px; text-align: center; }
  .nv-loadout .h b { color: #40d9ff; font-weight: 700; }
  .nv-slots { right: 20px; bottom: 178px; display: none; gap: 6px; pointer-events: none; }
  .nv-slots.on { display: flex; }
  .nv-slots .s { display: flex; align-items: center; gap: 7px; padding: 4px 9px; background: rgba(7,12,19,.55); font-size: 13px; font-weight: 700; letter-spacing: .05em; opacity: .62; }
  .nv-slots .s.sel { opacity: 1; box-shadow: inset 0 -2px 0 #40d9ff; }
  .nv-slots svg { width: 38px; height: 16px; }
  .nv-slots kbd { font: 600 12px/16px var(--f-num, 'Rajdhani', monospace); min-width: 16px; text-align: center; border: 1px solid rgba(255,255,255,.4); border-radius: 3px; }
  @media (max-width: 760px) { .nv-loadout .row { grid-template-columns: repeat(5, 1fr); } .nv-loadout .c svg { height: 20px; } .nv-loadout .c .n { font-size: 12px; } }`;

// defs = WEAPONS (weapon/index.js); onPick(id) is called when the choice changes, weapon = the ctx.weapon object
export function createLoadout(ctx, defs, weapon, onPick) {
  let pref = loadPref(), open = false, dead = false, slotKey = '';
  const items = PRIMARIES.map(id => { const d = defs[id]; return { id, name: d.name, label: d.label, blurb: d.blurb, cat: d.cat }; });
  const el = document.createElement('div'); el.className = 'nv-loadout';
  el.innerHTML = `<style>${CSS}</style><div class="t">CHOIX DE L'ARME PRINCIPALE</div>
  <div class="row">${items.map(d => `<div class="c" data-id="${d.id}" data-sfx>${iconFor(d.id)}<div class="n">${d.name}</div></div>`).join('')}</div>
  <div class="h"></div>`;
  const slots = document.createElement('div'); slots.className = 'nv-hud nv-slots';
  document.body.append(el, slots); // not #hud: the HUD rewrites its own markup after we are created
  const cards = [...el.querySelectorAll('.c')], hint = el.querySelector('.h');
  const paint = () => {
    const d = defs[pref];
    for (const c of cards) c.classList.toggle('sel', c.dataset.id === pref);
    hint.innerHTML = `${dead ? 'À la réapparition : ' : ''}<b>${d.name}</b> · ${d.label.toLowerCase()} · ${d.blurb} — ${dead ? 'molette ou ← →' : 'molette, clic ou ← →'}`;
  };
  const api = {
    items, pistolFor, icon: iconFor,
    get primary() { return pref; },
    get open() { return open; },
    setPrimary(id) {
      if (!PRIMARIES.includes(id) || id === pref) return;
      pref = id; savePref(id); paint(); onPick(id);
      ctx.events.emit('loadout:change', { primary: id });
    },
    update() {
      const g = ctx.game, p = ctx.player, play = !!g?.started && !ctx.paused && g.mode !== 'comp' && !g.weaponFor; // competitive: the shop replaces it; Course aux armes: imposed weapon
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
  const step = d => api.setPrimary(PRIMARIES[(PRIMARIES.indexOf(pref) + d + PRIMARIES.length) % PRIMARIES.length]);
  const can = () => open && !ctx.paused;
  for (const c of cards) c.addEventListener('click', e => { e.stopPropagation(); if (can()) api.setPrimary(c.dataset.id); });
  addEventListener('keydown', e => {
    if (!can() || e.repeat) return;
    // D-pad ← → reach us as synthetic 1 / 2 (core/gamepad.js); on the keyboard 1 / 2 stay the weapon slots
    const c = e.isTrusted ? e.code : { Digit1: 'ArrowLeft', Digit2: 'ArrowRight' }[e.code];
    if (c === 'ArrowLeft') step(-1); else if (c === 'ArrowRight') step(1);
  });
  addEventListener('wheel', e => { if (can() && ctx.input.locked && e.deltaY) step(e.deltaY > 0 ? 1 : -1); }, { passive: true });
  // dead: a click goes to the next teammate watched
  addEventListener('mousedown', e => { if (can() && !dead && ctx.input.locked && e.button === 0) step(1); });
  paint();
  return api;
}
