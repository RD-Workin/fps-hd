// Domination: three zones A, B and C to take and hold. Each zone held gives its team POINT points per second; the first team at
// the target score wins. Kills give nothing to the team. Match flow, spawns and respawns: teamScore.js.
// See docs/decisions/domination.md.
//
// A zone is a tug of war: `control` goes from -1 (DEF) to 1 (ATK). A team alone inside pulls it its way, faster with 2 or 3
// players; both teams inside: nothing moves. An enemy zone is first brought back to neutral (it stops paying at once), then
// taken. Left alone, a zone slides back to its owner, or to neutral.
import { createTeamScore } from './teamScore.js';
import { createZoneVisuals } from './zoneModel.js';

export const DOM_RULES = {
  FREEZE: 4, RESPAWN: 5, SCORE: 500, MIN_SCORE: 50, MAX_SCORE: 5000, STEP: 50,
  POINT: 1,          // per zone held and per second
  CAPTURE: 5,        // s for one player from neutral to taken (an enemy zone: twice that)
  MATE: 0.5, MAX_MATES: 2, // each team-mate inside adds 50 %, two at most
  DECAY: 0.5,        // speed of a zone left alone, relative to one player
  HEIGHT: 2.2,       // m above or below the zone: upstairs or on a roof does not count
  TAKE_SCORE: 150, NEUTRAL_SCORE: 50, // individual score
};

const SIGN = { ATK: 1, DEF: -1 };
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createDomination(ctx, sd, options = {}) {
  const R = { ...DOM_RULES, ...(options.rules || {}) };
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const visuals = options.noVisuals ? null : createZoneVisuals(ctx);
  let zones = [];

  const inside = (z, a) => a.alive && hd(a.position, z.center) <= z.radius && Math.abs(a.position.y - z.center.y) <= R.HEIGHT;
  function reset() {
    zones = (ctx.world?.domination || []).map(z => ({ ...z, owner: null, control: 0, contested: false, alertAt: 0, count: { ATK: 0, DEF: 0 }, pull: null }));
    game.zones = zones;
  }

  // come back near the zones held, never on top of a zone of the others or of one being fought over: whoever clears a zone
  // has the time to take it
  function spawnBias(a, c) {
    let own = Infinity, other = Infinity;
    for (const z of zones) { const d = hd(z.center, c); if (z.owner === a.team && ctx.time > z.alertAt) own = Math.min(own, d); else other = Math.min(other, d); }
    return (own < Infinity ? -Math.max(0, own - 60) * 0.5 : 0) - Math.max(0, 40 - other) * 1.2;
  }

  function reward(z, team, points, stat) {
    for (const a of ctx.actors || []) if (a.team === team && inside(z, a)) {
      a.stats.score += points; if (stat) a.stats[stat] = (a.stats[stat] || 0) + 1;
      if (a.isPlayer) ev('zone:reward', { points });
    }
  }
  function tickZone(z, dt) {
    z.count.ATK = z.count.DEF = 0;
    for (const a of ctx.actors || []) if (inside(z, a)) z.count[a.team]++;
    const { ATK, DEF } = z.count, team = ATK && !DEF ? 'ATK' : DEF && !ATK ? 'DEF' : null;
    z.contested = !!(ATK && DEF);
    z.pull = team && z.owner !== team ? team : null; // team taking the zone right now
    const raid = z.owner === 'ATK' ? 'DEF' : z.owner ? 'ATK' : null; // enemies inside a zone held
    if (raid && z.count[raid]) {
      if (ctx.time > z.alertAt) ev('zone:attacked', { zone: z, team: raid });
      z.alertAt = ctx.time + 8; // one alert per attack
    }
    if (z.contested) return;
    const step = dt / R.CAPTURE;
    if (!team) { // left alone
      const rest = z.owner ? SIGN[z.owner] : 0, d = rest - z.control;
      z.control += Math.sign(d) * Math.min(Math.abs(d), step * R.DECAY);
      return;
    }
    const s = SIGN[team];
    z.control += s * step * (1 + R.MATE * Math.min(R.MAX_MATES, z.count[team] - 1));
    if (z.owner && z.owner !== team && z.control * s >= 0) {
      const from = z.owner; z.owner = null;
      reward(z, team, R.NEUTRAL_SCORE); ev('zone:neutral', { zone: z, team, from });
    }
    if (z.control * s >= 1) {
      z.control = s;
      if (z.owner !== team) { z.owner = team; z.pull = null; reward(z, team, R.TAKE_SCORE, 'captures'); ev('zone:captured', { zone: z, team }); }
    }
  }

  function updatePlayerUi() {
    const p = ctx.player, z = game.phase === 'live' && p?.alive ? game.zoneAt(p) : null;
    game.useProgress = 0; game.useLabel = '';
    if (!z) return;
    const mine = z.owner === p.team;
    if (z.contested) game.useLabel = `Zone ${z.name} disputée — éliminez les ennemis présents`;
    else if (z.pull === p.team) game.useLabel = z.owner ? `Vous neutralisez la zone ${z.name}` : `Vous capturez la zone ${z.name}`;
    else if (mine) game.useLabel = `Zone ${z.name} tenue`;
    if (!mine || Math.abs(z.control) < 1) game.useProgress = Math.abs(z.control);
  }

  const game = createTeamScore(ctx, sd, {
    mode: 'dom', rules: R, spawnBias, starts: () => ctx.world?.dominationStarts,
    onStart: reset,
    onLeave() { visuals?.hide(); game.useProgress = 0; game.useLabel = ''; },
    tick(dt) { for (const z of zones) { tickZone(z, dt); if (z.owner) game.addPoints(z.owner, R.POINT * dt); } },
    after(dt) { updatePlayerUi(); visuals?.update(dt, zones); },
  });
  game.zones = zones;
  game.zoneAt = a => zones.find(z => inside(z, a)) || null;
  game.held = team => zones.filter(z => z.owner === team).length;
  return game;
}
