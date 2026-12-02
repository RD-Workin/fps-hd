// Procedural first-person heavy weapons (competitive mode). Conventions: see viewmodel.js.
// 'brisant' — Brisant 12-gauge pump shotgun: steel receiver, tube magazine, ribbed pump (returned as `pump`, the left hand
//             rides it), side saddle with spare shells, ghost-ring sights. Reloads shell by shell (`shell` = the shell in hand).
// 'enclume' — Enclume belt-fed light machine gun: box magazine (100) + belt into the feed tray, heat shield, carry handle,
//             folded bipod, right-side charging handle.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, makeMuzzle, addRightHand, addLeftHand } from '../viewmodel.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const gripSpace = b => b.base.compose(_p.set(0, -0.1, 0.1), _q.setFromEuler(_e.set(-0.32, 0, 0)), _s);
function shellGeo(b, M, x, y, z, axis = 'z') { // 12-gauge shell: red hull + brass head, axis along z (head toward +z)
  b.cyl(M.hull, 0.0098, 0.0098, 0.052, x, y, z, axis, 14);
  if (axis === 'z') { b.cyl(M.brass, 0.0104, 0.0104, 0.014, x, y, z + 0.026, 'z', 14); b.cyl(M.brass, 0.0112, 0.0112, 0.002, x, y, z + 0.033, 'z', 14); }
  else { b.cyl(M.brass, 0.0104, 0.0104, 0.014, x, y - 0.026, z, 'y', 14); b.cyl(M.brass, 0.0112, 0.0112, 0.002, x, y - 0.033, z, 'y', 14); }
}

