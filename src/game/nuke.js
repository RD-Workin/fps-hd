// Nuke (kill streak reward, game/streaks.js): NUKE.COUNTDOWN seconds after the launch it goes off and the owner's side wins
// the match, whatever the score. Nothing stops it, not even the owner's death or a new round; only the match ending before.
// The enemies fall without being counted as kills. Screen: hud/nuke.js, cloud: effects.nuke.
import * as THREE from 'three';
import { foes } from '../core/teams.js';

export const NUKE = { COUNTDOWN: 10, WAVE: 0.9, SHOW: 4.5 }; // s, s before the blast wave arrives, s of explosion before the end banner

export function createNuke(ctx) {
  let owner = null, at = 0, blastAt = -1e9, victims = null, said = 0;
  const pos = new THREE.Vector3();
  const nuke = {
    get active() { return !!owner?.isPlayer; }, // the player's own (tile of hud/streaks.js)
    get owner() { return owner; },
    get timeLeft() { return owner ? Math.max(0, at - ctx.time) : 0; },
    duration: NUKE.COUNTDOWN,
    get showLeft() { return Math.max(0, blastAt + NUKE.SHOW - ctx.time); }, // time left to the explosion before the result is announced
    // from the explosion to the end of the match: seen from above the town (hud/nuke.js)
    get since() { return ctx.time - blastAt; },
    get viewing() { return blastAt > 0 && ['post', 'over'].includes(ctx.game?.phase) && !ctx.replay?.final; },
    pos,
    can(a) { return !owner && ctx.streaks.ready('nuke', a); },
    get taken() { return !!owner; },
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) return false;
      ctx.streaks.spend('nuke', a); owner = a; at = ctx.time + NUKE.COUNTDOWN; said = NUKE.COUNTDOWN + 1;
      ctx.events.emit('nuke:launch', { actor: a, duration: NUKE.COUNTDOWN });
      return true;
    },
    cancel() { owner = null; }, // new match, or match over before the end of the countdown
    update() {
      if (victims && ctx.time >= blastAt + NUKE.WAVE) {
        for (const v of victims) if (v.alive) { v.health = 0; v.alive = false; v.onDeath?.(null); } // no 'actor:killed': not kills
        victims = null;
      }
      if (!owner) return;
      const left = Math.ceil(at - ctx.time);
      if (left > 0) { if (left < said) { said = left; ctx.events.emit('nuke:tick', { left }); } return; }
      const a = owner; owner = null;
      const prev = blastAt; blastAt = ctx.time; // before forceWin: the HUD reads showLeft when the match ends
      if (!ctx.game?.forceWin?.(a, 'Nuke')) { blastAt = prev; return; } // match already decided
      victims = (ctx.bots?.list || []).filter(b => b.alive && (ctx.game.mode === 'inf' ? b.team === 'DEF' : foes(b, a))); // Infecté: its owner may have been turned since the launch
      const b = ctx.world?.coreBounds || ctx.world?.bounds || { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }; pos.set((b.minX + b.maxX) / 2, 0, (b.minZ + b.maxZ) / 2); // middle of the town
      ctx.effects?.nuke?.(pos);
      ctx.events.emit('nuke:blast', { actor: a, pos: pos.clone() });
    },
    reset() { owner = null; victims = null; blastAt = -1e9; },
  };
  return nuke;
}
