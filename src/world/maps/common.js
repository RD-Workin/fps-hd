// Helpers shared by the alternative maps (Barrage, Gare): spawn rows, cell-rect merge, rock / wall borders, water,
// rails. No import of layout.js here (layout imports the maps): grid geometry comes from the map's own constants.
import * as THREE from 'three';

// two staggered rows of 10 spawn points (x0 + 2k, z) / (x0 + 1 + 2k, z2). yaw 0 looks -z, PI looks +z
export const rows = (x0, z, z2, yaw) => [z, z2].flatMap((zz, r) => Array.from({ length: 10 }, (_, k) => ({ x: x0 + 2 * k + r, z: zz, yaw })));
const ry = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
export const holds = list => list.map(([x, z, tx, tz]) => [x, z, tx, tz]); // kept as [x, z, tx, tz]: layout.js turns them into {x, z, yaw}
export { ry };

// greedy merge of the cells whose char passes pred -> [{x0, x1, z0, z1}] in world metres
export function cellRects(T, M, pred) {
  const g = T.g, H = g.length, W = g[0].length, used = g.map(r => r.map(() => false)), out = [];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (used[j][i] || !pred(g[j][i])) continue;
    let i1 = i; while (i1 < W && !used[j][i1] && pred(g[j][i1])) i1++;
    let j1 = j + 1;
    for (; j1 < H; j1++) { let ok = true; for (let k = i; k < i1; k++) if (used[j1][k] || !pred(g[j1][k])) { ok = false; break; } if (!ok) break; }
    for (let jj = j; jj < j1; jj++) for (let k = i; k < i1; k++) used[jj][k] = true;
    out.push({ x0: M.GX0 + i * 2, x1: M.GX0 + i1 * 2, z0: M.GZ0 + j * 2, z1: M.GZ0 + j1 * 2 });
  }
  return out;
}

// Map border on 'X' cells: a solid mass (one collider per merged rect) drawn as jagged rock (gorge) or a tall
// retaining wall with buttresses (rail yard). kind 'rock' | 'wall'.
export function borderMass(K, T, M, kind, h0 = 18, h1 = 26) {
  const { G, col, addSolid, r } = K;
  for (const q of cellRects(T, M, c => c === 'X')) {
    const top = kind === 'rock' ? h0 + r() * (h1 - h0) : h0;
    addSolid(new THREE.Box3(new THREE.Vector3(q.x0, 0, q.z0), new THREE.Vector3(q.x1, top, q.z1)), kind === 'rock' ? 'dirt' : 'concrete', {});
    if (kind === 'rock') {
      // irregular strata: stacked slabs with jittered faces, greyish-ochre limestone
      // pieces of ~6 m along the wall, each a stack of strata with jittered faces (limestone: concrete texture, warm greys)
      const alongX = q.x1 - q.x0 >= q.z1 - q.z0, L0 = alongX ? q.x0 : q.z0, L1 = alongX ? q.x1 : q.z1;
      for (let t = L0; t < L1 - 0.01;) {
        const len = Math.min(L1 - t, 4 + r() * 5), pt = top + (r() - 0.5) * 6;
        for (let y = 0; y < pt;) {
          const hh = 1.2 + r() * 2.8, j = () => (r() - 0.5) * 1.6, c = col([0xb8ab94, 0xa39784, 0xc4b89f, 0x948a7a, 0xb0a48c][(r() * 5) | 0], 0.85 + r() * 0.2);
          const a = t + (t > L0 ? -0.3 : 0), b = t + len + 0.3;
          if (alongX) G.concrete.box(a, y, q.z0 + j(), b, Math.min(pt, y + hh), q.z1 + j(), c, 'ny', 7);
          else G.concrete.box(q.x0 + j(), y, a, q.x1 + j(), Math.min(pt, y + hh), b, c, 'ny', 7);
          y += hh;
        }
        t += len;
      }
    } else {
      G.stone.box(q.x0, 0, q.z0, q.x1, top, q.z1, col(0xb9ab92), 'ny', 2);
      G.stone.box(q.x0 - 0.1, top, q.z0 - 0.1, q.x1 + 0.1, top + 0.35, q.z1 + 0.1, col(0xd8cbb4), 'ny', 2);
    }
  }
}

// Translucent shallow water surface (river / reservoir). Returns the mesh; animate mat.normalMap.offset.
export function waterSurface(scene, Tx, x0, x1, z0, z1, y, { color = 0x3e6e6a, opacity = 0.82, rep = 0.05 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1, transparent: true, opacity, depthWrite: false, normalMap: Tx.sand.normalMap.clone(), normalScale: new THREE.Vector2(0.45, 0.45) });
  mat.normalMap.wrapS = mat.normalMap.wrapT = THREE.RepeatWrapping; mat.normalMap.repeat.set((x1 - x0) * rep, (z1 - z0) * rep); mat.normalMap.needsUpdate = true;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat);
  m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; m.renderOrder = 2; m.name = 'world_water';
  scene.add(m);
  return m;
}

