// Combat knife: the only weapon of the infected (game/infected.js). Same grip as the pistols (hand around the axis at
// (0,-0.1,0.1), tilted -0.32) with the blade going up from the fist, edge forward: weapon/index.js tips it towards the target.
import * as THREE from 'three';
import { Builder, genericAttrs, getMaterials, makeMuzzle, addRightHand } from '../viewmodel.js';
import { bladeGeo } from '../../gear/knife.js';

export function buildKnife() {
  const M = getMaterials(), b = new Builder(), gun = new THREE.Group(); gun.name = 'knife';
  b.base.compose(new THREE.Vector3(0, -0.1, 0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.32, 0, 0)), new THREE.Vector3(1, 1, 1));
  // handle: ribbed rubber, oval, steel pommel
  b.box(M.polymer, 0.024, 0.118, 0.034, 0, -0.004, 0, 0, 0, 0, 0.0095);
  for (let i = 0; i < 9; i++) b.box(M.dark, 0.0255, 0.0045, 0.0355, 0, -0.05 + i * 0.0118, 0, 0, 0, 0, 0.002);
  b.box(M.steel, 0.026, 0.014, 0.036, 0, -0.069, 0, 0, 0, 0, 0.004);
  // guard, swept towards the edge
  b.box(M.blued, 0.02, 0.008, 0.07, 0, 0.061, -0.004, 0, 0, 0, 0.003);
  b.box(M.blued, 0.018, 0.008, 0.02, 0, 0.065, -0.042, 0.5, 0, 0, 0.003);
  // blade (0.19 m) with a fuller on each side and saw teeth at the back of the spine
  const blade = genericAttrs(bladeGeo(0.19, 0.036, 0.005, 0.32)); b.add(M.alloy, blade, 0, 0.064, 0.001, Math.PI / 2, 0, 0);
  for (const s of [-1, 1]) b.box(M.dark, 0.0008, 0.1, 0.004, s * 0.0025, 0.125, 0.008);
  for (let i = 0; i < 7; i++) b.box(M.dark, 0.0056, 0.0025, 0.004, 0, 0.082 + i * 0.0075, 0.0185, 0.6, 0, 0);
  b.base.identity();
  addRightHand(b, M);
  b.build(gun, { receiveShadow: true });
  const none = () => new THREE.Group(), mag = none(), leftHand = none(), eject = new THREE.Object3D(); gun.add(mag, leftHand, eject);
  const { muzzle, flash, star } = makeMuzzle(gun, 0.13, -0.03, 0.01);
  return { rifle: gun, mag, magFresh: none(), noMag: true, leftHand, blade: true, muzzle, flash, star, eject, materials: M, sightY: 0 };
}
