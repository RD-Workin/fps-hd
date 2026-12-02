// Procedural first-person submachine guns (competitive mode). Conventions: see viewmodel.js (barrel -Z, grip at (0,-0.1,0.1)).
// 'frelon' — Frelon 9 mm machine pistol: stamped steel box receiver, magazine through the pistol grip, top cocking knob,
//            collapsing wire stock, front hand strap.
// 'vega'   — Vega .45: polymer receiver, straight 25-round magazine ahead of the guard, left-side cocking tube,
//            side-folding skeleton stock, open reflex sight.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, makeMuzzle, addRightHand, addLeftHand } from '../viewmodel.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const gripSpace = b => b.base.compose(_p.set(0, -0.1, 0.1), _q.setFromEuler(_e.set(-0.32, 0, 0)), _s);

export function buildFrelon() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'frelon';
  // ===== stamped receiver (upper + lower), welds and rivets =====
  b.box(M.blued, 0.05, 0.05, 0.31, 0, 0.0, -0.04, 0, 0, 0, 0.004);                 // upper
  b.box(M.blued, 0.048, 0.03, 0.27, 0, -0.038, -0.03, 0, 0, 0, 0.003);            // lower
  b.box(M.dark, 0.051, 0.002, 0.3, 0, -0.024, -0.04);                               // seam
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.cyl(M.steel, 0.0022, 0.0022, 0.002, s * 0.0255, -0.012, 0.09 - i * 0.08, 'x', 8);
  b.box(M.dark, 0.006, 0.002, 0.16, 0, 0.0255, -0.06);                              // cocking slot (top)
  b.box(M.dark, 0.002, 0.018, 0.045, 0.0255, 0.004, -0.03);                         // ejection port (right)
  // sights: rear aperture ears + front post ears
  for (const s of [-1, 1]) { b.box(M.blued, 0.004, 0.022, 0.012, s * 0.012, 0.035, 0.09, 0, 0, 0, 0.0015); b.box(M.blued, 0.004, 0.02, 0.01, s * 0.01, 0.034, -0.18, 0, 0, 0, 0.0015); }
  b.box(M.blued, 0.02, 0.012, 0.008, 0, 0.034, 0.09, 0, 0, 0, 0.0015);
  b.box(M.dark, 0.005, 0.006, 0.009, 0, 0.04, 0.09);                                 // aperture
  b.box(M.blued, 0.003, 0.014, 0.005, 0, 0.037, -0.18);                              // front post
  // barrel stub with thread + nut
  b.cyl(M.steel, 0.012, 0.012, 0.012, 0, 0.0, -0.2, 'z', 18);
  b.cyl(M.steel, 0.0085, 0.0085, 0.07, 0, 0.0, -0.23, 'z', 18);
  for (let i = 0; i < 9; i++) b.cyl(M.dark, 0.0088, 0.0088, 0.001, 0, 0.0, -0.236 - i * 0.004, 'z', 18);
  b.cyl(M.dark, 0.0045, 0.0045, 0.003, 0, 0.0, -0.266, 'z', 12);
  // front hand strap (webbing) under the muzzle end
  b.box(M.gloveDark, 0.03, 0.004, 0.05, 0, -0.058, -0.16, 0.35, 0, 0, 0.001);
  // trigger guard (stamped) + trigger + selector + safety
  b.box(M.blued, 0.014, 0.005, 0.09, 0, -0.088, 0.035, 0, 0, 0, 0.002);
  b.box(M.blued, 0.014, 0.038, 0.006, 0, -0.07, -0.008, 0.25, 0, 0, 0.002);
  b.box(M.steel, 0.005, 0.024, 0.006, 0, -0.066, 0.036, 0.35, 0, 0, 0.0015);
  b.box(M.steel, 0.004, 0.008, 0.02, -0.026, -0.04, 0.03, 0, 0, 0, 0.0015);
  b.cyl(M.steel, 0.005, 0.005, 0.004, -0.026, -0.04, 0.042, 'x', 10);
  // grip = magwell (polymer panels over steel)
  gripSpace(b);
  b.box(M.blued, 0.032, 0.11, 0.046, 0, -0.004, 0.0, 0, 0, 0, 0.008);
  b.box(M.polymer, 0.035, 0.085, 0.03, 0, -0.006, 0.006, 0, 0, 0, 0.006);
  b.base.identity();
  // collapsing wire stock (retracted rods + butt plate)
  for (const s of [-1, 1]) b.cyl(M.steel, 0.0045, 0.0045, 0.21, s * 0.02, -0.01, 0.22, 'z', 10);
  b.box(M.steel, 0.048, 0.016, 0.012, 0, -0.01, 0.325, 0, 0, 0, 0.003);
  b.box(M.polymer, 0.05, 0.085, 0.016, 0, -0.035, 0.335, 0, 0, 0, 0.006);
  b.box(M.blued, 0.052, 0.054, 0.012, 0, -0.012, 0.115, 0, 0, 0, 0.003);           // rear end cap
  b.cyl(M.steel, 0.006, 0.006, 0.01, 0.028, -0.02, 0.06, 'x', 10);                  // sling loop
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  // ===== cocking knob (reciprocates with the bolt) =====
  const charger = new THREE.Group(); charger.name = 'charger';
  b.cyl(M.steel, 0.004, 0.004, 0.012, 0, 0.03, 0, 'y', 10);
  b.sphere(M.polymer, 0.009, 0, 0.04, 0, 1, 0.8, 1);
  b.build(charger); gun.add(charger); charger.position.z = -0.12;

  // ===== magazine (through the grip, 30 rounds) =====
  const mag = new THREE.Group(); mag.name = 'mag';
  b.box(M.steel, 0.022, 0.21, 0.034, 0, -0.105, 0, 0, 0, 0, 0.003);
  b.box(M.dark, 0.0225, 0.12, 0.004, 0, -0.1, 0.01);                                 // ribs
  b.box(M.polymer, 0.028, 0.012, 0.042, 0, -0.214, 0.003, 0, 0, 0, 0.004);
  b.cyl(M.brass, 0.0045, 0.0045, 0.018, 0, -0.003, 0.004, 'z', 12);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.048, 0.082); mag.rotation.x = -0.32;

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.15, -0.014);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.0, -0.27, 0.75);
  const eject = new THREE.Object3D(); eject.position.set(0.027, 0.004, -0.03); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.042 };
}

