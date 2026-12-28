// usage: node scripts/bots/bombdrops.cjs <seed> <drops>   needs: npx vite build && npx vite preview --port 4173
// forced drops all over the map (upstairs, roofs, crates, ship...): does a bot bring it back? no enemy in the way
const { chromium } = require('playwright');
(async () => {
  const [seed='0', n='14'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:4173/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; }); await p.waitForTimeout(9000);
  console.log(JSON.stringify(await p.evaluate(async ([seed, n]) => {
    const ctx = window.__ctx, g = ctx.game, DT = 1/30, out = []; ctx.combat.applyDamage = () => {}; g.setTeamSizes(5, 1); g.start(); ctx.paused = true;
    const W = ctx.world, B = W.bounds, atk = () => ctx.bots.list.filter(a => a.team === 'ATK' && a.alive);
    const def = ctx.bots.list.find(a => a.team === 'DEF');
    const step = () => { ctx.time += DT; def.position.set(0, 80, 0); def.frozen = true; ctx.player.position.set(0, 80, 0); ctx.bots.update(DT); g.update(DT); if (g.phase === 'live') g.roundTimeLeft = 100; };
    while (!(g.phase === 'live' && g.bomb.state === 'carried' && !g.bomb.carrier.isPlayer) && ctx.time < 1000) step();
    const holds = W.nav.highHolds; let k = 0;
    const rnd = (i) => { const v = Math.sin((+seed * 100 + i) * 78.233) * 43758.5453; return v - Math.floor(v); };
    const t0 = performance.now(); const cols = ctx.physics.colliders.filter(c => c.box.max.y - c.box.min.y < 3 && c.box.max.x - c.box.min.x > 0.8 && c.box.max.z - c.box.min.z > 0.8);
    for (let i = 0; i < n && performance.now() - t0 < 75000; i++) {
      let guard = 0; while (g.bomb.state !== 'carried' && guard++ < 3000) step();
      const c = g.bomb.carrier; if (!c) break; const keep = c.position.clone(); let kind, at;
      if (i % 2) { const h = holds[Math.floor(rnd(i) * holds.length)]; kind = h.roof ? 'roof' : 'floor'; at = [h.x, h.y, h.z]; }
      else { const q = cols[Math.floor(rnd(i) * cols.length)].box; kind = 'crate'; at = [(q.min.x + q.max.x) / 2, q.max.y, (q.min.z + q.max.z) / 2]; }
      c.position.set(...at); g.throwBomb(c); g.bomb.noPick = null; c.position.copy(keep);
      const d0 = Math.min(...atk().map(a => Math.hypot(a.position.x - g.bomb.position.x, a.position.z - g.bomb.position.z)));
      let t = 0, fails = 0; const from = g.bomb.position.clone(); while (g.bomb.state === 'dropped' && t < 90) { step(); t += DT; fails = Math.max(fails, ctx.bots.brain.plan.fetch?.fails || 0); if (!(Math.round(t / DT) % 600)) await new Promise(r => setTimeout(r, 0)); }
      out.push([kind, at.map(v => +v.toFixed(1)).join(), from.toArray().map(v => +v.toFixed(1)).join(), 'd' + d0.toFixed(0), g.bomb.state === 'carried' ? +t.toFixed(0) : 'NEVER ' + t.toFixed(0), fails, g.phase].join(' '));
    }
    return out;
  }, [seed, +n]), null, 1)); await b.close();
})();
