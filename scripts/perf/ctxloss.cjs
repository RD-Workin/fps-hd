// WebGL context loss test (dev only): loses the context in game, restores it, checks the picture comes back (not black)
// and that the shadows are re-baked. node scripts/perf/ctxloss.cjs http://localhost:4173/?carte
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.on('console', m => { if (/\[main\]|\[world\]|error/i.test(m.text())) console.log(m.type(), m.text().slice(0, 200)); });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(process.argv[2] || 'http://localhost:4173/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__prewarmed, null, { timeout: 300000, polling: 1000 });
  const lum = (name) => p.evaluate((name) => { const ctx = window.__ctx; ctx.paused = true; ctx.player.position.set(0, ctx.world.minimap.floorAt(0, 30) ?? 0, 30); ctx.player.yaw = 0; ctx.player.update?.(0); ctx.world.render(1 / 60); const c = window.__ctx.renderer.domElement; if (name) window['__img_' + name] = c.toDataURL('image/png'); const g = document.createElement('canvas'); g.width = 48; g.height = 27; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return Math.round(s / (d.length / 4) / 3); }, name);
  await p.evaluate(async () => { const ctx = window.__ctx; ctx.game.start(); ctx.paused = false; for (let i = 0; i < 5; i++) await new Promise(r => requestAnimationFrame(r)); });
  console.log('before', await lum('before'));
  await p.evaluate(() => { window.__ext = window.__ctx.renderer.getContext().getExtension('WEBGL_lose_context'); window.__ext.loseContext(); });
  await p.waitForTimeout(1500);
  console.log('lost: overlay =', await p.evaluate(() => [...document.body.children].some(d => /Récupération/.test(d.textContent))));
  await p.evaluate(() => window.__ext.restoreContext());
  await p.waitForTimeout(4000);
  await p.evaluate(async () => { for (let i = 0; i < 5; i++) await new Promise(r => requestAnimationFrame(r)); });
  console.log('after', await lum('after'), 'overlay =', await p.evaluate(() => [...document.body.children].some(d => /Récupération|recharge/.test(d.textContent))), 'losses', await p.evaluate(() => window.__ctx.contextLosses));
  if (process.env.OUT) for (const n of ['before', 'after']) require('fs').writeFileSync(`${process.env.OUT}/ctx_${n}.png`, Buffer.from((await p.evaluate(n => window['__img_' + n], n)).split(',')[1], 'base64'));
  await b.close();
})();