export function buildBrisant() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'brisant';
  // ===== receiver =====
  b.box(M.blued, 0.046, 0.064, 0.25, 0, -0.008, -0.02, 0, 0, 0, 0.006);
  b.box(M.blued, 0.04, 0.012, 0.23, 0, 0.026, -0.02, 0, 0, 0, 0.005);                // rounded top
  b.box(M.dark, 0.002, 0.026, 0.07, 0.0232, 0.002, -0.05);                            // ejection port
  b.box(M.dark, 0.026, 0.002, 0.08, 0, -0.0405, -0.06);                               // loading port
  b.box(M.steel, 0.02, 0.003, 0.07, 0, -0.039, -0.06, 0, 0, 0, 0.001);                // shell lifter
  b.cyl(M.steel, 0.0026, 0.0026, 0.048, 0, -0.025, 0.06, 'x', 8);                     // trigger group pins
  b.cyl(M.steel, 0.0026, 0.0026, 0.048, 0, -0.025, -0.11, 'x', 8);
  b.box(M.steel, 0.008, 0.012, 0.01, 0, 0.034, -0.0, 0, 0, 0, 0.002);                  // pump release (top tang safety)
  // ghost-ring rear sight + bead/blade front
  b.box(M.blued, 0.03, 0.016, 0.02, 0, 0.038, 0.085, 0, 0, 0, 0.003);
  for (const s of [-1, 1]) b.box(M.blued, 0.006, 0.02, 0.014, s * 0.013, 0.05, 0.085, 0, 0, 0, 0.002);
  { const g = new THREE.TorusGeometry(0.0065, 0.0022, 8, 18); b.add(M.steel, genericAttrs(g), 0, 0.055, 0.085); }
  // barrel + tube magazine + barrel clamp
  b.cyl(M.blued, 0.0125, 0.0125, 0.54, 0, 0.012, -0.415, 'z', 24);
  b.cyl(M.blued, 0.0112, 0.0112, 0.46, 0, -0.022, -0.37, 'z', 22);
  b.cyl(M.steel, 0.012, 0.0115, 0.02, 0, -0.022, -0.61, 'z', 22);                    // mag cap
  b.box(M.blued, 0.03, 0.05, 0.022, 0, -0.005, -0.565, 0, 0, 0, 0.006);              // clamp
  b.box(M.blued, 0.004, 0.012, 0.018, 0, 0.03, -0.668, 0, 0, 0, 0.0015);              // front blade
  b.sphere(M.sightDot, 0.0022, 0, 0.034, -0.664);
  b.cyl(M.dark, 0.009, 0.009, 0.003, 0, 0.012, -0.686, 'z', 16);                       // bore
  // trigger guard + trigger
  b.box(M.blued, 0.014, 0.006, 0.08, 0, -0.082, 0.05, 0, 0, 0, 0.002);
  b.box(M.blued, 0.014, 0.04, 0.006, 0, -0.06, 0.008, 0.15, 0, 0, 0.002);
  b.box(M.steel, 0.005, 0.024, 0.006, 0, -0.062, 0.05, 0.35, 0, 0, 0.0015);
  // side saddle (left) with 4 shells
  b.box(M.polymer, 0.006, 0.05, 0.1, -0.026, -0.004, -0.02, 0, 0, 0, 0.003);
  for (let i = 0; i < 4; i++) shellGeo(b, M, -0.034, -0.002, -0.055 + i * 0.024, 'y');
  // pistol grip + stock (polymer)
  gripSpace(b);
  b.box(M.polymer, 0.034, 0.105, 0.044, 0, -0.004, 0, 0, 0, 0, 0.012);
  b.box(M.polymer, 0.038, 0.01, 0.05, 0, -0.055, 0.004, 0, 0, 0, 0.004);
  b.base.identity();
  b.box(M.polymer, 0.042, 0.06, 0.08, 0, -0.012, 0.135, 0, 0, 0, 0.01);
  b.box(M.polymer, 0.04, 0.05, 0.22, 0, -0.022, 0.27, -0.06, 0, 0, 0.012);
  b.box(M.polymer, 0.038, 0.04, 0.2, 0, -0.058, 0.27, -0.2, 0, 0, 0.01);
  b.box(M.dark, 0.046, 0.13, 0.024, 0, -0.04, 0.39, 0, 0, 0, 0.01);                 // recoil pad
  for (let i = 0; i < 5; i++) b.box(M.polymer, 0.047, 0.004, 0.025, 0, -0.09 + i * 0.022, 0.39);
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  // ===== pump (fore-end + action bars) — left hand is NOT a child: the weapon code moves both =====
  const pump = new THREE.Group(); pump.name = 'pump';
  b.cyl(M.polymer, 0.022, 0.022, 0.19, 0, -0.024, -0.33, 'z', 20);
  for (let i = 0; i < 9; i++) b.cyl(M.polymer, 0.0235, 0.0235, 0.009, 0, -0.024, -0.255 - i * 0.018, 'z', 20);
  for (const s of [-1, 1]) b.box(M.steel, 0.003, 0.008, 0.2, s * 0.016, -0.006, -0.17);  // action bars
  b.build(pump); gun.add(pump);

  // the shell being loaded (child of the left hand in index.js) — doubles as `mag` for the generic code
  const mag = new THREE.Group(); mag.name = 'shell';
  shellGeo(b, M, 0, 0, 0, 'z');
  b.build(mag); mag.visible = false;
  const magFresh = mag.clone();
  gun.add(mag);

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.33, 0.012);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.012, -0.69, 1.25);
  const eject = new THREE.Object3D(); eject.position.set(0.025, 0.004, -0.05); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger: null, pump, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.055, noMag: true };
}

