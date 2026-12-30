// Attachments of the classes in the real game: numbers, ammo, silencer and bots, modes without classes, player's own replay.
// node scripts/weapons/attachtest.cjs [outdir]   (vite dev server on :5199). Steps the game by hand, draw loop stopped. Exit code 1 on failure.
const { chromium } = require('playwright');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (v, name, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v ? '' : JSON.stringify(x)); };
  await p.addInitScript(() => { localStorage.setItem('nova.classes', JSON.stringify({ index: 0, list: [{ primary: 'rifle', perk1: 'sprinteur', attach: { muzzle: 'silencer', optic: 'scope3', grip: 'grip', mag: 'bigmag' } }, { primary: 'vega', attach: { grip: 'grip', optic: 'nope', mag: 'silencer' } }, { primary: 'sniper' }] }));
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Testeur', xp: 1e6, weapons: Object.fromEntries(['rifle', 'vega', 'sniper', 'p9'].map(w => [w, { kills: 9999 }])) }] })); });
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 240000 });
  await p.evaluate(() => { const c = __ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality('low');
    window.step = (n, bots) => { for (let i = 0; i < n; i++) { const dt = 1 / 30; c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.start = m => { if (c.game.started) c.game.stop?.(); c.game.setMode(m); if (m === 'sd') c.game.setTeamSizes?.(3, 3); if (c.game.started) c.game.restart(); else c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); step(3); };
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
  // the other places: what each part changes, measured on the weapon
  s = await ev(async () => { const c = __ctx, w = c.weapon, P = c.player, add = P.addRecoil, mine = w.mine, wear = (id, attach) => { w.mine = { id, attach }; w.give(id); step(40); return w.def; }, rnd = Math.random; P.velocity.set(0, 0, 0);
    const kick = () => { let up = 0, side = 0; P.addRecoil = (a, b) => { up += a; side += Math.abs(b); }; Math.random = () => 0.9; w.shotIndex = 0; for (let i = 0; i < 6; i++) w.fire(); P.addRecoil = add; Math.random = rnd; w.shotIndex = 0; step(60); return [up, side]; };
    const hurt = d => { const ap = c.combat.applyDamage, br = c.bots.raycast, pr = c.physics.raycast; let n = 0; c.combat.applyDamage = (a, x) => { n = x; return false; }; c.physics.raycast = () => null; c.bots.raycast = () => ({ actor: c.bots.list[0], distance: d, point: c.bots.list[0].position.clone(), headshot: false }); w.fire(); c.combat.applyDamage = ap; c.bots.raycast = br; c.physics.raycast = pr; return n; };
    const load = () => { w.mag = 5; w.reserve = 90; w.startReload(); let n = 0; while (w.reloading && n < 200) { step(1); n++; } return n / 30; }, o = {};
    wear('rifle', {}); const k0 = kick(), h0 = hurt(40), l0 = load(), s0 = w.spread;
    wear('rifle', { muzzle: 'comp' }); let k = kick(); o.comp = [k[0] / k0[0], k[1] / k0[1]]; wear('rifle', { muzzle: 'brake' }); k = kick(); o.brake = [k[0] / k0[0], k[1] / k0[1]];
    wear('rifle', { grip: 'bipod' }); k = kick(); o.stand = k[0] / k0[0]; Object.defineProperty(c.input, 'crouch', { get: () => true, configurable: true }); k = kick(); o.bipod = k[0] / k0[0]; o.legs = w.viewmodel.dress.legs.rotation.x; delete c.input.crouch;
    wear('rifle', { muzzle: 'barrel' }); o.barrel = hurt(40) / h0; wear('rifle', { muzzle: 'hider' }); const t = c.time; w.fire(); o.hider = [P.lastShotTime === t, P.noFlash, w.viewmodel.flash.visible];
    wear('rifle', { mag: 'fastmag' }); o.fast = load() / l0; wear('rifle', { mag: 'twinmag' }); o.twin = [load() / l0, load() / l0, load() / l0];
    wear('rifle', { side: 'laser' }); step(5); o.laser = w.spread / s0; const dot = c.scene.getObjectByName('laser-dot'); o.dot = dot.visible; c.input.aimDown = true; step(40); o.aimed = dot.visible; c.input.aimDown = false; step(40);
    const parts = []; for (const [id, f] of Object.entries((await import('/src/weapon/attachments.js')).FITS)) { w.prepare(id); await new Promise(r => setTimeout(r, 30)); for (const q of f) { const slot = (await import('/src/weapon/attachments.js')).ATTACH[q].slot; w.mine = { id, attach: { [slot]: q } }; w.give(id); const D = w.viewmodel.dress, v = D && [].concat(D.parts[q] || D.mags?.[q] || (q === 'bigmag' ? { visible: true, children: [1] } : [])).map(x => x.g || x); if (!v?.length || v.some(x => !x.visible || !x.children.length)) parts.push(id + ':' + q); } }
    o.missing = parts; w.mine = mine; w.give('rifle'); step(40); return o; });
  const near = (a, b) => Math.abs(a - b) < 0.04;
  ok(near(s.comp[0], 0.7) && near(s.comp[1], 1) && near(s.brake[0], 0.85) && near(s.brake[1], 0.5), 'compensator and brake: recoil', s); ok(near(s.stand, 1) && near(s.bipod, 0.4) && s.legs < -1, 'bipod: helps and opens crouched only', s);
  ok(s.barrel > 1.05, 'long barrel: more damage at 40 m', s); ok(s.hider[0] && s.hider[1] && !s.hider[2], 'flash hider: no flash, still heard', s); ok(near(s.fast, 0.8) && near(s.twin[0], 0.5) && near(s.twin[1], 1) && near(s.twin[2], 0.5), 'loop and paired magazines: reload', s);
  ok(near(s.laser, 0.65) && s.dot && !s.aimed, 'laser: tighter from the hip, dot gone when aiming', s); ok(!s.missing.length, 'every part is there on every weapon that takes it', s.missing);
  s = await ev(() => { const L = __ctx.weapon.loadout, w = __ctx.weapon; start('tdm'); L.edit(0, { secondary: 'p9', attach2: { muzzle: 'silencer', side: 'micro', mag: 'bigmag', optic: 'reddot' } }); step(2); live(); w.selectSlot('secondary'); step(40); const a = st(); w.selectSlot('primary'); step(40); return [a, st().cur]; });
  ok(s[0].cur === 'p9' && s[0].size === 30 && s[0].mag === 30 && s[0].att?.muzzle === 'silencer' && !s[0].att.optic && s[1] === 'rifle', 'pistol of the class with its own attachments', s);
  for (const m of ['gun', 'zombie', 'dom', 'ffa', 'ctf', 'sd']) { s = await p.evaluate(m => { start(m); return st(); }, m); ok(m === 'gun' ? !s.att : s.size === 45 && s.att, `mode ${m}: ${m === 'gun' ? 'none' : 'worn'}`, s); }
  if (out) { await ev(() => { const L = __ctx.weapon.loadout; start('tdm'); L.edit(0, { attach: { muzzle: 'silencer', optic: 'scope3', grip: 'grip', mag: 'bigmag' } }); }); await shot('jeu_choix'); await ev(() => { live(); __ctx.input.aimDown = true; step(30); }); await shot('jeu_visee_x3'); }
  await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
})();
