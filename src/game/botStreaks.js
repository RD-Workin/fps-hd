// Bots using their kill streak rewards (game/streaks.js): same rewards and same price as the player. A bot that dies first
// keeps them for its next life. With 40 bots there would be a drone in the air all the time: bots of one side wait GAP
// seconds between two rewards of the same kind (in Mêlée générale, all the bots together). The player never waits for them.
import * as THREE from 'three';
import { friends, foes } from '../core/teams.js';
import { STRIKE, LIGHTNING } from './strike.js';

export const BOT_STREAKS = {
  THINK: 0.5,                                      // s between two looks at the stocks
  DELAY: 1.5,                                      // s after the kill that earned it
  GAP: { drone: 35, rcxd: 20, supply: 40, vest: 0, strike: 50, lightning: 50, heli: 60, pack: 60, nuke: 0 }, // s, per side
  HURT: 70,                                        // health under which a crate is worth putting down
  PATIENCE: 15,                                    // s before being content with a poorer use
};
const B = BOT_STREAKS;
const SKY = 80;

export function createBotStreaks(ctx) {
  let next = 0, gaps = new Map(); // side + reward -> time of the next one allowed
  const from = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const key = (b, id) => (b.ffa ? 'ffa' : b.team) + id;
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const open = p => { const h = ctx.physics.raycast(from.set(p.x, SKY, p.z), down, SKY + 5); return !h || h.point.y < p.y + 1; }; // under the sky

  // enemies the bot's side knows about: shown by its drone, or who fired a moment ago (what the player sees on his map)
  const known = b => { const all = ctx.drone.covers(b); return ctx.actors.filter(e => e.alive && foes(e, b) && ((all && !ctx.perks?.hidden(e)) || ctx.time - (e.lastShotTime ?? -1e9) < 3)); };
  // where a strike would catch the most of them, never on the bot itself nor around the points of `taken`
  function strikeSpot(b, least, taken = []) {
    const list = known(b).filter(e => !taken.some(p => flat(p, e.position) < STRIKE.SPREAD)); let best = null, most = least - 1;
    for (const e of list) {
      if (flat(e.position, b.position) < STRIKE.SPREAD + STRIKE.RADIUS || !open(e.position)) continue;
      const n = list.filter(o => flat(o.position, e.position) < STRIKE.SPREAD).length;
      if (n > most) { most = n; best = e.position; }
    }
    return best;
  }
  const use = {
    nuke: b => ctx.nuke.launch(b),
    pack: b => ctx.pack.launch(b),
    heli: b => ctx.heli.launch(b),
    vest: b => ctx.vest.launch(b),
    // while an enemy is within reach of the battery
    rcxd: (b, waited) => !b.target && ctx.actors.some(a => a.alive && foes(a, b) && flat(a.position, b.position) < (waited < B.PATIENCE ? 45 : 90)) && ctx.rcxd.launch(b),
    lightning(b, waited) {
      if (ctx.lightning.busy) return false;
      const spots = []; for (let i = 0; i < LIGHTNING.TARGETS; i++) { const p = strikeSpot(b, 1, spots); if (p) spots.push(p); }
      return spots.length >= (waited < B.PATIENCE ? 2 : 1) && ctx.lightning.callFor(b, spots);
    },
    drone: b => ctx.drone.launch(b),
    supply(b, waited) {
      if (b.target) return false; // not in the middle of a fight
      const need = a => a.health < B.HURT;
      if (waited < B.PATIENCE && !need(b) && !ctx.actors.some(a => a.alive && friends(a, b) && flat(a.position, b.position) < 8 && need(a))) return false;
      if (!ctx.supply.launch(b)) return false;
      // stands in it until he is healed (same order as running from a grenade)
      if (b.health < 100) { b.fleeTo = { x: b.position.x, y: b.position.y, z: b.position.z }; b.fleeUntil = ctx.time + (100 - b.health) / 30 + 0.3; }
      return true;
    },
    strike(b, waited) {
      if (ctx.strike.busy) return false; // one bot strike at a time
      const p = strikeSpot(b, waited < B.PATIENCE && !b.ffa ? 2 : 1);
      return !!p && ctx.strike.callFor(b, p);
    },
  };
  return {
    reset() { gaps = new Map(); },
    update() {
      if (ctx.time < next && next - ctx.time <= B.THINK) return;
      next = ctx.time + B.THINK;
      if (ctx.game?.phase !== 'live') return;
      for (const b of ctx.bots?.list || []) {
        if (!b.alive || b.using) continue; // planting or defusing
        const s = ctx.streaks.of(b), waited = ctx.time - s.at; if (waited < B.DELAY) continue;
        for (const id of ['nuke', 'pack', 'heli', 'lightning', 'strike', 'rcxd', 'vest', 'drone', 'supply']) {
          if (!s.stock[id] || ctx.time < (gaps.get(key(b, id)) ?? 0)) continue;
          if (use[id](b, waited)) { gaps.set(key(b, id), ctx.time + B.GAP[id]); break; } // one at a time
        }
      }
    },
  };
}
