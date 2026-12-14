// Weapon module — see docs/decisions/weapon.md. Logic (fire/reload/spread/recoil) + spring-driven viewmodel animation.
import * as THREE from 'three';
import { buildViewmodel, VM_PROJ } from './viewmodel.js';
import { buildSniper } from './sniper.js';
import { createScope } from './scope.js';
import { createFlashlight } from './flashlight.js';
import { createLoadout } from './loadout.js';
import { createEffects } from './effects.js';
import { buildModel } from './models/index.js';
import { hdWeapons, skinViewmodel } from './hdskin.js';
import { ARSENAL } from './arsenal.js';

const VM_FOV = 56, DRAW_T = 0.55, SCOPE_FOV = 13;
// Weapon definitions. Rifle = full-auto NV-4; sniper = bolt-action SR-8 with a full-screen scope.
export const WEAPONS = {
  rifle: {
    id: 'rifle', name: 'NV-4', label: "FUSIL D'ASSAUT", blurb: 'Automatique · 30 coups', magSize: 30, reserve: 90, maxReserve: 180, loot: 30,
    interval: 0.1, auto: true, dmg: 30, headMult: 3.34, reloadTac: 2.1, reloadEmpty: 2.5,
    base: [0.15, -0.13, -0.36], brot: [0, 0.04, 0], ads: [0, -0.068, -0.135], adsFov: 55, magHand: [-0.012, -0.175, 0.33], palm: [0, -0.045, -0.36],
  },
  sniper: {
    id: 'sniper', name: 'SR-8', label: 'FUSIL DE PRÉCISION', blurb: 'Verrou · 5 coups · 1 balle', magSize: 5, reserve: 20, maxReserve: 30, loot: 5,
    interval: 1.0, auto: false, reloadTac: 2.6, reloadEmpty: 3.3, bolt: 0.82, scope: true, scopeFov: 13, sound: { name: 'sniper' },
    base: [0.17, -0.155, -0.43], brot: [0, 0.03, 0], ads: [0, -0.078, -0.2], adsFov: 40, magHand: [-0.012, -0.11, 0.335], palm: [0, -0.045, -0.38],
  },
};
// competitive arsenal (arsenal.js): weapons with a model are added here, NV-4 / SR-8 only take their shop data
for (const [id, d] of Object.entries(ARSENAL)) if (d.model) WEAPONS[id] = d; else if (WEAPONS[id]) Object.assign(WEAPONS[id], { cat: d.cat, slot: d.slot, price: d.price, reward: d.reward, pen: d.pen, speed: d.speed });
const LEGACY_SPREAD = { base: 0.004, move: 0.02, air: 0.04, bloom: 0.006, maxBloom: 0.045, recover: 0.08, ads: 0.6 };
const SR8_SPREAD = { base: 0.05, move: 0.04, air: 0.06, scoped: 0.0005, scopedMove: 0.03, scopedAir: 0.08 };
// damage of one bullet / pellet: SR-8 by body part, NV-4 legacy falloff, arsenal weapons: range modifier per 12.7 m,
// head x headMult, legs x0.75
function bulletDamage(def, bh) {
  if (def.id === 'sniper') return sniperDamage(bh);
  if (!def.rangeMod) return def.dmg * (bh.distance > 25 ? Math.max(0.73, 1 - (bh.distance - 25) / 130) : 1) * (bh.headshot ? def.headMult : 1);
  const d = def.dmg * Math.pow(def.rangeMod, bh.distance / 12.7);
  return bh.headshot ? d * def.headMult : bh.part === 'thigh' || bh.part === 'shin' ? d * 0.75 : d;
}
// sniper damage by body part (one shot on head / chest / upper arm)
function sniperDamage(bh) {
  if (bh.headshot) return 300;
  const part = bh.part || (bh.point.y - bh.actor.position.y > 0.95 ? 'torso' : 'thigh');
  return part === 'torso' || part === 'upperArm' || part === 'foreArm' ? 150 : part === 'thigh' ? 90 : 70;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _end = new THREE.Vector3(), _mz = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, t) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;

// damped spring on a Vector3 (semi-implicit Euler, sub-stepped for stability)
class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = new THREE.Vector3(); this.v = new THREE.Vector3(); this.t = new THREE.Vector3(); }
  impulse(x, y, z) { this.v.x += x; this.v.y += y; this.v.z += z; }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v.x += (-this.k * (this.x.x - this.t.x) - this.c * this.v.x) * h;
      this.v.y += (-this.k * (this.x.y - this.t.y) - this.c * this.v.y) * h;
      this.v.z += (-this.k * (this.x.z - this.t.z) - this.c * this.v.z) * h;
      this.x.addScaledVector(this.v, h);
    }
  }
  reset() { this.x.set(0, 0, 0); this.v.set(0, 0, 0); this.t.set(0, 0, 0); }
}

