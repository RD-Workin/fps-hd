// Weapons unlocked by the level of the player, attachments by the level of each weapon, in the real game: node scripts/menu/unlocktest.cjs [outdir]   (vite dev server on :5199). Exit code 1 on failure.
// Locked choices of the menu, stand-in weapons, unlock in the middle of a match, announcement, end screen, daily weapon, other profile.
const { chromium } = require('playwright');
const { page } = require('./enter.cjs');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }), p = await cx.newPage(); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  const ev = (f, a) => p.evaluate(f, a), shot = n => out && p.screenshot({ path: `${out}/${n}.png` });
  const at = l => 1000 * (l - 1) + 125 * (l - 1) * (l - 2); // XP of a level
  await p.addInitScript(([low, high]) => { if (localStorage.getItem('nova.profiles')) return;
    localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, mode: 'tdm' })); sessionStorage.setItem('nova.profileChosen', '1');
    const medals = { kills: 4, hs: 4, 'arme-rifle': 4 }, all = Object.fromEntries(['rifle', 'kr7', 'sniper', 'enclume', 'brisant'].map(w => [w, { kills: 400, hs: 0 }]));
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 'a', list: [{ id: 'a', name: 'Recrue', xp: low, medals, weapons: { rifle: { kills: 23, hs: 0 } } }, { id: 'b', name: 'Général', xp: high, weapons: all }] }));
    localStorage.setItem('nova.classes', JSON.stringify({ index: 0, list: [{ primary: 'rifle', secondary: 'm50', attach: { muzzle: 'silencer', optic: 'reddot', grip: 'grip', mag: 'bigmag' } }, { primary: 'kr7' }, { primary: 'sniper' }, { primary: 'enclume' }, { primary: 'brisant' }] }));
  }, [at(4) - 50, 1e6]);
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 240000 }); await p.waitForTimeout(500);
  let s = await ev(async () => { const U = await import('/src/career/unlocks.js'), A = await import('/src/weapon/attachments.js'), L = await import('/src/weapon/loadout.js');
    const arms = [...L.PRIMARIES, ...L.PISTOLS], tracks = Object.fromEntries(arms.map(id => [id, U.trackOf(id)]));
    return { start: arms.filter(i => U.weaponLevel(i) === 1), same: new Set(Object.values(U.WEAPON_LEVELS)).size === Object.keys(U.WEAPON_LEVELS).length,
      odd: arms.filter(id => { const t = tracks[id], f = A.FITS[id] || []; return t.length !== f.length || new Set(t.map(x => x.id)).size !== f.length || t.some(x => x.level < 2 || x.level > 12 || t.filter(y => y.level === x.level).length > 2); }), rifle: tracks.rifle.slice(0, 4).map(t => t.id + t.level), sr8: tracks.sniper.map(t => t.id + t.level), pistol: tracks.p9.length,
      loops: Object.keys(U.WEAPON_LEVELS).filter(id => U.weaponLevel(U.openWeapon(id, 1)) !== 1), full: U.killsTo({ weapons: {} }, 'rifle', 12) }; });
  ok('start: NV-4, Frelon, P9; every attachment of every weapon has its level', s.start.join() === 'rifle,frelon,p9' && s.same && !s.odd.length && !s.loops.length && s.rifle.join() === 'reddot2,comp2,grip3,laser3' && s.sr8.join() === 'brake2,silencer3,fastmag4,bipod5,bigmag6' && s.pistol === 5 && s.full === 220, s);
  s = await ev(() => __ctx.weapon.loadout.classes.map(c => [c.primary, c.secondary, Object.values(c.attach).filter(Boolean).join()])); // player level 3, NV-4 level 3 (23 kills)
  ok('stand-ins and open attachments only', JSON.stringify(s) === JSON.stringify([['rifle', 'p9', 'reddot,grip'], ['rifle', 'p9', ''], ['sr3', 'p9', ''], ['enclume', 'p9', ''], ['brisant', 'p9', '']]), s); // a closed slot: the class as it will open
  const saved = () => ev(() => JSON.parse(localStorage.getItem('nova.classes')).list);
  await page(p, 'arms'); await p.click('.nv-cmain'); await p.click('.nv-swap'); await p.click('.nv-cards [data-w=kr7]'); await shot('classes_verrou');
  ok('locked weapon: described, not taken', /niveau 25/.test(await p.innerText('.nv-wview')) && (await saved())[0].primary === 'rifle', await p.innerText('.nv-wview'));
  ok('locks on the list', (await p.locator('.nv-slot .nv-cards .locked').count()) === await ev(() => __ctx.weapon.loadout.items.filter(d => d.cat === 'rifle' && __ctx.weapon.loadout.lockOf(d.id)).length), await p.locator('.nv-slot .nv-cards .locked').count());
  await p.click('.nv-cats [data-cat=smg]'); await p.click('.nv-cards [data-w=frelon]'); ok('open weapon taken', (await saved())[0].primary === 'frelon'); await p.click('.nv-swap'); await p.click('.nv-cats [data-cat=rifle]'); await p.click('.nv-cards [data-w=rifle]');
  ok('level of the weapon on its page', /NV-4/.test(await p.innerText('.nv-gunp .nv-hd')) && /3 \/ 12/.test(await p.innerText('.nv-gside')), await p.innerText('.nv-gside'));
  await p.click('[data-place=mag]'); await p.click('[data-part=bigmag]'); await shot('accessoires_verrou'); s = await p.innerText('.nv-gtabs .box > p'); ok('locked attachment: described, not taken', /niveau \d+ de cette arme : encore \d+ élimination/.test(s), s);
  await p.click('[data-place=optic]'); await p.click('.nv-cards.small [data-part=""]'); s = await saved(); ok('open attachment removed, the locked ones still wait', !s[0].attach.optic && s[0].attach.grip === 'grip' && s[0].attach.muzzle === 'silencer' && s[0].attach.mag === 'bigmag' && s[0].secondary === 'm50', s[0]);
  await p.keyboard.press('Escape'); await p.click('.nv-ctabs [data-i="2"]'); ok('class says what it waits for', /SR-8 au niveau 30/.test(await p.innerText('.nv-cmain')), await p.innerText('.nv-cmain'));
  s = await ev(() => { const L = __ctx.weapon.loadout, before = localStorage.getItem('nova.classes'); L.edit(2, { primary: 'rifle' }); L.select(2); return { index: L.index, same: before === localStorage.getItem('nova.classes'), locks: L.classes.map((_, i) => L.slotLock(i)?.need || 0), names: [...document.querySelectorAll('.nv-ctabs .shut')].map(b => b.innerText.replace(/\s+/g, ' ')), off: document.querySelector('.nv-cname input').disabled && [...document.querySelectorAll('.nv-cls button')].every(b => b.disabled), text: document.querySelector('.nv-cshut').innerText }; });
  ok('closed slots: seen, neither chosen nor changed, open with their weapon', s.index === 0 && s.same && s.locks.join() === '0,0,4,20,0' && s.names.join() === 'Tireur Niveau 4,Défense Niveau 20' && s.off && /Niveau 4.*SR-3/.test(s.text), s); await shot('classe_fermee');
  await p.click('.nv-ctabs [data-i="4"]'); ok('open slot chosen', await ev(() => __ctx.weapon.loadout.index === 4 && !document.querySelector('.nv-cshut').innerText && !document.querySelector('.nv-cmain').disabled)); await p.click('.nv-ctabs [data-i="0"]');
  // unlock in the middle of a match: one kill takes the player to level 4 (SR-3) and the NV-4 to its level 4 (reflex or silencer)
  s = await ev(() => { const c = __ctx; window.requestAnimationFrame = () => 0; Object.defineProperty(c.input, 'locked', { get: () => true, configurable: true });
    window.step = n => { for (let i = 0; i < n; i++) { const dt = 1 / 30; c.paused = false; c.time += dt; c.player.update(dt); c.weapon.update(dt); c.game.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    c.game.setMode('tdm'); c.game.start(); document.querySelector('.nv-menu').classList.remove('on'); step(3); });
  s = await ev(() => { const c = __ctx; c.game.phaseTimeLeft = 0.01; for (let k = 0; k < 20 && c.game.phase !== 'live'; k++) step(30);
    const before = c.weapon.current, e = c.bots.list.find(x => x.team !== c.player.team && x.alive); e.protectedUntil = 0; c.combat.applyDamage(e, 999, c.player, { weapon: 'rifle' }); step(2);
    const alive = c.weapon.current, next = c.weapon.loadout.current.primary; return { before, alive, next, opened: !c.weapon.loadout.slotLock(2), level: c.weapon.loadout.level, card: document.querySelector('.nv-earn').textContent }; });
  ok('levels in a match: announced, the life goes on with its weapon, the class Tireur opens with the SR-3', s.before === 'rifle' && s.alive === 'rifle' && s.next === 'rifle' && s.opened && s.level === 4 && /Niveau 4/.test(s.card) && /SR-3 Éclair et la classe Tireur/.test(s.card), s); await ev(() => __ctx.weapon.loadout.select(2));
  await p.waitForTimeout(500); if (out) { await ev(() => { document.querySelector('.nv-hud.is-mainmenu')?.classList.remove('is-mainmenu'); __ctx.world.render(1 / 30); }); await shot('annonce'); } await p.waitForTimeout(3400); s = await p.textContent('.nv-earn'); ok('then the level of the weapon', /NV-4 · niveau 4Débloqué/.test(s), s);
  s = await ev(() => { const c = __ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list[0], {}); for (let k = 0; k < 60 && !c.player.alive || k < 2; k++) step(15); step(3); return { alive: c.player.alive, cur: c.weapon.current }; });
  ok('next life: SR-3 in hand', s.alive && s.cur === 'sr3', s);
  s = await ev(() => { const c = __ctx; c.weapon.take('kr7', null, true); step(2); return c.weapon.current; }); ok('locked weapon picked up from a body: usable', s === 'kr7', s);
  s = await ev(() => { const c = __ctx; c.events.emit('match:end', { weWon: true, score: { us: 1, them: 0 } }); c.hud.showMenu('end'); return document.querySelector('.nv-xpwon').innerText; });
  ok('end screen: what was unlocked', /Débloqué/.test(s) && /SR-3/.test(s) && /\(NV-4\)/.test(s), s); await p.waitForTimeout(1200); await shot('fin_de_partie');
  s = await ev(() => { const U = __ctx.unlocks; return [U.lock('weapon', 'kr7'), U.lock('weapon', 'sr3'), U.lock('attach', 'grip', 'rifle'), U.lock('attach', 'grip', 'c2'), U.lock('item', 'frag')]; });
  ok('ctx.unlocks for the menus', s[0]?.need === 25 && s[0].have === 4 && !s[1] && !s[2] && s[3]?.need === 2 && !s[4], s);
  // daily weapon never locked, whatever the day and the level
  s = await ev(async () => { const C = await import('/src/career/challenges.js'), U = await import('/src/career/unlocks.js'); let n = 0; for (let l = 1; l <= 50; l++) for (let i = 0; i < 60; i++) for (const c of C.dailyFor(C.dayKey(new Date(2026, 0, 1 + i, 12)), l)) if (U.weaponLevel(c.glyph) > l) n++; return n; });
  ok('daily challenge: never a locked weapon', s === 0, s);
  await ev(() => { __ctx.career.select('b'); }); s = await ev(() => __ctx.weapon.loadout.classes.map(c => c.primary)); ok('other profile, level 50: everything as saved', s.join() === 'rifle,kr7,sniper,enclume,brisant', s);
  s = await ev(() => { const c = __ctx.weapon.loadout.classes[0]; return [c.secondary, c.attach.muzzle, c.attach.mag].join(); }); ok('its attachments and pistol too', s === 'm50,silencer,bigmag', s);
  await ev(() => { __ctx.career.select('a'); __ctx.hud.showMenu('start'); }); await p.waitForTimeout(300); await ev(() => { document.querySelector('.nv-chip').click(); document.querySelector('[data-view=unlocks]').click(); });
  ok('career page: the list', (await p.locator('.nv-career .unlocks:not(.perks) > div').count()) === await ev(async () => (await import('/src/career/unlocks.js')).WEAPON_UNLOCKS.length) && (await p.locator('.nv-career .guns > div').count()) >= 9 && /Prochaine arme/.test(await p.innerText('.nv-career .who')), await p.locator('.nv-career .unlocks:not(.perks) > div').count()); await shot('carriere_deblocages');
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
