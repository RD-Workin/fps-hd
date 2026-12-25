// Do the bots use their kill streak rewards (game/botStreaks.js), and how often? Bots-only matches without rendering (the
// player stays out). Needs vite on :5199.
// node scripts/bots/streaks.cjs <sd|comp|tdm|dom|ctf|ffa> <perSide> <simulated seconds> [seed] [off: bots never use them]
// earned / used: rewards per kind · wait: mean s between earning and use · left: still unused at the end (owners alive or not) ·
// droneShare: share of the live time with a drone up, per side · best: longest streak · nukes, wins ATK/DEF, strike kills.
const { chromium } = require('playwright');
(async () => {
  const [mode = 'tdm', side = '10', secs = '600', seed = '1', off = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); }); // otherwise the menu asks who is playing
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  const r = await p.evaluate(async ([mode, side, secs, seed, off]) => {
    window.requestAnimationFrame = () => 0;
    let s = seed * 7919 + 13; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const c = window.__ctx, g = c.game, DT = 1 / 30, sd = mode === 'sd' || mode === 'comp';
    g.setMode(mode); g.setTeamSizes(side - (sd ? 1 : 0), side); g.setFfaSettings?.({ bots: side * 2, score: 20000 }); g.setTdmSettings?.({ score: 50000 }); g.setDomSettings?.({ score: 5000 }); g.start();
    if (off) for (const id of ['nuke', 'strike', 'supply']) c[id].can = () => false; if (off) { c.drone.can = () => false; c.strike.callFor = () => false; }
    const earned = {}, used = {}, waits = [], n = { kills: 0, strikeKills: 0, best: 0, nukes: [], atk: 0, def: 0, matches: 0 }, up = { ATK: 0, DEF: 0 }; let live = 0;
    const use = id => ({ actor }) => { used[id] = (used[id] || 0) + 1; waits.push(c.time - c.streaks.of(actor).at); if (id === 'nuke') n.nukes.push(Math.round(c.time)); };
    c.events.on('drone:launch', use('drone')); c.events.on('supply:drop', use('supply')); c.events.on('strike:call', use('strike')); c.events.on('nuke:launch', use('nuke'));
    c.events.on('actor:killed', ({ killer, victim, weapon }) => {
      if (!killer?.isBot || killer === victim) return; n.kills++; if (weapon === 'strike') { n.strikeKills++; return; }
      const k = c.streaks.of(killer).count; n.best = Math.max(n.best, k); for (const x of c.streaks.list) if (k && k % x.kills === 0) earned[x.id] = (earned[x.id] || 0) + 1;
    });
    c.events.on('round:end', e => { if (e.winner === 'ATK') n.atk++; else n.def++; });
    c.events.on('match:end', () => n.matches++);
    const wall = performance.now(); let f = 0;
    for (; f < secs / DT && performance.now() - wall < 480000; f++) {
      c.time += DT; const P = c.player; P.alive = false; P.position.set(0, -50, 0); if (P.ffa) P.ffa.respawnAt = null; for (const m of ['tdm', 'dom', 'ctf']) if (P[m]) P[m].respawnAt = null;
      c.bots.update(DT); g.update(DT); c.streaks.update(DT); c.grenades.update(DT); c.gear?.update(DT);
      if (g.phase === 'live') { live++; for (const t of ['ATK', 'DEF']) if (c.bots.list.some(a => a.team === t && c.drone.covers(a))) up[t]++; }
      if (g.phase === 'over') { g.restart(); }
      if (f % 300 === 0) await new Promise(r => setTimeout(r));
    }
    const left = {}; for (const a of c.bots.list) for (const [id, k] of Object.entries(c.streaks.of(a).stock)) left[id] = (left[id] || 0) + k;
    return { mode, side, seconds: Math.round(f * DT), earned, used, left, wait: +(waits.reduce((a, b) => a + b, 0) / (waits.length || 1)).toFixed(1), droneShare: [up.ATK, up.DEF].map(x => +(x / live).toFixed(2)), ...n, score: g.score };
  }, [mode, +side, +secs, +seed, off]);
  console.log(JSON.stringify(r), errs.length ? errs.slice(0, 3) : ''); await b.close();
})();
