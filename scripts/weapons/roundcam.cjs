// Killcam of the round (Recherche & Destruction): rounds stepped by hand at 60 Hz, ended in every way, up to the next one.
// node scripts/weapons/roundcam.cjs outdir|- [case,case]   (vite on :5199)
const { chromium } = require('playwright');
const CASES = {
  elim: 'the player kills the last enemy', bot: 'a bot kills the last enemy, the player is dead', me: 'the player is the last to fall: one killcam only',
  bomb: 'a kill, the bomb goes off 30 s later', time: 'a kill, then time runs out', none: 'time runs out, no kill at all', skip: 'skipped with a click', watch: 'the player is watching his own death when the round ends',
  planted: 'round won by elimination, the bomb would go off during the replay', noshot: 'two knife kills 5 s apart, no shot recorded: the dead time is cut', last: 'last round: end of the match, no killcam of the round', spec: 'spectator mode',
};
(async () => {
  const [out = '-', list] = process.argv.slice(2); let bad = 0;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  for (const name of list ? list.split(',') : Object.keys(CASES)) {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = [];
    p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(0, 3).join(' | '))); p.on('console', m => { if (/killcam|\[hud\]/i.test(m.text())) errs.push(m.text()); });
    await p.addInitScript(() => { try { localStorage.clear(); } catch {} }); await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
    await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
    await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 280000, polling: 500 });
    const setup = await p.evaluate(async name => {
      const c = window.__ctx, g = c.game, dt = 1 / 60, draw = c.world.render.bind(c.world), pl = c.player, V = window.__THREE.Vector3; c.world.render = () => {}; window.__draw = () => draw(dt);
      g.setMode('sd'); g.setTeamSizes(3, 4); if (name === 'spec') c.spectator.set(true); g.start(); c.hud.showMenu(null);
      const step = window.__step = () => { c.time += dt; c.paused = false; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); g.update(dt); c.streaks.update(dt); c.spectator.update(dt); c.grenades.update(dt); c.effects.update(dt); c.hud.update(dt); c.paused = true; c.input.endFrame(); };
      const L = window.__L = { t: 0, kills: [], end: null, next: null, hurt: 0, own: 0 };
      c.events.on('actor:killed', e => L.kills.push({ k: e.killer, v: e.victim, t: c.time })); c.events.on('round:end', e => { L.end ??= c.time; L.res = e; }); c.events.on('match:end', () => { L.match = c.time; });
      for (let i = 0; i < 1200 && g.phase !== 'live'; i++) { g.phaseTimeLeft = Math.min(g.phaseTimeLeft, 0.05); step(); }
      c.events.on('round:start', () => { L.next ??= c.time; });
      const wait = s => { for (let i = 0; i < s * 60; i++) step(); }, foes = c.actors.filter(a => a.team !== pl.team), mates = c.bots.list.filter(a => a.team === pl.team);
      for (const x of c.bots.list) { x.tryFire = () => {}; x.think = () => {}; } wait(3);
      const ph = c.physics, up = (q, h) => new V(q.x, q.y + h, q.z); let pos = null, spot, y = 0, R = 12; // a clear lane of 12 m or less, flat enough
      const free = q => Math.abs(q.y - ph.groundHeight(q.x, q.z, q.y + 0.4, 0.3, 0.01)) < 0.1 && ph._free(q.x, q.y + 0.45, q.z, 0.4, 1.3, null);
      for (R of [12, 9, 6]) for (const x of c.bots.list) for (let i = 0; i < 48 && !pos; i++) {
        const o = x.position, a = i / 48 * 6.283, q = new V(o.x - Math.sin(a) * R, o.y, o.z - Math.cos(a) * R); q.y = ph.groundHeight(q.x, q.z, o.y + 0.6, 0.3, 0.6);
        if (free(o) && Math.abs(q.y - o.y) < 1.5 && free(q) && ph.lineOfSight(up(o, 1.6), up(q, 1.4)) && ph.lineOfSight(up(o, 1.6), up(q, 0.5))) { pos = o.clone(); spot = q; y = a; }
      }
      if (!pos) return 'no lane'; R = pos.distanceTo(spot);
      const duel = (k, v, blade) => { // k shoots v
        const keep = () => { for (const [a, q, yaw] of [[k, pos, y], [v, spot, y + Math.PI]]) if (a.alive) { a.position.copy(q); a.yaw = yaw; if (a.velocity) a.velocity.set(0, 0, 0); } };
        for (let i = 0; i < 100; i++) { keep(); step(); } keep();
        if (blade) { c.combat.applyDamage(v, 999, k, { weapon: 'knife', fromPos: pos.clone() }); step(); return; }
        const o = new V(pos.x, pos.y + 1.6, pos.z), end = new V(v.position.x, v.position.y + 1.35, v.position.z), dir = end.clone().sub(o).normalize();
        if (k.isPlayer) { c.events.emit('weapon:hit', { actor: v, point: end, killed: true, weapon: c.weapon.current, dist: R, distance: R }); c.combat.applyDamage(v, 999, k, { weapon: c.weapon.current, fromPos: o }); c.events.emit('weapon:fire', { origin: o, dir, weapon: c.weapon.current }); }
        else { c.combat.applyDamage(v, 999, k, { weapon: k.weaponId, fromPos: o }); c.events.emit('bot:fire', { bot: k, hit: true, target: v, origin: o, end }); }
        step();
      };
      const gone = a => { a.health = 0; a.alive = false; a.onDeath?.(null); }; // out without a kill
      const plant = () => { Object.assign(g.bomb, { state: 'planted', position: c.world.bombSites[0].center.clone(), site: 'A', timeLeft: 30, carrier: null }); };
      const all = c.actors.slice(); window.__exp = {};
      if (name === 'last') { g.score.us = g.score.them = g.roundsToWin - 1; }
      if (['elim', 'skip', 'last'].includes(name)) { foes.slice(1).forEach(gone); duel(pl, foes[0]); }
      else if (name === 'bot') { gone(pl); foes.slice(1).forEach(gone); duel(mates[0], foes[0]); }
      else if (name === 'spec') { foes.slice(1).forEach(gone); duel(mates[0], foes[0]); }
      else if (name === 'me') { mates.forEach(gone); duel(foes[0], pl); }
      else if (name === 'watch') { foes.slice(2).forEach(gone); gone(foes[1]); duel(foes[0], pl); wait(1); const k = mates[0]; c.combat.applyDamage(foes[0], 999, k, { weapon: k.weaponId, fromPos: k.position }); step(); }
      else if (name === 'bomb') { duel(mates[0], foes[0]); plant(); }
      else if (name === 'time') { duel(mates[0], foes[0]); g.roundTimeLeft = 25; }
      else if (name === 'noshot') { foes.slice(2).forEach(gone); duel(mates[0], foes[0], true); wait(3.3); duel(mates[0], foes[1], true); }
      else if (name === 'none') g.roundTimeLeft = 0.5;
      else if (name === 'planted') { plant(); const atk = foes[0].team === 'ATK'; (atk ? all.filter(a => a.team === 'DEF').slice(1) : foes.slice(1)).filter(a => !a.isPlayer).forEach(gone); g.bomb.timeLeft = 100; if (atk) gone(pl); duel(atk ? foes[0] : pl, atk ? mates.find(a => a.alive) || mates[0] : foes[0]); if (g.phase === 'live') return 'still live'; g.bomb.timeLeft = 4.5; }
      for (let i = 0; i < 60 * 40 && L.end == null; i++) step();
      return L.end == null ? 'round not over: ' + g.phase : null;
    }, name);
    const S = { cams: 0, own: 0, start: null, end: null, sees: 0, n: 0, live: 0 }; let was = false; const done = new Set();
    if (!setup) {
      await p.addStyleTag({ content: '.nv-game { display: block !important; visibility: visible !important; opacity: 1 !important } .nv-kc, .nv-kc * { transition: none !important; }' });
      for (let i = 0; i < 60 * 40; i++) {
        const s = await p.evaluate(skip => {
          const c = window.__ctx, L = window.__L; if (skip) c.input.firePressed = true; const h = c.actors.reduce((s, a) => s + a.health, 0), before = !!c.replay?.round; window.__step(); const K = c.hud.killcam.state, V = window.__THREE.Vector3;
          return { t: c.time - L.end, round: !!c.replay?.round, own: !!K && !K.final, tag: document.querySelector('.nv-kc .tag span').textContent, phase: K?.phase, pt: K?.pt, victim: K?.victim.name, sees: K ? c.physics.lineOfSight(c.camera.position, new V(K.y.x, K.y.y + 1.2, K.y.z)) : false,
            next: L.next != null, over: L.match != null, game: c.game.phase, frozen: before && c.actors.some(a => a.alive && !a.frozen), hurt: before && L.next == null && c.actors.reduce((s, a) => s + a.health, 0) !== h, eye: c.camera.position.distanceTo(c.player.getEyePosition(new V())) };
        }, name === 'skip' && S.start != null && !S.clicked && S.n > 60 ? (S.clicked = true) : false);
        if (s.round && !was) { S.cams++; S.start = s.t; S.tag = s.tag; S.victim = s.victim; } if (s.round) { S.n++; S.sees += s.sees; S.end = s.t; } else if (was) S.gap = s.next ? 'next' : 'live'; was = s.round;
        if (s.own) S.own++; if (s.frozen) S.live++; if (s.hurt) S.hurt = true;
        const tag = s.round && (s.phase === 'flight' ? 'flight' : s.phase === 'hold' && s.pt > 0.3 ? 'hold' : null);
        if (out !== '-' && tag && !done.has(tag)) { done.add(tag); await p.evaluate(() => window.__draw()); await p.screenshot({ path: `${out}/${name}_${tag}.png` }); }
        if (s.next || s.over) { S.next = s.t; S.game = s.game; S.eye = s.eye; break; }
      }
      if (out !== '-') { await p.evaluate(() => { for (let i = 0; i < 20; i++) window.__step(); window.__draw(); }); await p.screenshot({ path: `${out}/${name}_z_next.png` }); }
    }
    const A = await p.evaluate(() => { const c = window.__ctx, V = window.__THREE.Vector3; return { replay: !!c.replay, hold: c.game.replayHold, body: /finalcam/.test(document.body.className), round: c.game.round, hidden: c.bots.list.filter(x => x.alive && !x.model.root.visible).length, team: c.bots.list.filter(x => x.model.team !== x.team).length, last: window.__L.kills.filter(k => k.k).at(-1)?.v.name, reason: window.__L.res?.reason }; });
    const want = !['none', 'last'].includes(name), ok = !setup && !errs.length && !A.replay && !A.hold && !A.body && !A.hidden && !A.team && !S.hurt && S.next != null &&
      (want ? S.cams === 1 && S.victim === A.last && S.gap === 'next' && A.round === 2 && S.live <= 1 && (name === 'watch' ? S.own > 0 : name === 'me' ? !S.own : true) && (name === 'skip' ? S.end - S.start < 1.5 : name === 'watch' || S.sees > 0.6 * S.n) : S.cams === 0 && S.next < 5.2);
    if (!ok) bad++; console.log(ok ? 'OK  ' : 'FAIL', name.padEnd(8), CASES[name], JSON.stringify({ setup, ...S, ...A, errs: [...new Set(errs)].slice(0, 3) }, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v)); await p.close();
  }
  await b.close(); console.log(bad ? bad + ' FAIL' : 'ALL OK'); process.exit(bad ? 1 : 0);
})();