// compact open reflex sight (window frame + glass + dot), centred on x=0, glass centre at (y, z)
export function addReflex(b, M, y, z, mat = M.polymer) {
  b.box(mat, 0.034, 0.012, 0.05, 0, y - 0.022, z, 0, 0, 0, 0.003);                  // base
  b.box(M.steel, 0.04, 0.007, 0.014, 0, y - 0.026, z + 0.012, 0, 0, 0, 0.0015);       // rail clamp
  b.box(mat, 0.032, 0.006, 0.01, 0, y + 0.019, z - 0.012, 0, 0, 0, 0.002);            // hood top
  for (const s of [-1, 1]) b.box(mat, 0.005, 0.042, 0.01, s * 0.0155, y - 0.002, z - 0.012, 0, 0, 0, 0.002);
  b.box(mat, 0.012, 0.01, 0.012, 0.022, y - 0.014, z + 0.006, 0, 0, 0, 0.002);        // battery cap
  b.add(M.glass, genericAttrs(new THREE.PlaneGeometry(0.026, 0.034)), 0, y, z - 0.012);
}

export function buildVega() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'vega';
  // ===== polymer receiver =====
  b.box(M.polymer, 0.054, 0.058, 0.33, 0, -0.002, -0.06, 0, 0, 0, 0.01);
  b.box(M.polymer, 0.05, 0.032, 0.2, 0, -0.046, -0.02, 0, 0, 0, 0.008);             // lower / trigger housing
  b.box(M.polymer, 0.058, 0.02, 0.12, 0, -0.032, -0.18, 0.12, 0, 0, 0.008);          // fore-end taper
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box(M.dark, 0.002, 0.008, 0.022, s * 0.027, -0.012, -0.16 - i * 0.03, 0, 0, 0, 0.0008); // vents
  b.box(M.dark, 0.002, 0.018, 0.05, 0.0275, 0.008, -0.02);                            // ejection port
  b.box(M.steel, 0.022, 0.006, 0.26, 0, 0.03, -0.06, 0, 0, 0, 0.001);                // top rail
  for (let i = 0; i < 22; i++) b.box(M.steel, 0.028, 0.005, 0.0055, 0, 0.035, 0.065 - i * 0.0118, 0, 0, 0, 0.0008);
  b.box(M.steel, 0.012, 0.006, 0.08, 0, -0.066, -0.2, 0, 0, 0, 0.001);               // bottom rail stub
  // cocking tube (left, over the barrel) — the handle is the charger
  b.cyl(M.polymer, 0.009, 0.009, 0.15, -0.02, 0.012, -0.2, 'z', 14);
  b.box(M.dark, 0.003, 0.004, 0.09, -0.029, 0.012, -0.19);
  // barrel + thread protector
  b.cyl(M.steel, 0.012, 0.012, 0.03, 0, -0.002, -0.235, 'z', 18);
  b.cyl(M.steel, 0.009, 0.009, 0.05, 0, -0.002, -0.26, 'z', 18);
  b.cyl(M.steel, 0.011, 0.011, 0.022, 0, -0.002, -0.29, 'z', 18);
  for (let i = 0; i < 6; i++) b.box(M.dark, 0.0225, 0.002, 0.016, 0, -0.002, -0.29, 0, 0, i * Math.PI / 6);
  b.cyl(M.dark, 0.0055, 0.0055, 0.003, 0, -0.002, -0.3, 'z', 12);
  // magwell + paddle release + guard + trigger + selector
  b.box(M.polymer, 0.042, 0.035, 0.06, 0, -0.072, -0.045, 0, 0, 0, 0.006);
  b.box(M.polymer, 0.02, 0.012, 0.01, 0, -0.088, -0.01, 0.3, 0, 0, 0.003);
  b.box(M.polymer, 0.016, 0.007, 0.075, 0, -0.088, 0.045, 0, 0, 0, 0.003);
  b.box(M.polymer, 0.016, 0.03, 0.008, 0, -0.072, 0.01, 0.2, 0, 0, 0.003);
  b.box(M.steel, 0.005, 0.022, 0.006, 0, -0.068, 0.04, 0.35, 0, 0, 0.0015);
  b.box(M.steel, 0.004, 0.006, 0.022, -0.026, -0.044, 0.07, 0.4, 0, 0, 0.0015);
  b.cyl(M.steel, 0.006, 0.006, 0.004, -0.026, -0.044, 0.078, 'x', 12);
  gripSpace(b);
  b.box(M.polymer, 0.034, 0.105, 0.044, 0, -0.004, 0.0, 0, 0, 0, 0.012);
  for (let i = 0; i < 3; i++) b.box(M.polymer, 0.036, 0.01, 0.01, 0, 0.01 - i * 0.024, -0.023, 0, 0, 0, 0.004);
  b.box(M.polymer, 0.038, 0.01, 0.05, 0, -0.055, 0.004, 0, 0, 0, 0.004);
  b.base.identity();
  // side-folding skeleton stock (extended)
  b.box(M.polymer, 0.04, 0.05, 0.04, 0, -0.01, 0.12, 0, 0, 0, 0.006);                // hinge block
  b.box(M.steel, 0.01, 0.02, 0.02, 0.024, -0.01, 0.12, 0, 0, 0, 0.003);
  b.box(M.polymer, 0.034, 0.024, 0.24, 0, 0.004, 0.25, 0, 0, 0, 0.008);              // top strut
  b.box(M.polymer, 0.034, 0.02, 0.22, 0, -0.06, 0.26, -0.18, 0, 0, 0.007);           // lower strut
  b.box(M.polymer, 0.04, 0.03, 0.1, 0, 0.02, 0.3, 0, 0, 0, 0.008);                    // cheek rest
  b.box(M.dark, 0.044, 0.12, 0.022, 0, -0.035, 0.38, 0, 0, 0, 0.008);                // butt pad
  addReflex(b, M, 0.062, -0.01);
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.0055, 0.0055), M.reticle);
  dot.position.set(0, 0.062, -0.0225); dot.renderOrder = 12; dot.frustumCulled = false; gun.add(dot);

  // cocking handle (left, folds out) — pulled on reload
  const charger = new THREE.Group(); charger.name = 'charger';
  b.box(M.polymer, 0.022, 0.008, 0.014, -0.034, 0.016, 0, 0, 0, 0.3, 0.003);
  b.box(M.steel, 0.008, 0.006, 0.012, -0.024, 0.014, 0, 0, 0, 0, 0.002);
  b.build(charger); gun.add(charger); charger.position.z = -0.25;

  // straight .45 magazine (25), pivot at its top
  const mag = new THREE.Group(); mag.name = 'mag';
  b.box(M.polymer, 0.03, 0.18, 0.05, 0, -0.09, 0, 0, 0, 0, 0.005);
  for (let i = 0; i < 4; i++) b.box(M.polymer, 0.032, 0.004, 0.046, 0, -0.04 - i * 0.03, 0, 0, 0, 0, 0.0015);
  for (let i = 0; i < 3; i++) b.box(M.glass, 0.002, 0.008, 0.008, 0.0152, -0.05 - i * 0.04, 0.012);  // witness windows
  b.box(M.polymer, 0.036, 0.012, 0.058, 0, -0.184, 0, 0, 0, 0, 0.004);
  b.cyl(M.brass, 0.0058, 0.0058, 0.022, 0, -0.002, 0.004, 'z', 12);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.085, -0.045);

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.2);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, -0.002, -0.305, 0.8);
  const eject = new THREE.Object3D(); eject.position.set(0.029, 0.008, -0.02); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.062, reticle: dot };
}
