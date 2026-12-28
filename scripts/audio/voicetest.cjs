// Voices: files and lines, announcer (every mode, order, side), soldiers (who, when, how far), volume.
// node scripts/audio/voicetest.cjs [mode ...]   (vite dev server on :5199). Steps the game by hand, draw loop stopped. The sound
// is not listened to: a line counts when it is really handed to the sound card (audio.play).
const { chromium } = require('playwright');
const only = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); const errs = []; let fails = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  p.on('console', m => { if (m.type() === 'warning' && /\[hud\]|\[audio\]/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.waitForFunction(() => window.__ctx.audio.voices?.ready, null, { timeout: 60000 });
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; c.paused = false;
    Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    c.hud.showMenu(null);
    window.V = c.audio.voices; window.tick = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.game.update(dt); c.audio.update(dt); } };
    window.begin = (mode, live = true) => { c.game.setMode(mode); c.game.setTeamSizes?.(4, 4); c.game.restart?.(); if (!c.game.started) c.game.start(); if (live) for (let i = 0; i < 900 && c.game.phase !== 'live'; i++) { c.paused = false; c.time += 1 / 30; c.game.update(1 / 30); } };
    
    window.lines = f => { const before = V.announcer.waiting; f(); return V.announcer.waiting.filter(l => !before.includes(l)); };
    window.foe = () => c.bots.list.find(x => x.team !== c.player.team && x.alive); window.pal = () => c.bots.list.find(x => x.team === c.player.team && x.alive);
  });
  const ok = (c, m, x) => { if (!c) fails++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const run = (f, a) => p.evaluate(f, a);
  const part = async (name, f) => { if (!only.length || only.includes(name)) { console.log('--', name); await f(); } };
  const wait = ms => p.waitForTimeout(ms); // the voices follow the clock of the sound card, not the one of the game

  await part('files', async () => {
    const s = await run(S => {
      const c = window.__ctx, bad = []; let n = 0; const play = c.audio.play;
      for (const [v, L] of Object.entries(S)) for (const k of Object.keys(L)) for (let i = 0; i < L[k].length; i++) {
        const name = v === 'announcer' ? 'ann:' + k : `vox:${v.slice(7)}:${k}`, h = play(name, { variant: i, bus: v === 'announcer' ? 'ann' : 'vox', gain: 0 }); n++;
        if (!h) { bad.push(name + ' missing'); continue; }
        const d = h.src.buffer.getChannelData(0), N = d.length; let e = 0, m = 0; for (const x of d) { e += x * x; m = Math.max(m, Math.abs(x)); }
        const edge = Math.max(...d.subarray(0, 120).map(Math.abs), ...d.subarray(N - 120).map(Math.abs)); // cut in a silence, not in a word
        if (Math.sqrt(e / N) < 0.05 || m > 1.2 || edge > 0.03 || N / 24000 > 4) bad.push([name, i, +Math.sqrt(e / N).toFixed(3), +m.toFixed(2), +edge.toFixed(3), +(N / 24000).toFixed(2)]);
        h.src.stop();
      }
      return { n, bad, state: c.audio.ac.state };
    }, require('../../src/audio/voiceSprites.json'));
    ok(s.state === 'running' && s.n > 200 && !s.bad.length, `${s.n} lines loaded, loud enough, cut in the silences`, s);
  });

  await part('order', async () => {
    let s = await run(() => { window.begin('tdm'); V.announcer.update(); const L = window.lines(() => { V.announcer.say('zoneLostA', { about: 'zoneA' }); V.announcer.say('zoneTakenA', { about: 'zoneA' }); V.announcer.say('nukeEnemy', { prio: 4 }); }); return L; });
    ok(s.join() === 'zoneTakenA,nukeEnemy', 'a newer line on the same subject replaces the older one', s);
    await wait(3000); await run(() => V.announcer.update()); await wait(100);
    s = await run(() => { V.announcer.update(); return { last: V.announcer.last, left: V.announcer.waiting }; });
    ok(s.last === 'nukeEnemy' && s.left.includes('zoneTakenA') && !s.left.includes('nukeEnemy'), 'the most important one first, one at a time', s);
    await wait(4500); s = await run(() => { V.announcer.update(); return { last: V.announcer.last, left: V.announcer.waiting }; });
    ok(s.last === 'nukeEnemy' && !s.left.length, 'a line that comes too late is dropped', s);
    s = await run(() => { __ctx.audio.setVoiceVolume(0); const n = V.announcer.last; V.announcer.say('overtime'); V.announcer.update(); const r = [n, V.announcer.last, V.callouts.shout(window.pal(), 'reload')]; __ctx.audio.setVoiceVolume(1); return r; });
    ok(s[0] === s[1] && s[2] === false, 'volume of the voices at 0: nobody speaks', s);
  });

  await part('dom', async () => {
    const s = await run(() => {
      window.begin('dom'); const c = __ctx, E = c.events, Z = c.game.zones, me = c.player.team, them = me === 'ATK' ? 'DEF' : 'ATK', r = {};
      Z[0].owner = me; r.taken = window.lines(() => E.emit('zone:captured', { zone: Z[0], team: me }));
      r.attacked = window.lines(() => E.emit('zone:attacked', { zone: Z[1], team: them })); r.ours = window.lines(() => E.emit('zone:attacked', { zone: Z[2], team: me }));
      Z[1].owner = null; r.lost = window.lines(() => E.emit('zone:neutral', { zone: Z[1], team: them, from: me }));
      Z[1].owner = them; r.after = window.lines(() => E.emit('zone:captured', { zone: Z[1], team: them }));
      Z[2].owner = them; r.enemy = window.lines(() => E.emit('zone:captured', { zone: Z[2], team: them }));
      Z[0].owner = them; r.none = window.lines(() => E.emit('zone:captured', { zone: Z[0], team: them }));
      r.drone = window.lines(() => E.emit('drone:launch', { actor: window.foe() })); r.drone2 = window.lines(() => E.emit('drone:launch', { actor: window.pal() }));
      r.strike = window.lines(() => E.emit('strike:call', { actor: window.foe() })); r.ready = window.lines(() => E.emit('streak:ready', { id: 'drone' }));
      return r;
    });
    ok(s.taken.includes('zoneTakenA') && s.attacked.join() === 'zoneAttackedB' && !s.ours.length, 'zone taken, zone attacked, nothing when we attack', s);
    ok(s.lost.join() === 'zoneLostB' && !s.after.length && s.enemy.join() === 'zoneEnemyC' && s.none.join() === 'noZones', 'zone lost told once, zone of the enemy, all of them', s);
    ok(s.drone.join() === 'droneEnemy' && s.drone2.join() === 'droneAlly' && s.strike.join() === 'strikeEnemy' && s.ready.join() === 'readyDrone', 'drone and strike of each side, reward ready', s);
  });

  await part('sd', async () => {
    const s = await run(() => {
      const c = __ctx, r = {}; r.start = window.lines(() => window.begin('sd')); const G = c.game, E = c.events; r.side = c.player.team;
      for (const x of c.bots.list) if (x.team !== c.player.team && x !== window.foe()) x.alive = false;
      r.one = window.lines(() => { E.emit('actor:killed', { killer: null, victim: null }); window.tick(); });
      for (const x of c.bots.list) if (x.team === c.player.team) x.alive = false; r.alone = window.lines(() => { E.emit('actor:killed', {}); window.tick(); });
      G.roundTimeLeft = 30.01; window.tick(); r.time = V.announcer.waiting.includes('thirty') || V.announcer.last === 'thirty';
      r.bomb = window.lines(() => E.emit('bomb:planted', { site: 'B', actor: window.foe() }));
      r.end = window.lines(() => E.emit('round:end', { weWon: false, matchOver: false })); r.over = window.lines(() => { E.emit('round:end', { weWon: true, matchOver: true }); E.emit('match:end', { weWon: true }); }); r.after = window.lines(() => V.announcer.say('overtime'));
      return r;
    });
    ok(s.start.includes(s.side === 'ATK' ? 'attack' : 'defend') && s.one.includes('lastEnemy') && s.alone.includes('lastAlive') && s.time, 'orders, last enemy, last alive, thirty seconds', s);
    ok(s.bomb.join() === 'bombB' && s.end.join() === 'roundLost' && s.over.join() === 'victory' && !s.after.length, 'bomb, round lost, match won and then silence', s);
  });

  await part('others', async () => {
    const s = await run(() => {
      const c = __ctx, E = c.events, r = {};
      r.ctf = window.lines(() => window.begin('ctf')); const me = c.player.team, them = me === 'ATK' ? 'DEF' : 'ATK';
      r.stolen = window.lines(() => E.emit('flag:taken', { team: me, actor: window.foe() })); r.mine = window.lines(() => E.emit('flag:taken', { team: them, actor: c.player }));
      r.cap = window.lines(() => E.emit('flag:captured', { weScored: true })); r.back = window.lines(() => E.emit('flag:returned', { team: me }));
      for (const m of ['tdm', 'ffa', 'gun', 'inf', 'zombie']) r[m] = window.lines(() => window.begin(m, false));
      r.wave = window.lines(() => E.emit('zombie:wave', { wave: 2 })); r.lost = window.lines(() => E.emit('match:end', { weWon: false }));
      window.begin('inf'); r.first = window.lines(() => E.emit('inf:first', { actor: c.player, count: 1 })); r.last = window.lines(() => E.emit('inf:last', { actor: window.pal() || c.bots.list[0] }));
      window.begin('gun'); r.gunLast = window.lines(() => { E.emit('gun:level', { actor: c.bots.list[0], last: true }); E.emit('gun:level', { actor: c.bots.list[0], last: true }); }); r.gunEnd = window.lines(() => E.emit('match:end', { weWon: false }));
      window.begin('tdm'); c.spectator.on = true; r.spec = window.lines(() => { E.emit('drone:launch', { actor: window.foe() }); E.emit('match:end', { weWon: false }); }); c.spectator.on = false;
      return r;
    });
    ok(['ctf', 'tdm', 'ffa', 'gun', 'inf', 'zombie'].every(m => s[m].includes(m)), 'every mode is introduced', s);
    ok(s.stolen.join() === 'flagStolen' && s.mine.join() === 'flagMine' && s.cap.includes('flagWon') && s.back.join() === 'flagOursBack', 'flags', s);
    ok(s.wave.includes('wave') && s.lost.join() === 'overrun' && s.first.includes('infMe') && s.last.join() === 'infLast' && s.gunLast.join() === 'gunLastEnemy' && s.gunEnd.join() === 'over', 'zombies, infection, Course aux armes', s);
    ok(s.spec.join() === 'over', 'spectator: only what is true for both sides', s);
  });

  await part('soldiers', async () => {
    const s = await run(async () => {
      window.begin('tdm'); const c = __ctx, C = V.callouts, P = c.player, r = {}, sleep = ms => new Promise(f => setTimeout(f, ms));
      const us = c.bots.list.filter(x => x.team === P.team), them = c.bots.list.filter(x => x.team !== P.team), put = (x, d) => x.position.set(P.position.x + d, P.position.y, P.position.z);
      c.camera.position.copy(P.position).y += 1.6; c.camera.updateMatrixWorld(true);
      const calm = async () => { await sleep(2600); c.events.emit('round:start', { round: 2 }); for (const x of c.bots.list) { x.reloadT = -1; x.target = null; x.health = 100; x.lastKnownT = x.targetSeenAt = -1e9; } C.update(1); }; // everybody quiet, turns reset
      us.forEach((x, i) => put(x, 4 + i)); them.forEach((x, i) => put(x, 200 + i)); r.voices = [new Set(us.map(C.voiceOf)), new Set(them.map(C.voiceOf))].map(x => [...x]);
      await calm(); let n = C.count; us[0].reloadT = 0; C.update(1); r.quiet = C.count - n; // nobody in sight: a magazine topped up
      await calm(); n = C.count; us[0].lastKnownT = c.time; us[0].reloadT = 0; C.update(1); r.reload = [C.count - n, C.last?.line, C.last?.bot === us[0]];
      us[1].lastKnownT = c.time; us[1].reloadT = 0; C.update(1); r.turn = C.count - n; // the second one keeps quiet
      await calm(); n = C.count; us[0].target = them[0]; them[0].weapon = 'rifle'; C.update(1); r.seen = [C.count - n, C.last.line];
      await calm(); c.time += 7; n = C.count; us[1].target = them[0]; them[0].weapon = 'sniper'; C.update(1); r.sniper = [C.count - n, C.last.line];
      await calm(); n = C.count; put(them[1], 60); put(them[2], 61); them[1].lastKnownT = c.time; them[1].reloadT = 0; C.update(1); r.far = C.count - n;
      await calm(); n = C.count; put(them[1], 10); put(them[2], 12); them[1].lastKnownT = c.time; them[1].reloadT = 0; C.update(1); r.close = [C.count - n, C.last.line, C.last.bot === them[1]];
      await calm(); n = C.count; c.replay = { mute: true }; us[0].lastKnownT = c.time; us[0].reloadT = 0; C.update(1); r.replay = C.count - n; c.replay = null;
      await calm(); n = C.count; c.events.emit('friendly:fire', { attacker: P, target: us[0] }); r.ff = [C.count - n, C.last.line];
      await calm(); n = C.count; us[0].melee = true; c.events.emit('friendly:fire', { attacker: P, target: us[0] }); r.melee = C.count - n; us[0].melee = false;
      return r;
    });
    ok(s.voices[0].every(v => !s.voices[1].includes(v)) && s.voices[0].length > 1, 'our voices are not theirs', s.voices);
    ok(s.quiet === 0 && s.reload.join() === '1,reload,true' && s.turn === 1, 'reload told in a fight only, one at a time', s);
    ok(s.seen.join() === '1,contact' && s.sniper.join() === '1,sniper', 'enemy seen, sniper seen', s);
    ok(s.far === 0 && s.close.join() === '1,reload,true', 'an enemy who reloads is heard close by only', s);
    ok(s.replay === 0 && s.ff.join() === '1,friendly' && s.melee === 0, 'silent behind the killcam, friendly fire, infected silent', s);
  });

  await part('match', async () => { // bots fighting for real, a minute and a half of game: how much do they talk?
    const s = await run(async () => {
      const c = __ctx, n0 = V.callouts.count, said = {}; c.game.setMode('dom'); c.game.setTeamSizes(8, 8); c.game.restart(); const n = 90; let ann = 0, last = V.announcer.last;
      for (let k = 0; k < n; k++) {
        for (let i = 0; i < 30; i++) { c.paused = false; c.time += 1 / 30; c.bots.update(1 / 30); c.game.update(1 / 30); c.streaks.update(1 / 30); c.camera.position.copy(c.bots.list[0].position).y += 1.6; c.camera.updateMatrixWorld(true); const m = V.callouts.count; c.audio.update(1 / 30); if (V.callouts.count > m) said[V.callouts.last.line] = (said[V.callouts.last.line] || 0) + 1; if (V.announcer.last !== last) { ann++; last = V.announcer.last; said['A:' + last] = 1; } }
        await new Promise(f => setTimeout(f, 250));
      }
      return { bots: V.callouts.count - n0, ann, said, phase: c.game.phase };
    });
    ok(s.bots > 0 && s.ann > 0, `a real fight: ${s.bots} shouts, ${s.ann} announcements`, s); console.log('    ', JSON.stringify(s.said));
  });
  ok(!errs.length, 'no error', errs.slice(0, 4));
  console.log(fails ? `${fails} FAILED` : 'ALL OK'); await b.close(); process.exit(fails ? 1 : 0);
})();