// Reload choreography (fractions of reload time; audio cues at 0.10 magOut, 0.52 magIn, 0.78 charge)
// returns gun offsets {px,py,pz, rx,ry,rz} and left-hand offsets {hx,hy,hz, hrx,hry,hrz}
// bolt choreography (b 0..1): lift handle, pull back (eject), push forward, lock down; right hand rides the knob
function boltPose(b, out) {
  const lift = smooth(0.08, 0.22, b) * (1 - smooth(0.7, 0.84, b));
  const back = smooth(0.24, 0.42, b) * (1 - smooth(0.5, 0.68, b));
  const reach = smooth(0.0, 0.12, b) * (1 - smooth(0.84, 1.0, b));
  out.lift = lift; out.back = back; out.reach = reach;
  out.rhx = (0.026 + 0.004 * lift) * reach; out.rhy = (0.07 + 0.022 * lift) * reach; out.rhz = (-0.03 + 0.09 * back) * reach;
  out.rhrx = 0.25 * reach; out.rhrz = (-0.5 - 0.4 * lift) * reach;
  // gun cants to show the bolt and jolts at open / close
  const cant = smooth(0.0, 0.15, b) * (1 - smooth(0.8, 1.0, b));
  const jo = Math.exp(-Math.pow((b - 0.42) / 0.03, 2)), jc = Math.exp(-Math.pow((b - 0.7) / 0.03, 2));
  out.gpx = -0.02 * cant; out.gpy = 0.012 * cant; out.gpz = 0.01 * jo - 0.006 * jc;
  out.grx = 0.08 * cant + 0.02 * jo; out.gry = -0.06 * cant; out.grz = 0.32 * cant - 0.02 * jc;
  return out;
}
function reloadPose(t, out, def) {
  const MAGHAND = def.magHand, isBolt = !!def.bolt, CH = def.chargeHand || [-0.075, 0.02, 0.235], PULL = def.chargePull ?? 0.075;
  // gun: tilt right & up to present the magwell, then cant left for the charging handle, back to rest
  const tilt = smooth(0.0, 0.12, t) * (1 - smooth(0.5, 0.62, t));
  const cant = smooth(0.56, 0.66, t) * (1 - smooth(0.84, 0.98, t));
  const seat = Math.exp(-Math.pow((t - 0.53) / 0.025, 2)), rack = Math.exp(-Math.pow((t - 0.79) / 0.02, 2));
  out.px = -0.06 * tilt + 0.02 * cant; out.py = 0.05 * tilt - 0.01 * cant + 0.012 * seat; out.pz = 0.03 * tilt - 0.008 * rack;
  out.rx = 0.32 * tilt + 0.05 * cant + 0.06 * seat - 0.03 * rack; out.ry = 0.12 * tilt - 0.15 * cant; out.rz = -0.45 * tilt + 0.3 * cant + 0.03 * rack;
  // left hand path
  let hx = 0, hy = 0, hz = 0, hrx = 0, hry = 0, hrz = 0, fresh = 0;
  const toMag = smooth(0.02, 0.1, t), away = smooth(0.12, 0.26, t), back = smooth(0.28, 0.44, t), ins = smooth(0.44, 0.52, t);
  const toCh = smooth(0.56, 0.66, t), pull = smooth(0.7, 0.77, t), home = smooth(0.8, 0.95, t);
  // reach the old mag
  hx = MAGHAND[0] * toMag; hy = MAGHAND[1] * toMag; hz = MAGHAND[2] * toMag; hrx = 0.3 * toMag; hrz = -0.4 * toMag;
  // pull it out & go to the pouch (off-screen, down-left)
  hx += -0.12 * away * (1 - back); hy += -0.25 * away * (1 - back); hz += 0.05 * away * (1 - back); hrz += -0.6 * away * (1 - back);
  // back under the magwell with the fresh mag (offset a bit low), then insert
  hy += -0.06 * back * (1 - ins);
  fresh = back > 0 && t < 0.53 ? 1 : 0;
  // sniper: left hand returns to the fore-end; on an empty mag the right hand cycles the bolt
  out.bolt = -1;
  if (isBolt && t > 0.53) {
    const home = smooth(0.54, 0.7, t);
    hx = MAGHAND[0] * (1 - home); hy = MAGHAND[1] * (1 - home); hz = MAGHAND[2] * (1 - home); hrx = 0.3 * (1 - home); hrz = -0.4 * (1 - home);
    if (out.empty) out.bolt = clamp01((t - 0.62) / 0.33);
  }
  // to the charging handle (left side of the receiver), pull back, release
  else if (t > 0.54) {
    const k = toCh * (1 - home);
    hx = lerp(MAGHAND[0], CH[0], toCh) * (1 - home); hy = lerp(MAGHAND[1], CH[1], toCh) * (1 - home); hz = lerp(MAGHAND[2], CH[2] + PULL * pull * (1 - smooth(0.77, 0.8, t)), toCh) * (1 - home);
    hrx = lerp(0.3, -0.2, toCh) * (1 - home); hry = 0.5 * k; hrz = lerp(-0.4, 0.9, toCh) * (1 - home);
  }
  out.hx = hx; out.hy = hy; out.hz = hz; out.hrx = hrx; out.hry = hry; out.hrz = hrz; out.fresh = fresh;
  out.magOut = t >= 0.1 && t < 0.53; // seated mag hidden (dropped) until the new one is seated
  out.charger = pull * (1 - smooth(0.77, 0.8, t));
  return out;
}

