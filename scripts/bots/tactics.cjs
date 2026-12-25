// Do the bots fight like people? Bots-only matches without rendering (the player stays out).
// npx vite build && npx vite preview --port 4173, then
// [TRACE=file.js: window.__trace(ctx, bombSince) called every live frame, prints window.__out]
// node scripts/bots/tactics.cjs http://localhost:4173/ <sd|tdm|ffa|ctf> <perSide> <simulated seconds> [easy|normal|veteran] [seed]
// Positions count from 8 s after a bot (re)appears: spawn groups are not crowds.
// crowded: share of the time with 5 bots or more (any side) within 8 m of a bot · mates: same with 4 team-mates or more ·
// heap: share of all living bots inside the most crowded 12 m circle · stuck2: share of the time with a team-mate < 1.6 m away ·
// drop: seconds a bomb dropped by a dead carrier stays on the ground (mean, 90th percentile, longest, share over 15 s) ·
// nearMean: same mean when an attacker was within 40 m of it · lost: rounds that end with the bomb on the ground · flank: share of the kills where the victim was not facing the killer (> 60 deg) ·
// flag (ctf): flags taken, captured, returned ·
// traded: share of the deaths avenged by a team-mate within 4 s (the killer killed) · alone: deaths with no team-mate within 15 m · plantWon: rounds won
// by the attackers after a plant · len: live seconds per round ·
// open: share of the time a hurt or reloading bot in a fight spends in sight of its enemy · atk: rounds won by the attackers · ms: CPU per frame for the bots (mean, 99.9th percentile, worst).
const { chromium } = require('playwright');
(async () => {
  const [url, mode = 'sd', side = '10', secs = '600', level = 'normal', seed = '1'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; });
  await p.waitForFunction(() => window.__ctx.world.hiddenRoots || window.__ctx.world.map !== 'port', null, { timeout: 180000 }); // HD map props and their colliders
  if (process.env.TRACE) await p.evaluate(require('fs').readFileSync(process.env.TRACE, 'utf8'));
  const r = await p.evaluate(async ([mode, side, secs, level, seed]) => {
    let s = seed * 7919 + 13; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const c = window.__ctx, g = c.game, DT = 1 / 30, hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), sd = mode === 'sd' || mode === 'comp';
    g.setMode(mode); c.bots.setSkill(level); g.setObjectiveMode?.('auto'); g.setTeamSizes(side - (sd ? 1 : 0), side); g.setFfaSettings?.({ bots: side * 2 }); g.start(); c.paused = true;
    const S = { n: 0, crowd: 0, mates: 0, close: 0, heap: 0, ticks: 0, kills: 0, flank: 0, weak: 0, open: 0, rounds: 0, atk: 0, plants: 0, lost: 0, live: 0, ms: 0, frames: 0, kA: 0, kD: 0, traded: 0, alone: 0, pWon: 0 }, last = [], drops = [], nears = [], costs = [], cells = new Map(), reasons = {};
    let since = null, near = false, planted = false; const born = new Map(); let wasLive = false;
    c.events.on('actor:killed', e => {
      const v = e.victim || e.actor || e.target, k = e.killer || e.attacker; if (!v || v.isPlayer || !k || k.isPlayer) return;
      S.kills++; if (k.team === 'ATK') S.kA++; else S.kD++;
      for (const q of last) if (!q.done && k.team === q.team && v === q.by && c.time - q.t < 4) { q.done = true; S.traded++; }
      if (last.length > 60) last.splice(0, 30); last.push({ team: v.team, by: k, t: c.time });
      if (mode !== 'ffa' && !c.bots.list.some(o => o !== v && o.alive && o.team === v.team && hd(o.position, v.position) < 15)) S.alone++;
      let a = Math.atan2(-(k.position.x - v.position.x), -(k.position.z - v.position.z)) - v.yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (a > Math.PI / 3) S.flank++;
    });
    c.events.on('round:end', e => { S.rounds++; if (e.winner === 'ATK') S.atk++; if (planted && e.winner === 'ATK') S.pWon++; planted = false; reasons[e.reason] = (reasons[e.reason] || 0) + 1; if (g.bomb.state === 'dropped') { S.lost++; if (since != null) { drops.push(c.time - since); if (near) nears.push(c.time - since); } } since = null; });
    c.events.on('bomb:dropped', () => { since = c.time; const q = g.bomb.position; near = c.bots.list.some(a => a.alive && a.team === 'ATK' && hd(a.position, q) < 40); });
    c.events.on('bomb:pickup', () => { if (since != null) { const d = c.time - since; drops.push(d); if (near) nears.push(d); } since = null; });
    const flag = { taken: 0, captured: 0, returned: 0 }; for (const k in flag) c.events.on('flag:' + k, () => flag[k]++);
    c.events.on('bomb:planted', () => { S.plants++; planted = true; });
    const V = c.THREE.Vector3, e1 = new V(), e2 = new V(), wall = performance.now();
    for (let f = 0; f < secs / DT && performance.now() - wall < 540000; f++) {
      c.time += DT; const t0 = performance.now(); c.bots.update(DT); const cost = performance.now() - t0; S.ms += cost; S.frames++; if (g.phase === 'live') costs.push(cost);
      g.update(DT); c.world.update?.(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.paused = true; c.effects?.update?.(DT);
      if (g.phase === 'over') g.restart();
      if (sd) { if (g.phase === 'live' && c.player.alive) { c.player.position.set(0, -50, 0); c.combat.applyDamage(c.player, 999, c.actors.find(a => a.team !== c.player.team && a.alive)); } }
      else { c.player.alive = false; for (const k of ['tdm', 'dom', 'ffa', 'ctf']) if (c.player[k]) c.player[k].respawnAt = null; c.player.position.set(0, -50, 0); }
      if (f % 900 === 0) await new Promise(r => setTimeout(r, 0));
      if (g.phase !== 'live') { wasLive = false; continue; }
      if (!wasLive) born.clear(); wasLive = true;
      for (const a of c.bots.list) if (!a.alive) born.delete(a); else if (!born.has(a)) born.set(a, c.time);
      if (window.__trace) window.__trace(c, since);
      S.live += DT; if (f % 15) continue;
      const L = c.bots.list.filter(a => a.alive && c.time - born.get(a) > 8); if (L.length < 4) continue;
      let top = 0; S.ticks++;
      for (const a of L) {
        let all = 0, m = 0, tw = 0, nn = 99;
        for (const o of L) { const d = hd(a.position, o.position); if (d < 12) tw++; if (o === a) continue; const mate = mode !== 'ffa' && o.team === a.team; if (d < 8) { all++; if (mate) m++; } if (mate && d < nn) nn = d; }
        S.n++; if (nn < 1.6) S.close++; if (m >= 4) S.mates++; top = Math.max(top, tw / L.length);
        if (all >= 5) { S.crowd++; const k = Math.round(a.position.x / 8) * 8 + ',' + Math.round(a.position.z / 8) * 8; cells.set(k, (cells.get(k) || 0) + 1); }
        if (a.target?.alive && (a.health < 45 || a.reloadT >= 0) && c.time - a.lastKnownT < 4) { S.weak++; if (c.physics.lineOfSight(a.getEyePosition(e1), a.target.getEyePosition(e2))) S.open++; }
      }
      S.heap += top;
    }
    const pc = (a, b, d = 1) => +(100 * a / Math.max(1, b)).toFixed(d); drops.sort((a, b) => a - b); costs.sort((a, b) => a - b);
    return { crowded: pc(S.crowd, S.n), mates: pc(S.mates, S.n), heap: pc(S.heap, S.ticks, 0), stuck2: pc(S.close, S.n), kpm: +(S.kills / S.live * 60).toFixed(1), flank: pc(S.flank, S.kills), traded: pc(S.traded, S.kills), alone: pc(S.alone, S.kills), open: pc(S.open, S.weak), k: [S.kA, S.kD],
      ...(sd ? { rounds: S.rounds, atk: S.atk, plants: S.plants, plantWon: S.pWon, len: Math.round(S.live / Math.max(1, S.rounds)), lost: S.lost, drops: drops.map(d => +d.toFixed(1)), nearMean: +(nears.reduce((a, b) => a + b, 0) / Math.max(1, nears.length)).toFixed(1), dropMean: +(drops.reduce((a, b) => a + b, 0) / Math.max(1, drops.length)).toFixed(1), drop90: +(drops[Math.floor(drops.length * 0.9)] || 0).toFixed(1), over15: pc(drops.filter(d => d > 15).length, drops.length), reasons } : {}),
      ...(mode === 'ctf' ? { flag, ctfRounds: S.rounds, atk: S.atk } : {}),
      ms: +(S.ms / S.frames).toFixed(2), ms999: +(costs[Math.floor(costs.length * 0.999)] || 0).toFixed(1), msMax: +(costs[costs.length - 1] || 0).toFixed(0), sim: Math.round(S.frames * DT), wall: Math.round((performance.now() - wall) / 1000), hot: [...cells].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => k + ':' + pc(v, S.crowd, 0) + '%') };
  }, [mode, +side, +secs, level, +seed]);
  console.log(mode, side + 'c' + side, level, 's' + seed, JSON.stringify(r)); if (process.env.TRACE) console.log((await p.evaluate(() => window.__out || [])).join('\n')); if (errs.length) console.log('ERRORS', [...new Set(errs)].slice(0, 5));
  await b.close();
})();
