// Procedural first-person rifles for the competitive mode. Conventions: see viewmodel.js.
// 'kr7' — KR-7 7.62 assault rifle: stamped receiver + dust cover, long-stroke gas tube, walnut furniture, steeply curved
//         steel magazine, slanted muzzle brake, right-side reciprocating charging handle, tangent rear sight.
// 'c2'  — C-2 carbine 5.56: alloy upper, OD polymer lower/handguard, side-folding skeleton stock, 35-round magazine,
//         flip-up aperture sights, birdcage flash hider.
// 'sr3' — SR-3 Éclair light bolt-action rifle: OD one-piece stock, slim barrel, compact 6x scope, 10-round magazine.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, makeMuzzle, addRightHand, addLeftHand } from '../viewmodel.js';

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const gripSpace = b => b.base.compose(_p.set(0, -0.1, 0.1), _q.setFromEuler(_e.set(-0.32, 0, 0)), _s);
// curved magazine outline (extruded across X), top at y=0, curving forward (−z) toward the bottom
function curvedMag(b, mat, len, curve, w = 0.024, front = 0.034, back = 0.03) {
  const s = new THREE.Shape();
  s.moveTo(-back, 0); s.lineTo(front, 0);
  s.quadraticCurveTo(front + curve * 0.35, -len * 0.55, front - 0.012 + curve, -len);
  s.lineTo(-back - 0.01 + curve, -len + 0.008);
  s.quadraticCurveTo(-back + curve * 0.3, -len * 0.5, -back, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 14 });
  g.translate(0, 0, -w / 2); g.rotateY(-Math.PI / 2);
  b.add(mat, genericAttrs(g));
}

