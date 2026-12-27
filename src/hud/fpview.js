// First-person "through someone else's eyes" rig of the spectator FPS view (live view through a living teammate's eyes) and the killcam.
// The rig drives the camera (position, aim, FOV, bob, recoil) and a viewmodel of the actor's weapon (NV-4 / SR-8,
// same HD models and fit as the player's, weapon/hdskin.js) with ADS / sniper scope while it engages.
import { buildViewmodel, setLens } from '../weapon/viewmodel.js';
import { buildSniper } from '../weapon/sniper.js';
import { buildModel } from '../weapon/models/index.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { WEAPONS, MELEE } from '../weapon/index.js';
import { QUICK, gunAside, createQuickKnife } from '../weapon/quickknife.js';
import { createScope } from '../weapon/scope.js';
import { hdWeapons, skinViewmodel, aimFit } from '../weapon/hdskin.js';
import { setCamo } from '../weapon/camoskin.js';
import { withAttach } from '../weapon/attachments.js';
import { dress } from '../weapon/attachparts.js';
import { createArms, armHolds, hideKitHands } from '../weapon/arms.js';

export const FOV = 75, VM_FOV = 56, SCOPE_FOV = 20; // VM_FOV mirrors weapon/index.js (viewmodel projection)

export function createFpView(ctx, hudRoot) {
  const THREE = ctx.THREE;
  const vmRoot = new THREE.Group(); vmRoot.visible = false; ctx.camera.add(vmRoot);
  const mInv = new THREE.Matrix4();
  const arms = createArms(ctx, ctx.camera), ast = { h: new THREE.Vector3() }, blade = createQuickKnife(ctx.camera); // arms of the watched soldier's side
  let kits = null, scope = null;

  // attachments of the player's class (his own actions replayed); null = the bare weapon. Kits are shared: set at each new view.
  const wear = (id, K, att = null) => {
    K.att = att; const o = K.own; if (!o || (!att && !K.vm.dress)) return;
    K.def = withAttach(o.def, att); const { aim } = dress(K.vm, id, K.def.att, o.fit);
    K.ads = aim?.ads ?? o.ads; K.adsR = aim?.pitch ?? o.adsR; K.holds = armHolds(id, K.def, o.palm, o.fit);
  };
  // HD look, as the player's weapon (weapon/index.js): body swapped for the CC0 model, left hand on its handguard, aim on its
  // sight line. Applied once weapons.glb is loaded (the procedural kit shows until then).
  const skin = (id, K) => {
    hdWeapons.then(L => {
      const f = skinViewmodel(K.vm, ARSENAL[id]?.model || id, L); if (!f) return;
      if (f.palm) K.holds = armHolds(id, K.def, f.palm, f);
      const aim = aimFit(K.def, f);
      if (aim) { K.ads = aim.ads; K.adsR = aim.pitch; } else if (!K.def?.ads) K.ads = [0, -f.sightY, K.def?.adsZ ?? -0.15];
      K.own = { def: K.def, ads: K.ads, adsR: K.adsR, fit: f, palm: f.palm || new THREE.Vector3(...K.def.palm) }; wear(id, K, K.att); setCamo(K.vm, K.camo);
    }).catch(e => console.warn('[fpview] HD', id, e));
    return K;
  };
  // viewmodels built on first use (shared materials, own geometry)
  function getKits() {
    if (kits) return kits;
    kits = {};
    for (const [id, build] of [['rifle', buildViewmodel], ['sniper', buildSniper]]) {
      try {
        const vm = build(); vm.rifle.visible = false; vmRoot.add(vm.rifle);
        if (vm.magFresh) vm.magFresh.visible = false;
        kits[id] = skin(id, { vm, def: WEAPONS[id], ads: WEAPONS[id].ads, adsR: 0, holds: armHolds(id, WEAPONS[id], new THREE.Vector3(...WEAPONS[id].palm)) });
      } catch (e) { console.warn('[fpview] viewmodel', id, e); }
    }
    try { scope = createScope(); scope.el.style.zIndex = 'auto'; scope.el.classList.add('nv-fpscope'); hudRoot.parentNode?.insertBefore(scope.el, hudRoot); } catch { scope = null; }
    return kits;
  }

  // competitive arsenal viewmodels (weapon/models), built the first time a bot carrying one is watched
  function kitFor(id) {
    const K = getKits();
    if (K[id] !== undefined || !WEAPONS[id]?.model) return K[id] || null;
    K[id] = null;
    try {
      const vm = buildModel(id); vm.rifle.visible = false; vmRoot.add(vm.rifle);
      if (vm.magFresh) vm.magFresh.visible = false;
      const def = WEAPONS[id];
      K[id] = skin(id, { vm, def, ads: def?.ads || [0, -(vm.sightY || 0), def?.adsZ ?? -0.15], adsR: 0, holds: armHolds(id, def, new THREE.Vector3(...def.palm)) });
    } catch (e) { console.warn('[fpview] viewmodel', id, e); }
    return K[id];
  }
  // actor -> weapon id shown in first person (competitive: the bought weapon)
  const widOf = a => (a?.weaponId && (a.weaponId === 'rifle' || a.weaponId === 'sniper' || WEAPONS[a.weaponId]?.model) ? a.weaponId : a?.weapon === 'sniper' ? 'sniper' : 'rifle');
  const isScoped = S => S.wid === 'sniper' || !!S.kit?.def?.scope;

  // viewmodel point -> where it appears in the world (the viewmodel has its own projection, see weapon/index.js)
  function vmWorld(obj, out) {
    const cam = ctx.camera;
    cam.updateMatrixWorld(); obj.getWorldPosition(out);
    out.applyMatrix4(mInv.copy(cam.matrixWorld).invert());
    const k = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / Math.tan(THREE.MathUtils.degToRad(VM_FOV) / 2);
    out.x *= k; out.y *= k;
    return out.applyMatrix4(cam.matrixWorld);
  }

  // the player's own actions replayed: his attachments and his camouflage; anyone else has a bare weapon. Kits are shared: set at each new view
  const dressed = (wid, att, mine) => { const K = kitFor(wid) || getKits()[wid] || null; if (K) { K.camo = mine ? ctx.career?.camoOf(wid) : null; setCamo(K.vm, null); wear(wid, K, att); setCamo(K.vm, K.camo); } return K; };
  // per-view state (killcam replay or one spectated teammate)
  const newState = (wid, team = 'ATK', att = null, mine = false) => ({ wid, team, kit: dressed(wid, att, mine), ads: 0, kick: 0, kickYaw: 0, vmKick: 0, flashF: 0, bob: 0, bobAmp: 0, dip: 0, swing: -1, scoped: false });
  const swing = S => { S.swing = 0; };
  function show(S) { if (S?.kit) { S.kit.vm.rifle.visible = true; S.kit.vm.flash.visible = false; vmRoot.visible = true; } }
  function hide(S) {
    if (S?.kit) { S.kit.vm.rifle.visible = false; S.kit.vm.flash.visible = false; }
    vmRoot.visible = arms.group.visible = false; blade.hide(); scope?.setK(0);
    const cam = ctx.camera;
    const F = ctx.spectator?.shot?.fov ?? ctx.fovHip ?? FOV; if (cam.fov !== F) { cam.fov = F; cam.updateProjectionMatrix(); } // weapon.update owns the fov again from the next frame
  }

  // k: {x, y, z (feet), yaw, pitch, h (height), spd}; engaged: aiming target 0/1; reload: -1 or 0..1 (gun lowered)
  function drive(S, k, engaged, dt, reload = -1) {
    const cam = ctx.camera;
    const eh = Math.max(1.0, (k.h || 1.8) - 0.15);
    S.bobAmp += (Math.min(1, k.spd / 5) - S.bobAmp) * Math.min(1, dt * 6);
    S.bob += dt * (4 + k.spd * 1.6);
    S.kick *= Math.exp(-dt * 9); S.kickYaw *= Math.exp(-dt * 9); S.vmKick *= Math.exp(-dt * 16);
    S.ads += ((engaged && reload < 0 ? 1 : 0) - S.ads) * Math.min(1, dt * 10);
    S.dip += ((reload >= 0 ? Math.sin(Math.PI * Math.min(1, reload)) : 0) - S.dip) * Math.min(1, dt * 10);
    const sniper = isScoped(S), scopeK = sniper ? Math.min(1, Math.max(0, (S.ads - 0.55) / 0.4)) : 0;
    cam.position.set(k.x, k.y + eh + Math.sin(S.bob * 2) * 0.022 * S.bobAmp * (1 - S.ads), k.z);
    cam.up.set(0, 1, 0);
    cam.rotation.set(k.pitch + S.kick, k.yaw + S.kickYaw, 0, 'YXZ');
    const def = S.kit?.def || WEAPONS[S.wid]; S.kit?.vm.aimed?.(S.ads > 0.8); setLens(S.kit?.vm.aimed ? Math.min(1, Math.max(0, (S.ads - 0.7) * 4)) : 0);
    const F = ctx.fovHip || FOV; // menu Réglages « Champ de vision »
    let fov = F + ((def?.adsFov ?? F) - F) * (sniper ? Math.min(1, S.ads / 0.6) : S.ads);
    if (sniper) fov += ((def?.scopeFov ?? SCOPE_FOV) - fov) * scopeK;
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    scope?.setK(scopeK);
    // viewmodel: hip pose -> sight picture while engaging, bob while moving, kick on each shot, lowered while reloading
    if (S.kit) {
      const vm = S.kit.vm, B = def.base, R = def.brot, A = S.kit.ads || def.ads, a = S.ads, m = 1 - a, d = S.dip;
      vmRoot.visible = scopeK < 0.97;
      const bx = Math.sin(S.bob) * 0.011 * S.bobAmp * m, by = -Math.abs(Math.cos(S.bob)) * 0.009 * S.bobAmp * m;
      vmRoot.position.set(B[0] + (A[0] - B[0]) * a + bx, B[1] + (A[1] - B[1]) * a + by - d * 0.09, B[2] + (A[2] - B[2]) * a + S.vmKick * 0.035);
      vmRoot.rotation.set(R[0] * m + (S.kit.adsR || 0) * a + S.vmKick * 0.05 * m - d * 0.35, R[1] * m + Math.sin(S.bob * 0.5) * 0.008 * S.bobAmp * m, R[2] * m + d * 0.5);
      blade.hide(); const quick = S.swing >= 0 && !def.melee; // gun in hand: the blow of the other one
      if (quick) { S.swing += dt; if (S.swing > QUICK.end) S.swing = -1; else gunAside(S.swing, vmRoot); }
      else if (S.swing >= 0) { // blow of the knife, as the player's (weapon/index.js)
        const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
        const u = (S.swing += dt) / MELEE.swing, back = sm(0, 0.14, u) * (1 - sm(0.14, 0.34, u)), c = sm(0.12, 0.42, u) * (1 - sm(0.55, 1, u)), reach = Math.sin(Math.min(1, u / 0.6) * Math.PI);
        vmRoot.position.x += 0.07 * back - 0.34 * c; vmRoot.position.y += 0.07 * back + 0.03 * reach - 0.05 * c; vmRoot.position.z -= 0.17 * reach;
        vmRoot.rotation.x += 0.3 * back - 0.55 * c; vmRoot.rotation.y += 0.95 * c - 0.4 * back; vmRoot.rotation.z += 1.15 * c - 0.35 * back;
        if (u >= 1) S.swing = -1;
      }
      if (vm.flash.visible && --S.flashF < 0) vm.flash.visible = false;
      if (arms.ready(S.team)) { // reload seen by a spectator: the left hand goes down to the belt and back
        if (!vm.armed) { vm.armed = true; hideKitHands(vm); }
        ast.h.set(-0.12, -0.26, 0.2).multiplyScalar(d); ast.mag = Math.min(1, d * 2); ast.pouch = d;
        arms.pose(S.kit.holds, vmRoot, vm.rifle, ast); if (quick && S.swing >= 0) blade.pose(S.swing, arms, S.kit.holds, vmRoot, vm.rifle);
      }
      arms.group.visible = vmRoot.visible && !!vm.armed;
    }
    S.scoped = sniper && !vmRoot.visible;
    return scopeK;
  }

  // muzzle flash on the viewmodel + camera / gun recoil for one shot
  function fire(S) {
    const vm = S.kit?.vm, sniper = isScoped(S);
    if (vm && !S.scoped && !S.kit.def?.quiet) { vm.flash.visible = true; vm.flash.rotation.z = Math.random() * 6.28; vm.star.visible = Math.random() > 0.15; S.flashF = 2; }
    S.kick += sniper ? 0.05 : 0.012; S.kickYaw += (Math.random() - 0.5) * (sniper ? 0.01 : 0.006); S.vmKick = Math.min(1.5, S.vmKick + (sniper ? 1.4 : 0.8));
  }

  return { vmRoot, getKits, widOf, isScoped, vmWorld, newState, show, hide, drive, fire, swing, get scope() { return scope; } };
}