// pump-action cycle (b 0..1): fore-end (and left hand) back then forward, small gun jolt
function pumpPose(b, out) {
  const back = smooth(0.0, 0.42, b) * (1 - smooth(0.52, 0.95, b));
  out.back = back; out.grx = 0.04 * back; out.gpz = 0.008 * back; out.grz = -0.05 * back;
  return out;
}
// shell-by-shell reload (shotgun). st: 'start' | 'insert' | 'end', u 0..1 inside the step. Left-hand offsets from its rest on
// the pump to the loading port (under the receiver) and to the belt pouch (off-screen, down-left); gun rolled to show the port.
const PORT = [0.004, -0.02, 0.27], POUCH = [-0.12, -0.2, 0.22];
function shellPose(st, u, out) {
  let hx = PORT[0], hy = PORT[1], hz = PORT[2], shell = 0, roll = 1;
  if (st === 'start') { const k = smooth(0, 1, u); hx *= k; hy *= k; hz *= k; roll = k; }
  else if (st === 'end') { const k = 1 - smooth(0, 1, u); hx *= k; hy *= k; hz *= k; roll = k; }
  else {
    const away = smooth(0.0, 0.35, u) * (1 - smooth(0.38, 0.72, u)), push = Math.exp(-Math.pow((u - 0.86) / 0.06, 2));
    hx = lerp(PORT[0], POUCH[0], away); hy = lerp(PORT[1], POUCH[1], away) + 0.022 * push - 0.03 * smooth(0.6, 0.75, u) * (1 - smooth(0.8, 0.9, u)); hz = lerp(PORT[2], POUCH[2], away);
    shell = u > 0.36 && u < 0.88 ? 1 : 0;
  }
  out.hx = hx; out.hy = hy; out.hz = hz; out.hrx = 0.5 * roll; out.hry = 0; out.hrz = -0.9 * roll; out.shell = shell;
  out.px = -0.02 * roll; out.py = 0.03 * roll; out.pz = 0.01 * roll; out.rx = 0.12 * roll; out.ry = 0.05 * roll; out.rz = -0.42 * roll;
  return out;
}

