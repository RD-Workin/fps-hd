// Parcels (« colis ») of Escouade: a crate falls by parachute at one of the central places of the map, announced WARN seconds
// ahead; whoever holds the use key next to it for OPEN seconds gets the kill reward it holds, drawn at random. One nobody
// opens stays there, MAX of them at once. See docs/decisions/escouade.md.
import { createParcelVisuals } from './parcelModel.js';

export const PARCELS = { FIRST: 45, EVERY: { 2: 60, 4: 45, 8: 45 }, TWICE: 8, WARN: 10, OPEN: 2, MAX: 3, REACH: 1.7 }; // s, s between two by number of teams, teams from which two fall at once, s, s, -, m
// Weight of each reward in the draw (game/streaks.js ids; never the nuke): the more kills it costs in the other modes, the rarer. One that is not listed here counts for OTHER.
export const ODDS = { drone: 20, rcxd: 18, supply: 16, vest: 15, strike: 13, lightning: 7, pack: 6, heli: 5 };
const OTHER = 10;

export function createParcels(ctx, { visuals: draws = true } = {}) {
  const P = PARCELS, ev = (n, p) => ctx.events?.emit?.(n, p);
  const visuals = draws ? createParcelVisuals(ctx, P.MAX) : null, list = [];
  let nextAt = P.FIRST, now = 0, before = null;

  function draw() {
    const ids = (ctx.streaks?.list || []).map(r => r.id).filter(id => id !== 'nuke'), w = id => ODDS[id] ?? OTHER;
    let x = Math.random() * ids.reduce((n, id) => n + w(id), 0);
    return ids.find(id => (x -= w(id)) < 0) || ids[0];
  }
  const release = c => { if (c.user) { c.user.frozen = false; c.user = null; } c.t = 0; };
  const near = a => (a?.alive ? list.find(c => c.here && Math.hypot(a.position.x - c.position.x, a.position.z - c.position.z) < P.REACH && Math.abs(a.position.y - c.position.y) < 1.5) || null : null);

  return {
    list, near,
    reset() { this.clear(); nextAt = P.FIRST; now = 0; before = null; },
    clear() { list.forEach(release); list.length = 0; visuals?.update(0, list); },
    tick(dt, elapsed) {
      now = elapsed;
      const teams = ctx.game.relays?.length || 2, each = teams >= P.TWICE ? 2 : 1;
      for (let k = 0; k < each && elapsed >= nextAt - P.WARN && list.filter(c => !c.here).length < each; k++) {
        const free = (ctx.world?.escouade?.parcels || []).filter(p => !list.some(c => c.position === p)), other = free.filter(p => p !== before), from = other.length ? other : free;
        if (list.length >= P.MAX || !from.length) { if (!k) nextAt = elapsed + P.WARN; } // as soon as there is room again
        else {
          const c = { position: before = from[Math.random() * from.length | 0], at: nextAt, here: false, id: draw(), user: null, t: 0, usedAt: 0 };
          list.push(c); ev('parcel:coming', { parcel: c, left: nextAt - elapsed });
        }
      }
      for (const c of list) {
        c.left = Math.max(0, c.at - elapsed);
        if (!c.here && elapsed >= c.at) { c.here = true; nextAt = Math.max(nextAt, c.at + (P.EVERY[teams] || 60)); ev('parcel:landed', { parcel: c }); }
        if (c.user && (ctx.time - c.usedAt > 0.1 || !c.user.alive)) release(c); // let go
      }
      if (ctx.input?.use && ctx.player?.alive) this.open(ctx.player, dt);
    },
    // held by an actor, the player or a bot; returns 0..1. The first one there keeps the others out.
    open(a, dt) {
      const c = near(a); if (!c || (c.user && c.user !== a)) return 0;
      if (!c.user) { c.user = a; ev('parcel:opening', { parcel: c, actor: a }); }
      if (c.usedAt !== ctx.time) { c.t += Math.max(0, dt || 0); c.usedAt = ctx.time; }
      a.frozen = true; if (a.velocity) a.velocity.x = a.velocity.z = 0;
      if (c.t < P.OPEN) return c.t / P.OPEN;
      release(c); list.splice(list.indexOf(c), 1);
      if (a.stats) a.stats.score += 50;
      ctx.streaks?.give(a, c.id); ev('parcel:opened', { parcel: c, actor: a, id: c.id });
      return 1;
    },
    after(dt) { visuals?.update(dt, list); },
    ui(p, phase) {
      const c = phase === 'live' ? near(p) : null; if (!c) return { progress: 0, label: '' };
      if (c.user && c.user !== p) return { progress: 0, label: `${c.user.name} ouvre ce colis` };
      return { progress: c.user === p ? c.t / P.OPEN : 0, label: c.user === p ? 'Ouverture du colis' : 'Maintenir E pour ouvrir le colis' };
    },
    get next() { return Math.max(0, nextAt - now); },
  };
}
