// Pictures of the reticles in the real game, aiming at a bot. node scripts/weapons/reticleshot.cjs outdir [optics, comma separated] [dist]
// env: PORT (vite dev server, 5199), Q (quality), MOVE=1 (also while the view turns, and halfway to the aim). Exit code 1 on a page or shader error.
const { chromium } = require('playwright');
const [out = '/tmp/ret', list = 'reddot,reflex,cobra,holo,holo2,scope2,scope3,scope4', dist = '9'] = process.argv.slice(2);
require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); }); p.on('console', m => { if (/THREE.*(Shader|Program)|GL_INVALID/.test(m.text())) { bad++; console.log(m.text().slice(0, 900)); } });
  await p.addInitScript(() => { let r = 7; Math.random = () => (r = (r * 16807) % 2147483647) / 2147483647; localStorage.setItem('nova.classes', JSON.stringify({ index: 0, list: [{ primary: 'rifle', attach: { optic: 'holo' } }] }));
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Testeur', xp: 1e6, weapons: { rifle: { kills: 9999 } } }] })); });
  await p.goto(`http://localhost:${process.env.PORT || 5199}/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 240000 });
  await p.evaluate(q => { const c = __ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality(q);
    window.step = (n, mx = 0, my = 0) => { for (let i = 0; i < n; i++) { const dt = 1 / 30; c.time += dt; c.paused = false; c.weapon.update(dt); c.input.mouseDX = mx; c.input.mouseDY = my; } c.input.mouseDX = c.input.mouseDY = 0; };
    const all = n => { for (let i = 0; i < n; i++) { c.time += 1 / 30; c.player.update(1 / 30); c.weapon.update(1 / 30); c.game.update(1 / 30); c.hud.update(1 / 30); c.input.endFrame(); } };
    c.game.setMode('tdm'); c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); all(3); c.game.phaseTimeLeft = 0.01; for (let k = 0; k < 20 && c.game.phase !== 'live'; k++) all(30); all(25); }, process.env.Q || 'high');
  await p.evaluate(d => { const c = __ctx, P = c.player, e = c.bots.list.find(x => x.team !== P.team && x.alive), f = P.getForward(new c.THREE.Vector3()); let best = null; // the clearest direction around
    for (let a = 0; a < 24; a++) { const y = a * Math.PI / 12, v = new c.THREE.Vector3(-Math.sin(y), 0, -Math.cos(y)), h = c.physics.raycast(P.getEyePosition(new c.THREE.Vector3()), v, 60), r = h ? h.distance : 60; if (r > d + 1 && (!best || Math.abs(r - 25) < Math.abs(best.r - 25))) best = { y, v, r }; }
    if (best) { P.yaw = best.y; P.pitch = -0.03; for (const o of c.bots.list) o.frozen = true;
      P.update(1 / 30); const q = P.position.clone().addScaledVector(best.v, d); e.spawn(q, best.y + Math.PI, e.team); for (let i = 0; i < 4; i++) { c.time += 1 / 30; c.bots.update(1 / 30); e.position.copy(q); } } }, +dist);
  const shot = async n => { await p.evaluate(() => __ctx.world.render(1 / 30)); await p.screenshot({ path: `${out}/${n}.png` }); };
  for (const k of list.split(',')) {
    const [optic, id = 'rifle'] = k.split('@'), name = optic || id; // '@c2': its own red dot
    await p.evaluate(([k, id]) => { const w = __ctx.weapon; w.mine = { id, attach: k ? { optic: k } : {} }; w.give(id); __ctx.input.aimDown = false; step(50); }, [optic, id]);
    if (process.env.MOVE) await shot(`${name}_hanche`);
    await p.evaluate(() => { __ctx.input.aimDown = true; }); if (process.env.MOVE) { await p.evaluate(() => step(4)); await shot(`${name}_entree`); }
    await p.evaluate(() => step(60)); await shot(`${name}_visee`);
    if (process.env.MOVE) { await p.evaluate(() => step(12, 40, 25)); await shot(`${name}_tourne`); }
  }
  await b.close(); console.log(bad ? `${bad} FAILED` : 'done'); process.exit(bad ? 1 : 0);
})();
