// Grenade audit: throws from all over the map must come to rest on a floor, never under it or outside the map.
// usage: node scripts/maps/throws.cjs [port] [n]   (vite preview running)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.hiddenRoots, null, { timeout: 180000 });
  console.log(JSON.stringify(await p.evaluate((N) => {
    const c = __ctx, T = __THREE, B = c.world.bounds, F = c.world.nav.floorAt, P = c.physics, R0 = 0.06; c.paused = true; c.world.render = () => {};
    let seed = 5; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, r = { throws: 0, under: 0, out: 0, ms: 0, at: [] }, t0 = performance.now(), d = new T.Vector3(), g = new T.Vector3();
    const cast = P.throwcast ? (o, e, l) => P.throwcast(o, e, l) : (o, e, l) => P.raycast(o, e, l);
    while (r.throws < N) { // same step as grenades/index.js
      const x = B.minX + R() * (B.maxX - B.minX), z = B.minZ + R() * (B.maxZ - B.minZ), f = F(x, z); if (f == null || !P._free(x, f + 0.05, z, 0.35, 1.7, null)) continue; r.throws++;
      const a = R() * 6.283, e = R() * 0.9 - 0.1, p = new T.Vector3(x, f + 1.5, z), v = new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).multiplyScalar(17);
      for (let i = 0; i < 200; i++) { const dt = 1 / 60; v.y -= 14 * dt; const l = v.length() * dt; d.copy(v).normalize(); const h = cast(p, d, l + R0); let gr = false;
        if (h) { p.copy(h.point).addScaledVector(h.normal, R0 + 0.002); P.liftOut?.(p, R0); const n = v.dot(h.normal); if (n < 0) { v.addScaledVector(h.normal, -n * 1.42); g.copy(v).addScaledVector(h.normal, -v.dot(h.normal)); v.addScaledVector(g, -0.28); gr = h.normal.y > 0.7; } } else p.addScaledVector(v, dt);
        if (p.y < R0) { p.y = R0; v.y = -v.y * 0.42; v.x *= 0.72; v.z *= 0.72; gr = true; } if (gr && Math.abs(v.y) < 0.6) { const k = Math.exp(-dt * 2.6); v.x *= k; v.z *= k; } }
      const q = F(p.x, p.z); if (p.x < B.minX || p.x > B.maxX || p.z < B.minZ || p.z > B.maxZ) r.out++; else if (q != null && p.y < q - 0.1) { r.under++; if (r.at.length < 10) r.at.push([p.x, p.y, p.z, q].map(v => +v.toFixed(2)).join(' ')); } }
    r.ms = +((performance.now() - t0) / N).toFixed(2); return r;
  }, +(process.argv[3] || 1500))));
  await b.close();
})();
