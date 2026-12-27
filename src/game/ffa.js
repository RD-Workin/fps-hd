// Mêlée générale (free-for-all): the player and N bots, everyone for himself. Unlimited respawns, no clock: a kill is worth
// KILL points and the first player at the target score wins. Ranking: score, then fewest deaths.
// Same contract as the S&D object (phase, round, score, bomb, update…) so the HUD, bots, weapon and audio keep working.
// Hostility: every actor carries `actor.ffa` (its state, see core/teams.js) => nobody is anybody's teammate. The bots
// all wear the enemy uniform (team 'DEF'), the player keeps 'ATK'. See docs/decisions/ffa.md.
import { armSolo } from '../bots/arms.js';
import { createRespawnRules } from './respawn.js';
import { createQuietSpawns } from './quietSpawns.js';
import { seat } from '../core/teams.js';

export const FFA_RULES = { FREEZE: 4, RESPAWN: 4, BOTS: 11, MAX_BOTS: 39, KILL: 100, SCORE: 2000, MIN_SCORE: 500, MAX_SCORE: 20000 };

const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

// V: variant built on this mode (gungame.js): id, rules, fixedScore (no target score setting), arm(bots) weapons at the start,
// freeze() / live() every frame of these phases, killed(killer, victim, weapon) at each kill
export function createFfa(ctx, sd, options = {}, V = {}) {
  const R = { ...FFA_RULES, ...V.rules, ...(options.rules || {}) }, id = V.id || 'ffa';
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const actors = () => ctx.actors || [];
  const world = () => ctx.world || {};
  const ensureStats = a => { if (a && !a.stats) a.stats = { kills: 0, deaths: 0, score: 0, plants: 0, defuses: 0 }; return a?.stats; };
  const spots = createQuietSpawns(ctx);

  const game = {
    mode: id, phase: 'menu', round: 1, roundTimeLeft: Infinity, phaseTimeLeft: 0, elapsed: 0, scoreToWin: R.SCORE,
    roundsToWin: 1, started: false, rules: R, winner: null, ranking: [],
    bomb: { state: 'none', carrier: null, position: null, site: null, timeLeft: 0, planter: null, defuser: null },
    useProgress: 0, useLabel: '', useAction: null, lastResult: null, history: [],
    siteAt: () => null, isMatchPoint: false,
    settings: { bots: R.BOTS, score: R.SCORE }, // target score in points; during a match both apply to the next one
    setFfaSettings(s = {}) {
      const S = this.settings, was = S.bots;
      if (s.bots != null) S.bots = Math.max(1, Math.min(R.MAX_BOTS, s.bots | 0));
      if (!V.fixedScore && Number.isFinite(+s.score) && +s.score > 0) S.score = Math.max(R.MIN_SCORE, Math.min(R.MAX_SCORE, Math.ceil(s.score / R.KILL) * R.KILL));
      if (!this.started) this.scoreToWin = S.score;
      if (S.bots !== was && !this.started && ctx.game?.mode === id) this.init();
    },
    // shared menu settings stay on the S&D object, never rebuild its roster from here
    setTeamSizes(a, e) { sd.allyCount = Math.max(0, a | 0); sd.enemyCount = Math.max(1, e | 0); sd.applyTimings?.(); },
    setTimings(r, b) { sd.setTimings(r, b); }, autoTimings() { return sd.autoTimings(); },
    setObjectiveMode(m) { sd.setObjectiveMode(m); },
    setPreferredSide(side) { sd.preferredSide = side === 'DEF' || side === 'RND' ? side : 'ATK'; },
    get playerTeam() { return ctx.player?.team || 'ATK'; },
    get freezeTimeLeft() { return this.phase === 'freeze' ? this.phaseTimeLeft : 0; },
    isAlly(a) { return !!a && a === ctx.player; },
    aliveCount() { return actors().filter(a => a.alive).length; },
    scoreOf(a) { return Math.min(this.scoreToWin, (a?.stats?.kills || 0) * R.KILL); }, // capped: one grenade can kill several at the finish
    standings() { return this.phase === 'over' ? this.ranking : rank(); },
    placeOf(a) { return this.standings().indexOf(a) + 1 || null; }, // 1 = first
    get lead() { return ctx.spectator?.on ? this.standings()[0] || null : ctx.player; }, // whose score is `us`: the player, or the first one when he only watches
    get rival() { const me = this.lead; return this.standings().find(a => a !== me) || null; }, // best of the others
    get score() { return { us: this.scoreOf(this.lead), them: this.scoreOf(this.rival) }; },

    enter() { world().setObjectives?.('AB'); sd.phase = 'menu'; this.init(); },
    leave() {
      for (const a of actors()) { a.ffa = null; a.frozen = false; }
      if (ctx.player) ctx.player.ffa = null;
      sd.phase = 'off'; // the S&D object rebuilds its own roster when it becomes active again
      this.started = false; this.phase = 'menu';
    },
    init() {
      const names = shuffle([...ENEMY_POOL]).slice(0, this.settings.bots + seat(ctx));
      ctx.player.team = 'ATK';
      ctx.bots?.setup?.(names.map(name => ({ name, team: 'DEF', ally: false })));
      ctx.refreshActors?.();
      for (const a of actors()) { a.stats = null; ensureStats(a); a.ffa = null; }
      ctx.player.ffa = null;
      this.phase = 'menu'; this.winner = null; this.ranking = [];
      spots.reset();
      const taken = [];
      for (const a of actors()) { spawnActor(a, taken); a.frozen = true; }
    },
    start() {
      if (this.started) return;
      this.started = true; sd.phase = 'off'; // stops the S&D menu camera orbit
      if ((ctx.bots?.list?.length ?? 0) !== this.settings.bots + seat(ctx)) this.init();
      this.winner = null; this.ranking = []; this.lastResult = null; this.history = [];
      spots.reset();
      this.elapsed = 0; this.scoreToWin = this.settings.score;
      this.phase = 'freeze'; this.phaseTimeLeft = R.FREEZE;
      ev('round:start', { round: 1, playerTeam: ctx.player.team, mode: id }); // first: the bots build their nav grid
      const taken = [];
      for (const a of actors()) {
        a.stats = null; ensureStats(a);
        a.ffa = { respawnAt: null, place: null };
        spawnActor(a, taken); a.frozen = true;
      }
      try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); }
      placeCameraOnPlayer();
      // weapon mix after the bots module handed out its own (per team) on round:start
      (V.arm || armSolo)(ctx.bots?.list || []);
    },
    restart() { this.started = false; this.start(); },
    actorUse() { return 0; },
    forceWin(actor, reason) { if (this.phase !== 'live' || this.winner) return false; this.winner = actor; finish(reason); return true; }, // nuke: see index.js

    update(dt) {
      for (const a of actors()) ensureStats(a);
      switch (this.phase) {
        case 'freeze':
          this.phaseTimeLeft -= dt; V.freeze?.();
          for (const a of actors()) a.frozen = true;
          if (this.phaseTimeLeft <= 0) {
            this.phase = 'live'; this.phaseTimeLeft = 0;
            for (const a of actors()) a.frozen = false;
            ev('round:live', { round: 1 });
          }
          break;
        case 'live':
          this.elapsed += dt;
          if (this.winner) finish(); else { respawns(); V.live?.(); rules.update(dt); }
          break;
        default: break;
      }
    },
  };

  // ---------------------------------------------------------------- spawns
  function spawnActor(a, taken = []) {
    const s = spots.pick(a, taken);
    a.spawn?.(s.pos.clone(), s.yaw ?? 0, a.isPlayer ? 'ATK' : 'DEF');
    a.hasBomb = false; a.hasFlag = false; a.spawnedAt = ctx.time;
    taken.push(s.pos);
  }
  const rules = createRespawnRules(ctx, () => ctx.game?.mode === id);
  function respawns() {
    const taken = [];
    for (const a of actors()) {
      const s = a.ffa; if (a.alive || !s || s.respawnAt == null || ctx.time < s.respawnAt) continue;
      s.respawnAt = null;
      spawnActor(a, taken); a.frozen = false;
      if (a.isPlayer) { try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); } }
      rules.protect(a);
      ev(a.isPlayer ? 'player:respawn' : 'actor:respawn', { actor: a });
    }
  }

  // ---------------------------------------------------------------- score (individual stats are counted by S&D's listener)
  ctx.events?.on?.('actor:killed', ({ killer, victim, weapon } = {}) => {
    if (ctx.game?.mode !== id || !game.started || game.phase !== 'live' || !victim?.ffa) return;
    victim.ffa.respawnAt = ctx.time + R.RESPAWN;
    if (!game.winner && killer?.ffa && killer !== victim) V.killed?.(killer, victim, weapon);
    if (!game.winner && killer?.ffa && killer !== victim && game.scoreOf(killer) >= game.scoreToWin) game.winner = killer; // the match ends on the next update
  });

  // highest score first, then fewest deaths; the winner always leads (two players can get there in the same frame)
  function rank() {
    const w = game.winner;
    return [...actors()].sort((a, b) => (b === w) - (a === w) || game.scoreOf(b) - game.scoreOf(a) || (a.stats?.deaths || 0) - (b.stats?.deaths || 0));
  }
  function finish(reason = 'Score atteint') {
    game.ranking = rank();
    const winner = game.winner, p = ctx.spectator?.on ? winner : ctx.player, weWon = winner === p;
    game.phase = 'over'; game.phaseTimeLeft = 0;
    game.ranking.forEach((a, i) => { a.frozen = true; if (a.ffa) { a.ffa.respawnAt = null; a.ffa.place = i + 1; } });
    winner.stats.mvps = (winner.stats.mvps || 0) + 1;
    const place = game.placeOf(p), score = { ...game.score };
    game.lastResult = { round: 1, winner: winner.name, weWon, reason, mvp: winner, place, score, mode: id, matchOver: true };
    game.history.push({ round: 1, winner: winner.name, weWon, reason, place });
    ev('match:end', { weWon, mode: id, winner, place, reason, score });
  }

  function placeCameraOnPlayer() {
    const cam = ctx.camera, p = ctx.player;
    if (!cam || !p?.getEyePosition) return;
    p.getEyePosition(cam.position);
    cam.rotation?.set?.(p.pitch || 0, p.yaw || 0, 0, 'YXZ');
  }

  return game;
}

const ENEMY_POOL = ['Faucon', 'Vipère', 'Loup', 'Corbeau', 'Aigle', 'Renard', 'Panthère', 'Bison', 'Héron', 'Cerf',
  'Spectre', 'Cobra', 'Orage', 'Lynx', 'Mistral', 'Scorpion', 'Chacal', 'Tonnerre', 'Fantôme', 'Vautour',
  'Mamba', 'Typhon', 'Hyène', 'Furie', 'Brasier', 'Crotale', 'Sirocco', 'Goule', 'Cyclone', 'Kraken',
  'Milan', 'Ours', 'Puma', 'Jaguar', 'Tigre', 'Orque', 'Foudre', 'Rafale', 'Silex', 'Venin'];
