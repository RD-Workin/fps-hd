// Supply crate (kill streak reward, game/streaks.js): put down in front of its owner, the player or a bot. Whoever of his side
// comes close gets it once: full ammo and grenades for the player. Around it wounds heal, for the player and his teammates.
// Compétitif has no healing and grenades are bought there: ammo, vest and helmet instead.
import * as THREE from 'three';
import { friends } from '../core/teams.js';

export const SUPPLY = { DURATION: 25, RADIUS: 2.6, HEAL: 30 }; // s, m, health points per second

const SIZE = [0.92, 0.5, 0.56];

function buildCrate() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#4b5236'; g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 700; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(20,22,12,.10)' : 'rgba(190,190,150,.07)'; g.fillRect(Math.random() * 256, Math.random() * 128, 2 + Math.random() * 16, 1); } // scuffs
  g.strokeStyle = 'rgba(15,17,10,.75)'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 122); g.beginPath(); g.moveTo(0, 34); g.lineTo(256, 34); g.stroke(); // edges, lid
  g.fillStyle = '#d9d3b4'; g.fillRect(56, 68, 28, 10); g.fillRect(65, 59, 10, 28);
  g.font = '700 20px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textBaseline = 'middle'; g.fillText('RAVITAILLEMENT', 92, 74, 110);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const root = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(...SIZE), new THREE.MeshStandardMaterial({ map, roughness: 0.75, metalness: 0.15 })); box.position.y = SIZE[1] / 2; root.add(box);
  const steel = new THREE.MeshStandardMaterial({ color: 0x2b2d28, roughness: 0.5, metalness: 0.7 });
  for (const x of [-0.31, 0.31]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.045, SIZE[1] + 0.02, SIZE[2] + 0.02), steel); s.position.set(x, SIZE[1] / 2, 0); root.add(s); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(SUPPLY.RADIUS - 0.07, SUPPLY.RADIUS, 48), new THREE.MeshBasicMaterial({ color: 0x59e08a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 3; root.add(ring);
  root.visible = false; root.name = 'supply_crate';
  return root;
}

export function createSupply(ctx) {
  // built once: no hitch when one is put down. The player's, one of a teammate, one of the enemies (game/botStreaks.js)
  const first = buildCrate(), crates = [first, first.clone(), first.clone()].map((root, i) => {
    const ring = root.children[root.children.length - 1]; if (i) ring.material = ring.material.clone();
    ctx.scene.add(root); return { root, ring, position: root.position, owner: null, until: 0, served: new Set() };
  });
  const eye = new THREE.Vector3(), dir = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
  const comp = () => ctx.game?.mode === 'comp';
  const serves = (c, a) => a === c.owner || friends(a, c.owner);
  const of = a => crates.find(c => c.owner === a) || null;

  // in front of the owner on whatever he stands on, closer when a wall is in the way
  function place(c, p) {
    const pos = c.position;
    dir.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); eye.copy(p.position); eye.y += 0.6;
    const wall = ctx.physics.raycast(eye, dir, 1.9), d = wall ? Math.max(0, wall.distance - 0.55) : 1.35;
    pos.copy(eye).addScaledVector(dir, d);
    const g = ctx.physics.raycast(pos, down, 3);
    if (g && Math.abs(g.point.y - p.position.y) < 1) pos.copy(g.point); else pos.copy(p.position); // ledge: at his feet
    c.root.rotation.y = p.yaw;
    c.ring.material.color.setHex(p.isPlayer || friends(p, ctx.player) ? 0x59e08a : 0xff5a46);
  }
  function serve(c, a) {
    c.served.add(a);
    if (comp()) { a.armor = 100; a.helmet = true; }
    if (!a.isPlayer) return;
    ctx.weapon?.resupply?.();
    if (!comp()) ctx.grenades?.restock?.(a);
    ctx.events.emit('supply:taken', { comp: comp() });
  }
  function remove(c) { c.owner = null; c.until = 0; c.root.visible = false; }
  return {
    // the player's own crate
    get active() { return !!of(ctx.player); },
    get timeLeft() { const c = of(ctx.player); return c ? Math.max(0, c.until - ctx.time) : 0; },
    duration: SUPPLY.DURATION,
    get usable() { return crates.filter(c => c.owner && serves(c, ctx.player)); }, // shown on the maps
    can(a) { return !of(a) && crates.some(c => !c.owner) && ctx.streaks.ready('supply', a); },
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) return false;
      const c = crates.find(x => !x.owner);
      ctx.streaks.spend('supply', a); c.owner = a; place(c, a); c.served.clear();
      c.until = ctx.time + SUPPLY.DURATION; c.root.visible = true;
      ctx.events.emit('supply:drop', { actor: a, pos: c.position.clone() });
      return true;
    },
    cancel() { crates.forEach(remove); },
    update(dt) {
      for (const c of crates) {
        if (!c.owner) continue;
        const left = c.until - ctx.time; if (left <= 0) { remove(c); continue; }
        c.ring.material.opacity = left < 4 ? 0.3 + 0.3 * Math.sin(ctx.time * 12) : 0.55;
        for (const a of ctx.actors) {
          if (!a.alive || !serves(c, a)) continue;
          if (Math.hypot(a.position.x - c.position.x, a.position.z - c.position.z) > SUPPLY.RADIUS || Math.abs(a.position.y - c.position.y) > 1.5) continue;
          if (!c.served.has(a)) serve(c, a);
          if (!comp() && a.health < 100) a.health = Math.min(100, a.health + SUPPLY.HEAL * dt);
        }
      }
    },
  };
}
