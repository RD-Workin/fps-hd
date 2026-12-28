// Collision audit: does what you see stop you, and does what stops you show? Compares the visible geometry (10 cm voxels)
// with the physics boxes, between shin and head height, wherever a player can stand.
//   walk-through: visible voxels outside every collider, per object · invisible: collider faces with nothing drawn near
// usage: node scripts/maps/collisions.cjs [port] [n lines]   (vite preview running)
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 64, height: 36 } }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${process.argv[2] || 4173}/?carte`, { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.hiddenRoots, null, { timeout: 180000 });
  const r = await p.evaluate(() => {
    const T = window.__THREE, c = window.__ctx, V = 0.1, F = c.world.nav.floorAt, B = c.world.bounds;
    // dense voxel grid: object number + 1 of the first surface seen in the voxel (0 = empty)
    const NX = Math.ceil((B.maxX - B.minX) / V) + 2, NY = 90, NZ = Math.ceil((B.maxZ - B.minZ) / V) + 2, vox = new Uint16Array(NX * NY * NZ);
    const lo = 0.35, hi = 1.6, id = (x, y, z) => { const i = Math.floor((x - B.minX) / V) + 1, j = Math.floor(y / V), k = Math.floor((z - B.minZ) / V) + 1; return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : (i * NZ + k) * NY + j; };
    const cell = 2, G = new Map(), gk = (x, z) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
    c.physics.colliders.forEach((q, n) => { const b = q.box; if (b.min.y < -500) return; for (let i = Math.floor((b.min.x - 0.3) / cell); i <= Math.floor((b.max.x + 0.3) / cell); i++) for (let k = Math.floor((b.min.z - 0.3) / cell); k <= Math.floor((b.max.z + 0.3) / cell); k++) { const g = i * 1000 + k; let l = G.get(g); if (!l) G.set(g, l = []); l.push(q.box); } });
    const inside = (x, y, z, e) => (G.get(gk(x, z)) || []).some(b => x > b.min.x - e && x < b.max.x + e && y > b.min.y - e && y < b.max.y + e && z > b.min.z - e && z < b.max.z + e);
    const objs = [], a = new T.Vector3(), d = new T.Vector3(), e = new T.Vector3(), M = new T.Matrix4(), bb = new T.Box3();
    const shown = o => { for (; o; o = o.parent) if (!o.visible && !o.userData.small) return false; return true; };
    c.scene.traverse(o => {
      if (!o.isMesh || !shown(o) || o.isSkinnedMesh || /debris|decals|cables|laundry|birds|sky|ground|glow|decal|contacts/.test(o.name === 'hd_plants' ? '' : o.name + (o.material.name || ''))) return;
      for (let q = o.parent; q; q = q.parent) if (q === c.camera || c.actors.some(t => t.model?.root === q)) return;
      if (!o.geometry.attributes.position || o.material.isShaderMaterial) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, N = I ? I.count : P.count; o.updateWorldMatrix(true, false);
      for (let n = 0; n < (o.isInstancedMesh ? o.count : 1); n++) {
        if (o.isInstancedMesh) { o.getMatrixAt(n, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
        const who = o.isInstancedMesh ? objs.push({ name: o.name, n, x: +M.elements[12].toFixed(1), y: +M.elements[13].toFixed(1), z: +M.elements[14].toFixed(1) }) : objs.push({ name: o.name + ':' + o.material.name });
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(M); if (bb.max.x < B.minX || bb.min.x > B.maxX || bb.max.z < B.minZ || bb.min.z > B.maxZ) continue;
        for (let t = 0; t < N; t += 3) {
          a.fromBufferAttribute(P, I ? I.getX(t) : t).applyMatrix4(M); d.fromBufferAttribute(P, I ? I.getX(t + 1) : t + 1).applyMatrix4(M).sub(a); e.fromBufferAttribute(P, I ? I.getX(t + 2) : t + 2).applyMatrix4(M).sub(a);
          if (Math.min(a.y, a.y + d.y, a.y + e.y) > 9 || (Math.abs(d.y) + Math.abs(e.y) < 1e-3 && a.y % 1.5 < 0.05)) continue; // floors
          const st = Math.max(1, Math.ceil(Math.max(d.length(), e.length()) / (V * 0.7))); if (st > 900) continue;
          for (let i = 0; i <= st; i++) for (let j = 0; j <= st - i; j++) { const x = a.x + (d.x * i + e.x * j) / st, y = a.y + (d.y * i + e.y * j) / st, z = a.z + (d.z * i + e.z * j) / st; if (y < 0 || y > 9) continue;
            const k = id(x, y, z); if (k >= 0 && !vox[k]) vox[k] = who; }
        }
      }
    });
    // 1. visible, not solid
    const walk = new Map();
    for (let i = 0; i < NX; i++) for (let kk = 0; kk < NZ; kk++) { const x = B.minX + (i - 0.5) * V, z = B.minZ + (kk - 0.5) * V, f = F(x, z); if (f == null) continue; for (let j = 0; j < NY; j++) { const w = vox[(i * NZ + kk) * NY + j] - 1, y = (j + 0.5) * V; if (w < 0 || y < f + lo || y > f + hi || inside(x, y, z, 0.2)) continue; // 20 cm out: the player's radius (35 cm) keeps the eye out of anything closer
      const g = objs[w].n == null ? w + '|' + Math.floor(x / 3) + '|' + Math.floor(z / 3) : w; let s = walk.get(g); if (!s) walk.set(g, s = { cols: new Set(), x: 0, z: 0, n: 0 }); s.cols.add(i * 4000 + kk); s.x += x; s.z += z; s.n++; } }
    const A = [...walk].map(([w, s]) => ({ ...objs[parseInt(w, 10)], area: +(s.cols.size * V * V).toFixed(2), at: [+(s.x / s.n).toFixed(1), +(s.z / s.n).toFixed(1)] })).filter(s => s.area >= 0.08).sort((p, q) => q.area - p.area);
    // 2. solid, not visible
    const near = (x, y, z) => { for (let u = -3; u <= 3; u++) for (let v = -2; v <= 2; v++) for (let w = -3; w <= 3; w++) if (vox[id(x + u * V, y + v * V, z + w * V)]) return true; return false; };
    const inv = [];
    c.physics.colliders.forEach((q, n) => { const b = q.box; if (b.min.y < -500) return; let m = 0; const S = 0.2;
      for (const [ax, sg] of [['x', -1], ['x', 1], ['z', -1], ['z', 1]]) { const oa = ax === 'x' ? 'z' : 'x', p0 = (sg < 0 ? b.min : b.max)[ax];
        for (let t = b.min[oa] + S / 2; t < b.max[oa]; t += S) { const x = ax === 'x' ? p0 + sg * 0.05 : t, z = ax === 'x' ? t : p0 + sg * 0.05, ox = ax === 'x' ? p0 + sg * 0.4 : t, oz = ax === 'x' ? t : p0 + sg * 0.4, f = F(ox, oz); if (f == null) continue;
          for (let y = f + lo + 0.1; y < f + hi; y += S) if (y > b.min.y && y < b.max.y && !inside(ox, y, oz, 0) && !near(x, y, z)) m++; } }
      if (m * S * S >= 0.3) inv.push({ n, area: +(m * S * S).toFixed(1), mat: q.material, box: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].map(v => +v.toFixed(1)).join(' '), seen: [0.4, 1, 1.6].map(h => { const f = F((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) ?? b.min.y; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; // drawn extent inside the box at three heights
        for (let x = b.min.x - 0.1; x < b.max.x + 0.1; x += V) for (let z = b.min.z - 0.1; z < b.max.z + 0.1; z += V) if (vox[id(x, f + h, z)]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return x1 < x0 ? '-' : [x0 - b.min.x, b.max.x - x1, z0 - b.min.z, b.max.z - z1].map(v => v.toFixed(1)).join(' '); }).join(' | ') }); });
    inv.sort((p, q) => q.area - p.area); return { A, inv };
  });
  const L = +(process.argv[3] || 40), sum = a => a.reduce((s, x) => s + x.area, 0).toFixed(1);
  console.log(`walk-through: ${r.A.length} objects, ${sum(r.A)} m2 on the ground`); for (const x of r.A.slice(0, L)) console.log('  ', JSON.stringify(x));
  console.log(`invisible: ${r.inv.length} colliders, ${sum(r.inv)} m2`); for (const x of r.inv.slice(0, L)) console.log('  ', JSON.stringify(x));
  await b.close();
})();
