import * as THREE from 'three';
import { PERK } from '../gear/perks.js';
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
// The local player. Implements the Actor interface (see ARCHITECTURE.md).
// Movement tuning. Rates are per second and applied as 1 - exp(-rate * dt): same feel at 30, 60 or 144 fps.
export const MOVE = {
  run: 5.6, walk: 3.0, crouch: 2.6, sprint: 7.1, accel: 16, airAccel: 3.1, jump: 7.2,
  coyote: 0.1, jumpBuffer: 0.13,        // s: jump still accepted just after leaving a ledge / just before landing
  stamina: 7, staminaRest: 4.5, staminaDelay: 0.5, // s: sprint duration, time to recover, pause before recovering
  recoilRest: 8, recoilHeld: 4.8,       // view recoil recovery: trigger released / held
};
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
export class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.id = 'player'; this.name = 'Vous'; this.isPlayer = true;
    this.team = 'ATK';
    this.health = 100; this.alive = true;
    this.shield = 0;                       // points of ballistic vest left (game/vest.js)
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
    this.sprinting = false; this.stamina = 1; this._winded = false; this._staminaT = 0;
    this.stepOffset = 0;                   // camera height still to catch up after a stair / kerb (m)
    this._airT = 0; this._jumped = false; this._jumpBuf = 0;
  }
  get eyeHeight() { return this.height - this.eyeOffset; }
  getEyePosition(out = new THREE.Vector3()) { return out.copy(this.position).setY(this.position.y + this.eyeHeight); }
  getForward(out = new THREE.Vector3()) {
    const p = this.pitch + this.recoilPitch, y = this.yaw + this.recoilYaw;
    return out.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)).normalize();
  }
  spawn(pos, yaw, team) {
    this.position.copy(pos); this.velocity.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.recoilPitch = this.recoilYaw = 0; this.health = 100; this.shield = 0; this.alive = true; if (team) this.team = team;
    this.deadTime = 0; this.spectating = null;
    this.height = this.standHeight;
    this.sprinting = false; this.stamina = 1; this._winded = false; this.stepOffset = 0; this._jumped = false; this._jumpBuf = 0;
    if (this.ctx.input) { this.ctx.input._crouched = false; if (this.ctx.input.aimToggle || this.ctx.input.touchLocked) this.ctx.input.aimDown = false; }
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
  // Sprint: forward only, weapon lowered (weapon/index.js), limited by the stamina. Aiming, firing, crouching stop it.
  updateSprint(dt, crouch) {
    const { input, weapon, grenades } = this.ctx, runner = this.ctx.perks?.has(this, 'sprinteur');
    const want = input.sprint && input.forward > input.back && !crouch && !input.aimDown && !input.fireDown && !this.frozen && !grenades?.busy && (this.speedMul ?? 1) >= 1;
    if (!input.sprint || (input.stick && this.stamina > 0.4)) this._winded = false; // touch: no key to release, sprints again once rested
    if (want && !this._winded && this.stamina > 0 && !(weapon?.cycling)) {
      this.sprinting = true;
      if (this.moveSpeed > 3) { this.stamina = Math.max(0, this.stamina - dt / (MOVE.stamina * (runner ? PERK.STAMINA : 1))); this._staminaT = MOVE.staminaDelay; }
      if (this.stamina <= 0) { this._winded = true; this.sprinting = false; } // out of breath: release the key to sprint again
    } else this.sprinting = false;
    if (!this.sprinting && (this._staminaT -= dt) <= 0) this.stamina = Math.min(1, this.stamina + dt / MOVE.staminaRest * (runner ? PERK.REST : 1));
  }
  addRecoil(pitch, yaw) { this.recoilPitch += pitch; this.recoilYaw += yaw; }
  update(dt) {
    const { input, physics, camera } = this.ctx;
    if (this.ctx.spectator?.on) return; // not in the match: the camera is spectator/index.js's
    if (this.alive) {
      const sens = input.sensitivity * (this.ctx.weapon?.sensScale ?? (1 - 0.3 * (this.ctx.weapon?.adsK || 0))); // ADS x0.7, sniper scope x0.24
      if (!this.ctx.strike?.aiming && !this.ctx.rcxd?.driving) { // strike map open: the mouse drives its cursor, or the RC-XD
        // pulling against the recoil eats the kick itself: the view does not dip below the target once the burst is over
        let dy = -input.mouseDX * sens, dp = -input.mouseDY * sens;
        if (dp * this.recoilPitch < 0) { const k = Math.sign(dp) * Math.min(Math.abs(dp), Math.abs(this.recoilPitch)); this.recoilPitch += k; dp -= k; }
        if (dy * this.recoilYaw < 0) { const k = Math.sign(dy) * Math.min(Math.abs(dy), Math.abs(this.recoilYaw)); this.recoilYaw += k; dy -= k; }
        this.yaw += dy; this.pitch += dp;
      }
      this.pitch = THREE.MathUtils.clamp(this.pitch, -1.5, 1.5);
      // recoil recovery
      const rec = ease(input.fireDown && this.ctx.weapon?.def?.auto ? MOVE.recoilHeld : MOVE.recoilRest, dt);
      this.recoilPitch -= this.recoilPitch * rec; this.recoilYaw -= this.recoilYaw * rec;

      const crouch = input.crouch;
      let targetH = crouch ? this.crouchHeight : this.standHeight;
      if (targetH > this.height) targetH = Math.max(this.height, Math.min(targetH, physics.headroom(this.position.x, this.position.y, this.position.z, this.radius, targetH) - 0.02)); // no standing up into a ceiling
      this.height += (targetH - this.height) * ease(13, dt);
      this.updateSprint(dt, crouch);
      let speed = crouch ? MOVE.crouch : this.sprinting ? MOVE.sprint : input.walk ? MOVE.walk : MOVE.run;
      if (this.ctx.weapon?.aiming && !this.ctx.perks?.has(this, 'rodeur')) speed *= 0.8;
      speed *= this.speedMul ?? 1; // game mode: e.g. flag carrier (no sprint)
      speed *= this.ctx.weapon?.moveMul ?? 1; // weapon in hand
      const fx = input.forward - input.back, sx = input.right - input.left;
      const wish = new THREE.Vector3();
      if (!this.frozen && (fx || sx)) {
        const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
        wish.set(-sin * fx + cos * sx, 0, -cos * fx - sin * sx).normalize().multiplyScalar(speed);
      }
      const acc = ease(this.onGround ? MOVE.accel : MOVE.airAccel, dt);
      this.velocity.x += (wish.x - this.velocity.x) * acc;
      this.velocity.z += (wish.z - this.velocity.z) * acc;
      // jump: held, or pressed a moment too early / too late
      this._jumpBuf = input.jumpPressed ? MOVE.jumpBuffer : this._jumpBuf - dt;
      if ((this.onGround || (!this._jumped && this._airT < MOVE.coyote && this._jumpBuf > 0)) && (input.jump || this._jumpBuf > 0) && !this.frozen) {
        this.velocity.y = MOVE.jump; this.onGround = false; this._jumped = true; this._jumpBuf = 0;
      }
      const P0 = this.position, x0 = P0.x, y0 = P0.y, z0 = P0.z, grounded = this.onGround;
      this.onGround = physics.moveActor(P0, this.velocity, dt, this.radius, this.height).onGround;
      if (grounded && !this.onGround && this.velocity.y <= 0) { // walking down stairs / off a kerb: stay on the ground
        const h = Math.max(0, physics.groundHeight(P0.x, P0.z, P0.y, this.radius, 0.01));
        if (y0 - h < 0.47) { P0.y = h; this.velocity.y = 0; this.onGround = true; }
      }
      // stairs and kerbs move the feet at once; the eyes follow smoothly
      if (grounded && this.onGround) this.stepOffset = THREE.MathUtils.clamp(this.stepOffset - (P0.y - y0), -0.6, 0.6);
      this.stepOffset *= 1 - ease(13, dt);
      // a wall stops the player for real: speed (spread, bob, footsteps) follows the distance actually covered
      if (dt > 0) for (const [k, a] of [['x', x0], ['z', z0]]) {
        const real = (P0[k] - a) / dt, v = this.velocity[k];
        if (Math.abs(real - v) > 0.01) this.velocity[k] = Math.abs(real) < Math.abs(v) && real * v >= 0 ? real : 0;
      }
      if (this.onGround) { this._airT = 0; this._jumped = false; } else this._airT += dt;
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
    this.getEyePosition(camera.position); camera.position.y += bobY + (this.alive ? this.stepOffset : 0);
    if (!this.alive) camera.position.y = this.position.y + 0.5; // death cam: low
    camera.rotation.set(this.pitch + this.recoilPitch, this.yaw + this.recoilYaw, this.alive ? 0 : 0.6, 'YXZ');
  }
}
