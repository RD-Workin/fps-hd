// Éléments destructibles légers : terracotta jars, flower pots and light wooden crates along the house walls. A bullet
// (player or bot) or an explosion shatters them into shards; everything is back at each round start.
//
// Placement: generated once at load from the colliders (deterministic seed): small clusters against tall walls, only
// where the street stays >= 3.2 m wide in front, away from spawns, bomb sites, flag bases, doors and stairs.
// Cost: 2 BatchedMesh (one multi-draw call each, culled per object) + 1 instanced draw call for the shards, no shadow casting (static shadow bake). Physics:
// one AABB each; a broken prop's box is moved under the map (y = -1000) instead of being removed, so the physics grid
// (keyed on XZ) needs no rebuild. Its nav box stays: bots keep walking around the shards (no nav / minimap rebuild).
import * as THREE from 'three';

const KINDS = {
  jar: { hp: 1, mat: 'glass', sound: 'jar', want: 110, color: [0xb8653e, 0xa95a36, 0xc77a4c, 0x9c4f30], shard: [0.9, 0.45, 0.9] },
  pot: { hp: 1, mat: 'glass', sound: 'jar', want: 60, color: [0xb06440, 0xc08060, 0x8f5a3c], shard: [0.8, 0.45, 0.8] },
  crate: { hp: 45, mat: 'wood', sound: 'crate', want: 80, color: [0xc8a070, 0xb08a5c, 0xd2b080], shard: [0.45, 0.4, 2.6] },
};
const SHARDS = 600, GRAVITY = 18;

function lathe(profile, seg = 10) { const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), seg); g.computeVertexNormals(); return g; }

