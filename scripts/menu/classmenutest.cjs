// Classes over the match (hud/classmenu.js), with the real mouse lock: node scripts/menu/classmenutest.cjs [outdir]   (vite dev server on :5199). Exit code 1 on failure.
const { chromium } = require('playwright');
const { enter, ready } = require('./enter.cjs');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  const ev = (f, a) => p.evaluate(f, a), shot = n => out && p.screenshot({ path: `${out}/${n}.png` });
  const st = () => ev(() => { const c = __ctx, i = c.input, m = document.querySelector('.nv-menu'); return { t: c.time, paused: c.paused, browsing: i.browsing, locked: i.locked, menu: m.classList.contains('on') && ['live', 'pause', 'main', 'end'].find(k => m.classList.contains(k)), page: m.dataset.page, index: c.weapon.loadout.index, cur: c.weapon.current, alive: c.player.alive, phase: c.game.phase, x: c.player.position.x, z: c.player.position.z }; });
  const until = f => p.waitForFunction(f, null, { timeout: 60000, polling: 50 });
  await p.addInitScript(() => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, mode: 'tdm' })); sessionStorage.setItem('nova.profileChosen', '1'); localStorage.setItem('nova.profiles', JSON.stringify({ last: 'a', list: [{ id: 'a', name: 'Recrue', xp: 0 }] })); });
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' }); p.quiet = !out; await ready(p); // drawn only for the pictures
  await enter(p); await until(() => __ctx.input.locked && __ctx.game.phase === 'freeze'); await p.waitForTimeout(700);
  ok('nothing to choose when the game starts, only the key', await ev(() => !document.querySelector('.nv-loadout') && /Classe Assaut P changer/.test(document.querySelector('.nv-classhint.on')?.innerText.replace(/\s+/g, ' ') || '')), await ev(() => document.querySelector('.nv-classhint')?.outerHTML)); await shot('1_debut');
  await ev(() => { __ctx.game.phaseTimeLeft = 0.01; __ctx.bots.list.forEach(x => { x.update = () => {}; }); }); await until(() => __ctx.game.phase === 'live');
  await p.keyboard.down('KeyW'); await p.keyboard.press('KeyP'); await until(() => !__ctx.input.locked); let a = await st(); await p.waitForTimeout(1200); let s = await st(); await shot('2_classes');
  ok('open: the match goes on, the player stands still', s.menu === 'live' && s.page === 'arms' && !s.paused && s.browsing && s.t > a.t && Math.hypot(s.x - a.x, s.z - a.z) < 0.6, [a, s]); await p.keyboard.up('KeyW');
  await p.click('.nv-ctabs [data-i="2"]'); await shot('3_fermee'); ok('closed class only looked at', (await st()).index === 0); await p.click('.nv-ctabs [data-i="1"]'); s = await st(); ok('other class: this life keeps its weapon', s.index === 1 && s.cur === 'rifle', s);
  await p.click('.nv-cmain'); await p.waitForTimeout(500); await shot('4_arme'); await p.keyboard.press('Escape'); ok('Escape: back one page', (await st()).page === 'arms'); await p.keyboard.press('Escape'); await until(() => __ctx.input.locked); s = await st(); ok('Escape again: in the game', !s.menu && !s.paused && !s.browsing, s);
  await p.keyboard.press('KeyP'); await until(() => !__ctx.input.locked); await p.click('.nv-live button'); await until(() => __ctx.input.locked); await p.keyboard.press('KeyP'); await until(() => !__ctx.input.locked); await p.keyboard.press('KeyP'); await until(() => __ctx.input.locked); ok('button and key close it', !(await st()).menu);
  await ev(() => { const c = __ctx; c.player.protectedUntil = 0; c.combat.applyDamage(c.player, 999, c.bots.list.find(x => x.team !== c.player.team), {}); }); await until(() => !__ctx.player.alive); await p.keyboard.press('KeyP'); await until(() => !__ctx.input.locked); ok('also while dead', (await st()).menu === 'live');
  await until(() => __ctx.player.alive); s = await st(); ok('next life with the class chosen, menu still open', s.cur === 'frelon' && s.menu === 'live', s);
  await ev(() => dispatchEvent(new Event('blur'))); await p.waitForTimeout(100); s = await st(); ok('window left: ordinary pause', s.menu === 'pause' && s.paused && !s.browsing, s);
  await p.click('.nv-acts .go'); await until(() => __ctx.input.locked); await p.keyboard.press('KeyP'); await until(() => !__ctx.input.locked);
  await ev(() => { __ctx.input.requestLock = () => {}; __ctx.classMenu.close(); }); await p.waitForTimeout(1200); s = await st(); ok('mouse refused by the browser: ordinary pause', s.menu === 'pause' && s.paused, s);
  await ev(() => { delete __ctx.input.requestLock; }); await ev(() => { __ctx.game.setMode('gun'); __ctx.game.restart(); }); await p.click('.nv-acts .go'); await until(() => __ctx.input.locked); await p.keyboard.press('KeyP'); await p.waitForTimeout(200); ok('not where the mode gives the weapons', !(await st()).menu);
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
