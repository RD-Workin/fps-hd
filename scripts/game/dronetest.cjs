// Recon drone: streak, launch, duration, reset on death / new match, in every mode; D-pad; key list.
// node scripts/game/dronetest.cjs [outdir|-] [modes, e.g. ctf,tdm: only the per-mode part]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const out = process.argv[2] === '-' ? '' : process.argv[2], only = process.argv[3];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.world.setQuality('low'); c.paused = false;
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.foes = () => c.bots.list.filter(a => a.alive && (c.game.mode === 'ffa' || a.team !== c.player.team));
    window.kill = n => { for (const a of window.foes().slice(0, n)) { a.protectedUntil = 0; c.combat.applyDamage(a, 999, c.player, {}); } };
    // red pixels of the minimap = enemy dots
    window.red = () => { const cv = document.querySelector('.nv-mm canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 110 && d[i + 2] < 100) n++; return n; };
  });
  // bots are not updated: they stand still and never fire, so any enemy dot comes from the drone
  const step = (n, shot) => p.evaluate(([n, shot]) => { const c = window.__ctx, dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); c.weapon.update(dt); c.game.update(dt); c.drone.update(); c.hud.update(dt); c.input.endFrame(); } if (shot) c.world.render(dt); }, [n, shot]);
  const st = () => p.evaluate(() => { const c = window.__ctx, d = c.drone; return { ph: c.game.phase, streak: d.streak, ch: d.charges, on: d.active, left: d.timeLeft, red: window.red(), pill: document.querySelector('.nv-drone').innerText.replace(/\s+/g, ' ').trim(), shown: document.querySelector('.nv-drone').classList.contains('on') }; });
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const kill = n => p.evaluate(n => window.kill(n), n);
  const start = async m => {
    await p.evaluate(m => { const c = window.__ctx; c.game.setMode(m); if (m !== 'zombie') c.game.setTeamSizes?.(4, 9); if (c.game.started) c.game.restart(); else c.game.start(); c.hud.showMenu(null); }, m);
    await step(2);
  };
  const live = async () => { for (let k = 0; k < 30 && (await st()).ph === 'freeze'; k++) await step(30); };
  const end = async () => { if (errs.length) fails++; console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 8)), 'fails', fails); await b.close(); process.exit(fails ? 1 : 0); };
  let s;
  for (const m of only ? only.split(',') : ['sd', 'comp', 'ctf', 'tdm', 'ffa']) {
    await start(m); await live(); await step(80);
    s = await st(); const red0 = s.red; // CTF: the enemy flag is red too
    ok(s.ph === 'live' && s.streak === 0 && s.ch === 0 && s.shown && (m === 'ctf' || s.red === 0), m + ' starts empty, no enemy on the minimap', s);
    await p.keyboard.press('q'); await step(1); s = await st(); ok(!s.on, m + ' nothing to launch', s);
    await kill(2); await step(1); s = await st(); ok(s.streak === 2 && s.ch === 0, m + ' 2 kills: no drone', s);
    if (out && m === 'sd') { await step(1, true); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/1_serie.png` }); }
    await kill(1); await step(1); s = await st(); ok(s.ch === 1 && /PRÊT/.test(s.pill), m + ' 3 kills: drone ready', s);
    if (out && m === 'sd') { await step(1, true); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/2_pret.png` }); }
    await p.keyboard.press('q'); await step(3); s = await st(); ok(s.on && s.ch === 0 && s.red > red0 + 20, m + ' launched: enemies on the minimap', s);
    if (out && m === 'sd') {
      await step(1, true); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/3_en_vol.png` });
      await p.keyboard.press('n'); await p.keyboard.press('n'); await step(4, true); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/4_carte_entiere.png` }); await p.keyboard.press('n');
    }
    await step(30 * 14); s = await st(); ok(s.on && s.left > 0, m + ' still flying after 14 s', s);
    await step(45); s = await st(); ok(!s.on && s.red === red0, m + ' over after 15 s, enemies gone', s);
  }
  if (only) return end();
  // death: streak lost, earned drone kept (tdm)
  await start('tdm'); await live(); await kill(5); await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); }); await step(2);
  s = await st(); ok(s.streak === 0 && s.ch === 1, 'death: streak reset, drone kept', s);
  await p.keyboard.press('q'); await step(1); s = await st(); ok(!s.on, 'no launch while dead', s);
  for (let k = 0; k < 20 && !(await p.evaluate(() => window.__ctx.player.alive)); k++) await step(15);
  await kill(2); s = await st(); ok(s.ch === 1, '2 kills after respawn: count restarted', s);
  await kill(1); s = await st(); ok(s.ch === 2, 'third kill: 2 drones', s);
  // team kill does not count
  await p.evaluate(() => { const c = window.__ctx, a = c.bots.list.find(x => x.alive && x.team === c.player.team); a.protectedUntil = 0; c.combat.applyDamage(a, 999, c.player, {}); });
  s = await st(); ok(s.streak === 3, 'team kill not counted', s);
  // gamepad D-pad down: drone when ready, else lamp
  const pad = down => p.evaluate(down => { const g = { index: 0, id: 'Test', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 13 && down, value: 0 })) }; navigator.getGamepads = () => [g]; window.__ctx.gamepad.update(1 / 30); }, down);
  await p.evaluate(() => { window.keys = []; addEventListener('keydown', e => window.keys.push(e.code)); });
  await pad(false); await pad(true); await pad(false); s = await st(); ok(s.on && s.ch === 1, 'D-pad down launches', s);
  await pad(true); await pad(false); const keys = await p.evaluate(() => window.keys.join()); ok(keys === 'KeyQ,KeyF', 'D-pad down = lamp while flying', keys);
  await start('tdm'); s = await st(); ok(!s.on && s.ch === 0 && s.streak === 0, 'new match: all reset', s);
  // whole match flow: survive the round, streak goes on (sd)
  await start('sd'); await live(); await kill(9); await step(2); for (let k = 0; k < 20 && (await st()).ph !== 'freeze'; k++) await step(30);
  s = await st(); ok(s.streak === 9 && s.ch === 3 && !s.on, 'next round alive: streak and drones kept', s);
  await p.keyboard.press('q'); await step(1); s = await st(); ok(!s.on, 'no launch during the countdown', s);
  await start('zombie'); s = await st(); ok(!s.shown, 'zombies: hidden', s);
  const binds = await p.evaluate(() => [...document.querySelectorAll('.nv-bind')].map(x => x.innerText.replace(/\s+/g, ' ')).filter(t => /drone/i.test(t))); ok(binds.length === 1, 'in RÉGLAGES > COMMANDES: ' + binds, binds);
  await end();
})();
