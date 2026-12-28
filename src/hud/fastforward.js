// Fast-forward while the player is dead: holding X runs the simulation STEPS times per frame (main.js reads
// ctx.fastForward.active / steps), up to the end of the round (also during the post-round pause). Gamepad: L3.
const STEPS = 4;
export function createFastForward(ctx) {
  const el = document.createElement('div');
  el.className = 'nv-hud nv-ff';
  el.innerHTML = '<style>.nv-ff { position: fixed; left: 50%; top: 96px; transform: translateX(-50%); z-index: 6; pointer-events: none; display: none;'
    + ' align-items: center; gap: 10px; padding: 5px 16px; background: rgba(6, 11, 18, .78); border: 1px solid rgba(64,217,255,.5); font-size: 15px;'
    + ' font-weight: 800; letter-spacing: .32em; color: #40d9ff; } .nv-ff.on { display: flex; } .nv-ff b { font-family: var(--f-num); letter-spacing: .05em; color: #fff; }'
    + ' .nv-ff svg { width: 22px; height: 14px; }</style>'
    + '<svg viewBox="0 0 22 14" fill="currentColor"><path d="M0 0l10 7-10 7zM11 0l10 7-10 7z"/></svg>AVANCE RAPIDE <b>×' + STEPS + '</b>';
  document.body.appendChild(el);
  const ff = {
    steps: STEPS, active: false,
    // available: player dead during a round of a team mode (live or the post-round pause), always in spectator mode
    get available() {
      const g = ctx.game, p = ctx.player;
      return !!g?.started && !!p && !p.alive && !ctx.replay?.round && (g.phase === 'live' || g.phase === 'post' || (g.phase === 'freeze' && !!ctx.spectator?.on)) && !ctx.paused;
    },
    update() {
      const on = ff.available && !!ctx.input?.keys?.has('KeyX');
      if (on !== ff.active) { ff.active = on; el.classList.toggle('on', on); }
    },
  };
  ctx.fastForward = ff;
  return ff;
}
