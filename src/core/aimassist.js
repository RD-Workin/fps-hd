// « Aide à la visée » (gamepad and touch): is there a living enemy under the crosshair? The view then turns more slowly.
import * as THREE from 'three';
const _o = new THREE.Vector3(), _d = new THREE.Vector3();
export function onEnemy(ctx) {
  if (!ctx.player?.alive || !ctx.bots?.raycast) return false;
  ctx.camera.getWorldPosition(_o); ctx.camera.getWorldDirection(_d);
  const a = ctx.bots.raycast(_o, _d, 80)?.actor;
  return !!a?.alive && !(ctx.game?.isAlly ? ctx.game.isAlly(a) : a.team === ctx.player.team);
}
