import * as THREE from 'three';
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
// The local player. Implements the Actor interface (see ARCHITECTURE.md).
export class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = 'player'; this.name = 'Vous'; this.isPlayer = true;
    this.team = 'ATK';
    this.health = 100; this.alive = true;
    this.position = new THREE.Vector3();   // feet
    this.velocity = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;          // radians; yaw 0 looks toward -Z
    this.recoilPitch = 0; this.recoilYaw = 0; // transient view kick, recovers over time
    this.radius = 0.35; this.standHeight = 1.8; this.crouchHeight = 1.25;
    this.height = this.standHeight; this.eyeOffset = 0.12;
    this.onGround = false; this.moveSpeed = 0; // current horizontal speed (for spread/bob)
    this.frozen = false;                   // set by game mode during freeze time / planting
    this.hasBomb = false;
    this.headBob = 0;
  }
  get eyeHeight() { return this.height - this.eyeOffset; }
  getEyePosition(out = new THREE.Vector3()) { return out.copy(this.position).setY(this.position.y + this.eyeHeight); }
  getForward(out = new THREE.Vector3()) {
    const p = this.pitch + this.recoilPitch, y = this.yaw + this.recoilYaw;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize();
  }
  spawn(pos, yaw, team) {
    this.position.copy(pos); this.velocity.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.recoilPitch = this.recoilYaw = 0; this.health = 100; this.alive = true; if (team) this.team = team;
    this.deadTime = 0; this.spectating = null;
    this.height = this.standHeight;
  }
  // Spectator camera after death: over-the-shoulder view of a living teammate.
  // Left click / Space cycles. Returns true when it drove the camera.
  updateSpectator(dt) {
    const { input, camera, physics } = this.ctx;
    if (this.deadTime < 2.2) return false;
    const mates = this.ctx.actors.filter(a => !a.isPlayer && a.alive && (this.ffa || a.team === this.team)); // Mêlée générale: anyone
    if (!mates.length) { this.spectating = null; return false; }
    const cyc = input.firePressed || (input.jump && !this._jumpHeld);
    this._jumpHeld = input.jump;
    let i = mates.indexOf(this.spectating);
    if (i < 0 || cyc) { i = (i + 1) % mates.length; const prev = this.spectating; this.spectating = mates[i]; if (prev !== this.spectating) this._specSnap = true; }
    const a = this.spectating;
    const yaw = a.yaw ?? 0, pitch = THREE.MathUtils.clamp(a.aimPitch ?? a.pitch ?? 0, -0.6, 0.6);
    const eye = a.getEyePosition(_v1);
    const fwd = _v2.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = _v3.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const want = _v4.copy(eye).addScaledVector(fwd, -2.4).addScaledVector(right, 0.55); want.y += 0.45;
    const d = _v5.subVectors(want, eye); const len = d.length(); d.divideScalar(len);
    const hit = physics.raycast(eye, d, len); if (hit) want.copy(eye).addScaledVector(d, Math.max(0.2, hit.distance - 0.25));
    if (this._specSnap) { camera.position.copy(want); this._specSnap = false; }
    else camera.position.lerp(want, Math.min(1, dt * 10));
    const look = _v3.copy(eye).addScaledVector(fwd, 6); look.y += Math.sin(pitch) * 6;
    camera.up.set(0, 1, 0); camera.lookAt(look);
    return true;
  }
  addRecoil(pitch, yaw) { this.recoilPitch += pitch; this.recoilYaw += yaw; }
  update(dt) {
    const { input, physics, camera } = this.ctx;
    if (this.alive) {
      const sens = input.sensitivity * (this.ctx.weapon?.sensScale ?? (1 - 0.3 * (this.ctx.weapon?.adsK || 0))); // ADS x0.7, sniper scope x0.24
      if (!this.ctx.shop?.open) { // competitive buy menu open: the mouse drives its cursor
        this.yaw -= input.mouseDX * sens;
        this.pitch -= input.mouseDY * sens;
      }
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.5, 1.5);
      // recoil recovery
      const rec = Math.min(1, dt * 7);
      this.recoilPitch -= this.recoilPitch * rec; this.recoilYaw -= this.recoilYaw * rec;

      const crouch = input.crouch;
      let targetH = crouch ? this.crouchHeight : this.standHeight;
      if (targetH > this.height) targetH = Math.max(this.height, Math.min(targetH, physics.headroom(this.position.x, this.position.y, this.position.z, this.radius, targetH) - 0.02)); // no standing up into a ceiling
      this.height += (targetH - this.height) * Math.min(1, dt * 12);
      let speed = crouch ? 2.6 : input.walk ? 3.0 : 5.6;
      if (this.ctx.weapon?.aiming) speed *= 0.8;
      speed *= this.speedMul ?? 1; // game mode: e.g. flag carrier (no sprint)
      speed *= this.ctx.weapon?.moveMul ?? 1; // competitive: weapon weight (pistol / SMG faster, LMG / big sniper slower)
      const fx = input.forward - input.back, sx = input.right - input.left;
      const wish = new THREE.Vector3();
      if (!this.frozen && (fx || sx)) {
        const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
        wish.set(-sin * fx + cos * sx, 0, -cos * fx - sin * sx).normalize().multiplyScalar(speed);
      }
      const accel = this.onGround ? 14 : 3;
      this.velocity.x += (wish.x - this.velocity.x) * Math.min(1, accel * dt);
      this.velocity.z += (wish.z - this.velocity.z) * Math.min(1, accel * dt);
      if (this.onGround && input.jump && !this.frozen) { this.velocity.y = 7.2; this.onGround = false; }
      this.onGround = physics.moveActor(this.position, this.velocity, dt, this.radius, this.height).onGround;
      // last-resort containment: the map edge is walled (visible edge walls on the outer roofs), this only catches a
      // physics slip so the player can never end up wandering outside the playable area
      const B = this.ctx.world?.bounds; if (B) { const P = this.position, m = this.radius + 0.05;
        if (P.x < B.minX + m) P.x = B.minX + m; else if (P.x > B.maxX - m) P.x = B.maxX - m;
        if (P.z < B.minZ + m) P.z = B.minZ + m; else if (P.z > B.maxZ - m) P.z = B.maxZ - m; }
      this.moveSpeed = Math.hypot(this.velocity.x, this.velocity.z);
      if (this.onGround) this.headBob += dt * this.moveSpeed * 1.9;
    }
    if (!this.alive) { this.deadTime = (this.deadTime || 0) + dt; if (this.updateSpectator(dt)) return; }
    else { this.deadTime = 0; this.spectating = null; }
    // camera
    const bobY = this.alive && this.onGround ? Math.sin(this.headBob * 2) * 0.025 * Math.min(1, this.moveSpeed / 5) : 0;
    this.getEyePosition(camera.position); camera.position.y += bobY;
    if (!this.alive) camera.position.y = this.position.y + 0.5; // death cam: low
    camera.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, this.alive ? 0 : 0.6, 'YXZ');
  }
}
