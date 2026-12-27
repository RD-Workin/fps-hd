// A parcel of Escouade: a strapped crate under a parachute during its last seconds in the air, then on the ground with an amber
// ring and beam that every team can see from afar. Rules: parcels.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeBeam } from './flagModel.js';

const AMBER = new THREE.Color('#ffb52e'), FALL = 7, HIGH = 34; // s in the air, m
const S = [0.95, 0.72, 0.72];

function crateMap() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#6d4d22'; g.fillRect(0, 0, 256, 192);
  for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(25,15,5,.12)' : 'rgba(235,200,140,.08)'; g.fillRect(Math.random() * 256, Math.random() * 192, 4 + Math.random() * 40, 1); }
  g.strokeStyle = 'rgba(20,12,4,.8)'; g.lineWidth = 7; g.strokeRect(4, 4, 248, 184); g.lineWidth = 3; for (const y of [64, 128]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g.fillStyle = '#ffb52e'; g.beginPath(); g.moveTo(128, 34); g.lineTo(142, 82); g.lineTo(190, 96); g.lineTo(142, 110); g.lineTo(128, 158); g.lineTo(114, 110); g.lineTo(66, 96); g.lineTo(114, 82); g.fill(); // four-pointed star
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function build() {
  const root = new THREE.Group(), crate = new THREE.Group(), box = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
  const wood = new THREE.Mesh(box(...S, 0, S[1] / 2, 0), new THREE.MeshStandardMaterial({ map: crateMap(), roughness: 0.8 })), steel = new THREE.MeshStandardMaterial({ color: 0x24261f, roughness: 0.5, metalness: 0.6 });
  const straps = new THREE.Mesh(mergeGeometries([box(0.07, S[1] + 0.02, S[2] + 0.02, -0.3, S[1] / 2, 0), box(0.07, S[1] + 0.02, S[2] + 0.02, 0.3, S[1] / 2, 0)]), steel);
  for (const o of [wood, straps]) { o.castShadow = o.receiveShadow = true; crate.add(o); }
  const chute = new THREE.Group(), dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 18, 8, 0, Math.PI * 2, 0, 1.25), new THREE.MeshStandardMaterial({ color: 0xc9c2a4, roughness: 0.95, side: THREE.DoubleSide })); dome.position.y = 1.9; dome.castShadow = true; chute.add(dome);
  const pts = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; pts.push(0, S[1], 0, Math.cos(a) * 1.61, 2.44, Math.sin(a) * 1.61); }
  chute.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)), new THREE.LineBasicMaterial({ color: 0x2a2822 }))); crate.add(chute);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.7, 48), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; ring.renderOrder = 2;
  const beam = makeBeam(); beam.mat.color.copy(AMBER); root.add(crate, ring, beam.root); root.visible = false; root.name = 'parcel';
  return { root, crate, chute, ring, beam };
}

export function createParcelVisuals(ctx, max) {
  let parts = null, t = 0; const owner = new Map(); // parcel -> part
  return {
    update(dt, list) {
      t += dt;
      if (!parts) { if (!list.length) return; parts = Array.from({ length: max }, build); for (const p of parts) { ctx.scene.add(p.root); ctx.world?.noAO?.push(p.ring, p.beam.root); } }
      for (const [c, p] of owner) if (!list.includes(c)) { p.root.visible = false; owner.delete(c); }
      for (const c of list) {
        let p = owner.get(c); if (!p) { p = parts.find(q => ![...owner.values()].includes(q)); if (!p) continue; owner.set(c, p); p.root.position.copy(c.position); p.root.rotation.y = Math.random() * 6.28; p.root.visible = true; }
        const air = c.here ? 0 : Math.min(1, c.left / FALL), pulse = 0.5 + 0.5 * Math.sin(t * (c.here ? 3 : 8));
        p.crate.visible = c.here || c.left < FALL; p.crate.position.y = air * HIGH; p.crate.rotation.set(Math.sin(t * 1.7) * 0.12 * Math.min(1, air * 6), 0, Math.cos(t * 1.3) * 0.12 * Math.min(1, air * 6)); p.chute.visible = !c.here;
        p.ring.material.opacity = 0.35 + 0.4 * pulse; p.beam.mat.opacity = 0.1 + 0.07 * pulse;
      }
    },
  };
}
