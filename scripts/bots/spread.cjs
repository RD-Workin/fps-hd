// How spread out are the bots? Matches without rendering, bots only (the player stays out).
// npx vite build && npx vite preview --port 4173, then
// node scripts/bots/spread.cjs http://localhost:4173/ <tdm|dom|ffa|ctf> <perSide> <simulated seconds> [heatmap.png|-] [easy|normal|veteran]
// near: other bots of the side (ffa: any) within 8 m of each bot · heap: share of all living bots inside the most crowded 12 m circle ·
// crowded: share of the time with 5 bots or more within 8 m of a bot · area: effective number of 8 m cells in use (exp of the entropy) ·
// centre: share of the time within 25 m of the middle of the map · kpm: kills per minute ·
// dist: metres between killer and victim (median, 90th percentile) · places: share of the time per place (nearest name on the map, same floor).
const { chromium } = require('playwright');
(async () => {
  const [url, mode = 'tdm', side = '10', secs = '300', png0 = '-', skill = 'normal'] = process.argv.slice(2);
  const png = png0 === '-' ? null : png0;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; });
  await p.waitForTimeout(6000); // HD map props and their colliders
  const r = await p.evaluate(async ([mode, side, secs, png, skill]) => {
    const c = window.__ctx, g = c.game, DT = 1 / 30, hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    c.bots.setSkill?.(skill); g.setMode(mode); g.setTeamSizes(side, side); g.setFfaSettings?.({ bots: side * 2 }); g.start();
    const S = { n: 0, near: 0, heap: 0, crowd: 0, centre: 0, ticks: 0, kills: 0, games: 1, live: 0 }, cells = new Map(), B = c.world.coreBounds || c.world.bounds, mid = { x: (B.minX + B.maxX) / 2, z: (B.minZ + B.maxZ) / 2 }, dots = [];
    const dist = [], where = {}, F = c.world.nav.floorAt, names = c.world.minimap.labels.map(l => ({ ...l, y: F(l.x, l.z) ?? 0 }));
    c.events.on('actor:killed', e => { S.kills++; if (e.killer && e.killer !== e.victim) dist.push(hd(e.killer.position, e.victim.position)); });
    const place = P => { let b = null, bd = 1e9; for (const l of names) { const d = hd(l, P) + (Math.abs(l.y - P.y) > 1.4 ? 12 : 0); if (d < bd) { bd = d; b = l; } } return b?.text; };
    for (let f = 0; f < secs / DT; f++) {
      c.time += DT; c.bots.update(DT); g.update(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.paused = true; c.effects?.update?.(DT);
      if (g.phase === 'over') { g.restart(); S.games++; }
      c.player.alive = false; for (const k of ['tdm', 'dom', 'ffa', 'gun', 'ctf']) if (c.player[k]) c.player[k].respawnAt = null; c.player.position.set(0, -50, 0);
      if (f % 900 === 0) await new Promise(r => setTimeout(r, 0));
      if (g.phase === 'live') S.live += DT;
      if (f % 15 || g.phase !== 'live') continue;
      const L = c.bots.list.filter(a => a.alive); if (L.length < 4) continue;
      let top = 0; S.ticks++;
      for (const a of L) {
        const P = a.position; let m = 0, all = 0, twelve = 0;
        for (const o of L) { const d = hd(P, o.position); if (d < 12) twelve++; if (o !== a && d < 8) { all++; if (['ffa', 'gun'].includes(mode) || o.team === a.team) m++; } }
        S.n++; S.near += m; S.crowd += all >= 5; S.centre += hd(P, mid) < 25; top = Math.max(top, twelve / L.length);
        const w = place(P); where[w] = (where[w] || 0) + 1;
        const k = Math.floor(P.x / 8) + ',' + Math.floor(P.z / 8); cells.set(k, (cells.get(k) || 0) + 1); dots.push([P.x, P.z, a.team === 'ATK']);
      }
      S.heap += top;
    }
    let H = 0; for (const v of cells.values()) { const q = v / S.n; H -= q * Math.log(q); }
    dist.sort((a, b) => a - b); const q = k => Math.round(dist[Math.floor(dist.length * k)] || 0);
    const places = Object.fromEntries(Object.entries(where).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, Math.round(100 * v / S.n)]));
    let img = null;
    if (png) {
      const nav = c.bots.nav, K = 6, cv = document.createElement('canvas'); cv.width = (B.maxX - B.minX) * K; cv.height = (B.maxZ - B.minZ) * K; const x = cv.getContext('2d');
      x.fillStyle = '#10161d'; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = '#33404e';
      for (let i = 0; i < nav.w * nav.h; i++) if (!nav.blocked[i]) x.fillRect((nav.centerX(i) - nav.cell / 2 - B.minX) * K, (nav.centerZ(i) - nav.cell / 2 - B.minZ) * K, nav.cell * K + 1, nav.cell * K + 1);
      for (const [px, pz, atk] of dots) { x.fillStyle = mode === 'ffa' ? 'rgba(255,190,70,.12)' : atk ? 'rgba(64,217,255,.13)' : 'rgba(255,106,60,.13)'; x.beginPath(); x.arc((px - B.minX) * K, (pz - B.minZ) * K, 7, 0, 7); x.fill(); }
      img = cv.toDataURL('image/png');
    }
    return { near: +(S.near / S.n).toFixed(2), heap: +(100 * S.heap / S.ticks).toFixed(0), crowded: +(100 * S.crowd / S.n).toFixed(1), area: +Math.exp(H).toFixed(0), centre: +(100 * S.centre / S.n).toFixed(0), kpm: +(S.kills / S.live * 60).toFixed(1), games: S.games, dist: [q(0.5), q(0.9)], places, img };
  }, [mode, +side, +secs, png, skill]);
  if (r.img) require('fs').writeFileSync(png, Buffer.from(r.img.split(',')[1], 'base64')); delete r.img;
  console.log(mode, side + 'c' + side, JSON.stringify(r)); if (errs.length) console.log('ERRORS', [...new Set(errs)].slice(0, 5));
  await b.close();
})();
