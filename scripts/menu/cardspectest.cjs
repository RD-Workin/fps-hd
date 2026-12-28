// Calling card of the player being watched: node scripts/menu/cardspectest.cjs [outdir]   (vite dev server on :5199)
// After a death (over the shoulder, through his eyes, next one), then spectator mode (sheet of the bot, broadcast view), and on a low screen.
const { chromium } = require('playwright'), { enter } = require('./enter.cjs');
(async () => {
  const out = process.argv[2] || '/tmp/cardspec'; require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }), p = await cx.newPage(); let bad = 0;
  const ok = (n, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, v || x === undefined ? '' : JSON.stringify(x)); }, ev = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); }); p.on('console', m => { if (/\[hud\]/.test(m.text())) { bad++; console.log(m.text()); } });
  await cx.addInitScript(() => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, allies: 4, enemies: 5, mode: 'sd' })); localStorage.setItem('nv-spec-view', 'tps'); localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime' }] })); });
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port'); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 });
  // the game is stepped by hand, draw loop stopped: does not depend on the speed of the machine
  await ev(async () => { const c = __ctx, { cardFor } = await import('/src/career/cards.js'), { cardArt } = await import('/src/hud/cards/index.js');
    window.requestAnimationFrame = () => 0; let lock = false; Object.defineProperty(c.input, 'mouseLocked', { get: () => lock, set() {}, configurable: true }); c.input.requestLock = () => { lock = true; c.paused = false; c.hud.showMenu(null); }; c.input.exitLock = () => { lock = false; };
    window.step = n => { for (let i = 0; i < n; i++) { const dt = 1 / 30; c.time += dt; c.player.update(dt); if (c.spectator.on) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.spectator.update(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.draw = () => c.world.render?.(1 / 30);
    window.right = (sel, a) => { const e = document.querySelector(sel); return !!a && !!e?.checkVisibility() && e.innerHTML === Object.assign(document.createElement('div'), { innerHTML: cardArt(cardFor(c, a)) }).innerHTML; }; });
  await enter(p, 'sd'); await ev(() => { __ctx.input.requestLock(); for (let i = 0; i < 40 && __ctx.game.phase !== 'live'; i++) step(30); });
  await ev(() => { const c = __ctx, P = c.player, k = c.actors.find(a => a.team !== P.team); P.protectedUntil = 0; c.combat.applyDamage(P, 9999, k, { weapon: 'rifle' }); for (let i = 0; i < 40 && (c.replay || !P.spectating); i++) step(15); step(20); draw(); });
  await p.waitForTimeout(1100); ok('after a death: card of the ally watched', await ev(() => right('.nv-death .cd', __ctx.player.spectating))); await shot('1_mort_de_dos');
  await ev(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); step(10); draw(); }); await p.waitForTimeout(400); ok('through his eyes', await ev(() => right('.nv-spv .cd', __ctx.player.spectating))); await shot('2_mort_ses_yeux');
  const n = await ev(() => { const c = __ctx, a = c.player.spectating; a.alive = false; a.health = 0; step(60); const o = c.player.spectating; return { changed: !!o && o !== a, right: right('.nv-spv .cd', o) }; }); ok('next ally: his own card', n.changed && n.right, n);
  await p.setViewportSize({ width: 844, height: 390 }); await ev(() => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); step(10); draw(); }); await p.waitForTimeout(400); await shot('3_ecran_bas'); await p.setViewportSize({ width: 1440, height: 810 });
  await ev(() => { const c = __ctx; c.spectator.set(true); c.game.restart(); c.input.requestLock(); step(200); }); const cine = await ev(() => __ctx.spectator.cine);
  const look = async (sel, name) => { ok(name, await ev(sel => right(sel, __ctx.spectator.target), sel)); const same = await ev(sel => { const e = document.querySelector(sel + ' svg'), t = __ctx.spectator.target; step(12); return __ctx.spectator.target !== t || document.querySelector(sel + ' svg') === e; }, sel); ok('  not drawn again while he is on screen', same); await ev(() => draw()); await shot(sel.includes('cine') ? '5_cinematique' : '4_spectateur'); };
  const key = c => ev(c => { dispatchEvent(new KeyboardEvent('keydown', { code: c })); dispatchEvent(new KeyboardEvent('keyup', { code: c })); step(20); }, c);
  if (cine) await key('KeyK'); await look('.nv-spect .bot .cd', 'spectator mode: sheet of the bot');
  await key('KeyK'); await ev(() => { for (let i = 0; i < 40 && !document.querySelector('.nv-spect .cine').checkVisibility(); i++) step(15); }); await look('.nv-spect .cine .cd', 'broadcast view');
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
