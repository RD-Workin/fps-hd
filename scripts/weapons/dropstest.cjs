// Weapons / bomb on the ground + fast-forward check (Compétitif). Steps the game by hand, renders a few captures.
// node scripts/weapons/dropstest.cjs outdir   (vite dev server on :5199)
const { chromium } = require('playwright');
(async () => {
  const [out] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots && window.__ctx.hud, null, { timeout: 120000 });
  await p.waitForTimeout(3000);
  await p.evaluate(() => { const c = window.__ctx; c.game.setMode('comp'); c.game.setTeamSizes(2, 2); c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); });
  await p.addStyleTag({ content: '.nv-game { display: block !important; visibility: visible !important; opacity: 1 !important; }' });
  const step = (n, render) => p.evaluate(async ([n, render]) => {
    const c = window.__ctx, dt = 1 / 30; c.paused = true;
    for (let i = 0; i < n; i++) {
      c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.grenades?.update?.(dt); c.effects?.update?.(dt);
      c.paused = false; c.hud.update(dt); c.paused = true; c.input.endFrame();
    }
    if (render) c.world.render(dt);
  }, [n, render]);
  const key = code => p.evaluate(code => { const c = window.__ctx; c.paused = false; dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); c.paused = true; }, code);
  const st = () => p.evaluate(() => { const c = window.__ctx, g = c.game, k = c.player.kit || {}; return JSON.stringify({ ph: g.phase, cur: c.weapon.current, mag: c.weapon.mag, prim: k.primary, sec: k.secondary,
    drops: g.comp.drops.list.map(d => `${d.id}${d.rest ? '' : '*'}@${d.g.position.x.toFixed(1)},${d.g.position.y.toFixed(2)},${d.g.position.z.toFixed(1)}`), bomb: g.bomb.state, carrier: g.bomb.carrier?.name || null }); });
  await p.evaluate(() => { window.__ctx.game.phaseTimeLeft = 0.05; }); await step(5);
  // teammates out of the way (they would take the weapons first)
  await p.evaluate(() => { const c = window.__ctx; for (const b of c.bots.list) if (b.team === c.player.team) { b.position.x += 40; b.frozen = true; } });
  // 1. buy a KR-7, fire a few rounds, throw it (X)
  await p.evaluate(() => { const c = window.__ctx; c.player.money = 16000; c.game.buy(c.player, 'kr7'); c.weapon.mag = 17; c.player.pitch = -0.2; });
  console.log('bought', await st());
  await key('KeyX'); await step(1); console.log('thrown', await st());
  await step(60, true); console.log('landed', await st());
  await p.screenshot({ path: `${out}/drop1.png` });
  // 2. aim at it: prompt; walk onto it: picked up (slot empty) with its ammo
  const pr = await p.evaluate(() => document.querySelector('.nv-pickup')?.textContent); console.log('prompt', pr);
  await p.evaluate(() => { const c = window.__ctx, d = c.game.comp.drops.list[0]; c.player.position.x = d.g.position.x; c.player.position.z = d.g.position.z; });
  await step(3); console.log('walked', await st());
  // 3. an enemy with a Frelon dies: drops it; E swaps the KR-7 for it
  await p.evaluate(() => { const c = window.__ctx, pl = c.player, foe = c.bots.list.find(b => b.team !== pl.team), y = pl.yaw;
    pl.position.y = pl.position.y; const pos = pl.position.clone(); pos.x += -Math.sin(y) * 1.6; pos.z += -Math.cos(y) * 1.6;
    c.game.comp.kitOf(foe).primary = 'frelon'; foe.setWeapon('frelon'); foe.spawn(pos, y, foe.team); c.combat.applyDamage(foe, 500, pl, { part: 'torso' }); });
  await step(60, true); console.log('enemy died', await st());
  await p.evaluate(() => { const c = window.__ctx, d = c.game.comp.drops.list.find(x => x.id === 'frelon'); if (d) { c.player.pitch = -1.0; c.player.yaw = Math.atan2(-(d.g.position.x - c.player.position.x), -(d.g.position.z - c.player.position.z)); } });
  await step(2, true); console.log('prompt', await p.evaluate(() => document.querySelector('.nv-pickup')?.textContent));
  await p.screenshot({ path: `${out}/drop2.png` });
  console.log('aim dbg', await p.evaluate(() => { const c = window.__ctx, d = c.game.comp.drops.list.find(x => x.id === 'frelon'); if (!d) return 'none'; const T = c.THREE; const o = new T.Vector3(), dir = new T.Vector3(); c.camera.getWorldPosition(o); c.camera.getWorldDirection(dir); const to = d.g.position.clone().sub(o); const dist = to.length(); return JSON.stringify({ dot: to.normalize().dot(dir).toFixed(2), dist: dist.toFixed(2), cam: o.toArray().map(v => v.toFixed(1)), pl: c.player.position.toArray().map(v => v.toFixed(1)), pitch: c.player.pitch.toFixed(2), on: document.querySelector('.nv-pickup').className }); }));
  await key('KeyE'); await step(30); console.log('swapped', await st());
  // 4. bomb: give it to the player, H drops it ahead; not picked up again at once; walking onto it picks it up
  await p.evaluate(() => { const c = window.__ctx, g = c.game; if (c.player.team !== 'ATK') return; g.bomb.state = 'carried'; g.bomb.carrier = c.player; c.player.hasBomb = true; g.bomb.position = c.player.position.clone(); });
  await key('KeyH'); await step(10, true); console.log('bomb thrown', await st());
  await p.screenshot({ path: `${out}/drop3.png` });
  await p.evaluate(() => { const c = window.__ctx, g = c.game; if (g.bomb.position) { c.player.position.x = g.bomb.position.x; c.player.position.z = g.bomb.position.z; } });
  await step(60); console.log('bomb walked', await st());
  // 5. fast-forward: player dead, X held -> the clock runs ~4x faster in real time
  await p.evaluate(() => { const c = window.__ctx; c.combat.applyDamage(c.player, 500, null, {}); c.paused = false; });
  const rate = async held => p.evaluate(async held => { const c = window.__ctx; c.input.keys[held ? 'add' : 'delete']('KeyX'); const t0 = c.time, r0 = performance.now(); await new Promise(r => setTimeout(r, 4000)); return ((c.time - t0) / ((performance.now() - r0) / 1000)).toFixed(2) + ' ff=' + c.fastForward?.active + ' ph=' + c.game.phase; }, held);
  console.log('speed normal', await rate(false), 'held X', await rate(true));
  await p.screenshot({ path: `${out}/ff.png` });
  console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 10)));
  await b.close();
})();
