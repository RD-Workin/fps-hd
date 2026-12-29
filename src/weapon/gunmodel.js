// A weapon as the player carries it, for the menus (hud/armory/preview.js): HD body, attachments and camouflage, without hands.
// gunModel(L, id, camo, att) -> group with ordinary materials, barrel -Z, or null without the HD models. L = hdWeapons.
import * as THREE from 'three';
import { ARSENAL } from './arsenal.js';
import { BLADES } from '../career/camos.js';
import { frameInv, splitMag, skinViewmodel } from './hdskin.js';
import { camoModel, setCamo } from './camoskin.js';
import { bladeModel, plain } from './blades.js';
import { fitAttach } from './attachments.js';
import { dress } from './attachparts.js';

// the attachments are placed by attachparts.js on a first person kit: the smallest one it accepts, a body and a left hand to be replaced
export function kit() {
  const vm = { rifle: new THREE.Group(), mag: new THREE.Group(), leftHand: new THREE.Group(), muzzle: new THREE.Object3D() }, box = () => new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01), new THREE.MeshBasicMaterial());
  vm.leftHand.add(box()); vm.rifle.add(box(), vm.mag, vm.leftHand, vm.muzzle); return vm;
}
const glasses = new Map(); // coated lenses: seen from outside here, never through
const glass = m => glasses.get(m) || glasses.set(m, Object.assign(plain(m).clone(), { opacity: 0.55 })).get(m);

export function gunModel(L, id, camo = null, att = null) {
  if (BLADES[id]) return bladeModel(id, camo);
  const model = ARSENAL[id]?.model || id, src = L?.[model]?.w, worn = fitAttach(id, att); if (!src) return null;
  if (!Object.values(worn).some(Boolean)) return camoModel(src, camo, frameInv(src), splitMag(src, model));
  const vm = kit(), fit = skinViewmodel(vm, model, L); dress(vm, id, worn, fit);
  vm.leftHand.removeFromParent();
  const off = []; // reticles and red dots are only seen by the eye behind them
  vm.rifle.traverse(o => { if (!o.isMesh) return; if (!o.material.isMeshStandardMaterial) off.push(o); else o.material = o.material.transparent ? glass(o.material) : plain(o.material); });
  for (const o of off) o.removeFromParent();
  setCamo(vm, camo); return vm.rifle;
}
