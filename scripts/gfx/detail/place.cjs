// Where the wall / ground decals of src/world/hddetail.js go: rays cast from the streets on the real façades of the
// photoreal map, in the running game. A decal is kept only if its whole rectangle lies on one flat wall of a suitable
// material (never over a window, a shutter, a moulding). The story: shells and bullets around the two bomb sites, the
// landing and the middle squares; posters and graffiti in the civilian streets; streaks everywhere.
// usage: npx vite build && npx vite preview --port 4173, then: node scripts/gfx/detail/place.cjs [port]
//   -> public/assets/world/map/detail.json { decals: [[kind, x, y, z, nx, ny, nz, w, h, angle]], craters: [[x, y, z, nx, nz, size]] }
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.hiddenRoots, null, { timeout: 180000 });
  const out = await p.evaluate(() => {
    const T = window.__THREE, c = window.__ctx, W = c.world, KINDS = ['craterA', 'craterB', 'burst', 'strafe', 'soot', 'crack', 'posterSea', 'posterCircus', 'posterNotice', 'posterCafe', 'streak', 'graffiti', 'stain'];
    let s = 4242; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    // walls of the HD map, indexed on a 4 m grid by triangle (axis-aligned façades only)
    const tri = new Map(), key = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4), v = [new T.Vector3(), new T.Vector3(), new T.Vector3()], n = new T.Vector3(), e = new T.Vector3();
    c.scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !/^hd_(?!debris|decals|cables|laundry|smoke|birds)/.test(o.material?.name || '')) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count, m = o.material.name.slice(3); o.updateWorldMatrix(true, false);
      for (let t = 0; t < N; t += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(o.matrixWorld);
        n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0])); if (n.lengthSq() < 1e-10) continue; n.normalize();
        const q = { a: v[0].clone(), b: v[1].clone(), c: v[2].clone(), m };
        const x0 = Math.min(v[0].x, v[1].x, v[2].x), x1 = Math.max(v[0].x, v[1].x, v[2].x), z0 = Math.min(v[0].z, v[1].z, v[2].z), z1 = Math.max(v[0].z, v[1].z, v[2].z);
        for (let i = Math.floor((x0 - 0.01) / 4); i <= Math.floor((x1 + 0.01) / 4); i++) for (let j = Math.floor((z0 - 0.01) / 4); j <= Math.floor((z1 + 0.01) / 4); j++) { const k = i + ',' + j; let l = tri.get(k); if (!l) tri.set(k, l = []); l.push(q); }
      }
    });
    const ray = new T.Ray(), hit = new T.Vector3();
    const cast = (o, d, far) => { // nearest map triangle along a short ray
      ray.origin.copy(o); ray.direction.copy(d); const cells = new Set(); for (let t = 0; t <= far + 0.5; t += 0.5) cells.add(key(o.x + d.x * t, o.z + d.z * t));
      let best = null, bd = far; for (const k of cells) for (const q of tri.get(k) || []) if (ray.intersectTriangle(q.a, q.b, q.c, false, hit)) { const l = hit.distanceTo(o); if (l < bd) { bd = l; best = q; } }
      return best && { d: bd, m: best.m };
    };
    const OKW = { shell: /^(plaster|rampart|stone$|quay)/, art: /^plaster/, any: /^(plaster|rampart|stone$|quay|corr)/ };
    const nearest = (x, z, L) => Math.min(...L.map(([a, b]) => Math.hypot(a - x, b - z)));
    const HOT = [[-56, -12], [60, -6], [0, 21], [0, -8], [0, 46], [-40, 40], [40, 30], [0, -34]];
    const decals = [], craters = [], taken = [];
    const free = (x, y, z, rad) => taken.every(t => Math.hypot(t[0] - x, t[1] - y, t[2] - z) > (t[3] + rad) * 0.62);
    const o = new T.Vector3(), d = new T.Vector3(), q = new T.Vector3();
    // try to put a w x h rectangle centred at height yc above the floor on the wall seen from (x, z) looking (dx, dz)
    function wall(kind, x, z, dx, dz, yc, w, h, re, ang = 0, tight = 0.86) {
      const f = W.nav.floorAt(x, z); if (f == null) return null;
      d.set(dx, 0, dz); o.set(x, f + yc, z); const c0 = cast(o, d, 3); if (!c0 || !re.test(c0.m)) return null;
      const px = x + dx * c0.d, pz = z + dz * c0.d, rad = Math.hypot(w, h) / 2; if (!free(px, f + yc, pz, rad)) return null;
      for (const u of [-0.5, -0.17, 0.17, 0.5]) for (const t of [-0.5, -0.25, 0, 0.25, 0.5]) { q.set(o.x + dz * u * w * tight, o.y + t * h * tight, o.z - dx * u * w * tight); const k = cast(q, d, 3); if (!k || Math.abs(k.d - c0.d) > 0.012 || !re.test(k.m)) return null; }
      taken.push([px, f + yc, pz, rad]); const R = a => Math.round(a * 1000) / 1000;
      decals.push([KINDS.indexOf(kind), R(px), R(f + yc), R(pz), -dx, 0, -dz, R(w), R(h), R(ang)]); return [px, f + yc, pz, -dx, -dz];
    }
    const B = W.coreBounds, DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const go = (kind, count, fn) => { let k = 0; for (let i = 0; i < 26000 && k < count; i++) { const x = B.minX + r() * (B.maxX - B.minX), z = B.minZ + r() * (B.maxZ - B.minZ), [dx, dz] = DIR[Math.floor(r() * 4)]; if (W.nav.floorAt(x, z) == null) continue; if (fn(x, z, dx, dz)) k++; } return k; };
    const hot = (x, z, k) => r() < Math.exp(-nearest(x, z, HOT) / k);
    const N = {};
    N.crater = go('crater', 46, (x, z, dx, dz) => { if (!hot(x, z, 14)) return 0; const w = 1.3 + r() * 1.7, yc = 0.9 + w * 0.36 + r() * 3.4, h = wall(r() < 0.5 ? 'craterA' : 'craterB', x, z, dx, dz, yc, w, w, OKW.shell, (r() - 0.5) * 0.5, 0.7);
      if (h) { craters.push([h[0], h[1], h[2], h[3], h[4], w * 0.6].map(a => Math.round(a * 100) / 100)); if (r() < 0.6) { taken.pop(); wall('soot', x, z, dx, dz, yc + 0.35, w * 1.5, w * 1.6, OKW.any, r() * 6, 0.45); decals.push(decals.splice(decals.length - 2, 1)[0]); } } return h; });
    N.burst = go('burst', 130, (x, z, dx, dz) => hot(x, z, 20) && wall(r() < 0.6 ? 'burst' : 'strafe', x, z, dx, dz, 0.8 + r() * 2.6, 1.0 + r() * 1.1, 1.0 + r() * 0.9, OKW.any, (r() - 0.5) * 0.8, 0.8));
    N.crack = go('crack', 60, (x, z, dx, dz) => { const w = 1.4 + r() * 1.6; return wall('crack', x, z, dx, dz, 1 + w / 2 + r() * 3, w, w, OKW.shell, r() * 6.28, 0.7); });
    N.streak = go('streak', 110, (x, z, dx, dz) => { const h = 1.3 + r() * 1.5; return wall('streak', x, z, dx, dz, 0.95 + h / 2 + r() * 3.5, 0.8 + r() * 0.9, h, OKW.any, 0, 0.9); });
    N.poster = go('poster', 70, (x, z, dx, dz) => { if (z < -30 || hot(x, z, 5)) return 0; const h = 0.62 + r() * 0.2, k = ['posterSea', 'posterCircus', 'posterNotice', 'posterCafe'][Math.floor(r() * 4)]; let g = wall(k, x, z, dx, dz, 1.55 + (r() - 0.5) * 0.3, h * 0.714, h, OKW.art, (r() - 0.5) * 0.08, 1);
      if (g && r() < 0.55) for (let t = 1; t < 3; t++) wall(r() < 0.5 ? k : 'posterNotice', x + dz * t * h * 0.78, z - dx * t * h * 0.78, dx, dz, 1.55 + (r() - 0.5) * 0.12, h * 0.714, h, OKW.art, (r() - 0.5) * 0.08, 1); return g; });
    N.graffiti = go('graffiti', 12, (x, z, dx, dz) => z > -28 && wall('graffiti', x, z, dx, dz, 1.6 + r() * 0.3, 1.5, 1.5, OKW.art, 0, 0.8));
    // ground: stains on flat floor only (scorch marks read as the shadow of something floating)
    const flat = (x, z, k) => { const f = W.nav.grid, y = W.nav.floorAt(x, z); if (y == null) return null; for (const [a, b] of [[k, 0], [-k, 0], [0, k], [0, -k], [k, k], [-k, -k], [k, -k], [-k, k]]) if (W.nav.floorAt(x + a, z + b) !== y) return null; return f && y; };
    const ground = (kind, count, size, near) => { let k = 0; for (let i = 0; i < 9000 && k < count; i++) { const x = B.minX + r() * (B.maxX - B.minX), z = B.minZ + r() * (B.maxZ - B.minZ), w = size[0] + r() * size[1]; if (near && !hot(x, z, near)) continue; const y = flat(x, z, w * 0.5); if (y == null || !free(x, y, z, w * 0.5)) continue; taken.push([x, y, z, w * 0.5]); decals.push([KINDS.indexOf(kind), +x.toFixed(2), y + 0.004, +z.toFixed(2), 0, 1, 0, +w.toFixed(2), +w.toFixed(2), +(r() * 6.28).toFixed(2)]); k++; } return k; };
    N.stain = ground('stain', 80, [0.6, 1.4]);
    return { N, data: { decals, craters } };
  });
  const f = path.join(__dirname, '../../../public/assets/world/map/detail.json'); fs.writeFileSync(f, JSON.stringify(out.data));
  console.log(out.N, out.data.decals.length, 'decals', fs.statSync(f).size, 'bytes'); await b.close();
})();
