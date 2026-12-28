// Escouade: rules of the relays (protected at first, range of the bullets, explosives, own relay, weaker and weaker), coming back
// or not, victory, parcels and rewards, HUD. With an outdir: only pictures of the HUD, the maps and the menu.
// node scripts/game/esctest.cjs [outdir]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage(out ? { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 } : { viewport: { width: 640, height: 360 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(o => localStorage.setItem('nova.hud', JSON.stringify({ quality: o ? 'high' : 'low', mode: 'esc' })), !!out);
  await p.addInitScript(() => localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Test' }] })));
  await p.goto(`http://localhost:5199/?carte=${process.env.CARTE || 'port'}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && window.__ctx.game && window.__ctx.bots && !window.__ctx.loading, null, { timeout: 400000 });
  if (out) { await p.waitForTimeout(3000); await p.screenshot({ path: `${out}/1_menu.png` }); }
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.paused = false;
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.log = []; for (const n of ['relay:open', 'relay:attacked', 'relay:destroyed', 'relay:weaker', 'parcel:coming', 'parcel:landed', 'parcel:opened', 'match:end']) c.events.on(n, () => window.log.push(n));
    c.game.setMode('esc'); c.game.setTeamSizes(5, 6); c.game.start(); c.hud.showMenu(null);
    window.at = (a, r, d) => a.position.set(r.position.x, r.position.y, r.position.z + (r.position.z > 0 ? -d : d));
    window.shoot = (a, r, dmg) => { const h = r.hp; c.events.emit('weapon:impact', { collider: r.collider, point: r.position.clone(), dmg, by: a }); return Math.round(h - r.hp); };
    window.kill = a => { a.takeDamage ? a.takeDamage(1000, null, {}) : c.combat.damage(a, 1000, null, {}); };
  });
  const step = (n, bots = false) => p.evaluate(([n, bots]) => { const c = window.__ctx, dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; if (bots) c.player.health = 1e4; if (bots) { c.bots.update(dt); c.grenades.update(dt); c.streaks.update(dt); } c.game.update(dt); c.hud.update(dt); c.input.endFrame(); } }, [n, bots]);
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const run = f => p.evaluate(f); let s;
  if (!out) {
  s = await run(() => { const g = __ctx.game; return { n: g.relays.length, hp: g.relays.map(r => r.max), us: g.score, bar: [...document.querySelectorAll('.nv-esc .r')].map(e => e.innerText.replace(/\s+/g, ' ')) }; });
  await step(2); s.bar = await run(() => [...document.querySelectorAll('.nv-esc .r')].map(e => e.className + ' ' + e.innerText.replace(/\s+/g, ' ')));
  ok(s.n === 2 && s.hp[0] === s.hp[1] && s.hp[0] > 0 && s.us.us === 6 && s.us.them === 6 && s.bar.length === 2 && /safe/.test(s.bar[0]), 'one relay per team, same health, shown and protected', s);
  await step(30 * 5);
  s = await run(() => { const c = __ctx, r = c.game.relays.find(r => r.team !== c.player.team); at(c.player, r, 6); return { d: shoot(c.player, r, 50), ph: c.game.phase, left: c.game.setupLeft }; });
  ok(s.ph === 'live' && s.left > 0 && s.d === 0, 'cannot be hurt during the installation', s);
  await run(() => { const c = __ctx; for (const a of c.actors) at(a, c.game.relayOf(a.team), 8); }); await step(30 * 46); 
  s = await run(() => { const c = __ctx, P = c.player, g = c.game, r = g.relays.find(r => r.team !== P.team), mine = g.relayOf(P.team), o = { open: log.includes('relay:open') };
    at(P, r, 14); o.far = shoot(P, r, 50); at(P, r, 10); o.near = shoot(P, r, 50); o.alert = log.includes('relay:attacked'); at(P, mine, 5); o.own = shoot(P, mine, 50);
    const h = r.hp, boom = (kind, dx) => { const h = r.hp, q = r.position.clone(); q.x += dx; q.y += 1; c.events.emit('grenade:frag', { pos: q, thrower: P, kind }); return Math.round(h - r.hp); };
    o.frag = boom('frag', 1); o.sticky = boom('sticky', 1); o.other = boom(undefined, 1); c.events.emit('strike:impact', { pos: r.position.clone(), owner: P }); o.strike = 0; o.miss = boom('frag', 12); return o; });
  ok(s.open && s.far === 0 && s.near === 50 && s.alert, 'then bullets count from less than 12 m, and its team is warned', s);
  ok(s.own === 0, 'no harm to one\'s own relay', s); ok(s.frag === 390 && s.sticky === 420 && s.other === 0 && s.miss === 0, 'soldiers\' explosives x3, nothing else', s);
  const deaths = () => run(() => { const c = __ctx, g = c.game, e = c.bots.list.find(b => b.team !== c.player.team && b.alive); window.dead = e; c.combat?.applyDamage ? c.combat.applyDamage(e, 1000, c.player, { weapon: 'kr7' }) : e.takeDamage(1000, c.player, { weapon: 'kr7' }); return { alive: e.alive, in: e.esc && e.esc.respawnAt && +(e.esc.respawnAt - c.time).toFixed(1), out: !!e.esc?.out, n: g.score.them, streak: c.streaks.count }; });
  s = await deaths(); ok(!s.alive && s.in === 12 && !s.out && s.n === 6, 'relay up: the dead come back after 12 s and still count', s);
  await step(30 * 13); s = await run(() => { const r = __ctx.game.relayOf(dead.team); return { alive: dead.alive, d: Math.hypot(dead.position.x - r.position.x, dead.position.z - r.position.z) }; }); ok(s.alive && s.d < 31, 'back near their relay', s);
  s = await run(() => { const c = __ctx, S = c.streaks; return { kill: !c.game.noKillRewards, nuke: S.allowed('nuke', c.player), parcels: c.game.parcels.length }; }); ok(s.kill && s.nuke && !s.parcels, 'no parcel on this map: the kills earn the rewards, nuke included', s);
  s = await run(() => { const c = __ctx, g = c.game, a = g.power(); let t = 0; while (g.elapsed < 245 && t++ < 9000) { c.time += 1 / 30; g.update(1 / 30); for (const x of c.actors) if (x.alive) x.health = 100; } return { a, b: g.power(), w: log.includes('relay:weaker') }; }); ok(s.a === 1 && s.b === 1.25 && s.w, '+25 % damage at 4 min', s);
  s = await run(() => { const c = __ctx, P = c.player, g = c.game, r = g.relays.find(r => r.team !== P.team); at(P, r, 6); shoot(P, r, 99999); return { alive: r.alive, hp: r.hp, cap: P.stats.captures, log: log.filter(x => x === 'relay:destroyed').length }; }); ok(!s.alive && s.hp === 0 && s.cap === 1 && s.log === 1, 'destroyed: counted for the player', s);
  s = await deaths(); ok(s.out && !s.in && s.n === 5, 'relay down: the dead stay dead', s);
  s = await run(() => { const c = __ctx; return { shown: c.game.revealed(c.player), bare: c.game.bare }; }); ok(!s.shown && !s.bare, 'nobody shown while a relay stands', s);
  s = await run(() => { const c = __ctx, g = c.game, e = c.bots.list.find(b => b.team !== c.player.team && b.alive), r = g.relayOf(c.player.team); at(e, r, 6); shoot(e, r, 99999); return { bare: g.bare, shown: g.revealed(e) }; }); ok(s.bare && s.shown, 'no relay left: survivors shown on the map', s); await step(3);
  for (let i = 0; i < 5; i++) s = await deaths(); await step(5); s = await run(() => ({ ph: __ctx.game.phase, w: __ctx.game.lastResult?.winner, me: __ctx.player.team, end: log.includes('match:end') })); ok(s.ph === 'over' && s.w === s.me && s.end, 'last team alive wins', s);
  // parcels, as on a map that has them
  await run(() => { const c = __ctx; c.world.escouade.parcels = c.world.escouade.centre; log.length = 0; c.game.restart(); }); await step(30 * 40);
  s = await run(() => { const g = __ctx.game; return { log, n: g.parcels.length, here: g.parcels[0]?.here, kill: !g.noKillRewards, nuke: __ctx.streaks.allowed('nuke', __ctx.player) }; }); ok(s.log.includes('parcel:coming') && s.n === 1 && !s.here && !s.kill && !s.nuke, 'parcel announced 10 s ahead, no reward for kills, no nuke', s);
  await step(30 * 10); s = await run(() => { const c = __ctx, g = c.game, q = g.parcels[0], P = c.player; if (!q) return { log }; const id = q.id; P.position.copy(q.position); let k = 0; while (g.parcels.includes(q) && k++ < 200) { c.time += 1 / 30; g.actorUse(P, 1 / 30); } return { t: k / 30, id, stock: c.streaks.stock[id] }; }); ok(Math.abs(s.t - 2) < 0.1 && s.stock === 1, 'opened in 2 s, its reward in stock', s);
  for (const m of ['tdm', 'dom', 'zombie']) { await run(`(() => { const c = __ctx; c.game.setMode('esc'); c.game.restart(); })()`); await step(3); await run(`(() => { const c = __ctx; c.game.setMode('${m}'); c.game.restart(); })()`); await step(5);
    s = await run(() => ({ solids: __ctx.physics.solids.length, bar: document.querySelector('.nv-esc').classList.contains('on') })); ok(!s.solids && !s.bar, `left for ${m}: nothing remains`, s); }
  }
  if (out) {
    await run(() => { const c = __ctx; c.world.escouade.parcels = []; c.game.setMode('esc'); c.game.setTeamSizes(5, 6); c.game.restart(); });
    const shot = async (name, who, d, side = 0, prep) => {
      if (prep) await run(prep);
      await p.evaluate(([who, d, side]) => { const c = __ctx, g = c.game, P = c.player, r = who === 'parcel' ? g.parcels[0] : g.relays.find(r => (r.team === P.team) === (who === 'us')), s = r.position.z > 0 ? -1 : 1, q = c.bots.nav.snap(r.position.x + side, r.position.z + s * d);
        P.alive = true; P.health = 100; P.position.set(q.x, c.world.nav.floorAt(q.x, q.z), q.z); P.velocity.set(0, 0, 0); P.yaw = Math.atan2(-(r.position.x - q.x), -(r.position.z - q.z)); P.pitch = 0;
        for (let i = 0; i < 6; i++) { c.time += 1 / 30; P.update(1 / 30); c.weapon.update(1 / 30); c.game.update(1 / 30); c.hud.update(1 / 30); c.input.endFrame(); } c.world.update(1 / 30); c.world.render(1 / 30); c.world.render(1 / 30); }, [who, d, side]);
      await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}.png` });
    };
    await step(30 * 12, true); await shot('2_votre_antenne', 'us', 6, 2.5);
    await step(30 * 45, true); await shot('3_attaque', 'them', 8, 1, () => { const c = __ctx, r = c.game.relays.find(r => r.team !== c.player.team); at(c.player, r, 8); shoot(c.player, r, 1800); });
    await p.keyboard.press('n'); await p.keyboard.press('n'); await shot('4_carte', 'us', 9, 3); await p.keyboard.press('n');
    await run(() => { const c = __ctx; c.world.escouade.parcels = c.world.escouade.centre; c.game.restart(); }); await step(30 * 52); await shot('5_colis', 'parcel', 4, 1);
    await run(() => { const c = __ctx; Object.defineProperty(c.input, 'scoreboard', { get: () => true, configurable: true }); }); await shot('6_scores', 'us', 9, 3);
  }
  console.log(fails ? fails + ' FAILED' : 'all good', errs.length ? 'errors: ' + [...new Set(errs)].slice(0, 5).join('\n') : ''); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
