// Broadcast view of the spectator mode (spectator/director.js): every mode is played by the bots while the director films. Checks the
// rhythm of the cuts, the variety of the shots, that the bot of the shot is really on the picture, and the keys that take over.
// node scripts/game/cinetest.cjs [outdir|-] [port|ruines|ville] [seconds=60] [mode,mode…]   (vite dev server on :5199; outdir: one picture per kind of shot)
const { chromium } = require('playwright');
const [dir, carte = 'port', sec = '60', only] = process.argv.slice(2), out = dir && dir !== '-' ? dir : '';
const MODES = only ? only.split(',') : carte === 'port' ? ['sd', 'tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'zombie'] : ['sd', 'tdm', 'dom', 'esc', 'ffa', 'gun', 'inf'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: out ? { width: 1600, height: 900 } : { width: 1280, height: 720 } }), errs = []; let fails = 0;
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
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0;
    let lock = false; Object.defineProperty(c.input, 'mouseLocked', { get: () => lock, set() {}, configurable: true });
    c.input.requestLock = () => { lock = true; c.paused = false; c.hud.showMenu(null); }; c.input.exitLock = () => { lock = false; c.paused = true; c.events.emit('game:paused'); };
    window.step = (n, cb) => { // same order as main.js
      for (let i = 0; i < n; i++) {
        const dt = 1 / 30, still = c.spectator.frozen;
        if (!still) { c.time += dt; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.gear.update(dt); }
        c.spectator.update(dt); c.grenades.update(still ? 0 : dt); c.beacons.update(still ? 0 : dt); c.effects?.update?.(still ? 0 : dt); c.hud.update(dt); c.input.endFrame(); if (cb?.()) return true;
      }
    };
    window.key = code => { dispatchEvent(new KeyboardEvent('keydown', { code })); dispatchEvent(new KeyboardEvent('keyup', { code })); };
  });
  const draw = async name => { await p.evaluate(() => { const c = window.__ctx; c.world.update(1 / 30); c.world.render(1 / 30); c.world.render(1 / 30); }); await p.waitForTimeout(400); await p.screenshot({ path: `${out}/${name}.png` }); };
  const total = {};

  for (const mode of MODES) {
    await p.evaluate(mode => { const c = window.__ctx, S = c.spectator; c.game.setMode(mode); S.set(true); S.direct(false); c.game.restart(); c.input.requestLock(); if (mode === 'zombie') { c.game.zombie.timer = 0; window.step(1800); } window.step(5); window.key('KeyK'); }, mode);
    const s = await p.evaluate(n => {
      const c = window.__ctx, S = c.spectator, v = c.camera.position.clone(), R = { shots: [], seen: 0, n: 0, close: 0, wall: 0, bad: 0, kills: 0, shown: 0, why: {}, in: 0 }; let cur = null;
      const inFrame = o => { if (!o?.position) return false; v.copy(o.position).setY(o.position.y + 1.2); if (v.distanceTo(c.camera.position) > 50 || !c.physics.lineOfSight(c.camera.position, v)) return false; v.project(c.camera); return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1; };
      const off = ({ killer, victim }) => { R.kills++; if (S.shot && ([killer, victim].includes(S.shot.actor) || inFrame(killer) || inFrame(victim))) R.shown++; }; c.events.on('actor:killed', off);
      window.step(n, () => {
        const s = S.shot; if (c.replay || c.game.phase === 'over') return; if (!s) { R.bad++; return; }
        if (s !== cur) { cur = s; R.shots.push({ k: s.kind, who: s.actor.name, t: 0 }); } R.shots.at(-1).t += 1 / 30;
        if (!Number.isFinite(c.camera.position.x + c.camera.fov + c.camera.rotation.x)) R.bad++; if (s.why) R.why[s.why.replace(/\d+|contre .*/g, '#')] = 1;
        if (s.kind === 'eyes') return; R.n++; c.camera.updateMatrixWorld(); const o = s.actor;
        v.copy(o.position).setY(o.position.y + (o.alive ? 1.2 : 0.4)); const sight = c.physics.lineOfSight(c.camera.position, v); if (c.camera.position.distanceTo(v) < 1.2) R.close++; { const m = Math.min(c.camera.position.distanceTo(v), 1) - 0.05, d = c.camera.getWorldDirection(v.clone()); if (m > 0.2 && c.physics.raycast(c.camera.position, d, m)) R.wall++; }
        v.project(c.camera); if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1) { R.in++; if (sight) R.seen++; }
      });
      R.phase = c.game.phase; return R;
    }, sec * 30);
    const t = s.shots.slice(0, -1).map(x => x.t), kinds = {}; for (const x of s.shots) { kinds[x.k] = (kinds[x.k] || 0) + 1; total[x.k] = (total[x.k] || 0) + 1; }
    const mean = t.reduce((a, x) => a + x, 0) / t.length, short = t.filter(x => x < 1).length, pc = (a, b) => Math.round(100 * a / Math.max(1, b));
    ok(!s.bad && s.shots.length > 4 && mean > 2 && mean < 9 && !short && Math.max(...t) < 14, `${mode}: ${s.shots.length} shots, ${mean.toFixed(1)} s on average (${Math.min(...t).toFixed(1)} to ${Math.max(...t).toFixed(1)})`, s);
    ok(Object.keys(kinds).length >= 4, `${mode}: ${JSON.stringify(kinds)}`, kinds);
    ok(pc(s.seen, s.n) >= 80, `${mode}: bot in the picture ${pc(s.in, s.n)} %, in plain sight ${pc(s.seen, s.n)} %, camera on him ${pc(s.close, s.n)} %, wall against the lens ${pc(s.wall, s.n)} % · kills on the screen ${s.shown} of ${s.kills}`, [s.seen, s.n]);
    console.log('     ', Object.keys(s.why).join(' · '));
  }
  console.log('all shots', JSON.stringify(total));

  const k = await p.evaluate(() => {
    const c = window.__ctx, S = c.spectator, r = {}, V = c.camera.position; c.game.setMode('tdm'); c.game.restart(); window.step(200); if (!S.cine) window.key('KeyK'); window.step(60);
    let s = S.shot; c.input.firePressed = true; window.step(1); r.next = S.shot !== s && S.cine;
    window.key('KeyP'); s = S.shot; const at = c.time; window.step(600); r.frozen = S.shot === s && c.time === at; window.key('KeyP');
    s = S.shot.actor; window.key('KeyV'); window.step(20); r.follow = !S.cine && !S.free && S.target === s && S.view === 'tps' && Math.abs(c.camera.fov - (c.fovHip || 75)) < 0.1;
    window.key('KeyK'); window.step(40); const a = V.clone(); window.key('KeyF'); window.step(2); r.fly = !S.cine && S.free && V.distanceTo(a) < 0.5;
    window.key('KeyK'); window.step(5); r.back = S.cine && !!S.shot && document.querySelector('.nv-hud').className.includes('is-cine');
    c.game.forceWin(c.bots.list[0], 'Test'); r.end = !!window.step(1500, () => document.querySelector('.nv-menu.end.on')); return r;
  });
  ok(Object.values(k).every(Boolean), 'keys: next shot, freeze, follow, fly, back, end of the match', k);

  if (out) {
    const want = ['aerial', 'wide', 'duel', 'over', 'track', 'fixed', 'eyes'];
    for (const mode of ['tdm', 'sd']) {
      await p.evaluate(mode => { const c = window.__ctx, S = c.spectator; c.game.setMode(mode); S.direct(false); c.game.restart(); c.input.requestLock(); window.step(3); S.direct(true); }, mode);
      for (const w of want) { const got = await p.evaluate(w => { let n = 0; const c = window.__ctx, S = c.spectator; return !!window.step(2700, () => { const s = S.shot; if (s?.kind === w && !c.replay && s.actor.alive) n++; else n = 0; return n > 34; }); }, w); if (got) await draw(`${mode}_${w}`); else console.log('not met', mode, w); }
    }
  }
  console.log(errs.length ? 'ERRORS\n' + [...new Set(errs)].slice(0, 12).join('\n') : 'no console error'); console.log(fails ? `${fails} FAILED` : 'ALL OK');
  await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
