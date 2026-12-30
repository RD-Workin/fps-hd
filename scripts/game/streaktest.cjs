// Kill streak rewards: count, drone (3), supply crate (5), mortar strike (7), nuke (25), in every mode, for the player and the
// bots; death, new match, D-pad, keys.
// node scripts/game/streaktest.cjs [outdir|-] [parts: modes and/or "rules", "bots", "perf"; default sd,ctf,tdm,dom,ffa,rules,bots]
// (vite dev server on :5199). Steps the game by hand, draw loop stopped. Parts are independent: run them in parallel.
const { chromium } = require('playwright');
const out = process.argv[2] === '-' ? '' : process.argv[2], parts = (process.argv[3] || 'sd,ctf,tdm,dom,ffa,rules,bots').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: parts.includes('perf') ? { width: 480, height: 270 } : { width: 1280, height: 720 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); }); // otherwise the menu asks who is playing
  await p.goto('http://localhost:5199/?carte', { waitUntil: 'commit' });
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
  const use = async id => { const n = await p.evaluate(id => window.__ctx.streaks.queue.indexOf(id), id); await p.keyboard.press('q345'[n] || 'q'); }; // key of its place in the line
  const shot = async name => { if (!out) return; await step(1, true); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` }); };
  const mouse = (dx, dy) => p.evaluate(([x, y]) => { const i = window.__ctx.input; i.mouseDX += x; i.mouseDY += y; }, [dx, dy]);
  const click = () => p.evaluate(() => { const i = window.__ctx.input; i.firePressed = true; i.fireDown = true; });
  const release = () => p.evaluate(() => { window.__ctx.input.fireDown = false; });
  const start = async m => { await p.evaluate(m => { const c = window.__ctx; c.game.setMode(m); if (m !== 'zombie') c.game.setTeamSizes?.(4, 14); if (m === 'ffa') c.game.setFfaSettings({ score: 9000 }); if (c.game.started) c.game.restart(); else c.game.start(); c.hud.showMenu(null); }, m); await step(2); };
  const live = async () => { for (let k = 0; k < 30 && (await st()).ph === 'freeze'; k++) await step(30); };
  const pad = (down, dt = 1 / 30) => p.evaluate(([down, dt]) => { const g = { index: 0, id: 'Test', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 13 && down, value: 0 })) }; navigator.getGamepads = () => [g]; window.__ctx.gamepad.update(dt); }, [down, dt]);
  let s;
  for (const m of parts.filter(x => !['rules', 'bots', 'perf'].includes(x))) {
    await start(m); await live(); await step(80);
    s = await st(); const red0 = s.red; // CTF: the enemy flag is red too
    ok(s.ph === 'live' && s.n === 0 && s.shown && (m === 'ctf' || s.red === 0), m + ' starts empty, no enemy on the minimap', s);
    for (const k of 'q345') await p.keyboard.press(k); await step(1); s = await st(); ok(!s.drone && !s.supply && !s.aim, m + ' nothing to launch', s);
    await kill(2); s = await st(); ok(s.n === 2 && s.stock.drone === 0, m + ' 2 kills: nothing', s);
    await kill(1); s = await st(); ok(s.stock.drone === 1, m + ' 3 kills: drone', s);
    await kill(2); s = await st(); ok(s.stock.supply === 1, m + ' 5 kills: crate', s);
    await kill(2); await step(1); s = await st(); ok(s.stock.strike === 1 && s.stock.drone === 1 && (s.tiles.match(/ready/g) || []).length === 3, m + ' 7 kills: strike, one drone only, 3 tiles ready', s);
    if (m === 'sd') await shot('1_recompenses_pretes');
    // drone
    await use('drone'); await step(3); s = await st(); ok(s.drone && s.stock.drone === 0 && s.red > red0 + 20, m + ' drone: enemies on the minimap', s);
    await step(30 * 14); s = await st(); ok(s.drone, m + ' drone still flying after 14 s', s);
    await step(45); s = await st(); ok(!s.drone && s.red === red0, m + ' drone over after 15 s', s);
    // crate
    await p.evaluate(() => { const c = window.__ctx; c.player.health = 40; c.player.protectedUntil = 0; c.weapon.mag = 1; c.weapon.reserve = 0; Object.assign(c.grenades.inventory(c.player), { frag: 0, smoke: 0, flash: 0 }); const a = window.mates()[0]; if (a) { a.health = 20; a.position.copy(c.player.position); a.position.x += 0.6; } });
    await use('supply'); await step(10); s = await st();
    ok(s.supply && s.stock.supply === 0 && s.mag > 1 && s.res === s.max, m + ' crate: ammo full', s);
    ok(s.hp > 45 && s.nades.flash === 2 && s.nades.frag > 0, m + ' crate: healing, grenades back', s);
    if (m === 'sd') { await p.evaluate(() => { const P = window.__ctx.player; P.pitch = -0.4; P.position.x += Math.sin(P.yaw) * 1.6; P.position.z += Math.cos(P.yaw) * 1.6; }); await shot('2_caisse'); await p.evaluate(() => { window.__ctx.player.pitch = 0; }); }
    if (m !== 'ffa') { const h = await p.evaluate(() => window.mates()[0].health); ok(h > 25, m + ' crate: teammate healed', h); }
    await step(30 * 26); s = await st(); ok(!s.supply, m + ' crate gone after 25 s', s);
    // strike: three enemies and a teammate standing in a street
    await p.evaluate(() => { const c = window.__ctx, q = window.street(); window.Q = q; window.foes().slice(0, 3).forEach((a, i) => { a.position.set(q.x + i * 0.8 - 0.8, 0, q.z); a.health = 100; a.protectedUntil = 0; }); const t = window.mates()[0]; if (t) { t.position.set(q.x, 0, q.z + 1); t.health = 100; window.T = t; } });
    const y0 = (await st()).yaw;
    await use('strike'); await step(2); s = await st(); ok(s.aim && s.map && s.stock.strike === 1, m + ' strike: map open, not spent yet', s);
    await mouse(40, 25); await step(1); const s2 = await st(); ok(s2.cur.x > s.cur.x + 1 && s2.cur.z > s.cur.z + 0.5 && s2.yaw === y0, m + ' strike: mouse moves the target, not the view', [s.cur, s2.cur]);
    await p.evaluate(() => { window.__ctx.input.aimDown = true; }); await step(2); s = await st(); ok(!s.aim && !s.map && s.stock.strike === 1, m + ' strike: right click cancels, reward kept', s);
    await use('strike'); await step(1); await p.evaluate(() => { Object.assign(window.__ctx.strike.cursor, { x: window.Q.x, z: window.Q.z }); }); if (m === 'sd') await shot('3_choix_cible');
    const mag = (await st()).mag, n0 = (await st()).n, d0 = s.dead;
    await click(); await step(10); s = await st(); ok(s.strike && !s.aim && s.stock.strike === 0 && s.mag === mag, m + ' strike called, the click does not fire the weapon', s);
    await release();
    if (m === 'sd') { await p.evaluate(() => { const c = window.__ctx, q = window.Q; window.P0 = c.player.position.clone(); for (let k = 0; k < 60; k++) { const a = k / 60 * 6.283, v = new c.THREE.Vector3(q.x + Math.cos(a) * 17, 0, q.z + Math.sin(a) * 17), e = v.clone().setY(1.6); if (c.physics._free?.(v.x, 0.05, v.z, 0.4, 1.7, null) !== false && c.physics.lineOfSight(e, new c.THREE.Vector3(q.x, 1, q.z))) { c.player.position.copy(v); c.player.yaw = Math.atan2(v.x - q.x, v.z - q.z); break; } } }); await step(81); await shot('4_frappe'); await p.evaluate(() => window.__ctx.player.position.copy(window.P0)); }
    await step(150); s = await st(); ok(!s.strike && s.dead - d0 >= 2, m + ` strike: ${s.dead - d0} of 3 enemies in the street killed`, s);
    ok(s.n === n0, m + ' strike kills do not feed the streak', [s.n, n0]);
    if (m !== 'ffa') ok(await p.evaluate(() => window.T.health === 100), m + ' strike: teammate spared');
    // nuke: the match is won whatever the score, by the player who is even dead by then
    const nk = () => p.evaluate(() => { const c = window.__ctx; return { stock: c.streaks.stock.nuke, on: c.nuke.active, left: c.nuke.timeLeft, box: document.querySelector('.nv-nuke').classList.contains('on'), ph: c.game.phase, res: { ...c.game.lastResult, mvp: null }, score: c.game.score, foes: window.foes().length, mates: window.mates().length, kills: c.player.stats.kills, tile: document.querySelector('[data-id=nuke]').innerText.replace(/\s+/g, ' ') }; });
    for (let k = 0; k < 40 && !(await st()).alive; k++) await step(15);
    await p.evaluate(() => { window.__ctx.streaks.of(window.__ctx.player).count = 24; }); await kill(1); await step(1); let k = await nk(); ok(k.stock === 1 && / A$/.test(k.tile), m + ' 25 kills: nuke', k);
    await use('nuke'); await step(2); k = await nk(); ok(k.on && k.box && k.left > 9 && k.stock === 0, m + ' nuke: countdown', k);
    if (m === 'sd') await shot('5_nuke_compte_a_rebours');
    if (m === 'tdm' || m === 'ctf') await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); });
    await step(30 * 9); k = await nk(); ok(k.on && k.ph !== 'over', m + ' nuke: not before 10 s', k); const kills = k.kills;
    await step(31); k = await nk(); ok(!k.on && !k.box && k.res.weWon && k.res.reason === 'Nuke' && k.res.matchOver && ['post', 'over'].includes(k.ph), m + ` nuke: match won at ${k.score.us}-${k.score.them}`, k);
    if (m === 'dom') await shot('6_nuke_explosion'); await step(40); if (m === 'dom') await shot('7_nuke_champignon'); k = await nk(); ok(k.foes === 0 && k.mates > 0 === (m !== 'ffa') && k.kills === kills, m + ' nuke: enemies down, not counted as kills', k);
    for (let i = 0; i < 20 && (await nk()).ph !== 'over'; i++) await step(30); await p.waitForTimeout(6800);
    const end = await p.evaluate(() => { window.__ctx.hud.showMenu('end'); return [window.__ctx.game.phase, document.querySelector('.nv-result .r').textContent, document.querySelector('.nv-result .note').textContent]; }); ok(end[0] === 'over' && end[1] === 'VICTOIRE', m + ' nuke: end screen ' + end.join(' · '), end);
  }
  if (parts.includes('rules')) {
    // death: count lost, rewards kept (tdm)
    await start('tdm'); await live(); await kill(5); await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); }); await step(2);
    s = await st(); ok(s.n === 0 && s.stock.drone === 1 && s.stock.supply === 1, 'death: count reset, rewards kept', s);
    for (const k of 'q345') await p.keyboard.press(k); await step(1); s = await st(); ok(!s.drone && !s.supply && !s.aim, 'no launch while dead', s);
    for (let k = 0; k < 20 && !(await st()).alive; k++) await step(15);
    await kill(2); s = await st(); ok(s.stock.drone === 1, '2 kills after respawn: count restarted', s);
    await kill(1); s = await st(); ok(s.stock.drone === 2, 'third kill: 2 drones, a death opens the rewards again', s);
    await p.evaluate(() => { const c = window.__ctx; window.G = c.streaks.stock.drone; c.streaks.stock.drone = 0; }); await step(1); s = await st(); ok(/done:✓ fait/.test(s.tiles), 'tile of a locked reward', s.tiles); await p.evaluate(() => { window.__ctx.streaks.stock.drone = window.G; });
    await p.evaluate(() => { const c = window.__ctx, a = window.mates()[0]; a.protectedUntil = 0; c.combat.applyDamage(a, 999, c.player, {}); });
    s = await st(); ok(s.n === 3, 'team kill not counted', s);
    // the whole class earned: everything opens again, counted from there; the nuke keeps its own count
    await p.evaluate(() => { window.R = 0; window.__ctx.events.on('streak:renew', () => window.R++); });
    const lock = () => p.evaluate(() => { const S = window.__ctx.streaks; return ['drone', 'supply', 'strike'].map(id => S.locked(id) ? 'x' : S.toward(id)).join() + ' nuke ' + S.toward('nuke') + ' renew ' + window.R; });
    let L = await lock(); ok(L === 'x,3,3 nuke 3 renew 0', 'drone locked: ' + L, L);
    // D-pad down: drone, then crate, then strike map; held or nothing ready = lamp
    await kill(4); L = await lock(); ok(L === '0,0,0 nuke 7 renew 1', 'all three earned: open again: ' + L, L); await p.evaluate(() => { window.keys = []; addEventListener('keydown', e => window.keys.push(e.code)); });
    await pad(false); await pad(true); await pad(false); await pad(true); await pad(false); await pad(true); await pad(false); s = await st(); ok(s.drone && s.supply && s.aim, 'D-pad: drone, crate, strike map', s);
    await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); }); await step(2); s = await st(); ok(!s.aim && !s.map && s.stock.strike === 1, 'killed while aiming: map closed, strike kept', s);
    for (let k = 0; k < 20 && !(await st()).alive; k++) await step(15);
    await pad(true); await pad(true, 0.4); await pad(false); const keys = await p.evaluate(() => window.keys.join()); ok(keys === 'KeyF', 'D-pad held = lamp', keys);
    // indoors: a strike over a roof does nothing below (roof measured from the floor: the terraces are high but open to the sky)
    const roof = await p.evaluate(() => { const c = window.__ctx, nav = c.bots.nav, V = c.THREE.Vector3; let q = null; for (let k = 0; k < 9000 && !q; k++) { const r = nav.randomPointNear(0, 0, 50, Math.random, 0.5, 20); if (!r) continue; let all = true; for (let i = 0; i < 25 && all; i++) { const a = i * 2.4, d = Math.sqrt(i / 24) * 7, x = r.x + Math.cos(a) * d, z = r.z + Math.sin(a) * d; const h = c.physics.raycast(new V(x, 80, z), new V(0, -1, 0), 90); all = !!h && h.point.y > c.world.nav.floorAt(r.x, r.z) + 2.4; } if (all) q = r; } if (!q) return null; const a = window.foes()[0]; a.position.set(q.x, c.world.nav.floorAt(q.x, q.z), q.z); a.health = 100; a.protectedUntil = 0; window.IN = a; return q; });
    if (roof) { const d0 = (await st()).dead; await use('strike'); await step(1); await p.evaluate(r => Object.assign(window.__ctx.strike.cursor, { x: r.x, z: r.z }), roof); await click(); await step(200); await release(); ok(await p.evaluate(() => window.IN.health === 100), 'enemy under a roof is safe', roof); }
    else console.log('--   no fully covered area of 7 m found: roof case skipped');
    // the player is not spared
    await start('tdm'); await live(); await step(80); await kill(7); await p.evaluate(() => { const q = window.street(); window.__ctx.player.position.set(q.x, 0, q.z); }); await use('strike'); await step(1); await click(); await step(1); await release(); await step(170); s = await st(); ok(!s.alive || s.hp < 100, 'own strike hurts the player', s);
    await start('tdm'); s = await st(); ok(!s.drone && !s.strike && !s.supply && s.n === 0 && Object.values(s.stock).every(x => !x), 'new match: all reset', s);
    await start('tdm'); await live(); await kill(9); s = await st(); const nine = s.stock.drone; await kill(1); s = await st(); ok(nine === 1 && s.stock.drone === 2, 'second drone 3 kills after the end of the cycle', s);
    await start('tdm'); await live(); await p.evaluate(() => { window.OLD = window.__ctx.weapon.loadout.active.streaks; window.__ctx.weapon.loadout.active.streaks = ['drone']; }); await kill(6); s = await st(); ok(s.stock.drone === 2 && !s.stock.supply, 'class with one reward: every 3 kills', s); await p.evaluate(() => { window.__ctx.weapon.loadout.active.streaks = window.OLD; });
    // four keys, one per place in the line: the oldest first, the next ones move up
    const line = () => p.evaluate(() => { const S = window.__ctx.streaks; return S.queue.join() + ' | ' + S.list.map(r => document.querySelector(`.nv-streaks [data-id=${r.id}]`)).filter(e => e.classList.contains('ready')).map(e => e.dataset.id + ' ' + e.querySelector('.v').textContent).join(', '); });
    const give = ids => p.evaluate(ids => { for (const id of ids) window.__ctx.streaks.give(window.__ctx.player, id); }, ids);
    await start('tdm'); await live(); await give(['heli', 'drone', 'vest', 'nuke']); await step(1); let Q = await line(); ok(Q === 'heli,drone,vest,nuke | drone 3, vest 4, heli A, nuke 5', 'line: oldest first, a key per place: ' + Q, Q);
    await p.keyboard.press('4'); await step(1); Q = await line(); ok(Q === 'heli,drone,nuke | drone 3, heli A, nuke 4' && await p.evaluate(() => window.__ctx.player.shield === 100), 'third key: the vest first, the nuke moves up: ' + Q, Q);
    await p.keyboard.press('q'); await p.keyboard.press('q'); await step(1); Q = await line(); ok(Q === 'nuke | nuke A' && await p.evaluate(() => window.__ctx.heli.active && window.__ctx.drone.active), 'first key twice: helicopter, then drone: ' + Q, Q);
    await give(['drone', 'supply']); await step(1); Q = await line(); ok(Q === 'nuke,supply | supply 3, nuke A', 'a drone already flying: the second one is not in the line: ' + Q, Q);
    await p.keyboard.press('3'); await p.keyboard.press('q'); await step(1); Q = await line(); ok(Q === ' | ' && await p.evaluate(() => window.__ctx.supply.active && window.__ctx.nuke.active), 'crate, then nuke: ' + Q, Q);
    await start('tdm'); await live(); await give(['heli', 'drone']); await p.evaluate(() => { const c = window.__ctx, a = window.foes()[0]; c.streaks.give(a, 'heli'); c.heli.launch(a); }); await step(1); Q = await line(); ok(Q === 'drone | drone A, heli ATTEND', 'helicopter of an enemy in the sky: ours waits, the drone is first: ' + Q, Q);
    // two assists = one kill towards the rewards of the class, not towards the nuke; lost with a death; wounds by a reward do not count
    const assist = (n, weapon) => p.evaluate(([n, weapon]) => { const c = window.__ctx, m = window.mates()[0]; for (const a of window.foes().slice(0, n)) { a.protectedUntil = 0; a.health = 100; c.combat.applyDamage(a, 10, c.player, { weapon }); c.combat.applyDamage(a, 999, m, {}); } }, [n, weapon]);
    const drone = () => p.evaluate(() => { const c = window.__ctx, S = c.streaks; return `${S.toward('drone')}${S.half() ? '+' : ''} nuke ${S.toward('nuke')} stock ${S.stock.drone} ${document.querySelector('.nv-streaks [data-id=drone] .v').textContent}`; });
    await start('tdm'); await live(); await assist(1); await step(1); L = await drone(); ok(L === '0+ nuke 0 stock 0 0½ / 3', 'one assist: half a step', L);
    await assist(1); await step(1); L = await drone(); ok(L === '1 nuke 0 stock 0 1 / 3', 'two assists: one step, nothing for the nuke', L);
    await assist(2, 'heli'); await step(1); L = await drone(); ok(L === '1 nuke 0 stock 0 1 / 3', 'wounds by a helicopter: no assist', L);
    await kill(1); await assist(2); await step(1); L = await drone(); ok(/^3 nuke 1 stock 1/.test(L), 'drone earned by the fourth assist and a kill', L);
    await assist(1); await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, window.foes()[0], {}); }); await assist(1); await step(1); L = await drone(); ok(/^0 nuke 0/.test(L), 'death: assists lost, none counted while dead', L);
    await start('tdm'); await live(); ok(await p.evaluate(() => { const c = window.__ctx, [a] = window.mates(), F = window.foes(); a.cls = null; c.streaks.of(a).picks = ['drone']; c.streaks.of(a).run = c.streaks.of(a).assists = 0; const from = c.streaks.of(a).stock.drone; for (const f of F.slice(0, 6)) { f.protectedUntil = 0; f.health = 100; c.combat.applyDamage(f, 10, a, {}); c.combat.applyDamage(f, 999, window.mates()[1], {}); } return c.streaks.of(a).stock.drone === from + 1; }), 'a bot too: six assists, a drone');
    await start('sd'); await live(); await kill(14); await step(2); for (let k = 0; k < 20 && (await st()).ph !== 'freeze'; k++) await step(30);
    s = await st(); ok(s.n === 14 && s.stock.strike === 2 && s.stock.supply === 2, 'next round alive: count and rewards kept', s);
    await use('strike'); await step(1); s = await st(); ok(!s.aim, 'no launch during the countdown', s);
    await start('zombie'); s = await st(); ok(!s.shown, 'zombies: hidden', s);
    const binds = await p.evaluate(() => [...document.querySelectorAll('.nv-bind')].map(x => x.textContent.replace(/\s+/g, ' ')).filter(t => /liminations/i.test(t))); ok(binds.length === 4, 'in the key list: ' + binds.join(' | '), binds);
  }
  if (parts.includes('bots')) {
    const give = (foe, id, n = 1) => p.evaluate(([foe, id, n]) => { const c = window.__ctx, a = (foe ? window.foes() : window.mates())[0]; c.streaks.of(a).stock[id] = n; c.streaks.of(a).at = c.time - 60; window.A = a; return a.name; }, [foe, id, n]);
    const look = () => p.evaluate(() => { const c = window.__ctx, A = window.A; return { left: c.streaks.of(A).stock, mine: c.streaks.stock, drone: c.drone.active, foeDrone: c.drone.covers(A), crates: c.supply.usable.length, busy: c.strike.busy, zones: c.strike.zones, nuke: c.nuke.owner?.name, own: c.nuke.active, toasts: [...document.querySelectorAll('.nv-toast')].map(x => x.textContent), hp: c.player.health, alive: c.player.alive, ph: c.game.phase, res: { ...c.game.lastResult, mvp: null } }; });
    await start('tdm'); await live(); await step(80);
    // earned by real kills
    await p.evaluate(() => { const c = window.__ctx, a = window.mates()[0]; window.A = a; a.cls = null; c.streaks.of(a).picks = ['drone', 'supply', 'strike']; for (const v of window.foes().slice(0, 3)) { v.protectedUntil = 0; c.combat.applyDamage(v, 999, a, {}); } });
    let k = await look(); ok(k.left.drone === 1 && k.mine.drone === 0, 'teammate with 3 kills: drone for him, not for the player', k);
    await step(75); k = await look(); s = await st(); ok(k.drone && k.left.drone === 0 && s.red > 20, 'teammate uses it: enemies on the player\'s minimap', [k, s.red]);
    await give(false, 'drone'); await step(30 * 16); k = await look(); ok(!k.drone && k.left.drone === 1, 'second drone of the side waits its turn', k);
    await step(30 * 25); k = await look(); ok(k.left.drone === 0, 'then it is used', k);
    await step(30 * 20); await give(true, 'drone'); await p.evaluate(() => { const c = window.__ctx, b = window.foes()[1]; b.target = null; b.lastKnown = null; b.position.copy(c.player.position); b.position.x += 8; window.B = b; }); await step(30); k = await look(); ok(k.foeDrone && !k.drone && k.toasts.some(t => /Drone ennemi/.test(t)), 'enemy drone: player warned, no dots for him', k);
    ok(await p.evaluate(() => !!window.B.lastKnown), 'enemy drone: enemy bots know where to look');
    // crates
    await p.evaluate(() => { window.mates()[0].health = 30; }); await give(false, 'supply'); await step(20); k = await look(); ok(k.crates === 1 && k.left.supply === 0, 'hurt teammate puts down a crate, usable by the player', k);
    await step(80); ok(await p.evaluate(() => window.A.health > 95), 'and heals in it');
    await give(true, 'supply'); await step(20); k = await look(); ok(k.crates === 1 && k.left.supply === 0, 'enemy crate: not for the player', k);
    // strike on the player and a teammate standing together, both known (just fired)
    await p.evaluate(() => { const c = window.__ctx, q = window.street(), P = c.player; P.position.set(q.x, 0, q.z); P.health = 100; P.protectedUntil = 0; P.lastShotTime = c.time; window.mates().forEach(m => { m.position.set(q.x + 1, 0, q.z); m.lastShotTime = c.time; }); window.foes().forEach(f => f.position.set(q.x > 0 ? q.x - 40 : q.x + 40, 0, q.z)); });
    await give(true, 'strike'); await step(18); k = await look(); ok(k.busy && k.zones.some(z => z.foe) && k.toasts.some(t => /Frappe ennemie/.test(t)), 'enemy strike on the player: called, zone shown, warned', k);
    await step(30 * 6); k = await look(); ok((!k.alive || k.hp < 100) && !k.busy, 'enemy strike hurts the player', k);
    ok(await p.evaluate(() => window.foes().every(f => f.health === 100)), 'and none of its own side');
    // nuke of an enemy: match lost
    await give(true, 'nuke'); await step(18); k = await look(); ok(k.nuke && !k.own, 'enemy nuke: countdown', k); await shot('8_nuke_ennemie');
    await step(30 * 10 + 5); k = await look(); ok(k.ph === 'over' && k.res.weWon === false && k.res.reason === 'Nuke', 'enemy nuke: match lost', k);
    await p.waitForTimeout(6800); const t = await p.evaluate(() => { window.__ctx.hud.showMenu('end'); return document.querySelector('.nv-result .r').textContent + ' · ' + document.querySelector('.nv-result .note').textContent; }); ok(/^DÉFAITE/.test(t), 'enemy nuke: end screen ' + t, t);
    await start('tdm'); ok(await p.evaluate(() => window.__ctx.bots.list.every(b => { const x = window.__ctx.streaks.of(b); return !x.count && Object.values(x.stock).every(v => !v); })), 'new match: bots start from zero');
    // countdown across two rounds of S&D
    await start('sd'); await live(); await p.evaluate(() => { const c = window.__ctx; c.streaks.of(c.player).count = 24; }); await kill(1); await step(1); await use('nuke'); await step(2); await kill(20); await step(30 * 7);
    k = await look(); ok(k.own && k.ph === 'freeze', 'S&D: countdown goes on in the next round', k); await step(30 * 3 + 5); k = await look(); ok(k.res.weWon && k.res.reason === 'Nuke', 'S&D: match won between two rounds', k); await step(30 * 6); k = await look(); ok(k.ph === 'over', 'S&D: match over', k);
await p.evaluate(() => { const c = window.__ctx; c.game.setMode('ffa'); c.game.setFfaSettings({ score: 2000 }); c.game.restart(); c.hud.showMenu(null); }); await step(2); ok(await p.evaluate(() => document.querySelector('[data-id=nuke]').style.display === 'none'), 'Mêlée générale at 20 kills: nuke not shown');
  }
  if (parts.includes('perf')) { // 40c40-like load: script time per frame and particles, compared with the bomb explosion
    await start('tdm'); await live(); await step(30);
    const r = await p.evaluate(async () => {
      const c = window.__ctx, dt = 1 / 60, q = window.street(); c.player.position.set(q.x + 12, 0, q.z); c.player.yaw = Math.PI / 2; const gl = c.renderer.getContext(), px = new Uint8Array(4);
      const run = (n, f) => { const js = [], gpu = []; for (let i = 0; i < n; i++) { c.time += dt; let t = performance.now(); f?.(i); c.streaks.update(dt); c.effects.update(dt); js.push(performance.now() - t); if (i % 20 === 10) { c.player.update(0.0001); t = performance.now(); c.world.render(dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gpu.push(performance.now() - t); } } return { jsMax: +Math.max(...js).toFixed(2), jsAvg: +(js.reduce((a, b) => a + b) / n).toFixed(2), renderAvg: +(gpu.reduce((a, b) => a + b) / gpu.length).toFixed(0), renderMax: +Math.max(...gpu).toFixed(0) }; };
      c.player.protectedUntil = 1e9; window.kill(7); run(150); const idle = run(120);
      c.strike.launch(); Object.assign(c.strike.cursor, { x: q.x, z: q.z }); c.input.firePressed = true; c.streaks.update(dt); c.input.endFrame(); const strike = run(330);
      run(420); const back = c.player.update, far = () => { c.camera.position.set(0, 38, 120); c.camera.lookAt(0, 40, 0); }; c.player.update = far; const above = run(120), nuke = run(300, i => { if (!i) c.effects.nuke(new c.THREE.Vector3(0, 0, 0)); });
      c.player.update = back; run(600); const bomb = run(180, i => { if (!i) c.effects.explosion(new c.THREE.Vector3(q.x, 0.4, q.z)); });
      return { idle, strike, above, nuke, bomb };
    });
    console.log('perf (software renderer, compare the lines):\n idle  ', JSON.stringify(r.idle), '\n strike', JSON.stringify(r.strike), '\n above the town', JSON.stringify(r.above), '\n nuke seen from there', JSON.stringify(r.nuke), '\n bomb  ', JSON.stringify(r.bomb));
  }
  if (errs.length) fails++;
  console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 8)), 'fails', fails); await b.close(); process.exit(fails ? 1 : 0);
})();
