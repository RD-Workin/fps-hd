// Visual check: node scripts/gfx/shots.cjs <outdir> [w h]  (vite preview on :4173). HUD hidden.
// Shots: every bomb site (wide), the port, a street, and a line of soldiers in front of the camera (soldats_*.png).
const { chromium } = require('playwright');
(async () => {
  const [out = '/tmp/gfx', w = '1600', h = '900'] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +w, height: +h } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); localStorage.setItem('nova.gfx.quality', 'high'); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:4173/' + (process.env.Q || '?carte'), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud, null, { timeout: 180000 });
  await p.evaluate(() => { const c = window.__ctx; c.game.setMode('sd'); c.game.setTeamSizes(5, 5); c.game.start(); c.paused = false; document.querySelector('.nv-menu')?.classList.remove('on'); const g = c.game; g.rules.FREEZE = 999; g.phaseTimeLeft = 999; });
  await p.waitForFunction(() => window.__ctx.bots.list.some(b => b.model.isHD), null, { timeout: 120000 }).catch(() => console.log('no HD soldier'));
  await p.waitForTimeout(3000);
  await p.addStyleTag({ content: '#hud,body>*:not(#app){display:none!important}' });
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const cam = async (name, x, y, z, lx, ly, lz, wait = 2500) => {
    if (only.length && !only.some(o => name.startsWith(o))) return;
    await p.evaluate(([x, y, z, lx, ly, lz]) => { // through the player's eyes (the HUD / player own the camera)
      const c = window.__ctx, pl = c.player, dx = lx - x, dz = lz - z;
      c.paused = false; pl.position.set(x, c.world.nav?.floorAt?.(x, z) ?? 0, z); pl.yaw = Math.atan2(-dx, -dz);
      pl.pitch = Math.atan2(ly - y, Math.hypot(dx, dz)); if (c.weapon.viewmodel) c.weapon.viewmodel.visible = false;
      c.bots.list.forEach(b => { if (b !== pl && !window.__line) b.position.set(0, -80, 0); });
    }, [x, y, z, lx, ly, lz]);
    await p.waitForTimeout(wait);
    await p.screenshot({ path: `${out}/${name}.png` });
  };
  // soldiers: 4 bots of each side posed in a row in a street of the citadel
  const line = async (name, x, z, yaw, dist, side, poseFn) => {
    if (only.length && !only.some(o => name.startsWith(o))) return;
    await p.evaluate(({ x, z, yaw, dist, side, poseFn }) => {
      const c = window.__ctx, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, r = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      c.paused = false; const pl = c.player; pl.position.set(x, c.world.nav?.floorAt?.(x, z) ?? 0, z); pl.yaw = yaw; pl.pitch = -0.05;
      if (c.weapon.viewmodel) c.weapon.viewmodel.visible = !!window.__vm;
      const pool = c.bots.list.filter(b => b !== c.player), bots = side === 'all' ? [...pool.filter(b => b.team === 'ATK').slice(0, 2), ...pool.filter(b => b.team === 'DEF').slice(0, 2)] : pool.filter(b => b.team === side).slice(0, 4);
      c.bots.list.forEach(b => { if (!bots.includes(b)) { b.position.set(0, -80, 0); } });
      bots.forEach((bt, i) => {
        const off = (i - 1.5) * 1.25, d = dist + (i % 2) * 1.2;
        const pos = new c.THREE.Vector3(x + f.x * d + r.x * off, 0, z + f.z * d + r.z * off);
        pos.y = c.world.nav?.floorAt?.(pos.x, pos.z) ?? 0;
        bt.spawn(pos, yaw + Math.PI + (i - 1.5) * 0.35, bt.team); bt.frozen = true; bt.goal = null;
      });
      window.__line = bots;
    }, { x, z, yaw, dist, side, poseFn });
    await p.waitForTimeout(3000);
    await p.screenshot({ path: `${out}/${name}.png` });
  };
  const sites = await p.evaluate(() => window.__ctx.world.allSites.map(s => ({ n: s.name, x: s.center.x, y: s.center.y || 0, z: s.center.z })));
  for (const s of sites) await cam('site_' + s.n, s.x + 9, 1.7, s.z + 9, s.x, 1.2, s.z);
  const sp = await p.evaluate(() => { const s = window.__ctx.world.spawns.ATK[0]; return { x: s.pos.x, z: s.pos.z, yaw: s.yaw }; });
  await cam('rue', sp.x, 1.7, sp.z, sp.x - Math.sin(sp.yaw) * 20, 1.4, sp.z - Math.cos(sp.yaw) * 20);
  await line('soldats', sp.x, sp.z, sp.yaw, 4.2, 'all');
  await line('soldats_proche', sp.x, sp.z, sp.yaw, 2.4, 'all');
  console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 8)));
  await b.close();
})();
