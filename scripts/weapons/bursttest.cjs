// Three-round bursts: node scripts/weapons/bursttest.cjs   (vite dev server on :5199). Steps the game by hand, draw loop stopped. Exit code 1 on failure.
// One click = one whole burst, held = burst after burst at the rate shown in the menu, end of the magazine, burst cut by a sprint, frame rates, bots.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, JSON.stringify(x)); };
  await p.goto('http://localhost:5199/?carte=ruines'); await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game && !window.__ctx.loading, null, { timeout: 240000 });
  const R = await p.evaluate(async () => {
    const { rpmOf } = await import('/src/weapon/arsenal.js'), { botWeaponStats } = await import('/src/bots/bot.js');
    const c = __ctx, w = c.weapon, out = {}; c.world.render = () => {}; window.requestAnimationFrame = () => 0; c.paused = false;
    c.game.setMode('tdm'); if (c.game.started) c.game.restart(); else c.game.start(); c.game.phase = 'live'; w.canFire = () => true;
    let shots = []; c.events.on('weapon:fire', () => shots.push(c.time));
    const run = (secs, dt, inp) => { for (let t = 0, f = 0; t < secs - 1e-6; t += dt, f++) { c.time += dt; c.player.alive = true; Object.assign(c.input, { fireDown: false, firePressed: false }, inp(t, f)); w.update(dt); } };
    const ready = id => { w.give(id); run(1.5, 1 / 60, () => ({})); shots = []; };
    for (const id of ['trident', 'murene']) {
      const d = w.defs[id], o = out[id] = { menu: rpmOf(d) };
      ready(id); run(1.5, 1 / 60, (t, f) => ({ firePressed: f === 0, fireDown: f === 0 })); o.click = shots.length; o.length = +(shots.at(-1) - shots[0]).toFixed(3);
      for (const hz of [30, 60, 144]) { ready(id); w.mag = 999; run(6, 1 / hz, () => ({ fireDown: true })); o['rpm' + hz] = Math.round((shots.length - 3) / (shots[shots.length - shots.length % 3 - 3] - shots[0]) * 60 * (shots.length - shots.length % 3 - 3) / (shots.length - 3)); }
      ready(id); w.mag = 2; w.startReload = () => {}; run(1, 1 / 60, (t, f) => ({ firePressed: f === 0, fireDown: f === 0 })); o.last = [shots.length, w.mag]; delete w.startReload;
      ready(id); run(0.03, 1 / 60, (t, f) => ({ firePressed: f === 0, fireDown: f === 0 })); w.canFire = () => false; run(0.5, 1 / 60, () => ({})); w.canFire = () => true; run(1, 1 / 60, () => ({})); o.cut = shots.length;
    }
    ready('rifle'); run(1, 1 / 60, (t, f) => ({ firePressed: f === 0, fireDown: f === 0 })); out.rifleClick = shots.length;
    // a bot face to face with a still enemy: its shots come three by three
    w.canFire = () => false; const seq = {}; const A = c.bots.list.find(x => x.team !== c.player.team) || c.bots.list[0], E = c.bots.list.find(x => x.team !== A.team);
    c.events.on('bot:fire', e => { if (e.bot === A) (seq[A.weaponId] ||= []).push(c.time); });
    for (const id of ['trident', 'murene']) {
      A.setWeapon(id); A.mag = 27; A.alive = E.alive = true; A.target = E; A.reactUntil = A.nextShot = 0; A.trackStart = c.time; A.burstLeft = 0; A.allyInLine = () => false;
      const eye = A.position.clone(); eye.y += 1.6; E.health = 1e6;
      for (let i = 0; i < 1200 && A.mag > 0; i++) { c.time += 1 / 60; E.health = 1e6; A.tryFire(0, eye); }
      const s = seq[id], g = s.slice(1).map((t, i) => t - s[i]); out['bot_' + id] = { n: s.length, inside: +Math.max(...g.filter((_, i) => i % 3 !== 2)).toFixed(3), between: +Math.min(...g.filter((_, i) => i % 3 === 2)).toFixed(3), pause: botWeaponStats(id).pauseMin };
    }
    return out;
  });
  for (const id of ['trident', 'murene']) {
    const o = R[id], B = R['bot_' + id];
    ok(`${id}: one click, three rounds`, o.click === 3, o); ok(`${id}: held, the rate of the menu at 30, 60 and 144 fps`, [30, 60, 144].every(h => Math.abs(o['rpm' + h] / o.menu - 1) < 0.06), o);
    ok(`${id}: two rounds left, two shots`, o.last[0] === 2 && o.last[1] === 0, o.last); ok(`${id}: a burst cut short does not resume`, o.cut < 3, o.cut);
    ok(`${id}: bots fire three by three`, B.n === 27 && B.inside < 0.1 && B.between >= B.pause, B);
  }
  ok('NV-4: one click, one round', R.rifleClick === 1, R.rifleClick);
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
