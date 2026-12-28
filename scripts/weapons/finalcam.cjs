// Final killcam check: a match is fought (stepped by hand at 60 Hz), ended, and the way to the end screen is verified:
// result banner, best action of the match with its killer and victims on screen, end screen, everything put back.
// node scripts/weapons/finalcam.cjs outdir|- [mode=tdm] [bots|player|frag] [win|nuke] [skip]   (vite on :5199, SWAP=1: teams swapped after the action, SLOW=1: 4 s more between the player's kills)
//   bots: whatever the bots did in 40 s; player: three kills in a row by the player; frag: his grenade kills two
const { chromium } = require('playwright');
(async () => {
  const [out, mode = 'tdm', who = 'bots', how = 'win', skip] = process.argv.slice(2), name = [mode, who, how, skip].filter(Boolean).join('_');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | ')));
  p.on('console', m => { if (/killcam|\[hud\]/i.test(m.text())) errs.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/' + (process.env.QUERY || '?carte=port'), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 280000, polling: 500 });
  const setup = await p.evaluate(async ([mode, who, how, swap, slow]) => {
    const c = window.__ctx, dt = 1 / 60, draw = c.world.render.bind(c.world), V = window.__THREE.Vector3, pl = c.player; c.world.render = () => {}; window.__draw = () => draw(dt);
    c.game.setMode(mode); if (who !== 'bots') c.game.setTeamSizes?.(4, 4); c.game.start(); c.hud.showMenu(null);
    const step = window.__step = () => { c.time += dt; c.paused = false; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.grenades.update(dt); c.effects.update(dt); c.hud.update(dt); c.paused = true; c.input.endFrame(); };
    const run = async (s, until = () => false) => { for (let i = 0; i < s * 60 && !until(); i++) { step(); if (i % 60 === 0) await new Promise(r => setTimeout(r)); } };
    for (let i = 0; i < 1200 && c.game.phase !== 'live'; i++) { c.game.phaseTimeLeft = Math.min(c.game.phaseTimeLeft ?? 0, 0.05); step(); }
    let kills = 0; c.events.on('actor:killed', () => kills++);
    if (who === 'bots') await run(40, () => c.game.phase === 'over');
    else {
      const foes = c.bots.list.filter(x => c.game.mode === 'ffa' || x.team !== pl.team).slice(0, 3), ph = c.physics, up = (q, h) => new V(q.x, q.y + h, q.z);
      const free = q => Math.abs(ph.groundHeight(q.x, q.z, q.y + 0.4, 0.3, 0.01) - q.y) < 0.1 && ph._free(q.x, q.y + 0.45, q.z, 0.4, 1.3, null);
      let seed = 7, best = null; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, spots = [pl.position, ...c.bots.list.map(x => x.position), ...c.world.bombSites.map(s => s.center)].map(q => q.clone());
      const at = (o, y, d, s) => new V(o.x - Math.sin(y) * d + Math.cos(y) * s, o.y, o.z - Math.cos(y) * d - Math.sin(y) * s), places = who === 'frag' ? [[13, -0.8], [13.5, 0.8], [30, 0]] : [[13, -2.5], [18, 0], [15, 2.5]];
      for (let i = 0; i < 20000 && !best; i++) {
        const s = spots[i % spots.length], o = new V(s.x + (rnd() - 0.5) * 40, s.y, s.z + (rnd() - 0.5) * 40), y = rnd() * 6.283, q = places.map(([d, x]) => at(o, y, d, x));
        if (free(o) && q.every(z => free(z) && ph.lineOfSight(up(o, 1.6), up(z, 1.5)) && ph.lineOfSight(up(o, 1.6), up(z, 0.6)))) best = { o, y, q };
      }
      if (!best) return 'no lane';
      for (const x of c.bots.list) { x.frozen = true; x.tryFire = () => {}; }
      const hold = () => { pl.position.copy(best.o); foes.forEach((f, i) => { if (f.alive && i < n) { f.position.copy(best.q[i]); } }); }; let n = 3;
      foes.forEach((f, i) => { f.spawn(best.q[i], best.y + Math.PI, f.team); f.protectedUntil = 0; f.health = 60; }); pl.yaw = best.y; pl.pitch = 0;
      for (let i = 0; i < 150; i++) { hold(); step(); }
      if (who === 'frag') {
        const mid = best.q[0].clone().lerp(best.q[1], 0.5), s = c.grenades.solveThrow(pl, 'frag', mid) || { vel: mid.clone().sub(pl.position).setY(0).normalize().multiplyScalar(9).setY(5) }; c.grenades.inventory(pl).frag = 1; for (const f of foes) f.health = 20;
        c.grenades.throwFrom(pl, 'frag', s.vel); for (let i = 0; i < 300; i++) { hold(); step(); }
      } else for (const f of foes) {
        if (slow && f !== foes[0]) for (let i = 0; i < 240; i++) { hold(); step(); } // a slow run: its dead time is cut
        const tgt = f.position.clone(), a = Math.atan2(-(tgt.x - pl.position.x), -(tgt.z - pl.position.z)), y0 = pl.yaw; let da = Math.atan2(Math.sin(a - y0), Math.cos(a - y0));
        for (let i = 1; i <= 40; i++) { hold(); pl.yaw = y0 + da * Math.min(1, i / 25); pl.pitch = Math.atan2(tgt.y + 1.2 - pl.position.y - 1.65, Math.hypot(tgt.x - pl.position.x, tgt.z - pl.position.z)); step(); }
        for (let i = 0; i < 90 && f.alive; i++) { hold(); if (i % 7 === 0) { pl.recoilPitch = pl.recoilYaw = 0; c.weapon.mag = Math.max(5, c.weapon.mag); c.weapon.bloom = 0; c.weapon.fire(); } step(); }
      }
      for (let i = 0; i < 60; i++) { hold(); step(); }
    }
    const B = c.hud.killcam.best; if (!B && mode !== 'zombie') return `no action kept (${kills} kills)`;
    if (swap) { for (const x of c.actors) x.team = x.team === 'ATK' ? 'DEF' : 'ATK'; for (const x of c.bots.list) x.model.setTeam(x.team); for (let i = 0; i < 60; i++) step(); } // half-time after the action
    window.__end = null; c.events.on('match:end', () => { window.__end = c.time; });
    if (mode === 'zombie') { c.bots.list.forEach(x => { if (!x.isZombie) x.alive = false; }); c.combat.applyDamage(pl, 1e4, c.bots.list.find(x => x.isZombie) || null, {}); }
    else if (how === 'nuke') { c.streaks.ready = () => true; c.streaks.spend = () => {}; c.nuke.launch(pl); }
    else c.game.forceWin?.(pl, 'Test') ?? 0;
    if (how === 'win' && c.game.phase !== 'over' && !['post'].includes(c.game.phase) && mode !== 'zombie') { step(); }
    for (let i = 0; i < 60 * 30 && window.__end == null; i++) { step(); if (i % 60 === 0) await new Promise(r => setTimeout(r)); }
    return window.__end == null ? `match not over (${c.game.phase})` : { kills, best: B && { killer: B.killer.name, score: B.score, hp: B.hp, frames: B.clip.frames.length, kills: B.kills.map(k => ({ v: k.victim.name, d: k.dist, w: k.wid || (k.strike ? 'strike' : k.frag ? 'frag' : '?'), hs: k.hs, t: +(k.t - B.kills[0].t).toFixed(2) })) } };
  }, [mode, who, how, !!process.env.SWAP, !!process.env.SLOW]);
  if (typeof setup === 'string') { console.log(name, 'SETUP', setup, errs.slice(0, 3)); await b.close(); process.exit(2); }
  await p.addStyleTag({ content: '.nv-game { display: block !important; visibility: visible !important; opacity: 1 !important; transition: none !important } .nv-kc, .nv-kc * { transition: none !important; }' });
  const S = { hiddenKills: 0, banner: null, start: null, impact: null, end: null, menu: null, frames: 0, foe: 0, you: 0, sees: 0, fallen: 0, bullets: 0, lens: 0 }, done = new Set(); let nk = -1, last = 0;
  for (let i = 0; i < 60 * 30; i++) {
    const s = await p.evaluate(() => {
      const c = window.__ctx; window.__step(); const K = c.hud.killcam.state, op = q => +document.querySelector('.nv-kc .mk.' + q).style.opacity > 0;
      const a = K && (K.aimed || K.y), V = window.__THREE.Vector3;
      return { t: c.time - window.__end, banner: document.querySelector('.nv-banner')?.classList.contains('on'), menu: !!document.querySelector('.nv-menu.on .nv-end')?.offsetParent, kc: !!K, final: K?.final, phase: K?.phase, pt: K?.pt, p: K?.fatal?.p, T: K && K.T - K.t0, left: K ? K.t1 - K.T : 0, hit: !!K?.impact, foe: op('foe') || !!K?.eyes, off: K?.eyes && K.phase === 'flight' ? c.camera.getWorldDirection(new V()).angleTo(K.end.clone().sub(c.camera.position)) * 57.3 : 0, you: op('you'),
        sees: a ? [1.2, a.h - 0.12].some(h => c.physics.lineOfSight(c.camera.position, new V(a.x, a.y + h, a.z))) : false, dead: K ? [...K.cast.values()].filter(x => x.dead).length : 0, next: K ? K.kills.filter(k => k.t <= K.T).length : 0, n: c.scene.children.find(o => o.renderOrder === 7 && o.geometry.instanceCount !== undefined)?.geometry.instanceCount || 0, gun: K && !K.eyes ? c.camera.children.some(o => o.isGroup && o.visible) : false };
    });
    if (s.banner) S.banner ??= s.t;
    if (s.kc) {
      if (s.phase === 'lead' ? s.next > last && !s.sees : s.phase === 'hold' && s.pt < 0.02 && !s.sees) S.hiddenKills++; last = Math.max(last, s.next); // each victim seen when he falls
      S.start ??= s.t; S.end = s.t; S.frames++; S.foe += s.foe; S.you += s.you; S.sees += s.sees; S.fallen = Math.max(S.fallen, s.dead); S.bullets += s.n > 0; S.lens += s.gun; if (s.phase === 'flight') S.off = s.off; if (s.hit) S.impact ??= s.t;
      if (skip && s.t - S.start > 1) await p.evaluate(() => { window.__ctx.input.firePressed = true; });
      const tag = s.next !== nk && s.phase === 'lead' && s.T > 0.8 ? (nk = s.next, `kill${s.next}`) : s.phase === 'flight' && s.p > 0.5 ? 'flight' : s.phase === 'hold' && s.pt > 0.25 && s.pt < 0.9 ? 'hold' : s.phase === 'hold' && s.pt > 1.2 ? 'late' : null;
      if (out !== '-' && tag && !done.has(tag)) { done.add(tag); await p.evaluate(() => window.__draw()); await p.screenshot({ path: `${out}/${name}_${done.size}_${tag}.png` }); }
    }
    if (s.menu) { S.menu = s.t; break; }
  }
  if (out !== '-') { await p.evaluate(() => window.__draw()); await p.screenshot({ path: `${out}/${name}_9_fin.png` }); }
  const after = await p.evaluate(() => { const c = window.__ctx, V = window.__THREE.Vector3; return { replay: !!c.replay, body: document.body.className, hidden: c.bots.list.filter(x => x.alive && !x.model.root.visible).length, far: c.bots.list.filter(x => x.alive && x.model.muzzle.getWorldPosition(new V()).distanceTo(x.position) > 2.5).length, team: c.bots.list.filter(x => x.alive && x.model.team !== x.team).length }; });
  const pc = k => Math.round(100 * S[k] / Math.max(1, S.frames)), r = x => (x == null ? null : +x.toFixed(2)), back = !after.replay && !after.hidden && !after.far && !after.team && !/finalcam/.test(after.body);
  const ok = !errs.length && back && S.menu != null && S.banner != null && (mode === 'zombie' ? S.start == null : S.start != null && S.banner < S.start && S.end < S.menu && !S.lens && !(S.off >= 1.5) && (skip ? S.end - S.start < 1.2 : S.impact != null && pc('foe') > 70 && pc('sees') > 45 && !S.hiddenKills && S.fallen >= (process.env.SLOW ? 1 : setup.best.kills.length - 1)));
  console.log(ok ? 'OK  ' : 'FAIL', name, JSON.stringify({ banner: r(S.banner), start: r(S.start), impact: r(S.impact), end: r(S.end), menu: r(S.menu), 'killer %': pc('foe'), 'victim %': pc('you'), 'victim in sight %': pc('sees'), 'kills hidden': S.hiddenKills, fallen: S.fallen, bullets: S.bullets, lens: S.lens, 'aim off (deg)': r(S.off), after, errors: [...new Set(errs)].slice(0, 4) }), '\n     ', JSON.stringify(setup));
  await b.close(); process.exit(ok ? 0 : 1);
})();
