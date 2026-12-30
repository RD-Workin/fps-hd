// Bullets that go through bodies: node scripts/weapons/piercetest.cjs [picture.png]   (vite dev server on :5199). Steps the game by hand, draw loop stopped. Exit code 1 on failure.
// Real shots at enemies lined up in front of the player: who is hit, how much is left, teammates, walls, accuracy, zombies.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const pic = process.argv[2], p = await b.newPage({ viewport: pic ? { width: 1280, height: 720 } : { width: 320, height: 180 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, JSON.stringify(x)); };
  await p.addInitScript(() => localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })));
  await p.goto('http://localhost:5199/?carte=port'); await p.waitForFunction(() => window.__ctx?.hud && window.__ctx.game && !window.__ctx.loading, null, { timeout: 400000 });
  const R = await p.evaluate(async () => {
    const c = __ctx, w = c.weapon, pl = c.player, V = c.THREE.Vector3, out = {}; window.requestAnimationFrame = () => 0; c.paused = false;
    const mode = m => { c.game.setMode(m); if (c.game.started) c.game.restart(); else c.game.start(); c.hud.showMenu(null); c.game.phase = 'live'; };
    mode('tdm'); let hits = [], impacts = 0; c.events.on('weapon:hit', e => hits.push(e)); c.events.on('weapon:impact', () => impacts++);
    let d;
    // men: actors in a line 4 m, 6 m, 8 m... ahead, everybody else away. Returns the health lost by each
    window.shoot = (id, men, { head = false, hp = 100 } = {}) => {
      const eye = pl.getEyePosition(new V());
      if (!d) for (let k = 0; k < 64 && !d; k++) { const a = k * Math.PI / 32, t = new V(-Math.sin(a), 0, -Math.cos(a)), r = c.physics.raycast(eye, t, 60); if (r && r.distance > 13) { d = t; pl.yaw = a; } }
      if (!d) throw new Error('no open line');
      for (const x of c.bots.list) x.position.y = -50;
      men.forEach((v, i) => { v.alive = true; v.health = hp; v.shield = 0; v.perks = null; v.protectedUntil = 0; v.position.copy(pl.position).addScaledVector(d, 4 + 2 * i); v.model?.pose?.(v.poseState(0)); });
      c.scene.updateMatrixWorld(); men.forEach(v => v.updateHitboxes?.());
      // every man is moved so that the wanted part of his body is exactly on the line of the shot
      for (const v of men) if (v.hb) { const at = (Array.isArray(head) ? head[men.indexOf(v)] : head) ? v.hb.head : v.hb.head.clone().lerp(v.hb.hips, 0.45), k = at.clone().sub(eye).dot(d), off = eye.clone().addScaledVector(d, k).sub(at); v.position.add(off); v.model?.pose?.(v.poseState(0)); }
      c.scene.updateMatrixWorld(); men.forEach(v => v.updateHitboxes?.());
      if (w.current !== id) w.give(id); pl.pitch = pl.recoilPitch = pl.recoilYaw = 0; w.spread = 0; w.mag = 5; hits = []; impacts = 0; c.time += 3; const r = Math.random; Math.random = () => 0;
      c.camera.position.copy(eye); c.camera.rotation.set(0, pl.yaw, 0, 'YXZ'); c.camera.updateMatrixWorld();
      try { w.fire(); } finally { Math.random = r; }
      return { lost: men.map(v => Math.round(hp - v.health)), dead: men.map(v => !v.alive), hits: hits.length, also: hits.map(h => h.also), impacts };
    };
    const E = c.bots.list.filter(x => x.team !== pl.team), A = c.bots.list.filter(x => x.team === pl.team);
    out.sniper = shoot('sniper', E.slice(0, 2)); out.feed = document.querySelectorAll('.nv-kill-name').length;
    out.keep = Object.fromEntries(['sniper', 'colosse', 'enclume', 'rifle', 'm50', 'frelon', 'p9', 'brisant'].map(id => [id, shoot(id, E.slice(0, 4), { hp: 1e4 })]));
    out.heads = shoot('kr7', E.slice(0, 2), { head: true });
    c.combat.friendlyFire = false; out.mateFront = shoot('sniper', [A[0], E[0]]); out.mateBehind = shoot('sniper', [E[0], A[0], E[1]]); c.combat.friendlyFire = true; out.mateHurt = shoot('sniper', [E[0], A[0], E[1]]); c.combat.friendlyFire = false;
    // what the player reads: points added up, headshot of the second man
    const two = head => { document.querySelectorAll('.nv-pt').forEach(e => e.remove()); const heads = [], s0 = c.game.score?.us, off = c.events.on('actor:killed', e => heads.push(!!e.headshot)); const r = shoot('sniper', E.slice(0, 2), { head }); off();
      return { dead: r.dead, heads, points: [...document.querySelectorAll('.nv-pt')].map(e => e.textContent), names: [...document.querySelectorAll('.nv-kill-name')].slice(0, 2).map(e => e.classList.contains('hs')), gold: document.querySelector('.nv-hm').classList.contains('hs'), score: c.game.score?.us - s0 }; };
    out.points = { body: two([false, false]), second: two([false, true]), first: two([true, false]), both: two([true, true]) };
    // a wall between the two
    const at = pl.getEyePosition(new V()).addScaledVector(d, 5), ray = c.physics.raycast; c.physics.raycast = (o, dir, max) => (max >= 5 ? { point: at.clone(), normal: d.clone().negate(), distance: 5, collider: { material: 'concrete' } } : null);
    out.wall = shoot('sniper', E.slice(0, 2)); c.physics.raycast = ray;
    out.none = shoot('rifle', []);
    return out;
  });
  const K = R.keep, near = (a, r) => a.every((x, i) => Math.abs(x / a[0] - r[i]) < 0.06);
  ok('SR-8: two aligned enemies die with one bullet', R.sniper.dead.every(Boolean) && R.sniper.hits === 2, R.sniper); ok('two kills shown', R.feed === 2, R.feed);
  ok('one hit for the accuracy', R.sniper.also.join() === 'false,true', R.sniper.also);
  ok('SR-8 and Colosse keep most of it', near(K.sniper.lost, [1, 0.85, 0.72, 0.61]) && near(K.colosse.lost, [1, 0.95, 0.9, 0.86]) && K.sniper.impacts === 1, [K.sniper, K.colosse]);
  ok('Enclume', near(K.enclume.lost, [1, 0.75, 0.56, 0.42]), K.enclume); ok('NV-4: three men', near(K.rifle.lost, [1, 0.65, 0.42, 0]) && !K.rifle.impacts, K.rifle);
  ok('M50, Frelon, P9', near(K.m50.lost, [1, 0.7, 0.49, 0.34]) && [K.frelon, K.p9].every(k => near(k.lost, [1, 0.5, 0, 0])), [K.m50, K.frelon, K.p9]);
  ok('shotgun: weaker behind', K.brisant.lost[1] > 0 && K.brisant.lost[1] < K.brisant.lost[0] * 0.5, K.brisant);
  ok('KR-7: two heads', R.heads.dead[0] && R.heads.lost[1] > 80, R.heads);
  const P = R.points, says = (o, text, heads) => o.dead.every(Boolean) && o.points.join('|') === text && o.heads.join() === heads.join() && o.names.join() === [...heads].reverse().join() && o.gold === heads.some(Boolean) && o.score === 200;
  ok('two men in the body: +200', says(P.body, '+200', [false, false]), P.body); ok('second one in the head', says(P.second, '+200TÊTE', [false, true]), P.second);
  ok('first one in the head', says(P.first, '+200TÊTE', [true, false]), P.first); ok('both in the head', says(P.both, '+200TÊTE ×2', [true, true]), P.both);
  ok('a teammate stops the bullet', !R.mateFront.lost[1] && !R.mateFront.lost[0], R.mateFront); ok('teammate behind: not touched, no mark', R.mateBehind.hits === 1 && !R.mateBehind.lost[1] && !R.mateBehind.lost[2], R.mateBehind);
  ok('teammate behind, friendly fire on: wounded', R.mateHurt.lost[1] > 0 && !R.mateHurt.lost[2], R.mateHurt);
  ok('a wall stops the bullet', R.wall.dead[0] && !R.wall.lost[1] && R.wall.impacts === 1, R.wall); ok('nobody: the wall is hit', R.none.impacts === 1 && !R.none.hits, R.none);
  if (pic) { await p.evaluate(() => { const c = __ctx, E = c.bots.list.filter(x => x.team !== c.player.team); shoot('sniper', E.slice(0, 2)); c.hud.update(1 / 60); c.world.render(1 / 60); }); await p.screenshot({ path: pic, timeout: 90000 }); }
  // Zombies: the horde has its own hitboxes
  const Z = await p.evaluate(async () => {
    const { createHorde } = await import('/src/zombies/index.js'), { pierce } = await import('/src/weapon/pierce.js'), c = __ctx, h = createHorde(c), V = c.THREE.Vector3, [a, b] = h.pool, o = new V(0, 1, 0), dir = new V(0, 0, -1);
    [a, b].forEach((z, i) => { z.alive = true; z.state = 'run'; z.position.set(0, 0, -4 - 2 * i); z.sy = 0; z.head.set(0, 1.7, -4 - 2 * i); z.neck.set(0, 1.5, -4 - 2 * i); });
    const r = pierce({ player: c.player, combat: c.combat, bots: { raycast: (...x) => h.raycast(...x) } }, c.weapon.defs.sniper, o, dir, 50); return { n: r.hits.length, two: r.hits[0]?.actor === a && r.hits[1]?.actor === b };
  });
  ok('zombies too', Z.n === 2 && Z.two, Z);
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
