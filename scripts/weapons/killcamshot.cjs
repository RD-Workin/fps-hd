// Killcam check: a bot kills the player (weapon, distance or frag), the game is stepped by hand at 60 Hz and the replay is
// verified: the fatal shot lands before the respawn, through the killer's eyes with his weapon on the point he hits (blasts: from
// outside, both soldiers on screen), bullets are drawn for several frames.
// node scripts/weapons/killcamshot.cjs outdir [mode=tdm] [weaponId|frag|strike] [distance]   (vite on :5199)
const { chromium } = require('playwright');
(async () => {
  const [out, mode = 'tdm', wid = 'kr7', dist = '14'] = process.argv.slice(2), name = `${mode}_${wid}_${dist}`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  p.on('console', m => { if (/killcam/i.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/' + (process.env.QUERY || '?carte=port'), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 280000, polling: 500 });
  const setup = await p.evaluate(async ([mode, wid, dist]) => {
    const c = window.__ctx, dt = 1 / 60, draw = c.world.render.bind(c.world); c.world.render = () => {}; window.__draw = () => draw(dt);
    c.game.setMode(mode); c.game.setTeamSizes?.(3, 3); c.game.start(); c.hud.showMenu(null);
    window.__step = () => { c.time += dt; c.paused = false; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.grenades.update(dt); c.effects.update(dt); c.hud.update(dt); c.paused = true; c.input.endFrame(); };
    for (let i = 0; i < 1200 && c.game.phase !== 'live'; i++) { c.game.phaseTimeLeft = Math.min(c.game.phaseTimeLeft ?? 0, 0.05); window.__step(); }
    const pl = c.player, foe = c.bots.list.find(b => c.game.mode === 'ffa' || c.game.mode === 'gun' || b.team !== pl.team), V = window.__THREE.Vector3;
    // a clear lane of the asked length, sampled (fixed seed) around the spawns and the sites
    let seed = 7, best = null; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ph = c.physics;
    const spots = [pl.position, ...c.bots.list.map(b => b.position), ...c.world.bombSites.map(s => s.center)].map(q => q.clone()), up = (q, h) => new V(q.x, q.y + h, q.z);
    const free = q => Math.abs(ph.groundHeight(q.x, q.z, q.y + 0.4, 0.3, 0.01) - q.y) < 0.1 && ph._free(q.x, q.y + 0.45, q.z, 0.4, 1.3, null);
    for (let i = 0; i < 6000 && !best; i++) {
      const s = spots[i % spots.length], o = new V(s.x + (rnd() - 0.5) * 40, s.y, s.z + (rnd() - 0.5) * 40), y = rnd() * 6.283, q = new V(o.x - Math.sin(y) * dist, o.y, o.z - Math.cos(y) * dist);
      if (free(o) && free(q) && ph.lineOfSight(up(o, 1.6), up(q, 1.6)) && ph.lineOfSight(up(o, 0.6), up(q, 0.6))) best = { o, q, y };
    }
    if (!best) return 'no lane';
    for (const x of c.bots.list) if (x !== foe) x.frozen = true;
    pl.position.copy(best.o); pl.yaw = best.y; pl.protectedUntil = c.time + 3; pl.health = 100; if (wid !== 'frag' && wid !== 'strike') foe.setWeapon(wid); foe.spawn(best.q, best.y + Math.PI, foe.team); foe.protectedUntil = c.time + 60;
    let n = 0; if (wid !== 'frag' && wid !== 'strike') for (let i = 0; i < 175; i++) window.__step(); // history of a normal fight before the death
    const blast = wid === 'frag' || wid === 'strike';
    if (blast) {
      pl.health = 60; foe.tryFire = () => {}; let s = null;
      for (let i = 0; i < 30; i++) window.__step();
      if (wid === 'frag') { for (let i = 0; i < 90 && !s; i++) { foe.position.copy(best.q); foe.position.lerp(pl.position, (i % 6) * 0.05); s = c.grenades.solveThrow(foe, 'frag', pl.position); window.__step(); } if (!s) { foe.position.copy(best.q).lerp(pl.position, 0.3); s = { vel: pl.position.clone().sub(foe.position).setY(0).normalize().multiplyScalar(8).setY(4.5) }; pl.health = 15; } // no throw found from there: a plain lob
        c.grenades.inventory(foe).frag = 1; }
      pl.protectedUntil = 0;
      if (s) c.grenades.throwFrom(foe, 'frag', s.vel);
      else { for (let i = 0; i < 120; i++) window.__step(); const P = pl.position.clone(); P.x += 1.5; c.events.emit('strike:impact', { pos: P }); c.combat.applyDamage(pl, 200, foe, { fromPos: P, weapon: 'strike' }); }
    } else pl.health = 70;
    while (pl.alive && n++ < 1500) { if (!blast) { foe.lastKnown = pl.position.clone(); if (foe.position.distanceTo(best.q) > 3) foe.position.copy(best.q); } window.__step(); if (n % 60 === 0) await new Promise(r => setTimeout(r)); }
    window.__dead = c.time; return pl.alive ? `not killed (${foe.name} ${foe.alive} ${foe.position.distanceTo(pl.position).toFixed(1)} m, phase ${c.game.phase}, hp ${pl.health})` : 'ok';
  }, [mode, wid, +dist]);
  if (setup !== 'ok') { console.log(name, 'SETUP', setup); await b.close(); process.exit(2); }
  await p.addStyleTag({ content: '.nv-game { display: block !important; visibility: visible !important; opacity: 1 !important; transition: none !important } .nv-kc, .nv-kc * { transition: none !important; } .nv-menu { display: none !important; }' });
  const seen = { frames: 0, foe: 0, you: 0, bullets: 0, start: null, impact: null, end: null, respawn: null };
  await p.evaluate(() => { const c = window.__ctx, V = window.__THREE.Vector3; window.__off = q => c.camera.getWorldDirection(new V()).angleTo(q.clone().sub(c.camera.position)) * 57.3; });
  const want = ['lead', 'shot', 'flight', 'hold', 'late'], done = new Set();
  for (let i = 0; i < 60 * 9; i++) {
    const s = await p.evaluate(() => {
      window.__step(); const c = window.__ctx, K = c.hud.killcam.state, t = c.time - window.__dead, op = q => +document.querySelector('.nv-kc .mk.' + q).style.opacity > 0;
      return { t, alive: c.player.alive, kc: !!K, phase: K?.phase, pt: K?.pt, p: K?.fatal?.p, hit: !!K?.impact, left: K ? K.t1 - K.T : 0, foe: op('foe'), you: op('you'), n: c.scene.children.find(o => o.renderOrder === 7 && o.geometry.instanceCount !== undefined)?.geometry.instanceCount || 0, mute: c.replay?.mute, eyes: !!K?.eyes, off: K?.eyes && K.phase === 'flight' ? window.__off(K.end) : null };
    });
    if (s.kc) { seen.start ??= s.t; seen.end = s.t; seen.frames++; seen.foe += s.foe; seen.you += s.you; seen.bullets += s.n > 0; seen.eyes = (seen.eyes || 0) + s.eyes; if (s.off != null) seen.off = s.off; if (s.hit) seen.impact ??= s.t; }
    if (s.alive) { seen.respawn = s.t; break; }
    if (!s.kc && seen.start != null) { if (s.t - seen.end > 2) break; continue; }
    const tag = !s.kc ? null : s.phase === 'lead' ? (s.left < 0.5 ? 'shot' : seen.frames > 12 ? 'lead' : null) : s.phase === 'flight' ? (s.p > 0.45 ? 'flight' : null) : s.pt > 0.75 ? 'late' : s.pt > 0.15 ? 'hold' : null;
    if (out !== '-' && tag && want.includes(tag) && !done.has(tag)) { done.add(tag); await p.evaluate(() => window.__draw()); await p.screenshot({ path: `${out}/${name}_${done.size}_${tag}.png` }); }
  }
  const after = await p.evaluate(() => { const c = window.__ctx; return { replay: !!c.replay, hidden: c.bots.list.filter(b => b.alive && !b.model.root.visible).length, far: c.bots.list.filter(b => b.alive && b.model.muzzle.getWorldPosition(new window.__THREE.Vector3()).distanceTo(b.position) > 2.5).length }; });
  const blast = wid === 'frag' || wid === 'strike', pc = k => Math.round(100 * seen[k] / Math.max(1, seen.frames)), r = x => (x == null ? null : +x.toFixed(2));
  const ok = seen.impact != null && (seen.respawn == null || seen.impact < seen.respawn - 0.4) && pc('you') > 60 && (blast ? !seen.eyes : pc('eyes') === 100 && (wid === 'knife' || (seen.off < 1.5 && seen.bullets > 15))) && !errs.length && !after.replay && !after.hidden && !after.far; // everything is back in place
  console.log(ok ? 'OK  ' : 'FAIL', name, JSON.stringify({ start: r(seen.start), impact: r(seen.impact), end: r(seen.end), respawn: r(seen.respawn), 'killer\'s eyes %': pc('eyes'), 'aim off (deg)': r(seen.off), 'player on screen %': pc('you'), 'frames with bullets': seen.bullets, after, errors: [...new Set(errs)].slice(0, 5) }));
  await b.close(); process.exit(ok ? 0 : 1);
})();
