// Infecté: X survivors against N infected (1 by default). Whoever dies joins the infected, who come back for ever with a knife, a throwing
// knife and a tactical beacon. The infected win when nobody is left, the survivors when somebody holds out for Y minutes.
// - The survivors all carry the same weapon, drawn at the start of the match. The first infected have it too, until their first kill.
// - Teams: survivors 'ATK', infected 'DEF'. A survivor changes side when he comes back, not when he falls (corpse, killcam).
// - Last survivor: the infected see him on their maps (`revealed`, hud/minimap.js, hud/bigmap.js).
// Same contract as the S&D object so the HUD, bots, weapon and audio keep working. See docs/decisions/infected.md.
import * as THREE from 'three';
import { PRIMARIES } from '../weapon/loadout.js';
import { createRespawnRules } from './respawn.js';
import { createQuietSpawns, openGround } from './quietSpawns.js';
import { seat } from '../core/teams.js';

export const INF_RULES = { FREEZE: 3, PICK: 10, BONUS: 50, RESPAWN: 4, SURVIVORS: 11, MAX_SURVIVORS: 39, INFECTED: 1, MAX_INFECTED: 10, MINUTES: 5, MIN_MINUTES: 1, MAX_MINUTES: 20, COME_BACK: 38, DRAW: 0.5 };
const KNIFE = 'knife';
const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function createInfected(ctx, sd, options = {}) {
  const R = { ...INF_RULES, ...(options.rules || {}) };
  const ev = (n, p) => ctx.events?.emit?.(n, p), actors = () => ctx.actors || [], world = () => ctx.world || {};
  const ensureStats = a => { if (a && !a.stats) a.stats = { kills: 0, deaths: 0, score: 0, plants: 0, defuses: 0 }; return a?.stats; };
  // comes back within reach of a survivor (one who is a long way off waits for nobody), out of sight
  const spots = createQuietSpawns(ctx, { nearMates: true, bias: (a, c) => { let d = Infinity; for (const s of survivors()) d = Math.min(d, hd(s.position, c)); return d === Infinity ? 0 : -Math.min(d, 45) - Math.abs(d - R.COME_BACK) * 1.2; } });
  const survivors = () => actors().filter(a => a.team === 'ATK' && a.alive);
  let lastFallen = null; // the last survivor to have been killed

  const game = {
    mode: 'inf', phase: 'menu', round: 1, roundTimeLeft: R.MINUTES * 60, phaseTimeLeft: 0, elapsed: 0,
    roundsToWin: 1, started: false, rules: R, winner: null, first: null, gun: 'rifle', last: null,
    bomb: { state: 'none', carrier: null, position: null, site: null, timeLeft: 0, planter: null, defuser: null },
    useProgress: 0, useLabel: '', useAction: null, lastResult: null, history: [], siteAt: () => null, isMatchPoint: false,
    rewardFor: (id, a) => id === 'nuke' && a?.team === 'ATK', // no kill streaks but the nuke, a way for the survivors to win
    beaconStays: true, // the beacon keeps working until it is moved or destroyed
    settings: { survivors: R.SURVIVORS, infected: R.INFECTED, minutes: R.MINUTES }, // during a match they apply to the next one
    setInfSettings(s = {}) {
      const S = this.settings, was = this.botCount;
      if (s.survivors != null) S.survivors = Math.max(1, Math.min(R.MAX_SURVIVORS, s.survivors | 0));
      if (s.infected != null) S.infected = Math.min(R.MAX_INFECTED, s.infected | 0);
      S.infected = Math.max(1, Math.min(S.infected, R.MAX_SURVIVORS + 1 - S.survivors)); // 40 soldiers at most
      if (+s.minutes > 0) S.minutes = Math.max(R.MIN_MINUTES, Math.min(R.MAX_MINUTES, +s.minutes));
      if (!this.started) this.roundTimeLeft = S.minutes * 60;
      if (this.botCount !== was && !this.started && ctx.game?.mode === 'inf') this.init();
    },
    get botCount() { return this.settings.survivors + this.settings.infected - 1 + seat(ctx); }, // the player is one of them
    // shared menu settings stay on the S&D object, never rebuild its roster from here
    setTeamSizes(a, e) { sd.allyCount = Math.max(0, a | 0); sd.enemyCount = Math.max(1, e | 0); sd.applyTimings?.(); },
    setTimings(r, b) { sd.setTimings(r, b); }, autoTimings() { return sd.autoTimings(); }, setObjectiveMode(m) { sd.setObjectiveMode(m); },
    setPreferredSide(side) { sd.preferredSide = side === 'DEF' || side === 'RND' ? side : 'ATK'; },
    get playerTeam() { return ctx.player?.team || 'ATK'; },
    get freezeTimeLeft() { return this.phase === 'freeze' ? this.phaseTimeLeft : 0; },
    isAlly(a) { return !!a && a.team === ctx.player?.team; },
    aliveCount(team) { return actors().filter(a => a.alive && (!team || a.team === team)).length; },
    // a survivor who has just fallen already counts as infected
    isInfected(a) { return !!a && (a.team === 'DEF' || !!a.inf?.fallen); },
    get survivorCount() { return actors().filter(a => !this.isInfected(a)).length; },
    get infectedCount() { return actors().length - this.survivorCount; },
    get score() { const s = this.survivorCount, i = this.infectedCount; return this.isInfected(ctx.player) ? { us: i, them: s } : { us: s, them: i }; },
    /** the infected know where this survivor is (the last one), for `viewer` */
    revealed(a, viewer = ctx.player) { return !!a && a === this.last && a.alive && this.phase === 'live' && viewer?.team === 'DEF'; },

    // read by weapon/index.js and grenades/index.js
    weaponFor(a) { return a?.team === 'DEF' && !a.inf?.armed ? KNIFE : this.gun; },
    grenadeKit(a) { return a?.team === 'DEF' ? { knife: 1, beacon: 1 } : { frag: 1, flash: 1 }; },

    enter() { world().setObjectives?.('AB'); sd.phase = 'menu'; this.init(); },
    leave() {
      for (const a of actors()) { a.inf = null; a.frozen = false; }
      ctx.beacons?.clear(); ctx.player.team = 'ATK'; ctx.player.melee = false;
      sd.phase = 'off'; // the S&D object rebuilds its own roster when it becomes active again
      this.started = false; this.phase = 'menu'; this.last = null;
    },
    init() {
      ctx.player.team = 'ATK';
      ctx.bots?.setup?.(shuffle(NAMES).slice(0, this.botCount).map(name => ({ name, team: 'ATK', ally: true })));
      ctx.refreshActors?.();
      for (const a of actors()) { a.stats = null; ensureStats(a); a.inf = null; }
      this.phase = 'menu'; this.last = this.winner = null; spots.reset();
      scatter(); for (const a of actors()) a.frozen = true;
    },
    start() {
      if (this.started) return;
      this.started = true; sd.phase = 'off'; // stops the S&D menu camera orbit
      if ((ctx.bots?.list?.length ?? 0) !== this.botCount) this.init();
      this.lastResult = null; this.history = []; this.winner = this.last = lastFallen = null; this.elapsed = 0; this.roundTimeLeft = this.settings.minutes * 60;
      this.gun = options.infGun || PRIMARIES[Math.random() * PRIMARIES.length | 0];
      this.first = null; this.pickLeft = R.PICK; forced = this.forceFirst || null; // forceFirst: tests
      for (const a of actors()) { a.stats = null; ensureStats(a); a.team = 'ATK'; a.inf = { respawnAt: null, fallen: false, armed: false }; }
      this.phase = 'freeze'; this.phaseTimeLeft = R.FREEZE;
      ev('round:start', { round: 1, playerTeam: ctx.player.team, mode: 'inf' }); // first: the bots build their nav grid
      spots.reset(); scatter(); for (const a of actors()) a.frozen = true;
      for (const b of ctx.bots?.list || []) b.setWeapon?.(this.gun); // after the mix handed out by the bots module on round:start
      try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); }
      placeCameraOnPlayer();
    },
    restart() { this.started = false; this.start(); },
    actorUse() { return 0; },
    forceWin(actor, reason) { if (this.phase !== 'live') return false; finish('ATK', reason, actor); return true; }, // nuke: the survivors', even if its owner has fallen since

    update(dt) {
      for (const a of actors()) ensureStats(a);
      if (this.phase === 'freeze') {
        this.phaseTimeLeft -= dt; if (!built) { built = true; ctx.weapon?.prepare?.(KNIFE); } // the viewmodel is built now, not at the first death
        for (const a of actors()) a.frozen = true;
        if (this.phaseTimeLeft <= 0) { this.phase = 'live'; this.phaseTimeLeft = 0; for (const a of actors()) a.frozen = false; ev('round:live', { round: 1 }); }
      } else if (this.phase === 'live') {
        if (!this.first) { // everybody is a survivor until the first ones turn; the time to hold starts then
          this.pickLeft = Math.max(0, this.pickLeft - dt); respawns(); hands(); rules.update(dt); if (this.pickLeft <= 0) infect(); return;
        }
        this.elapsed += dt; this.roundTimeLeft = Math.max(0, this.roundTimeLeft - dt);
        respawns(); hands(); rules.update(dt);
        const left = actors().filter(a => !this.isInfected(a));
        if (!left.length) return finish('DEF', 'Plus aucun survivant');
        if (this.roundTimeLeft <= 0) return finish('ATK', 'Temps écoulé');
        if (left.length === 1 && this.last !== left[0]) { this.last = left[0]; ev('inf:last', { actor: this.last }); }
      }
    },
  };
  let built = false, forced = null;

  // ---------------------------------------------------------------- spawns
  function place(a, pos, yaw) { a.spawn?.(pos, yaw ?? 0, a.team); a.hasBomb = false; a.hasFlag = false; a.spawnedAt = ctx.time; }
  // everybody starts somewhere else, all over the map: of a few draws, the place farthest from those already given
  function scatter() {
    const pool = openGround(ctx), sp = [...(world().spawns?.ATK || []), ...(world().spawns?.DEF || [])], floorAt = world().nav?.floorAt, taken = [];
    for (const a of shuffle(actors())) {
      let best = null, bd = -1;
      for (let k = 0; k < 8; k++) {
        const c = pool.length ? pool[Math.random() * pool.length | 0] : sp[Math.random() * sp.length | 0]?.pos; if (!c) break;
        let d = Infinity; for (const t of taken) d = Math.min(d, hd(t, c)); if (d > bd) { bd = d; best = c; }
      }
      const pos = best ? new THREE.Vector3(best.x, best.y ?? floorAt?.(best.x, best.z) ?? 0, best.z) : new THREE.Vector3(); taken.push(pos);
      const b = world().coreBounds || { minX: 0, maxX: 0, minZ: 0, maxZ: 0 }; // facing the middle of the map, not a wall
      place(a, pos, Math.atan2(pos.x - (b.minX + b.maxX) / 2, pos.z - (b.minZ + b.maxZ) / 2));
    }
  }
  // the first infected: some of the players, turned where they stand, still holding their weapon
  function infect() {
    const list = shuffle(actors().filter(a => a.alive)); if (!list.length) return;
    if (forced?.alive) list.unshift(...list.splice(list.indexOf(forced), 1));
    const all = list.slice(0, Math.max(1, Math.min(game.settings.infected, list.length - 1)));
    for (const a of all) {
      a.team = 'DEF'; Object.assign(a.inf, { armed: true, from: a.stats.kills, kit: true }); // kit: his knife and beacon as soon as his hands are free
      if (!a.isPlayer) { a.model.setTeam('DEF'); a.resetAI(); }
    }
    game.first = all[0];
    for (const b of ctx.bots?.list || []) if (b.target) b.target = null;
    ev('inf:first', { actor: all.find(a => a.isPlayer) || all[0], count: all.length });
  }
  const rules = createRespawnRules(ctx, () => ctx.game?.mode === 'inf');
  function respawns() {
    const taken = [];
    for (const a of actors()) {
      const s = a.inf; if (a.alive || !s || s.respawnAt == null || ctx.time < s.respawnAt) continue;
      s.respawnAt = null; const turned = s.fallen; s.fallen = false;
      if (turned) a.team = 'DEF';
      const spot = spots.pick(a, taken); taken.push(spot.pos); // his beacon if he has one (quietSpawns.js)
      place(a, spot.pos.clone(), spot.yaw); a.frozen = false;
      if (a.isPlayer) { try { ctx.weapon?.resetForRound?.(); } catch (e) { console.warn(e); } }
      rules.protect(a);
      ev(a.isPlayer ? 'player:respawn' : 'actor:respawn', { actor: a });
      if (turned) ev('inf:turned', { actor: a });
    }
  }
  // the weapon each one must have. Changed here and not in the kill event, which fires in the middle of the shot.
  function hands() {
    for (const a of actors()) {
      const s = a.inf; if (!s || !a.alive) continue;
      if (s.kit && !(a.isPlayer && ctx.grenades?.busy)) { s.kit = false; ctx.grenades?.restock?.(a); }
      if (s.armed && a.stats.kills > s.from) { s.armed = false; ctx.grenades?.restock?.(a); ev('inf:knife', { actor: a }); }
      const id = game.weaponFor(a);
      if (a.isPlayer) { a.melee = id === KNIFE; if (ctx.weapon?.current !== id && !ctx.grenades?.busy) ctx.weapon?.arm?.(id); }
      else if (a.weaponId !== id) { a.setWeapon?.(id); a.burstLeft = 0; a.nextShot = Math.max(a.nextShot || 0, ctx.time + R.DRAW); }
    }
  }

  // ---------------------------------------------------------------- deaths (individual stats are counted by S&D's listener)
  ctx.events?.on?.('actor:killed', ({ killer, victim } = {}) => {
    if (ctx.game?.mode !== 'inf' || !game.started || game.phase !== 'live' || !victim?.inf) return;
    if (killer?.isPlayer && killer.team === 'ATK' && victim.team === 'DEF') ctx.weapon?.addMags?.(1); // the bots never run out
    victim.inf.respawnAt = ctx.time + R.RESPAWN;
    if (!game.first) return; // friendly fire before anybody is infected: he comes back a survivor
    if (victim.team === 'ATK') { victim.inf.fallen = true; victim.inf.held = game.elapsed; lastFallen = victim; // whatever killed him
      for (const a of survivors()) if (a !== victim) { a.stats.score = (a.stats.score || 0) + R.BONUS; if (a.isPlayer) ev('inf:bonus', { points: R.BONUS }); }
    }
  });

  function finish(winner, reason, hero = null) {
    const p = ctx.player, weWon = winner === 'ATK' ? !game.isInfected(p) || hero === p : true; // everybody is infected by then, the last survivor included: they all win
    game.phase = 'over'; game.phaseTimeLeft = 0; game.winner = winner; const score = { ...game.score };
    for (const a of actors()) { a.frozen = true; if (a.inf) a.inf.respawnAt = null; }
    const mvp = actors().filter(a => (winner === 'ATK') !== game.isInfected(a)).sort((a, b) => b.stats.kills - a.stats.kills || a.stats.deaths - b.stats.deaths)[0] || null;
    if (mvp) mvp.stats.mvps = (mvp.stats.mvps || 0) + 1;
    game.lastResult = { round: 1, winner, weWon, reason, mvp, score, matchOver: true, mode: 'inf', lastSurvivor: winner === 'DEF' ? lastFallen : null, survivors: game.survivorCount };
    game.history.push({ round: 1, winner, weWon, reason, mvp: mvp?.name || null });
    ev('match:end', { weWon, mode: 'inf', reason, score });
  }

  function placeCameraOnPlayer() {
    const cam = ctx.camera, p = ctx.player; if (!cam || !p?.getEyePosition) return;
    p.getEyePosition(cam.position); cam.rotation?.set?.(p.pitch || 0, p.yaw || 0, 0, 'YXZ');
  }
  return game;
}

const NAMES = ['Faucon', 'Vipère', 'Loup', 'Corbeau', 'Aigle', 'Renard', 'Panthère', 'Bison', 'Héron', 'Cerf', 'Spectre', 'Cobra', 'Orage', 'Lynx',
  'Mistral', 'Scorpion', 'Chacal', 'Tonnerre', 'Fantôme', 'Vautour', 'Mamba', 'Typhon', 'Hyène', 'Furie', 'Brasier', 'Crotale', 'Sirocco', 'Goule',
  'Cyclone', 'Kraken', 'Milan', 'Ours', 'Puma', 'Jaguar', 'Tigre', 'Orque', 'Foudre', 'Rafale', 'Silex', 'Venin'];
