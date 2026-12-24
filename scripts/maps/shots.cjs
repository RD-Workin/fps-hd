// Shot audit: fires real rays from eye height all over the map and compares what stops them with what is drawn.
//   invisible: the shot stops > 25 cm before the first visible surface · through: it goes > 25 cm past one
// "boxes" = the walking colliders (what bullets used before core/shape.js), "game" = physics.raycast as played. The
// reference is three's own Raycaster on the visible meshes, independent of core/shape.js (a sample: it is slow).
// usage: node scripts/maps/shots.cjs [port] [rays] [map id]   (vite preview running)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => /shots|not loaded/.test(m.text()) && console.log(m.text()));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte=${process.argv[4] || 'port'}`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.shots, null, { timeout: 180000 });
  const r = await p.evaluate((N) => {
    const c = __ctx, T = __THREE, B = c.world.bounds, F = c.world.nav.floorAt, P = c.physics; c.paused = true; c.world.render = () => {};
    let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // visible, bullet-stopping meshes: leaves, washing, cables, decals and see-through glass left out
    const ms = [], vis = o => { for (; o; o = o.parent) if (!o.visible && !o.userData.small) return false; return true; };
    c.scene.traverse(o => { const m = [].concat(o.material || {})[0]; if (!o.isMesh || !vis(o) || !o.name || o.isSkinnedMesh || o.isBatchedMesh || (m.transparent && m.opacity < 0.9) || m.alphaTest > 0 || m.isShaderMaterial || /debris|decal|contacts|laundry|cables|birds|glow|markings|shadow/.test(o.name) || /leaf|Tree_1Mat|cables/.test(m.name) && o.name !== 'hd_plants') return; for (let q = o; q; q = q.parent) if (q === c.camera) return; ms.push(o); });
    const rc = new T.Raycaster(), spots = [];
    while (spots.length < N) { const x = B.minX + R() * (B.maxX - B.minX), z = B.minZ + R() * (B.maxZ - B.minZ), f = F(x, z); if (f == null || !P._free(x, f + 0.05, z, 0.35, 1.7, null)) continue; const a = R() * 6.283, e = (R() + R() - 1) * 0.35; spots.push([new T.Vector3(x, f + (R() < 0.75 ? 1.62 : 1.05), z), new T.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e))]); }
    const res = { boxes: { invisible: 0, through: 0 }, game: { invisible: 0, through: 0 } }, where = {}, bad = [];
    for (const [o, d] of spots) {
      rc.set(o, d); rc.far = 60; const h = rc.intersectObjects(ms, false)[0], see = h ? h.distance : 60;
      const near = (P.movable?.raycast(o, d, 60) || { distance: 60 }).distance; // jars and crates: their own model, not in the reference
      for (const k of ['boxes', 'game']) { const g = k === 'boxes' ? P.boxcast(o, d, 60) : P.raycast(o, d, 60), t = g ? g.distance : 60; if (k === 'boxes' ? g?.collider.debris : near < see) continue;
        const w = t < see - 0.25 ? 'invisible' : t > see + 0.25 ? 'through' : null; if (!w) continue; res[k][w]++;
        if (k === 'boxes') { const n = w + ' ' + (w === 'invisible' ? g.collider.material : h.object.name); where[n] = (where[n] || 0) + 1; }
        else bad.push([w, t.toFixed(2), see.toFixed(2), h?.object.name, h?.object.material.name, o.toArray().map(v => +v.toFixed(2)).join(' '), d.toArray().map(v => +v.toFixed(3)).join(' ')].join(' | ')); }
    }
    const time = f => { const t = performance.now(); for (let k = 0; k < 10; k++) for (const s of spots) f(s); return +((performance.now() - t) * 100 / spots.length).toFixed(2); };
    const E = spots.map(([o, d]) => o.clone().addScaledVector(d, 30)); let i = 0;
    const us = { boxes: time(([o, d]) => P.boxcast(o, d, 200)), game: time(([o, d]) => P.raycast(o, d, 200)), sight: time(([o]) => P.lineOfSight(o, E[i++ % E.length])) };
    return { N, res, us, where: Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 25), bad: bad.slice(0, 15) };
  }, +(process.argv[3] || 3000));
  for (const k of ['boxes', 'game']) console.log(`${k}: ${(r.res[k].invisible / r.N * 100).toFixed(1)} % invisible walls, ${(r.res[k].through / r.N * 100).toFixed(1)} % shots through something drawn`);
  console.log('µs per ray', JSON.stringify(r.us)); console.log('boxes, by cause:', r.where.map(w => w.join(' ')).join(' · ')); for (const l of r.bad) console.log('  ', l);
  await b.close();
})();