export function buildKr7() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'kr7';
  // ===== stamped receiver + dust cover =====
  b.box(M.blued, 0.046, 0.05, 0.28, 0, -0.022, -0.01, 0, 0, 0, 0.004);
  b.box(M.blued, 0.042, 0.022, 0.25, 0, 0.012, 0.0, 0, 0, 0, 0.008);                  // dust cover (rounded)
  for (let i = 0; i < 4; i++) b.box(M.blued, 0.044, 0.003, 0.004, 0, 0.0235, 0.09 - i * 0.008);   // cover ribs
  b.box(M.dark, 0.0025, 0.022, 0.075, 0.0232, -0.006, -0.03);                          // ejection port
  b.box(M.dark, 0.002, 0.005, 0.16, 0.0232, 0.006, 0.02);                              // charging handle slot
  // big right-side selector lever + rivets
  b.box(M.blued, 0.004, 0.02, 0.1, 0.0245, -0.012, 0.025, 0.08, 0, 0, 0.002);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl(M.steel, 0.0025, 0.0025, 0.002, s * 0.0235, -0.036, 0.08 - i * 0.06, 'x', 8);
  // rear sight block + tangent leaf
  b.box(M.blued, 0.03, 0.026, 0.05, 0, 0.012, -0.15, 0, 0, 0, 0.004);
  b.box(M.blued, 0.024, 0.006, 0.07, 0, 0.028, -0.12, 0.05, 0, 0, 0.0015);
  for (const x of [-0.0075, 0.0075]) b.box(M.blued, 0.009, 0.007, 0.005, x, 0.0335, -0.088, 0, 0, 0, 0.0008); // U notch
  b.box(M.steel, 0.028, 0.006, 0.008, 0, 0.03, -0.105, 0, 0, 0, 0.0015);               // slider
  // walnut lower handguard + upper handguard over the gas tube
  b.box(M.wood, 0.05, 0.046, 0.2, 0, -0.028, -0.28, 0, 0, 0, 0.012);
  b.box(M.wood, 0.034, 0.022, 0.17, 0, 0.026, -0.27, 0, 0, 0, 0.009);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.box(M.dark, 0.002, 0.007, 0.014, s * 0.025, -0.02, -0.22 - i * 0.04, 0, 0, 0, 0.001); // vent holes
  b.box(M.blued, 0.052, 0.05, 0.012, 0, -0.022, -0.385, 0, 0, 0, 0.004);               // handguard retainer
  b.cyl(M.blued, 0.009, 0.009, 0.09, 0, 0.026, -0.4, 'z', 14);                         // exposed gas tube
  // barrel, gas block, front sight, muzzle brake
  b.cyl(M.blued, 0.0105, 0.0105, 0.34, 0, 0.0, -0.46, 'z', 22);
  b.box(M.blued, 0.03, 0.05, 0.03, 0, 0.012, -0.455, 0, 0, 0, 0.005);                  // gas block
  b.box(M.blued, 0.024, 0.04, 0.026, 0, 0.004, -0.57, 0, 0, 0, 0.004);                 // front sight base
  for (const s of [-1, 1]) b.box(M.blued, 0.004, 0.034, 0.014, s * 0.011, 0.034, -0.57, 0, 0, 0, 0.0015); // post ears
  b.cyl(M.steel, 0.0022, 0.0022, 0.02, 0, 0.026, -0.57, 'y', 8);                       // front post (top on the sight line)
  b.cyl(M.steel, 0.0145, 0.0145, 0.06, 0, 0.0, -0.645, 'z', 20);                       // slant brake
  b.box(M.steel, 0.03, 0.012, 0.03, 0, 0.012, -0.665, -0.5, 0, 0, 0.004);
  for (const s of [-1, 1]) b.box(M.dark, 0.002, 0.008, 0.014, s * 0.0145, 0.0, -0.645);
  b.cyl(M.dark, 0.0055, 0.0055, 0.003, 0, 0.0, -0.676, 'z', 12);
  b.cyl(M.steel, 0.0035, 0.0035, 0.26, 0, -0.018, -0.52, 'z', 8);                       // cleaning rod
  // magwell, guard, trigger
  b.box(M.blued, 0.05, 0.022, 0.07, 0, -0.054, -0.06, 0, 0, 0, 0.003);
  b.box(M.blued, 0.014, 0.005, 0.085, 0, -0.07, 0.045, 0, 0, 0, 0.0015);
  b.box(M.blued, 0.014, 0.024, 0.005, 0, -0.06, 0.088, 0, 0, 0, 0.0015);
  b.box(M.steel, 0.005, 0.022, 0.006, 0, -0.06, 0.05, 0.35, 0, 0, 0.0015);
  b.box(M.steel, 0.008, 0.016, 0.012, 0, -0.056, -0.012, 0.3, 0, 0, 0.002);           // paddle mag release
  // polymer pistol grip
  gripSpace(b);
  b.box(M.polymer, 0.033, 0.105, 0.042, 0, -0.004, 0, 0, 0, 0, 0.012);
  for (let i = 0; i < 6; i++) b.box(M.polymer, 0.0345, 0.004, 0.03, 0, 0.03 - i * 0.012, 0.004, 0, 0, 0, 0.0015);
  b.box(M.polymer, 0.036, 0.008, 0.048, 0, -0.056, 0.004, 0, 0, 0, 0.003);
  b.base.identity();
  // walnut stock (drops toward the butt) + steel butt plate
  b.box(M.blued, 0.04, 0.05, 0.03, 0, -0.022, 0.14, 0, 0, 0, 0.005);
  b.box(M.wood, 0.04, 0.06, 0.24, 0, -0.03, 0.27, -0.1, 0, 0, 0.012);
  b.box(M.wood, 0.042, 0.1, 0.1, 0, -0.065, 0.36, -0.1, 0, 0, 0.014);
  b.box(M.steel, 0.044, 0.132, 0.008, 0, -0.06, 0.416, -0.1, 0, 0, 0.004);
  b.cyl(M.steel, 0.006, 0.006, 0.008, -0.022, -0.035, 0.25, 'x', 10);                  // sling swivel
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  // reciprocating charging handle (right, rides the bolt carrier)
  const charger = new THREE.Group(); charger.name = 'charger';
  b.box(M.steel, 0.008, 0.006, 0.03, 0.026, 0.006, 0, 0, 0, 0, 0.0015);
  b.limb(M.steel, [0.026, 0.006, -0.01], [0.045, 0.012, -0.012], 0.0035);
  b.sphere(M.steel, 0.0065, 0.047, 0.013, -0.012, 1, 1, 1.2);
  b.build(charger); gun.add(charger); charger.position.z = 0.0;

  // curved steel magazine (30) with ribs
  const mag = new THREE.Group(); mag.name = 'mag';
  curvedMag(b, M.blued, 0.2, -0.07, 0.024, 0.036, 0.028);
  for (let i = 0; i < 3; i++) b.box(M.blued, 0.03, 0.006, 0.05, 0, -0.06 - i * 0.04, 0.002 + i * 0.009 - 0.01 - i * 0.012, 0.25 + i * 0.12, 0, 0, 0.002);
  b.box(M.blued, 0.03, 0.01, 0.07, 0, -0.198, -0.064, 0.4, 0, 0, 0.003);
  b.cyl(M.brass, 0.0055, 0.0055, 0.03, 0, 0.006, 0.004, 'z', 12);
  b.cyl(M.steel, 0.004, 0.0024, 0.014, 0, 0.006, -0.018, 'z', 10);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.058, -0.065);

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.29, -0.008);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.0, -0.68, 1.1);
  const eject = new THREE.Object3D(); eject.position.set(0.026, -0.004, -0.03); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.035 };
}

