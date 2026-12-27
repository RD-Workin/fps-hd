// The relay of a team in Escouade: an armoured radio cabinet on a plinth, 1 m wide and 2.2 m high, with a dish, whip aerials
// and light strips in the colour of the side (relative to the player: ours cyan-blue, theirs red). The strips go down with its
// health; hurt, it smokes; destroyed, it is a dark wreck. A faint beam shows it from afar. Rules: escouade.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { squadOf } from '../core/teams.js';
import { makeBeam, ALLY, ENEMY } from './flagModel.js';

const col2 = new THREE.Color();
const DARK = new THREE.Color(0x0a0c0e), SHIELD = new THREE.Color('#ffcf4d'), STRIPS = 5;

function box(w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { const g = new THREE.BoxGeometry(w, h, d); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return g; }
function tube(r0, r1, h, x, y, z, rx = 0, rz = 0, seg = 12) { const g = new THREE.CylinderGeometry(r0, r1, h, seg); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(x, y, z)); return g; }

// painted steel: scuffs, panel lines, rivets, warning stripes, stencil
function skin() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#59604d'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { g.fillStyle = Math.random() < 0.55 ? 'rgba(18,20,14,.09)' : 'rgba(205,205,175,.06)'; g.fillRect(Math.random() * 512, Math.random() * 512, 2 + Math.random() * 22, 1 + Math.random()); }
  const edge = g.createLinearGradient(0, 512, 0, 380); edge.addColorStop(0, 'rgba(60,44,26,.6)'); edge.addColorStop(1, 'rgba(60,44,26,0)'); g.fillStyle = edge; g.fillRect(0, 380, 512, 132); // dried mud
  g.strokeStyle = 'rgba(12,14,9,.8)'; g.lineWidth = 5; g.strokeRect(14, 14, 484, 484); g.strokeRect(46, 210, 420, 190);
  g.fillStyle = 'rgba(12,14,9,.9)'; for (let i = 0; i < 7; i++) g.fillRect(84, 238 + i * 14, 150, 6); // vents
  for (const [x, y] of [[30, 30], [482, 30], [30, 482], [482, 482], [30, 256], [482, 256], [256, 30], [256, 482]]) { g.fillStyle = 'rgba(12,14,9,.7)'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.fillStyle = 'rgba(220,220,190,.35)'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 3, 0, 7); g.fill(); }
  g.save(); g.beginPath(); g.rect(46, 418, 420, 30); g.clip(); g.fillStyle = '#c9a227'; g.fillRect(46, 418, 420, 30); g.fillStyle = '#15160f'; for (let x = 20; x < 500; x += 44) { g.beginPath(); g.moveTo(x, 448); g.lineTo(x + 30, 418); g.lineTo(x + 52, 418); g.lineTo(x + 22, 448); g.fill(); } g.restore();
  g.fillStyle = '#d6d1b2'; g.font = '700 44px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.fillText('RELAIS', 270, 262, 170); g.font = '700 26px "Barlow Condensed", "Arial Narrow", sans-serif'; g.fillText('RADIO R-7', 270, 302, 170); g.fillText('HAUTE TENSION', 270, 340, 170);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function smokeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(0.5, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}

