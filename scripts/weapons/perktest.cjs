// Perks of the classes (gear/perks.js), in the real game: each effect with and without, levels, menu, bots.
// node scripts/weapons/perktest.cjs <levels | menu | game | bots> [outdir]   (vite dev server on :5199). Four parts, each on its own: can run at the same time.
// The game is stepped by hand, draw loop stopped. Exit code 1 on failure.
const { chromium } = require('playwright');
const { page } = require('../menu/enter.cjs');
const [part = 'game', out] = process.argv.slice(2); if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: out ? 2 : 1 })).newPage(); let bad = 0; p.setDefaultTimeout(10000);
  const ok = (v, m, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', m, v ? '' : JSON.stringify(x)); };
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  await p.addInitScript(part => {
    sessionStorage.setItem('nova.profileChosen', '1'); localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', mode: 'tdm' }));
    if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'Testeur', xp: part === 'levels' ? 0 : 1e6, ...(part === 'levels' ? {} : { weapons: { vega: { kills: 5000 } } }) }] }));
  }, part);
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (out) await p.screenshot({ path: `${out}/${n}.png` }); };
  const load = async () => { await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 400000 }); await ev(() => { window.__draw = __ctx.world.render; __ctx.world.render = () => {}; }); };
  const label = s => p.innerText(`.nv-cperks [data-slot=${s}] b`);
  let r;

  const done = async () => { console.log(bad ? `${bad} FAILED` : 'all good'); await b.close(); process.exit(bad ? 1 : 0); };
  await load(); if (part === 'levels' || part === 'menu') await page(p, 'arms');

  // ---- level 1: those of the start, the others locked
  if (part === 'levels') {
  ok(await label('perk1') === 'Pilleur' && await label('perk2') === 'Résistance' && await label('perk3') === 'Tir instinctif', 'a class has three perks', await p.innerText('.nv-cperks'));
  await p.click('.nv-cperks [data-slot=perk2]');
  ok(await p.locator('.nv-slot .nv-cards button').count() === 5 && await p.locator('.nv-slot .nv-cards .locked').count() === 3, 'level 1: five in the group, three locked');
  await p.click('.nv-cards [data-w=arsenal]'); ok(await ev(() => __ctx.weapon.loadout.current.perk2) === 'resistance', 'a locked one is not chosen');
  await p.click('.nv-cards [data-w=assassin]'); ok(await label('perk2') === 'Assassin', 'an open one is, and the page goes back');
  r = await ev(() => { const L = __ctx.weapon.loadout; L.edit(0, { perk2: 'arsenal' }); return L.current.perk2; }); ok(r === 'assassin', 'edit refuses a locked perk', r);

  ok(await ev(() => JSON.parse(localStorage.getItem('nova.classes')).list[0].perk2) === 'assassin', 'saved');
  await page(p, 'career'); await p.click('[data-view=unlocks]'); ok(await p.locator('.unlocks.perks > .got').count() === 6 && await p.locator('.unlocks.perks > .off').count() === 9, 'career: six open, nine to come'); await p.locator('.unlocks.perks').scrollIntoViewIfNeeded(); await shot('carriere'); return done();
  }

  // ---- every perk open
  if (part === 'menu') {
  await p.waitForTimeout(900); await shot('classe');
  r = await ev(() => { const a = document.querySelector('.nv-arms'); return a.scrollHeight - a.clientHeight; }); ok(r <= 0, 'the page of the class holds on the screen', r);
  await p.click('.nv-cperks [data-slot=perk1]'); await p.hover('.nv-cards [data-w=traceur]'); await p.waitForTimeout(500); await shot('choix'); await p.click('.nv-slot .nv-bk');
  await p.click('.nv-cperks [data-slot=perk2]'); await p.click('.nv-cards [data-w=arsenal]');
  ok(await p.innerText('.nv-cslots [data-slot=secondary] small') === 'Deuxième arme', 'Double arsenal: a second weapon instead of the pistol');
  await p.click('.nv-cslots [data-slot=secondary]'); await p.click('.nv-gunp .nv-swap'); await p.click('[data-cat=rifle]'); ok(await p.locator('.nv-cards [data-w=rifle]').count() === 0, 'the main weapon is not offered twice');
  await p.click('[data-cat=smg]'); await p.click('.nv-cards [data-w=vega]'); await p.click('[data-place=optic]'); await p.click('[data-part=reddot]'); await p.click('.nv-gunp .nv-bk'); await p.waitForTimeout(1200); await shot('double-arsenal');
  r = await ev(() => { const L = __ctx.weapon.loadout, c = L.current, s = JSON.parse(localStorage.getItem('nova.classes')).list[0]; L.edit(0, { perk2: 'visee' }); const d = L.current; L.edit(0, { perk2: 'arsenal' }); return { sec: c.secondary, opt: c.attach2.optic, saved: s.secondary, was: d.secondary, o2: d.attach2.optic, again: L.current.secondary }; });
  ok(r.sec === 'vega' && r.opt === 'reddot' && r.saved === 'p9' && r.was === 'p9' && !r.o2 && r.again === 'vega', 'pistol and second weapon are kept apart', r);
  r = await ev(() => { const L = __ctx.weapon.loadout; L.edit(0, { primary: 'vega' }); const c = L.current; const o = [c.primary, c.secondary]; L.edit(0, { primary: 'rifle' }); return o; }); ok(r[0] === 'vega' && r[1] !== 'vega', 'never the same weapon twice', r);
  return done();
  }

  // ---- in the game
  await ev(() => __ctx.weapon.loadout.edit(0, { perk2: 'arsenal' })); await ev(() => __ctx.weapon.loadout.edit(0, { secondary: 'vega' })); await ev(() => __ctx.weapon.loadout.edit(0, { attach2: { optic: 'reddot' } }));
  await ev(() => {
    const c = window.__ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.step = (n, bots = false) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.gear.update(dt); c.grenades.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.start = (m = 'tdm') => { if (c.game.mode !== m) { c.game.started = false; c.game.setMode(m); } if (c.game.pendingMode || c.game.started) c.game.restart(); else c.game.start(); document.querySelector('.nv-menu').classList.remove('on'); document.body.classList.remove('nv-menuopen'); step(2); };
    window.live = () => { c.game.phaseTimeLeft = 0.01; step(3); c.player.protectedUntil = 0; for (const b of c.bots.list) { Object.defineProperty(b, 'skill', { value: { ...b.skill, gear: 0, dodge: 0 }, configurable: true }); if (b.cls) { b.cls = null; b.setWeapon(b.weaponId, true); } b.frozen = true; b.position.y = -50; } };
    window.wear = (a, z, e) => { c.weapon.loadout.edit(0, { perk1: a, perk2: z, perk3: e }); c.weapon.resetForRound(); step(30); };
    window.foe = (d, i = 0) => { const P = c.player, f = c.bots.list.filter(o => o.team !== P.team)[i], s = P.position.clone(); s.x -= Math.sin(P.yaw) * d; s.z -= Math.cos(P.yaw) * d; f.spawn(s, P.yaw + Math.PI, f.team); f.protectedUntil = 0; f.frozen = true; return f; };
    window.open = () => { const V = c.THREE.Vector3, o = new V(), d = new V(); let best = 0, yaw = 0; for (let k = 0; k < 64; k++) { const y = k * Math.PI / 32; d.set(-Math.sin(y), 0, -Math.cos(y)); o.copy(c.player.position); o.y += 1; const h = c.physics.raycast(o, d, 60)?.distance ?? 60; if (h > best) { best = h; yaw = y; } } c.player.yaw = yaw; c.player.pitch = 0; return best; };
  });
  if (part === 'bots') {
  // full classes in every mode where the player has one, the same rules
  r = await ev(async () => {
    const c = __ctx, { PERKS } = await import('/src/gear/perks.js'), slot = Object.fromEntries(PERKS.map(q => [q.id, q.slot])), o = {};
    for (const m of ['tdm', 'sd', 'dom', 'ctf', 'ffa', 'zombie', 'gun', 'inf']) {
      c.game.started = false; c.game.setMode(m); c.game.start(); step(2); const L = c.bots.list, bad = [];
      for (const b of L) {
        const k = b.cls; if (!k) { bad.push('none'); continue; } const inv = Object.keys(c.grenades.inventory(b)), pk = c.perks.of(b);
        if (k.primary !== b.weaponId || !k.secondary || k.secondary === k.primary) bad.push(['weapons', k.primary, b.weaponId, k.secondary]);
        if (['perk1', 'perk2', 'perk3'].some((s, i) => slot[pk[i]] !== s)) bad.push(['perks', pk]);
        if (!inv.includes('flash') || !inv.includes(k.lethal) || inv.length !== 3 || (m === 'sd' || m === 'zombie') && inv.includes('beacon')) bad.push(['items', inv, k.lethal, k.tactical]);
        if (new Set(k.streaks).size !== 3 || !k.streaks.every(id => c.streaks.picked(id, b))) bad.push(['streaks', k.streaks]);
        if (JSON.stringify(k.attach) !== JSON.stringify(b.att)) bad.push('attach');
      }
      o[m] = { n: L.length, bad, att: L.filter(b => b.att).length, names: [...new Set(L.map(b => b.cls?.name))], different: new Set(L.map(b => JSON.stringify(b.cls))).size };
    }
    return o; });
  for (const m of ['tdm', 'sd', 'dom', 'ctf', 'ffa', 'zombie']) ok(r[m].n && !r[m].bad.length && r[m].att && r[m].different === r[m].n, `${m}: ${r[m].n} bots, each his whole class; ${r[m].att} with attachments; ${r[m].names}`, r[m]);
  for (const m of ['gun', 'inf']) ok(r[m].bad.length === r[m].n && !r[m].att, `${m}: the mode gives the weapons, no class`, r[m]);
  // the draw, over many
  r = await ev(async () => { const { botClass } = await import('/src/bots/classes.js'), n = {}, N = 6000, ids = ['rifle', 'rifle', 'kr7', 'c2', 'frelon', 'vega', 'brisant', 'enclume', 'sniper']; let wrong = 0;
    for (let i = 0; i < N; i++) { const k = botClass(ids[i % ids.length]); for (const x of [k.perk1, k.perk2, k.perk3, k.lethal, k.tactical, ...k.streaks]) n[x] = (n[x] || 0) + 1; if ((k.perk2 === 'arsenal') === ['p9', 'g45', 'm50', 'lynx', 'guepe'].includes(k.secondary)) wrong++; }
    for (const k in n) n[k] = +(100 * n[k] / N).toFixed(1); return { n, wrong }; });
  console.log('     % of the bots:', JSON.stringify(r.n)); ok(!r.wrong && r.n.assassin > 4 && r.n.assassin < 15 && Object.keys(r.n).length === 15 + 3 + 4 + 8, 'everything is met, Assassin stays rare, Double arsenal has two main weapons', r);
  // the class kept from life to life, the effects of the perks
  r = await ev(() => { const c = __ctx, o = {}; start(); const b = c.bots.list[0], k = b.cls; b.spawn(b.position.clone(), 0, b.team); o.kept = b.cls === k; live(); const P = c.player, f = foe(6);
    const wear2 = (a, z, e, w = 'rifle') => { f.setWeapon(w); f.attOf = () => null; f.cls = { ...f.cls, perk1: a, perk2: z, perk3: e, secondary: 'g45' }; f.setWeapon(w, true); };
    wear2('agile', 'resistance', 'rodeur'); o.plain = [f.wstats.mag, f.mag, f.wstats.trackTime]; wear2('pilleur', 'visee', 'rodeur'); o.perk = [f.wstats.mag, f.mag, f.wstats.trackTime];
    const hears = e => { wear2('agile', 'resistance', e); f.yaw = f.aimYaw = P.yaw; f.position.copy(P.position); f.position.x -= Math.sin(P.yaw) * 13; f.position.z -= Math.cos(P.yaw) * 13; P.moveSpeed = 5.6; P.lastShotTime = P.quietShotTime = -100; f.alertT = -100; f.target = null; f.lastKnownT = -100; f.seen.clear(); f.perceive(); P.moveSpeed = 0; return f.alertT === c.time; };
    o.ears = [hears('rodeur'), hears('demineur')];
    // wounded by a Traceur: his team-mate, back turned, knows where
    const g = foe(12, 1), t = z => { c.events.emit('round:start', { round: 2 }); live(); f.cls = { perk1: z, perk2: 'visee', perk3: 'rodeur' }; c.combat.applyDamage(P, 5, f, { weapon: 'rifle' }); P.health = 100; P.moveSpeed = 0; P.lastShotTime = -100; g.position.copy(P.position); g.position.x -= Math.sin(P.yaw) * 12; g.position.z -= Math.cos(P.yaw) * 12; g.yaw = g.aimYaw = P.yaw; g.target = null; g.lastKnown = null; g.lastKnownT = g.alertT = -100; g.seen.clear(); g.perceive(); return !!g.lastKnown; };
    o.trace = [t('agile'), t('traceur')]; return o; });
  ok(r.kept && r.plain[0] === 30 && r.perk[0] === 36 && r.perk[1] === 36 && r.perk[2] < r.plain[2], 'class kept after a death; Pilleur and Visée éclair count for a bot', r); ok(!r.ears[0] && r.ears[1], 'Démineur: hears steps from further', r); ok(!r.trace[0] && r.trace[1], 'Traceur: his team-mates know', r);
  // the weapon of the second slot
  r = await ev(() => { const c = __ctx, o = {}; start(); live(); const P = c.player, len = open(), f = foe(8); f.attOf = () => null; f.wits = 0; const see = (d, w, two, sec) => { f.setWeapon(w); f.cls = { ...f.cls, perk2: two ? 'arsenal' : 'visee', secondary: sec }; f.sidearm(true, d, c.time); return f.weaponId; };
    o.near = see(8, 'sniper', false, 'g45'); f.sidearm(true, 20, c.time); o.back = f.weaponId; o.smg = see(8, 'sniper', true, 'vega'); o.far = see(32, 'frelon', true, 'rifle'); o.farFamily = f.family; f.sidearm(true, 10, c.time); o.farBack = f.weaponId; o.no = see(32, 'frelon', false, 'g45');
    f.setWeapon('kr7'); f.cls = { ...f.cls, perk2: 'visee', secondary: 'p9' }; f.mag = 0; f.sidearm(true, 6, c.time); o.empty = f.weaponId; f.targetSeenAt = -100; f.sidearm(false, 99, c.time); o.then = [f.weaponId, f.mag]; f.setWeapon('kr7'); f.cls = { ...f.cls, perk2: 'visee' }; f.mag = 0; f.sidearm(true, 25, c.time); o.reloads = f.weaponId; return { ...o, len }; });
  ok(r.near === 'g45' && r.back === 'sniper' && r.smg === 'vega', 'marksman caught close: his pistol, or his submachine gun with Double arsenal', r); ok(r.far === 'rifle' && r.farFamily === 'rifle' && r.farBack === 'frelon' && r.no === 'frelon', 'Double arsenal: the rifle for those who are far', r); ok(r.empty === 'p9' && r.then[0] === 'kr7' && r.then[1] === 0 && r.reloads === 'kr7', 'out of rounds in front of somebody: the pistol', r);
  // a real match, bots free: no error, weapons and rewards in use
  r = await ev(async () => { const c = __ctx, o = { swaps: 0, kills: 0, items: 0, streaks: 0, by: {} }; c.game.started = false; c.game.setMode('tdm'); c.game.start(); step(2); for (const b of c.bots.list) { delete b.skill; delete b.attOf; } c.events.emit('round:start', { round: 1 }); c.game.phaseTimeLeft = 0.01; step(3); c.player.protectedUntil = 1e9;
    c.events.on('actor:killed', e => { o.kills++; if (e.killer?.mainId) o.by[e.killer.weaponId] = (o.by[e.killer.weaponId] || 0) + 1; }); c.events.on('drone:launch', () => o.streaks++); const had = new Map();
    for (let i = 0; i < 300 && c.game.phase === 'live'; i++) { step(15, true); for (const b of c.bots.list) { const m = !!b.mainId; if (m && !had.get(b)) o.swaps++; had.set(b, m); } o.items = Math.max(o.items, c.gear.list.length); if (i % 20 === 0) await new Promise(q => setTimeout(q, 0)); } o.nan = c.bots.list.some(b => !isFinite(b.position.x) || !b.cls); return o; });
  console.log('     match:', JSON.stringify(r)); ok(r.kills > 5 && r.swaps > 0 && !r.nan, 'a match of 150 s runs with them', r);
  return done();
  }
  // countdown: a change of perks only is taken at once
  r = await ev(() => { const c = __ctx, L = c.weapon.loadout; L.edit(0, { perk1: 'sprinteur', perk2: 'visee', perk3: 'silence' }); start(); const a = [c.game.phase, c.weapon.magSize]; L.edit(0, { perk1: 'pilleur' }); step(1); return [...a, c.weapon.magSize, c.weapon.mag]; });
  ok(r[0] === 'freeze' && r[1] === 30 && r[2] === 36 && r[3] === 36, 'Pilleur: 36 rounds instead of 30, at once during the countdown', r);
  await ev(() => live()); console.log('     open ahead', await ev(() => open()));
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['sprinteur', 'pilleur']) { wear(k, 'visee', 'silence'); c.weapon.reserve = 10; const f = foe(1); f.alive = false; c.events.emit('actor:killed', { killer: c.player, victim: f }); step(3); o[k] = c.weapon.reserve - 10; f.position.y = -50; } return o; }); ok(r.pilleur === 2 * r.sprinteur && r.sprinteur > 0, 'Pilleur: twice the ammo of a corpse', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['pilleur', 'sprinteur']) { wear(k, 'visee', 'silence'); const P = c.player; P.stamina = 1; const was = c.input.sprint; Object.defineProperty(c.input, 'sprint', { get: () => true, configurable: true }); Object.defineProperty(c.input, 'forward', { get: () => 1, configurable: true }); P.moveSpeed = 7; for (let i = 0; i < 60; i++) { P.moveSpeed = 7; P.updateSprint(1 / 30, false); } o[k] = 1 - P.stamina; delete c.input.sprint; delete c.input.forward; c.input.sprint = was; } return o; }); ok(Math.abs(r.pilleur / r.sprinteur - 2) < 0.05, 'Sprinteur: half the breath used', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const [k, v] of [['pilleur', 'resistance'], ['agile', 'visee']]) { wear(k, v, 'silence'); const d = c.weapon.def; let n = 0; c.weapon.mag = 5; c.weapon.startReload(); while (c.weapon.reloading && n < 200) { step(1); n++; } o[k] = [n, d.feel?.draw, d.feel?.ads]; } return o; }); ok(r.agile[0] < r.pilleur[0] * 0.7 && r.agile[1] < 0.4 && r.agile[2] === 24, 'Mains agiles, Visée éclair: faster reload, draw and aim', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['silence', 'instinct']) { wear('pilleur', 'visee', k); o[k] = c.weapon.spread; } return o; }); ok(Math.abs(r.instinct / r.silence - 0.65) < 0.02, 'Tir instinctif: tighter from the hip', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['silence', 'rodeur']) { wear('pilleur', 'visee', k); const P = c.player, q = P.position.clone(); Object.defineProperty(c.input, 'forward', { get: () => 1, configurable: true }); Object.defineProperty(c.input, 'aimDown', { get: () => true, set() {}, configurable: true }); step(20); o[k] = P.moveSpeed; delete c.input.forward; delete c.input.aimDown; c.input.forward = 0; c.input.aimDown = false; P.position.copy(q); step(10); } return o; }); ok(Math.abs(r.silence / r.rodeur - 0.8) < 0.03, 'Rôdeur: full speed while aiming', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['silence', 'rodeur']) { wear('pilleur', 'resistance', k); const P = c.player, f = foe(20), pos = P.position.clone(); pos.x -= Math.sin(P.yaw) * 1.8; pos.z -= Math.cos(P.yaw) * 1.8; P.health = 100; c.gear.place(f, 'claymore', { pos, yaw: P.yaw + Math.PI }); let n = 0; while (c.gear.list.length && n < 120) { step(1); n++; } o[k] = [n / 30, P.health, P.alive]; c.gear.clear(); f.position.y = -50; P.health = 100; } return o; }); ok(r.rodeur[0] - r.silence[0] > 0.85 && r.silence[2] && r.silence[1] < 50, 'Rôdeur: a second more; Résistance: a Claymore at 2 m is survived', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['visee', 'resistance']) { wear('pilleur', k, 'silence'); const P = c.player; P.health = 100; const f = foe(30); c.combat.applyDamage(P, 60, f, { weapon: 'frag' }); const boom = 100 - P.health; P.health = 100; c.combat.applyDamage(P, 60, f, { weapon: 'rifle' }); o[k] = [boom, 100 - P.health]; P.health = 100; f.position.y = -50; } return o; }); ok(r.visee[0] === 60 && Math.abs(r.resistance[0] - 27) < 0.01 && r.resistance[1] === 60, 'Résistance: explosions only', r);
  // drone, detector and tracer against an Assassin
  r = await ev(() => { const c = __ctx; wear('traceur', 'visee', 'silence'); const f = foe(8), g = foe(10, 1), real = c.perks.of; f.lastShotTime = g.lastShotTime = -100; const o = {}; c.combat.applyDamage(f, 10, c.player, { weapon: 'rifle' }); o.traced = c.perks.traced(f); o.other = c.perks.traced(g); f.cls = { perk1: 'angle', perk2: 'assassin', perk3: 'silence' }; c.events.emit('round:start', { round: 2 }); f.cls = { perk1: 'angle', perk2: 'assassin', perk3: 'silence' }; for (const b of c.bots.list) if (b !== f) b.cls = null; o.perks = c.perks.of(f); o.hidden = c.perks.hidden(f); c.combat.applyDamage(f, 10, c.player, { weapon: 'rifle' }); o.again = c.perks.traced(f); o.laid = c.gear.place(c.player, 'sensor'); step(30); o.g = [g.alive, g.position.distanceTo(c.player.position), c.perks.of(g), c.gear.list.length, c.game.phase]; o.sensor = [c.gear.seen(f), c.gear.seen(g)]; c.gear.clear(); return o; });
  ok(r.traced && !r.other && r.perks[0] === 'angle' && r.hidden && !r.again && !r.sensor[0] && r.sensor[1], 'Traceur marks; Assassin escapes it and the detector', r);
  // steps heard by a bot in whose back the player runs
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['instinct', 'silence']) { wear('pilleur', 'visee', k); const P = c.player, f = foe(6); f.yaw = f.aimYaw = P.yaw; P.moveSpeed = 5.6; P.lastShotTime = P.quietShotTime = -100; f.alertT = -100; f.target = null; f.lastKnownT = -100; f.perceive(); o[k] = f.alertT === c.time; f.position.y = -50; } return o; }); ok(r.instinct && !r.silence, 'Silence de mort: a bot no longer hears him run', r);
  r = await ev(() => { const c = __ctx, o = {}; for (const k of ['visee', 'raccourci']) { wear('pilleur', k, 'silence'); c.events.emit('round:start', { round: 1 }); o[k] = [c.streaks.price('drone'), c.streaks.price('nuke')]; let n = 0; while (!c.streaks.stock.drone && n < 9) { c.events.emit('actor:killed', { killer: c.player, victim: c.bots.list.find(b => b.team !== c.player.team), weapon: 'rifle' }); n++; } o[k].push(n); } return o; }); ok(r.visee.join() === '3,25,3' && r.raccourci.join() === '2,25,2', 'Raccourci: the drone at 2 kills, the nuke still at 25', r);
  // helicopter of an enemy
  r = await ev(() => { const c = __ctx, o = {}; const E = c.bots.list.find(b => b.team !== c.player.team); for (const k of ['pilleur', 'angle']) { wear(k, 'visee', 'silence'); for (const b of c.bots.list) b.alive = b === E; E.position.y = 0; c.player.health = 100; c.player.shield = 1e6; c.streaks.give(E, 'heli'); o['go' + k] = c.heli.launch(E); step(30 * 25); o[k] = 1e6 - c.player.shield; c.heli.cancel(); c.player.shield = 0; } return o; }); ok(r.gopilleur && r.goangle && r.pilleur > 0 && r.angle === 0, 'Angle mort: the helicopter leaves him alone', r);
  // on the screen
  await ev(() => { start(); live(); open(); wear('pilleur', 'arsenal', 'demineur'); }); r = await ev(() => { const c = __ctx, P = c.player, f = foe(9); const pos = P.position.clone(); pos.x -= Math.sin(P.yaw) * 6; pos.z -= Math.cos(P.yaw) * 6; c.gear.place(f, 'claymore', { pos, yaw: P.yaw }); step(3); return { ...c.weapon.slots, n: document.querySelectorAll('.nv-perkmk > div:not([hidden])').length, intro: document.querySelector('.nv-perkin').innerText }; });
  ok(r.primary === 'rifle' && r.secondary === 'vega' && r.n === 1 && /Pilleur[\s\S]*Double arsenal[\s\S]*Démineur/.test(r.intro), 'Démineur marks the Claymore; the three perks are shown; two main weapons', r);
  const draw = async n => { if (!out) return; await ev(() => { for (const b of __ctx.bots.list) b.model.pose(b.poseState(0)); __ctx.scene.updateMatrixWorld(); window.__draw.call(__ctx.world, 1 / 30); }); await p.waitForTimeout(500); await shot(n); };
  await draw('demineur');
  r = await ev(() => { const c = __ctx; dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit2' })); step(25); return [c.weapon.current, c.weapon.magSize, c.weapon.def.att?.optic]; }); ok(r[0] === 'vega' && r[1] > 25 && r[2] === 'reddot', 'key 2: the second weapon with its attachments', r);
  // picks up a third one: the weapon in hand gives way
  r = await ev(() => { const c = __ctx, d = c.game.drops; if (!d) return null; const P = c.player, V = c.THREE.Vector3; const g = d.spawn('kr7', P.position.clone().setY(P.position.y + 0.05), new V(), null, 0, null); d.give(P, g); const o = { ...c.weapon.slots, cur: c.weapon.current }; return o; }); if (r) ok(r.primary === 'rifle' && r.secondary === 'kr7' && r.cur === 'kr7', 'a weapon from the ground takes the place of the one in hand', r); else console.log('     (drops not reachable)');
  await ev(() => { __ctx.gear.clear(); wear('traceur', 'visee', 'lynx'); });
  r = await ev(() => { const o = open(), f = foe(Math.min(o - 2, 22)); step(8); return { o, on: document.querySelector('.nv-lynx').classList.contains('on'), t: document.querySelector('.nv-lynx').innerText, name: f.name, los: __ctx.physics.lineOfSight(__ctx.player.getEyePosition(), f.getEyePosition()), hid: __ctx.perks.hidden(f), alive: __ctx.player.alive, y: [__ctx.player.position.y, f.position.y], cam: __ctx.camera.rotation.toArray() }; }); ok(r.on && r.t.includes(r.name), 'Œil de lynx names the opponent ahead', r); await draw('lynx');
  // modes that give the weapons
  r = await ev(() => { const c = __ctx, o = {}; for (const m of ['gun', 'inf', 'zombie', 'sd']) { c.game.started = false; c.game.setMode(m); c.game.start(); step(2); o[m] = c.perks.of(c.player).length; } return o; }); ok(r.gun === 0 && r.inf === 0 && r.zombie === 3 && r.sd === 3, 'none in Course aux armes nor Infecté', r);
  return done();
})().catch(e => { console.log('FAIL', e.message.split('\n')[0], (e.stack.match(/perktest\.cjs:\d+/) || [])[0]); process.exit(1); });