export function createDebris(ctx, { navColliders, floorAt, Tx, bounds, avoid = [], breakables, none = false }) {
  const { scene, physics, events } = ctx;
  let seed = 424242; const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };

  // ---------- geometry (unit size: jar 1 m tall, crate 1 m cube) ----------
  const geo = {
    jar: lathe([[0, 0], [0.16, 0], [0.24, 0.12], [0.3, 0.38], [0.28, 0.6], [0.18, 0.78], [0.11, 0.86], [0.13, 0.95], [0.15, 1.0], [0.12, 1.0], [0.09, 0.9], [0, 0.9]]),
    pot: lathe([[0, 0], [0.3, 0], [0.38, 0.15], [0.46, 0.85], [0.5, 0.9], [0.5, 1.0], [0.44, 1.0], [0.4, 0.92], [0, 0.92]]),
    crate: (() => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; })(),
  };
  const clay = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, normalMap: Tx.plaster?.normalMap || null, normalScale: new THREE.Vector2(0.4, 0.4) });
  const wood = new THREE.MeshStandardMaterial({ map: Tx.crate?.map || null, normalMap: Tx.crate?.normalMap || null, roughnessMap: Tx.crate?.roughnessMap || null, color: 0xffffff });
  const matOf = { jar: clay, pot: clay, crate: wood };

  // ---------- placement ----------
  const placed = [], avoidPts = avoid.map(p => ({ x: p.x ?? p.pos?.x, z: p.z ?? p.pos?.z })).filter(p => Number.isFinite(p.x));
  const doors = (breakables?.list || []).map(B => B.b3);
  const _b = new THREE.Box3(), _o = new THREE.Vector3(), _d = new THREE.Vector3();
  const free = (x0, y0, z0, x1, y1, z1) => {
    _b.min.set(x0, y0, z0); _b.max.set(x1, y1, z1);
    for (const i of physics._query(x0, z0, x1, z1)) if (physics.colliders[i].box.intersectsBox(_b)) return false;
    return true;
  };
  const tall = physics.colliders.filter(c => { const b = c.box; const f = floorAt((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2) ?? 0; return b.max.y - f > 2.4 && b.min.y - f < 0.3 && Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 2.5; });
  function tryPlace(kind, x, z, nx, nz, size) {
    const r = kind === 'crate' ? size / 2 : (kind === 'jar' ? 0.3 : 0.5) * size, h = kind === 'jar' ? size : kind === 'pot' ? 0.92 * size : size;
    const cx = x + nx * (r + 0.03), cz = z + nz * (r + 0.03);
    if (cx < bounds.minX + 3 || cx > bounds.maxX - 3 || cz < bounds.minZ + 3 || cz > bounds.maxZ - 3) return null;
    const f = floorAt(cx, cz); if (f == null) return null;
    if (Math.abs((floorAt(cx + r, cz) ?? f) - f) > 0.05 || Math.abs((floorAt(cx - r, cz) ?? f) - f) > 0.05 || Math.abs((floorAt(cx, cz + r) ?? f) - f) > 0.05 || Math.abs((floorAt(cx, cz - r) ?? f) - f) > 0.05) return null;
    if (physics.groundHeight(cx, cz, f + 0.3, r) > f + 0.05) return null;                 // a step / crate / stair under it
    if (!free(cx - r - 0.02, f + 0.04, cz - r - 0.02, cx + r + 0.02, f + h + 0.3, cz + r + 0.02)) return null;
    // the street must stay wide: nothing within 3.2 m in front at knee and chest height
    for (const y of [0.5, 1.4]) { _o.set(cx, f + y, cz); _d.set(nx, 0, nz); const hit = physics.raycast(_o, _d, 3.2 + r); if (hit) return null; }
    for (const p of avoidPts) if (Math.hypot(p.x - cx, p.z - cz) < 6) return null;
    for (const b of doors) if (cx > b.min.x - 2.2 && cx < b.max.x + 2.2 && cz > b.min.z - 2.2 && cz < b.max.z + 2.2) return null;
    for (const q of placed) if (Math.hypot(q.x - cx, q.z - cz) < q.r + r + 0.06) return null;
    return { kind, x: cx, z: cz, y: f, r, h, size, nx, nz };
  }
  const counts = { jar: 0, pot: 0, crate: 0 };
  for (let tries = 0; tries < 9000 && tall.length && !none; tries++) {
    const kind = rnd() < 0.42 ? 'jar' : rnd() < 0.45 ? 'pot' : 'crate';
    if (counts[kind] >= KINDS[kind].want) { if (counts.jar >= KINDS.jar.want && counts.pot >= KINDS.pot.want && counts.crate >= KINDS.crate.want) break; continue; }
    const b = tall[(rnd() * tall.length) | 0].box, side = (rnd() * 4) | 0, u = 0.15 + rnd() * 0.7;
    const [x, z, nx, nz, tx, tz] = side === 0 ? [b.min.x, b.min.z + u * (b.max.z - b.min.z), -1, 0, 0, 1] : side === 1 ? [b.max.x, b.min.z + u * (b.max.z - b.min.z), 1, 0, 0, 1]
      : side === 2 ? [b.min.x + u * (b.max.x - b.min.x), b.min.z, 0, -1, 1, 0] : [b.min.x + u * (b.max.x - b.min.x), b.max.z, 0, 1, 1, 0];
    const near = placed.some(q => Math.hypot(q.x - x, q.z - z) < 7); if (near) continue; // spread the clusters out
    // a cluster of 1 to 3 along the wall
    const n = 1 + ((rnd() * 3) | 0); let along = 0;
    for (let k = 0; k < n; k++) {
      const kk = k === 0 ? kind : (rnd() < 0.6 ? kind : rnd() < 0.5 ? 'jar' : 'pot');
      const size = kk === 'crate' ? 0.55 + rnd() * 0.25 : kk === 'jar' ? 0.7 + rnd() * 0.4 : 0.42 + rnd() * 0.2;
      const s = tryPlace(kk, x + tx * along, z + tz * along, nx, nz, size);
      if (!s) break;
      s.rot = rnd() * Math.PI * 2; s.ci = (rnd() * KINDS[kk].color.length) | 0; placed.push(s); counts[kk]++;
      along += (s.r * 2 + 0.12) * (rnd() < 0.5 ? 1 : -1) * (k + 1);
    }
  }

  // ---------- instanced meshes + colliders ----------
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), Pv = new THREE.Vector3(), C = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
  // two BatchedMesh for the whole map (clay: jars + pots, wood: crates): one multi-draw call each, culled per object
  const meshes = [], list = [];
  for (const [mat, kinds] of [[clay, ['jar', 'pot']], [wood, ['crate']]]) {
    const items = placed.filter(p => kinds.includes(p.kind)); if (!items.length) continue;
    const vtx = kinds.reduce((n, k) => n + geo[k].attributes.position.count, 0), idx = kinds.reduce((n, k) => n + geo[k].index.count, 0);
    const m = new THREE.BatchedMesh(items.length, vtx, idx, mat);
    m.name = 'debris_' + kinds.join('_'); m.castShadow = false; m.receiveShadow = true; m.perObjectFrustumCulled = true;
    const gid = Object.fromEntries(kinds.map(k => [k, m.addGeometry(geo[k])]));
    items.forEach(p => {
      const kind = p.kind, i = m.addInstance(gid[kind]);
      p.idx = i; p.mesh = m;
      m.setMatrixAt(i, M.compose(Pv.set(p.x, p.y, p.z), Q.setFromAxisAngle(Y, p.rot), S.set(p.size, p.size, p.size)));
      m.setColorAt(i, C.setHex(KINDS[kind].color[p.ci]).multiplyScalar(0.85 + 0.3 * ((i * 7919) % 13) / 13));
      const box = new THREE.Box3(new THREE.Vector3(p.x - p.r * 0.85, p.y, p.z - p.r * 0.85), new THREE.Vector3(p.x + p.r * 0.85, p.y + p.h, p.z + p.r * 0.85));
      p.phys = physics.add(box, KINDS[kind].mat, null); p.phys.debris = p; p.y0 = box.min.y; p.y1 = box.max.y;
      navColliders.push({ box: new THREE.Box3(new THREE.Vector3(box.min.x, 0, box.min.z), new THREE.Vector3(box.max.x, p.h, box.max.z)), material: KINDS[kind].mat });
      p.hp = KINDS[kind].hp; p.broken = false; list.push(p);
    });
    m.computeBoundingBox(); m.computeBoundingSphere();
    scene.add(m); meshes.push(m);
  }

  // ---------- shards ----------
  const shardGeo = new THREE.BoxGeometry(0.13, 0.04, 0.11);
  const shardMesh = new THREE.InstancedMesh(shardGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), SHARDS);
  shardMesh.name = 'debris_shards'; shardMesh.count = 0; shardMesh.frustumCulled = false; shardMesh.castShadow = false;
  shardMesh.setColorAt(0, C.setHex(0xffffff)); scene.add(shardMesh);
  const sh = Array.from({ length: SHARDS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), floor: 0, rest: true, used: false }));
  let shHead = 0, shHigh = 0, moving = 0;
  const _e = new THREE.Euler();
  function spawnShards(p, from) {
    const K = KINDS[p.kind], n = p.kind === 'crate' ? 12 : p.kind === 'jar' ? 16 : 10;
    for (let k = 0; k < n; k++) {
      const s = sh[shHead]; const idx = shHead; shHead = (shHead + 1) % SHARDS; shHigh = Math.max(shHigh, shHead === 0 ? SHARDS : shHead);
      s.used = true; s.rest = false; s.floor = p.y + 0.012;
      s.p.set(p.x + (rnd() - 0.5) * p.r * 1.4, p.y + rnd() * p.h, p.z + (rnd() - 0.5) * p.r * 1.4);
      _d.set(s.p.x - from.x, 0, s.p.z - from.z); if (_d.lengthSq() < 1e-4) _d.set(rnd() - 0.5, 0, rnd() - 0.5); _d.normalize();
      { const dn = _d.x * p.nx + _d.z * p.nz; if (dn < 0.2) { _d.x += (0.2 - dn) * 1.6 * p.nx; _d.z += (0.2 - dn) * 1.6 * p.nz; _d.normalize(); } } // bounce off the wall behind
      s.v.set(_d.x * (1 + rnd() * 2.5) + (rnd() - 0.5) * 2, 1.5 + rnd() * 3, _d.z * (1 + rnd() * 2.5) + (rnd() - 0.5) * 2);
      s.q.setFromEuler(_e.set(rnd() * 6, rnd() * 6, rnd() * 6)); s.w.set((rnd() - 0.5) * 20, (rnd() - 0.5) * 20, (rnd() - 0.5) * 20);
      const k0 = (0.6 + rnd() * 0.9) * Math.sqrt(p.size); s.s.set(K.shard[0] * k0, K.shard[1] * k0 * (p.kind === 'crate' ? 1 : 1.6), K.shard[2] * k0);
      shardMesh.setColorAt(idx, C.setHex(K.color[p.ci]).multiplyScalar(0.55 + rnd() * 0.25));
      moving++;
    }
    shardMesh.count = shHigh; if (shardMesh.instanceColor) shardMesh.instanceColor.needsUpdate = true;
  }

  function shatter(p, from) {
    if (p.broken) return;
    p.broken = true; p.mesh.setVisibleAt(p.idx, false);
    p.phys.box.min.y = p.phys.box.max.y = -1000; // out of the way, no physics grid rebuild (see header)
    const c = new THREE.Vector3(p.x, p.y + p.h * 0.5, p.z);
    spawnShards(p, from || c);
    const fx = ctx.effects; if (fx?.impact) for (let k = 0; k < 2; k++) fx.impact(c.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3)), new THREE.Vector3(0, 1, 0), p.kind === 'crate' ? 'wood' : 'dirt');
    events?.emit?.('world:debris', { kind: p.kind, sound: KINDS[p.kind].sound, position: c });
  }
  function restore() {
    for (const p of list) {
      if (!p.broken) { p.hp = KINDS[p.kind].hp; continue; }
      p.broken = false; p.hp = KINDS[p.kind].hp; p.mesh.setVisibleAt(p.idx, true);
      p.phys.box.min.y = p.y0; p.phys.box.max.y = p.y1;
    }
    for (const s of sh) s.used = false; shHead = 0; shHigh = 0; moving = 0; shardMesh.count = 0;
  }

  events?.on?.('weapon:impact', (e) => {
    const p = e?.collider?.debris; if (!p || p.broken) return;
    p.hp -= e.dmg ?? 25;
    if (p.hp <= 0) shatter(p, e.by?.position || e.point);
  });
  const blast = (pos, R) => { if (!pos) return; for (const p of list) if (!p.broken && Math.hypot(p.x - pos.x, p.z - pos.z) < R && Math.abs(p.y - pos.y) < 4) shatter(p, pos); };
  events?.on?.('bomb:exploded', (e) => blast(e?.position || ctx.game?.bomb?.position, 12));
  events?.on?.('round:start', restore);

  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion();
  return {
    list, geo, counts, restore, shatter, blast,
    update(dt) {
      if (!moving || ctx.paused) return;
      let changed = false;
      for (let i = 0; i < shHigh; i++) {
        const s = sh[i]; if (!s.used || s.rest) continue;
        s.v.y -= GRAVITY * dt; s.p.addScaledVector(s.v, dt);
        _q.setFromEuler(_e.set(s.w.x * dt, s.w.y * dt, s.w.z * dt)); s.q.multiply(_q);
        if (s.p.y < s.floor) {
          s.p.y = s.floor; s.v.y *= -0.25; s.v.x *= 0.5; s.v.z *= 0.5; s.w.multiplyScalar(0.5);
          if (Math.abs(s.v.y) < 0.6 && s.v.x * s.v.x + s.v.z * s.v.z < 0.05) { s.rest = true; moving--; s.q.setFromEuler(_e.set(0, s.w.y, 0)); }
        }
        shardMesh.setMatrixAt(i, _m.compose(s.p, s.q, s.s)); changed = true;
      }
      if (changed) shardMesh.instanceMatrix.needsUpdate = true;
    },
  };
}
