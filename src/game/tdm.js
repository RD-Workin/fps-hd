// Match à mort par équipe (team deathmatch): two teams, unlimited respawns, no rounds and no clock. Every enemy killed is
// worth KILL points for the team; the first team at the target score wins the match.
// Same contract as the S&D object (phase, round, score, bomb, update…) so the HUD, bots, weapon and audio keep working.
// Roster, sides and team sizes are the S&D object's. See docs/decisions/tdm.md.
import * as THREE from 'three';
import { createRespawnRules } from './respawn.js';
import { createQuietSpawns } from './quietSpawns.js';
import { foes } from '../core/teams.js';

export const TDM_RULES = { FREEZE: 4, RESPAWN: 4, KILL: 100, SCORE: 5000, MIN_SCORE: 500, MAX_SCORE: 50000 };

const other = t => (t === 'ATK' ? 'DEF' : 'ATK');
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function createTdm(ctx, sd, options = {}) {
  const R = { ...TDM_RULES, ...(options.rules || {}) };
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const actors = () => ctx.actors || [];
  const world = () => ctx.world || {};
  const ensureStats = a => { if (a && !a.stats) a.stats = { kills: 0, deaths: 0, score: 0, plants: 0, defuses: 0 }; return a?.stats; };
  const spots = createQuietSpawns(ctx, { nearMates: true });
  let points = { ATK: 0, DEF: 0 }, winner = null; // winner: first team at the target, the match ends on the next update

  const game = {
    mode: 'tdm', phase: 'menu', round: 1, roundTimeLeft: Infinity, phaseTimeLeft: 0,
    roundsToWin: 1, started: false, rules: R, scoreToWin: R.SCORE, elapsed: 0,
    bomb: { state: 'none', carrier: null, position: null, site: null, timeLeft: 0, planter: null, defuser: null },
    useProgress: 0, useLabel: '', useAction: null, lastResult: null, history: [],
    siteAt: () => null, isMatchPoint: false,
    get score() { const me = ctx.player?.team || 'ATK'; return { us: points[me], them: points[other(me)] }; },
    // target score, in points; during a match it applies to the next one
    settings: { score: R.SCORE },
    setTdmSettings({ score } = {}) {
      if (Number.isFinite(+score) && +score > 0) this.settings.score = Math.max(R.MIN_SCORE, Math.min(R.MAX_SCORE, Math.ceil(score / R.KILL) * R.KILL));
      if (!this.started) this.scoreToWin = this.settings.score;
    },

    // shared settings live on the S&D object
    get allyCount() { return sd.allyCount; }, get enemyCount() { return sd.enemyCount; },
    get preferredSide() { return sd.preferredSide; },
    setTeamSizes(a, e) { // during a match: applied at the next restart (the S&D object would rebuild the roster right away)
      const was = sd.started; if (this.started) sd.started = true;
      sd.setTeamSizes(a, e); sd.started = was;
    },
    setTimings(r, b) { sd.setTimings(r, b); }, autoTimings() { return sd.autoTimings(); },
    setPreferredSide(side) { // same precaution: no change of side in the middle of a match
      const was = sd.started; if (this.started) sd.started = true;
      sd.setPreferredSide(side); sd.started = was;
    },
    get playerTeam() { return ctx.player?.team || 'ATK'; },
    get freezeTimeLeft() { return this.phase === 'freeze' ? this.phaseTimeLeft : 0; },
    isAlly(a) { return !!a && a.team === ctx.player?.team; },
    aliveCount(team) { return actors().filter(a => a.team === team && a.alive).length; },

    enter() { world().setObjectives?.('AB'); this.phase = 'menu'; }, // the S&D object built the roster and placed everyone
    leave() { for (const a of actors()) { a.tdm = null; a.frozen = false; } this.started = false; this.phase = 'menu'; },
    init() { sd.init(); this.enter(); },

    start() {
      if (this.started) return;
      this.started = true; sd.phase = 'off'; // stops the S&D menu camera orbit
      points = { ATK: 0, DEF: 0 }; winner = null; this.elapsed = 0; this.scoreToWin = this.settings.score;
      this.lastResult = null; this.history = [];
      const side = sd.resolveSide();
      if (ctx.player.team !== side) {
        for (const a of actors()) a.team = other(a.team);
        ctx.bots?.list?.forEach(b => b.model?.setTeam?.(b.team));
      }
      this.phase = 'freeze'; this.phaseTimeLeft = R.FREEZE;
      for (const a of actors()) { a.stats = null; ensureStats(a); a.tdm = { respawnAt: null }; }
      spawnTeams();
      try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); }
      placeCameraOnPlayer();
      spots.reset();
      ev('round:start', { round: 1, playerTeam: ctx.player.team, mode: 'tdm' });
    },
    restart() {
      this.started = false;
      const want = sd.allyCount + sd.enemyCount;
      if ((ctx.bots?.list?.length ?? want) !== want) sd.init(); // team sizes changed in the pause menu
      this.start();
    },
    actorUse() { return 0; },

    update(dt) {
      for (const a of actors()) ensureStats(a);
      if (this.phase === 'freeze') {
        this.phaseTimeLeft -= dt;
        for (const a of actors()) a.frozen = true;
        if (this.phaseTimeLeft <= 0) {
          this.phase = 'live'; this.phaseTimeLeft = 0;
          for (const a of actors()) a.frozen = false;
          ev('round:live', { round: 1 });
        }
      } else if (this.phase === 'live') {
        this.elapsed += dt;
        if (winner) finish(); else { respawns(); rules.update(dt); }
      }
    },
  };

  // ---------------------------------------------------------------- spawns
  function place(a, pos, yaw) {
    a.spawn?.(pos, yaw ?? 0, a.team);
    a.hasBomb = false; a.hasFlag = false; a.spawnedAt = ctx.time;
  }
  // opening: each team on its own side of the map; crowded teams spread around the spawn points
  function spawnTeams() {
    for (const team of ['ATK', 'DEF']) {
      const list = shuffle(world().spawns?.[team] || []);
      actors().filter(a => a.team === team).forEach((a, i) => {
        const s = list.length ? list[i % list.length] : { pos: new THREE.Vector3(), yaw: 0 }, pos = s.pos.clone();
        const ring = list.length ? Math.floor(i / list.length) : 0;
        for (let k = 0; ring && k < 8; k++) {
          const ang = k * Math.PI / 4 + ring, x = s.pos.x + Math.cos(ang) * 1.3 * ring, z = s.pos.z + Math.sin(ang) * 1.3 * ring;
          if (!ctx.physics?._free || ctx.physics._free(x, s.pos.y + 0.05, z, 0.4, 1.7, null)) { pos.x = x; pos.z = z; break; }
        }
        place(a, pos, s.yaw); a.frozen = true;
      });
    }
  }
  const rules = createRespawnRules(ctx, () => ctx.game?.mode === 'tdm');
  function respawns() {
    for (const a of actors()) {
      const s = a.tdm; if (a.alive || !s || s.respawnAt == null || ctx.time < s.respawnAt) continue;
      s.respawnAt = null;
      const spot = spots.pick(a); // the ones already back this frame are alive, hence counted
      place(a, spot.pos.clone(), spot.yaw); a.frozen = false;
      if (a.isPlayer) { try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); } }
      rules.protect(a);
      ev(a.isPlayer ? 'player:respawn' : 'actor:respawn', { actor: a });
    }
  }

  // ---------------------------------------------------------------- score (individual stats are counted by S&D's listener)
  ctx.events?.on?.('actor:killed', ({ killer, victim } = {}) => {
    if (ctx.game?.mode !== 'tdm' || !game.started || game.phase !== 'live' || !victim) return;
    if (victim.tdm) victim.tdm.respawnAt = ctx.time + R.RESPAWN;
    if (winner || !killer || !foes(killer, victim)) return; // suicides and team kills are worth nothing
    points[killer.team] += R.KILL;
    if (points[killer.team] >= game.scoreToWin) winner = killer.team;
  });

  function finish() {
    game.phase = 'over'; game.phaseTimeLeft = 0;
    for (const a of actors()) { a.frozen = true; if (a.tdm) a.tdm.respawnAt = null; }
    const mvp = actors().filter(a => a.team === winner).sort((a, b) => b.stats.score - a.stats.score || b.stats.kills - a.stats.kills)[0] || null;
    if (mvp) mvp.stats.mvps = (mvp.stats.mvps || 0) + 1;
    const weWon = winner === ctx.player.team, reason = 'Score atteint', score = { ...game.score };
    game.lastResult = { round: 1, winner, weWon, reason, mvp, score, matchOver: true, mode: 'tdm' };
    game.history.push({ round: 1, winner, weWon, reason, mvp: mvp?.name || null });
    ev('match:end', { weWon, mode: 'tdm', reason, score });
  }

  function placeCameraOnPlayer() {
    const cam = ctx.camera, p = ctx.player;
    if (!cam || !p?.getEyePosition) return;
    p.getEyePosition(cam.position);
    cam.rotation?.set?.(p.pitch || 0, p.yaw || 0, 0, 'YXZ');
  }

  return game;
}