export function buildEnclume() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'enclume';
  // ===== receiver + feed cover =====
  b.box(M.blued, 0.06, 0.07, 0.3, 0, -0.005, -0.02, 0, 0, 0, 0.006);
  b.box(M.blued, 0.064, 0.022, 0.2, 0, 0.038, -0.07, 0, 0, 0, 0.006);                // feed cover
  b.cyl(M.steel, 0.006, 0.006, 0.07, 0, 0.034, 0.03, 'x', 12);                        // cover hinge
  b.box(M.steel, 0.012, 0.008, 0.02, 0.031, 0.04, -0.15, 0, 0, 0, 0.002);             // cover latch
  b.box(M.dark, 0.002, 0.02, 0.06, 0.0305, -0.004, -0.04);                            // ejection port
  b.box(M.steel, 0.024, 0.006, 0.16, 0, 0.051, -0.08, 0, 0, 0, 0.001);               // rail on the cover
  for (let i = 0; i < 13; i++) b.box(M.steel, 0.03, 0.005, 0.0055, 0, 0.056, -0.005 - i * 0.0118, 0, 0, 0, 0.0008);
  // rear aperture + front post (iron sights)
  b.box(M.blued, 0.03, 0.01, 0.016, 0, 0.052, 0.02, 0, 0, 0, 0.003);                 // rear sight base
  for (const x of [-0.012, 0.012]) b.box(M.blued, 0.004, 0.02, 0.01, x, 0.062, 0.02, 0, 0, 0, 0.001); // protective ears
  { const g = new THREE.TorusGeometry(0.0055, 0.0018, 8, 18); b.add(M.blued, genericAttrs(g), 0, 0.064, 0.02); } // aperture
  for (const s of [-1, 1]) b.box(M.blued, 0.005, 0.03, 0.014, s * 0.011, 0.055, -0.62, 0, 0, 0, 0.002);
  b.box(M.blued, 0.004, 0.026, 0.006, 0, 0.055, -0.62, 0, 0, 0, 0.001);
  b.box(M.blued, 0.03, 0.03, 0.03, 0, 0.03, -0.62, 0, 0, 0, 0.004);                   // front sight base / gas block
  // feed tray (left) where the belt enters
  b.box(M.blued, 0.012, 0.02, 0.05, -0.034, 0.008, -0.05, 0, 0, 0, 0.003);
  // handguard (polymer) + heat shield over the barrel
  b.box(M.polymer, 0.062, 0.05, 0.2, 0, -0.038, -0.27, 0, 0, 0, 0.012);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(M.dark, 0.002, 0.01, 0.018, s * 0.031, -0.035, -0.2 - i * 0.028, 0, 0, 0, 0.0008);
  b.cyl(M.blued, 0.0145, 0.0145, 0.48, 0, 0.002, -0.4, 'z', 24);                     // heavy barrel
  b.cyl(M.steel, 0.0082, 0.0082, 0.34, 0, -0.022, -0.39, 'z', 12);                    // gas tube
  b.box(M.steel, 0.034, 0.004, 0.25, 0, 0.022, -0.32, 0, 0, 0, 0.001);               // heat shield (perforated)
  for (let i = 0; i < 10; i++) b.box(M.dark, 0.02, 0.0045, 0.008, 0, 0.0225, -0.21 - i * 0.024);
  for (const s of [-1, 1]) b.box(M.steel, 0.003, 0.016, 0.25, s * 0.017, 0.014, -0.32);
  // carry handle on the barrel
  b.box(M.polymer, 0.016, 0.014, 0.12, 0.0, 0.07, -0.43, 0, 0, 0, 0.005);
  for (const z of [-0.38, -0.48]) b.box(M.steel, 0.012, 0.05, 0.012, 0, 0.042, z, 0, 0, 0, 0.002);
  // flash hider (birdcage)
  b.cyl(M.steel, 0.016, 0.016, 0.06, 0, 0.002, -0.67, 'z', 20);
  for (let i = 0; i < 6; i++) b.box(M.dark, 0.0335, 0.004, 0.04, 0, 0.002, -0.672, 0, 0, i * Math.PI / 6);
  b.cyl(M.dark, 0.006, 0.006, 0.003, 0, 0.002, -0.701, 'z', 12);
  // folded bipod
  b.box(M.steel, 0.03, 0.016, 0.03, 0, -0.026, -0.6, 0, 0, 0, 0.004);
  for (const s of [-1, 1]) b.cyl(M.steel, 0.0055, 0.0055, 0.25, s * 0.012, -0.036, -0.47, 'z', 10);
  for (const s of [-1, 1]) b.box(M.polymer, 0.012, 0.012, 0.024, s * 0.012, -0.036, -0.35, 0, 0, 0, 0.004);
  // magwell for the box, guard, trigger
  b.box(M.blued, 0.07, 0.024, 0.1, -0.004, -0.05, -0.07, 0, 0, 0, 0.004);
  b.box(M.blued, 0.014, 0.006, 0.08, 0, -0.084, 0.06, 0, 0, 0, 0.002);
  b.box(M.blued, 0.014, 0.034, 0.006, 0, -0.065, 0.022, 0.2, 0, 0, 0.002);
  b.box(M.steel, 0.005, 0.024, 0.006, 0, -0.064, 0.055, 0.35, 0, 0, 0.0015);
  gripSpace(b);
  b.box(M.polymer, 0.034, 0.105, 0.044, 0, -0.004, 0, 0, 0, 0, 0.012);
  b.box(M.polymer, 0.038, 0.01, 0.05, 0, -0.055, 0.004, 0, 0, 0, 0.004);
  b.base.identity();
  // fixed stock with buffer and shoulder strap
  b.box(M.polymer, 0.05, 0.07, 0.08, 0, -0.01, 0.17, 0, 0, 0, 0.01);
  b.box(M.polymer, 0.048, 0.03, 0.2, 0, 0.01, 0.3, 0, 0, 0, 0.01);
  b.box(M.polymer, 0.046, 0.03, 0.19, 0, -0.06, 0.3, -0.12, 0, 0, 0.01);
  b.box(M.dark, 0.054, 0.12, 0.026, 0, -0.03, 0.41, 0, 0, 0, 0.01);
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  // right-side charging handle
  const charger = new THREE.Group(); charger.name = 'charger';
  b.box(M.steel, 0.022, 0.012, 0.016, 0.04, -0.012, 0, 0, 0, 0.25, 0.004);
  b.box(M.dark, 0.004, 0.006, 0.12, 0.0305, -0.012, 0.03);
  b.build(charger); gun.add(charger); charger.position.z = -0.18;

  // box magazine (100) + belt rising into the feed tray (pivot at its top)
  const mag = new THREE.Group(); mag.name = 'mag';
  b.box(M.olive, 0.07, 0.11, 0.1, -0.004, -0.06, 0, 0, 0, 0, 0.008);
  b.box(M.olive, 0.074, 0.012, 0.104, -0.004, -0.004, 0, 0, 0, 0, 0.004);
  b.box(M.steel, 0.03, 0.01, 0.06, -0.004, -0.118, 0, 0, 0, 0, 0.003);               // latch
  b.box(M.polymer, 0.004, 0.05, 0.06, 0.032, -0.062, 0, 0, 0, 0, 0.002);             // pouch latch panel
  b.box(M.gloveDark, 0.076, 0.012, 0.02, -0.004, -0.08, 0.0, 0, 0, 0, 0.002);       // strap
  for (let i = 0; i < 6; i++) { // belt links + rounds into the feed tray
    const y = 0.006 + i * 0.006, x = -0.03 + i * 0.0015;
    b.cyl(M.brass, 0.0046, 0.0046, 0.034, x, y, 0.016 - i * 0.012, 'x', 10);
    b.box(M.steel, 0.036, 0.004, 0.006, x, y + 0.002, 0.016 - i * 0.012, 0, 0, 0, 0.001);
  }
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.064, -0.07);

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.28, -0.022);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.002, -0.705, 1.15);
  const eject = new THREE.Object3D(); eject.position.set(0.032, 0.0, -0.04); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.064 };
}
