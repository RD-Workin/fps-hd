// Touch test: node scripts/touch/touchtest.cjs [play|menu|streaks] [outdir]   (npx vite build && npx vite preview --port 4173, or GAME_URL=…)
// An emulated iPhone held sideways, real touch events with several fingers (CDP). Exit code 1 on failure.
const { chromium } = require('playwright');
(async () => {
  const [part = 'play', out = '/tmp/touch'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 844, height: 342 }, screen: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  const p = await c.newPage(), cdp = await c.newCDPSession(p); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v, info = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, info); };
  const ev = (f, a) => p.evaluate(f, a), wait = ms => p.waitForTimeout(ms), shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 30000 });
  // game frames, not milliseconds: software rendering is slow
  const frames = n => ev(n => new Promise(r => { const g = () => (n-- > 0 ? requestAnimationFrame(g) : r()); g(); }), n);
  await p.addInitScript(() => localStorage.getItem('nova.hud') || localStorage.setItem('nova.hud', '{"rscale":50}')); // software rendering: half the resolution
  await p.addInitScript(() => localStorage.getItem('nova.profiles') || localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur', xp: 1e6 }] })));
  await p.goto(process.env.GAME_URL || 'http://localhost:4173/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && !__ctx.loading, null, { timeout: 400000 }); await wait(900);
  const W = await ev(() => innerWidth); ok('page 1100 px wide', W === 1100, `${W} x ${await ev(() => innerHeight)}`);
  const live = new Map(); // fingers on the screen, in page px
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...live].map(([id, q]) => ({ id, x: q[0], y: q[1] })) });
  const down = async (id, x, y) => { live.set(id, [x, y]); await send('touchStart'); }, move = async (id, x, y) => { live.set(id, [x, y]); await send('touchMove'); }, up = async id => { live.delete(id); await send(live.size ? 'touchMove' : 'touchEnd'); };
  const at = s => ev(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, s);
  const press = async (id, s) => { const q = await at(s); if (!q) { ok('visible: ' + s, false); return; } await down(id, ...q); };
  const tap = async s => { await press(9, s); await wait(60); await up(9); };
  const st = f => ev(f);

  await shot('1_accueil');
  ok('phone settings', await st(() => __ctx.world.quality === 'low'));
  ok('large textures reduced', await st(() => { let m = 0; __ctx.scene.traverse(o => { for (const x of [].concat(o.material || [])) for (const key in x) if (x[key]?.isCompressedTexture) m = Math.max(m, x[key].mipmaps[0].width); }); return m > 0 && m <= 512; }));
  const done = async () => { await b.close(); console.log(bad ? `${bad} failure(s)` : 'all good'); process.exit(bad ? 1 : 0); };
  if (part === 'menu') { // pages of the menu, phone upright, match between bots
    for (const g of ['arms', 'career', 'opts', 'home']) { await tap(`.nv-nav [data-page=${g}]`); await wait(500); ok('page ' + g, await ev(g => document.querySelector('.nv-menu').dataset.page === g, g)); await shot('14_' + g); }
    await ev(() => document.querySelector('.nv-watch').scrollIntoView()); await tap('.nv-watch'); await p.waitForFunction(() => __ctx.game.phase === 'live' && __ctx.spectator.on, null, { timeout: 60000 }); await frames(4); await shot('15_regarder');
    const who = () => st(() => __ctx.spectator.target?.name), w0 = await who(); await tap('[data-b=next]'); await frames(3); ok('next bot', (await who()) !== w0, `${w0} -> ${await who()}`);
    await tap('[data-b=fly]'); await frames(3); ok('free camera', await st(() => __ctx.spectator.free)); const c0 = await st(() => __ctx.camera.position.toArray()); await down(1, 170, 300); await move(1, 170, 240); await frames(8); await up(1);
    ok('the stick flies it', await ev(c => Math.hypot(...__ctx.camera.position.toArray().map((v, i) => v - c[i])) > 0.5, c0)); await shot('16_camera_libre');
    await p.setViewportSize({ width: 390, height: 700 }); await wait(1200); ok('upright: paused, asked to turn the phone', await st(() => __ctx.paused && getComputedStyle(document.querySelector('.nv-turn')).display === 'flex' && getComputedStyle(document.querySelector('.nv-turn')).visibility === 'visible')); await shot('13_vertical');
    await p.setViewportSize({ width: 844, height: 342 }); await wait(800);
    await done();
  }
  if (part === 'streaks') { // the ones driven or aimed: RC-XD, lightning; the vest over the health
    await st(() => __ctx.weapon.loadout.edit(0, { streaks: ['rcxd', 'vest', 'lightning'] })); await tap('.nv-nav [data-page=arms]'); await wait(400); await tap('.nv-cslots [data-slot=streaks]'); await wait(500); await shot('17_series'); await tap('.nv-nav [data-page=home]'); await wait(400);
    await tap('.nv-play'); await st(() => { __ctx.bots.list.forEach(b => { b.update = () => {}; }); setInterval(() => { __ctx.player.health = 100; }, 50); });
    await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 });
    await st(() => { const s = __ctx.streaks.of(__ctx.player); for (const id of ['rcxd', 'vest', 'lightning']) s.stock[id] = 1; window.__booms = 0; __ctx.events.on('strike:impact', () => __booms++); }); await frames(3);
    await tap('.nv-streaks .t[data-id=vest]'); await frames(3); ok('vest from its tile', await st(() => __ctx.player.shield > 0));
    const mag = () => st(() => __ctx.weapon.mag), m0 = await mag(); await tap('.nv-streaks .t[data-id=rcxd]'); await frames(3); ok('driving the RC-XD', await st(() => __ctx.rcxd.driving)); ok('only its buttons', !(await at('#nv-touch [data-b=aim].on')) && !!(await at('#nv-touch [data-b=fire].on')));
    const car = () => st(() => __ctx.rcxd.car?.position.toArray()), c0 = await car(); await down(1, 170, 300); await move(1, 170, 240); await frames(6); const c1 = await car(); ok('the stick drives it', c1 && Math.hypot(c1[0] - c0[0], c1[2] - c0[2]) > 0.5); await shot('18_rcxd'); await up(1);
    await tap('[data-b=fire]'); await frames(3); ok('fire sets it off, the weapon stays silent', (await st(() => !__ctx.rcxd.driving && __booms === 1)) && (await mag()) === m0);
    await frames(3); await tap('.nv-streaks .t[data-id=lightning]'); await frames(3); ok('lightning map open', await st(() => __ctx.strike.aimingId === 'lightning'));
    for (let i = 1; i <= 3; i++) { await down(5, 500, 200); await move(5, 530, 200 + i * 5); await frames(2); await up(5); await tap('[data-b=fire]'); await frames(3); if (i === 2) { ok('two targets picked', await st(() => __ctx.strike.marks.length === 2)); await shot('19_foudroiement'); } }
    ok('lightning called', await st(() => !__ctx.strike.aiming && __ctx.lightning.active)); await done();
  }
  await tap('.nv-play'); await frames(4);
  ok('JOUER starts touch play', await st(() => __ctx.input.touchLocked && __ctx.game.started && !__ctx.paused));
  await wait(1500); await shot('2_debut');
  await tap('[data-b=cls]'); await wait(700); const t0 = await st(() => __ctx.time); await frames(3); ok('classes over the match, which goes on', await ev(t => document.querySelector('.nv-menu.on.live') && !__ctx.paused && __ctx.input.browsing && __ctx.time > t && document.querySelector('.nv-arms.on') != null, t0)); await shot('2_classes_en_jeu');
  await tap('.nv-ctabs [data-i="1"]'); await frames(2); ok('class chosen with a finger', await st(() => __ctx.weapon.loadout.index === 1)); await tap('.nv-ctabs [data-i="0"]'); await wait(500);
  await tap('.nv-live button'); await frames(2); ok('back in the game', await st(() => __ctx.input.touchLocked && !__ctx.input.browsing && !__ctx.paused && !document.querySelector('.nv-menu.on')));
  await st(() => { const g = __ctx.game; __ctx.bots.list.forEach(b => { b.update = () => {}; }); window.__god = setInterval(() => { __ctx.player.health = 100; }, 50); });
  await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 }); await frames(3);

  // stick
  const pos = () => st(() => ({ x: __ctx.player.position.x, z: __ctx.player.position.z, yaw: __ctx.player.yaw }));
  const a = await pos(); await down(1, 170, 300); await move(1, 170, 240); await frames(8); const m = await pos();
  const fwd = (m.x - a.x) * -Math.sin(a.yaw) + (m.z - a.z) * -Math.cos(a.yaw); ok('stick up walks forward', fwd > 0.3, fwd.toFixed(2) + ' m');
  await move(1, 170, 190); await frames(3); ok('stick further: sprint', await st(() => __ctx.input.sprint)); await shot('3_sprint');
  await move(1, 200, 300); await frames(2); ok('gentle tilt: walk to the right', await st(() => __ctx.input.walk && __ctx.input.right > 0.4 && !__ctx.input.forward && !__ctx.input.sprint));
  // second finger looks while the first one moves
  const y0 = (await pos()).yaw; await down(2, 600, 220); await move(2, 700, 220); await frames(3); const y1 = (await pos()).yaw;
  ok('second finger turns the view to the right', y1 < y0 - 0.3, (y0 - y1).toFixed(2) + ' rad'); ok('the stick is still held', await st(() => !!__ctx.input.stick)); await up(2);
  // fire + drag
  await st(() => { window.__shots = 0; __ctx.events.on('weapon:fire', () => __shots++); });
  await frames(25); await press(3, '[data-b=fire]'); await frames(14); const q = await at('[data-b=fire]'), y2 = (await pos()).yaw; await move(3, q[0] - 60, q[1]); await frames(3);
  ok('fire button shoots', await st(() => __shots > 1), await st(() => __shots)); ok('…and aims while held', (await pos()).yaw > y2 + 0.1); await shot('4_tir'); await up(3); await up(1); await frames(2);
  ok('fingers lifted: stopped', await st(() => !__ctx.input.fireDown && !__ctx.input.stick));
  // buttons
  await tap('[data-b=aim]'); await frames(12); ok('aim down sights', await st(() => __ctx.weapon.aiming)); await shot('5_visee'); await tap('[data-b=aim]'); await frames(2); ok('sights released', await st(() => !__ctx.input.aimDown));
  await tap('[data-b=crouch]'); await frames(8); ok('crouched', await st(() => __ctx.player.height < 1.5)); await tap('[data-b=jump]'); await frames(2); ok('jump, standing', await st(() => !__ctx.input.crouch && !__ctx.player.onGround));
  await tap('[data-b=reload]'); await frames(2); ok('reload', await st(() => __ctx.weapon.reloading)); await p.waitForFunction(() => !__ctx.weapon.reloading, null, { timeout: 30000 });
  await tap('[data-b=knife]'); await frames(2); ok('quick knife', await st(() => !!__ctx.weapon.knifing)); await p.waitForFunction(() => !__ctx.weapon.knifing, null, { timeout: 30000 });
  await tap('.nv-slots .s:nth-child(2)'); await frames(3); ok('pistol from its slot', await st(() => __ctx.weapon.current === __ctx.weapon.slots.secondary)); await tap('.nv-slots .s:nth-child(1)'); await wait(3000);
  const kit = () => st(() => JSON.stringify(__ctx.grenades.inventory(__ctx.player))), k0 = await kit();
  await press(4, '.gr-slot[data-k=frag]'); await wait(2500); ok('grenade in hand', await st(() => __ctx.grenades.busy)); await shot('6_grenade'); await up(4); await p.waitForFunction(() => !__ctx.grenades.busy, null, { timeout: 30000 }); ok('grenade thrown', (await kit()) !== k0, await kit());
  await st(() => { const s = __ctx.streaks.of(__ctx.player); s.stock.drone = s.stock.strike = 1; }); await frames(2); await tap('.nv-streaks .t[data-id=drone]'); await frames(3); ok('drone from its tile', await st(() => __ctx.drone.active));
  await tap('.nv-streaks .t[data-id=strike]'); await frames(3); ok('strike map open', await st(() => __ctx.strike.aiming)); await shot('7_frappe');
  const cur = () => st(() => __ctx.strike.cursor.x), x0 = await cur(); await down(5, 600, 200); await move(5, 640, 200); await frames(2); await up(5); ok('finger moves the target', (await cur()) > x0 + 1); await tap('[data-b=fire]'); await frames(3); ok('strike called', await st(() => __ctx.strike.active));
  await press(6, '.nv-top'); await frames(3); ok('scores while the score is held', await st(() => __ctx.input.scoreboard)); await shot('8_scores'); await up(6);
  // bomb: contextual button
  await st(() => { const g = __ctx.game, P = __ctx.player, s = __ctx.world.bombSites[0]; clearInterval(__god); P.position.copy(s.center); P.velocity.set(0, 0, 0); g.bomb.carrier && (g.bomb.carrier.hasBomb = false); g.bomb.carrier = P; g.bomb.state = 'carried'; P.hasBomb = true; }); await frames(4);
  if (await at('[data-b=use]')) { await press(7, '[data-b=use]'); await frames(6); ok('planting', await st(() => __ctx.game.useAction === 'plant')); await shot('9_bombe'); await up(7); } else ok('plant button shown', false, await st(() => __ctx.game.useLabel));
  // death, then a tap skips the killcam
  await st(() => __ctx.combat.applyDamage(__ctx.player, 500, __ctx.bots.list.find(b => b.team !== __ctx.player.team && b.alive), {})); await wait(9000);
  ok('dead: no combat button', !(await at('[data-b=jump]'))); await shot('10_mort');
  const kc = await st(() => !!__ctx.replay); await Promise.all([down(8, 560, 160), up(8)]); /* not one after the other: each waits for a slow frame, a long press */ await frames(3); if (kc) ok('a tap skips the killcam', await st(() => !__ctx.replay)); await p.waitForFunction(() => __ctx.player.spectating && !__ctx.replay, null, { timeout: 30000 }).catch(() => {}); await frames(3); await shot('11_spectateur'); ok('watching a teammate', await st(() => !!__ctx.player.spectating) && !!(await at('[data-b=next]')));
  // pause
  await tap('[data-b=pause]'); await wait(700); ok('pause', await st(() => __ctx.paused && !__ctx.input.locked)); ok('nothing pressed behind it', await st(() => !__ctx.audio.muted)); await shot('12_pause'); await tap('.nv-acts .go'); await frames(3); ok('resumed', await st(() => !__ctx.paused));
  await done();
})().catch(e => { console.error(e); process.exit(1); });
