// node scripts/maps/modetest.cjs [seconds] [modes] [map id] : for each mode (sd, ctf, zombie, ffa, gun, tdm, dom) start a game and simulate N seconds of
// game time with fixed 1/30 s steps (no rendering in between), then report the state. Rendering is stopped (ctx.paused).
const { chromium } = require('playwright');
(async () => {
  const [secs = '120', modes = 'sd,ctf,zombie,ffa,gun,tdm,dom', map = 'port'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto(`http://localhost:4173/?carte=${map}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 180000 });
  for (const mode of modes.split(',')) {
    const out = await p.evaluate(async ([mode, secs]) => {
      const c = window.__ctx, g = c.game, log = [];
      c.world.setQuality('low');
      g.setMode(mode); await c.zombiesReady; if (g.started) g.restart?.(); else g.start();
      if (mode === 'sd') g.setTeamSizes?.(4, 5);
      c.paused = true; // stop the rAF simulation; we step by hand
      const ev = []; const offs = ['round:end', 'bomb:planted', 'bomb:defused', 'bomb:exploded', 'flag:captured', 'flag:taken', 'zone:captured', 'zone:neutral', 'zombie:wave', 'zombie:cleared', 'match:end', 'actor:killed', 'player:respawn', 'actor:respawn'].map(n => c.events.on(n, e => ev.push(n)));
      const dt = 1 / 30, steps = Math.round(secs / dt), last = new Map(), still = new Map();
      for (let i = 0; i < steps; i++) {
        c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); g.update(dt); c.paused = false; c.grenades?.update?.(dt); c.paused = true; c.effects?.update?.(dt);
        if (i % 30 === 0) for (const bt of c.bots.list) { if (!bt.alive || bt.frozen) continue; const q = last.get(bt); if (q && Math.hypot(q.x - bt.position.x, q.z - bt.position.z) < 0.2) still.set(bt, (still.get(bt) || 0) + 1); else still.set(bt, 0); last.set(bt, bt.position.clone()); }
        if (i % 300 === 0) await new Promise(r => setTimeout(r, 0));
      }
      offs.forEach(f => f?.());
      const count = {}; for (const n of ev) count[n] = (count[n] || 0) + 1;
      const stuck = [...still].filter(([bt, n]) => n >= 20 && bt.alive).map(([bt, n]) => `${bt.name}@${bt.position.x.toFixed(0)},${bt.position.y.toFixed(1)},${bt.position.z.toFixed(0)} (${n}s)`);
      return `${mode}: phase ${g.phase} round ${g.round} score ${JSON.stringify(g.score)} wave ${g.wave ?? '-'} events ${JSON.stringify(count)}\n   still>20s: ${stuck.join(' ') || 'none'}`;
    }, [mode, +secs]);
    console.log(out);
  }
  console.log('errors:', JSON.stringify([...new Set(errs)].slice(0, 10), null, 1));
  await b.close();
})();
