// node scripts/maps/shots.cjs <carte> <outdir> : screenshots from fixed camera spots (HUD hidden). Spots: [name, x, y, z, lookX, lookY, lookZ]
const { chromium } = require('playwright');
const SPOTS = {
  barrage: [['vue_du_dessus', 0, 120, 70, 0, 0, -5], ['depuis_le_barrage', 0, 13, -50, 0, 2, 10], ['pont_haut', -30, 6, -4, 10, 6, -2], ['site_A', -20, 7, -22, -45, 3, -36],
    ['site_B', 4, 3, -24, -2, 1, -46], ['riviere_aval', 0, 3, 60, 0, 3, 10], ['rive_ouest', -60, 5, 56, -60, 4, 10], ['salle_turbines', 12, 1.8, -39, 2, 1.5, -46]],
  gare: [['vue_du_dessus', 0, 120, 70, 0, 0, -5], ['viaduc', -70, 12, -36, 20, 10, -36], ['tranchee', -70, 2, 7, 10, 1.5, 7], ['site_A', -40, 7, -14, -64, 3, -26],
    ['site_B', 60, 6, -16, 40, 0, -2], ['quais', -60, 6.5, -8, 20, 5, -8], ['hall_gare', 30, 4.8, -50, -10, 4, -56], ['rue_du_fret', 0, 5, 60, 0, 4, 10], ['arches', 0, 5, -20, 0, 6, -44]],
};
(async () => {
  const [map = 'barrage', out = '/tmp/shots', w = '1600', h = '900'] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto(`http://localhost:4173/?carte=${map}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 180000 });
  await p.evaluate(() => { const c = window.__ctx; c.game.setTeamSizes(4, 5); c.game.start(); c.paused = false; c.hud?.showMenu?.(null); });
  await p.waitForTimeout(4000);
  await p.addStyleTag({ content: '#hud,body>*:not(#app){display:none!important}' });
  for (const [name, x, y, z, lx, ly, lz] of SPOTS[map]) {
    await p.evaluate(([x, y, z, lx, ly, lz]) => { const c = window.__ctx; c.paused = true; c.player.frozen = true; c.camera.position.set(x, y, z); c.camera.lookAt(lx, ly, lz); c.camera.updateMatrixWorld(); c.__fixedCam = true; }, [x, y, z, lx, ly, lz]);
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${out}/${map}_${name}.png` });
  }
  await b.close();
})();
