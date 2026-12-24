// Domination: what a zone looks like in the world. A ring on the ground at the exact edge of the zone, a flag whose height
// and colour follow the control of the zone, and a faint beam to find it from afar. Colours are relative to the player: ours
// cyan-blue, theirs red (same code as the HUD and the minimap), white when nobody holds it.
import * as THREE from 'three';
import { makeFlag, makeBeam, waveFlag, ALLY, ENEMY } from './flagModel.js';

const NEUTRAL = new THREE.Color('#e8edf0');
const SEG = 96, WIDTH = 0.28, FLAG_LOW = 0.95, FLAG_HIGH = 2.1;

// flat ribbon that follows the floor (steps, kerbs)
function makeRing(z, floorAt) {
  const pos = new Float32Array((SEG + 1) * 6), idx = []; let last = 0;
  for (let i = 0; i <= SEG; i++) {
    const a = i / SEG * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), m = z.radius - WIDTH / 2;
    const f = floorAt?.(z.center.x + c * m, z.center.z + s * m), y = f != null && Math.abs(f - z.center.y) < 1.6 ? f - z.center.y : 0;
    [z.radius - WIDTH, z.radius].forEach((r, k) => pos.set([c * r, y + 0.04, s * r], i * 6 + k * 3));
    if (i && Math.abs(y - last) < 0.6) { const o = i * 2 - 2; idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } // no ribbon up the side of a platform
    last = y;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2;
  return { mesh, mat };
}

export function createZoneVisuals(ctx) {
  let parts = null, t = 0;
  const col = new THREE.Color();

  function build(zones) {
    const floorAt = ctx.world?.nav?.floorAt;
    parts = zones.map(z => {
      const root = new THREE.Group(), ring = makeRing(z, floorAt), flag = makeFlag(), beam = makeBeam();
      const q = ctx.bots?.nav?.snap?.(z.center.x, z.center.z) || z.center; // the pole stands on free ground, not inside a prop
      root.position.copy(z.center);
      for (const o of [flag.root, beam.root]) { o.position.set(q.x - z.center.x, (floorAt?.(q.x, q.z) ?? z.center.y) - z.center.y, q.z - z.center.z); root.add(o); }
      root.add(ring.mesh); ctx.scene.add(root); ctx.world?.noAO?.push(ring.mesh, beam.root);
      return { root, ring, flag, beam };
    });
  }

  return {
    hide() { for (const p of parts || []) p.root.visible = false; },
    update(dt, zones) {
      if (!zones.length) return;
      if (!parts) build(zones);
      t += dt;
      const mine = ctx.player?.team, cam = ctx.camera.position;
      zones.forEach((z, i) => {
        const p = parts[i], k = Math.abs(z.control), side = (z.control > 0 ? 'ATK' : 'DEF') === mine ? ALLY : ENEMY;
        const held = z.owner ? (z.owner === mine ? ALLY : ENEMY) : NEUTRAL, busy = z.contested || z.pull;
        p.root.visible = true;
        col.copy(k > 0.02 ? side : NEUTRAL);
        p.flag.clothMat.color.copy(col); p.flag.clothMat.emissive.copy(col);
        p.flag.cloth.position.y = FLAG_LOW + (FLAG_HIGH - FLAG_LOW) * k;
        p.ring.mat.color.copy(held); p.beam.mat.color.copy(held);
        p.ring.mat.opacity = busy ? 0.55 + 0.35 * Math.sin(t * 8) : 0.65;
        const far = Math.max(0, Math.min(1, (Math.hypot(cam.x - z.center.x, cam.z - z.center.z) - z.radius - 4) / 25)); // only helps from afar
        p.beam.mat.opacity = far * (busy ? 0.16 + 0.08 * Math.sin(t * 8) : 0.1);
        waveFlag(p.flag, t, 5);
      });
    },
  };
}
