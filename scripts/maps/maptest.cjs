// node scripts/maps/maptest.cjs <carte> : loads ?carte=<carte> on the preview server (npx vite preview, :4173), checks that
// every bot route / hold / CTF lane / spawn is on the nav grid and connected, then plays 40 s of 5v5 R&D and reports errors.
const { chromium } = require('playwright');
(async () => {
  const [map = 'barrage', secs = '40'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('console: ' + m.text().slice(0, 200)); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto(`http://localhost:4173/?carte=${map}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 180000 });
  await p.evaluate(() => { const c = window.__ctx; c.world.setQuality('low'); c.game.setTeamSizes(4, 5); c.game.start(); c.paused = false; c.hud?.showMenu?.(null); });
  await p.waitForTimeout(2500);
  console.log(await p.evaluate(() => {
    const c = window.__ctx, W = c.world, nav = c.bots.nav, o = [], fa = W.nav.floorAt;
    o.push(`map ${W.mapId} colliders ${c.physics.colliders.length} nav ${W.nav.colliders.length} storeys ${W.nav.storeys.length} highHolds ${W.nav.highHolds.length}`);
    const bad = (x, z) => !nav.isWalkable(x, z);
    const seg = (tag, pts) => { for (let i = 0; i < pts.length; i++) { const [x, z] = pts[i]; if (bad(x, z)) o.push(`  ${tag} pt${i} (${x},${z}) NOT WALKABLE floor=${fa(x, z)}`); if (i) { const [a, bb] = pts[i - 1]; const r = nav.findPath(a, bb, x, z); if (!r) o.push(`  ${tag} ${i - 1}->${i} (${a},${bb})->(${x},${z}) NO PATH`); else { const L = r.reduce((s, q, k) => s + (k ? Math.hypot(q.x - r[k - 1].x, q.z - r[k - 1].z) : 0), 0), d = Math.hypot(x - a, z - bb); if (L > d * 2.5 + 10) o.push(`  ${tag} ${i - 1}->${i} detour ${L.toFixed(0)} m for ${d.toFixed(0)} m`); } } } };
    for (const k in W.nav.routes) W.nav.routes[k].forEach((r, i) => seg(`route ${k}${i}`, r));
    for (const k in W.nav.holds) W.nav.holds[k].forEach((h, i) => { if (bad(h.x, h.z)) o.push(`  hold ${k}${i} (${h.x},${h.z}) NOT WALKABLE`); });
    W.nav.chokes.forEach(([x, z], i) => { if (bad(x, z)) o.push(`  choke ${i} (${x},${z}) NOT WALKABLE`); });
    W.ctf.lanes.forEach((l, i) => seg(`lane ${i}`, l));
    for (const t of ['ATK', 'DEF']) W.spawns[t].forEach((s, i) => { if (bad(s.pos.x, s.pos.z)) o.push(`  spawn ${t}${i} (${s.pos.x},${s.pos.z}) NOT WALKABLE`); });
    for (const s of W.bombSites) for (const t of ['ATK', 'DEF']) { const sp = W.spawns[t][0].pos, r = nav.findPath(sp.x, sp.z, s.center.x, s.center.z); o.push(`  ${t} -> ${s.name}: ${r ? r.reduce((a, q, k) => a + (k ? Math.hypot(q.x - r[k - 1].x, q.z - r[k - 1].z) : 0), 0).toFixed(0) + ' m' : 'NO PATH'}`); }
    const shore = W.zombieShore || null; o.push(`  zombie shore given: ${shore ? shore.length : 'default'}`);
    return o.join('\n');
  }));
  await p.waitForTimeout(+secs * 1000);
  console.log(await p.evaluate(() => { const c = window.__ctx, g = c.game; return `t=${c.time.toFixed(1)} after play: phase ${g.phase} round ${g.round} score ${JSON.stringify(g.score)} bomb ${g.bomb?.state} alive ${c.actors.filter(a => a.alive).length}/${c.actors.length} stuck? ` + c.bots.list.filter(b => b.alive).map(b => `${b.name}@${b.position.x.toFixed(0)},${b.position.y.toFixed(1)},${b.position.z.toFixed(0)}`).join(' '); }));
  console.log('errors:', JSON.stringify([...new Set(errs)].slice(0, 12), null, 1));
  await b.close();
})();