export function buildC2() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'c2';
  // ===== alloy upper receiver + full-length rail =====
  b.box(M.steel, 0.048, 0.05, 0.27, 0, 0.0, -0.02, 0, 0, 0, 0.006);
  b.box(M.dark, 0.003, 0.016, 0.055, 0.0245, 0.0, -0.035);                            // ejection port
  b.box(M.steel, 0.022, 0.006, 0.5, 0, 0.028, -0.14, 0, 0, 0, 0.001);
  for (let i = 0; i < 41; i++) b.box(M.steel, 0.028, 0.005, 0.0055, 0, 0.033, 0.1 - i * 0.0118, 0, 0, 0, 0.0008);
  // OD lower (polymer) + magwell + guard + trigger + selector
  b.box(M.olive, 0.05, 0.032, 0.25, 0, -0.038, 0.0, 0, 0, 0, 0.006);
  b.box(M.olive, 0.054, 0.05, 0.08, 0, -0.06, -0.06, -0.08, 0, 0, 0.006);
  b.box(M.olive, 0.016, 0.006, 0.08, 0, -0.076, 0.05, 0, 0, 0, 0.002);
  b.box(M.olive, 0.016, 0.026, 0.006, 0, -0.064, 0.09, 0, 0, 0, 0.002);
  b.box(M.steel, 0.005, 0.022, 0.006, 0, -0.063, 0.05, 0.35, 0, 0, 0.0015);
  for (const s of [-1, 1]) { b.box(M.steel, 0.004, 0.006, 0.022, s * 0.026, -0.03, 0.06, 0.5, 0, 0, 0.0015); b.cyl(M.steel, 0.006, 0.006, 0.004, s * 0.026, -0.03, 0.067, 'x', 12); }
  // OD handguard (short, ribbed) + gas block with folding front sight
  b.box(M.olive, 0.058, 0.056, 0.24, 0, -0.004, -0.27, 0, 0, 0, 0.016);
  for (let i = 0; i < 7; i++) b.box(M.olive, 0.062, 0.004, 0.012, 0, -0.03, -0.17 - i * 0.03, 0, 0, 0, 0.002);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(M.dark, 0.002, 0.01, 0.016, s * 0.029, 0.006, -0.19 - i * 0.04, 0, 0, 0, 0.001);
  b.cyl(M.steel, 0.0105, 0.0105, 0.21, 0, 0.002, -0.49, 'z', 22);
  b.box(M.steel, 0.026, 0.03, 0.024, 0, 0.014, -0.42, 0, 0, 0, 0.004);
  for (const s of [-1, 1]) b.box(M.steel, 0.004, 0.03, 0.012, s * 0.009, 0.044, -0.42, 0, 0, 0, 0.0012);
  b.box(M.steel, 0.003, 0.024, 0.005, 0, 0.044, -0.42, 0, 0, 0, 0.0008);
  // birdcage flash hider
  b.cyl(M.steel, 0.012, 0.012, 0.055, 0, 0.002, -0.62, 'z', 20);
  for (let i = 0; i < 5; i++) b.box(M.dark, 0.025, 0.003, 0.036, 0, 0.002, -0.624, 0, 0, i * Math.PI / 5 + 0.3);
  b.cyl(M.dark, 0.005, 0.005, 0.003, 0, 0.002, -0.648, 'z', 12);
  // flip-up aperture rear sight on the rail
  b.box(M.steel, 0.028, 0.012, 0.03, 0, 0.04, 0.08, 0, 0, 0, 0.002);
  for (const x of [-0.011, 0.011]) b.box(M.steel, 0.004, 0.024, 0.006, x, 0.056, 0.08, 0, 0, 0, 0.001);   // flip-up frame
  b.box(M.steel, 0.006, 0.008, 0.005, 0, 0.0495, 0.08);
  { const g = new THREE.TorusGeometry(0.005, 0.0018, 8, 16); b.add(M.steel, genericAttrs(g), 0, 0.06, 0.08); }
  // pistol grip + side-folding skeleton stock (extended)
  gripSpace(b);
  b.box(M.olive, 0.034, 0.105, 0.044, 0, -0.004, 0, 0, 0, 0, 0.012);
  b.box(M.olive, 0.038, 0.01, 0.05, 0, -0.055, 0.004, 0, 0, 0, 0.004);
  b.base.identity();
  b.box(M.steel, 0.042, 0.046, 0.03, 0, -0.008, 0.14, 0, 0, 0, 0.005);
  b.box(M.olive, 0.036, 0.022, 0.24, 0, 0.002, 0.265, 0, 0, 0, 0.008);
  b.box(M.olive, 0.034, 0.02, 0.24, 0, -0.06, 0.265, -0.2, 0, 0, 0.007);
  b.box(M.olive, 0.044, 0.13, 0.03, 0, -0.04, 0.39, 0, 0, 0, 0.01);
  b.box(M.dark, 0.046, 0.125, 0.012, 0, -0.04, 0.41, 0, 0, 0, 0.005);
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });

  const charger = new THREE.Group(); charger.name = 'charger';
  b.box(M.steel, 0.006, 0.006, 0.02, 0.027, 0.012, 0, 0, 0, 0, 0.0015);
  b.box(M.polymer, 0.018, 0.012, 0.014, 0.037, 0.014, 0.0, 0, 0, 0.35, 0.004);
  b.build(charger); gun.add(charger); charger.position.z = -0.06;

  const mag = new THREE.Group(); mag.name = 'mag';
  curvedMag(b, M.polymer, 0.22, -0.035, 0.022, 0.031, 0.031);
  for (let i = 0; i < 4; i++) b.box(M.polymer, 0.028, 0.004, 0.06, 0, -0.04 - i * 0.04, -i * 0.006, 0.1 + i * 0.04, 0, 0, 0.0015);
  b.box(M.polymer, 0.032, 0.012, 0.072, 0, -0.218, -0.03, 0.2, 0, 0, 0.004);
  b.cyl(M.brass, 0.0048, 0.0048, 0.032, 0, 0.006, 0.004, 'z', 12);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.06, -0.065); mag.rotation.x = -0.08;

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.3, 0.0);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.002, -0.652, 1.0);
  const eject = new THREE.Object3D(); eject.position.set(0.026, 0.002, -0.035); gun.add(eject);
  return { rifle: gun, mag, magFresh, charger, leftHand, muzzle, flash, star, eject, materials: M, sightY: 0.06 };
}

