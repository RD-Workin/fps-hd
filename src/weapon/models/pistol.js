// Procedural first-person pistols for the competitive mode (see docs/decisions/weapon.md, "Arsenal"). Same conventions as
// viewmodel.js: barrel along -Z, grip at (0,-0.1,0.1) tilted -0.32 so addRightHand() fits, merged per material.
// The slide is a separate group returned as `charger` (recoils on each shot, locks back on an empty magazine, racked on reload).
// Variants: 'p9' (P9 Vesna, compact 9 mm, polymer), 'g45' (G45 Garde, full-size .45, OD frame, threaded barrel),
// 'm50' (M50 Magnum, heavy gas-operated .50 with a ribbed barrel and exposed hammer).
import * as THREE from 'three';
import { Builder, getMaterials, makeMuzzle, addRightHand } from '../viewmodel.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const VARIANTS = {
  p9: { L: 0.182, h: 0.033, w: 0.026, bore: -0.022, frame: 'polymer', slide: 'blued', grip: 0.106, capacity: 'double', serr: 7 },
  g45: { L: 0.204, h: 0.035, w: 0.028, bore: -0.021, frame: 'olive', slide: 'blued', grip: 0.112, capacity: 'single', serr: 9, thread: true },
  m50: { L: 0.262, h: 0.043, w: 0.032, bore: -0.017, frame: 'alloy', slide: 'alloy', grip: 0.118, capacity: 'single', serr: 10, magnum: true },
};

// left hand cupping the right hand (two-handed isosceles grip), built in grip space
export function addLeftHandPistol(b, M) {
  b.base.compose(_p.set(0, -0.1, 0.1), _q.setFromEuler(_e.set(-0.32, 0, 0)), _s);
  b.box(M.glove, 0.026, 0.085, 0.062, -0.035, -0.012, 0.004, 0, 0, -0.08, 0.012);      // palm on the left panel
  b.box(M.gloveDark, 0.007, 0.06, 0.046, -0.05, -0.012, 0.004, 0, 0, -0.08, 0.004);   // knuckle armour
  for (let i = 0; i < 4; i++) { // fingers over the right hand's fingers, in front of the grip
    const y = -0.006 - i * 0.02, r = 0.0096 - (i === 3 ? 0.0012 : 0);
    b.limb(M.glove, [-0.034, y, -0.02], [-0.02, y - 0.002, -0.052], r);
    b.limb(M.glove, [-0.02, y - 0.002, -0.052], [0.016, y - 0.004, -0.054], r * 0.95);
    b.limb(M.glove, [0.016, y - 0.004, -0.054], [0.038, y - 0.006, -0.036], r * 0.9);
  }
  // thumb forward along the frame, under the slide
  b.limb(M.glove, [-0.03, 0.03, 0.012], [-0.03, 0.05, -0.026], 0.011);
  b.limb(M.glove, [-0.03, 0.05, -0.026], [-0.026, 0.062, -0.058], 0.0098);
  b.base.identity();
  b.limb(M.glove, [-0.045, -0.135, 0.12], [-0.068, -0.17, 0.19], 0.025, 0.029);
  b.limb(M.sleeve, [-0.072, -0.178, 0.205], [-0.2, -0.34, 0.5], 0.035, 0.05);
  b.cyl(M.sleeve, 0.04, 0.04, 0.035, -0.074, -0.182, 0.21, 'z', 16, false, 0.55, 0.4, 0);
}

