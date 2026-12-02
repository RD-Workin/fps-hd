// Competitive mode smoke test + screenshots. node scripts/weapons/comptest.cjs outdir [ids...]  (vite dev server on :5199)
const { chromium } = require('playwright');
(async () => {
  const [out, ...ids] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/' + (process.env.MAP ? '?carte=' + process.env.MAP : ''), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud, null, { timeout: 120000 });
  await p.waitForTimeout(4000);
  const info = await p.evaluate(() => { const c = window.__ctx; c.game.setMode('comp'); c.game.setTeamSizes(4, 5); c.game.start(); c.paused = false; document.querySelector('.nv-menu')?.classList.remove('on');
    return { mode: c.game.mode, phase: c.game.phase, money: c.player.money, kit: c.player.kit, w: c.weapon.current, bots: c.bots.list.map(b => [b.name, b.team, b.money, b.weaponId, b.armor|0]) }; });
  console.log(JSON.stringify(info));
  if (process.env.FREEZE) await p.evaluate(() => { const g = window.__ctx.game; g.rules.FREEZE = 999; g.phaseTimeLeft = 999; });
  await p.waitForTimeout(1500);
  await p.evaluate(() => window.__ctx.shop.toggle());
  await p.waitForTimeout(500);
  await p.screenshot({ path: `${out}/shop.png` });
  await p.evaluate(() => window.__ctx.shop.close());
  for (const id of ids) {
    await p.evaluate(id => { const c = window.__ctx; c.player.money = 16000; c.game.phase === 'freeze' ? 0 : 0; c.weapon.give(id); c.input.aimDown = false; }, id);
    await p.waitForTimeout(+(process.env.WAIT || 3500));
    await p.screenshot({ path: `${out}/${id}_hip.png` });
    await p.evaluate(() => { window.__ctx.input.aimDown = true; });
    await p.waitForTimeout(+(process.env.WAIT || 3500));
    await p.screenshot({ path: `${out}/${id}_ads.png` });
    await p.evaluate(() => { window.__ctx.input.aimDown = false; });
  }
  console.log('errors', JSON.stringify(errs.filter(e => !/net::|Failed to load|fonts/.test(e)).slice(0, 12)));
  await b.close();
})();
