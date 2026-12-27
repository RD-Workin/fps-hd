// Quick knife (every mode): a blow of the knife with the left hand, the gun stays in the right one. Timing, where the gun and
// the blade are at each moment, and the blade itself. Used by the player's weapon (index.js) and by the final killcam, which
// plays the blow again (hud/fpview.js). Range and damage are those of the Infecté knife: MELEE in index.js.
import * as THREE from 'three';
import { buildModel } from './models/index.js';
import { hideKitHands } from './arms.js';
import { setCamo } from './camoskin.js';

// s from the key press: window in which the blow lands, moment the gun can fire again, end of the movement, time between two blows
export const QUICK = { hitAt: 0.1, wall: 0.18, hitEnd: 0.27, busy: 0.5, end: 0.62, every: 1 };
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

/** the gun gives way to the right, muzzle down (added to its pose) */
export function gunAside(t, root) {
  const k = sm(0, 0.1, t) * (1 - sm(0.42, QUICK.end, t));
  root.position.x += 0.035 * k; root.position.y -= 0.045 * k; root.position.z += 0.05 * k;
  root.rotation.x -= 0.22 * k; root.rotation.y -= 0.42 * k; root.rotation.z -= 0.3 * k;
}

/** parent: the camera. The model is built by prepare() or at the first blow (materials shared with the guns) */
export function createQuickKnife(parent) {
  let vm = null, camo = null; const at = new THREE.Group(); at.visible = false; parent.add(at);
  return {
    prepare() { if (!vm) { vm = buildModel('knife'); at.add(vm.rifle); setCamo(vm, camo); } },
    /** camouflage of the blade (weapon/camoskin.js), null = bare */
    wear(id) { camo = id; if (vm) setCamo(vm, id); },
    hide() { at.visible = false; },
    /** after arms.pose(): blade across the view from left to right, left hand from the gun to the handle and back.
     *  kit: armHolds() of the gun, root / gun: its groups; hands: false while the soldiers' arms are not loaded */
    pose(t, arms, kit, root, gun, hands = true) {
      this.prepare(); at.visible = true;
      const back = sm(0.02, 0.09, t) * (1 - sm(0.09, 0.17, t)), c = sm(0.08, 0.25, t) * (1 - sm(0.36, 0.54, t)), reach = Math.sin(Math.min(1, t / 0.36) * Math.PI);
      const off = 1 - sm(0, 0.09, t) + sm(0.36, 0.5, t); // below the view
      at.position.set(-0.2 - 0.07 * back + 0.34 * c - 0.08 * off, -0.13 + 0.07 * back + 0.03 * reach - 0.05 * c - 0.36 * off, -0.42 - 0.17 * reach + 0.08 * off);
      at.rotation.set(-0.62 + 0.3 * back - 0.55 * c, -0.32 + 0.4 * back - 0.95 * c, -0.28 + 0.35 * back - 1.15 * c);
      if (!hands) return;
      if (!vm.armed) { vm.armed = true; hideKitHands(vm); }
      arms.stab(kit, root, gun, at, sm(0, 0.07, t) * (1 - sm(0.44, 0.58, t)));
    },
  };
}