export function buildPistol(variant = 'p9') {
  const V = VARIANTS[variant] || VARIANTS.p9, M = getMaterials();
  const F = M[V.frame], S = M[V.slide];
  const b = new Builder();
  const gun = new THREE.Group(); gun.name = variant;
  const zr = 0.122, zf = zr - V.L;                  // slide rear / front
  const ys = -0.036 + V.h / 2;                       // slide centre height (bottom at -0.036)

  // ===== frame =====
  b.box(F, V.w - 0.002, 0.022, V.L - 0.03, 0, -0.047, (zr + zf) / 2 + 0.012, 0, 0, 0, 0.004);   // dust cover / frame rails
  b.box(F, V.w, 0.012, 0.04, 0, -0.044, zr - 0.012, 0, 0, 0, 0.004);                             // frame tang
  b.box(F, V.w - 0.004, 0.014, 0.03, 0, -0.054, zr + 0.002, -0.4, 0, 0, 0.006);                   // beavertail
  // accessory rail under the dust cover
  b.box(F, V.w - 0.006, 0.01, 0.05, 0, -0.061, zf + 0.04, 0, 0, 0, 0.002);
  for (let i = 0; i < 3; i++) b.box(M.dark, V.w - 0.004, 0.003, 0.006, 0, -0.066, zf + 0.025 + i * 0.013);
  // trigger guard (squared front) + trigger
  b.box(F, 0.013, 0.009, 0.072, 0, -0.087, 0.027, 0, 0, 0, 0.003);
  b.box(F, 0.013, 0.038, 0.01, 0, -0.068, -0.008, 0.18, 0, 0, 0.003);
  b.box(M.steel, 0.006, 0.024, 0.006, 0, -0.07, 0.038, 0.3, 0, 0, 0.0015);
  b.box(M.steel, 0.003, 0.012, 0.004, 0, -0.068, 0.037, 0.3, 0, 0, 0.0008);                     // trigger safety blade
  // grip (stippled panels + backstrap) at the rifle grip pose so the right hand fits
  b.base.compose(_p.set(0, -0.1, 0.1), _q.setFromEuler(_e.set(-0.32, 0, 0)), _s);
  b.box(F, 0.031, V.grip, 0.05, 0, -0.004, 0.0, 0, 0, 0, 0.01);
  b.box(M.polymer, 0.0335, V.grip - 0.03, 0.036, 0, -0.008, 0.002, 0, 0, 0, 0.008);              // stipple panels
  if (V.magnum) { for (let i = 0; i < 3; i++) b.box(M.polymer, 0.033, 0.012, 0.012, 0, 0.012 - i * 0.026, -0.027, 0, 0, 0, 0.005); } // finger grooves
  else b.box(F, 0.026, V.grip - 0.02, 0.008, 0, -0.008, 0.026, 0, 0, 0, 0.003);                  // backstrap insert
  b.box(F, 0.032, 0.008, 0.052, 0, -V.grip / 2 - 0.004, 0.0, 0, 0, 0, 0.003);                     // magwell flare
  b.base.identity();
  // controls (left side): slide stop, magazine release, takedown lever
  b.box(M.steel, 0.003, 0.006, 0.03, -V.w / 2 - 0.001, -0.046, 0.022, 0, 0, 0, 0.0012);
  b.cyl(M.steel, 0.004, 0.004, 0.004, -V.w / 2 - 0.001, -0.046, 0.003, 'x', 10);
  b.box(M.polymer, 0.003, 0.009, 0.008, -0.0165, -0.066, 0.064, 0, 0, 0, 0.0015);
  b.box(M.steel, 0.003, 0.004, 0.012, -V.w / 2 - 0.0005, -0.054, -0.005, 0, 0, 0, 0.001);
  b.cyl(M.steel, 0.002, 0.002, V.w + 0.002, 0, -0.054, 0.072, 'x', 8);                              // pins
  b.cyl(M.steel, 0.002, 0.002, V.w + 0.002, 0, -0.05, 0.004, 'x', 8);
  if (V.magnum) { // exposed hammer + ambi safety
    b.box(M.steel, 0.01, 0.018, 0.01, 0, -0.03, zr + 0.006, -0.5, 0, 0, 0.002);
    b.box(M.steel, 0.016, 0.004, 0.008, 0, -0.022, zr + 0.011, -0.5, 0, 0, 0.0015);
    for (const s of [-1, 1]) b.box(M.steel, 0.004, 0.006, 0.016, s * (V.w / 2 + 0.002), -0.028, zr - 0.012, 0, 0, 0, 0.0015);
  }
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  // ===== slide (moves) =====
  const slide = new THREE.Group(); slide.name = 'slide';
  b.box(S, V.w, V.h, V.L, 0, ys, (zr + zf) / 2, 0, 0, 0, 0.004);
  b.box(S, V.w - 0.008, 0.006, V.L - 0.02, 0, ys + V.h / 2, (zr + zf) / 2, 0, 0, 0, 0.003);       // top flat
  // serrations: rear + front, both sides
  for (let i = 0; i < V.serr; i++) for (const s of [-1, 1]) {
    b.box(M.dark, 0.0015, V.h * 0.62, 0.0018, s * V.w / 2, ys + 0.002, zr - 0.008 - i * 0.0036, 0, 0, 0);
    if (i < 5) b.box(M.dark, 0.0015, V.h * 0.5, 0.0018, s * V.w / 2, ys + 0.003, zf + 0.012 + i * 0.0036, 0, 0, 0);
  }
  // ejection port (right) with the barrel hood showing through
  b.box(M.dark, 0.002, V.h * 0.5, 0.038, V.w / 2, ys + 0.004, zr - 0.07);
  b.box(M.steel, 0.012, 0.01, 0.036, V.w / 2 - 0.006, ys + 0.007, zr - 0.07, 0, 0, 0, 0.002);
  b.box(M.brass, 0.006, 0.006, 0.01, V.w / 2 - 0.003, ys + 0.0, zr - 0.06);                           // round in the chamber
  // sights: rear notch + front blade, 3 dots (glow)
  const sy = ys + V.h / 2 + 0.003;
  b.box(M.dark, 0.024, 0.004, 0.01, 0, sy - 0.001, zr - 0.012, 0, 0, 0, 0.0012);                     // rear sight base
  for (const s of [-1, 1]) b.box(M.dark, 0.0085, 0.006, 0.01, s * 0.0078, sy + 0.004, zr - 0.012, 0, 0, 0, 0.001); // notch posts
  b.box(M.dark, 0.0042, 0.007, 0.008, 0, sy + 0.0015, zf + 0.012, 0, 0, 0, 0.001);
  for (const x of [-0.0072, 0.0072]) b.sphere(M.sightDot, 0.0014, x, sy + 0.003, zr - 0.0175, 1, 1, 0.4);
  b.sphere(M.sightDot, 0.0014, 0, sy + 0.0035, zf + 0.0078, 1, 1, 0.4);
  if (V.magnum) { // vented top rib along the slide + ported nose
    b.box(S, 0.012, 0.007, V.L - 0.05, 0, ys + V.h / 2 + 0.003, (zr + zf) / 2 - 0.005, 0, 0, 0, 0.002);
    for (let i = 0; i < 8; i++) b.box(M.dark, 0.0122, 0.003, 0.006, 0, ys + V.h / 2 + 0.002, zf + 0.04 + i * 0.022);
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) b.box(M.dark, 0.002, 0.008, 0.012, s * V.w / 2, ys - 0.004, zf + 0.012 + i * 0.018);
  } else {
    b.box(M.dark, 0.002, 0.004, V.L * 0.42, V.w / 2, ys - V.h / 2 + 0.006, zf + V.L * 0.3);           // lower slide flat line
    b.box(M.dark, 0.002, 0.004, V.L * 0.42, -V.w / 2, ys - V.h / 2 + 0.006, zf + V.L * 0.3);
  }
  // muzzle end: barrel crown + recoil spring plug
  b.cyl(M.steel, 0.0068, 0.0068, 0.008, 0, V.bore, zf - 0.002, 'z', 18);
  b.cyl(M.dark, 0.0042, 0.0042, 0.004, 0, V.bore, zf - 0.006, 'z', 12);
  if (V.thread) { b.cyl(M.steel, 0.0072, 0.0072, 0.014, 0, V.bore, zf - 0.009, 'z', 18); for (let i = 0; i < 5; i++) b.cyl(M.dark, 0.0074, 0.0074, 0.0008, 0, V.bore, zf - 0.004 - i * 0.0025, 'z', 18); }
  b.build(slide);
  gun.add(slide);
  // recoil spring guide (frame side, does not move)
  b.cyl(M.steel, 0.004, 0.004, 0.012, 0, V.bore - 0.017, zf + 0.003, 'z', 12);
  const guide = new THREE.Group(); b.build(guide); gun.add(guide);

  // ===== magazine (inside the grip, baseplate showing; pivot at the top of the grip) =====
  const mag = new THREE.Group(); mag.name = 'mag';
  const mw = V.capacity === 'double' ? 0.022 : 0.019, ml = V.grip + 0.012;
  b.box(M.steel, mw, ml, 0.032, 0, -ml / 2, 0, 0, 0, 0, 0.003);
  b.box(M.polymer, 0.03, 0.011, 0.046, 0, -ml - 0.003, 0.003, 0, 0, 0, 0.004);                        // baseplate
  for (let i = 0; i < 3; i++) b.cyl(M.dark, 0.0018, 0.0018, mw + 0.001, 0, -0.02 - i * 0.018, 0.008, 'x', 8); // witness holes
  b.cyl(M.brass, 0.0045, 0.0045, 0.018, 0, -0.004, 0.004, 'z', 12);
  b.cyl(M.steel, 0.0035, 0.002, 0.007, 0, -0.004, -0.008, 'z', 10);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.048, 0.082); mag.rotation.x = -0.32;

  // ===== left hand (moves for the reload) =====
  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHandPistol(b, M);
  b.build(leftHand, { receiveShadow: true });
  gun.add(leftHand);

  const { muzzle, flash, star } = makeMuzzle(gun, V.bore, zf - (V.thread ? 0.018 : 0.006), V.magnum ? 0.95 : 0.65);
  const eject = new THREE.Object3D(); eject.position.set(V.w / 2 + 0.002, ys + 0.004, zr - 0.07); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger: slide, leftHand, muzzle, flash, star, eject, materials: M, sightY: sy + 0.005 };
}
