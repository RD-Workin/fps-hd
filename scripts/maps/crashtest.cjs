// node scripts/maps/crashtest.cjs <carte> [secs] [modes] [night]: like modetest but runs the full frame (world, hud, audio,
// render every 10 steps) and teleports the player around walkable spots, shooting, so player-side code paths run too.
const { chromium } = require('playwright');
(async () => {
  const [map = 'barrage', secs = '90', modes = 'sd,ctf,zombie,ffa', night = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message + ' | ' + (e.stack || '').split('\n').slice(1, 5).join(' ')));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(([q, w]) => { window.__Q = q; window.__W = w; }, [process.env.Q || 'low', process.env.W || '']);
  await p.goto(`http://localhost:4173/?carte=${map}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 180000 });
  for (const mode of modes.split(',')) {
    const out = await p.evaluate(async ([mode, secs, night]) => {
      const c = window.__ctx, g = c.game, errs = [];
      c.world.setQuality(window.__Q || 'low'); if (night) c.world.setNight?.(true); if (window.__W) c.world.setWeather?.(window.__W);
      g.setMode(mode); if (g.started) g.restart?.(); else g.start();
      c.paused = true;
      const dt = 1 / 30, steps = Math.round(secs / dt);
      const spots = c.bots.list.length ? null : null;
      for (let i = 0; i < steps; i++) {
        try {
          if (i % 150 === 0 && c.player.alive !== false) { const bt = c.bots.list[(i / 150) % c.bots.list.length | 0]; if (bt?.alive) { c.player.position?.copy?.(bt.position); c.player.position && (c.player.position.x += 3); } }
          c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); g.update(dt);
          c.world.update?.(dt); c.grenades.update(dt); c.effects?.update?.(dt); c.audio.update?.(dt); c.hud.update(dt); c.input.endFrame();
          if (i % 10 === 0) c.world.render(dt);
        } catch (e) { errs.push(`${i}: ${e.message} | ${(e.stack || '').split('\n').slice(1, 5).join(' ')}`); if (errs.length > 5) break; }
        if (i % 300 === 0) await new Promise(r => setTimeout(r, 0));
      }
      return `${mode}: phase ${g.phase} round ${g.round} score ${JSON.stringify(g.score)} wave ${g.wave ?? '-'}\n  ${errs.join('\n  ')}`;
    }, [mode, +secs, night]);
    console.log(out);
  }
  console.log('page errors:', JSON.stringify([...new Set(errs)].slice(0, 10), null, 1));
  await b.close();
})();
