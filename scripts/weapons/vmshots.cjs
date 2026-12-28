// First-person weapon check: hip, ADS and reload frames for each weapon, game paused (vite dev server on :5199).
// node scripts/weapons/vmshots.cjs outdir [ids...]   env: FRAMES=0.05,0.2,... (reload fractions), NOADS=1, NORELOAD=1
const { chromium } = require('playwright');
(async () => {
  const [out = '/tmp/vm', ...argIds] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const ids = argIds.length ? argIds : ['rifle', 'sniper', 'p9', 'g45', 'm50', 'frelon', 'vega', 'brisant', 'enclume', 'kr7', 'c2', 'sr3', 'faucon', 'mistral', 'guepard', 'rafale', 'vipere', 'trident', 'murene', 'orage', 'colosse', 'tonnerre', 'rempart', 'guepe', 'lynx'];
  const frames = (process.env.FRAMES || '0.08,0.2,0.35,0.48,0.53,0.65,0.75,0.9').split(',').map(Number);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/' + (process.env.Q || '?carte=port'), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud && window.__ctx.weapon, null, { timeout: 180000 });
  await p.waitForFunction(() => !window.__ctx.loading, null, { timeout: 240000, polling: 500 }); // nothing is drawn behind the loading screen
  await p.evaluate(() => { const c = window.__ctx; c.game.setMode('sd'); c.game.setTeamSizes(1, 1); c.game.start(); c.paused = false;
    document.querySelector('.nv-menu')?.classList.remove('on'); const g = c.game; g.rules.FREEZE = 999; g.phaseTimeLeft = 999; });
  await p.waitForTimeout(5000);
  await p.addStyleTag({ content: '#hud,body>*:not(#app){display:none!important}' });
  // look at a wall-free, lit direction; then freeze the simulation (we drive the weapon by hand)
  await p.evaluate(() => { const c = window.__ctx; c.paused = true; c.player.pitch = -0.05; if (c.bots) for (const bt of c.bots.list) bt.position.y = -500; });
  const step = (n, dt) => p.evaluate(([n, dt]) => { const c = window.__ctx, w = c.weapon; c.input.reloadPressed = false; c.input.firePressed = false; c.input.fireDown = false;
    for (let i = 0; i < n; i++) { c.time += dt; w.update(dt); } }, [n, dt]);
  for (const id of ids) {
    await p.evaluate(id => { const c = window.__ctx, w = c.weapon; c.input.aimDown = false; w.give(id); }, id);
    await step(60, 1 / 60); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${id}_hip.png` });
    if (!process.env.NOADS) {
      await p.evaluate(() => { window.__ctx.input.aimDown = true; }); await step(60, 1 / 60); await p.waitForTimeout(400);
      await p.screenshot({ path: `${out}/${id}_ads.png` });
      await p.evaluate(() => { window.__ctx.input.aimDown = false; }); await step(60, 1 / 60);
    }
    if (!process.env.NORELOAD) {
      const dur = await p.evaluate(() => { const w = window.__ctx.weapon; w.mag = 0; w.reserve = 90; w.startReload(); return w.def.shell ? 0 : (w.def.reloadEmpty || 2); });
      if (!dur) continue;
      let t = 0;
      for (const f of frames) { const target = f * dur, n = Math.max(0, Math.round((target - t) * 120)); await step(n, 1 / 120); t += n / 120;
        await p.waitForTimeout(250); await p.screenshot({ path: `${out}/${id}_r${String(Math.round(f * 100)).padStart(2, '0')}.png` }); }
      await step(600, 1 / 60);
    }
  }
  console.log('errors', JSON.stringify(errs.filter(e => !/net::|Failed to load|fonts/.test(e)).slice(0, 12)));
  await b.close();
})();
