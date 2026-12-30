// Items of the classes, in the real game: keys, counts, Claymore, sticky grenade, detector, syringe, bots, respawn.
// node scripts/weapons/geartest.cjs [outdir]   (vite dev server on :5199). Steps the game by hand, draw loop stopped.
const { chromium } = require('playwright');
const out = process.argv[2];
(async () => {
  if (out) require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; let bad = 0;
  p.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  const ok = (v, m, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', m, v ? '' : JSON.stringify(x)); };
  await p.addInitScript(() => localStorage.setItem('nova.classes', JSON.stringify({ index: 0, list: [['frag', 'flash'], ['sticky', 'stim'], ['claymore', 'sensor'], ['claymore', 'smoke'], ['knife', 'beacon']].map(([lethal, tactical]) => ({ primary: 'rifle', secondary: 'm50', lethal, tactical })) })));
  await p.addInitScript(() => localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Testeur', xp: 1e6 }] })));
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true }); c.world.setQuality('low');
    window.log = []; for (const n of ['gear:placed', 'gear:tripped', 'gear:broken', 'gear:ping', 'gear:stim', 'grenade:frag', 'grenade:stick', 'actor:killed']) c.events.on(n, e => log.push({ n, kind: e.kind || e.weapon, found: e.found, who: e.victim?.name, me: !!(e.actor || e.killer || e.thrower || e.owner)?.isPlayer }));
    // bots: false = nobody moves
    window.step = (n, bots = false) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.gear.update(dt); c.grenades.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.start = (m, cls) => {
      c.weapon.loadout.select(cls); if (c.game.mode !== m) { c.game.started = false; c.game.setMode(m); } if (c.game.pendingMode || c.game.started) c.game.restart(); else c.game.start();
      document.querySelector('.nv-menu').classList.remove('on'); document.body.classList.remove('nv-menuopen'); step(2); c.game.phaseTimeLeft = 0.01; step(3); c.player.protectedUntil = 0; log.length = 0;
    };
    window.key = (code, up) => dispatchEvent(new KeyboardEvent(up ? 'keyup' : 'keydown', { code }));
    window.inv = () => ({ ...c.grenades.inventory(c.player) });
    // open place: 8 m free in front of the player; then a foe d m in front of him
    window.open = () => { const V = c.player.position.constructor, o = new V(), d = new V(); const e = c.player.position; for (let k = 0; k < 64; k++) { const y = k * Math.PI / 32; d.set(-Math.sin(y), 0, -Math.cos(y)); o.copy(e); o.y += 0.5; const r = c.physics.raycast(o, d, 30); if (!r || r.distance > 9) { c.player.yaw = y; c.player.pitch = 0; return true; } } return false; };
    window.foe = (d, i = 0) => { const p = c.player, f = c.bots.list.filter(b => b.team !== p.team)[i]; const pos = p.position.clone(); pos.x -= Math.sin(p.yaw) * d; pos.z -= Math.cos(p.yaw) * d; f.spawn(pos, p.yaw + Math.PI, f.team); f.protectedUntil = 0; f.frozen = true; Object.defineProperty(f, 'skill', { value: { ...f.skill, dodge: 0 }, configurable: true }); f.cls = null; return f; }; // dodge 0: does not spot what is on the ground; no class: no perk
    window.away = () => { for (const b of c.bots.list) { b.position.set(b.position.x, -50, b.position.z); } };
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (out) { await ev(() => __ctx.world.render(1 / 30)); await p.screenshot({ path: `${out}/${n}.png` }); } };
  let r;
  // classes -> inventory, widget, weapons
  r = await ev(() => { start('tdm', 2); step(2); return { inv: inv(), slots: __ctx.weapon.slots, shown: [...document.querySelectorAll('.gr-slot:not([hidden])')].map(e => e.dataset.k + e.querySelector('kbd').textContent) }; });
  ok(r.inv.claymore === 2 && r.inv.sensor === 1 && !r.inv.frag && r.slots.secondary === 'm50' && r.shown.join() === 'claymoreV,sensorG', 'class gives its items and pistol', r);
  // Claymore: placed with V, own side safe, trips on a foe, kill credited
  r = await ev(() => { away(); const o = open(); key('KeyV'); step(12); return { o, busy: __ctx.grenades.busy }; }); ok(r.o && r.busy, 'Claymore in hand', r); await shot('claymore_main');
  r = await ev(() => { key('KeyV', true); step(20); __ctx.player.pitch = -0.6; step(20); return { n: __ctx.gear.list.length, left: inv().claymore, busy: __ctx.grenades.busy, log: log.map(l => l.n) }; }); ok(r.n === 1 && r.left === 1 && !r.busy, 'Claymore laid', r); await shot('claymore_posee');
  r = await ev(() => { const p = __ctx.player, a = __ctx.bots.list.find(b => b.team === p.team), m = __ctx.gear.list[0]; a.position.copy(m.pos).addScaledVector(m.fwd, 1); step(20); return { n: __ctx.gear.list.length }; }); ok(r.n === 1, 'an ally does not trip it', r);
  r = await ev(() => { away(); __ctx.player.pitch = 0; const f = foe(2.4); f.position.copy(__ctx.gear.list[0].pos).addScaledVector(__ctx.gear.list[0].fwd, -1.5); step(20); const behind = __ctx.gear.list.length; f.position.copy(__ctx.gear.list[0].pos).addScaledVector(__ctx.gear.list[0].fwd, 1.8); step(20); return { behind, n: __ctx.gear.list.length, alive: f.alive, me: __ctx.player.health, log: log.slice(-4) }; });
  ok(r.behind === 1 && r.n === 0 && !r.alive && r.me === 100 && r.log.some(l => l.n === 'actor:killed' && l.kind === 'claymore' && l.me), 'trips in front only, kills, spares its owner', r); await shot('claymore_explose');
  r = await ev(() => { away(); key('KeyV'); step(12); key('KeyV', true); step(20); const c = __ctx, m = c.gear.list[0], o = c.player.getEyePosition(m.pos.clone()); const d = m.pos.clone().setY(m.pos.y + 0.12).sub(o).normalize(); c.events.emit('weapon:fire', { origin: o, dir: d, weapon: 'rifle' }); step(4); const n = c.gear.list.length; key('KeyV'); step(5); return { n, hp: c.player.health, empty: !c.grenades.busy }; }); ok(r.n === 0 && r.hp === 100 && r.empty, 'a bullet sets it off, none left', r);
  // detector
  r = await ev(() => { key('KeyT'); step(12); key('KeyT', true); step(20); const f = foe(7), g = foe(8, 1); g.position.y -= 40; step(60); return { left: inv().sensor, seen: __ctx.gear.seen(f), far: __ctx.gear.seen(g), kinds: __ctx.gear.list.map(i => i.kind) }; }); ok(r.left === 0 && r.seen && !r.far, 'detector (T works too) shows the foe close by', r); await ev(() => { __ctx.player.pitch = -0.5; step(3); }); await shot('detecteur');
  // sticky + syringe
  r = await ev(() => { start('tdm', 1); away(); open(); const f = foe(7); key('KeyV'); step(12); key('KeyV', true); step(12); const s = log.find(l => l.n === 'grenade:stick'), g = __ctx.grenades.projectiles[0]; f.position.x += 0.5; step(1); return { s, on: g?.stuck?.name, gap: g && Math.hypot(g.pos.x - f.position.x, g.pos.z - f.position.z) }; }); ok(r.on && r.gap < 0.4, 'sticky grenade stays on the foe and follows him', r); await shot('collante');
  r = await ev(() => { step(60); return log.filter(l => l.n === 'actor:killed'); }); ok(r.some(l => l.kind === 'sticky' && l.me), 'sticky kill credited', r);
  r = await ev(() => { away(); key('KeyG'); step(10); const full = inv().stim; __ctx.player.health = 20; key('KeyG'); step(14); return { full }; }); await shot('seringue'); const h = await ev(() => { step(50); return { hp: __ctx.player.health, left: inv().stim, busy: __ctx.grenades.busy }; }); ok(r.full === 2 && h.hp === 100 && h.left === 1 && !h.busy, 'syringe: refused at full health, heals', { r, h });
  // killed by an enemy Claymore: named in the kill feed and in the killcam
  r = await ev(() => { const c = __ctx, P = c.player; away(); const f = foe(3); step(40); const pos = P.position.clone(); pos.x -= Math.sin(P.yaw) * 1.5; pos.z -= Math.cos(P.yaw) * 1.5; c.gear.place(f, 'claymore', { pos, yaw: P.yaw + Math.PI }); step(60); return { alive: P.alive, feed: document.querySelector('.nv-kf-e:last-child')?.textContent }; }); await ev(() => step(35)); const kcText = await ev(() => document.body.innerText.includes('Claymore')); ok(!r.alive && kcText, 'enemy Claymore kills, killcam names it', { r, kcText }); await shot('killcam');
  await ev(() => { for (let i = 0; i < 30 && !__ctx.player.alive; i++) step(15); step(70); __ctx.player.protectedUntil = 0; });
  // respawn: new class, full set
  r = await ev(() => { const c = __ctx; c.weapon.loadout.select(0); const before = inv(); c.combat.applyDamage(c.player, 999, c.bots.list.find(b => b.team !== c.player.team), {}); step(5); return { before }; }); await shot('choix_mort'); const a = await ev(() => { for (let i = 0; i < 30 && !__ctx.player.alive; i++) step(15); step(2); return inv(); }); ok(!r.before.frag && a.frag === 2 && a.flash === 2 && !a.stim, 'class changed at the respawn, not before', { r, a });
  // throwing knife and beacon as items of a class; the beacon gives way to the flash where nobody respawns
  r = await ev(() => { start('tdm', 4); away(); open(); const a = inv(), shown = [...document.querySelectorAll('.gr-slot:not([hidden])')].map(e => e.dataset.k + e.querySelector('kbd').textContent).join(), f = foe(6); f.model.pose(f.poseState(0)); __ctx.scene.updateMatrixWorld(); f.updateHitboxes(); __ctx.player.pitch = -0.1; key('KeyV'); step(12); key('KeyV', true); step(25); return { a, shown, dead: !f.alive, left: inv().knife, how: log.filter(l => l.n === 'actor:killed') }; });
  ok(r.a.knife === 1 && r.a.beacon === 1 && r.shown === 'knifeV,beaconG' && r.dead && r.left === 0 && r.how[0]?.kind === 'throwknife', 'class with knife and beacon, one-hit throw', r);
  r = await ev(() => { const c = __ctx, P = c.player; away(); key('KeyG'); step(12); key('KeyG', true); step(20); const at = c.beacons.of(P)?.pos.clone(), left = inv().beacon; P.position.y += 30; P.protectedUntil = 0; c.combat.applyDamage(P, 999, c.bots.list.find(b => b.team !== P.team), {}); for (let i = 0; i < 40 && !P.alive; i++) step(15); return { at, left, alive: P.alive, gap: at && P.position.distanceTo(at), again: inv() }; });
  ok(r.at && r.left === 0 && r.alive && r.gap < 1 && r.again.beacon === 1, 'beacon of the class: back on it, a new one in the kit', r);
  r = await ev(() => { const o = {}; for (const m of ['sd', 'zombie', 'ctf']) { __ctx.game.started = false; __ctx.game.setMode(m); __ctx.game.start(); step(3); o[m] = [inv(), __ctx.bots.list.some(b => 'beacon' in __ctx.grenades.inventory(b))]; } return o; });
  ok(r.sd[0].flash === 2 && !('beacon' in r.sd[0]) && !r.sd[1] && r.zombie[0].flash === 2 && r.ctf[0].beacon === 1, 'beacon replaced by flashes without respawn', r);
  // class picked in the countdown of S&D
  r = await ev(() => { const c = __ctx; c.weapon.loadout.select(0); c.game.started = false; c.game.setMode('sd'); c.game.start(); step(3); const a = inv(); c.weapon.loadout.select(3); step(3); return { a, b: inv(), slots: c.weapon.slots, ph: c.game.phase }; }); ok(r.ph === 'freeze' && r.a.frag === 1 && r.b.claymore === 1 && r.b.smoke === 1 && !r.b.frag, 'countdown: applied at once, S&D counts', r); await shot('choix_debut');
  // mode with its own kit
  r = await ev(() => { const o = {}; for (const m of ['gun']) { __ctx.game.started = false; __ctx.game.setMode(m); __ctx.game.start(); step(3); o[m] = [inv(), [...document.querySelectorAll('.gr-slot:not([hidden])')].map(e => e.dataset.k + e.querySelector('kbd').textContent).join()]; } return o; }); ok(r.gun[0].smoke === 1 && !r.gun[0].claymore, 'Course aux armes keeps its own kit', r);
  // bots on their own for 90 s, or until a Claymore is laid
  r = await ev(() => { __ctx.game.started = false; start('tdm', 0); const kits = __ctx.bots.list.map(b => Object.keys(__ctx.grenades.inventory(b)).join('+')); __ctx.player.position.y = 60; __ctx.player.protectedUntil = 1e9; let most = 0; for (let i = 0; i < 90 || i < 240 && !log.some(l => l.n === 'gear:placed' && l.kind === 'claymore'); i++) { __ctx.player.position.y = 60; step(30, true); most = Math.max(most, __ctx.gear.list.length); } const n = {}; for (const l of log) { const k = l.n + (l.n === 'actor:killed' || l.n === 'gear:placed' ? ' ' + l.kind : ''); n[k] = (n[k] || 0) + 1; } return { kits, most, n }; });
  console.log(JSON.stringify(r)); ok(new Set(r.kits).size > 2 && r.n['gear:placed claymore'] > 0, 'bots: mixed kits, Claymores laid', r.n);
  ok(!errs.length, 'no page error', [...new Set(errs)].slice(0, 6)); await b.close(); process.exit(bad ? 1 : 0);
})();
