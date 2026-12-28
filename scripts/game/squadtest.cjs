// Escouade with 4 or 8 teams (a map that has the bases for them): equal teams, a relay and a colour each, a team out while the others
// go on, the player's team out = end of his match with his place, the last one wins, nothing left in the next mode.
// node scripts/game/squadtest.cjs [outdir]   (vite dev server on :5199, or URL=...). With an outdir: only pictures (PHONE=1: on a phone). The draw loop is stopped.
const { chromium, devices } = require('playwright');
const { open, go } = require('../menu/enter.cjs');
const out = process.argv[2], url = process.env.URL || 'http://localhost:5199/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage(process.env.PHONE ? devices['iPhone 14 landscape'] : out ? { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 } : { viewport: { width: 640, height: 360 } }), errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(o => { localStorage.setItem('nova.hud', JSON.stringify({ quality: o ? 'high' : 'low', mode: 'esc', escT: 4, escN: 6, v: 2 })); localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Test' }] })); }, !!out);
  await p.goto(url + '?carte=archipel', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
  p.setDefaultTimeout(150000);
  const run = (f, a) => p.evaluate(f, a), ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  if (out) {
    await p.waitForTimeout(2500); await p.screenshot({ path: `${out}/1_accueil.png` });
    await open(p, 'esc'); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/1_lobby.png` }); await go(p, 'rules'); await p.waitForTimeout(700); await p.screenshot({ path: `${out}/2_regles.png` });
  }
  await run(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.paused = false; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.log = []; for (const n of ['squad:out', 'relay:destroyed', 'match:end']) c.events.on(n, e => log.push([n, e?.team, e?.left]));
    window.down = t => { const g = c.game, r = g.relayOf(t), by = c.actors.find(a => a.team !== t && a.alive); by.position.set(r.position.x, r.position.y, r.position.z + 5); c.events.emit('weapon:impact', { collider: r.collider, point: r.position.clone(), dmg: 1e6, by }); return !r.alive; };
    window.kill = a => { a.takeDamage ? a.takeDamage(9999, null, {}) : c.combat.applyDamage(a, 9999, null, {}); };
    window.wipe = t => { for (const a of c.actors) if (a.team === t && a.alive) kill(a); };
    window.step = (n, bots) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.health = Math.max(c.player.health, c.player.alive ? 100 : 0); if (bots) { c.bots.update(dt); c.grenades.update(dt); c.streaks.update(dt); } c.game.update(dt); if (i % 3 === 0) c.hud.update(dt * 3); } };
    window.go = (squads, n) => { c.game.setMode('esc'); c.game.setEscSettings({ squads }); c.game.setTeamSizes(n - 1, n * (squads - 1)); c.game.started ? c.game.restart() : c.game.start(); c.hud.showMenu(null); log.length = 0; step(3); };
  });
  if (!out) for (const [T, n] of [[4, 6], [8, 4]]) {
    let s = await run(([T, n]) => { go(T, n); const g = __ctx.game, R = g.relays; return { sizes: R.map(r => __ctx.actors.filter(a => a.team === r.team).length), hp: new Set(R.map(r => r.max)).size, me: __ctx.player.team, tiles: [...document.querySelectorAll('.nv-esc.many .r')].map(e => getComputedStyle(e).getPropertyValue('--c')), them: g.score.them, marks: [...document.querySelectorAll('.nv-emarks .relay')].filter(e => e.style.display !== 'none').length }; }, [T, n]);
    ok(s.sizes.length === T && s.sizes.every(x => x === n) && s.hp === 1 && s.me === 'ATK' && s.them === n * (T - 1), `${T} teams of ${n}, a relay each`, s); ok(s.tiles.length === T && s.marks === 3, 'a tile per team, the two closest enemy relays marked', s);
    s = await run(() => { step(30 * 50); const near = __ctx.actors.every(a => { const g = __ctx.game, o = g.relayOf(a.team), d = r => Math.hypot(r.position.x - a.position.x, r.position.z - a.position.z); return d(o) < 45 && g.relays.every(r => r === o || d(r) > d(o)); }); return { near, colours: new Set([...document.querySelectorAll('.nv-esc.many .r')].map(e => getComputedStyle(e).getPropertyValue('--c'))).size }; });
    ok(s.near && s.colours === T, 'each team starts at its own relay, in its own colour', s);
    s = await run(() => { down('E3'); step(60, true); const J = __ctx.bots.brain.relayPlay.job, B = __ctx.bots.list.filter(b => b.team === 'E3' && b.alive), G = new Set(B.map(b => J.get(b)?.goal)); return { n: B.length, jobs: B.map(b => J.get(b)?.what), goals: G.size, other: [...G][0]?.team }; });
    ok(s.n < 2 || (s.goals === 1 && s.other !== 'E3' && s.jobs.every(j => j === 'attack')), 'relay down: nobody guards, the whole team goes for the same enemy relay', s);
    s = await run(() => { const g = __ctx.game, a = down('DEF'); wipe('DEF'); step(6); return { a, out: log.filter(x => x[0] === 'squad:out'), ph: g.phase, place: g.placeOf('DEF'), txt: document.querySelector('.nv-esc').innerText }; });
    ok(s.a && s.out.length === 1 && s.out[0][2] === T - 1 && s.ph === 'live' && s.place === T && /ÉLIMINÉE|✕/.test(s.txt), 'a team out: last place, the others go on', s);
    s = await run(() => { const g = __ctx.game; down('ATK'); wipe('ATK'); step(6); return { ph: g.phase, place: g.placeOf('ATK'), w: g.lastResult?.winner }; });
    ok(s.ph === 'over' && s.place === T - 1 && s.w && s.w !== 'ATK', 'the player\'s team out: end, second to last place', s);
    s = await run(([T, n]) => { go(T, n); step(30 * 50); for (const r of [...__ctx.game.relays]) if (r.team !== 'ATK') { down(r.team); wipe(r.team); } step(6); const g = __ctx.game; return { ph: g.phase, w: g.lastResult?.winner, place: g.placeOf('ATK') }; }, [T, n]);
    ok(s.ph === 'over' && s.w === 'ATK' && s.place === 1, 'last team alive: victory', s);
  }
  if (!out) {
    const s = await run(() => { go(4, 6); const c = __ctx; c.game.setMode('tdm'); c.game.setTeamSizes(5, 6); c.game.restart(); step(5); return { teams: [...new Set(c.actors.map(a => a.team))].sort().join(), solids: c.physics.solids.length, bar: document.querySelector('.nv-esc').classList.contains('on') }; });
    ok(s.teams === 'ATK,DEF' && !s.solids && !s.bar, 'next mode: two sides again, nothing left', s);
  }
  if (out) {
    if (process.env.PHONE) await run(() => document.body.classList.add('nv-touching'));
    const draw = async name => { await run(() => { const c = __ctx, P = c.player; for (let i = 0; i < 6; i++) { c.time += 1 / 30; P.update(1 / 30); c.weapon.update(1 / 30); c.game.update(1 / 30); c.hud.update(1 / 30); c.input.endFrame(); } c.world.update(1 / 30); c.world.render(1 / 30); c.world.render(1 / 30); }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` }); };
    const face = (t, d) => run(([t, d]) => { const c = __ctx, P = c.player, r = c.game.relayOf(t), k = Math.hypot(r.position.x, r.position.z), q = c.bots.nav.snap(r.position.x * (1 - d / k), r.position.z * (1 - d / k)); P.alive = true; P.health = 100; P.position.set(q.x, c.world.nav.floorAt(q.x, q.z), q.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(r.position.x - q.x), -(r.position.z - q.z)); P.pitch = 0; }, [t, d]);
    for (const [T, n] of [[4, 6], [8, 4]]) {
      await run(([T, n]) => { go(T, n); step(30 * 100, true); }, [T, n]); if (T === 8) await run(() => { down('E4'); wipe('E4'); down('E6'); step(3); });
      await face('E3', 9); await draw(`${T}_a_attaque`);
      await p.keyboard.press('n'); await p.keyboard.press('n'); await draw(`${T}_b_carte`); await p.keyboard.press('n');
    }
    await run(() => Object.defineProperty(__ctx.input, 'scoreboard', { get: () => true, configurable: true })); await draw('8_c_scores');
    await run(() => { Object.defineProperty(__ctx.input, 'scoreboard', { get: () => false, configurable: true }); down('ATK'); wipe('ATK'); step(10); }); await draw('8_d_fin');
  }
  console.log(fails ? fails + ' FAILED' : 'all good', errs.length ? 'errors: ' + [...new Set(errs)].slice(0, 5).join('\n') : ''); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
