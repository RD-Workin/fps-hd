// Killcam check: an enemy with a given weapon kills the player; the game is stepped by hand (fixed 1/30 s) so the replay
// can be captured even with a software renderer. node scripts/weapons/killcamshot.cjs outdir [weaponId]  (vite on :5199)
const { chromium } = require('playwright');
(async () => {
  const [out, wid = 'kr7'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud, null, { timeout: 120000 });
  await p.waitForFunction(() => !window.__ctx.loading, null, { timeout: 240000, polling: 500 }); // nothing is drawn behind the loading screen
  await p.waitForTimeout(3000);
  await p.evaluate(() => { const c = window.__ctx; c.game.setMode('comp'); c.game.setTeamSizes(1, 1); c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); });
  await p.waitForFunction(() => window.__ctx.bots.list.some(b => b.model.isHD), null, { timeout: 60000 }).catch(() => {});
  const step = (n, render) => p.evaluate(async ([n, render]) => {
    const c = window.__ctx, dt = 1 / 30; c.paused = true;
    for (let i = 0; i < n; i++) {
      c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.grenades?.update?.(dt); c.effects?.update?.(dt); c.paused = false; c.hud.update(dt); c.paused = true; c.input.endFrame();
      if (i % 60 === 0) await new Promise(r => setTimeout(r, 0));
    }
    if (render) c.world.render(dt);
    return { ph: c.game.phase, alive: c.player.alive, kc: document.querySelector('.nv-kc')?.classList.contains('on') };
  }, [n, render]);
  await p.evaluate(() => { window.__ctx.game.phaseTimeLeft = 0.05; });
  console.log(JSON.stringify(await step(10)));
  console.log(await p.evaluate(id => { const c = window.__ctx, pl = c.player, yaw = pl.yaw, f = { x: -Math.sin(yaw), z: -Math.cos(yaw) };
    const foe = c.bots.list.find(b => b.team !== pl.team); const pos = pl.position.clone(); pos.x += f.x * 8; pos.z += f.z * 8;
    foe.setWeapon(id); foe.spawn(pos, yaw + Math.PI, foe.team); pl.health = 20; return foe.name + ':' + foe.weaponId; }, wid));
  for (let k = 0; k < 40; k++) { const s = await step(15); if (!s.alive) { console.log('dead at', k); break; } }
  // the HUD hides the game layer while ctx.paused (stepping by hand): force it visible for the captures
  await p.addStyleTag({ content: '.nv-game { display: block !important; visibility: visible !important; opacity: 1 !important; } .nv-kc.on { opacity: 1 !important; }' });
  let shot = 0;
  for (let k = 0; k < 40 && shot < 3; k++) { const s = await step(12, true); if (s.kc) { const vis = await p.evaluate(() => { const e = document.querySelector('.nv-kc .info'); const cs = getComputedStyle(e); let n = e, h = []; while (n) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) h.push(n.className); n = n.parentElement; } return h.join(' / ') + ' | ' + e.textContent; }); console.log(vis); await p.screenshot({ path: `${out}/killcam_${wid}_${shot++}.png` }); } }
  console.log('models', await p.evaluate(() => { const c = window.__ctx, vr = c.hud?.killcam?.rig?.vmRoot; const hd = []; c.camera.traverse(o => { if (o.name?.startsWith('hd-') && o.parent?.visible) hd.push(o.name); });
    return JSON.stringify({ bots: c.bots.list.map(b => [b.name, b.model.isHD, b.weaponId]), viewmodelHD: hd }); }));
  console.log('shots', shot, 'errors', JSON.stringify([...new Set(errs)].slice(0, 10)));
  await b.close();
})();
