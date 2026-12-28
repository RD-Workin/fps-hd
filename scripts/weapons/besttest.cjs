// Which action the final killcam keeps (hud/killcam.js, noteKill): runs of the player at several paces against a fine single
// kill of a bot, before and after it. node scripts/weapons/besttest.cjs [modes, comma separated]   (vite on :5199)
const { chromium } = require('playwright');
(async () => {
  const modes = (process.argv[2] || 'tdm,ffa,sd,ctf').split(',');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  await p.addInitScript(() => { try { localStorage.clear(); } catch {} });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto('http://localhost:5199/' + (process.env.QUERY || '?carte=port'), { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 280000, polling: 500 });
  // gaps: seconds between the player's kills. want: who must be shown, and how many kills
  const CASES = [
    { n: 'double, 1 s', gaps: [1], want: ['me', 2] }, { n: 'double, 3 s', gaps: [3], want: ['me', 2] }, { n: 'double, 4.5 s', gaps: [4.5], want: ['me', 2] }, { n: 'double, 5.8 s', gaps: [5.8], want: ['me', 2] },
    { n: 'triple, 4 s each', gaps: [4, 4], want: ['me', 3] }, { n: 'triple, 1 s and 5 s', gaps: [1, 5], want: ['me', 3] }, { n: 'five, 3 s each', gaps: [3, 3, 3, 3], want: ['me', 5] },
    { n: 'double, 12 s: two single kills', gaps: [12], want: ['bot', 1] },
  ];
  for (const mode of modes) for (const first of [false, true]) for (const C of CASES) {
    const r = await p.evaluate(async ([mode, gaps, first]) => {
      const c = __ctx, dt = 1 / 60, P = c.player; c.world.render = () => {};
      const step = s => { for (let i = 0; i < Math.round(s * 60); i++) { c.time += dt; c.paused = false; c.player.update(dt); c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.streaks.update(dt); c.grenades.update(dt); c.effects.update(dt); c.hud.update(dt); c.paused = true; c.input.endFrame(); } };
      c.game.setMode(mode); c.game.setTeamSizes?.(4, 8); c.game.restart(); c.hud.showMenu(null);
      for (let i = 0; i < 1200 && c.game.phase !== 'live'; i++) { c.game.phaseTimeLeft = Math.min(c.game.phaseTimeLeft ?? 0, 0.05); step(dt); }
      for (const x of c.bots.list) { x.tryFire = () => {}; x.considerGrenades = () => {}; }
      const isFoe = (a, v) => a !== v && (a.ffa || a.team !== v.team), kill = (a, v, head) => { v.protectedUntil = 0; c.combat.applyDamage(v, 999, a, { headshot: head, weapon: 'rifle' }); };
      const foe = () => c.bots.list.find(x => x.alive && isFoe(P, x) && !x.spare), bot = c.bots.list.find(x => isFoe(P, x)); bot.spare = true;
      const single = () => { const v = c.bots.list.find(x => x.alive && isFoe(bot, x) && x !== bot), o = bot.position.clone(); bot.position.copy(v.position); bot.position.x += 60; kill(bot, v, true); bot.position.copy(o); };
      step(3); P.health = 100; if (first) { single(); step(8); }
      kill(P, foe()); for (const g of gaps) { step(g); P.health = 100; kill(P, foe()); }
      step(8); if (!first) { single(); step(1); }
      delete bot.spare; const B = c.hud.killcam.best; return B && { who: B.killer.isPlayer ? 'me' : 'bot', n: B.kills.length, score: Math.round(B.score), alive: P.alive, ph: c.game.phase };
    }, [mode, C.gaps, first]);
    const ok = r && r.who === C.want[0] && r.n === C.want[1]; if (!ok) bad++;
    console.log(ok ? 'ok  ' : 'FAIL', mode, C.n, first ? '(bot first)' : '(bot last)', ok ? '' : JSON.stringify(r));
  }
  console.log(bad ? bad + ' FAILED' : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})();
