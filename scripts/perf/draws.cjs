// Which objects make the draw calls / triangles of a pass (dev only): node scripts/perf/draws.cjs [url]  (PASS=shadow for the
// shadow refresh, POS=[x,y,z,yaw], SEED=n). Prints object (top 2 parents) / calls / k triangles summed over 4 frames.
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://localhost:4173/?carte=port';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  if (process.env.PASS) await p.addInitScript(v => { window.__PASS = v; }, process.env.PASS);
  await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 120000 });
  await p.waitForFunction(() => window.__prewarmed, null, { timeout: 300000, polling: 1000 }); await p.waitForTimeout(2000);
  const r = await p.evaluate(async (POS) => {
    const ctx = window.__ctx, R = ctx.renderer, post = ctx.world.post;
    ctx.world.setQuality('high'); ctx.game.setTeamSizes?.(9, 10); ctx.game.start(); ctx.paused = false;
    for (let i = 0; i < 30; i++) await new Promise(r => requestAnimationFrame(r));
    if (POS) { ctx.player.position.set(POS[0], POS[1], POS[2]); ctx.player.yaw = POS[3]; }
    for (let i = 0; i < 5; i++) await new Promise(r => requestAnimationFrame(r));
    const tally = {}; let on = false;
    const key = o => { let n = o; const chain = []; while (n && n !== ctx.scene) { chain.push(n.name || n.type); n = n.parent; } return chain.reverse().slice(0, 2).join('/').replace(/_(\d+)$/, '') + (o.isInstancedMesh ? ' [inst]' : '') + (o.isSkinnedMesh ? ' [skin]' : ''); };
    const rbd = R.renderBufferDirect.bind(R);
    R.renderBufferDirect = (cam, scene, geo, mat, obj, group) => { if (on) { const k = key(obj); const t = tally[k] ||= { calls: 0, ktri: 0 }; t.calls++; const idx = geo.index ? geo.index.count : geo.attributes.position.count; t.ktri += (group ? group.count : idx) / 3 * (obj.isInstancedMesh ? obj.count : 1) / 1000; } return rbd(cam, scene, geo, mat, obj, group); };
    const PASS = window.__PASS || 'main'; const rp = PASS === 'shadow' ? R.shadowMap : post.composer.passes[0], orr = rp.render.bind(rp); rp.render = (...a) => { on = rp !== R.shadowMap || R.shadowMap.needsUpdate; try { return orr(...a); } finally { on = false; } };
    for (let i = 0; i < 4; i++) await new Promise(r => requestAnimationFrame(r));
    rp.render = orr; R.renderBufferDirect = rbd;
    return Object.entries(tally).map(([k, v]) => [k, v.calls, Math.round(v.ktri)]).sort((a, b) => b[1] - a[1]).slice(0, 40);
  }, process.env.POS ? JSON.parse(process.env.POS) : null);
  for (const l of r) console.log(l.join('\t'));
  await b.close();
})();
