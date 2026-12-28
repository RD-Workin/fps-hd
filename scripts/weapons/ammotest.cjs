// Ammo from corpses: each of the 12 weapons in hand, with a full starting reserve; the same bot killed again after a respawn.
// node scripts/weapons/ammotest.cjs   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => { const c = window.__ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality('low'); });
  const step = (n, shot) => p.evaluate(([n, shot]) => {
    const c = window.__ctx, dt = 1 / 30;
    for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); c.weapon.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); }
    if (shot) c.world.render(dt);
  }, [n, shot]);
  let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? 'OK  ' : 'FAIL', m, JSON.stringify(x)); };
  for (const m of ['tdm', 'sd']) {
    await p.evaluate(m => { const c = window.__ctx; c.game.setMode(m); c.game.setTeamSizes?.(1, 14); if (c.game.started) c.game.restart(); else c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); }, m);
    await step(2); await p.evaluate(() => { window.__ctx.game.phaseTimeLeft = 0.01; }); await step(5);
    // kills one enemy next to the player holding each weapon in turn; `same`: always the same bot, brought back each time
    const run = same => p.evaluate(same => {
      const c = window.__ctx, pl = c.player, w = c.weapon, res = {}, foes = c.bots.list.filter(b => b.team !== pl.team);
      Object.keys(w.defs).forEach((id, i) => {
        w.equip(id); const d = w.defs[id], before = w.reserve, foe = same ? foes[0] : foes[i + 1];
        const pos = pl.position.clone(); pos.x += 0.8; foe.spawn(pos, 0, foe.team); foe.protectedUntil = 0;
        c.combat.applyDamage(foe, 999, pl, { part: 'torso' });
        for (let k = 0; k < 3; k++) { c.time += 1 / 30; w.update(1 / 30); }
        res[id] = [before, w.reserve, w.reserve === before + d.loot];
      });
      return res;
    }, same);
    let r = await run(false); ok(Object.keys(r).length === 12 && Object.values(r).every(x => x[2]), `${m}: 12 weapons, one corpse each`, r);
    if (m === 'tdm') { r = await run(true); ok(Object.values(r).every(x => x[2]), `${m}: same enemy killed again`, r); }
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK', 'errors', JSON.stringify([...new Set(errs)].slice(0, 8))); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