export function createWeapon(ctx) {
  const { camera, player, events } = ctx;
  const root = new THREE.Group(); camera.add(root);
  const FOV_HIP = camera.fov;
  // one kit per weapon: viewmodel + rest poses (only the current one is visible)
  const mkKit = (def, vm) => {
    root.add(vm.rifle); vm.rifle.visible = false;
    vm.rifle.add(vm.magFresh); vm.magFresh.visible = false;
    return {
      def, vm, MAG_REST: vm.mag.position.clone(), PALM: new THREE.Vector3(...def.palm), RPALM: new THREE.Vector3(0.027, -0.1, 0.1),
      BASE: new THREE.Vector3(...def.base), BROT: new THREE.Vector3(...def.brot),
      ADS: def.ads ? new THREE.Vector3(...def.ads) : new THREE.Vector3(0, -(vm.sightY || 0), def.adsZ ?? -0.15),
      BOLT_REST: vm.bolt ? vm.bolt.position.clone() : null, CHARGER_REST: vm.charger ? vm.charger.position.z : 0,
      PUMP_REST: vm.pump ? vm.pump.position.z : 0, MAG_ROT: vm.mag.rotation.clone(),
    };
  };
  // HD look (hdskin.js): each kit's gun body swapped for its CC0 model once weapons.glb is loaded; ADS height follows
  const skin = (id, k) => { hdWeapons.then(L => { const sy = skinViewmodel(k.vm, id, L); if (sy != null && !k.def.ads) k.ADS.y = -sy; }); return k; };
  const kits = { rifle: skin('rifle', mkKit(WEAPONS.rifle, buildViewmodel())), sniper: skin('sniper', mkKit(WEAPONS.sniper, buildSniper())) };
  // competitive arsenal: viewmodels built on first use (shared materials: no shader compile, only geometry upload)
  const kitFor = id => kits[id] || (WEAPONS[id]?.model ? (kits[id] = skin(WEAPONS[id].model, mkKit(WEAPONS[id], buildModel(WEAPONS[id].model)))) : kits.rifle);
  let K = kits.rifle, vm = K.vm;
  // optic reads too dark: tiny emissive lift on viewmodel materials so the gun keeps detail in shade (shared materials)
  for (const k of ['cerakote', 'polymer', 'glove', 'sleeve', 'steel', 'wood', 'olive', 'blued', 'alloy']) { const m = vm.materials[k]; if (m?.emissive) { m.emissive.setRGB(0.018, 0.017, 0.016); } }

  // viewmodel has its own projection (less stretched); vmWorld() maps a viewmodel point to where it appears in the world
  const vmCam = new THREE.PerspectiveCamera(VM_FOV, camera.aspect, 0.01, 10), _inv = new THREE.Matrix4();
  let fovK = 1;
  const syncProj = () => {
    if (vmCam.aspect !== camera.aspect) { vmCam.aspect = camera.aspect; vmCam.updateProjectionMatrix(); }
    VM_PROJ.value.copy(vmCam.projectionMatrix);
    fovK = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(VM_FOV) / 2);
  };
  vmCam.updateProjectionMatrix(); syncProj();
  const vmWorld = (obj, out) => {
    camera.updateMatrixWorld(); obj.getWorldPosition(out);
    out.applyMatrix4(_inv.copy(camera.matrixWorld).invert()); out.x *= fovK; out.y *= fovK;
    return out.applyMatrix4(camera.matrixWorld);
  };

  const looted = new Set();
  events.on('round:start', () => looted.clear());
  const effects = createEffects(ctx);
  ctx.effects = effects;
  const scope = createScope();
  const flashlight = createFlashlight(ctx, kits); // Ops de nuit: weapon light (F)

  // springs: position (m) and rotation (rad) offsets of the whole viewmodel
  const pos = new Spring(240, 22), rot = new Spring(220, 18), sway = new Spring(120, 16), land = new Spring(160, 14);
  let cooldown = 0, flashT = 0, flashF = 0, reloadT = 0, reloadDur = 2, emptyReload = false, drawT = 1, bobT = 0, bobAmp = 0, breathe = 0;
  let wasGround = true, lastVy = 0, fireHeat = 0, smokeT = 0, dryT = 0, chargerKick = 0, boltT = -1, boltEjected = false, scopeK = 0;
  let shellSt = null, shellT = 0, switchTo = null;
  const pose = {}, bpose = {}, ppose = {}, spose = {};

  const ejectCasing = () => {
    vmWorld(vm.eject, _v); _q.setFromRotationMatrix(camera.matrixWorld);
    const right = _end.set(1, 0, 0).applyQuaternion(_q), up = _o.set(0, 1, 0).applyQuaternion(_q);
    const cv = right.multiplyScalar(2.2 + Math.random() * 0.8).addScaledVector(up, 1.6 + Math.random() * 0.6).add(player.velocity);
    ctx.effects?.casing?.(_v, cv, _q);
  };

  const w = {
    name: 'NV-4', current: 'rifle', mag: 30, magSize: 30, reserve: 90, reloading: false, reloadProgress: 0, spread: 0.004, aiming: false, adsK: 0,
    scoped: false, sensScale: 1, bloom: 0, shotIndex: 0, cycling: false, defs: WEAPONS,
    ammo: {}, // competitive: ammo left in the weapon that is not in hand {id: {mag, reserve}}
    get comp() { return ctx.game?.mode === 'comp'; },
    // competitive: movement speed of the weapon in hand (rifle = 1)
    get moveMul() { return this.comp ? (WEAPONS[this.current]?.speed ?? 225) / 225 : 1; },
    get def() { return K.def; },
    get viewmodel() { return vm; }, effects, flashlight, emptyReload: false, get _base() { return K.BASE; }, get _brot() { return K.BROT; },
    // switch weapon (full ammo, draw animation). Used by the loadout picker during the freeze and at round reset.
    // keep = take the ammo stored for that weapon (competitive slot switch) instead of a full load
    equip(id, switched = false, keep = false) {
      const k = kitFor(id);
      K.vm.rifle.visible = false; K = k; vm = k.vm; vm.rifle.visible = true;
      const d = k.def; this.current = d.id; this.name = d.name; this.magSize = d.magSize;
      const st = keep ? this.ammo[d.id] : null;
      this.mag = st ? st.mag : d.magSize; this.reserve = st ? st.reserve : d.reserve; this.reloading = false; this.reloadProgress = 0; this.bloom = 0; this.shotIndex = 0;
      drawT = 0; pos.reset(); rot.reset(); vm.mag.visible = !vm.noMag; vm.magFresh.visible = false; vm.mag.position.copy(k.MAG_REST); vm.mag.rotation.copy(k.MAG_ROT); fireHeat = 0;
      boltT = -1; this.cycling = false; this.adsK = 0; scopeK = 0; cooldown = 0; shellSt = null;
      if (vm.bolt) { vm.bolt.position.copy(k.BOLT_REST); vm.bolt.rotation.set(0, 0, 0); }
      if (vm.pump) vm.pump.position.z = k.PUMP_REST;
      loadout?.sync(d.id);
      events.emit('weapon:equip', { id: d.id, name: d.name, switched });
    },
    resetForRound() {
      if (this.comp) { const kit = player.kit; this.ammo = {}; this.equip(kit?.primary || kit?.secondary || 'p9'); return; }
      this.equip(loadout ? loadout.pref : this.current);
    },
    // competitive shop: a new weapon goes in hand with a full load (the one it replaces is gone)
    give(id) {
      if (!WEAPONS[id]) return;
      if (this.current !== id) this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.ammo[id] = null; this.equip(id, true);
    },
    // competitive: a weapon picked up from the ground with the ammo it had (null = full); inHand = draw it now
    take(id, ammo, inHand = true) {
      if (!WEAPONS[id]) return;
      if (!inHand) { this.ammo[id] = ammo ? { ...ammo } : null; return; }
      if (this.current !== id) this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.ammo[id] = ammo ? { mag: ammo.mag ?? WEAPONS[id].magSize, reserve: ammo.reserve ?? WEAPONS[id].reserve } : null;
      this.equip(id, true, true);
    },
    // competitive: 1 = primary, 2 = pistol (keeps the ammo of the weapon put away)
    selectSlot(slot) {
      const kit = player.kit; const id = slot === 'primary' ? kit?.primary : kit?.secondary;
      if (!id || id === this.current || !player.alive || ctx.grenades?.busy) return;
      this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.equip(id, true, true);
    },
    // bring the weapon back up after a grenade throw (draw animation + sound)
    redraw() { drawT = 0; pos.reset(); rot.reset(); events.emit('weapon:equip', { id: this.current, name: this.name, switched: true }); },
    startReload() {
      if (this.reloading || this.mag >= K.def.magSize || this.reserve <= 0 || !player.alive) return;
      this.reloading = true; reloadT = 0; emptyReload = this.mag === 0 || boltT >= 0; this.emptyReload = emptyReload;
      if (K.def.shell) { shellSt = 'start'; shellT = 0; this._shellFrom = this.mag; boltT = -1; this.cycling = false; events.emit('weapon:reload', { empty: emptyReload, weapon: this.current, shell: true }); return; }
      boltT = -1; this.cycling = false;
      reloadDur = emptyReload ? K.def.reloadEmpty : K.def.reloadTac; this._dropped = false;
      events.emit('weapon:reload', { empty: emptyReload, weapon: this.current });
    },
    canFire() {
      const ph = ctx.game?.phase;
      return player.alive && !player.frozen && !ctx.grenades?.busy && !ctx.shop?.open && (ph === undefined || ph === 'live');
    },
    fire() {
      const def = K.def, sniper = !!def.bolt, pump = !!def.pump, heavy = sniper || pump, S = def.spread || LEGACY_SPREAD;
      this.mag--; this.shotIndex++; player.lastShotTime = ctx.time;
      this.bloom = Math.min(S.maxBloom ?? 0.045, this.bloom + (def.scope ? 0 : S.bloom ?? 0.006));
      camera.getWorldPosition(_o);
      const pellets = def.pellets || 1, hits = new Map();
      let firstEnd = null;
      for (let n = 0; n < pellets; n++) {
        player.getForward(_d);
        const s = this.spread;
        _d.x += (Math.random() - 0.5) * 2 * s; _d.y += (Math.random() - 0.5) * 2 * s; _d.z += (Math.random() - 0.5) * 2 * s;
        if (pellets > 1) { const a = Math.random() * 6.283, r = def.pelletCone * Math.sqrt(Math.random()); _v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(camera.quaternion); _d.add(_v); }
        _d.normalize();
        const wh = ctx.physics.raycast(_o, _d, 400), bh = ctx.bots?.raycast?.(_o, _d, 400);
        if (bh && (!wh || bh.distance < wh.distance)) {
          let h = hits.get(bh.actor); if (!h) hits.set(bh.actor, h = { dmg: 0, head: false, point: bh.point.clone(), part: bh.part, dir: _d.clone() });
          h.dmg += bulletDamage(def, bh); h.head ||= !!bh.headshot;
          if (n === 0) firstEnd = bh.point.clone();
        } else if (wh) {
          if (n < 4) ctx.effects?.impact?.(wh.point, wh.normal, wh.collider.material);
          events.emit('weapon:impact', { collider: wh.collider, point: wh.point, dmg: sniper ? 90 : def.dmg * (pellets > 1 ? 0.5 : 1), by: player }); // breakables (world/breakables.js)
          if (n === 0) firstEnd = wh.point.clone();
        } else if (n === 0) firstEnd = _end.copy(_o).addScaledVector(_d, 300).clone();
        if (pellets > 1 && n > 0 && n < 4) { vmWorld(vm.muzzle, _mz); ctx.effects?.tracer?.(_mz, wh?.point || bh?.point || _end.copy(_o).addScaledVector(_d, 60)); }
      }
      vmWorld(vm.muzzle, _mz);
      // seen through the scope the bullet leaves from the eye; rifle: every other round is a tracer
      if (this.scoped) _mz.copy(_o).addScaledVector(_d, 0.6).y -= 0.08;
      const tracer = sniper || pellets > 1 || this.shotIndex % 2 === 1;
      if (tracer && firstEnd) ctx.effects?.tracer?.(_mz, firstEnd);
      for (const [actor, h] of hits) {
        const killed = ctx.combat.applyDamage(actor, h.dmg, player, { headshot: h.head, fromPos: _o.clone(), pen: def.pen, part: h.part, weapon: def.id });
        ctx.effects?.blood?.(h.point, h.dir); if (sniper || h.dmg > 90) ctx.effects?.blood?.(h.point, h.dir);
        events.emit('weapon:hit', { actor, headshot: h.head, killed, point: h.point, weapon: def.id });
      }
      _d.copy(player.getForward(_d));
      if (def.id === 'sniper') player.addRecoil(0.05 + Math.random() * 0.012, (Math.random() - 0.5) * 0.014);
      else if (def.recoil) {
        const R = def.recoil, i = this.shotIndex, k = def.auto ? 1 : 1 + Math.min(this.bloom * 6, 0.5);
        const pitch = (R.pitch + (R.climb || 0) * Math.min(i, 10)) * k;
        const yaw = (i < 4 ? (Math.random() - 0.5) * R.yaw : Math.sin(i * 0.45) * R.yaw * 1.4 + (Math.random() - 0.5) * R.yaw * 0.6);
        player.addRecoil(pitch * (1 - 0.25 * this.adsK), yaw * (1 - 0.35 * this.adsK));
      } else {
        const i = this.shotIndex; const pitch = 0.011 + (i < 10 ? 0.004 : 0), yaw = (i < 12 ? 0.002 : Math.sin(i * 0.45) * 0.006) + (Math.random() - 0.5) * 0.003;
        player.addRecoil(pitch * (1 - 0.25 * this.adsK), yaw * (1 - 0.35 * this.adsK));
      }
      events.emit('weapon:fire', { origin: _o.clone(), dir: _d.clone(), weapon: def.id, sound: def.sound });
      // viewmodel kick: back + up, random roll/yaw (rifle: stronger on the first shots; sniper: one big shove)
      const f = heavy ? 2.4 : def.id === 'm50' ? 1.9 : def.cat === 'pistol' ? 1.4 : this.shotIndex < 3 ? 1.25 : 1;
      pos.impulse((Math.random() - 0.5) * 0.12, 0.18 * f, 0.95 * f);
      rot.impulse(1.6 * f + Math.random() * 0.4, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.6 * (sniper ? 0.4 : 1));
      chargerKick = 1; fireHeat = Math.min(1, fireHeat + (sniper ? 0.55 : 0.06));
      // muzzle flash: randomized star + side cones + light
      flashT = 0.045; flashF = 1; vm.flash.visible = !this.scoped; vm.flash.rotation.z = Math.random() * 6.28;
      const fs = 1.3 + Math.random() * 0.6; vm.flash.scale.set(fs, fs, 1 + Math.random() * 0.9);
      vm.star.visible = Math.random() > 0.15;
      ctx.effects?.muzzleFlash?.(_mz, _d, { player: true });
      ctx.effects?.shake?.(heavy ? 0.45 : 0.12, heavy ? 0.14 : 0.06);
      if (heavy) { boltT = pump ? -0.1 : -0.14; boltEjected = false; this.cycling = true; } // bolt / pump worked after the recoil settles
      else ejectCasing();
    },
    update(dt) {
      const inp = ctx.input, def = K.def, sniper = !!def.scope, S = def.spread || (def.id === 'sniper' ? SR8_SPREAD : LEGACY_SPREAD);
      if (ctx.game?.infiniteAmmo) this.reserve = def.maxReserve; // zombie mode: unlimited ammo (reloads still happen)
      syncProj();
      loadout.update();
      // competitive: 1 / 2 or the mouse wheel switch between the primary and the pistol
      if (switchTo) { const sl = switchTo; switchTo = null; if (this.comp && !ctx.shop?.open) this.selectSlot(sl === 'toggle' ? (player.kit?.primary === this.current ? 'secondary' : 'primary') : sl); }
      // bolt / pump cycle
      if (boltT > -1 && this.cycling) {
        const prev = boltT; boltT += dt / (def.bolt || def.pump);
        if (prev < 0 && boltT >= 0) events.emit('weapon:bolt', { pump: !!def.pump });
        if (!boltEjected && boltT >= (def.pump ? 0.3 : 0.42)) { boltEjected = true; ejectCasing(); }
        if (boltT >= 1) { boltT = -1; this.cycling = false; }
        this._dbgBolt = boltT;
      }
      // spread
      const moving = Math.min(1, player.moveSpeed / 5.6);
      this.bloom = Math.max(0, this.bloom - dt * (inp.fireDown && def.auto ? 0.01 : S.recover ?? 0.08));
      // aim down sights (right click held). Sniper: unscopes while the bolt is cycled.
      this.aiming = !!inp.aimDown && player.alive && !this.reloading && drawT > 0.6 && !this.cycling && !ctx.grenades?.busy;
      this.adsK += ((this.aiming ? 1 : 0) - this.adsK) * Math.min(1, dt * (sniper ? 11 : 14));
      if (this.adsK < 0.001) this.adsK = 0;
      scopeK = sniper ? smooth(0.55, 0.95, this.adsK) : 0;
      this.scoped = scopeK > 0.9;
      scope.setK(scopeK);
      const hip = ctx.fovHip || FOV_HIP; // menu Réglages « Champ de vision »
      let fov = hip + (def.adsFov - hip) * (sniper ? Math.min(1, this.adsK / 0.6) : this.adsK);
      if (sniper) fov += ((def.scopeFov ?? SCOPE_FOV) - fov) * scopeK;
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      this.sensScale = sniper ? (1 - 0.3 * Math.min(1, this.adsK / 0.6)) * (1 - scopeK) + 0.24 * scopeK : 1 - 0.3 * this.adsK;
      const air = player.onGround ? 0 : 1;
      if (sniper) this.spread = this.scoped ? (S.scoped + moving * S.scopedMove + air * S.scopedAir) * (inp.crouch ? 0.6 : 1) : (S.base + moving * S.move + air * S.air);
      else this.spread = (S.base + this.bloom + moving * S.move + air * S.air) * (inp.crouch ? 0.6 : 1) * (1 - S.ads * this.adsK);
      if (!inp.fireDown) this.shotIndex = 0;
      // ammo from corpses: walk over a dead soldier to take his spare magazine
      if (player.alive && this.reserve < def.maxReserve) {
        for (const a of ctx.actors) {
          if (a.alive || a.isPlayer || looted.has(a)) continue;
          const dx = a.position.x - player.position.x, dz = a.position.z - player.position.z;
          if (dx * dx + dz * dz > 1.6 * 1.6 || Math.abs(a.position.y - player.position.y) > 1.2) continue;
          looted.add(a);
          const n = Math.min(def.loot, def.maxReserve - this.reserve); this.reserve += n;
          events.emit('weapon:ammo', { amount: n, from: a });
          events.emit('hud:toast', { text: `+${n} munitions (${a.name})` });
          break;
        }
      }
      // reload
      if (inp.reloadPressed && !ctx.grenades?.busy) this.startReload();
      if (this.reloading && shellSt) { // shotgun: one shell at a time, the trigger interrupts it
        const sh = def.shell; shellT += dt;
        if (!player.alive) { this.reloading = false; shellSt = null; }
        else if (shellSt === 'start' && shellT >= sh.start) { shellSt = 'insert'; shellT = 0; }
        else if (shellSt === 'insert' && shellT >= sh.per) {
          shellT = 0; this.mag++; this.reserve--; events.emit('weapon:shell');
          if (this.mag >= def.magSize || this.reserve <= 0 || (inp.fireDown && this.mag > 0)) shellSt = 'end';
        } else if (shellSt === 'insert' && inp.firePressed && this.mag > 0) { shellSt = 'end'; shellT = 0; }
        else if (shellSt === 'end' && shellT >= sh.end) { this.reloading = false; shellSt = null; this.reloadProgress = 0; if (emptyReload) { boltT = 0; boltEjected = true; this.cycling = true; } }
        if (shellSt) this.reloadProgress = Math.min(0.99, (this.mag - this._shellFrom) / Math.max(1, Math.min(def.magSize - this._shellFrom, this.mag - this._shellFrom + this.reserve)));
      } else if (this.reloading) {
        if (!player.alive) { this.reloading = false; this.reloadProgress = 0; }
        else {
          reloadT += dt; this.reloadProgress = Math.min(1, reloadT / reloadDur);
          if (!this._dropped && this.reloadProgress >= 0.1 && !vm.noMag) { // old mag falls to the ground
            this._dropped = true; vm.magFresh.visible = false;
            _q.setFromRotationMatrix(camera.matrixWorld);
            ctx.effects?.dropMag?.(vm.mag, vmWorld(vm.mag, new THREE.Vector3()), _v.set(-0.4, -1.2, 0).applyQuaternion(_q).add(player.velocity));
          }
          if (def.bolt && emptyReload && !this._boltSfx && this.reloadProgress >= 0.62) { this._boltSfx = true; events.emit('weapon:bolt'); }
          if (def.bolt && emptyReload && !this._boltEj && this.reloadProgress >= 0.62 + 0.33 * 0.42) { this._boltEj = true; ejectCasing(); }
          if (reloadT >= reloadDur) {
            const n = Math.min(def.magSize - this.mag, this.reserve); this.mag += n; this.reserve -= n; this.reloading = false; this.reloadProgress = 0;
            this._boltSfx = this._boltEj = false;
          }
        }
      } else this._boltSfx = this._boltEj = false;
      // fire (rifle: hold; sniper: one shot per click, after the bolt is closed)
      cooldown -= dt;
      const trigger = def.auto ? inp.fireDown : inp.firePressed;
      if (trigger && cooldown <= 0 && (!this.reloading || shellSt === 'end') && !this.cycling && drawT > 0.6 && this.canFire()) {
        if (shellSt) { this.reloading = false; shellSt = null; this.reloadProgress = 0; }
        if (this.mag > 0) { this.fire(); cooldown = def.interval; }
        else if (inp.firePressed) { cooldown = 0.25; dryT = 1; events.emit('weapon:dryfire'); this.startReload(); }
      }
      if (cooldown < -def.interval) cooldown = 0;
      this.animate(dt, inp);
    },
    animate(dt, inp) {
      if (dt <= 0) return;
      const { BASE, BROT, ADS, PALM, RPALM, MAG_REST, def } = K;
      flashT -= dt; flashF--; if (flashT <= 0 && flashF < 0) vm.flash.visible = false; // always shown >= 1 rendered frame
      drawT = Math.min(1, drawT + dt / DRAW_T);
      // muzzle smoke after sustained fire
      fireHeat = Math.max(0, fireHeat - dt * (inp.fireDown ? 0.05 : 0.22));
      smokeT -= dt;
      if (fireHeat > 0.25 && !inp.fireDown && smokeT <= 0 && !this.scoped) { smokeT = 0.07; vmWorld(vm.muzzle, _mz); ctx.effects?.smoke?.(_mz, { alpha: 0.12 * fireHeat }); }
      // look sway (lag behind the camera)
      const mx = THREE.MathUtils.clamp(inp.mouseDX, -60, 60), my = THREE.MathUtils.clamp(inp.mouseDY, -60, 60);
      sway.t.set(-mx * 0.00045, my * 0.00045, 0); sway.update(dt);
      // movement bob: figure-8 synced with player.headBob, amplitude eases with speed
      const speed = player.alive && player.onGround ? Math.min(1, player.moveSpeed / 5.6) : 0;
      bobAmp += (speed - bobAmp) * Math.min(1, dt * 6); bobT = player.headBob;
      breathe += dt;
      // land dip
      if (!wasGround && player.onGround) land.impulse(0, Math.max(-1.6, Math.min(-0.3, lastVy * 0.12)), 0);
      wasGround = player.onGround; lastVy = player.velocity.y; land.update(dt);
      // strafe tilt (lateral speed in view space)
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const lateral = player.velocity.x * cy - player.velocity.z * sy;
      const crouch = inp.crouch ? 1 : 0;
      // recoil springs
      pos.update(dt); rot.update(dt);
      chargerKick = Math.max(0, chargerKick - dt * 22); dryT = Math.max(0, dryT - dt * 6);
      // reload pose / bolt pose
      if (this.reloading) pose.empty = emptyReload;
      let r = null;
      if (this.reloading && shellSt) { const sh = def.shell; r = shellPose(shellSt, Math.min(1, shellT / (shellSt === 'start' ? sh.start : shellSt === 'end' ? sh.end : sh.per)), spose); r.bolt = -1; r.charger = 0; r.magOut = false; r.fresh = 0; }
      else if (this.reloading) r = reloadPose(this.reloadProgress, pose, def);
      const bv = r ? r.bolt : this.cycling ? Math.max(0, boltT) : -1;
      const bp = bv >= 0 && def.bolt ? boltPose(bv, bpose) : bv >= 0 && def.pump ? Object.assign(pumpPose(bv, ppose), { gpx: 0, gpy: 0, gry: 0 }) : null;
      const draw = 1 - smooth(0, 1, drawT);
      const airborne = player.onGround ? 0 : 1;
      root.position.set(
        BASE.x + Math.sin(bobT) * 0.011 * bobAmp + sway.x.x * 1.4 + pos.x.x * 0.01 + (r ? r.px : 0) + (bp ? bp.gpx : 0) - crouch * 0.008,
        BASE.y - Math.abs(Math.cos(bobT)) * 0.009 * bobAmp + Math.sin(breathe * 1.6) * 0.0015 - sway.x.y + pos.x.y * 0.01 + land.x.y * 0.02 + airborne * 0.006 + (r ? r.py : 0) + (bp ? bp.gpy : 0) - draw * 0.18 - crouch * 0.006,
        BASE.z + pos.x.z * 0.035 + (r ? r.pz : 0) + (bp ? bp.gpz : 0) + bobAmp * 0.006);
      root.rotation.set(
        BROT.x + rot.x.x * 0.03 + sway.x.y * 2.2 + land.x.y * 0.04 + Math.sin(breathe * 1.6) * 0.004 + (r ? r.rx : 0) + (bp ? bp.grx : 0) - draw * 0.9 - dryT * 0.02,
        BROT.y + rot.x.y * 0.02 + sway.x.x * 2.6 + Math.sin(bobT * 0.5) * 0.008 * bobAmp + (r ? r.ry : 0) + (bp ? bp.gry : 0) + draw * 0.4,
        BROT.z + rot.x.z * 0.02 + sway.x.x * 3.2 - lateral * 0.012 + Math.sin(bobT * 0.5) * 0.012 * bobAmp + (r ? r.rz : 0) + (bp ? bp.grz : 0) + draw * 0.35 + crouch * 0.06);
      // charging handle (rifle): reciprocates on each shot, pulled during reload
      if (vm.charger) { // charging handle / slide: kicks back on each shot, racked on reload, pistol slide locks back when empty
        const lock = def.lockBack && this.mag === 0 && (!r || this.reloadProgress < 0.77) ? 1 : 0;
        vm.charger.position.z = K.CHARGER_REST + (def.chargeTravel ?? 0.075) * (def.lockBack ? Math.max(chargerKick, lock, r ? r.charger : 0) : chargerKick + (r ? r.charger : 0));
      }
      const pumpBack = def.pump && bp ? bp.back : 0;
      if (vm.pump) vm.pump.position.z = K.PUMP_REST + 0.085 * pumpBack;
      // bolt + right hand (sniper)
      if (vm.bolt) {
        vm.bolt.rotation.z = bp ? 1.05 * bp.lift : 0;
        vm.bolt.position.z = K.BOLT_REST.z + (bp ? 0.09 * bp.back : 0);
        const rh = vm.rightHand;
        if (bp) {
          rh.rotation.set(bp.rhrx, 0, bp.rhrz); _q.setFromEuler(rh.rotation);
          rh.position.copy(RPALM).applyQuaternion(_q).negate().add(RPALM).add(_v.set(bp.rhx, bp.rhy, bp.rhz));
        } else { rh.position.set(0, 0, 0); rh.rotation.set(0, 0, 0); }
      }
      // left hand + magazines
      if (r) {
        // rotate the hand about its palm, not the rifle origin
        vm.leftHand.rotation.set(r.hrx, r.hry, r.hrz); _q.setFromEuler(vm.leftHand.rotation);
        vm.leftHand.position.copy(PALM).applyQuaternion(_q).negate().add(PALM).add(_v.set(r.hx, r.hy, r.hz));
        vm.mag.visible = vm.noMag ? !!r.shell : !r.magOut;
        if (vm.noMag && r.shell) { vm.mag.position.set(PALM.x + r.hx + 0.004, PALM.y + r.hy + 0.012, PALM.z + r.hz - 0.01); vm.mag.rotation.set(-1.2, 0, 0); }
        vm.magFresh.visible = r.fresh === 1;
        const MH = def.magHand;
        if (vm.magFresh.visible) vm.magFresh.position.set(MAG_REST.x + r.hx - MH[0], MAG_REST.y + r.hy - MH[1], MAG_REST.z + r.hz - MH[2]), vm.magFresh.rotation.copy(vm.mag.rotation);
      } else {
        vm.leftHand.position.set(0, 0, 0.085 * pumpBack); vm.leftHand.rotation.set(0, 0, 0);
        vm.mag.visible = !vm.noMag; vm.magFresh.visible = false; vm.mag.position.copy(MAG_REST);
      }
      if (this.adsK > 0) { // blend toward the sight picture, keep a little of the motion
        // x/y offsets and rotations fade out completely so the sight stays on the view axis in every stance
        // (crouch shift/cant, bob, sway); only the recoil push along z is kept.
        const k = this.adsK, m = 1 - k, mz = 1 - 0.6 * k;
        root.position.x = ADS.x + (root.position.x - BASE.x) * m + (BASE.x - ADS.x) * (1 - k);
        root.position.y = ADS.y + (root.position.y - BASE.y) * m + (BASE.y - ADS.y) * (1 - k);
        root.position.z = ADS.z + (root.position.z - BASE.z) * mz + (BASE.z - ADS.z) * (1 - k);
        root.rotation.x = (root.rotation.x - BROT.x) * m + BROT.x * (1 - k);
        root.rotation.y = (root.rotation.y - BROT.y) * m + BROT.y * (1 - k);
        root.rotation.z = (root.rotation.z - BROT.z) * m + BROT.z * (1 - k);
      }
      // scope: recoil nudges the overlay; the gun is hidden behind the full-screen scope
      if (scopeK > 0) scope.setKick(pos.x.x * 6, -pos.x.y * 18 - rot.x.x * 3);
      root.visible = player.alive && scopeK < 0.97 && !ctx.grenades?.busy;
    },
  };
  // competitive: weapon slots (1 primary, 2 pistol, wheel toggles); applied in update()
  addEventListener('keydown', e => {
    if (!w.comp || e.repeat || !ctx.input.locked) return;
    if (e.code === 'Digit1' || e.code === 'Numpad1') switchTo = 'primary';
    else if (e.code === 'Digit2' || e.code === 'Numpad2') switchTo = 'secondary';
  });
  addEventListener('wheel', e => { if (w.comp && ctx.input.locked && !ctx.shop?.open && Math.abs(e.deltaY) > 0) switchTo = 'toggle'; }, { passive: true });
  const loadout = createLoadout(ctx, [WEAPONS.rifle, WEAPONS.sniper], (id) => {
    if (ctx.game?.phase === 'freeze' && player.alive && id !== w.current) w.equip(id, true);
  });
  w.equip(loadout.pref);
  events.on('player:died', () => scope.setK(0));
  return w;
}
