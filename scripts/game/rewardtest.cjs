// The newer kill streak rewards, for the player: RC-XD, ballistic vest, Foudroiement, helicopter, zombie pack, choice of the
// class. (Drone, crate, mortar strike, nuke: streaktest.cjs.)
// node scripts/game/rewardtest.cjs [outdir|-] [parts: rcxd,vest,lightning,heli,pack,classes]   (vite dev server on :5199)
// Steps the game by hand, draw loop stopped; bots stand still unless said. Parts are independent: run them in parallel.
const { chromium } = require('playwright');
const out = process.argv[2] === '-' ? '' : process.argv[2], parts = (process.argv[3] || 'rcxd,vest,lightning,heli,pack,classes').split(',');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); });
  await p.goto('http://localhost:5199/?carte', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.paused = false; window.seen = [];
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    for (const e of ['rcxd:launch', 'rcxd:end', 'target:down', 'heli:launch', 'heli:gone', 'heli:fire', 'pack:launch', 'pack:end', 'pack:bite', 'strike:jet', 'strike:impact', 'shield:hit']) c.events.on(e, d => window.seen.push({ e, kind: d?.kind, weapon: d?.weapon }));
    window.kills = {}; c.events.on('actor:killed', e => { if (e.killer === c.player) window.kills[e.weapon] = (window.kills[e.weapon] || 0) + 1; });
    window.foes = () => c.bots.list.filter(a => a.alive && a.team !== c.player.team);
    window.street = (r = 45) => { const nav = c.bots.nav; for (let k = 0; k < 4000; k++) { const q = nav.randomPointNear(0, 0, r, Math.random, 1.5, 20); if (!q) continue; const h = c.physics.raycast(new c.THREE.Vector3(q.x, 80, q.z), new c.THREE.Vector3(0, -1, 0), 90); if (h && h.point.y < 0.3) return { x: q.x, y: h.point.y, z: q.z }; } };
    window.put = (a, q, dx = 0, dz = 0) => { a.position.set(q.x + dx, q.y, q.z + dz); a.velocity?.set(0, 0, 0); a.health = 100; a.protectedUntil = 0; a.updateHitboxes?.(); };
    window.run = (n, bots) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.grenades.update(dt); c.effects.update(dt); c.hud.update(dt); c.audio.update?.(dt); c.input.endFrame(); } };
  });
  const E = (f, a) => p.evaluate(f, a), run = (n, bots) => E(([n, bots]) => window.run(n, bots), [n, bots]);
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, x === undefined ? '' : JSON.stringify(x)); };
  const shot = async name => { if (!out) return; await E(() => { const c = window.__ctx; window.run(1); c.world.update(1 / 30); c.world.render(1 / 30); }); await p.waitForTimeout(350); await p.screenshot({ path: `${out}/${name}.jpg`, quality: 88, type: 'jpeg' }); };
  const use = async id => { const n = await E(id => window.__ctx.streaks.queue.indexOf(id), id); await p.keyboard.press('q345'[n] || 'q'); }; // key of its place in the line
  // a match against 8 standing enemies, one reward in stock
  const start = async id => {
    await E(id => { const c = window.__ctx; c.game.setMode('tdm'); c.game.setTeamSizes?.(4, 8); if (c.game.started) c.game.restart(); else c.game.start(); c.hud.showMenu(null); window.run(2); for (let k = 0; k < 40 && c.game.phase === 'freeze'; k++) window.run(20); for (const a of c.actors) a.protectedUntil = 0; window.seen.length = 0; if (id) c.streaks.give(c.player, id); }, id);
    await run(1);
  };
  const has = e => E(e => window.seen.filter(x => x.e === e).length, e);

  if (parts.includes('rcxd')) {
    await start('rcxd');
    await E(() => { const c = window.__ctx, q = window.street(30); window.Q = q; window.put(c.player, q); c.player.yaw = 0; let best = 0, bd = 0; for (let a = 0; a < 6.28; a += 0.3) { const h = c.physics.raycast(new c.THREE.Vector3(q.x, q.y + 0.3, q.z), new c.THREE.Vector3(-Math.sin(a), 0, -Math.cos(a)), 40), d = h ? h.distance : 40; if (d > bd) { bd = d; best = a; } } c.player.yaw = best; window.foes().forEach((a, i) => window.put(a, { x: q.x - Math.sin(best) * Math.min(bd - 1, 16), y: q.y, z: q.z - Math.cos(best) * Math.min(bd - 1, 16) }, i < 3 ? i * 0.7 - 0.7 : 60, 0)); });
    await run(2); await use('rcxd'); await run(3);
    let s = await E(() => { const c = window.__ctx; return { on: c.rcxd.driving, tile: document.querySelector('[data-id=rcxd] .v').textContent, stock: c.streaks.stock.rcxd, hud: getComputedStyle(document.querySelector('.nv-rc')).display }; });
    ok(s.on && s.stock === 0 && s.hud === 'flex', 'rcxd: launched and driven', s);
    const from = await E(() => { const c = window.__ctx; return { me: c.player.position.toArray(), yaw: c.player.yaw, mag: c.weapon.mag }; });
    await p.keyboard.down('w'); await run(24); await shot('rcxd'); 
    s = await E(() => { const c = window.__ctx, a = c.rcxd.car; return a && { speed: a.moveSpeed, far: a.position.distanceTo(c.player.position), me: c.player.position.toArray(), cam: c.camera.position.distanceTo(a.position), y: a.position.y }; });
    ok(s && s.speed > 8 && s.far > 5 && s.cam < 3, 'rcxd: runs, the camera follows', s); ok(s && Math.hypot(s.me[0] - from.me[0], s.me[2] - from.me[2]) < 0.05, 'rcxd: the soldier stays where he was');
    await E(() => { window.__ctx.input.mouseDX = 300; }); await run(4); s = await E(() => window.__ctx.player.yaw); ok(s === from.yaw, 'rcxd: the mouse turns the car, not the soldier'); await E(() => { window.__ctx.input.mouseDX = -300; }); await run(2);
    await p.keyboard.press('Space'); await run(5); s = await E(() => window.__ctx.rcxd.car?.position.y - window.Q.y); ok(s > 0.3, 'rcxd: jumps', s);
    await E(() => { const c = window.__ctx, a = window.foes()[0]; c.rcxd.car.position.set(a.position.x + 1, a.position.y + 0.1, a.position.z + 1); c.rcxd.car.velocity.set(0, 0, 0); }); await run(3);
    await p.keyboard.up('w'); await E(() => { const i = window.__ctx.input; i.firePressed = i.fireDown = true; }); await run(4);
    s = await E(() => { const c = window.__ctx; return { on: c.rcxd.driving, k: window.kills.rcxd, mag: c.weapon.mag, count: c.streaks.count, frozen: c.player.frozen, cam: c.camera.position.distanceTo(c.player.position) }; });
    ok(!s.on && s.k >= 2 && s.mag === from.mag && !s.frozen && s.cam < 2.2, 'rcxd: click sets it off, kills, the weapon does not fire, back to the soldier', s); ok(s.count === 0, 'rcxd: its kills do not feed the streak');
    await E(() => { window.__ctx.input.fireDown = false; }); await run(3);
    // an enemy car: found by the aim of the player, one bullet
    await E(() => { const c = window.__ctx, a = window.foes().find(x => x.alive), q = window.Q; window.put(a, q, 0, 0); window.put(c.player, q, 0, 6); c.streaks.give(a, 'rcxd'); window.seen.length = 0; });
    s = await E(() => { const c = window.__ctx, a = window.foes().find(x => c.streaks.of(x).stock.rcxd); const r = c.rcxd.launch(a), car = c.rcxd.list.find(x => x.alive); const o = c.player.getEyePosition(), d = car.position.clone(); d.y += 0.18; d.sub(o).normalize(); const h = c.bots.raycast(o, d, 100); const hit = h?.actor === car; const dead = c.combat.applyDamage(car, 25, c.player, {}); return { r, hit, dead, alive: car.alive, against: c.targets.list.length }; });
    ok(s.r && s.hit && s.dead && !s.alive, 'rcxd: an enemy one is hit by bullets and destroyed', s);
    // bot car reaches the player by itself
    await start(); s = await E(() => { const c = window.__ctx, q = window.street(35); window.put(c.player, q); const a = window.foes()[0], near = c.bots.nav.randomPointNear(q.x, q.z, 22, Math.random, 1, 40); window.foes().forEach(f => window.put(f, { x: near.x, y: c.world.nav.floorAt(near.x, near.z), z: near.z })); c.streaks.give(a, 'rcxd'); c.rcxd.launch(a); const car = c.rcxd.list.find(x => x.alive); const d0 = car.position.distanceTo(c.player.position); let t = 0; while (car.alive && t < 24) { window.run(3); t += 0.1; } return { d0, t, hp: c.player.health, alive: c.player.alive, d: car.position.distanceTo(c.player.position) }; });
    ok(s.hp < 100 || !s.alive, 'rcxd: the car of a bot finds its way to the player', s);
  }
  if (parts.includes('vest')) {
    await start('vest'); await use('vest'); await run(2);
    let s = await E(() => { const c = window.__ctx; const a = window.foes()[0]; const s0 = c.player.shield; c.combat.applyDamage(c.player, 60, a, {}); const one = [c.player.shield, c.player.health]; c.combat.applyDamage(c.player, 60, a, {}); return { s0, one, two: [c.player.shield, c.player.health] }; });
    ok(s.s0 === 100 && s.one[0] === 40 && s.one[1] === 100 && s.two[0] === 0 && s.two[1] === 80, 'vest: worn out before the health', s);
    await E(() => { const c = window.__ctx; c.streaks.give(c.player, 'vest'); c.player.health = 64; }); await use('vest'); await E(() => { const c = window.__ctx; c.combat.applyDamage(c.player, 30, null, {}); }); await run(2); await shot('veste');
    s = await E(() => { const c = window.__ctx; c.combat.applyDamage(c.player, 999, window.foes()[0], {}); return [c.player.alive, c.player.shield]; }); ok(!s[0] && s[1] === 0, 'vest: gone with the death', s);
  }
  if (parts.includes('lightning')) {
    await start('lightning');
    await E(() => { const c = window.__ctx, F = window.foes(); window.Qs = [0, 1, 2].map(() => window.street(40)); window.Qs.forEach((q, i) => { window.put(F[i * 2], q, 0.5, 0); window.put(F[i * 2 + 1], q, -1, 1); }); const q = window.street(20); window.put(c.player, q); });
    await run(1); await use('lightning'); await run(2);
    let s = await E(() => { const c = window.__ctx; return { aim: c.strike.aimingId, map: document.querySelector('.nv-bigmap').classList.contains('on'), txt: document.querySelector('.nv-bigmap').textContent }; }); ok(s.aim === 'lightning' && s.map && /cible 1 sur 3/.test(s.txt), 'lightning: the map opens', s.txt);
    for (let i = 0; i < 3; i++) { await E(i => { const c = window.__ctx; Object.assign(c.strike.cursor, { x: window.Qs[i].x, z: window.Qs[i].z }); }, i); if (i === 2) await shot('foudroiement_carte'); await E(() => { const n = window.__ctx.input; n.firePressed = n.fireDown = true; }); await run(1); await E(() => { window.__ctx.input.fireDown = false; }); await run(2); }
    s = await E(() => { const c = window.__ctx; return { on: c.lightning.active, aim: c.strike.aiming, zones: c.strike.zones.length, stock: c.streaks.stock.lightning, strike: c.strike.active }; }); ok(s.on && !s.aim && s.zones === 3 && !s.stock && !s.strike, 'lightning: called after three targets', s);
    await E(() => { const c = window.__ctx, q = window.Qs[0]; let best = null; for (let k = 0; k < 90; k++) { const a = k / 90 * 6.283, r = 16 + (k % 3) * 5, v = new c.THREE.Vector3(q.x + Math.cos(a) * r, 1.7, q.z + Math.sin(a) * r); if (c.bots.nav.isWalkable(v.x, v.z) && c.physics.lineOfSight(v, new c.THREE.Vector3(q.x, 1, q.z))) best = v; } if (best) { window.put(c.player, { x: best.x, y: 0, z: best.z }); c.player.yaw = Math.atan2(best.x - q.x, best.z - q.z); c.player.pitch = 0.45; } });
    await run(82); await shot('foudroiement_avion'); await E(() => { window.__ctx.player.pitch = 0.05; }); await run(8); await shot('foudroiement_bombes'); await run(60);
    s = await E(() => ({ k: window.kills.lightning, jets: window.seen.filter(x => x.e === 'strike:jet').length, imp: window.seen.filter(x => x.e === 'strike:impact').length, on: window.__ctx.lightning.active, vis: window.__ctx.scene.children.filter(o => o.name === 'streak_jet' && o.visible).length })); ok(s.k >= 4 && s.jets === 3 && s.imp === 9 && !s.on, 'lightning: three jets, nine bombs', s);
    await run(90); ok(await E(() => window.__ctx.scene.children.filter(o => o.name === 'streak_jet' && o.visible).length === 0), 'lightning: jets gone');
  }
  if (parts.includes('heli')) {
    await start('heli');
    await E(() => { const c = window.__ctx, F = window.foes(); F.forEach(f => window.put(f, window.street(38))); window.put(c.player, window.street(25)); });
    await use('heli'); await run(30 * 6); const aim = () => E(() => { const c = window.__ctx, h = c.heli.unit, P = c.player; let q = null; for (let k = 0; k < 400 && !q; k++) { const s = window.street(45), e = new c.THREE.Vector3(s.x, s.y + 1.7, s.z); if (e.distanceTo(h.position) < 48 && c.physics.lineOfSight(e, h.position)) q = s; } if (q) window.put(P, q); const e = P.getEyePosition(), d = h.position.clone().sub(e); P.yaw = Math.atan2(-d.x, -d.z); P.pitch = Math.atan2(d.y + 0.4, Math.hypot(d.x, d.z)); P.recoilPitch = P.recoilYaw = 0; return d.length(); });
    let s = await E(() => { const c = window.__ctx; return { on: c.heli.active, y: c.heli.unit.position.y, left: c.heli.timeLeft }; }); ok(s.on && s.y > 15, 'heli: in the air', s);
    ok(await aim() < 60, 'heli: seen from a street'); await shot('helico');
    const v0 = await E(() => { const c = window.__ctx, h = c.heli.unit, o = c.player.getEyePosition(), d = h.position.clone(); d.y += 0.3; d.sub(o).normalize(); const r = c.bots.raycast(o, d, 200); return { hit: r?.actor === h, d: r?.distance }; }); ok(!v0.hit, 'heli: the bullets of its own side go through', v0);
    await run(30 * 20); s = await E(() => ({ k: window.kills.heli, fire: window.seen.filter(x => x.e === 'heli:fire').length, y: window.__ctx.heli.unit.position.y, clear: !window.__ctx.physics.raycast(window.__ctx.heli.unit.position.clone(), new window.__ctx.THREE.Vector3(0, -1, 0), 4) })); ok(s.fire > 20 && s.k >= 1 && s.clear, 'heli: fires and kills standing enemies', s);
    await run(30 * 26); ok(await E(() => !window.__ctx.heli.flying), 'heli: gone at the end'); 
    // enemy one, shot down by the player with his rifle
    await start(); await E(() => { const c = window.__ctx, a = window.foes()[0]; c.streaks.give(a, 'heli'); c.heli.launch(a); }); await run(30 * 5);
    await aim(); s = await E(() => { const c = window.__ctx, h = c.heli.unit, o = c.player.getEyePosition(), d = h.position.clone(); d.y += 0.3; d.sub(o).normalize(); return c.bots.raycast(o, d, 200)?.actor === h; }); ok(s, 'heli: an enemy one is hit by the bullets of the player');
    s = await E(() => { const c = window.__ctx, h = c.heli.unit; let n = 0; while (h.alive && n < 500) { c.combat.applyDamage(h, 30, c.player, {}); n++; } return { n, xp: 0 }; }); ok(s.n > 20 && s.n < 80, 'heli: bullets of 30 points to shoot it down', s); await aim(); await run(22); await shot('helico_abattu'); await run(150); s = await E(() => ({ fly: window.__ctx.heli.flying, down: window.seen.filter(x => x.e === 'target:down').length, boom: window.seen.filter(x => x.e === 'strike:impact').length, vis: window.__ctx.scene.getObjectByName('streak_heli').visible })); ok(!s.fly && s.down === 1 && s.boom === 1 && !s.vis, 'heli: falls and burns', s);
  }
  if (parts.includes('pack')) {
    await start(); let t = Date.now(); await E(() => { const c = window.__ctx; c.player && (c.weapon.loadout.active.streaks = ['drone', 'supply', 'pack']); c.streaks.of(c.player).run = 4; c.combat.applyDamage(window.foes()[0], 999, c.player, {}); }); await E(() => window.__ctx.pack.warm()); ok(await E(() => window.__ctx.pack.loaded), 'pack: models fetched before the reward is earned', { ms: Date.now() - t });
    await E(() => { const c = window.__ctx, q = window.street(25); window.put(c.player, q); const n = c.bots.nav; window.foes().forEach(f => { const r = n.randomPointNear(q.x, q.z, 24, Math.random, 1, 30); window.put(f, { x: r.x, y: c.world.nav.floorAt(r.x, r.z), z: r.z }); }); c.streaks.of(c.player).run = 9; c.combat.applyDamage(window.foes()[0], 999, c.player, {}); }); await run(1);
    let s = await E(() => ({ st: window.__ctx.streaks.stock.pack, tile: document.querySelector('[data-id=pack]').className })); ok(s.st === 1 && /ready/.test(s.tile), 'pack: earned at 10', s);
    await use('pack'); await run(30); await E(() => { const c = window.__ctx, z = c.pack.zombies[0].position, P = c.player; P.yaw = Math.atan2(P.position.x - z.x, P.position.z - z.z); P.pitch = -0.1; }); await run(25); await shot('meute');
    s = await E(() => { const c = window.__ctx, z = c.pack.zombies.filter(x => x.alive), o = c.player.getEyePosition(), d = z[0].position.clone(); d.y += 1; d.sub(o).normalize(); const h = c.bots.raycast(o, d, 100); return { n: z.length, own: h?.actor?.isZombie || false, against: c.targets.against(window.foes()[0]).length, mine: c.targets.against(c.player).length, marks: c.targets.marks.length }; }); ok(s.n === 10 && !s.own && s.against === 10 && s.mine === 0 && s.marks === 10, 'pack: ten zombies, bullets of their side go through', s);
    await run(30 * 20); s = await E(() => ({ k: window.kills.pack, bites: window.seen.filter(x => x.e === 'pack:bite').length, foes: window.foes().length, n: window.__ctx.pack.zombies.length, count: window.__ctx.streaks.count })); ok(s.k >= 2, 'pack: finds and kills enemies', s);
    s = await E(() => { const c = window.__ctx, z = c.pack.zombies.find(x => x.alive); if (!z) return null; const r = c.combat.applyDamage(z, 500, window.foes()[0] || c.bots.list.find(b => b.team !== c.player.team), {}); return { r, alive: z.alive }; }); ok(s && s.r && !s.alive, 'pack: a zombie can be shot down', s);
    await run(30 * 26); s = await E(() => ({ own: !!window.__ctx.pack.owner, n: window.__ctx.pack.zombies.length })); ok(!s.own && !s.n, 'pack: over after its time', s);
  }
  if (parts.includes('classes')) {
    let s = await E(() => { const c = window.__ctx; c.hud.showMenu('main'); document.querySelector('[data-page="arms"][data-act="goto"]')?.click(); document.querySelector('.nv-cslots [data-slot="streaks"]').click(); return { n: document.querySelectorAll('.nv-slot .nv-cards [data-w]').length, on: [...document.querySelectorAll('.nv-slot .nv-cards .on')].map(b => b.dataset.w), txt: document.querySelector('.nv-cslots [data-slot="streaks"]').textContent }; }); ok(s.n === 8 && s.on.join() === 'drone,supply,strike', 'classes: eight rewards, three chosen, no nuke in the list', s);
    await E(() => document.querySelector('.nv-slot .nv-cards [data-w="heli"]').click()); s = await E(() => ({ on: [...document.querySelectorAll('.nv-slot .nv-cards .on')].map(b => b.dataset.w), saved: JSON.parse(localStorage.getItem('nova.classes')).list[0].streaks })); ok(s.on.join() === 'supply,strike,heli' && s.saved.length === 3, 'classes: a new one replaces the oldest', s);
    // a click takes a chosen one off, down to none; kept as it is in the save
    const click = ids => E(ids => { for (const id of ids) document.querySelector(`.nv-slot .nv-cards [data-w="${id}"]`).click(); return { on: [...document.querySelectorAll('.nv-slot .nv-cards .on')].map(b => b.dataset.w), saved: JSON.parse(localStorage.getItem('nova.classes')).list[0].streaks, txt: document.querySelector('.nv-cslots [data-slot="streaks"] b').textContent }; }, ids);
    s = await click(['strike']); ok(s.on.join() === 'supply,heli' && s.saved.join() === 'supply,heli', 'classes: a click takes a chosen one off', s);
    s = await click(['supply', 'heli']); ok(!s.on.length && !s.saved.length, 'classes: none at all is allowed', s);
    s = await E(async () => { const m = await import('/src/game/streakInfo.js'); return [m.cleanPicks([]).length, m.cleanPicks(undefined, ['heli', 'vest', 'pack']).join(), m.cleanPicks(['x', 'drone', 'nuke', 'drone']).join()]; }); ok(s.join('|') === '0|heli,vest,pack|drone', 'classes: an empty choice stays empty, a missing one gives the default', s);
    s = await click(['supply', 'strike', 'heli']); ok(s.on.join() === 'supply,strike,heli', 'classes: chosen again', s);
    if (out) { await p.waitForTimeout(800); await p.screenshot({ path: `${out}/classes.jpg`, type: 'jpeg', quality: 88 }); }
    await start(); s = await E(() => { const c = window.__ctx; const F = window.foes(); for (let i = 0; i < 5; i++) c.combat.applyDamage(F[i], 999, c.player, {}); window.run(2); return { stock: { ...c.streaks.stock }, tiles: [...document.querySelectorAll('.nv-streaks .t')].filter(t => t.style.display !== 'none').map(t => t.dataset.id) }; }); ok(!s.stock.drone && s.stock.supply === 1 && !s.stock.rcxd && s.tiles.join() === 'supply,strike,heli,nuke', 'classes: only the chosen rewards are earned and shown', s);
  }
  console.log(fails ? `${fails} FAILED` : 'all passed', errs.length ? errs.slice(0, 6) : ''); await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
