// Weapons of the dead picked up with E, in every mode; none in Zombies and Course aux armes; Compétitif: see dropstest.cjs.
// node scripts/weapons/pickuptest.cjs [outdir] ['' | map] [modes: sd,tdm,dom,ffa,ctf,rest]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const [out, map, only] = process.argv.slice(2), modes = only ? only.split(',') : ['sd', 'tdm', 'dom', 'ffa', 'ctf', 'rest'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  // map: ?carte=<id> (world/maps/index.js)
  await p.goto('http://localhost:5199/' + (map ? '?carte=' + map : ''), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => { const c = window.__ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality('low'); });
  const step = (n, shot) => p.evaluate(([n, shot]) => {
    const c = window.__ctx, dt = 1 / 30;
    for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); c.weapon.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); }
    if (shot) c.world.render(dt);
  }, [n, shot]);
  const st = () => p.evaluate(() => { const c = window.__ctx, w = c.weapon, e = document.querySelector('.nv-pickup'); return { mode: c.game.mode, ph: c.game.phase, alive: c.player.alive, cur: w.current, mag: w.mag, res: w.reserve,
    slots: { ...w.slots }, drops: c.game.drops.list.map(d => d.id), prompt: e.classList.contains('on') ? e.textContent.replace(/^.*}/s, '').trim() : null }; });
  let bad = 0; const ok = (c, m, x) => { if (!c) bad++; console.log(c ? 'OK  ' : 'FAIL', m, c ? '' : JSON.stringify(x)); };
  const key = code => p.evaluate(code => dispatchEvent(new KeyboardEvent('keydown', { code })), code);
  // an enemy carrying `id` (7 rounds left), 1.8 m in front of the player and facing him, is killed; look() then aims at the weapon
  const kill = id => p.evaluate(id => { const c = window.__ctx, pl = c.player, foe = c.bots.list.find(b => b.alive && (b.ffa || b.team !== pl.team)), y = pl.yaw;
    const pos = pl.position.clone(); pos.x -= Math.sin(y) * 1.8; pos.z -= Math.cos(y) * 1.8;
    foe.spawn(pos, y + Math.PI, foe.team); foe.setWeapon(id); foe.mag = 7; foe.protectedUntil = 0; c.combat.applyDamage(foe, 999, pl, { part: 'torso' }); return !foe.alive; }, id);
  const look = () => p.evaluate(() => { const c = window.__ctx, pl = c.player, d = c.game.drops.list.at(-1); if (!d) return; const e = pl.getEyePosition(c.camera.position.clone()), q = d.g.position;
    pl.yaw = Math.atan2(e.x - q.x, e.z - q.z); pl.pitch = Math.atan2(q.y - e.y, Math.hypot(e.x - q.x, e.z - q.z)); });
  const start = async m => {
    await p.evaluate(m => { const c = window.__ctx; c.weapon.loadout.setPrimary('rifle'); c.game.setMode(m); c.game.setTeamSizes?.(3, 6); if (c.game.started) c.game.restart(); else c.game.start(); document.querySelector('.nv-menu')?.classList.remove('on'); }, m);
    await step(2); await p.evaluate(() => { window.__ctx.game.phaseTimeLeft = 0.01; }); for (let k = 0; k < 20 && (await st()).ph !== 'live'; k++) await step(5);
  };
  let s;
  for (const m of modes.filter(m => m !== 'rest')) {
    await start(m); s = await st(); ok(s.mode === m && s.ph === 'live' && !s.drops.length, `${m}: live, nothing on the ground`, s);
    await p.evaluate(() => { const w = window.__ctx.weapon; w.mag = 11; w.reserve = 44; });
    await kill('kr7'); await step(45); await look(); await step(2, !!out); s = await st();
    ok(s.drops.join() === 'kr7' && /RAMASSER KR-7 \(LÂCHER NV-4\)/.test(s.prompt || ''), `${m}: enemy weapon on the ground, prompt`, s);
    await p.evaluate(() => { document.body.classList.remove('nv-menuopen'); document.querySelector('.nv-hud.is-mainmenu')?.classList.remove('is-mainmenu'); }); // started without the menu
    const box = await p.evaluate(() => { const e = document.querySelector('.nv-pickup'), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: c.visibility, op: c.opacity, z: c.zIndex, top: document.elementsFromPoint(640, r.y + r.height / 2).slice(0, 4).map(o => o.className || o.id || o.tagName) }; });
    ok(box.vis === 'visible' && box.op === '1' && box.w > 100 && box.w < 700 && Math.abs(box.x + box.w / 2 - 640) < 2, `${m}: prompt centred on screen`, box);
    if (out) console.log(JSON.stringify(box)), await p.screenshot({ path: `${out}/${m}_1.png` });
    await key('KeyE'); await step(30, !!out); s = await st();
    ok(s.cur === 'kr7' && s.mag === 7 && s.slots.primary === 'kr7' && s.drops.join() === 'rifle', `${m}: E takes it with its ammo, old one dropped`, s);
    if (out) await p.screenshot({ path: `${out}/${m}_2.png` });
    await p.keyboard.press('Digit2'); await step(5); const pist = (await st()).cur; await p.keyboard.press('Digit1'); await step(5); s = await st();
    ok(pist !== 'kr7' && s.cur === 'kr7' && s.mag === 7, `${m}: 2 then 1, ammo kept`, s);
    await look(); await step(30); await key('KeyE'); await step(3); s = await st();
    ok(s.cur === 'rifle' && s.mag === 11, `${m}: own weapon taken back with its ammo`, s);
    await key('KeyX'); await step(3); s = await st(); ok(s.cur === 'rifle', `${m}: X does nothing alive`, s);
    if (m === 'sd') { // the weapon taken lasts until the next round
      await look(); await step(30); await key('KeyE'); await step(3);
      await p.evaluate(() => { const c = window.__ctx; for (const b of c.bots.list) if (b.team !== c.player.team) c.combat.applyDamage(b, 999, c.player, {}); });
      for (let k = 0; k < 40 && (await st()).ph !== 'freeze'; k++) await step(15);
      s = await st(); ok(s.ph === 'freeze' && s.cur === 'rifle' && !s.drops.length, 'sd: next round, ground cleared, chosen weapon back', s); continue;
    }
    const before = s.drops.length;
    await p.evaluate(() => { const c = window.__ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list.find(b => b.alive), {}); }); await step(5); s = await st();
    ok(!s.alive && s.drops.length === before + 1 && !s.prompt, `${m}: the player drops his too, no prompt when dead`, s);
    for (let k = 0; k < 80 && !(await st()).alive; k++) await step(15); await step(3); s = await st();
    ok(s.alive && s.cur === 'rifle' && s.mag === 30, `${m}: respawn with the chosen weapon, full`, s);
    const back = await p.evaluate(() => { const l = window.__ctx.bots.list.filter(b => b.alive && b.model.isHD); return { n: l.length, off: l.filter(b => !b.model.impl.holder.visible).length }; });
    ok(!back.off, `${m}: respawned bots hold a weapon`, back);
  }
  if (modes.includes('rest')) {
  // many deaths: never more than 24 weapons, the one next to the player stays
  await start('tdm'); await kill('sniper'); await step(45);
  await p.evaluate(() => { const c = window.__ctx, b = c.bots.list.find(b => b.team !== c.player.team && b !== c.game.drops.list[0]?.from); const far = c.player.position.clone(); far.x += 30; for (let i = 0; i < 40; i++) { b.spawn(far, 0, b.team); b.protectedUntil = 0; c.combat.applyDamage(b, 999, null, {}); } });
  await step(5); s = await st(); ok(s.drops.length === 24 && s.drops.includes('sniper'), '24 weapons at most, the near one kept', s);
  await start('gun'); await kill('vega'); await step(30); s = await st(); ok(!s.drops.length && !s.prompt, 'gun: nothing dropped', s);
  await start('zombie'); await p.evaluate(() => { const c = window.__ctx, a = c.bots.list[0]; if (a) c.combat.applyDamage(a, 9999, null, {}); }); await step(10); s = await st(); ok(s.mode === 'zombie' && !s.drops.length && !s.prompt, 'zombie: nothing dropped', s);
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK', 'errors', JSON.stringify([...new Set(errs)].slice(0, 8))); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
