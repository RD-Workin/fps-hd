// Weapon module — see docs/decisions/weapon.md. Logic (fire/reload/spread/recoil) + spring-driven viewmodel animation.
import * as THREE from 'three';
import { buildViewmodel, VM_PROJ, setLens } from './viewmodel.js';
import { buildSniper } from './sniper.js';
import { createScope } from './scope.js';
import { createFlashlight } from './flashlight.js';
import { createLaser } from './laser.js';
import { createLoadout } from './loadout.js';
import { createEffects } from './effects.js';
import { buildModel } from './models/index.js';
import { hdWeapons, skinViewmodel, aimFit, ANCHOR } from './hdskin.js';
import { setCamo } from './camoskin.js';
import { ARSENAL } from './arsenal.js';
import { pierce } from './pierce.js';
import { withAttach, quietDamage } from './attachments.js';
import { withPerks, perksOf } from '../gear/perks.js';
import { dress } from './attachparts.js';
import { foes } from '../core/teams.js';
import { wound } from '../game/targets.js';
import { QUICK, gunAside, createQuickKnife } from './quickknife.js';
import { createArms, armHolds, hideKitHands, pouchTurn } from './arms.js';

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
    base: [0.17, -0.165, -0.42], brot: [0.01, 0.045, -0.03], ads: [0, -0.078, -0.2], adsFov: 40, magHand: [-0.012, -0.11, 0.335], palm: [0, -0.045, -0.38],
    feel: { sway: 1.5, bob: 1.25, tilt: 1.9, kick: 1.35, draw: 0.44, ads: 15 }, // light rifle: livelier in the hands (see FEEL)
  },
};
// Knife (Infecté, game/infected.js): one blow kills. No ammo, no aim, no reload.
export const MELEE = { dmg: 400, reach: 1.3, cone: 0.72, hitAt: 0.07, hitEnd: 0.24, swing: 0.42, every: 1 }; // m from the eyes to the body (1.6 m between two players), cos of the half angle, s; every: s between two blows
WEAPONS.knife = {
  id: 'knife', name: 'Couteau', label: 'CORPS À CORPS', blurb: 'Un coup suffit', melee: true, model: 'knife', magSize: 1, reserve: 0, maxReserve: 0, loot: 0, interval: MELEE.every, auto: false, dmg: MELEE.dmg, headMult: 1,
  base: [0.2, -0.13, -0.42], brot: [-0.62, 0.32, 0.28], palm: [0, -0.045, -0.2], magHand: [0, -0.1, 0.1], adsFov: 75, run: 1.1,
  spread: { base: 0.004, move: 0, air: 0, bloom: 0, recover: 1, ads: 0 }, feel: { draw: 0.32, bob: 1.5, sway: 1.3, tilt: 1.6 },
};
// arsenal (arsenal.js): weapons with a model are added here, NV-4 / SR-8 only take their category and slot
for (const [id, d] of Object.entries(ARSENAL)) if (d.model) WEAPONS[id] = d; else if (WEAPONS[id]) Object.assign(WEAPONS[id], { cat: d.cat, slot: d.slot, price: d.price, reward: d.reward, pen: d.pen, speed: d.speed });
// every weapon can carry at least LOOTS corpses' worth of ammo on top of what it starts with (the arsenal starts full)
const LOOTS = 3;
for (const d of Object.values(WEAPONS)) if (d.maxReserve <= d.reserve) d.maxReserve = d.reserve + LOOTS * d.loot;
// viewmodel liveliness: look lag, walk bob, strafe roll and recoil shove (x default), draw time (s), aim speed (1/s)
const FEEL = { sway: 1, bob: 1, tilt: 1, kick: 1, draw: DRAW_T, ads: 0 };
const LEGACY_SPREAD = { base: 0.004, move: 0.02, air: 0.04, bloom: 0.006, maxBloom: 0.045, recover: 0.08, ads: 0.6 };
const SR8_SPREAD = { base: 0.05, move: 0.04, air: 0.06, scoped: 0.0005, scopedMove: 0.03, scopedAir: 0.08 };
// damage of one bullet / pellet: SR-8 by body part, NV-4 legacy falloff, arsenal weapons: range modifier per 12.7 m,
// head x headMult, legs x0.75
function bulletDamage(def, bh, dist = bh.distance * (def.reach || 1)) {
  if (def.id === 'sniper') return sniperDamage(bh);
  if (!def.rangeMod) return def.dmg * (dist > 25 ? Math.max(0.73, 1 - (dist - 25) / 130) : 1) * (bh.headshot ? def.headMult : 1);
  const d = def.dmg * Math.pow(def.rangeMod, dist / 12.7);
  return bh.headshot ? d * def.headMult : bh.part === 'thigh' || bh.part === 'shin' ? d * 0.75 : d;
}
// sniper damage by body part (one shot on head / chest / upper arm)
function sniperDamage(bh) {
  if (bh.headshot) return 300;
  const part = bh.part || (bh.point.y - bh.actor.position.y > 0.95 ? 'torso' : 'thigh');
  return part === 'torso' || part === 'upperArm' || part === 'foreArm' ? 150 : part === 'thigh' ? 90 : 70;
}
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _end = new THREE.Vector3(), _mz = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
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
  // gun cants to show the bolt and jolts at open / close
  const cant = smooth(0.0, 0.15, b) * (1 - smooth(0.8, 1.0, b));
  const jo = Math.exp(-Math.pow((b - 0.42) / 0.03, 2)), jc = Math.exp(-Math.pow((b - 0.7) / 0.03, 2));
  // the pull drags the gun back and lifts the muzzle, the push drives it forward again
  out.gpx = -0.025 * cant; out.gpy = 0.016 * cant + 0.006 * back; out.gpz = 0.016 * back + 0.014 * jo - 0.014 * jc;
  out.grx = 0.08 * cant + 0.05 * back + 0.03 * jo - 0.02 * jc; out.gry = -0.06 * cant - 0.04 * back; out.grz = 0.34 * cant - 0.04 * lift - 0.03 * jc;
  return out;
}
// Magazine reload (t 0..1 of the reload time). K: kit (MH mag grab offset, PULL dir, PULL_D / INSERT_D, CH bolt catch).
// Tactical: the left hand grabs the mag, pulls it out and stows it (off-screen, down-left), comes back with a fresh one,
// inserts and seats it, back on the handguard. Empty: the mag drops free (0.1) while the hand goes for a fresh one; after
// seating, the palm smacks the mag home (bolt release, gun jolt) or, bolt-action, the right hand works the bolt.
// Audio cues (audio/index.js): 0.10 magOut, 0.58 magIn, 0.69 charge (empty only: bolt drops on the smack).
// returns gun offsets {px,py,pz, rx,ry,rz}, left-hand offsets {hx,hy,hz}, hand state {onMag, pouch} and the magazine state:
// mag 'seated' | 'hand' (old mag rides the hand) | 'gone'; fresh 1 when the new mag rides the hand; magK (0..1 seat bump)
const MAG_POUCH = new THREE.Vector3(-0.2, -0.34, 0.1), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _h = new THREE.Vector3(), _g = new THREE.Vector3();
const HR_REST = [0, 0], HR_MAG = [1, 0], HR_POUCH = [1, 1]; // left hand: on a magazine, turned to the belt (0..1)
function seg(t, t0, t1) { return smooth(t0, t1, t); }
function reloadPose(t, out, def, K) {
  const empty = !!out.empty, isBolt = !!def.bolt, pistol = def.cat === 'pistol';
  const MH = K.MH, OUT = _a.copy(K.MH).addScaledVector(K.PULL, K.PULL_D), BELOW = _b.copy(K.MH).addScaledVector(K.PULL, K.INSERT_D);
  // ---- gun: comes up and rolls right to show the magwell, settles back; jolts when the mag seats and when the bolt drops
  const present = smooth(0.0, 0.14, t) * (1 - smooth(0.74, 0.96, t));
  const seat = Math.exp(-Math.pow((t - 0.6) / 0.022, 2)), slap = empty && !isBolt ? Math.exp(-Math.pow((t - 0.7) / 0.02, 2)) : 0;
  const k = pistol ? 0.7 : 1;
  out.px = -0.03 * present * k; out.py = (0.075 * present + 0.012 * seat + 0.01 * slap) * k; out.pz = (-0.15 * present - 0.008 * slap) * k;
  out.rx = (0.2 * present + 0.05 * seat + 0.04 * slap) * k; out.ry = 0.1 * present * k; out.rz = (-0.45 * present + 0.04 * slap) * k;
  // ---- left hand path: [t0, t1, target offset (null = rest), hand state]; each leg eases from the previous target.
  // Empty mags (not bolt-action): after seating, the palm drops and smacks the mag home (bolt release), gun jolts.
  const TAP = _h.copy(MH).addScaledVector(K.PULL, 0.035);
  const legs = empty ? [
    [0.02, 0.12, _g.copy(MAG_POUCH).multiplyScalar(0.35).addScaledVector(MH, 0.65), HR_MAG],
    [0.12, 0.32, MAG_POUCH, HR_POUCH],
    [0.42, 0.55, BELOW, HR_MAG], [0.55, 0.6, MH, HR_MAG],
    ...(isBolt ? [[0.62, 0.78, null, HR_REST]] : [[0.62, 0.67, TAP, HR_MAG], [0.67, 0.7, MH, HR_MAG], [0.72, 0.88, null, HR_REST]]),
  ] : [
    [0.0, 0.11, MH, HR_MAG], [0.12, 0.2, OUT, HR_MAG], [0.2, 0.36, MAG_POUCH, HR_POUCH],
    [0.42, 0.55, BELOW, HR_MAG], [0.55, 0.6, MH, HR_MAG], [0.64, 0.82, null, HR_REST],
  ];
  let hx = 0, hy = 0, hz = 0, r0 = 0, r1 = 0;
  for (const [t0, t1, p, r] of legs) {
    const u = seg(t, t0, t1); if (u <= 0) break;
    const px = p ? p.x : 0, py = p ? p.y : 0, pz = p ? p.z : 0;
    hx += (px - hx) * u; hy += (py - hy) * u; hz += (pz - hz) * u;
    r0 += (r[0] - r0) * u; r1 += (r[1] - r1) * u;
  }
  out.hx = hx; out.hy = hy; out.hz = hz; out.onMag = r0; out.pouch = r1;
  // ---- magazines
  out.mag = empty ? (t < 0.1 ? 'seated' : t < 0.6 ? 'gone' : 'seated') : (t < 0.12 ? 'seated' : t < 0.38 ? 'hand' : t < 0.6 ? 'gone' : 'seated');
  out.fresh = t >= 0.38 && t < 0.6 ? 1 : 0;
  out.magOut = out.mag !== 'seated';
  out.bolt = isBolt && empty ? clamp01((t - 0.64) / 0.32) : -1;
  if (isBolt && empty && t <= 0.64) out.bolt = -1;
  out.charger = 0;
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
  out.hx = hx; out.hy = hy; out.hz = hz; out.onMag = roll; out.pouch = 0; out.shell = shell;
  out.px = -0.02 * roll; out.py = 0.03 * roll; out.pz = 0.01 * roll; out.rx = 0.12 * roll; out.ry = 0.05 * roll; out.rz = -0.42 * roll;
  return out;
}

