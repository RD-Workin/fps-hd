// Spectator mode: every mode of the menu between bots only (roster, no « vous » on the screen, cameras, freeze, list, end of the
// match), career untouched, then back to playing. node scripts/game/spectest.cjs [outdir|-] [port|ruines|ville]
// (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const { open, go, vote, lobby, reload } = require('../menu/enter.cjs');
const out = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : '', carte = process.argv[3] || 'port';
const MODES = carte === 'port' ? ['sd', 'tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'zombie'] : ['sd', 'tdm', 'dom', 'esc', 'ffa', 'gun', 'inf'].filter(m => carte !== 'archipel' || m !== 'sd');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage(out ? { viewport: { width: 1600, height: 900 } } : { viewport: { width: 1280, height: 720 } }), errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (['warning', 'error'].includes(m.type()) && /\[hud\]|\[audio\]|\[killcam\]|TypeError/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(([q, map]) => {
    localStorage.setItem('nova.hud', JSON.stringify({ quality: q, rscale: q === 'low' ? 50 : 100, mode: 'tdm', map }));
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] }));
  }, [out ? 'high' : 'low', carte]);
  await p.goto(`http://localhost:5199/?carte=${carte}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const byHand = () => p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0;
    let lock = false; Object.defineProperty(c.input, 'mouseLocked', { get: () => lock, set() {}, configurable: true });
    c.input.requestLock = () => { lock = true; c.paused = false; c.hud.showMenu(null); }; c.input.exitLock = () => { lock = false; c.paused = true; c.events.emit('game:paused'); };
    window.step = (n, cb) => { // same order as main.js
      for (let i = 0; i < n; i++) {
        const dt = 1 / 30, still = c.spectator.on && c.spectator.frozen;
        if (!c.paused && !still) { c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.gear.update(dt); }
        c.spectator.update(dt); c.grenades.update(still ? 0 : dt); c.beacons.update(still ? 0 : dt); c.effects?.update?.(still ? 0 : dt); c.audio.update?.(dt); c.hud.update(dt); c.input.endFrame(); cb?.();
      }
    };
    window.key = code => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
    window.said = () => [...document.querySelectorAll('.nv-toast, .nv-banner.on, .nv-top, .nv-spect, .nv-zmarks, .nv-flags, .nv-sb.on, .nv-menu.on .nv-pause, .nv-menu.on .nv-end')].filter(e => e.checkVisibility()).map(e => e.innerText).join(' | ');
    window.bad = new Set(); window.scan = () => { for (const m of window.said().matchAll(/[^|]*\b(vous|votre|vos|notre|alli[ée]\w*)(?![\wé])[^|]*/gi)) if (!/Vous regardez/i.test(m[0])) window.bad.add(m[0].trim().slice(0, 120)); };
  });
  await byHand();
  const career = () => p.evaluate(() => { const c = window.__ctx.career.profile; return JSON.stringify([c.xp, c.recent, c.modes, c.daily, c.medals]); });
  const before = await career();
  await open(p, 'tdm'); await go(p, 'rules'); await p.evaluate(() => { document.querySelector('[data-set=watch] [data-v="1"]').click(); document.querySelector('.nv-page.on .nv-bk').click(); }); await vote(p, carte);
  ok(await p.evaluate(() => { document.querySelector('.nv-lobby .nv-play').click(); return window.__ctx.spectator.on && window.__ctx.game.started; }), 'the lobby starts a match between bots');

  for (const mode of MODES) {
    const s = await p.evaluate(async mode => {
      const c = window.__ctx, S = c.spectator, g = c.game, res = { kills: 0, seenPlayer: 0, nan: 0, acts: {}, orders: {} }, off = c.events;
      const onKill = () => res.kills++; off.on('actor:killed', onKill); window.bad.clear();
      g.setMode(mode); S.set(true); g.restart(); c.input.requestLock(); if (mode === 'zombie') await g.zombie.horde.ready;
      if (mode === 'zombie') c.game.zombie.timer = 0;
      res.mode = g.mode; res.bots = c.bots.list.length; res.same = c.actors.length === c.bots.list.length; let n = 0;
      const check = () => {
        n++; if (c.player.alive || c.actors.includes(c.player)) res.seenPlayer++; if (!Number.isFinite(c.camera.position.x + c.camera.rotation.x)) res.nan++;
        if (n % 15) return; window.scan(); if (g.phase === 'live') for (const b of c.bots.list) if (b.alive) res.acts[b.act] = (res.acts[b.act] || 0) + 1;
        const m = /Ordre\s+([^\n]+)/.exec(document.querySelector('.nv-spect .bot').innerText); if (m) res.orders[m[1]] = 1;
      };
      for (let k = 0; k < 10; k++) { window.step(mode === 'zombie' ? 360 : 150, check); /* the horde has a long way to come */ if (k === 3) window.key('KeyV'); if (k === 6) window.key('KeyV'); if (k === 7) window.key('KeyF'); if (k === 8) window.key('KeyF'); window.key('Digit2'); }
      res.phase = g.phase; res.bad = [...window.bad]; res.target = S.target?.name; res.want = { sd: 1, tdm: 1, dom: 1, esc: 1, ctf: 1 }[mode] ? g.allyCount + 1 + g.enemyCount : mode === 'zombie' ? g.zombie.allies + 1 : (g.settings.bots ?? g.settings.survivors) + 1;
      c.input.keys.add('Tab'); window.step(12, window.scan); c.input.keys.delete('Tab'); res.card = document.querySelector('.nv-spect .bot').innerText.replace(/\n+/g, ' / ');
      return res;
    }, mode);
    ok(s.mode === mode && s.bots === s.want && s.same && !s.seenPlayer && !s.nan, `${mode}: ${s.bots} bots, no player`, s);
    ok(s.kills > 0 && ['live', 'post', 'freeze', 'over'].includes(s.phase) && s.target, `${mode}: they fight (${s.kills} kills), one is followed`, s);
    ok(!s.bad.length, `${mode}: nothing on the screen talks to the player`, s.bad);
    console.log('     ', JSON.stringify(s.acts), Object.keys(s.orders).slice(0, 4).join(' · '), '\n     ', s.card);
    const e = await p.evaluate(() => {
      const c = window.__ctx, g = c.game; window.bad.clear();
      if (g.mode === 'zombie') { for (const b of c.bots.list) c.combat.applyDamage(b, 999, null, {}); } else { for (let i = 0; i < 40 && g.phase !== 'live'; i++) window.step(30); g.forceWin(c.bots.list.find(b => b.team === 'ATK') || c.bots.list[0], 'Test'); }
      for (let i = 0; i < 40 && !document.querySelector('.nv-menu.end.on'); i++) window.step(30, window.scan); window.scan();
      const t = document.querySelector('.nv-end').innerText.replace(/\n+/g, ' / '); return { ph: g.phase, t, bad: [...window.bad], menu: document.querySelector('.nv-menu').className };
    });
    ok(e.ph === 'over' && /end/.test(e.menu) && !e.bad.length, `${mode}: end screen`, e); console.log('     ', e.t);
  }

  const cam = await p.evaluate(() => {
    const c = window.__ctx, S = c.spectator, r = {}; c.game.setMode('tdm'); c.game.restart(); c.input.requestLock(); window.step(200);
    const V = c.camera.position; window.key('KeyF'); window.step(2); r.free = S.free; const a = V.clone(); c.input.keys.add('KeyW'); window.step(60); c.input.keys.delete('KeyW'); r.flown = +V.distanceTo(a).toFixed(1);
    c.input.keys.add('Space'); window.step(30); c.input.keys.delete('Space'); r.up = V.y > a.y; r.mapCentre = Math.hypot(c.player.position.x - V.x, c.player.position.z - V.z) < 0.01;
    const t = c.bots.list.find(b => b.alive && b !== S.target); V.set(t.position.x, t.position.y + 9, t.position.z + 6); // aim at somebody and click
    window.key('KeyP'); window.step(1); r.frozen = S.frozen; const time = c.time, at = c.bots.list.map(b => b.position.x).join();
    S.follow(t); S.fly(); const o = t.position.clone().setY(t.position.y + 1.1); V.copy(o).add({ x: 0, y: 5, z: 6 }); c.camera.lookAt(o); S.fly(); c.input.firePressed = true; window.step(1); r.picked = !S.free && S.target === t;
    window.step(30); r.still = c.time === time && at === c.bots.list.map(b => b.position.x).join(); window.key('KeyP'); window.step(30); r.goes = c.time > time;
    c.input.keys.add('KeyX'); window.step(1); r.fast = c.fastForward.active; c.input.keys.delete('KeyX'); window.step(1); r.fast = r.fast && !c.fastForward.active;
    window.key('KeyL'); window.step(5); r.list = S.list.open && document.querySelectorAll('.nv-spect .list .r').length; dispatchEvent(new WheelEvent('wheel', { deltaY: 100 })); const i = S.list.index; c.input.firePressed = true; window.step(1); r.chosen = S.target === c.bots.list[i] && !S.list.open;
    const alive = c.bots.list.find(b => b.alive); S.follow(alive); S.view = 'fps'; window.step(10); const eye = alive.getEyePosition(); r.eyes = +V.distanceTo(eye).toFixed(2); r.bodyHidden = !alive.model.root.visible; S.view = 'tps'; window.step(3); r.bodyBack = alive.model.root.visible; r.behind = +V.distanceTo(eye).toFixed(1);
    return r;
  });
  ok(cam.free && cam.flown > 10 && cam.up && cam.mapCentre, 'free camera flies, the minimap follows it', cam); ok(cam.frozen && cam.still && cam.goes, 'frozen: nothing moves, then goes on', cam);
  ok(cam.picked, 'click on a bot from the free camera follows him', cam); ok(cam.fast, 'fast forward while X is held', cam); ok(cam.list && cam.chosen, 'list of the bots', cam); ok(cam.eyes < 0.4 && cam.bodyHidden && cam.bodyBack && cam.behind > 0.3, 'through his eyes and from behind', cam);
  ok(await career() === before, 'career untouched', [before, await career()]);

  await reload(p, () => p.evaluate(() => { const c = window.__ctx; c.input.exitLock(); c.hud.showMenu('pause'); for (let i = 0; i < 2; i++) document.querySelector('.nv-pause [data-act=modes]').click(); })); await lobby(p, 'tdm', carte); await byHand();
  const back = await p.evaluate(() => {
    const c = window.__ctx; document.querySelector('.nv-lobby .nv-play').click(); window.step(200);
    return { on: c.spectator.on, alive: c.player.alive, first: c.actors[0] === c.player, n: c.actors.length, want: c.game.allyCount + 1 + c.game.enemyCount, cls: document.querySelector('.nv-hud').className, eye: c.camera.position.distanceTo(c.player.getEyePosition()) };
  });
  ok(!back.on && back.alive && back.first && back.n === back.want && !/is-spectate/.test(back.cls) && back.eye < 0.2, 'next lobby: back in the match', back);

  if (out) {
    const shot = async (name, f) => { await p.evaluate(f); await p.evaluate(() => { const c = window.__ctx; c.world.update(1 / 30); c.world.render(1 / 30); c.world.render(1 / 30); }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` }); };
    const fight = "const c = window.__ctx, S = c.spectator; for (let i = 0; i < 900; i++) { window.step(1); const b = c.bots.list.find(b => b.alive && b.act === 'fight' && b.target?.alive && c.time - b.lastShotTime < 0.2); if (b && i > 30) { S.follow(b); break; } }";
    await p.evaluate(() => { const c = window.__ctx; c.game.setMode('sd'); c.spectator.set(true); c.game.restart(); c.input.requestLock(); window.step(420); });
    await shot('1_suivi', `${fight} window.step(20);`);
    await shot('2_ses_yeux', `${fight} S.view = 'fps'; window.step(14);`);
    await shot('3_camera_libre', "const c = window.__ctx, S = c.spectator; S.view = 'tps'; const t = S.target.position; S.fly(); c.camera.position.set(t.x + 14, t.y + 13, t.z + 16); c.camera.lookAt(t.x, t.y, t.z); S.fly(); window.step(8);");
    await shot('4_liste', `S = window.__ctx.spectator; S.follow(S.actors.find(b => b.alive && b.act === 'go') || S.actors[0]); S.frozen = false; window.step(20); window.key('KeyL'); window.key('KeyP'); window.step(5);`);
    await p.evaluate(() => { const c = window.__ctx; window.key('KeyL'); window.key('KeyP'); c.input.exitLock(); c.hud.showMenu('main'); }); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/0_menu.png` });
  }
  console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 12).join('\n') : 'no console error'); console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
