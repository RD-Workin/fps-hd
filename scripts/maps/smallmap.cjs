// node scripts/maps/smallmap.cjs [port] [map id, ruines] : checks one of the other maps in the game itself (npx vite build && npx vite preview --port 4173).
// 1. every walkable cell of the bots' grid is reachable, spawns included · 2. route lengths between the bases, the centre and the
// main places · 3. the player's own body walks 500 random routes to the end, jumping only where the bots do (sides of the Perchoir), then 200 routes from or to a point under a deck (Station polaire) · 4. sight lines at eye height, between bases too.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }), errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte=${process.argv[3] || 'ruines'}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { const c = window.__ctx; c.world.render = () => {}; c.game.setMode('tdm'); c.game.setTeamSizes(5, 6); c.game.start(); c.paused = true; });
  await p.waitForFunction(() => window.__ctx.bots.nav, null, { timeout: 30000 });
  const r = await p.evaluate(() => {
    const c = __ctx, T = __THREE, W = c.world, nav = c.bots.nav, P = c.physics, F = W.nav.floorAt, S = W.spawns; c.paused = true; W.render = () => {};
    let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const len = q => q.reduce((a, v, k) => a + (k ? Math.hypot(v.x - q[k - 1].x, v.z - q[k - 1].z) : 0), 0);
    const at = i => ({ x: nav.centerX(i), z: nav.centerZ(i) }), open = []; for (let i = 0; i < nav.w * nav.h; i++) if (!nav.blocked[i] && F(at(i).x, at(i).z) != null) open.push(i);
    // flood fill (the grid walks straight between free neighbours)
    const start = open.find(i => Math.hypot(at(i).x - S.ATK[0].pos.x, at(i).z - S.ATK[0].pos.z) < 0.6), seen = new Set([start]), st = [start];
    while (st.length) { const i = st.pop(); for (const d of [1, -1, nav.w, -nav.w]) { const j = i + d; if (!nav.blocked[j] && !seen.has(j)) { seen.add(j); st.push(j); } }
      if (nav.tunnels) for (const l of nav.links.get(i) || []) if (!seen.has(l.to)) { seen.add(l.to); st.push(l.to); } } // under the decks
    const isolated = open.filter(i => !seen.has(i)).map(i => [at(i).x, at(i).z].map(v => +v.toFixed(1)).join(','));
    const spawns = ['ATK', 'DEF'].flatMap(t => S[t].filter(s => !nav.isWalkable(s.pos.x, s.pos.z)).map(s => t + ' ' + s.pos.x + ',' + s.pos.z));
    const o = S.ATK[4].pos, route = (x, z, y) => { const q = nav.findPath(o.x, o.z, x, z, undefined, null, o.y, y); return q ? +len([o, ...q]).toFixed(0) : null; };
    const routes = { ...(W.map === 'ruines' ? { centre: route(-3, 6), hallNorth: route(-4, -22), hallSouth: route(4, 22) } : Object.fromEntries([...W.domination.map(z => ['zone ' + z.name, route(z.center.x, z.center.z + (z.name === 'B' ? 4 : 0))]), ...W.allSites.map(s => ['site ' + s.name, route(s.center.x, s.center.z)]), ['under the central bridge', route(0, 4, 0)]])), base: route(S.DEF[4].pos.x, S.DEF[4].pos.z) };
    // body: follows the path at running speed; blocked = no progress for 1.5 s
    const blocked = []; let walked = 0;
    const below = (nav.tunnels || []).flatMap(t => { const l = []; for (let i = 0; i < t.grid.w * t.grid.h; i++) { const p = { x: t.grid.centerX(i), z: t.grid.centerZ(i), y: 0 }; if (!t.grid.blocked[i] && nav.layerAt(p.x, p.z, 0)) l.push(p); } return l; });
    for (let n = 0; n < (below.length ? 700 : 500); n++) {
      const pick = l => l[(R() * l.length) | 0], up = () => { const p = at(pick(open)); return { ...p, y: F(p.x, p.z) }; }, a = n >= 500 && n % 2 ? pick(below) : up(), z = n >= 500 && n % 4 !== 1 ? pick(below) : up(), q = nav.findPath(a.x, a.z, z.x, z.z, undefined, null, a.y, z.y); if (!q) { blocked.push(['no path', a, z]); continue; }
      const pos = new T.Vector3(a.x, a.y, a.z), vel = new T.Vector3(); let k = 0, best = 1e9, idle = 0, ground = true;
      while (k < q.length) {
        const dx = q[k].x - pos.x, dz = q[k].z - pos.z, d = Math.hypot(dx, dz); if (d < 0.25) { k++; best = 1e9; idle = 0; continue; }
        if (d < best - 0.01) { best = d; idle = 0; } else if (++idle > 75) { blocked.push([pos.x, pos.y, pos.z].map(v => +v.toFixed(1)).join(' ') + ' to ' + q[k].x.toFixed(1) + ' ' + q[k].z.toFixed(1)); break; }
        const v = Math.min(5.6, d * 50); vel.x = dx / d * v; vel.z = dz / d * v; if (q[k].jump === 'up' && ground) vel.y = 7.2; ground = P.moveActor(pos, vel, 1 / 50, 0.35, 1.8).onGround; walked += v / 50;
      }
      if (k === q.length && Math.abs(pos.y - z.y) > 2) blocked.push(`wrong floor ${pos.y.toFixed(1)} instead of ${z.y} at ${z.x.toFixed(1)} ${z.z.toFixed(1)}`);
    }
    // sight lines: 400 points x 72 directions
    const O = new T.Vector3(), D = new T.Vector3(), L = [];
    for (let n = 0; n < 400; n++) { const a = at(open[(R() * open.length) | 0]); O.set(a.x, F(a.x, a.z) + 1.6, a.z); for (let k = 0; k < 72; k++) { D.set(Math.cos(k * Math.PI / 36), 0, Math.sin(k * Math.PI / 36)); L.push(P.raycast(O, D, 200)?.distance ?? 200); } }
    L.sort((x, y) => x - y); let seenBase = 0;
    for (const s of S.ATK) for (const e of S.DEF) { O.set(s.pos.x, s.pos.y + 1.6, s.pos.z); D.set(e.pos.x - s.pos.x, 0, e.pos.z - s.pos.z); const d = D.length(); D.normalize(); if (!P.raycast(O, D, d)) seenBase++; }
    return { cells: open.length, isolated: isolated.length, isolatedAt: isolated.slice(0, 8), spawnsBlocked: spawns, routes, body: { routes: below.length ? 700 : 500, metres: Math.round(walked), blocked: blocked.length, at: blocked.slice(0, 10) },
      sight: { median: +L[L.length >> 1].toFixed(0), p95: +L[(L.length * 0.95) | 0].toFixed(0), max: +L.at(-1).toFixed(0), baseToBase: seenBase } };
  });
  console.log(JSON.stringify(r, null, 1)); if (errs.length) console.log('ERRORS', errs.slice(0, 5));
  await b.close();
})();
