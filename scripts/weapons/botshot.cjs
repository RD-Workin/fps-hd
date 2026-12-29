// Third-person weapon check: lines bots up in front of the camera, each holding a weapon, and takes screenshots.
// node scripts/weapons/botshot.cjs outdir [ids...]   (vite dev server on :5199; env WAIT ms, DIST m, KIT: attachments of all, as JSON, or one list entry per weapon; CAMO)
const { chromium } = require('playwright');
(async () => {
  const [out, ...args] = process.argv.slice(2);
  const ids = args.length ? args : ['p9', 'g45', 'm50', 'frelon', 'vega', 'brisant', 'enclume', 'c2', 'kr7', 'rifle', 'sr3', 'sniper', 'faucon', 'mistral', 'guepard', 'rafale', 'vipere', 'trident', 'murene', 'orage', 'colosse', 'tonnerre', 'rempart', 'guepe', 'lynx'];
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud, null, { timeout: 120000 });
  await p.waitForFunction(() => !window.__ctx.loading, null, { timeout: 240000, polling: 500 }); // nothing is drawn behind the loading screen
  await p.waitForTimeout(4000);
  await p.evaluate(n => { const c = window.__ctx; c.game.setMode('sd'); c.game.setTeamSizes(n, n); c.game.start(); c.paused = false;
    document.querySelector('.nv-menu')?.classList.remove('on'); const g = c.game; g.rules.FREEZE = 999; g.phaseTimeLeft = 999; }, Math.ceil(ids.length / 2) + 1);
  await p.waitForTimeout(3000);
  const PER = +(process.env.PER || 4);
  await p.waitForFunction(() => window.__ctx.bots.list.some(b => b.model.isHD), null, { timeout: 120000 }).catch(() => {});
  const place = async (side, n0) => p.evaluate(({ ids, side, n0, PER, dist, kit, camo }) => {
    const c = window.__ctx, pl = c.player, yaw = pl.yaw, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const bots = c.bots.list.filter(b => b !== pl);
    if (c.weapon.viewmodel) c.weapon.viewmodel.visible = false; c.camera.children.forEach(o => (o.visible = false));
    const shown = ids.slice(n0, n0 + PER);
    bots.forEach((bt, i) => {
      if (i >= shown.length) { bt.position.set(0, -50, 0); bt.model.root.visible = false; return; }
      const off = (i - (shown.length - 1) / 2) * 0.8 - 0.9;
      const pos = pl.position.clone(); pos.x += f.x * dist + r.x * off; pos.z += f.z * dist + r.z * off;
      if (kit) bt.attOf = () => (Array.isArray(kit) ? kit[n0 + i] : kit); bt.setWeapon(shown[i]); if (camo) bt.model.setWeapon(shown[i], camo, bt.att); bt.spawn(pos, yaw + Math.PI + side, bt.team); bt.ready = 1; bt.frozen = true;
    });
    return shown;
  }, { ids, side, n0, PER, dist: +(process.env.DIST || 2.6), kit: JSON.parse(process.env.KIT || 'null'), camo: process.env.CAMO || null });
  for (const [tag, side] of [['side', Math.PI / 2], ['front', 0.5]]) for (let n0 = 0; n0 < ids.length; n0 += PER) {
    const shown = await place(side, n0);
    await p.waitForTimeout(+(process.env.WAIT || 6000));
    await p.screenshot({ path: `${out}/${tag}_${n0 / PER}.png` });
    console.log(tag, n0 / PER, shown.join(' '));
  }
  console.log('errors', JSON.stringify(errs.filter(e => !/net::|Failed to load|fonts/.test(e)).slice(0, 12)));
  await b.close();
})();
