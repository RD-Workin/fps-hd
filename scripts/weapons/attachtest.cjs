// Attachments of the classes in the real game: numbers, ammo, silencer and bots, modes without classes, player's own replay.
// node scripts/weapons/attachtest.cjs [outdir]   (vite dev server on :5199). Steps the game by hand, draw loop stopped. Exit code 1 on failure.
const { chromium } = require('playwright');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (v, name, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(x)); };
  await p.addInitScript(() => { localStorage.setItem('nova.classes', JSON.stringify({ index: 0, list: [{ primary: 'rifle', attach: { muzzle: 'silencer', optic: 'scope3', grip: 'grip', mag: 'bigmag' } }, { primary: 'vega', attach: { grip: 'grip', optic: 'nope', mag: 'silencer' } }, { primary: 'sniper' }] }));
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Testeur', xp: 1e6, weapons: Object.fromEntries(['rifle', 'vega', 'sniper'].map(w => [w, { kills: 9999 }])) }] })); });
  await p.goto('http://localhost:5199/', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 240000 });
  await p.evaluate(() => { const c = __ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality('low');
    window.step = (n, bots) => { for (let i = 0; i < n; i++) { const dt = 1 / 30; c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.start = m => { if (c.game.started) c.game.stop?.(); c.game.setMode(m); if (m === 'sd' || m === 'comp') c.game.setTeamSizes?.(3, 3); if (c.game.started) c.game.restart(); else c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); step(3); };
    window.live = () => { c.game.phaseTimeLeft = 0.01; for (let k = 0; k < 20 && c.game.phase !== 'live'; k++) step(30); step(25); };
    window.shoot = () => { c.player.frozen = false; c.input.firePressed = true; step(1); };
    window.st = () => { const w = c.weapon; return { cur: w.current, mag: w.mag, size: w.magSize, res: w.reserve, att: w.def.att || null, last: c.player.lastShotTime, quiet: c.player.quietShotTime, t: c.time }; }; });
  const ev = f => p.evaluate(f), shot = async n => { if (!out) return; await ev(() => __ctx.world.render(1 / 30)); await p.screenshot({ path: `${out}/${n}.png` }); };
  let s;
  s = await ev(() => __ctx.weapon.loadout.classes.slice(0, 3).map(c => c.attach)); ok(s[1].grip === 'grip' && !s[1].optic && !s[1].mag && !s[2].muzzle, 'saved classes cleaned', s);
  s = await ev(() => { start('tdm'); return st(); }); ok(s.size === 45 && s.mag === 45 && s.res === 90 && s.att?.muzzle, 'class with everything: 45 rounds', s);
  s = await ev(() => { __ctx.weapon.loadout.edit(0, { attach: { muzzle: 'silencer', optic: 'reddot' } }); step(2); return st(); }); ok(s.size === 30 && s.mag === 30 && s.att.optic === 'reddot', 'changed during the countdown: applied at once', s);
  s = await ev(() => { __ctx.weapon.loadout.select(1); step(2); return st(); }); ok(s.cur === 'vega' && !s.att, 'Vega takes no grip', s);
  await ev(() => { const L = __ctx.weapon.loadout; L.select(0); L.edit(0, { attach: { muzzle: 'silencer', optic: 'holo', grip: 'grip', mag: 'bigmag' } }); live(); }); await shot('jeu_hanche');
  s = await ev(() => { const a = st(); shoot(); return [a, st()]; }); ok(s[1].mag === 44 && s[1].last === s[0].last && s[1].quiet === s[1].t, 'silenced shot: not on the map, heard close by only', s);
  await ev(() => { __ctx.input.aimDown = true; step(30); }); await shot('jeu_visee_holo'); await ev(() => { __ctx.input.aimDown = false; step(30); });
  // the eight optics on the weapon: model there, view centred on it, scopes show their eyepiece only once aimed
  s = await ev(async () => { const w = __ctx.weapon, out = [], mine = w.mine; await new Promise(r => setTimeout(r, 100));
    for (const k of ['reddot', 'reflex', 'cobra', 'holo', 'holo2', 'scope2', 'scope3', 'scope4']) { w.mine = { id: 'rifle', attach: { optic: k } }; w.give('rifle'); step(20); const o = w.viewmodel.dress?.parts[k], n = []; o?.g.traverse(m => { if (m.isMesh) n.push(m); });
      const hip = !!o && o.g.visible && o.g.children[0].visible; __ctx.input.aimDown = true; step(50); const v = o && o.g.getWorldPosition(new __ctx.THREE.Vector3()).applyMatrix4(__ctx.camera.matrixWorldInverse), one = !o?.scope || (!o.g.children[0].visible && o.g.children[1].visible); __ctx.input.aimDown = false; step(40);
      out.push([k, n.length > 5 && hip && one && Math.abs(v.x) < 0.004 && Math.abs(v.y) < 0.004, n.length, v && [v.x, v.y]]); } w.mine = mine; w.give('rifle'); step(40); return out; }); ok(s.every(x => x[1]), 'eight optics: on the weapon, centred when aiming', s);
  // a bot behind a wall hears the silenced shot at 6 m, not at 20 m; a plain shot at 20 m is heard
  s = await ev(() => { const c = __ctx, P = c.player, e = c.bots.list.find(x => x.team !== P.team && x.alive), sees = c.physics.lineOfSight, rnd = [];
    c.physics.lineOfSight = () => false; P.velocity.set(0, 0, 0); P.moveSpeed = 0; const save = c.bots.targetsFor;
    for (const [d, quiet] of [[6, true], [20, true], [20, false]]) { e.position.copy(P.position); e.position.x += d; e.alertT = -100; e.target = null; P.quietShotTime = quiet ? c.time : -100; P.lastShotTime = quiet ? -100 : c.time; for (const o of c.actors) if (o !== P) { o._ls = o.lastShotTime; o.lastShotTime = -100; } const ms = c.actors.filter(o => o !== P && o !== e).map(o => [o, o.alive]); ms.forEach(([o]) => { o.alive = false; }); e.perceive(); ms.forEach(([o, v]) => { o.alive = v; }); rnd.push(e.alertT === c.time); }
    c.physics.lineOfSight = sees; return rnd; }); ok(s.join() === 'true,false,true', 'bots: silencer heard at 6 m, not at 20 m; plain shot at 20 m', s);
  // damage of a silenced shot at 45 m
  s = await ev(() => { const c = __ctx, w = c.weapon, seen = [], ap = c.combat.applyDamage, br = c.bots.raycast, pr = c.physics.raycast; c.combat.applyDamage = (a, d) => { seen.push(d); return false; }; c.physics.raycast = () => null;
    for (const d of [10, 45]) { c.bots.raycast = () => ({ actor: c.bots.list[0], distance: d, point: c.bots.list[0].position.clone(), headshot: false }); w.fire(); } c.combat.applyDamage = ap; c.bots.raycast = br; c.physics.raycast = pr; return seen; });
  ok(Math.abs(s[0] - 30) < 0.01 && Math.abs(s[1] - 30 * (1 - 20 / 130) * 0.8) < 0.01, 'silencer: full damage at 10 m, 20 % less at 45 m', s);
  s = await ev(() => { const w = __ctx.weapon; w.mag = 11; w.startReload(); step(75); const a = w.mag; step(12); w.selectSlot('secondary'); step(5); const q = st(); w.selectSlot('primary'); step(25); return [a, q, st()]; });
  ok(s[0] === 45 || s[2].mag === 45, 'reload fills 45', s); ok(!s[1].att && s[2].att?.mag, 'none on the pistol, still there on the rifle', s);
  s = await ev(() => { const w = __ctx.weapon; w.selectSlot('secondary'); step(2); w.resupply(); w.selectSlot('primary'); step(2); return st(); }); ok(s.mag === 45, 'supply crate: full big magazine', s);
  s = await ev(() => { const w = __ctx.weapon; w.take('kr7', null, true); step(2); const a = st(); w.take('rifle', { mag: 20, reserve: 10 }, true); step(2); return [a, st()]; }); ok(!s[0].att && s[0].size === 30 && s[1].att && s[1].mag === 20, 'weapon picked up: bare; own one taken back: as it was', s);
  // own action replayed through the player's eyes
  s = await ev(async () => { const c = __ctx, w = c.weapon; w.equip('rifle'); step(60); const e = c.bots.list.find(x => x.team !== c.player.team && x.alive); e.position.copy(c.player.position); e.position.z -= 12; e.health = 5; e.protectedUntil = 0; step(30);
    const br = c.bots.raycast, pr = c.physics.raycast; c.physics.raycast = () => null; c.bots.raycast = () => ({ actor: e, distance: 12, point: e.getEyePosition(new c.THREE.Vector3()), headshot: true, part: 'head' }); shoot(); c.bots.raycast = br; c.physics.raycast = pr; step(20);
    w.take('kr7', null, true); step(20); const sounds = [], pl = c.audio.play; c.audio.play = (n, o) => { sounds.push(n); return null; };
    const seen = c.hud.killcam.playBest(), dt = 1 / 30; await new Promise(r => setTimeout(r, 100)); /* HD model of the replay's own kit */ let worn = 0; for (let k = 0; k < 40; k++) { c.hud.update(dt); c.camera.traverseVisible(o => { if (o.name === 'NV-4' && o.parent !== w.viewmodel.rifle.parent) o.traverseVisible(q => { if (q.isMesh && /^holo_/.test(q.name)) worn++; }); }); }
    for (let k = 0; k < 200 && c.hud.killcam.state; k++) c.hud.update(dt); c.audio.play = pl; return { dead: !e.alive, seen, worn: worn > 0, sounds: [...new Set(sounds)] }; });
  ok(s.dead && s.seen && s.worn && s.sounds.includes('silenced') && !s.sounds.includes('rifle'), 'action of the match: own rifle replayed with its attachments and its sound', s);
  for (const m of ['gun', 'comp', 'zombie', 'dom', 'ffa', 'ctf', 'sd']) { s = await p.evaluate(m => { start(m); return st(); }, m); ok(['gun', 'comp'].includes(m) ? !s.att : s.size === 45 && s.att, `mode ${m}: ${['gun', 'comp'].includes(m) ? 'none' : 'worn'}`, s); }
  if (out) { await ev(() => { const L = __ctx.weapon.loadout; start('tdm'); L.edit(0, { attach: { muzzle: 'silencer', optic: 'scope3', grip: 'grip', mag: 'bigmag' } }); }); await shot('jeu_choix'); await ev(() => { live(); __ctx.input.aimDown = true; step(30); }); await shot('jeu_visee_x3'); }
  await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})();