export function buildSr3() {
  const M = getMaterials(), b = new Builder();
  const gun = new THREE.Group(); gun.name = 'sr3';
  // round action + one-piece OD stock
  b.cyl(M.blued, 0.018, 0.018, 0.22, 0, 0.004, -0.01, 'z', 22);
  b.box(M.dark, 0.003, 0.014, 0.05, 0.018, 0.006, -0.015);
  b.box(M.dark, 0.004, 0.006, 0.09, 0.0175, 0.014, 0.06);
  b.box(M.olive, 0.05, 0.04, 0.36, 0, -0.026, -0.03, 0, 0, 0, 0.012);                // action bedding / stock body
  b.box(M.olive, 0.046, 0.034, 0.34, 0, -0.024, -0.37, 0, 0, 0, 0.014);             // fore-end
  b.box(M.olive, 0.04, 0.012, 0.3, 0, -0.044, -0.37, 0, 0, 0, 0.006);
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) b.box(M.olive, 0.002, 0.012, 0.03, s * 0.0235, -0.022, -0.26 - i * 0.05, 0, 0, 0, 0.001); // grip panels
  b.cyl(M.blued, 0.0105, 0.0085, 0.52, 0, 0.004, -0.42, 'z', 22);                    // slim barrel
  b.cyl(M.steel, 0.011, 0.011, 0.03, 0, 0.004, -0.69, 'z', 18);                        // thread cap
  b.cyl(M.dark, 0.004, 0.004, 0.003, 0, 0.004, -0.706, 'z', 10);
  b.cyl(M.steel, 0.006, 0.006, 0.006, 0, -0.045, -0.48, 'y', 10);                      // sling stud
  // compact scope + rings
  const sy = 0.062;
  for (const z of [-0.08, 0.04]) { b.box(M.steel, 0.028, 0.026, 0.016, 0, 0.032, z, 0, 0, 0, 0.003); b.cyl(M.steel, 0.019, 0.019, 0.016, 0, sy, z, 'z', 22); }
  b.cyl(M.polymer, 0.0145, 0.0145, 0.22, 0, sy, -0.02, 'z', 26);
  b.cyl(M.polymer, 0.0155, 0.022, 0.04, 0, sy, -0.15, 'z', 26);
  b.cyl(M.polymer, 0.022, 0.022, 0.035, 0, sy, -0.187, 'z', 26);
  b.cyl(M.polymer, 0.0155, 0.019, 0.04, 0, sy, 0.105, 'z', 26);
  b.cyl(M.dark, 0.02, 0.02, 0.02, 0, sy, 0.135, 'z', 26);
  b.cyl(M.polymer, 0.009, 0.009, 0.018, 0, sy + 0.022, -0.02, 'y', 16);
  b.cyl(M.polymer, 0.009, 0.009, 0.018, 0.022, sy, -0.02, 'x', 16);
  { const g = genericAttrs(new THREE.CircleGeometry(0.02, 26)); b.add(M.glass, g, 0, sy, -0.206); }
  { const g = genericAttrs(new THREE.CircleGeometry(0.017, 26)); b.add(M.glass, g, 0, sy, 0.146, 0, Math.PI, 0); }
  // guard, trigger, thumbhole-style grip, stock
  b.box(M.olive, 0.016, 0.006, 0.075, 0, -0.074, 0.05, 0, 0, 0, 0.003);
  b.box(M.steel, 0.005, 0.02, 0.006, 0, -0.062, 0.05, 0.35, 0, 0, 0.0015);
  gripSpace(b);
  b.box(M.olive, 0.034, 0.105, 0.044, 0, -0.004, 0, 0, 0, 0, 0.012);
  b.base.identity();
  b.box(M.olive, 0.04, 0.04, 0.2, 0, -0.02, 0.23, 0, 0, 0, 0.012);               // comb
  b.box(M.olive, 0.034, 0.026, 0.2, 0, -0.125, 0.235, 0.22, 0, 0, 0.01);          // lower spine (closes the thumbhole)
  b.box(M.olive, 0.042, 0.13, 0.09, 0, -0.07, 0.34, 0, 0, 0, 0.014);              // butt
  b.box(M.dark, 0.044, 0.132, 0.02, 0, -0.07, 0.392, 0, 0, 0, 0.008);              // recoil pad
  b.build(gun, { receiveShadow: true });

  const rightHand = new THREE.Group(); rightHand.name = 'rightHand';
  addRightHand(b, M); b.build(rightHand, { receiveShadow: true }); gun.add(rightHand);

  const bolt = new THREE.Group(); bolt.name = 'bolt';
  b.cyl(M.steel, 0.0085, 0.0085, 0.09, 0, 0, 0.03, 'z', 16);
  b.cyl(M.blued, 0.0095, 0.0095, 0.016, 0, 0, 0.085, 'z', 16);
  b.limb(M.steel, [0.009, 0, 0.065], [0.044, -0.024, 0.068], 0.0036);
  b.sphere(M.polymer, 0.0095, 0.049, -0.027, 0.07, 1, 1, 1.15);
  b.build(bolt); gun.add(bolt); bolt.position.set(0, 0.004, 0);

  const mag = new THREE.Group(); mag.name = 'mag';
  b.box(M.polymer, 0.032, 0.06, 0.07, 0, -0.03, 0, 0, 0, 0, 0.005);
  b.box(M.polymer, 0.036, 0.008, 0.074, 0, -0.062, 0, 0, 0, 0, 0.003);
  b.cyl(M.brass, 0.005, 0.005, 0.042, 0, 0.003, 0.006, 'z', 12);
  b.build(mag);
  const magFresh = mag.clone();
  gun.add(mag); mag.position.set(0, -0.046, -0.04);

  const leftHand = new THREE.Group(); leftHand.name = 'leftHand';
  addLeftHand(b, M, -0.34, 0.0);
  b.build(leftHand, { receiveShadow: true }); gun.add(leftHand);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.004, -0.71, 1.1);
  const eject = new THREE.Object3D(); eject.position.set(0.022, 0.008, -0.015); gun.add(eject);
  return { rifle: gun, mag, magFresh, bolt, charger: null, leftHand, rightHand, muzzle, flash, star, eject, materials: M, sightY: sy };
}
