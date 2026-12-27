// Course aux armes: node scripts/game/guntest.cjs [outdir|-] [parts]   parts: rules,ui,match   (vite dev server on :5199)
// rules: ladder, one real shot, weapons kept at the respawn, nothing but the imposed weapon, other modes untouched after it.
// ui: menu and in-game screenshots. match: 3 whole matches between bots (player hidden), time and weapon of the winner.
// Steps the game by hand, draw loop stopped. Exit code 1 on failure.
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [out = '-', parts = 'rules,ui,match'] = process.argv.slice(2), P = parts.split(','), pics = out !== '-'; if (pics) fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => localStorage.setItem('nova.hud', JSON.stringify({ quality: 'medium', fbots: 11 })));
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); }); // otherwise the menu asks who is playing
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = __ctx; window.requestAnimationFrame = () => 0; window.__lock = false; Object.defineProperty(c.input, 'locked', { get: () => window.__lock, configurable: true });
    window.step = (n, bots = false, hud = true) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.grenades.update(dt); c.streaks?.update(dt); c.effects?.update?.(dt); if (hud) c.hud.update(dt); c.input.endFrame(); } };
    window.kill = (who, by, weapon) => { who.protectedUntil = 0; return c.combat.applyDamage(who, 999, by, { weapon }); };
    window.foe = () => c.bots.list.find(x => x.alive);
    window.state = () => ({ mode: c.game.mode, phase: c.game.phase, cur: c.weapon.current, score: c.game.scoreOf?.(c.player), slots: { ...c.weapon.slots } });
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (!pics) return; await ev(() => { __ctx.world.render(1 / 60); }); await p.screenshot({ path: `${out}/${n}.png`, timeout: 90000 }); };
  const start = m => ev(m => { const c = __ctx; c.game.setMode(m); if (c.game.started) c.game.restart(); else c.game.start(); __lock = true; c.hud.showMenu(null); step(3); }, m);
  const live = () => ev(() => { for (let i = 0; i < 40 && __ctx.game.phase === 'freeze'; i++) step(10); });

  if (P.includes('ui')) {
    await p.click('.lk-mode'); await p.click('.nv-fams [data-fam=solo]'); await p.click('.nv-modes [data-v=gun]'); await p.click('[data-set=map] .on'); await p.waitForTimeout(1200);
    ok('menu: mode selected, no weapon choice', await ev(() => __ctx.game.mode === 'gun' && document.querySelector('.lk-arms').disabled)); if (pics) await p.screenshot({ path: `${out}/1_menu.png` });
  }
  await start('gun'); let s = await ev(() => state()); const L = await ev(() => __ctx.game.ladder);
  ok('12 different weapons', new Set(L).size === 12 && await ev(L => L.every(id => __ctx.weapon.defs[id]), L));
  ok('everybody starts with the first one', s.cur === L[0] && await ev(() => __ctx.bots.list.every(b => b.weaponId === __ctx.game.ladder[0])), s);
  await ev(() => step(30)); await shot('2_debut'); await live();
  if (P.includes('rules')) {
    ok('no choice of class, no second weapon, no frag, no streaks', await ev(() => { const c = __ctx; dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); step(2); return !c.classMenu.available && c.weapon.current === c.game.ladder[0] && !c.weapon.slots.secondary && c.grenades.inventory(c.player).frag === 0 && c.bots.list.every(b => !c.grenades.inventory(b).frag) && !c.streaks.enabled; }));
    ok('menu choice ignored', await ev(() => { __ctx.weapon.loadout.setPrimary('sniper'); __ctx.weapon.loadout.setPrimary('rifle'); step(2); return __ctx.weapon.current === __ctx.game.ladder[0]; }));
    // a real shot, for every weapon: enemy put 6 m ahead in the open, trigger pulled until he falls
    const r = await ev(() => {
      const c = __ctx, res = [];
      for (let i = 0; i < 11; i++) {
        const id = c.game.ladder[i], v = foe(), pl = c.player; if (c.weapon.current !== id) { res.push(`${i}: ${c.weapon.current} instead of ${id}`); break; }
        const d = new c.THREE.Vector3(); let hit = false;
        for (const x of c.bots.list) if (x !== v) x.position.y = -50;
        for (let k = 0; k < 16 && !hit; k++) { const a = k * Math.PI / 8; d.set(-Math.sin(a), 0, -Math.cos(a)); const o = pl.getEyePosition(new c.THREE.Vector3()); if (c.physics.raycast(o, d, 7)) continue; pl.yaw = a; hit = true; }
        v.position.copy(pl.position).addScaledVector(d, 5); v.protectedUntil = 0; v.model.pose(v.poseState(0)); c.scene.updateMatrixWorld(); v.updateHitboxes?.();
        const h = v.hb.head.clone().lerp(v.hb.hips, 0.4), e = pl.getEyePosition(new c.THREE.Vector3()); pl.pitch = Math.atan2(h.y - e.y, Math.hypot(h.x - e.x, h.z - e.z)); pl.yaw = Math.atan2(-(h.x - e.x), -(h.z - e.z));
        step(25); let n = 0; while (v.alive && n++ < 300) { pl.recoilPitch = pl.recoilYaw = 0; if (c.weapon.mag > 0 && !c.weapon.reloading) { c.input.firePressed = true; c.input.fireDown = true; } step(1); c.input.fireDown = false; }
        step(2); if (v.alive) { res.push(`${id}: no kill`); break; }
      }
      return { res, s: state() };
    });
    ok('one real kill with each of the first 11 weapons gives the next', !r.res.length && r.s.cur === L[11] && r.s.score === 11, r);
    await ev(() => step(5));
    s = await ev(() => { const c = __ctx; kill(c.player, foe()); step(5); const dead = !c.player.alive && !c.classMenu.available; for (let i = 0; i < 30 && !c.player.alive; i++) step(10); step(2); return { dead, ...state() }; });
    ok('death: no picker, same weapon and score back', s.dead && s.cur === L[11] && s.score === 11, s);
    ok('12th kill wins', await ev(() => { const c = __ctx; kill(foe(), c.player); step(3); return c.game.phase === 'over' && c.game.winner === c.player && c.game.lastResult.weWon; }));
    await start('gun'); await live();
    ok('restart from the first weapon', await ev(() => { const c = __ctx; return c.weapon.current === c.game.ladder[0] && c.game.scoreOf(c.player) === 0 && c.bots.list.every(b => b.weaponId === c.game.ladder[0]); }));
    ok('two kills in one blast: two weapons', await ev(() => { const c = __ctx; kill(foe(), c.player); kill(foe(), c.player); step(2); return c.weapon.current === c.game.ladder[2]; }));
    ok('knife: no weapon won, the victim goes back one, never below the first', await ev(() => {
      const c = __ctx, g = c.game, v = foe(), o = c.bots.list.filter(x => x !== v), lv = () => [g.scoreOf(c.player), g.scoreOf(v)], back = () => { step(130); for (let i = 0; i < 90 && !v.alive; i++) step(5); step(2); }, res = [];
      const was = g.scoreOf(v); for (let i = 0; i < 2; i++) { const x = o.find(q => q.alive); kill(x, v); } step(2); const me = g.scoreOf(c.player), gun = c.weapon.current;
      kill(v, c.player, 'knife'); step(2); res.push(...lv()); back(); const w = v.weaponId; kill(v, c.player, 'knife'); back(); res.push(...lv()); for (let i = 0; i < 2; i++) { kill(v, c.player, 'knife'); back(); } res.push(...lv());
      return was === 0 && res.join() === [me, 1, me, 0, me, 0].join() && w === g.ladder[1] && v.weaponId === g.ladder[0] && c.weapon.current === gun && c.player.alive;
    }));
    ok('knife at the last weapon does not win', await ev(() => { const c = __ctx, g = c.game; while (g.scoreOf(c.player) < 11) { const v = foe(); if (v) kill(v, c.player); else step(20); } step(140); kill(foe(), c.player, 'knife'); step(3); const live = g.phase === 'live' && g.scoreOf(c.player) === 11; g.restart(); for (let i = 0; i < 60 && g.phase === 'freeze'; i++) step(10); return live && g.scoreOf(c.player) === 0; }));
    ok('a bot moves up too', await ev(() => { const c = __ctx, k = foe(); kill(c.bots.list.find(x => x !== k && x.alive), k); step(2); return k.weaponId === c.game.ladder[1]; }));
    ok('killcam shows the weapon of the kill', await ev(() => { const c = __ctx, k = foe(), was = k.weaponId; kill(c.player, k, was); step(50); const el = document.querySelector('.is-killcam'); return k.weaponId !== was && !!el && document.body.innerText.toUpperCase().includes(c.weapon.defs[was].name.toUpperCase()); }));
    await ev(() => { __ctx.game.started = false; }); await start('ffa'); await live(); s = await ev(() => ({ ...state(), streaks: __ctx.streaks.enabled, target: __ctx.game.scoreToWin }));
    ok('Mêlée générale after it: chosen weapon, pistol, streaks, 2000 points', s.mode === 'ffa' && s.cur === 'rifle' && s.slots.secondary === 'p9' && s.streaks && s.target === 2000, s);
    await ev(() => { __ctx.game.started = false; });
  }
  if (P.includes('ui')) {
    await start('gun'); await live();
    await ev(() => { const c = __ctx, B = c.bots.list, dead = k => B.find(x => x !== k && x.alive); for (let i = 0; i < 5; i++) kill(foe(), c.player); for (let i = 0; i < 7; i++) { kill(dead(B[0]), B[0]); step(140, false, false); } kill(foe(), c.player); step(20); });
    await shot('3_en_jeu'); await p.keyboard.down('Tab'); await ev(() => step(3)); await shot('4_tableau'); ok('Tab: weapon of everybody', /EN MAIN/i.test(await p.innerText('.nv-sb.on'))); await p.keyboard.up('Tab'); await ev(() => step(2));
    await ev(() => { const c = __ctx, k = c.bots.list[0]; for (let i = 0; i < 4; i++) { kill(c.bots.list.find(x => x !== k && x.alive), k); step(140, false, false); } step(20); }); await shot('5_dernier_adverse');
    await ev(() => { const c = __ctx; c.hud.showMenu('pause'); }); await p.waitForTimeout(500); await shot('6_pause'); ok('pause: weapons done', /6 \/ 12/.test(await p.innerText('.nv-pause')));
    await ev(() => { const c = __ctx; c.hud.showMenu(null); const k = c.bots.list[0]; kill(c.bots.list.find(x => x !== k && x.alive), k); step(3); }); await p.waitForTimeout(4200);
    await ev(() => __ctx.hud.showMenu('end')); await p.waitForTimeout(500); await shot('7_fin'); await p.click('[data-act=scores]'); await shot('8_tableau_final'); ok('final board', /VAINQUEUR/.test(await p.innerText('.nv-sb-end'))); await p.keyboard.press('Escape'); ok('defeat screen', /6\s*—\s*12/.test(await p.innerText('.nv-result')), await p.innerText('.nv-result'));
    await ev(() => { __ctx.game.started = false; });
  }
  if (P.includes('match')) for (let m = 0; m < 3; m++) {
    await start('gun'); await live();
    const r = await ev(async () => {
      const c = __ctx, g = c.game, at = [], off = c.events.on('gun:level', e => { if (at[e.level] == null) at[e.level] = Math.round(g.elapsed); });
      c.player.position.y = -60; for (let i = 0; i < 900 && g.phase === 'live'; i++) { c.player.protectedUntil = 1e9; c.player.velocity.set(0, 0, 0); c.player.position.y = -60; step(30, true, false); await new Promise(r => setTimeout(r, 0)); }
      off?.(); return { over: g.phase === 'over', time: Math.round(g.elapsed), winner: g.winner?.name, firstAt: at.map((t, i) => `${g.ladder[i]} ${t}`), top: g.standings().slice(0, 5).map(a => g.scoreOf(a)) };
    });
    ok(`match ${m + 1}: ${JSON.stringify(r)}`, r.over && r.winner);
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.message.slice(0, 800)); process.exit(1); });
