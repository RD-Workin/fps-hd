// Domination: rules of the zones (speed, contested, neutralised, left alone, points, victory, floors), HUD, and pictures.
// node scripts/game/domtest.cjs [outdir|-]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const out = process.argv[2] === '-' ? '' : process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: out ? { width: 1600, height: 900 } : { width: 640, height: 360 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  if (out) await p.addInitScript(() => localStorage.setItem('nova.hud', JSON.stringify({ quality: 'high', mode: 'dom' })));
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  if (out) { await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/1_menu.png` }); }
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.paused = false;
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.log = []; for (const n of ['zone:captured', 'zone:neutral', 'zone:attacked', 'match:end']) c.events.on(n, e => window.log.push(n.slice(n.indexOf(':') + 1) + (e.zone ? e.zone.name + e.team : '')));
    c.game.setMode('dom'); c.game.setTeamSizes(5, 5); c.game.setDomSettings({ score: 100 }); c.game.start(); c.hud.showMenu(null);
    // actors put away far from the zones, then sent one by one; bots are not updated unless asked
    window.away = () => { for (const a of c.actors) a.position.set(-10, 0, 50); window.log.length = 0; };
    window.put = (who, zone, dy = 0) => { const z = c.game.zones.find(z => z.name === zone), a = who === 'me' ? c.player : c.bots.list.filter(b => b.alive && (b.team === c.player.team) === (who === 'us'))[window.nth++]; const q = c.bots.nav.snap(z.center.x + 2, z.center.z + 2); a.position.set(q.x, z.center.y + dy, q.z); a.velocity.set(0, 0, 0); };
  });
  const step = (n, bots = false) => p.evaluate(([n, bots]) => { const c = window.__ctx, dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; if (bots) c.bots.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); } }, [n, bots]);
  const set = (...who) => p.evaluate(who => { window.away(); window.nth = 0; for (const [w, z, dy] of who) window.put(w, z, dy); }, who);
  const st = () => p.evaluate(() => { const g = window.__ctx.game, me = window.__ctx.player; return { ph: g.phase, z: Object.fromEntries(g.zones.map(z => [z.name, { o: z.owner, c: +z.control.toFixed(2), x: z.contested }])), s: g.score, log: [...window.log], lab: g.useLabel, prog: +g.useProgress.toFixed(2), st: { ...me.stats }, team: me.team, icons: [...document.querySelectorAll('.nv-zones .nv-z')].map(e => e.className), on: document.querySelector('.nv-zones').classList.contains('on') }; });
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  let s = await st(); ok(s.ph === 'freeze' && s.on && s.icons.length === 3 && Object.values(s.z).every(z => !z.o), 'three neutral zones at the start, shown on the HUD', s);
  await step(30 * 4 + 5); s = await st(); ok(s.ph === 'live' && s.s.us === 0 && s.s.them === 0, 'live, no points while nothing is held', s);
  await set(['me', 'A']); await step(30 * 3); s = await st(); ok(!s.z.A.o && Math.abs(s.z.A.c - 0.6) < 0.03 && /capturez la zone A/.test(s.lab) && Math.abs(s.prog - 0.6) < 0.03, 'alone: 60 % after 3 s, message', s);
  await step(30 * 2 + 5); s = await st(); ok(s.z.A.o === 'ATK' && s.st.captures === 1 && s.st.score === 150 && s.log.includes('capturedAATK'), 'taken after 5 s, 150 points for the player', s);
  await step(30 * 5); s = await st(); ok(s.s.us >= 4 && s.s.us <= 6 && s.s.them === 0 && /nv-z us/.test(s.icons[0]), '1 point per second for the zone held', s);
  await set(['me', 'A'], ['them', 'A']); await step(60); s = await st(); ok(s.z.A.x && s.z.A.c === 1 && /disputée/.test(s.lab) && s.log.join() === 'attackedADEF', 'contested: nothing moves, one alert', s);
  await set(['them', 'A']); await step(30 * 4); s = await st(); ok(s.z.A.o === 'ATK' && Math.abs(s.z.A.c - 0.2) < 0.04 && !s.log.length, 'enemy alone inside: control goes down, no second alert', s);
  await set(); await step(30 * 3); s = await st(); ok(s.z.A.o === 'ATK' && Math.abs(s.z.A.c - 0.5) < 0.05, 'left alone: slides back to its owner at half speed', s);
  await set(['them', 'A']); await step(30 * 3); s = await st(); const u = s.s.us; ok(!s.z.A.o && s.log.includes('neutralADEF'), 'then neutral', s);
  await step(30 * 2); s = await st(); ok(s.s.us - u <= 1, 'a neutral zone pays nothing', s);
  await step(30 * 4); s = await st(); ok(s.z.A.o === 'DEF' && /nv-z them/.test(s.icons[0]), 'then taken by the enemy', s);
  await set(['us', 'B'], ['us', 'B'], ['us', 'B'], ['us', 'B']); await step(30 * 2.5 + 3); s = await st(); ok(s.z.B.o === 'ATK', 'three and more: twice as fast', s);
  await set(['me', 'C', 4]); await step(30); s = await st(); ok(s.z.C.c === 0, 'a floor above does not count', s);
  await set(['me', 'C']); await step(30 * 6); s = await st(); ok(s.z.C.o === 'ATK', 'C taken', s);
  const over = await p.evaluate(() => { // every direction, from a place outside the zones: the three markers never cover each other
    const c = window.__ctx; let bad = 0; window.away(); c.game.update(0);
    for (let k = 0; k < 24; k++) {
      c.camera.position.set(-10, 1.7, 50); c.camera.rotation.set(0, k * Math.PI / 12, 0, 'YXZ'); c.camera.updateMatrixWorld(true); c.hud.update(0);
      const R = [...document.querySelectorAll('.nv-zm .nv-z')].map(e => e.getBoundingClientRect());
      for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) if (Math.hypot(R[i].x - R[j].x, R[i].y - R[j].y) < 34) bad++;
    }
    return bad;
  }); ok(over === 0, 'markers never on top of each other', over);
  await step(30 * 90); s = await st(); ok(s.ph === 'over' && s.log.includes('end') && s.s.us === 100 && !s.on, 'first at 100 wins', s);
  const go = async m => { await p.evaluate(m => { const c = window.__ctx; c.game.setMode(m); c.game.restart(); }, m); await step(5); };
  for (const m of ['gun', 'ffa', 'zombie', 'ctf', 'sd', 'tdm']) {
    await go('dom'); const before = await p.evaluate(() => document.querySelector('.nv-zones').classList.contains('on')); await go(m); s = await p.evaluate(() => ({ m: window.__ctx.game.mode, on: document.querySelector('.nv-zones').classList.contains('on') || document.querySelector('.nv-zmarks').style.display !== 'none', l: window.__ctx.game.useLabel, vis: window.__ctx.scene.children.filter(o => o.visible && o.children.length === 3 && o.children[2].geometry?.index?.count === 576).length }));
    ok(before && s.m === m && !s.on && !/zone/i.test(s.l) && s.vis === 0, `Domination left for ${m}: no zone left on the HUD nor in the world`, s);
  }
  if (out) {
    const shot = async (name, zone, off, look) => {
      await p.evaluate(([zone, off, look]) => {
        const c = window.__ctx, z = c.game.zones.find(z => z.name === zone), P = c.player, q = c.bots.nav.snap(z.center.x + off[0], z.center.z + off[1]);
        P.alive = true; P.health = 100; P.position.set(q.x, c.world.nav.floorAt(q.x, q.z), q.z); P.velocity.set(0, 0, 0);
        const t = look || [z.center.x, z.center.z]; P.yaw = Math.atan2(-(t[0] - q.x), -(t[1] - q.z)); P.pitch = 0;
        for (let i = 0; i < 6; i++) { c.time += 1 / 30; P.update(1 / 30); c.weapon.update(1 / 30); c.game.update(1 / 30); c.hud.update(1 / 30); c.input.endFrame(); }
        c.world.update(1 / 30); c.world.render(1 / 30); c.world.render(1 / 30);
      }, [zone, off, look]);
      await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}.png` });
    };
    await p.evaluate(() => { const c = window.__ctx; c.game.setMode('dom'); c.game.setTeamSizes(9, 10); c.game.setDomSettings({ score: 500 }); c.game.restart(); });
    await step(30 * 45, true); await shot('2_cour', 'A', [8, 6]); await shot('3_medina', 'B', [-1, -12]); await shot('4_bastion', 'C', [-12, 2]);
    await step(30 * 40, true); await shot('5_dans_la_zone', 'B', [2, 2], [0, -20]);
    await p.keyboard.press('n'); await p.keyboard.press('n'); await shot('6_carte', 'B', [3, 3]); await p.keyboard.press('n');
    await p.evaluate(() => { const c = window.__ctx; Object.defineProperty(c.input, 'scoreboard', { get: () => true, configurable: true }); }); await shot('7_scores', 'B', [3, 3]);
  }
  console.log(fails ? fails + ' FAILED' : 'all good', errs.length ? 'errors: ' + [...new Set(errs)].slice(0, 5).join('\n') : ''); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