// Railway track (visual only, no collider): sleepers + 2 rails along x (alongX) or z, centred on (cx, cz), floor y.
export function track(K, alongX, cx, cz, a, b, y) {
  const { G, col } = K, sl = col(0x5a4a3a), rl = col(0x8a8580), bal = col(0x8d8478);
  const B = (u0, v0, u1, v1, y0, y1, g, c, skip = 'ny') => (alongX ? g.box(u0, y0, v0, u1, y1, v1, c, skip) : g.box(v0, y0, u0, v1, y1, u1, c, skip));
  const c = alongX ? cz : cx;
  B(a, c - 1.5, b, c + 1.5, y, y + 0.06, G.concrete, bal, 'ny');
  for (let t = a + 0.3; t < b - 0.2; t += 0.65) B(t, c - 1.25, t + 0.24, c + 1.25, y + 0.06, y + 0.16, G.wood, sl);
  for (const s of [-0.72, 0.72]) B(a, c + s - 0.04, b, c + s + 0.04, y + 0.16, y + 0.3, G.metal, rl);
}

// Freight wagon (box car / tank / flat with container): solid body on a chassis. alongX: length along x. L ~12.
export function wagon(K, kind, cx, cz, alongX, y, L = 12, hex = 0x8a4a32) {
  const { G, col, addSolid, mat4 } = K, W = 2.8, hx = alongX ? L / 2 : W / 2, hz = alongX ? W / 2 : L / 2, c = col(hex), dark = col(0x2a2826);
  G.metal.box(cx - hx + 0.3, y + 0.45, cz - hz + (alongX ? 0.2 : 0.3), cx + hx - 0.3, y + 1.15, cz + hz - (alongX ? 0.2 : 0.3), dark); // chassis
  for (const s of [-1, 1]) for (const e of [-1, 1]) { // bogies
    const bx = cx + (alongX ? s * (hx - 2) : 0), bz = cz + (alongX ? 0 : s * (hz - 2));
    for (const w of [-0.9, 0.9]) G.paint.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 14), mat4(bx + (alongX ? w : e * 0.72), y + 0.45, bz + (alongX ? e * 0.72 : w), 0, 1, 1, 1, alongX ? Math.PI / 2 : 0, alongX ? 0 : Math.PI / 2), dark);
  }
  if (kind === 'tank') {
    G.paint.add(new THREE.CylinderGeometry(1.35, 1.35, (alongX ? L : L) - 1, 20), mat4(cx, y + 2.5, cz, 0, 1, 1, 1, alongX ? 0 : Math.PI / 2, alongX ? Math.PI / 2 : 0), c);
    addSolid(new THREE.Box3(new THREE.Vector3(cx - hx, y, cz - hz), new THREE.Vector3(cx + hx, y + 3.85, cz + hz)), 'metal', {});
  } else if (kind === 'flat') {
    G.wood.box(cx - hx + 0.2, y + 1.15, cz - hz + 0.1, cx + hx - 0.2, y + 1.3, cz + hz - 0.1, col(0x6d5a44));
    const cl = Math.min(L - 1.5, 6.1), cw = 2.44;
    G.corr.box(cx - (alongX ? cl / 2 : cw / 2), y + 1.3, cz - (alongX ? cw / 2 : cl / 2), cx + (alongX ? cl / 2 : cw / 2), y + 3.9, cz + (alongX ? cw / 2 : cl / 2), c, '', 2.4);
    addSolid(new THREE.Box3(new THREE.Vector3(cx - hx, y, cz - hz), new THREE.Vector3(cx + hx, y + 1.3, cz + hz)), 'metal', {});
    addSolid(new THREE.Box3(new THREE.Vector3(cx - (alongX ? cl / 2 : cw / 2), y + 1.3, cz - (alongX ? cw / 2 : cl / 2)), new THREE.Vector3(cx + (alongX ? cl / 2 : cw / 2), y + 3.9, cz + (alongX ? cw / 2 : cl / 2))), 'metal', {});
  } else { // box car
    G.corr.box(cx - hx + 0.1, y + 1.15, cz - hz + 0.1, cx + hx - 0.1, y + 4.0, cz + hz - 0.1, c, '', 2.4);
    G.metal.box(cx - hx, y + 4.0, cz - hz, cx + hx, y + 4.15, cz + hz, col(hex, 0.7));
    addSolid(new THREE.Box3(new THREE.Vector3(cx - hx, y, cz - hz), new THREE.Vector3(cx + hx, y + 4.15, cz + hz)), 'metal', {});
  }
}
