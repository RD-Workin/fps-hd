// The two knives alone, without a hand, lying point to the left like the guns: menu page (hud/armory/preview.js) and its pictures (scripts/menu/weapons.cjs).
import * as THREE from 'three';
import { buildModel } from './models/index.js';
import { buildThrowKnife } from '../gear/knife.js';
import { setBlade } from './camoskin.js';

// the materials of the weapon in hand draw with their own projection: ordinary copies here
const copies = new Map();
export const plain = m => copies.get(m) || copies.set(m, Object.assign(new THREE.MeshStandardMaterial().copy(m), { name: m.name })).get(m);

export function bladeModel(id, camo = null) {
  const g = new THREE.Group(); let k;
  if (id === 'throwknife') k = buildThrowKnife();
  else { const vm = buildModel('knife'), M = vm.materials; k = vm.rifle; for (const o of [...k.children]) if (![M.alloy, M.blued, M.steel, M.polymer, M.dark].includes(o.material)) k.remove(o); else o.material = plain(o.material); }
  setBlade(k, camo); if (id === 'knife') k.rotation.x = 0.32 - Math.PI / 2; // blade forward, edge down
  g.add(k); return g;
}