const PROC_KNOB = new THREE.Vector3(0.054, -0.022, 0.072); // bolt knob of the procedural bolt-action kits
export function createWeapon(ctx) {
  const { camera, player, events } = ctx;
  const root = new THREE.Group(); camera.add(root);
  root.visible = false; // shown by update() once playing: at the menu it would sit on the camera and hide the town
  const FOV_HIP = camera.fov;
  // one kit per weapon: viewmodel + rest poses (only the current one is visible)
  const mkKit = (def, vm) => {
    root.add(vm.rifle); vm.rifle.visible = false;
    vm.rifle.add(vm.magFresh); vm.magFresh.visible = false;
    return {
      def, base: def, att: null, fit: null, vm, FEEL: { ...FEEL, ...def.feel }, MAG_REST: vm.mag.position.clone(), PALM: new THREE.Vector3(...def.palm), 
      BASE: new THREE.Vector3(...def.base), BROT: new THREE.Vector3(...def.brot),
      ADS: def.ads ? new THREE.Vector3(...def.ads) : new THREE.Vector3(0, -(vm.sightY || 0), def.adsZ ?? -0.15),
      BOLT_REST: vm.bolt ? vm.bolt.position.clone() : null, CHARGER_REST: vm.charger ? vm.charger.position.z : 0,
      PUMP_REST: vm.pump ? vm.pump.position.z : 0, MAG_ROT: vm.mag.rotation.clone(), ADSR: 0, knobAt: PROC_KNOB.clone(), holds: armHolds(def.id, def, new THREE.Vector3(...def.palm)),
      // reload path (hand offsets from its rest, vm.rifle space): mag grab point, pull direction and distances
      MH: new THREE.Vector3(...def.magHand), PULL: new THREE.Vector3(0, -1, 0), PULL_D: 0.1, INSERT_D: 0.06, hdMag: false,
    };
  };
  const perked = d => withPerks(d, id => !!ctx.perks?.has(player, id)); // Pilleur, Mains agiles, Visée éclair, Tir instinctif
  // attachments of the class on a kit: its numbers, then (once the HD model is in) its parts, sight picture and left hand
  const dressKit = (k, att) => {
    k.att = att; k.def = perked(withAttach(k.base, att)); k.FEEL = { ...FEEL, ...k.def.feel };
    if (!k.fit) return;
    const { aim } = dress(k.vm, k.base.id, k.def.att, k.fit);
    k.ADS.set(...(aim?.ads ?? k.aim0.ads)); k.ADSR = aim?.pitch ?? k.aim0.pitch;
    k.holds = armHolds(k.def.id, k.def, k.PALM, k.fit);
  };
  // HD fit -> aim, hand and reload points of a kit
  const fitKit = (k, f) => {
    const def = k.def, pistol = def.cat === 'pistol';
    const aim = aimFit(def, f); // sight line on the view axis (hdskin.js)
    if (aim) { k.ADS.set(...aim.ads); k.ADSR = aim.pitch; } else if (!def.ads) k.ADS.y = -f.sightY;
    if (f.palm) {
      if (!f.mag) k.MH.add(k.PALM).sub(f.palm);
      k.PALM.copy(f.palm);
      // weapon light (Ops de nuit): under the handguard, ahead of the left hand (mount top against the handguard)
      if (k.vm.lamp) k.vm.lamp.position.set(0, f.palm.y + 0.031 - 0.028, f.palm.z - 0.11);
    }
    if (f.bolt) { k.BOLT_REST.copy(f.bolt.axis); k.knobAt.copy(f.bolt.knob); }
    k.holds = armHolds(def.id, def, k.PALM, f);
    if (f.mag) {
      const g = f.mag;
      k.hdMag = true;
      if (pistol) { k.PULL.set(0, -0.95, 0.31).normalize(); g.grab.y = g.bottom + 0.012; }
      const side = ANCHOR[def.id]?.pull; // magazine on the side (Sten): held halfway along, pulled out that way
      if (side) { k.PULL.set(...side).normalize(); g.box.getCenter(g.grab); }
      k.MH.copy(g.grab).sub(k.PALM);
      k.PULL_D = Math.max(0.05, g.top - g.well) + 0.05; k.INSERT_D = Math.max(0.03, g.top - g.well) + 0.012;
      if (side) { k.PULL_D = 0.12; k.INSERT_D = 0.06; }
    }
  };
  // HD look (hdskin.js): each kit's gun body swapped for its CC0 model once weapons.glb is loaded. The fitted points
  // drive the aim (sight line on the view axis), the left hand's rest / pivot and the reload path (HD magazine).
  const skin = (id, k) => { hdWeapons.then(L => {
    k.vm.mag.position.copy(k.MAG_REST); k.vm.mag.rotation.copy(k.MAG_ROT); // the HD magazine is fitted on the rest pose, even mid-reload
    const f = skinViewmodel(k.vm, id, L); if (!f) return; fitKit(k, f); k.fit = f; k.aim0 = { ads: k.ADS.toArray(), pitch: k.ADSR }; dressKit(k, k.att); paintKit(k); }); return k; };
  // camouflage chosen for each weapon (career/camos.js), in every mode
  const paintKit = k => setCamo(k.vm, ctx.career?.camoOf(k.def.id));
  for (const n of ['career:profile', 'career:camos']) events.on(n, () => { for (const id in kits) paintKit(kits[id]); blade.wear(ctx.career?.camoOf('knife')); });
  const kits = { rifle: skin('rifle', mkKit(WEAPONS.rifle, buildViewmodel())), sniper: skin('sniper', mkKit(WEAPONS.sniper, buildSniper())) };
  // arsenal: viewmodels built on first use (shared materials: no shader compile, only geometry upload)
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
  events.on('actor:killed', ({ victim } = {}) => looted.delete(victim)); // modes with respawns: every death is a new corpse
  const effects = createEffects(ctx);
  ctx.effects = effects;
  const scope = createScope();
  const flashlight = createFlashlight(ctx, kits); // Ops de nuit: weapon light (F)

  const laser = createLaser(ctx); let legs = 0; // attachments: dot of the laser, bipod open 0..1

  // the player's arms on the weapon (arms.js): hands of the soldier of his side
  const arms = createArms(ctx, camera), ast = { h: new THREE.Vector3(), mag: 0, pouch: 0, pump: 0, reach: 0, lift: 0, back: 0, knob: null, axis: null };
  // springs: position (m) and rotation (rad) offsets of the whole viewmodel
  const pos = new Spring(240, 22), rot = new Spring(220, 18), sway = new Spring(120, 16), land = new Spring(160, 14);
  let cooldown = 0, burstLeft = 0, flashT = 0, flashF = 0, reloadT = 0, reloadDur = 2, emptyReload = false, drawT = 1, bobT = 0, bobAmp = 0, breathe = 0;
  let wasGround = true, lastVy = 0, fireHeat = 0, smokeT = 0, dryT = 0, chargerKick = 0, boltT = -1, boltEjected = false, scopeK = 0;
  let shellSt = null, shellT = 0, switchTo = null, clickT = 0, sprintK = 0;
  let swingT = -1, swingSide = 1, struck = true; // knife: time since the blow started, -1 at rest
  // quick knife, gun in hand: time since the blow started (-1: none), time to the next one, key pressed a moment ago
  const blade = createQuickKnife(camera); let quickT = -1, quickCd = 0, quickKey = 0;
  const pose = {}, bpose = {}, ppose = {}, spose = {};

  const ejectCasing = () => {
    vmWorld(vm.eject, _v); _q.setFromRotationMatrix(camera.matrixWorld);
    const right = _end.set(1, 0, 0).applyQuaternion(_q), up = _o.set(0, 1, 0).applyQuaternion(_q);
    const cv = right.multiplyScalar(2.2 + Math.random() * 0.8).addScaledVector(up, 1.6 + Math.random() * 0.6).add(player.velocity);
    ctx.effects?.casing?.(_v, cv, _q);
  };

  const mineOf = c => ({ id: c.primary, attach: c.attach, id2: c.secondary, attach2: c.attach2 });
  const w = {
    name: 'NV-4', current: 'rifle', mag: 30, magSize: 30, reserve: 90, reloading: false, reloadProgress: 0, spread: 0.004, aiming: false, adsK: 0,
    scoped: false, sensScale: 1, bloom: 0, shotIndex: 0, cycling: false, defs: WEAPONS,
    ammo: {}, // ammo left in the weapon that is not in hand {id: {mag, reserve}}
    // weapons carried: the two weapons of the chosen class (loadout.js)
    carried: { primary: 'rifle', secondary: 'p9' },
    // attachments of the class of this life: they stay with its two weapons. found: those of the weapons picked up, seen on them on the ground
    mine: null, found: {}, attOf(id) { if (this.found[id]) return this.found[id]; const m = this.mine; return m?.id === id ? m.attach : m?.id2 === id ? m.attach2 : null; },
    get slots() { return this.carried; },
    get loadout() { return loadout; },
    // movement speed of the weapon in hand (rifle = 1)
    get moveMul() { return K.def.run ?? 1; },
    get def() { return K.def; },
    get viewmodel() { return vm; }, effects, flashlight, emptyReload: false, get _base() { return K.BASE; }, get _brot() { return K.BROT; },
    // switch weapon (full ammo, draw animation). Used by the loadout picker during the freeze and at round reset / respawn.
    // keep = take the ammo stored for that weapon (slot switch) instead of a full load
    equip(id, switched = false, keep = false) {
      const k = kitFor(id);
      K.vm.rifle.visible = false; K = k; vm = k.vm; vm.rifle.visible = true;
      vm.mag.position.copy(k.MAG_REST); vm.mag.rotation.copy(k.MAG_ROT); dressKit(k, this.attOf(k.base.id)); paintKit(k);
      if (!keep) k.turned = false;
      const d = k.def; this.current = d.id; this.name = d.name; this.magSize = d.magSize;
      const st = keep ? this.ammo[d.id] : null;
      this.mag = st ? st.mag : d.magSize; this.reserve = st ? st.reserve : d.reserve; this.reloading = false; this.reloadProgress = 0; this.bloom = 0; this.shotIndex = 0;
      drawT = 0; pos.reset(); rot.reset(); vm.mag.visible = !vm.noMag; vm.magFresh.visible = false; vm.mag.position.copy(k.MAG_REST); vm.mag.rotation.copy(k.MAG_ROT); fireHeat = 0;
      boltT = -1; this.cycling = false; this.adsK = 0; scopeK = 0; cooldown = burstLeft = 0; shellSt = null; swingT = -1; if (d.melee || !player.alive) quickT = -1;
      if (vm.bolt) { vm.bolt.position.copy(k.BOLT_REST); vm.bolt.rotation.set(0, 0, 0); }
      if (vm.pump) vm.pump.position.z = k.PUMP_REST;
      events.emit('weapon:equip', { id: d.id, name: d.name, switched });
    },
    // Course aux armes (game/gungame.js): this weapon and nothing else
    arm(id, switched = true) { this.ammo = {}; this.mine = null; this.found = {}; this.carried = { primary: id, secondary: null }; this.equip(id, switched); },
    prepare(id) { kitFor(id); },
    resetForRound() {
      quickT = -1; quickCd = 0; blade.prepare();
      const only = ctx.game?.weaponFor?.(player); if (only) { this.arm(only, false); return; }
      this.ammo = {}; this.found = {}; const c = loadout.begin(); this.carried = { primary: c.primary, secondary: c.secondary }; this.mine = mineOf(c);
      this.equip(this.carried.primary);
    },
    // this weapon in hand with a full load, whatever is carried (scripts/weapons)
    give(id) {
      if (!WEAPONS[id]) return;
      if (this.current !== id) this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.ammo[id] = null; this.equip(id, true);
    },
    // a weapon picked up from the ground, drawn at once with the ammo it had (null = full)
    // att: the attachments it wears, {} for none
    take(id, ammo, att) {
      if (!WEAPONS[id]) return; if (att && att !== true) this.found[id] = att;
      if (this.current !== id) this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.ammo[id] = ammo ? { mag: ammo.mag ?? WEAPONS[id].magSize, reserve: ammo.reserve ?? WEAPONS[id].reserve } : null;
      this.equip(id, true, true);
    },
    // 1 = primary, 2 = pistol (keeps the ammo of the weapon put away)
    selectSlot(slot) {
      const kit = this.slots; const id = slot === 'primary' ? kit?.primary : kit?.secondary;
      if (!id || id === this.current || !player.alive || ctx.grenades?.busy) return;
      this.ammo[this.current] = { mag: this.mag, reserve: this.reserve };
      this.equip(id, true, true);
    },
    // supply crate (game/supply.js): every weapon carried full, spare ammo at its maximum
    resupply() {
      const s = this.slots;
      for (const id of [s?.primary, s?.secondary]) if (id && id !== this.current && WEAPONS[id]) this.ammo[id] = { mag: perked(withAttach(WEAPONS[id], this.attOf(id))).magSize, reserve: WEAPONS[id].maxReserve };
      if (!this.reloading) this.mag = Math.max(this.mag, K.def.magSize);
      this.reserve = K.def.maxReserve;
    },
    // spare magazines for the weapon in hand (Infecté: one per kill)
    addMags(n) { this.reserve = Math.min(K.def.maxReserve, this.reserve + n * K.def.magSize); },
    // bring the weapon back up after a grenade throw (draw animation + sound)
    redraw() { drawT = 0; pos.reset(); rot.reset(); events.emit('weapon:equip', { id: this.current, name: this.name, switched: true }); },
    startReload() {
      if (this.reloading || this.knifing || this.mag >= K.def.magSize || this.reserve <= 0 || !player.alive) return;
      this.reloading = true; reloadT = 0; emptyReload = this.mag === 0 || boltT >= 0; this.emptyReload = emptyReload;
      if (K.def.shell) { shellSt = 'start'; shellT = 0; this._shellFrom = this.mag; boltT = -1; this.cycling = false; events.emit('weapon:reload', { empty: emptyReload, weapon: this.current, shell: true }); return; }
      boltT = -1; this.cycling = false;
      reloadDur = (emptyReload ? K.def.reloadEmpty : K.def.reloadTac) * (K.def.twin && !K.turned ? K.def.twin : 1); this._dropped = false;
      events.emit('weapon:reload', { empty: emptyReload, weapon: this.current });
    },
    canFire() {
      const ph = ctx.game?.phase;
      return player.alive && !player.frozen && !ctx.grenades?.busy && !ctx.strike?.blocksFire && !ctx.rcxd?.blocksFire && (ph === undefined || ph === 'live');
    },
    // quick knife (key `<`, side buttons of the mouse, R3): a blow with the other hand, the gun stays out. Interrupts a reload.
    get knifing() { return quickT >= 0 && quickT < QUICK.busy; },
    quickKnife() {
      quickKey = 0; quickT = 0; quickCd = QUICK.every; struck = false; player.protectedUntil = 0; clickT = 0;
      this.reloading = false; shellSt = null; this.reloadProgress = 0;
      events.emit('weapon:melee', { actor: player });
    },
    // knife: one swing per click. It lands during a short window, on the closest enemy in front, never through a wall.
    slash() {
      swingT = 0; swingSide = -swingSide; struck = false; player.protectedUntil = 0;
      events.emit('weapon:melee', { actor: player });
    },
    meleeTarget(reach, cone = MELEE.cone) {
      player.getEyePosition(_o); player.getForward(_d); let best = null, bd = reach;
      const horde = ctx.game?.zmode && ctx.game.zombie?.horde; // the zombies are not in ctx.actors
      for (const a of horde ? horde.nearest(player.position, reach + 1, 12) : [...ctx.actors, ...ctx.targets.against(player)]) {
        if (!a.alive || !(a.owner ? foes(player, a.owner) : foes(player, a))) continue;
        _v.copy(a.position); const top = a.position.y + (a.height || 1.8), dy = Math.max(a.position.y - _o.y, _o.y - top, 0); _v.y = Math.min(top - 0.25, Math.max(a.position.y + 0.3, _o.y)); // the part of the body at the height of the eyes
        const flat = Math.hypot(_v.x - _o.x, _v.z - _o.z), d = Math.max(0, Math.hypot(flat, dy) - 0.3); if (d > bd) continue;
        _end.subVectors(_v, _o).normalize(); const f = Math.hypot(_d.x, _d.z) || 1; if (flat > 0.6 && (_end.x * _d.x + _end.z * _d.z) / (f * (Math.hypot(_end.x, _end.z) || 1)) < cone) continue;
        if (!ctx.physics.lineOfSight(_o, _v)) continue;
        bd = d; best = a;
      }
      return best;
    },
    strike(wall = swingT >= 0.14) { // wall: late enough in the blow to hit what is behind
      const a = this.meleeTarget(MELEE.reach); player.getEyePosition(_o); player.getForward(_d);
      if (a) {
        struck = true; const pt = a.position.clone(); pt.y = Math.min(_o.y - 0.2, a.position.y + (a.height || 1.8) * 0.75);
        const dir = pt.clone().sub(_o).normalize(), killed = ctx.combat.applyDamage(a, MELEE.dmg, player, { fromPos: _o.clone(), pen: 1, weapon: 'knife' });
        wound(ctx, a, pt, dir); ctx.effects?.shake?.(0.25, 0.12); events.emit('knife:hit', { pos: pt, actor: a });
        events.emit('weapon:hit', { actor: a, headshot: false, killed, point: pt, weapon: 'knife' }); return;
      }
      if (!wall) return; // only if nobody turned up
      struck = true; ctx.beacons?.hit(_o, _d, MELEE.reach, player);
      const w = ctx.physics.raycast(_o, _d, MELEE.reach); if (!w) return;
      ctx.effects?.impact?.(w.point, w.normal, w.collider?.material || 'concrete'); events.emit('weapon:impact', { collider: w.collider, point: w.point, dmg: 60, by: player }); events.emit('knife:stick', { pos: w.point.clone() });
    },
    fire() {
      const def = K.def, sniper = !!def.bolt, pump = !!def.pump, heavy = sniper || pump, S = def.spread || LEGACY_SPREAD;
      this.mag--; this.shotIndex++;
      if (def.quiet) player.quietShotTime = ctx.time; else player.lastShotTime = ctx.time; // silencer: heard close by only (bots/bot.js)
      player.noFlash = !!def.noFlash; // not lit up by it at night (bots/lamps.js)
      this.bloom = Math.min(S.maxBloom ?? 0.045, this.bloom + (def.scope ? 0 : S.bloom ?? 0.006));
      camera.getWorldPosition(_o);
      const pellets = def.pellets || 1, hits = new Map();
      let firstEnd = null;
      for (let n = 0; n < pellets; n++) {
        player.getForward(_d);
        // cone of the crosshair, denser in the middle, whatever the direction of the shot
        { const a = Math.random() * 6.283, r = Math.tan(this.spread) * Math.random(); _v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(_q.setFromEuler(_e.set(player.pitch + player.recoilPitch, player.yaw + player.recoilYaw, 0, 'YXZ'))); _d.add(_v); }
        if (pellets > 1) { const a = Math.random() * 6.283, r = def.pelletCone * Math.sqrt(Math.random()); _v.set(Math.cos(a) * r, Math.sin(a) * r, 0).applyQuaternion(camera.quaternion); _d.add(_v); }
        _d.normalize();
        const wh = ctx.physics.raycast(_o, _d, 400), { hits: bodies, k: left } = pierce(ctx, def, _o, _d, wh ? wh.distance : 400), last = bodies.at(-1);
        for (const bh of bodies) {
          let h = hits.get(bh.actor); if (!h) hits.set(bh.actor, h = { dmg: 0, head: false, point: bh.point.clone(), part: bh.part, dir: _d.clone() });
          h.dmg += bulletDamage(def, bh) * (def.quiet ? quietDamage(bh.distance) : 1) * bh.k; h.head ||= !!bh.headshot;
        }
        if (!left) { if (n === 0) firstEnd = last.point.clone(); } // stayed in the last body
        else if (wh) {
          if (n < 4) ctx.effects?.impact?.(wh.point, wh.normal, wh.collider.material);
          events.emit('weapon:impact', { collider: wh.collider, point: wh.point, dmg: (sniper ? 90 : def.dmg * (pellets > 1 ? 0.5 : 1)) * left, by: player }); // breakables (world/breakables.js)
          if (n === 0) firstEnd = wh.point.clone();
        } else if (n === 0) firstEnd = _end.copy(_o).addScaledVector(_d, 300).clone();
        if (pellets > 1 && n > 0 && n < 4) { vmWorld(vm.muzzle, _mz); ctx.effects?.tracer?.(_mz, (left ? wh : last)?.point || _end.copy(_o).addScaledVector(_d, 60)); }
      }
      vmWorld(vm.muzzle, _mz);
      // seen through the scope the bullet leaves from the eye; rifle: every other round is a tracer
      if (this.scoped) _mz.copy(_o).addScaledVector(_d, 0.6).y -= 0.08;
      const tracer = sniper || pellets > 1 || this.shotIndex % 2 === 1;
      if (tracer && firstEnd) ctx.effects?.tracer?.(_mz, firstEnd);
      let also = false; // not the first body of this shot: counts as one hit for the accuracy
      for (const [actor, h] of hits) {
        const killed = ctx.combat.applyDamage(actor, h.dmg, player, { headshot: h.head, fromPos: _o.clone(), pen: def.pen, part: h.part, weapon: def.id });
        wound(ctx, actor, h.point, h.dir); if (sniper || h.dmg > 90) wound(ctx, actor, h.point, h.dir);
        events.emit('weapon:hit', { actor, headshot: h.head, killed, point: h.point, weapon: def.id, also }); also = true;
      }
      _d.copy(player.getForward(_d));
      const low = def.kick && ctx.input.crouch ? def.kick.crouch : 1, ru = (def.kick?.up ?? 1) * low, rs = (def.kick?.side ?? 1) * low;
      if (def.id === 'sniper') player.addRecoil(ru * (0.05 + Math.random() * 0.012), rs * (Math.random() - 0.5) * 0.014);
      else if (def.recoil) {
        const R = def.recoil, i = this.shotIndex, k = def.auto ? 1 : 1 + Math.min(this.bloom * 6, 0.5);
        const pitch = (R.pitch + (R.climb || 0) * Math.min(i, 10)) * k;
        const yaw = (i < 4 ? (Math.random() - 0.5) * R.yaw : Math.sin(i * 0.45) * R.yaw * 1.4 + (Math.random() - 0.5) * R.yaw * 0.6);
        player.addRecoil(ru * pitch * (1 - 0.25 * this.adsK), rs * yaw * (1 - 0.35 * this.adsK));
      } else {
        const i = this.shotIndex; const pitch = 0.011 + (i < 10 ? 0.004 : 0), yaw = (i < 12 ? 0.002 : Math.sin(i * 0.45) * 0.006) + (Math.random() - 0.5) * 0.003;
        player.addRecoil(ru * pitch * (1 - 0.25 * this.adsK), rs * yaw * (1 - 0.35 * this.adsK));
      }
      events.emit('weapon:fire', { origin: _o.clone(), dir: _d.clone(), weapon: def.id, sound: def.sound, quiet: !!def.quiet, att: def.att });
      // viewmodel kick: back + up, random roll/yaw (rifle: stronger on the first shots; sniper: one big shove)
      const f = heavy ? 2.4 * K.FEEL.kick : def.id === 'm50' ? 1.9 : def.cat === 'pistol' ? 1.4 : this.shotIndex < 3 ? 1.25 : 1;
      pos.impulse((Math.random() - 0.5) * 0.12, 0.18 * f, 0.95 * f);
      rot.impulse(1.6 * f + Math.random() * 0.4, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.6 * (sniper ? 0.4 : 1));
      chargerKick = 1; fireHeat = Math.min(1, fireHeat + (sniper ? 0.55 : 0.06));
      // muzzle flash: randomized star + side cones + light
      flashT = 0.045; flashF = 1; vm.flash.visible = !this.scoped && !def.noFlash; vm.flash.rotation.z = Math.random() * 6.28;
      const fs = 1.3 + Math.random() * 0.6; vm.flash.scale.set(fs, fs, 1 + Math.random() * 0.9);
      vm.star.visible = Math.random() > 0.15;
      if (!def.noFlash) ctx.effects?.muzzleFlash?.(_mz, _d, { player: true });
      ctx.effects?.shake?.(heavy ? 0.45 : 0.12, heavy ? 0.14 : 0.06);
      if (heavy) { boltT = pump ? -0.1 : -0.14; boltEjected = false; this.cycling = true; } // bolt / pump worked after the recoil settles
      else ejectCasing();
    },
    update(dt) {
      const inp = ctx.input, def = K.def, sniper = !!def.scope, S = def.spread || (def.id === 'sniper' ? SR8_SPREAD : LEGACY_SPREAD);
      if (ctx.game?.infiniteAmmo) this.reserve = def.maxReserve; // zombie mode: unlimited ammo (reloads still happen)
      syncProj();
      loadout.update();
      // 1 / 2 or the mouse wheel switch between the primary and the pistol
      if (switchTo && !this.knifing) { const sl = switchTo; switchTo = null; this.selectSlot(sl === 'toggle' ? (this.slots?.primary === this.current ? 'secondary' : 'primary') : sl); }
      // bolt / pump cycle
      if (boltT > -1 && this.cycling && !this.knifing) { // the bolt waits for the hand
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
      sprintK += ((player.sprinting && !this.reloading ? 1 : 0) - sprintK) * (1 - Math.exp(-dt * (player.sprinting ? 9 : 18 * (def.nimble || 1))));
      this.sprintK = sprintK;
      this.aiming = !!inp.aimDown && !def.melee && player.alive && !this.reloading && !this.knifing && drawT > 0.6 && sprintK < 0.5 && !this.cycling && !ctx.grenades?.busy;
      this.adsK += ((this.aiming ? 1 : 0) - this.adsK) * (1 - Math.exp(-dt * (K.FEEL.ads || (sniper ? 12 : 16))));
      if (this.adsK < 0.001) this.adsK = 0;
      scopeK = sniper ? smooth(0.55, 0.95, this.adsK) : 0;
      this.scoped = scopeK > 0.9; vm.aimed?.(this.adsK > 0.8); setLens(vm.aimed ? smooth(0.7, 0.95, this.adsK) : 0);
      scope.setK(scopeK);
      const hip = ctx.fovHip || FOV_HIP; // menu Réglages « Champ de vision »
      let fov = hip + (def.adsFov - hip) * (sniper ? Math.min(1, this.adsK / 0.6) : this.adsK);
      if (sniper) fov += ((def.scopeFov ?? SCOPE_FOV) - fov) * scopeK;
      fov += 4 * sprintK * (1 - this.adsK);
      if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
      this.sensScale = sniper ? (1 - 0.3 * Math.min(1, this.adsK / 0.6)) * (1 - scopeK) + 0.24 * scopeK : 1 - (1 - (def.adsSens ?? 0.7)) * this.adsK;
      this.sensScale *= 1 + ((ctx.adsSens ?? 1) - 1) * this.adsK; // menu Réglages « Sensibilité en visée »
      const air = player.onGround ? 0 : 1;
      if (sniper) this.spread = this.scoped ? (S.scoped + moving * S.scopedMove + air * S.scopedAir) * (inp.crouch ? 0.6 : 1) : (S.base + moving * S.move + air * S.air);
      else { const H = def.hip, h = 1 - this.adsK; // lasers help from the hip only
        this.spread = (S.base + this.bloom + (moving * S.move + air * S.air) * (H ? 1 - (1 - H.move) * h : 1)) * (H ? 1 - (1 - H.all) * h : 1) * (inp.crouch ? 0.6 : 1) * (1 - S.ads * this.adsK); }
      if (def.steady) this.spread *= 1 - (1 - def.steady) * (1 - this.adsK);
      if (!inp.fireDown && !burstLeft) this.shotIndex = 0;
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
          if (!this._dropped && emptyReload && this.reloadProgress >= 0.1 && !vm.noMag) { // empty: the old mag falls to the ground
            this._dropped = true; vm.magFresh.visible = false;
            _q.setFromRotationMatrix(camera.matrixWorld);
            ctx.effects?.dropMag?.(vm.mag, vmWorld(vm.mag, new THREE.Vector3()), _v.set(-0.4, -1.2, 0).applyQuaternion(_q).add(player.velocity));
          }
          if (def.bolt && emptyReload && !this._boltSfx && this.reloadProgress >= 0.62) { this._boltSfx = true; events.emit('weapon:bolt'); }
          if (def.bolt && emptyReload && !this._boltEj && this.reloadProgress >= 0.62 + 0.33 * 0.42) { this._boltEj = true; ejectCasing(); }
          if (reloadT >= reloadDur) {
            const n = Math.min(def.magSize - this.mag, this.reserve); this.mag += n; this.reserve -= n; this.reloading = false; this.reloadProgress = 0; if (def.twin) K.turned = !K.turned; // the other magazine is now at hand, or both are used
            this._boltSfx = this._boltEj = false;
          }
        }
      } else this._boltSfx = this._boltEj = false;
      // fire (rifle: hold; sniper: one shot per click, after the bolt is closed)
      cooldown -= dt;
      // a click made a moment before the weapon is ready (pistol cadence, bolt, end of sprint) is kept, not lost
      clickT = inp.firePressed ? 0.16 : clickT - dt;
      quickCd -= dt; quickKey -= dt;
      if (quickT >= 0) {
        quickT += dt; if (!struck && quickT >= QUICK.hitAt && player.alive) { if (quickT - dt <= QUICK.hitEnd) this.strike(quickT >= QUICK.wall); else struck = true; }
        if (quickT > QUICK.end || !player.alive) quickT = -1;
      }
      if (quickKey > 0 && !def.melee && quickCd <= 0 && quickT < 0 && this.canFire()) this.quickKnife();
      const trigger = (def.auto && inp.fireDown) || clickT > 0 || burstLeft > 0; // a burst goes to its end by itself
      if (def.melee) {
        if (swingT >= 0) { swingT += dt; if (!struck && swingT >= MELEE.hitAt && swingT <= MELEE.hitEnd && player.alive) this.strike(); if (swingT > MELEE.swing) swingT = -1; }
        if ((trigger || inp.fireDown || quickKey > 0) && cooldown <= 0 && drawT > 0.5 && this.canFire()) { clickT = quickKey = 0; cooldown = def.interval; this.slash(); }
      } else if (trigger && cooldown <= 0 && (!this.reloading || shellSt === 'end') && !this.cycling && !this.knifing && drawT > 0.6 && sprintK < 0.3 && this.canFire()) {
        clickT = 0;
        if (shellSt) { this.reloading = false; shellSt = null; this.reloadProgress = 0; }
        if (this.mag > 0) { const late = def.auto ? Math.max(cooldown, -dt) : 0; if (def.burst && !burstLeft) { burstLeft = def.burst.shots; this.shotIndex = 0; } this.fire(); if (burstLeft && (--burstLeft === 0 || !this.mag)) { burstLeft = 0; cooldown = def.burst.pause + late; } else cooldown = def.interval + late; } // the remainder is kept: same rate of fire at any frame rate
        else if (!this._dry) { this._dry = true; cooldown = 0.25; dryT = 1; events.emit('weapon:dryfire'); this.startReload(); }
      }
      else if (burstLeft && cooldown <= 0) { burstLeft = 0; cooldown = def.burst.pause; } // cut short (sprint, reload, knife...)
      if (!inp.fireDown) this._dry = false;
      this.animate(dt, inp);
    },
    animate(dt, inp) {
      if (dt <= 0) return;
      const { BASE, BROT, ADS, PALM, MAG_REST, def, FEEL: feel } = K;
      flashT -= dt; flashF--; if (flashT <= 0 && flashF < 0) vm.flash.visible = false; // always shown >= 1 rendered frame
      drawT = Math.min(1, drawT + dt / feel.draw);
      // muzzle smoke after sustained fire
      fireHeat = Math.max(0, fireHeat - dt * (inp.fireDown ? 0.05 : 0.22));
      smokeT -= dt;
      if (fireHeat > 0.25 && !inp.fireDown && smokeT <= 0 && !this.scoped) { smokeT = 0.07; vmWorld(vm.muzzle, _mz); ctx.effects?.smoke?.(_mz, { alpha: 0.12 * fireHeat }); }
      // look sway (lag behind the camera)
      const mx = THREE.MathUtils.clamp(inp.mouseDX, -60, 60), my = THREE.MathUtils.clamp(inp.mouseDY, -60, 60);
      sway.t.set(-mx * 0.00045 * feel.sway, my * 0.00045 * feel.sway, 0); sway.update(dt);
      // movement bob: figure-8 synced with player.headBob, amplitude eases with speed
      const speed = player.alive && player.onGround ? Math.min(1, player.moveSpeed / 5.6) : 0;
      bobAmp += (speed * feel.bob - bobAmp) * Math.min(1, dt * 6); bobT = player.headBob;
      breathe += dt;
      // land dip
      if (!wasGround && player.onGround) land.impulse(0, Math.max(-1.6, Math.min(-0.3, lastVy * 0.12)), 0);
      wasGround = player.onGround; lastVy = player.velocity.y; land.update(dt);
      // strafe tilt (lateral speed in view space)
      const sy = Math.sin(player.yaw), cy = Math.cos(player.yaw);
      const lateral = player.velocity.x * cy - player.velocity.z * sy;
      const crouch = inp.crouch ? 1 : 0;
      const L = vm.dress?.legs; legs += ((L && crouch ? 1 : 0) - legs) * (1 - Math.exp(-dt * 9)); if (L) L.rotation.x = -1.35 * legs;
      laser.update(!!def.hip && player.alive && !this.reloading && !this.knifing && !ctx.paused, (1 - this.adsK * 1.4) * (1 - sprintK * 2) * smooth(0.6, 1, drawT));
      // recoil springs
      pos.update(dt); rot.update(dt);
      chargerKick = Math.max(0, chargerKick - dt * 22); dryT = Math.max(0, dryT - dt * 6);
      // reload pose / bolt pose
      if (this.reloading) pose.empty = emptyReload;
      let r = null;
      if (this.reloading && shellSt) { const sh = def.shell; r = shellPose(shellSt, Math.min(1, shellT / (shellSt === 'start' ? sh.start : shellSt === 'end' ? sh.end : sh.per)), spose); r.bolt = -1; r.charger = 0; r.magOut = false; r.fresh = 0; }
      else if (this.reloading) r = reloadPose(this.reloadProgress, pose, def, K);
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
        BROT.z + rot.x.z * 0.02 + sway.x.x * 3.2 - lateral * 0.012 * feel.tilt + Math.sin(bobT * 0.5) * 0.012 * bobAmp + (r ? r.rz : 0) + (bp ? bp.grz : 0) + draw * 0.35 + crouch * 0.06);
      if (sprintK > 0.001) { // sprint: gun lowered across the chest, swinging with the stride
        const s = smooth(0, 1, sprintK), sw = Math.sin(bobT) * s;
        root.position.x += -0.035 * s + sw * 0.022; root.position.y += -0.055 * s - Math.abs(Math.cos(bobT)) * 0.014 * s; root.position.z += 0.05 * s;
        root.rotation.x += -0.22 * s; root.rotation.y += 0.62 * s + sw * 0.05; root.rotation.z += 0.2 * s + sw * 0.04;
      }
      if (def.melee && swingT >= 0) { // the blow: arm drawn back to one side, across the view, back to guard
        const u = swingT / MELEE.swing, back = smooth(0, 0.14, u) * (1 - smooth(0.14, 0.34, u)), cut = smooth(0.12, 0.42, u), home = 1 - smooth(0.55, 1, u), s = swingSide, c = cut * home, reach = Math.sin(Math.min(1, u / 0.6) * Math.PI);
        root.position.x += (s > 0 ? -0.34 * c + 0.07 * back : 0.05 * c - 0.2 * back); root.position.y += 0.07 * back + 0.03 * reach - 0.05 * c; root.position.z -= 0.17 * reach;
        root.rotation.x += -0.55 * c + 0.3 * back; root.rotation.y += s * (0.95 * c - 0.4 * back); root.rotation.z += s * (1.15 * c - 0.35 * back);
      }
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
        if (vm.boltTail) vm.boltTail.position.z = vm.bolt.position.z;
      }
      // left hand + magazines
      if (r) {
        pouchTurn(r.pouch, _q); // the hand (and the magazine in it) turns towards the belt
        vm.leftHand.quaternion.copy(_q); vm.leftHand.position.copy(PALM).applyQuaternion(_q).negate().add(PALM).add(_v.set(r.hx, r.hy, r.hz));
        if (vm.noMag) { // shotgun: the shell rides the hand
          vm.mag.visible = !!r.shell;
          if (r.shell) { vm.mag.position.set(PALM.x + r.hx + 0.004, PALM.y + r.hy + 0.012, PALM.z + r.hz - 0.01); vm.mag.rotation.set(-1.2, 0, 0); }
          vm.magFresh.visible = false;
        } else {
          // a magazine in hand follows the palm (offset from where it is grabbed) and turns with the wrist
          const inHand = (g, on) => {
            g.visible = on; if (!on) return;
            _v.copy(MAG_REST).sub(PALM).sub(K.MH).applyQuaternion(_q).add(PALM).add(_o.set(r.hx, r.hy, r.hz));
            g.position.copy(_v); g.quaternion.copy(_q).multiply(_q2.setFromEuler(K.MAG_ROT));
          };
          vm.mag.visible = r.mag !== 'gone';
          if (r.mag === 'hand') inHand(vm.mag, true); else { vm.mag.position.copy(MAG_REST); vm.mag.rotation.copy(K.MAG_ROT); }
          inHand(vm.magFresh, r.fresh === 1);
        }
      } else {
        vm.leftHand.position.set(0, 0, 0.085 * pumpBack); vm.leftHand.rotation.set(0, 0, 0);
        vm.mag.visible = !vm.noMag; vm.magFresh.visible = false; vm.mag.position.copy(MAG_REST); vm.mag.rotation.copy(K.MAG_ROT);
      }
      if (this.adsK > 0) { // blend toward the sight picture, keep a little of the motion
        // x/y offsets and rotations fade out completely so the sight stays on the view axis in every stance
        // (crouch shift/cant, bob, sway); only the recoil push along z is kept.
        const k = this.adsK, m = 1 - k, mz = 1 - 0.6 * k;
        root.position.x = ADS.x + (root.position.x - BASE.x) * m + (BASE.x - ADS.x) * (1 - k);
        root.position.y = ADS.y + (root.position.y - BASE.y) * m + (BASE.y - ADS.y) * (1 - k);
        root.position.z = ADS.z + (root.position.z - BASE.z) * mz + (BASE.z - ADS.z) * (1 - k);
        root.rotation.x = (root.rotation.x - BROT.x) * m + BROT.x * (1 - k) + K.ADSR * k;
        root.rotation.y = (root.rotation.y - BROT.y) * m + BROT.y * (1 - k);
        root.rotation.z = (root.rotation.z - BROT.z) * m + BROT.z * (1 - k);
        if (vm.floats) { // red dot / holographic: the housing drifts a little, its reticle stays on the target (reticle.js)
          const lim = v => 0.0026 * Math.tanh(v / 0.0026);
          root.position.x += k * lim(sway.x.x * 0.3 + Math.sin(bobT) * 0.0012 * bobAmp + Math.sin(breathe * 0.8) * 0.0003);
          root.position.y += k * lim(-sway.x.y * 0.3 - Math.abs(Math.cos(bobT)) * 0.001 * bobAmp + Math.sin(breathe * 1.6) * 0.0004 + pos.x.y * 0.004);
        }
      }
      if (quickT >= 0) gunAside(quickT, root);
      // arms: shoulders with the camera, hands on the weapon where the reload / bolt / pump puts them
      if (arms.ready()) {
        if (!vm.armed) { vm.armed = true; hideKitHands(vm); }
        ast.h.set(r ? r.hx : 0, r ? r.hy : 0, r ? r.hz : 0); ast.mag = r ? r.onMag : 0; ast.pouch = r ? r.pouch : 0; ast.pump = 0.085 * pumpBack;
        const b = bp && def.bolt ? bp : null; ast.reach = b ? b.reach : 0; ast.lift = b ? b.lift : 0; ast.back = b ? b.back : 0;
        ast.knob = K.knobAt; ast.axis = K.BOLT_REST;
        arms.pose(K.holds, root, vm.rifle, ast);
      }
      blade.hide(); if (quickT >= 0 && player.alive && scopeK < 0.97) blade.pose(quickT, arms, K.holds, root, vm.rifle, !!vm.armed);
      // scope: recoil nudges the overlay; the gun is hidden behind the full-screen scope
      if (scopeK > 0) scope.setKick(pos.x.x * 6, -pos.x.y * 18 - rot.x.x * 3);
      root.visible = player.alive && scopeK < 0.97 && !ctx.grenades?.busy; arms.group.visible = root.visible && !!vm.armed;
    },
  };
  // weapon slots (1 primary, 2 pistol, wheel toggles); applied in update().
  const slotKeys = () => ctx.input.locked && !ctx.paused && player.alive;
  addEventListener('keydown', e => {
    if (e.repeat || !slotKeys()) return;
    if (e.code === 'Digit1' || e.code === 'Numpad1') switchTo = 'primary';
    else if (e.code === 'Digit2' || e.code === 'Numpad2') switchTo = 'secondary';
  });
  // quick knife. `<` is left of W on AZERTY; some browsers on Mac swap its code with the key above Tab, free too
  addEventListener('keydown', e => { if (!e.repeat && slotKeys() && (e.code === 'IntlBackslash' || e.code === 'Backquote')) quickKey = 0.16; });
  for (const type of ['mousedown', 'mouseup']) addEventListener(type, e => {
    if ((e.button !== 3 && e.button !== 4) || !ctx.input.locked) return;
    e.preventDefault(); if (type === 'mousedown' && slotKeys()) quickKey = 0.16; // no « previous page »
  });
  addEventListener('wheel', e => { if (slotKeys() && Math.abs(e.deltaY) > 0) switchTo = 'toggle'; }, { passive: true });
  const loadout = createLoadout(ctx, WEAPONS, w, () => {
    const c = loadout.current; kitFor(c.primary); kitFor(c.secondary); // built now, not at the respawn
    if (!loadout.on || !ctx.game?.started || ctx.game.phase !== 'freeze' || !player.alive) return; // next round / respawn
    const was = w.carried, wore = String(perksOf(loadout.active)); loadout.begin(); const other = wore !== String(perksOf(loadout.active)); // perks change the numbers of the weapons
    w.found = {}; w.carried = { primary: c.primary, secondary: c.secondary }; const had = w.mine; w.mine = mineOf(c); ctx.grenades?.restock(player);
    const fresh = other || c.primary !== was.primary || JSON.stringify(had?.attach) !== JSON.stringify(c.attach);
    const fresh2 = other || c.secondary !== was.secondary || JSON.stringify(had?.attach2) !== JSON.stringify(c.attach2);
    if (fresh) w.ammo[c.primary] = null; if (fresh2) w.ammo[c.secondary] = null;
    if (fresh || w.current !== c.primary) w.equip(c.primary, true);
  });
  for (const id of [loadout.primary, loadout.current.secondary, 'p9', 'g45']) kitFor(id); // drawn from the first round: prepared behind the loading screen
  w.equip(loadout.primary);
  events.on('player:died', () => scope.setK(0));
  return w;
}
