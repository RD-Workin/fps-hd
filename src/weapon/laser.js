// Red dot of the lasers (attachments.js, slot `side`): where the middle of the next shot will land, seen from the hip only.
import * as THREE from 'three';

export function createLaser(ctx) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [k, v] of [[0, 'rgba(255,150,120,1)'], [0.12, 'rgba(255,40,20,1)'], [0.26, 'rgba(255,16,8,.9)'], [0.42, 'rgba(255,10,5,.3)'], [1, 'rgba(255,0,0,0)']]) g.addColorStop(k, v); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
  dot.name = 'laser-dot'; dot.visible = false; ctx.scene.add(dot); const o = new THREE.Vector3(), d = new THREE.Vector3();
  return {
    dot,
    // on: laser worn and weapon ready; k: 0..1, how much of it is seen
    update(on, k) {
      dot.visible = false; if (!on || k <= 0.02) return;
      ctx.camera.getWorldPosition(o); ctx.player.getForward(d);
      const w = ctx.physics.raycast(o, d, 90), b = ctx.bots?.raycast?.(o, d, 90), h = b && (!w || b.distance < w.distance) ? b : w; if (!h) return;
      dot.position.copy(h.point).addScaledVector(d, -Math.min(0.06, h.distance * 0.1)); const s = 0.04 + h.distance * 0.013; dot.scale.set(s, s, 1); // stays readable from afar and in full sun
      dot.material.opacity = k * (0.85 + Math.random() * 0.15); dot.visible = true;
    },
  };
}
