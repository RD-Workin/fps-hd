// Walk audit: sends the player's own body (physics.moveActor) in every direction all over the map.
//   invisible: it is stopped with > 30 cm of nothing drawn in front of it, from knee to head (a graze of < 10 cm on an edge is not counted) · through: its centre
//   crosses something drawn between knee and head
// usage: node scripts/maps/walk.cjs [port] [n walks] [n lines]   (vite preview running); another map: "4173/?carte=archipel&x="
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.shots, null, { timeout: 180000 });
  const r = await p.evaluate((N) => {
    const c = __ctx, T = __THREE, B = c.world.bounds, F = c.world.nav.floorAt, P = c.physics, S = P.shape, RAD = 0.35, H = 1.8; c.paused = true; c.world.render = () => {};
    let seed = 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.707, 0.707], [-0.707, 0.707], [0.707, -0.707], [-0.707, -0.707]], inv = new Map(), thr = new Map(); let stops = 0, nInv = 0, nThr = 0, walks = 0;
    const o = new T.Vector3(), d = new T.Vector3(), add = (m, k, v) => { let e = m.get(k); if (!e) m.set(k, e = { n: 0, ...v }); e.n++; };
    // free space drawn in front of the body: the nearest face over its width and height
    const gap = (x, y, z, dx, dz) => { let g = 9; for (let h = 0.4; h < H; h += 0.02) for (const s of [-0.45, -0.34, -0.17, 0, 0.17, 0.34, 0.45]) { const t = S.cast(x - dz * s, y + h, z + dx * s, dx, 0, dz, 9); if (t < g) g = t; const u = P.movable.raycast(o.set(x - dz * s, y + h, z + dx * s), d.set(dx, 0, dz), g); if (u) g = u.distance; } return g; };
    while (walks < N) {
      const x = B.minX + R() * (B.maxX - B.minX), z = B.minZ + R() * (B.maxZ - B.minZ), f = F(x, z); if (f == null || !P._free(x, f + 0.05, z, RAD, H, null)) continue; walks++;
      for (const [dx, dz] of D.slice(0, 4)) {
        const pos = new T.Vector3(x, f, z), vel = new T.Vector3(), V = 5;
        for (let i = 0; i < 90; i++) {
          const px = pos.x, py = pos.y, pz = pos.z; vel.x = dx * V; vel.z = dz * V; P.moveActor(pos, vel, 1 / 50, RAD, H); const m = Math.hypot(pos.x - px, pos.z - pz);
          if (m > 0.02) { let t = 0, w = -1; for (let h = 0.55; h < 1.7; h += 0.23) if (S.cast(px, pos.y + h, pz, dx, 0, dz, m + 0.02) < Infinity) { t++; w = h; }
            if (t) { nThr++; S.cast(px, pos.y + w, pz, dx, 0, dz, m + 0.02); add(thr, Math.round(px) + ' ' + Math.round(pz), { at: [px, pos.y, pz].map(v => +v.toFixed(1)).join(' '), h: +w.toFixed(1), what: S.kind.material, hits: t }); break; } continue; }
          stops++; const g = gap(pos.x, pos.y, pos.z, dx, dz) - RAD * (Math.abs(dx * dz) > 0.1 ? 1.41 : 1); if (g <= 0.3) break;
          nInv++; let who = null, near = 9; for (const q of P.colliders) { const b = q.box; if (b.max.y < pos.y + 0.46 || b.min.y > pos.y + H || pos.x + RAD < b.min.x - 0.03 || pos.x - RAD > b.max.x + 0.03 || pos.z + RAD < b.min.z - 0.03 || pos.z - RAD > b.max.z + 0.03) continue; who = q; if (P.barriers.includes(q)) break; } // the sea wall behind a bollard is the edge of the map
          if (P.barriers.includes(who)) { nInv--; break; }
          const b = who?.box; add(inv, b ? [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(v => +v.toFixed(2)).join(' ') : 'step ' + Math.round(pos.x) + ' ' + Math.round(pos.z), { mat: who?.material, gap: +g.toFixed(2), at: [pos.x, pos.y, pos.z].map(v => +v.toFixed(1)).join(' '), dir: dx + ',' + dz }); break;
        }
      }
    }
    const L = m => [...m].sort((a, b) => b[1].n - a[1].n); return { walks: walks * 4, stops, nInv, nThr, inv: L(inv), thr: L(thr) };
  }, +(process.argv[3] || 6000));
  const L = +(process.argv[4] || 40);
  console.log(`${r.walks} walks, ${r.stops} stops: ${r.nInv} on an invisible wall (${(r.nInv / r.stops * 100).toFixed(1)} %, ${r.inv.length} colliders), ${r.nThr} through something drawn (${r.thr.length} places)`);
  for (const [k, v] of r.inv.slice(0, L)) console.log('  invisible', k, JSON.stringify(v)); for (const [k, v] of r.thr.slice(0, L)) console.log('  through', k, JSON.stringify(v));
  await b.close();
})();
