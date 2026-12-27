// Match won at a team score, with unlimited respawns, no rounds and no clock: shared by Match à mort par équipe (tdm.js) and
// Domination (domination.js). The first team at the target score wins; what earns points is up to the mode.
// Same contract as the S&D object (phase, round, score, bomb, update…) so the HUD, bots, weapon and audio keep working.
// Roster, sides and team sizes are the S&D object's. See docs/decisions/tdm.md and domination.md.
import * as THREE from 'three';
import { createRespawnRules } from './respawn.js';
import { createQuietSpawns } from './quietSpawns.js';
import { foes, seat, swapTeams } from '../core/teams.js';

const other = t => (t === 'ATK' ? 'DEF' : 'ATK');
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// spec: { mode, rules: { FREEZE, RESPAWN, SCORE, MIN_SCORE, MAX_SCORE, STEP }, spawnBias?(actor, cell) -> score added to a respawn
// spot, spawnArea?(actor, cells) -> the cells he may come back on, respawnAt?(victim) -> time of his return or null (default: RESPAWN s later),
// score?(team) -> number shown for a team (default: its points), starts?() -> { ATK, DEF } start points (default: world.spawns), teams?() -> ids of the teams (default: ATK and DEF), split?() -> cuts the enemies
// in several teams before the start; true: done, the player's side is ATK, onStart?(), onKill?(killer, victim) (enemies only), tick?(dt) while live, onLeave?(), after?(dt) every frame }
// The mode gives points with game.addPoints(team, n), or ends the match itself with game.win(team, reason). Actors carry actor[mode] = { respawnAt } during the match.
export function createTeamScore(ctx, sd, spec) {
  const R = spec.rules, MODE = spec.mode;
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const actors = () => ctx.actors || [];
  const world = () => ctx.world || {};
  const ensureStats = a => { if (a && !a.stats) a.stats = { kills: 0, deaths: 0, score: 0, plants: 0, defuses: 0 }; return a?.stats; };
  const spots = createQuietSpawns(ctx, { nearMates: true, bias: spec.spawnBias, area: spec.spawnArea });
  let points = { ATK: 0, DEF: 0 }, winner = null; // winner: the match ends on the next update

  const game = {
    mode: MODE, phase: 'menu', round: 1, roundTimeLeft: Infinity, phaseTimeLeft: 0,
    roundsToWin: 1, started: false, rules: R, scoreToWin: R.SCORE, elapsed: 0,
    bomb: { state: 'none', carrier: null, position: null, site: null, timeLeft: 0, planter: null, defuser: null },
    useProgress: 0, useLabel: '', useAction: null, lastResult: null, history: [],
    siteAt: () => null, isMatchPoint: false,
    get score() { const me = ctx.player?.team || 'ATK', of = spec.score || (t => Math.floor(points[t])); return { us: of(me), them: spec.teams ? spec.teams().reduce((n, t) => n + (t === me ? 0 : of(t)), 0) : of(other(me)) }; },
    // target score, in points; during a match it applies to the next one
    settings: { score: R.SCORE },
    setTarget(score) {
      if (Number.isFinite(+score) && +score > 0) this.settings.score = Math.max(R.MIN_SCORE, Math.min(R.MAX_SCORE, Math.ceil(score / R.STEP) * R.STEP));
      if (!this.started) this.scoreToWin = this.settings.score;
    },
    addPoints(team, n) { points[team] += n; },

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
    leave() { spec.onLeave?.(); for (const a of actors()) { a[MODE] = null; a.frozen = false; } this.started = false; this.phase = 'menu'; },
    init() { sd.init(); this.enter(); },

    start() {
      if (this.started) return;
      this.started = true; sd.phase = 'off'; // stops the S&D menu camera orbit
      points = { ATK: 0, DEF: 0 }; winner = null; this.elapsed = 0; this.scoreToWin = this.settings.score;
      this.lastResult = null; this.history = [];
      const side = spec.split?.() ? 'ATK' : sd.resolveSide();
      if (ctx.player.team !== side) {
        swapTeams(ctx);
      }
      ctx.bots?.list?.forEach(b => b.model?.setTeam?.(b.team));
      this.phase = 'freeze'; this.phaseTimeLeft = R.FREEZE;
      for (const a of actors()) { a.stats = null; ensureStats(a); a[MODE] = { respawnAt: null }; }
      spawnTeams();
      try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); }
      placeCameraOnPlayer();
      spots.reset(); spec.onStart?.();
      ev('round:start', { round: 1, playerTeam: ctx.player.team, mode: MODE });
    },
    restart() {
      this.started = false;
      const want = sd.allyCount + sd.enemyCount + seat(ctx);
      if ((ctx.bots?.list?.length ?? want) !== want) sd.init(); // team sizes changed in the pause menu
      this.start();
    },
    actorUse() { return 0; },
    win(team, reason) { if (this.phase !== 'live' || winner) return false; winner = team; finish(reason); return true; },
    forceWin(actor, reason) { return this.win(actor.team, reason); }, // nuke: see index.js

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
        respawns(); rules.update(dt); spec.tick?.(dt);
        if (this.phase === 'live') { checkScore(); if (winner) finish(); }
      }
      spec.after?.(dt);
    },
  };

  // ---------------------------------------------------------------- spawns
  function place(a, pos, yaw) {
    a.spawn?.(pos, yaw ?? 0, a.team);
    a.hasBomb = false; a.hasFlag = false; a.spawnedAt = ctx.time;
  }
  // opening: each team on its own side of the map; crowded teams spread around the spawn points
  function spawnTeams() {
    for (const team of spec.teams?.() || ['ATK', 'DEF']) {
      const list = shuffle((spec.starts?.() || world().spawns)?.[team] || []);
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
  const rules = createRespawnRules(ctx, () => ctx.game?.mode === MODE);
  function respawns() {
    for (const a of actors()) {
      const s = a[MODE]; if (a.alive || !s || s.respawnAt == null || ctx.time < s.respawnAt) continue;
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
    if (ctx.game?.mode !== MODE || !game.started || game.phase !== 'live' || !victim) return;
    if (victim[MODE]) victim[MODE].respawnAt = spec.respawnAt ? spec.respawnAt(victim) : ctx.time + R.RESPAWN;
    if (killer && foes(killer, victim)) spec.onKill?.(killer, victim); // suicides and team kills are worth nothing
  });
  // both teams over the line in the same frame: the higher score wins, a perfect tie goes on
  function checkScore() {
    const { ATK, DEF } = points;
    if (!winner && Math.max(ATK, DEF) >= game.scoreToWin && ATK !== DEF) winner = ATK > DEF ? 'ATK' : 'DEF';
  }

  function finish(reason = 'Score atteint') {
    game.phase = 'over'; game.phaseTimeLeft = 0;
    for (const a of actors()) { a.frozen = true; if (a[MODE]) a[MODE].respawnAt = null; }
    const mvp = actors().filter(a => a.team === winner).sort((a, b) => b.stats.score - a.stats.score || b.stats.kills - a.stats.kills)[0] || null;
    if (mvp) mvp.stats.mvps = (mvp.stats.mvps || 0) + 1;
    const weWon = winner === ctx.player.team, score = { ...game.score };
    game.lastResult = { round: 1, winner, weWon, reason, mvp, score, matchOver: true, mode: MODE };
    game.history.push({ round: 1, winner, weWon, reason, mvp: mvp?.name || null });
    ev('match:end', { weWon, mode: MODE, reason, score });
  }

  function placeCameraOnPlayer() {
    const cam = ctx.camera, p = ctx.player;
    if (!cam || !p?.getEyePosition) return;
    p.getEyePosition(cam.position);
    cam.rotation?.set?.(p.pitch || 0, p.yaw || 0, 0, 'YXZ');
  }

  return game;
}
