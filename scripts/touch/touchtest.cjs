// Touch test: node scripts/touch/touchtest.cjs [play|menu|streaks|layout|back] [outdir]   (npx vite build && npx vite preview --port 4173, or GAME_URL=…)
// An emulated iPhone held sideways, real touch events with several fingers (CDP). Exit code 1 on failure.
const { chromium } = require('playwright');
const { page, open, go, vote, lobby } = require('../menu/enter.cjs');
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
  await p.goto(process.env.GAME_URL || 'http://localhost:4173/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && !__ctx.loading, null, { timeout: 400000 }); await wait(900);
  const W = await ev(() => innerWidth); ok('page 1100 px wide', W === 1100, `${W} x ${await ev(() => innerHeight)}`);
  const live = new Map(); // fingers on the screen, in page px
  const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...live].map(([id, q]) => ({ id, x: q[0], y: q[1] })) });
  const down = async (id, x, y) => { live.set(id, [x, y]); await send('touchStart'); }, move = async (id, x, y) => { live.set(id, [x, y]); await send('touchMove'); }, up = async id => { live.delete(id); await send(live.size ? 'touchMove' : 'touchEnd'); };
  const at = s => ev(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; }, s);
  const press = async (id, s) => { const q = await at(s); if (!q) { ok('visible: ' + s, false); return; } await down(id, ...q); };
  const tap = async s => { await press(9, s); await wait(60); await up(9); await wait(120); };
  const st = f => ev(f);
  const tapPlay = async () => { await ev(() => document.querySelector('.nv-lobby .nv-play').scrollIntoView({ block: 'nearest' })); await tap('.nv-lobby .nv-play'); };

  await shot('1_accueil');
  ok('phone settings', await st(() => __ctx.world.quality === 'low'));
  ok('large textures reduced', await st(() => { let m = 0; __ctx.scene.traverse(o => { for (const x of [].concat(o.material || [])) for (const key in x) if (x[key]?.isCompressedTexture) m = Math.max(m, x[key].mipmaps[0].width); }); return m > 0 && m <= 512; }));
  const done = async () => { await b.close(); console.log(bad ? `${bad} failure(s)` : 'all good'); process.exit(bad ? 1 : 0); };
  if (part === 'menu') { // pages of the menu, phone upright, match between bots
    for (const g of ['arms', 'career', 'opts']) { await page(p, g); await wait(500); ok('page ' + g, await ev(g => document.querySelector('.nv-menu').dataset.page === g, g)); await shot('14_' + g); }
    await open(p, 'tdm'); await go(p, 'rules'); await ev(() => document.querySelector('[data-set=watch]').scrollIntoView()); await wait(500); await tap('[data-set=watch] [data-v="1"]'); await ev(() => document.querySelector('.nv-page.on .nv-bk').click()); await vote(p); await wait(500); await tapPlay(); await p.waitForFunction(() => __ctx.game.phase === 'freeze' && __ctx.spectator.on, null, { timeout: 60000 }); await ev(() => { __ctx.game.phaseTimeLeft = 0.01; }); await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 }); await frames(4); await shot('15_regarder');
    const who = () => st(() => __ctx.spectator.target?.name), w0 = await who(); await tap('[data-b=next]'); await frames(3); ok('next bot', (await who()) !== w0, `${w0} -> ${await who()}`);
    await tap('[data-b=fly]'); await frames(3); ok('free camera', await st(() => __ctx.spectator.free)); const c0 = await st(() => __ctx.camera.position.toArray()); await down(1, 170, 300); await move(1, 170, 240); await frames(8); await up(1);
    ok('the stick flies it', await ev(c => Math.hypot(...__ctx.camera.position.toArray().map((v, i) => v - c[i])) > 0.5, c0)); await shot('16_camera_libre');
    await p.setViewportSize({ width: 390, height: 700 }); await wait(1200); ok('upright: paused, asked to turn the phone', await st(() => __ctx.paused && getComputedStyle(document.querySelector('.nv-turn')).display === 'flex' && getComputedStyle(document.querySelector('.nv-turn')).visibility === 'visible')); await shot('13_vertical');
    await p.setViewportSize({ width: 844, height: 342 }); await wait(800);
    await done();
  }
  if (part === 'layout') { // Réglages > Tactile: move, resize, fade, undo, kept after a reload, used in game
    const box = s => ev(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; }, s), css = (s, k) => ev(([s, k]) => getComputedStyle(document.querySelector(s))[k], [s, k]);
    const slide = (s, v) => ev(([s, v]) => { const i = document.querySelector(s); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, [s, v]);
    const drag = async (s, dx, dy) => { const q = await box(s); await down(1, q.x, q.y); await move(1, q.x + dx / 2, q.y + dy / 2); await move(1, q.x + dx, q.y + dy); await up(1); return q; };
    const openEd = async () => { await page(p, 'opts'); await wait(300); await tap('.nv-tabs [data-tab=touch]'); await wait(400); await shot('20_reglage_tactile'); await tap('.nv-tlay'); await wait(300); };
    await openEd(); ok('editor open', await st(() => __ctx.touch.layout.editing)); await shot('21_disposition');
    const f0 = await drag('#nv-touch .fire', -120, -60), f1 = await box('#nv-touch .fire'); ok('fire moved with the finger', Math.abs(f1.x - f0.x + 120) < 2 && Math.abs(f1.y - f0.y + 60) < 2, `${f1.x - f0.x} ${f1.y - f0.y}`);
    await slide('#nv-tedit input.s', 150); await slide('#nv-tedit input.o', 40); ok('larger', Math.abs((await box('#nv-touch .fire')).w - 162) < 1); ok('see-through', await css('#nv-touch .fire', 'opacity') === '0.4'); await shot('22_tir_choisi');
    const j0 = await drag('#nv-touch .jump', 900, 900), j1 = await box('#nv-touch .jump'), H = await st(() => innerHeight); ok('never leaves the screen', j1.x + j1.w / 2 <= 1100 && j1.y + j1.w / 2 <= H, JSON.stringify(j1));
    await tap('#nv-tedit [data-act=reset]'); ok('one control back to its place', Math.abs((await box('#nv-touch .jump')).x - j0.x) < 1);
    await drag('#nv-touch .stick .ring', 60, -40); await drag('#nv-tedit .g-map', 0, 90); await drag('#nv-touch .aim', 0, -170); const s1 = await box('#nv-touch .stick .ring'), a1 = await box('#nv-touch .aim');
    ok('the panel makes room', await ev(() => { const a = document.querySelector('#nv-tedit .bar').getBoundingClientRect(), b = document.querySelector('#nv-tedit .frame').getBoundingClientRect(); return a.right < b.left || a.bottom < b.top || a.top > b.bottom; }));
    await tap('#nv-tedit [data-act=done]'); ok('closed, back on the page', await st(() => !__ctx.touch.layout.editing && document.querySelector('.nv-menu').dataset.page === 'opts'));
    await tap('[data-set=stickMode] [data-v="1"]');
    await p.reload({ waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx && !__ctx.loading, null, { timeout: 200000 }); await wait(900);
    await lobby(p, 'sd'); await wait(500); await tapPlay(); await frames(3); await st(() => { __ctx.bots.list.forEach(b => { b.update = () => {}; }); setInterval(() => { __ctx.player.health = 100; }, 50); }); await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 }); await frames(3);
    const f2 = await box('#nv-touch .fire'), s2 = await box('#nv-touch .stick .ring'); ok('kept in game after a reload', Math.abs(f2.w - 162) < 1 && Math.abs(f2.x - f1.x) < 2 && Math.abs(s2.x - s1.x) < 2 && Math.abs(s2.y - s1.y) < 2); await shot('23_en_jeu');
    ok('the map too', (await box('.nv-mm')).y > 150); await down(1, 420, 380); await move(1, 420, 330); await frames(2); ok('fixed stick: not taken from elsewhere', await st(() => !__ctx.input.stick)); await up(1);
    await down(1, s2.x, s2.y); await move(1, s2.x, s2.y - 60); await frames(3); ok('fixed stick walks', await st(() => __ctx.input.forward > 0.8)); await up(1);
    await press(2, '[data-b=fire]'); await frames(2); ok('fire at its new place', await st(() => __ctx.input.fireDown)); await up(2);
    await p.setViewportSize({ width: 844, height: 380 }); await wait(500); const a2 = await box('#nv-touch .aim'); ok('taller screen: a button moved to the top stays at the top', Math.abs(a2.y - a1.y) < 2, `${a1.y} ${a2.y}`); await p.setViewportSize({ width: 844, height: 342 }); await wait(300);
    await tap('[data-b=pause]'); await wait(900); await tap('.nv-acts [data-to=gfx]'); await wait(400); await tap('.nv-tabs [data-tab=touch]'); await wait(300); await tap('.nv-tlay'); await wait(300); await shot('24_en_pause'); await tap('#nv-tedit [data-act=reset]'); ok('all by default', Math.abs((await box('#nv-touch .fire')).x - f0.x) < 1);
    await tap('#nv-tedit [data-act=undo]'); ok('undone', Math.abs((await box('#nv-touch .fire')).x - f1.x) < 2); await done();
  }
  if (part === 'back') { // back in the app: iOS gives the size of the other orientation, then the right one without any event
    const view = () => st(() => { const r = __ctx.renderer.domElement.getBoundingClientRect(), d = __ctx.renderer.getSize(new __THREE.Vector2()); return { box: [r.width, r.height], drawn: [d.x, d.y], aspect: __ctx.camera.aspect, W: innerWidth, H: innerHeight }; });
    const good = v => v.box[0] === v.W && v.box[1] === v.H && v.drawn[0] === v.W && v.drawn[1] === v.H && Math.abs(v.aspect - v.W / v.H) < 1e-3;
    await lobby(p, 'sd'); await wait(500); await tapPlay(); await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 }); await frames(3); await shot('30_avant');
    await st(() => { window.__size = ['innerWidth', 'innerHeight'].map(k => [k, Object.getOwnPropertyDescriptor(window, k)]); Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => 2384 }); Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => 1100 }); dispatchEvent(new Event('resize')); __ctx.world.setQuality(__ctx.world.quality); });
    await frames(3); await st(() => { for (const [k, d] of __size) Object.defineProperty(window, k, d); }); await frames(3); const v = await view(); ok('wrong size announced: the view still fills the screen', good(v), JSON.stringify(v)); await shot('31_retour');
    await p.setViewportSize({ width: 390, height: 700 }); await wait(800); await p.setViewportSize({ width: 844, height: 380 }); await wait(500); await frames(3); const v2 = await view(); ok('turned and back', good(v2), JSON.stringify(v2)); await done();
  }
  if (part === 'streaks') { // the ones driven or aimed: RC-XD, lightning; the vest over the health
    await st(() => __ctx.weapon.loadout.edit(0, { streaks: ['rcxd', 'vest', 'lightning'] })); await page(p, 'arms'); await wait(400); await tap('.nv-cslots [data-slot=streaks]'); await wait(500); await shot('17_series'); 
    await lobby(p, 'sd'); await wait(500); await tapPlay(); await st(() => { __ctx.bots.list.forEach(b => { b.update = () => {}; }); setInterval(() => { __ctx.player.health = 100; }, 50); });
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
  await lobby(p, 'sd'); await wait(500); await tapPlay(); await frames(4);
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
  await tap('[data-b=reload]'); await frames(2); ok('reload', await st(() => __ctx.weapon.reloading)); await p.waitForFunction(() => !__ctx.weapon.reloading, null, { timeout: 90000 });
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
