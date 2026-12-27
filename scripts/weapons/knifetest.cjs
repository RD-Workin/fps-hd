// Quick knife (weapon/quickknife.js) with the real keys, in every mode: node scripts/weapons/knifetest.cjs [outdir|-] [modes, comma separated]
// (vite dev server on :5199). Pictures of the blow and of its replay in the final killcam if outdir.
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [out = '-', list = 'tdm,sd,comp,ctf,dom,ffa,gun,inf,zombie'] = process.argv.slice(2), pics = out !== '-'; if (pics) fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'medium', mode: 'tdm', map: 'port' })); localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); });
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = __ctx, DT = 1 / 60; window.requestAnimationFrame = () => 0; window.__lock = false; Object.defineProperty(c.input, 'locked', { get: () => window.__lock, configurable: true });
    window.V3 = (x, y, z) => new c.THREE.Vector3(x, y, z);
    // the bots stand still unless they are asked to play
    window.step = (n, { hud = true } = {}) => { for (let i = 0; i < n; i++) { c.paused = false; c.time += DT; c.player.update(DT); c.weapon.update(DT); c.game.update(DT); c.grenades.update(DT); c.beacons.update(DT); c.effects.update(DT); if (hud) c.hud.update(DT); c.input.endFrame(); } };
    window.key = (code, n = 1) => { dispatchEvent(new KeyboardEvent('keydown', { code })); step(n); dispatchEvent(new KeyboardEvent('keyup', { code })); };
    window.mouse = (button, down) => { const e = new MouseEvent(down ? 'mousedown' : 'mouseup', { button, cancelable: true }); dispatchEvent(e); return e.defaultPrevented; };
    window.ground = v => c.physics.raycast(V3(v.x, v.y + 1.5, v.z), V3(0, -1, 0), 4)?.point.y;
    window.open = L => { // the player in the open, L m of clear, flat ground ahead: returns the direction
      for (const s of [...c.world.spawns.ATK, ...c.world.spawns.DEF]) for (let k = 0; k < 32; k++) {
        const o = s.pos, a = k * Math.PI / 16, d = V3(-Math.sin(a), 0, -Math.cos(a)), r = V3(d.z, 0, -d.x), at = n => o.clone().addScaledVector(d, n), y = ground(o);
        if (y == null || [0.3, 0.9, 1.6].some(h => [-0.35, 0, 0.35].some(x => c.physics.raycast(at(0).addScaledVector(r, x).setY(y + h), d, L + 1))) || [0.25, 0.5, 0.75, 1].some(f => Math.abs((ground(at(L * f)) ?? 99) - y) > 0.06)) continue;
        c.player.position.set(o.x, y, o.z); c.player.velocity.set(0, 0, 0); c.player.yaw = a; c.player.pitch = -0.05; return d;
      }
      throw new Error('no open ground');
    };
    window.ahead = (f, m, d) => { for (const x of c.bots.list) if (x !== f && x.position.y > -40) x.position.y = -50; f.position.copy(c.player.position).addScaledVector(d, m); f.velocity.set(0, 0, 0); f.yaw = f.aimYaw = c.player.yaw + Math.PI; f.protectedUntil = 0; f.health = 100; f.model.pose(f.poseState(0.03)); };
    window.foe = () => c.bots.list.find(a => a.alive && (c.player.ffa || a.team !== c.player.team));
    window.begin = mode => { __lock = false; c.game.setMode(mode); c.game.restart(); c.hud.showMenu(null); __lock = true;
      for (let i = 0; i < 1500 && (c.game.phase !== 'live' || (mode === 'inf' && !c.game.first)); i++) step(1, { hud: false }); c.player.health = 100; c.player.protectedUntil = 0; step(45); };
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (!pics) return; await ev(() => __ctx.world.render(1 / 60)); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }); };
  let r;
  for (const mode of list.split(',')) {
    if (mode === 'zombie') {
      r = await ev(async () => { const c = __ctx; c.game.setMode('zombie'); await c.zombiesReady; begin('zombie'); const H = c.game.zombie.horde; for (let i = 0; i < 900 && !H.aliveCount; i++) step(1, { hud: false });
        const d = open(8), z = H.dots()[0] || H.spawn(0, { health: 220 }); z.health = 220; z.state = 'run'; const o = c.player.position.clone(); let how; const off = c.events.on('actor:killed', e => { if (e.victim === z) how = e.weapon; });
        const w = c.weapon.current; key('IntlBackslash'); for (let i = 0; i < 20 && z.alive; i++) { z.position.copy(o).addScaledVector(d, 1.2); step(1); } off?.(); return { mode: c.game.mode, alive: z.alive, how, same: w === c.weapon.current }; });
      ok('zombie: one blow, gun kept', r.mode === 'zombie' && !r.alive && r.how === 'knife' && r.same, r); continue;
    }
    r = await ev(mode => { const c = __ctx; begin(mode); const d = open(6), w = c.weapon, f = foe(); if (!f) return { none: true }; const gun = w.current, was = { mag: w.mag, res: w.reserve }, k0 = c.player.stats?.kills;
      ahead(f, 2.4, d); key('IntlBackslash'); step(70); const far = f.alive && f.health === 100;
      ahead(f, 1.3, d); let how; const off = c.events.on('actor:killed', e => { how = e.weapon; }); key('IntlBackslash'); let n = 1; while (f.alive && n < 40) { step(1); n++; } off?.();
      const r = { mode: c.game.mode, far, alive: f.alive, how, gun, now: w.current, ammo: w.mag === was.mag, kills: (c.player.stats?.kills ?? 0) - (k0 ?? 0), n, feed: !!document.querySelector('.nv-kf-e.me') }; return r; }, mode);
    ok(`${mode}: out of reach nothing, then one blow kills, ${mode === 'gun' ? 'next weapon' : 'gun kept'}`, r.mode === mode && r.far && !r.alive && r.how === 'knife' && (mode === 'gun' ? r.now !== r.gun : r.now === r.gun && r.ammo) && r.kills === 1 && r.feed, r);
    if (mode !== 'tdm') continue;
    if (pics) { await ev(() => { const d = open(6); step(70); ahead(foe(), 1.35, d); key('IntlBackslash'); step(7); __ctx.camera.updateMatrixWorld(); }); await shot('1_coup'); }
    r = await ev(() => { const c = __ctx, d = open(6), a = c.bots.list.find(x => x.alive && x.team === c.player.team); step(80); ahead(a, 1.2, d); key('IntlBackslash'); step(40); return a.health; }); ok('an ally is not hurt', r === 100, r);
    r = await ev(() => { const c = __ctx, w = c.weapon; step(80); w.equip(w.current); step(60); w.mag = 5; key('KeyR'); step(20); const a = w.reloading; key('IntlBackslash'); step(3); const b = w.reloading, m = w.mag; mouse(0, true); step(15); const held = w.mag === 5; step(40); mouse(0, false); return { a, b, m, held, fired: w.mag < 5 }; });
    ok('interrupts a reload, no shot during the blow, fires again after', r.a && !r.b && r.m === 5 && r.held && r.fired, r);
    r = await ev(() => { const c = __ctx, w = c.weapon; let n = 0; const off = c.events.on('weapon:melee', () => n++), at = []; step(80); key('Backquote'); at.push(n); step(80); const no = mouse(3, true) && mouse(3, false); step(1); at.push(n); step(80); for (let i = 0; i < 60; i++) key('IntlBackslash'); at.push(n); off?.(); return { at, no }; });
    ok('key above Tab, side button (no page back), once a second', r.at.join() === '1,2,3' && r.no, r);
    r = await ev(() => { const c = __ctx, w = c.weapon; step(80); key('IntlBackslash'); step(3); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); step(2); const a = c.grenades.busy; dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyV' })); dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); step(2); const cur = w.current; step(50); return { a, cur, after: w.current, sec: w.carried.secondary }; });
    ok('no grenade during the blow, weapon change kept for after', !r.a && r.cur !== r.sec && r.after === r.sec, r);
    r = await ev(() => { const c = __ctx, pad = { index: 0, id: 'Test', connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [pad]; const R3 = v => { pad.buttons[11] = { pressed: v, value: +v }; }, run = n => { for (let i = 0; i < n; i++) { c.gamepad.update(1 / 60); step(1); } };
      let n = 0; const off = c.events.on('weapon:melee', () => n++); step(80); run(2); R3(true); run(4); R3(false); run(2); const tap = n; run(80); R3(true); run(20); const held = c.grenades.busy, n2 = n; R3(false); run(60); off?.(); navigator.getGamepads = () => []; c.gamepad.update(1 / 60); return { tap, held, n2 }; });
    ok('gamepad: R3 tapped = knife, held = lethal item', r.tap === 1 && r.held && r.n2 === 1, r);
    // best action of the match: shot, then knife, played again with the gun in hand and the blow of the other one
    r = await ev(() => { const c = __ctx, K = c.hud.killcam; c.game.restart(); for (let i = 0; i < 900 && c.game.phase !== 'live'; i++) step(1); const d = open(6), kill = (v, w) => { v.protectedUntil = 0; c.combat.applyDamage(v, 999, c.player, { weapon: w, fromPos: c.player.getEyePosition(V3()) }); }; step(150);
      ahead(foe(), 5, d); step(2); mouse(0, true); step(2); mouse(0, false); let f = foe(); if (f) { kill(f, c.weapon.current); } step(60); f = foe(); ahead(f, 1.3, d); key('IntlBackslash'); step(12); const run = K.best?.kills.map(k => k.wid || k.weapon); step(60);
      const played = K.playBest?.(); return { run, dead: !f.alive, played, melee: K.best?.kills.at(-1).melee }; });
    ok('final killcam: the knife is the last kill', r.dead && r.melee, r); 
    r = await ev(() => { const c = __ctx, blade = () => c.camera.children.some(o => o.visible && o.children[0]?.name === 'knife'), gun = c.hud.killcam.best.clip.wids.get(c.player); let n = 0; while (!blade() && n++ < 900) c.hud.update(1 / 60); for (let i = 0; i < 8; i++) c.hud.update(1 / 60); return { n, blade: blade(), active: c.hud.killcam.active, gun }; });
    ok('the replay shows the blow, gun in the other hand', r.blade && r.active && r.gun && r.gun !== 'knife', r); await shot('2_action_de_la_partie');
  }
  console.log(bad ? bad + ' FAILED' : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})();
