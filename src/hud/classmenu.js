// Classes during a game: the page Classes of the menu over the match, which goes on behind it. Opened with KeyP (« Changer de
// classe »), D-pad ↑ held or the touch button; closed with the same key, Escape or « Retour au jeu ».
// input.browsing = open: the mouse is free, ctx.paused stays false, and the player stands still (core/input.js ignores the game keys).
// The class chosen is the one of the next life; at once during a countdown (weapon/index.js).
import { PHONE } from '../core/device.js';

export function createClassMenu(ctx, { show }) {
  const input = ctx.input, KEY = 'KeyP';
  let closing = 0;
  const api = {
    get on() { return input.browsing; },
    // not where the mode gives the weapons, nor in the middle of something driven or aimed
    get available() { const g = ctx.game; return !!g?.started && g.phase !== 'over' && g.phase !== 'menu' && !!ctx.weapon?.loadout?.on && !ctx.spectator?.on && !ctx.strike?.aiming && !ctx.rcxd?.driving; },
    open() {
      if (input.browsing || ctx.paused || !input.locked || !api.available) return;
      input.browsing = true; input.exitLock(); show('live');
    },
    close() {
      if (!input.browsing || closing) return;
      input.requestLock(); if (!input.browsing) return; // gamepad, touch: at once
      closing = setTimeout(() => { closing = 0; if (input.browsing) api.pause(); }, 700); // the browser kept the mouse
    },
    pause() { // the ordinary pause menu
      if (!input.browsing) return;
      clearTimeout(closing); closing = 0; input.browsing = false; document.dispatchEvent(new Event('pointerlockchange'));
    },
  };
  document.addEventListener('pointerlockchange', () => { if (input.locked && !input.browsing) { clearTimeout(closing); closing = 0; } });
  addEventListener('keydown', e => {
    if (e.code !== KEY || e.repeat || e.target?.type === 'text') return;
    if (input.browsing) api.close(); else api.open();
  });
  // nobody is looking any more: do not leave the player standing in the match
  addEventListener('blur', api.pause); document.addEventListener('visibilitychange', () => { if (document.hidden) api.pause(); });
  if (PHONE) matchMedia('(orientation: portrait)').addEventListener?.('change', e => { if (e.matches) api.pause(); });
  ctx.events.on('match:end', api.close);
  return api;
}