export function createRelayVisuals(ctx) {
  let parts = [], shared = null, t = 0;
  const col = new THREE.Color();

  function make() {
    if (!shared) {
      const steel = mergeGeometries([ // front = -z (yaw 0), like the soldiers
        box(1, 0.16, 0.9, 0, 0.08, 0), box(0.12, 1.36, 0.12, -0.44, 0.84, -0.39), box(0.12, 1.36, 0.12, 0.44, 0.84, -0.39), box(0.12, 1.36, 0.12, -0.44, 0.84, 0.39), box(0.12, 1.36, 0.12, 0.44, 0.84, 0.39), // plinth, posts
        box(0.98, 0.08, 0.88, 0, 1.56, 0), box(0.5, 0.05, 0.05, 0, 1.18, -0.44), box(0.05, 0.5, 0.05, -0.52, 0.9, 0), box(0.05, 0.5, 0.05, 0.52, 0.9, 0), // cap, handles
        tube(0.035, 0.045, 0.62, 0, 1.9, 0.12), tube(0.012, 0.016, 1.5, -0.36, 2.32, 0.28, 0, 0.03, 6), tube(0.01, 0.014, 1.15, 0.37, 2.15, 0.28, 0, -0.04, 6), // mast, whips
        tube(0.03, 0.03, 0.2, 0, 2.05, 0, Math.PI / 2), tube(0.05, 0.05, 0.03, 0, 2.05, -0.3, Math.PI / 2),
        tube(0.05, 0.05, 1.0, 0.3, 0.1, 0.44, 0, Math.PI / 2, 8), // cable
      ]);
      const body = mergeGeometries([box(0.84, 1.36, 0.74, 0, 0.84, 0), box(0.6, 0.2, 0.42, 0, 1.68, 0.06)]);
      const dish = new THREE.SphereGeometry(0.34, 20, 8, 0, Math.PI * 2, 0, 0.95); dish.rotateX(Math.PI / 2); dish.translate(0, 2.05, 0.1); dish.scale(1, 1, 1);
      shared = { steel, body, dish, map: skin(), smoke: smokeTex() };
    }
    const root = new THREE.Group(), body = new THREE.MeshStandardMaterial({ map: shared.map, roughness: 0.62, metalness: 0.35 }), dark = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.5, metalness: 0.75 }), pale = new THREE.MeshStandardMaterial({ color: 0xb9bcb2, roughness: 0.55, metalness: 0.3, side: THREE.DoubleSide });
    for (const [g, m] of [[shared.body, body], [shared.steel, dark], [shared.dish, pale]]) { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; root.add(o); }
    // five strips on each face, lit from the bottom like a gauge
    const strips = Array.from({ length: STRIPS }, (_, i) => {
      const y = 0.32 + i * 0.235, g = mergeGeometries([box(0.05, 0.19, 0.02, -0.35, y, -0.375), box(0.05, 0.19, 0.02, 0.35, y, -0.375), box(0.05, 0.19, 0.02, -0.35, y, 0.375), box(0.05, 0.19, 0.02, 0.35, y, 0.375), box(0.02, 0.19, 0.05, -0.425, y, -0.25), box(0.02, 0.19, 0.05, 0.425, y, -0.25), box(0.02, 0.19, 0.05, -0.425, y, 0.25), box(0.02, 0.19, 0.05, 0.425, y, 0.25)]);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x0a0c0e, roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0 })); root.add(m); return m;
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: 0x0a0c0e, emissive: 0xffffff, emissiveIntensity: 2 })); lamp.position.set(0, 2.24, 0.12); root.add(lamp);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.05, 48), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.renderOrder = 2; root.add(ring);
    const beam = makeBeam(); root.add(beam.root);
    const puffs = Array.from({ length: 6 }, (_, i) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: shared.smoke, color: 0x2a2826, transparent: true, depthWrite: false, opacity: 0 })); s.userData.k = i / 6; root.add(s); return s; });
    ctx.scene.add(root); ctx.world?.noAO?.push(ring, beam.root, ...puffs);
    return { root, body, dark, pale, strips, lamp, ring, beam, puffs, dead: false };
  }

  return {
    hide() { for (const p of parts) p.root.visible = false; },
    update(dt, relays, shielded) {
      t += dt;
      while (parts.length < relays.length) parts.push(make());
      const mine = ctx.player?.team, cam = ctx.camera.position;
      parts.forEach((p, i) => {
        const r = relays[i]; p.root.visible = !!r; if (!r) return;
        p.root.position.copy(r.position); p.root.rotation.y = r.yaw;
        const k = r.hp / r.max, side = r.team === mine ? ALLY : relays.length > 2 ? col2.set(squadOf(r.team).color) : ENEMY, hit = ctx.time - r.hitAt < 0.12, alarm = ctx.time - r.hitAt < 3;
        if (p.dead !== !r.alive) { p.dead = !r.alive; p.body.color.setHex(p.dead ? 0x3a3632 : 0xffffff); p.pale.color.setHex(p.dead ? 0x3b3937 : 0xb9bcb2); p.dark.color.setHex(p.dead ? 0x121212 : 0x24272a); }
        col.copy(shielded ? SHIELD : side);
        p.strips.forEach((s, j) => { const on = r.alive ? Math.max(0, Math.min(1, k * STRIPS - j)) : 0; s.material.emissive.copy(hit ? col.clone().lerp(new THREE.Color(1, 1, 1), 0.6) : col); s.material.emissiveIntensity = on > 0 ? (0.5 + 1.8 * on) * (alarm && Math.sin(t * 18) < 0 ? 0.35 : 1) : 0; });
        p.lamp.material.emissive.copy(r.alive ? col : DARK); p.lamp.material.emissiveIntensity = r.alive && (alarm ? t * 5 : t) % 1 < 0.5 ? 3 : 0.2;
        p.ring.visible = p.beam.root.visible = r.alive; p.ring.material.color.copy(col); p.beam.mat.color.copy(col);
        const far = Math.max(0, Math.min(1, (Math.hypot(cam.x - r.position.x, cam.z - r.position.z) - 8) / 25)); p.beam.mat.opacity = far * (alarm ? 0.16 + 0.08 * Math.sin(t * 9) : 0.1);
        const burn = r.alive ? Math.max(0, 0.65 - k) * 0.7 : 0.6; // smoke, thicker as it weakens
        for (const s of p.puffs) { const q = (t * 0.28 + s.userData.k) % 1; s.visible = burn > 0; s.position.set(Math.sin(s.userData.k * 40) * 0.2 + q * 0.5, 1.7 + q * 2.6, 0.1); s.scale.setScalar(0.4 + q * 1.5); s.material.opacity = burn * Math.sin(q * Math.PI); }
      });
    },
  };
}
