// Kill streak rewards: count, drone (3), supply crate (5), mortar strike (7), in every mode; death, new match, D-pad, keys.
// node scripts/game/streaktest.cjs [outdir|-] [parts: modes and/or "rules", "perf"; default sd,comp,ctf,tdm,dom,ffa,rules]
// (vite dev server on :5199). Steps the game by hand, draw loop stopped. Parts are independent: run them in parallel.
const { chromium } = require('playwright');
const out = process.argv[2] === '-' ? '' : process.argv[2], parts = (process.argv[3] || 'sd,comp,ctf,tdm,dom,ffa,rules').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: parts.includes('perf') ? { width: 480, height: 270 } : { width: 1280, height: 720 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.world.setQuality('low'); c.paused = false;
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.foes = () => c.bots.list.filter(a => a.alive && (c.game.mode === 'ffa' || a.team !== c.player.team));
    window.mates = () => c.bots.list.filter(a => a.alive && c.game.mode !== 'ffa' && a.team === c.player.team);
    window.kill = n => { for (const a of window.foes().slice(0, n)) { a.protectedUntil = 0; c.combat.applyDamage(a, 999, c.player, {}); } };
    window.dead = 0; c.events.on('actor:killed', e => { if (e.weapon === 'strike') window.dead++; });
    // red pixels of the minimap = enemy dots
    window.red = () => { const cv = document.querySelector('.nv-mm canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 180 && d[i + 1] < 110 && d[i + 2] < 100) n++; return n; };
    // open street far from everybody: first nav point under the sky
    window.street = () => { const nav = c.bots.nav; for (let k = 0; k < 4000; k++) { const q = nav.randomPointNear(0, 0, 45, Math.random, 1.5, 20); if (!q) continue; const o = new c.THREE.Vector3(q.x, 80, q.z), h = c.physics.raycast(o, new c.THREE.Vector3(0, -1, 0), 90); if ((!h || h.point.y < 0.3) && Math.hypot(q.x - c.player.position.x, q.z - c.player.position.z) > 25) return q; } return null; };
  });
  // bots are not updated: they stand still and never fire, so any enemy dot comes from the drone
  const step = (n, shot) => p.evaluate(([n, shot]) => { const c = window.__ctx, dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.effects.update(dt); c.hud.update(dt); c.input.endFrame(); } if (shot) { c.world.update(dt); c.world.render(dt); } }, [n, shot]);
  const st = () => p.evaluate(() => { const c = window.__ctx, S = c.streaks, w = c.weapon; const tile = id => document.querySelector(`.nv-streaks [data-id=${id}]`); return { ph: c.game.phase, n: S.count, stock: { ...S.stock }, drone: c.drone.active, supply: c.supply.active, strike: c.strike.active, aim: c.strike.aiming, red: window.red(), hp: c.player.health, alive: c.player.alive, mag: w.mag, res: w.reserve, max: w.def.maxReserve, armor: c.player.armor, helmet: c.player.helmet, nades: { ...c.grenades.inventory(c.player) }, dead: window.dead, cur: { ...c.strike.cursor }, yaw: c.player.yaw,
    tiles: S.list.map(r => tile(r.id).className + ':' + tile(r.id).querySelector('.v').innerText).join(' '), shown: document.querySelector('.nv-streaks').classList.contains('on'), map: document.querySelector('.nv-bigmap').classList.contains('on') }; });
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const kill = n => p.evaluate(n => window.kill(n), n);
  const shot = async name => { if (!out) return; await step(1, true); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` }); };
  const mouse = (dx, dy) => p.evaluate(([x, y]) => { const i = window.__ctx.input; i.mouseDX += x; i.mouseDY += y; }, [dx, dy]);
  const click = () => p.evaluate(() => { const i = window.__ctx.input; i.firePressed = true; i.fireDown = true; });
  const release = () => p.evaluate(() => { window.__ctx.input.fireDown = false; });
  const start = async m => { await p.evaluate(m => { const c = window.__ctx; c.game.setMode(m); if (m !== 'zombie') c.game.setTeamSizes?.(4, 14); if (c.game.started) c.game.restart(); else c.game.start(); c.hud.showMenu(null); }, m); await step(2); };
  const live = async () => { for (let k = 0; k < 30 && (await st()).ph === 'freeze'; k++) await step(30); };
  const pad = (down, dt = 1 / 30) => p.evaluate(([down, dt]) => { const g = { index: 0, id: 'Test', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 13 && down, value: 0 })) }; navigator.getGamepads = () => [g]; window.__ctx.gamepad.update(dt); }, [down, dt]);
  let s;
  for (const m of parts.filter(x => !['rules', 'perf'].includes(x))) {
    await start(m); await live(); await step(80);
    s = await st(); const red0 = s.red; // CTF: the enemy flag is red too
    ok(s.ph === 'live' && s.n === 0 && s.shown && (m === 'ctf' || s.red === 0), m + ' starts empty, no enemy on the minimap', s);
    for (const k of 'qyu') await p.keyboard.press(k); await step(1); s = await st(); ok(!s.drone && !s.supply && !s.aim, m + ' nothing to launch', s);
    await kill(2); s = await st(); ok(s.n === 2 && s.stock.drone === 0, m + ' 2 kills: nothing', s);
    await kill(1); s = await st(); ok(s.stock.drone === 1, m + ' 3 kills: drone', s);
    await kill(2); s = await st(); ok(s.stock.supply === 1, m + ' 5 kills: crate', s);
    await kill(2); await step(1); s = await st(); ok(s.stock.strike === 1 && s.stock.drone === 2 && (s.tiles.match(/ready/g) || []).length === 3, m + ' 7 kills: strike, 3 tiles ready', s);
    if (m === 'sd') await shot('1_recompenses_pretes');
    // drone
    await p.keyboard.press('q'); await step(3); s = await st(); ok(s.drone && s.stock.drone === 1 && s.red > red0 + 20, m + ' drone: enemies on the minimap', s);
    await step(30 * 14); s = await st(); ok(s.drone, m + ' drone still flying after 14 s', s);
    await step(45); s = await st(); ok(!s.drone && s.red === red0, m + ' drone over after 15 s', s);
    // crate
    await p.evaluate(() => { const c = window.__ctx; c.player.health = 40; c.player.protectedUntil = 0; c.weapon.mag = 1; c.weapon.reserve = 0; Object.assign(c.grenades.inventory(c.player), { frag: 0, smoke: 0, flash: 0 }); const a = window.mates()[0]; if (a) { a.health = 20; a.position.copy(c.player.position); a.position.x += 0.6; } });
    await p.keyboard.press('y'); await step(10); s = await st(); const comp = m === 'comp';
    ok(s.supply && s.stock.supply === 0 && s.mag > 1 && s.res === s.max, m + ' crate: ammo full', s);
    ok(comp ? s.hp === 40 && s.armor === 100 && s.helmet && !s.nades.flash : s.hp > 45 && s.nades.flash === 2 && s.nades.frag > 0, m + (comp ? ' crate: vest and helmet, no healing' : ' crate: healing, grenades back'), s);
    if (m === 'sd') { await p.evaluate(() => { const P = window.__ctx.player; P.pitch = -0.4; P.position.x += Math.sin(P.yaw) * 1.6; P.position.z += Math.cos(P.yaw) * 1.6; }); await shot('2_caisse'); await p.evaluate(() => { window.__ctx.player.pitch = 0; }); }
    if (!comp && m !== 'ffa') { const h = await p.evaluate(() => window.mates()[0].health); ok(h > 25, m + ' crate: teammate healed', h); }
    await step(30 * 26); s = await st(); ok(!s.supply, m + ' crate gone after 25 s', s);
    // strike: three enemies and a teammate standing in a street
    await p.evaluate(() => { const c = window.__ctx, q = window.street(); window.Q = q; window.foes().slice(0, 3).forEach((a, i) => { a.position.set(q.x + i * 0.8 - 0.8, 0, q.z); a.health = 100; a.protectedUntil = 0; }); const t = window.mates()[0]; if (t) { t.position.set(q.x, 0, q.z + 1); t.health = 100; window.T = t; } });
    const y0 = (await st()).yaw;
    await p.keyboard.press('u'); await step(2); s = await st(); ok(s.aim && s.map && s.stock.strike === 1, m + ' strike: map open, not spent yet', s);
    await mouse(40, 25); await step(1); const s2 = await st(); ok(s2.cur.x > s.cur.x + 1 && s2.cur.z > s.cur.z + 0.5 && s2.yaw === y0, m + ' strike: mouse moves the target, not the view', [s.cur, s2.cur]);
    await p.evaluate(() => { window.__ctx.input.aimDown = true; }); await step(2); s = await st(); ok(!s.aim && !s.map && s.stock.strike === 1, m + ' strike: right click cancels, reward kept', s);
    await p.keyboard.press('u'); await step(1); await p.evaluate(() => { Object.assign(window.__ctx.strike.cursor, { x: window.Q.x, z: window.Q.z }); }); if (m === 'sd') await shot('3_choix_cible');
    const mag = (await st()).mag, n0 = (await st()).n, d0 = s.dead;
    await click(); await step(10); s = await st(); ok(s.strike && !s.aim && s.stock.strike === 0 && s.mag === mag, m + ' strike called, the click does not fire the weapon', s);
    await release();
    if (m === 'sd') { await p.evaluate(() => { const c = window.__ctx, q = window.Q; window.P0 = c.player.position.clone(); for (let k = 0; k < 60; k++) { const a = k / 60 * 6.283, v = new c.THREE.Vector3(q.x + Math.cos(a) * 17, 0, q.z + Math.sin(a) * 17), e = v.clone().setY(1.6); if (c.physics._free?.(v.x, 0.05, v.z, 0.4, 1.7, null) !== false && c.physics.lineOfSight(e, new c.THREE.Vector3(q.x, 1, q.z))) { c.player.position.copy(v); c.player.yaw = Math.atan2(v.x - q.x, v.z - q.z); break; } } }); await step(81); await shot('4_frappe'); await p.evaluate(() => window.__ctx.player.position.copy(window.P0)); }
    await step(150); s = await st(); ok(!s.strike && s.dead - d0 >= 2, m + ` strike: ${s.dead - d0} of 3 enemies in the street killed`, s);
    ok(s.n === n0, m + ' strike kills do not feed the streak', [s.n, n0]);
    if (m !== 'ffa') ok(await p.evaluate(() => window.T.health === 100), m + ' strike: teammate spared');
  }
  if (parts.includes('rules')) {
    // death: count lost, rewards kept (tdm)
    await start('tdm'); await live(); await kill(5); await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); }); await step(2);
    s = await st(); ok(s.n === 0 && s.stock.drone === 1 && s.stock.supply === 1, 'death: count reset, rewards kept', s);
    for (const k of 'qyu') await p.keyboard.press(k); await step(1); s = await st(); ok(!s.drone && !s.supply && !s.aim, 'no launch while dead', s);
    for (let k = 0; k < 20 && !(await st()).alive; k++) await step(15);
    await kill(2); s = await st(); ok(s.stock.drone === 1, '2 kills after respawn: count restarted', s);
    await kill(1); s = await st(); ok(s.stock.drone === 2, 'third kill: 2 drones', s);
    await p.evaluate(() => { const c = window.__ctx, a = window.mates()[0]; a.protectedUntil = 0; c.combat.applyDamage(a, 999, c.player, {}); });
    s = await st(); ok(s.n === 3, 'team kill not counted', s);
    // D-pad down: drone, then crate, then strike map; held or nothing ready = lamp
    await kill(4); await p.evaluate(() => { window.keys = []; addEventListener('keydown', e => window.keys.push(e.code)); });
    await pad(false); await pad(true); await pad(false); await pad(true); await pad(false); await pad(true); await pad(false); s = await st(); ok(s.drone && s.supply && s.aim, 'D-pad: drone, crate, strike map', s);
    await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); }); await step(2); s = await st(); ok(!s.aim && !s.map && s.stock.strike === 1, 'killed while aiming: map closed, strike kept', s);
    for (let k = 0; k < 20 && !(await st()).alive; k++) await step(15);
    await pad(true); await pad(true, 0.4); await pad(false); const keys = await p.evaluate(() => window.keys.join()); ok(keys === 'KeyQ,KeyY,KeyU,KeyF', 'D-pad held = lamp', keys);
    // indoors: a strike over a roof does nothing below
    const roof = await p.evaluate(() => { const c = window.__ctx, nav = c.bots.nav, V = c.THREE.Vector3; let q = null; for (let k = 0; k < 9000 && !q; k++) { const r = nav.randomPointNear(0, 0, 50, Math.random, 0.5, 20); if (!r) continue; let all = true; for (let i = 0; i < 25 && all; i++) { const a = i * 2.4, d = Math.sqrt(i / 25) * 6; const h = c.physics.raycast(new V(r.x + Math.cos(a) * d, 80, r.z + Math.sin(a) * d), new V(0, -1, 0), 90); all = !!h && h.point.y > 2.4; } if (all) q = r; } if (!q) return null; const a = window.foes()[0]; a.position.set(q.x, c.world.nav.floorAt(q.x, q.z), q.z); a.health = 100; a.protectedUntil = 0; window.IN = a; return q; });
    if (roof) { const d0 = (await st()).dead; await p.keyboard.press('u'); await step(1); await p.evaluate(r => Object.assign(window.__ctx.strike.cursor, { x: r.x, z: r.z }), roof); await click(); await step(200); await release(); ok(await p.evaluate(() => window.IN.health === 100), 'enemy under a roof is safe', roof); }
    else console.log('--   no fully covered area of 6 m found: roof case skipped');
    // the player is not spared
    await start('tdm'); await live(); await step(80); await kill(7); await p.evaluate(() => { const q = window.street(); window.__ctx.player.position.set(q.x, 0, q.z); }); await p.keyboard.press('u'); await step(1); await click(); await step(1); await release(); await step(170); s = await st(); ok(!s.alive || s.hp < 100, 'own strike hurts the player', s);
    await start('tdm'); s = await st(); ok(!s.drone && !s.strike && !s.supply && s.n === 0 && Object.values(s.stock).every(x => !x), 'new match: all reset', s);
    await start('sd'); await live(); await kill(14); await step(2); for (let k = 0; k < 20 && (await st()).ph !== 'freeze'; k++) await step(30);
    s = await st(); ok(s.n === 14 && s.stock.strike === 2 && s.stock.supply === 2, 'next round alive: count and rewards kept', s);
    await p.keyboard.press('u'); await step(1); s = await st(); ok(!s.aim, 'no launch during the countdown', s);
    await start('zombie'); s = await st(); ok(!s.shown, 'zombies: hidden', s);
    const binds = await p.evaluate(() => [...document.querySelectorAll('.nv-bind')].map(x => x.textContent.replace(/\s+/g, ' ')).filter(t => /liminations/i.test(t))); ok(binds.length === 3, 'in the key list: ' + binds.join(' | '), binds);
  }
  if (parts.includes('perf')) { // 40c40-like load: script time per frame and particles, compared with the bomb explosion
    await start('tdm'); await live(); await step(30);
    const r = await p.evaluate(async () => {
      const c = window.__ctx, dt = 1 / 60, q = window.street(); c.player.position.set(q.x + 12, 0, q.z); c.player.yaw = Math.PI / 2; const gl = c.renderer.getContext(), px = new Uint8Array(4);
      const run = (n, f) => { const js = [], gpu = []; for (let i = 0; i < n; i++) { c.time += dt; let t = performance.now(); f?.(i); c.streaks.update(dt); c.effects.update(dt); js.push(performance.now() - t); if (i % 20 === 10) { c.player.update(0.0001); t = performance.now(); c.world.render(dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gpu.push(performance.now() - t); } } return { jsMax: +Math.max(...js).toFixed(2), jsAvg: +(js.reduce((a, b) => a + b) / n).toFixed(2), renderAvg: +(gpu.reduce((a, b) => a + b) / gpu.length).toFixed(0), renderMax: +Math.max(...gpu).toFixed(0) }; };
      c.player.protectedUntil = 1e9; window.kill(7); run(150); const idle = run(120);
      c.strike.launch(); Object.assign(c.strike.cursor, { x: q.x, z: q.z }); c.input.firePressed = true; c.streaks.update(dt); c.input.endFrame(); const strike = run(330);
      run(420); const bomb = run(180, i => { if (!i) c.effects.explosion(new c.THREE.Vector3(q.x, 0.4, q.z)); });
      return { idle, strike, bomb };
    });
    console.log('perf (software renderer, compare the lines):\n idle  ', JSON.stringify(r.idle), '\n strike', JSON.stringify(r.strike), '\n bomb  ', JSON.stringify(r.bomb));
  }
  if (errs.length) fails++;
  console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 8)), 'fails', fails); await b.close(); process.exit(fails ? 1 : 0);
})();
