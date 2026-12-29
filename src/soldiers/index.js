// HD soldiers (drop-in for bots/model.js SoldierModel). v4: one real, artist-made soldier per side (Microsoft Rocketbox,
// MIT; attackers in desert camouflage, defenders in navy tactical gear), team colour on both upper arms. Assets:
// public/assets/soldiers/soldier_{atk,def}.glb, built by scripts/gfx/soldier4 (same skeleton for both: the clips are in
// the attackers' file; 3 LODs, KTX2, meshopt). Layered animation: motion-captured walk / run / sprint (lower body,
// phase-synced, strafing by hips twist) + procedural upper body (combat stance, aim pitch, weapon placement, 2-bone arm
// IK and finger poses from hands.js, recoil, and a reload that depends on the weapon), death clip oriented away from the
// killer. While the assets load (or if they fail) the procedural model from bots/model.js is shown.
import { uniform } from '../core/teams.js';
import { PHONE } from '../core/device.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { track } from '../core/loading.js';
import { zombieAssets, zombieFragment, zombieMaterial, loadZombies } from '../zombies/look.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { SoldierModel as ProceduralSoldier, DIM, RIM_K } from '../bots/model.js';
import { createCrowd } from './crowd.js';
import { weapon3p, makeWeapon3p } from './weapons3p.js';
import { hdWeapons, ANCHOR } from '../weapon/hdskin.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { setTop, wpos, wquat, rotateWorld, setWorldQuat, solveIK } from './ik.js';
import { CURL, handRig, hold, copyHold, blendHold, handWorld, poseFingers, forearmTwist } from './hands.js';

export { DIM };
export const TEAM_COLORS = { ATK: 0xc8372d, DEF: 0x2f7fe0 };
// subtle team-coloured fresnel rim (readability pass, same idea as the procedural model); 0 disables
export const RIM_STRENGTH = 0.3; // integrator: raised for readability (user feedback "on identifie mal")
const RIM = { ATK: [0.95, 0.42, 0.16], DEF: [0.18, 0.42, 0.95], ZOM: [0.55, 0.95, 0.12] };
const ZOM_RIM = 0.55, ZOM_EYES = 6; // infected players: sickly green edge and bright eyes, they must be spotted at a glance
// m at the hip FOV (75 deg); scaled by the current FOV so a scoped view keeps the detail. LOD1 (14k tris) at 10 m is ~100 px
// tall at 1080p, LOD2 (3.7k) at 30 m ~40 px: no visible change, ~3x fewer skinned triangles in a crowded fight (perf pass).
export const LOD_DIST = [10, 30]; // m: LOD0 < 10 < LOD1 < 30 < LOD2
const TAN_HIP = Math.tan(THREE.MathUtils.degToRad(75) / 2);
// conservative culling sphere around a soldier (m): covers every clip incl. the death fall (body lying ~1.9 m long)
const CULL_R = 2.3, CULL_Y = 0.9;
// Animation LOD (40c40 pass, docs/PERF.md): a full pose (mixer + IK + ~130 matrices) only every `rate` frames, chosen from
// the FOV-corrected distance and visibility; soldiers are staggered (slot) so the work spreads evenly over the frames.
// In between, the posed skeleton is carried along with the root by one matrix per node (rigid move, no re-pose).
// [max distance m, frames] on screen; off-screen soldiers only show through their shadow.
// Big battles (more than CROWD soldiers in the match, e.g. 40c40) use the `crowd` table: LOD1 (10-30 m) is animated at 30 Hz too.
const STALE_DIST = 40; // m: beyond, an off-screen soldier's skeleton is not carried between poses (its shadow is far away)
export const POSE_RATE = {
  // off-screen beyond STALE_DIST (40 m) the skeleton is hidden (stale) and only its hitboxes follow: a full pose there only
  // refreshes the hitbox posture, so it runs at ~4-8 Hz (it is re-posed at once when it comes back into view)
  normal: { onscreen: [[LOD_DIST[1], 1], [60, 2], [110, 3], [Infinity, 4]], offscreen: [[12, 2], [STALE_DIST, 4], [Infinity, 8]] },
  crowd: { onscreen: [[LOD_DIST[0], 1], [45, 2], [90, 3], [Infinity, 4]], offscreen: [[12, 2], [STALE_DIST, 4], [Infinity, 16]] },
};
export const CROWD = 40;
export const CROWD_INSTANCING = true; // crowd.js: LOD2 soldiers drawn instanced in big battles
const SHADOW_FAR = 60; // m (camera distance, crowd only): beyond, no dynamic shadow
let SLOT = 0;
const _D = new THREE.Matrix4(), _inv = new THREE.Matrix4();
// carry(): the root only turns about y and moves, so D = newRoot * oldRoot^-1 is a yaw + translation. Premultiplying
// 68 node matrices by it with the generic 4x4 product was a third of the soldiers' pose time in 40c40: this form does
// 12 multiply-adds per matrix instead of 64 (falls back to the generic product if D is anything else).
function isYawMove(D) { const e = D.elements; return Math.abs(e[1]) + Math.abs(e[4]) + Math.abs(e[6]) + Math.abs(e[9]) + Math.abs(e[5] - 1) + Math.abs(e[3]) + Math.abs(e[7]) + Math.abs(e[11]) + Math.abs(e[15] - 1) < 1e-6; }
function yawPremul(M, D) {
  const d = D.elements, c = d[0], sn = d[8], ns = d[2], c2 = d[10], tx = d[12], ty = d[13], tz = d[14], m = M.elements;
  for (let k = 0; k < 16; k += 4) { const x = m[k], z = m[k + 2], w = m[k + 3]; m[k] = c * x + sn * z + tx * w; m[k + 1] += ty * w; m[k + 2] = ns * x + c2 * z + tz * w; }
}

// ---------------------------------------------------------------- asset loading (once)
let assetPromise = null, asset = null, loader = null, ktx2 = null;
const base = () => globalThis.__SOLDIER_BASE || './assets/soldiers/'; // the dev viewer overrides it
/** glTF loader for compressed characters (KTX2 textures, meshopt), shared with the zombies */
export const gltfLoader = renderer => (loader ||= new GLTFLoader().setKTX2Loader((ktx2 = new KTX2Loader().setTranscoderPath(base() + 'basis/').setWorkerLimit(PHONE ? 1 : 4).detectSupport(renderer))).setMeshoptDecoder(MeshoptDecoder));
export function preloadSoldiers(renderer) {
  if (assetPromise || !renderer) return assetPromise;
  const load = f => gltfLoader(renderer).loadAsync(base() + f, track(f));
  assetPromise = Promise.all([load('soldier_atk.glb'), load('soldier_def.glb')]).then(([a, d]) => { if (PHONE) { ktx2.dispose(); loader = null; } return (asset = prepare(a, d)); }).catch(e => { console.warn('[soldiers] HD model unavailable, procedural fallback', e); return null; });
  return assetPromise;
}

const sanitize = n => THREE.PropertyBinding.sanitizeNodeName(n);
const CLIPS = ['idle', 'walk', 'jog', 'sprint', 'cidle', 'cwalk', 'death'];
// metres travelled per locomotion cycle (clips are in place) and the speed at which each clip is fully weighted
const LOCO = { walk: { dist: 1.496, speed: 1.4 }, jog: { dist: 2.357, speed: 3.1 }, sprint: { dist: 3.504, speed: 5.8 }, cwalk: { dist: 2.0, speed: 1.3 } };
const LOOPS = ['idle', 'walk', 'jog', 'sprint', 'cidle', 'cwalk'];

// one team's soldier: materials (team rim light), LOD meshes, hands. The first-person arms ('Arms' mesh of the same file,
// weapon/arms.js) are split off the third-person model.
function prepareTeam(gltf, team, zombie = null) {
  const scene = gltf.scene; let base = null, lod2Body = null;
  scene.updateMatrixWorld(true);
  const armsScene = cloneSkinned(scene);
  for (const [root, keep] of [[scene, false], [armsScene, true]]) {
    const drop = []; root.traverse(o => { if (o.isMesh && /^Arms/.test(o.name) !== keep) drop.push(o); });
    for (const o of drop) o.removeFromParent();
  }
  const rim = new THREE.Color(...RIM[team]);
  scene.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    if (!base) { base = zombie ? zombieMaterial(zombie) : o.material; base.envMapIntensity = 0.8; base.side = THREE.FrontSide; }
    if (/LOD2/.test(o.name)) lod2Body = o;
  });
  const mat = base.clone();
  mat.onBeforeCompile = sh => {
    if (zombie) sh.fragmentShader = zombieFragment(sh.fragmentShader, { glow: ZOM_EYES });
    sh.uniforms.uRim = { value: rim }; sh.uniforms.uRimK = RIM_K;
    if (RIM_STRENGTH > 0) sh.fragmentShader = 'uniform vec3 uRim; uniform float uRimK;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>\n float rimF = pow(1.0 - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0.0, 1.0), 3.0);\n totalEmissiveRadiance += uRim * rimF * ${(zombie ? ZOM_RIM : RIM_STRENGTH).toFixed(2)} * uRimK * mix(0.12, 1.0, smoothstep(7.0, 26.0, length(vViewPosition)));`);
  };
  mat.customProgramCacheKey = () => (zombie ? 'infectedBody' : 'soldierBody');
  scene.traverse(o => { if (o.isMesh) o.material = mat; });
  // hands and forearms in the rest pose
  const tmp = cloneSkinned(scene), bone = n => tmp.getObjectByName(sanitize(n)); tmp.updateMatrixWorld(true);
  const hands = handRig(bone);
  for (const s of ['L', 'R']) {
    const f = bone(`DEF-forearm.${s}`), h = bone(`DEF-hand.${s}`);
    hands[s].rel = h.quaternion.clone(); hands[s].armAxis = h.position.clone().normalize(); // forearm axis, forearm space
    hands[s].lens = [bone(`DEF-upper_arm.${s}`).getWorldPosition(new THREE.Vector3()).distanceTo(f.getWorldPosition(new THREE.Vector3())), f.getWorldPosition(new THREE.Vector3()).distanceTo(h.getWorldPosition(new THREE.Vector3()))];
  }
  // head and neck looking straight ahead, in the body frame (the model faces +Z, the body -Z)
  const face = n => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI).multiply(bone(n).getWorldQuaternion(new THREE.Quaternion()));
  return { team, zombie: !!zombie, headRest: face('DEF-head'), neckRest: face('DEF-neck'), scene, armsScene, baseMat: base, hands, lod2Body, rimColor: RIM[team], rimK: RIM_K, rimStrength: RIM_STRENGTH };
}
function prepare(atk, def) {
  const A = { ATK: prepareTeam(atk, 'ATK'), DEF: prepareTeam(def, 'DEF'), crowds: new Map() }, clips = {};
  for (const n of CLIPS) { clips[n] = atk.animations.find(a => a.name === n); clips[n].tracks = clips[n].tracks.filter(t => !/DEF-(f_|thumb)/.test(t.name)); } // fingers: hands.js
  // death fall direction in the body frame
  const tmp = cloneSkinned(A.ATK.scene), mixer = new THREE.AnimationMixer(tmp), head = () => { tmp.updateMatrixWorld(true); return tmp.getObjectByName(sanitize('DEF-head')).getWorldPosition(new THREE.Vector3()); };
  mixer.clipAction(clips.death).play(); mixer.update(0); const h0 = head();
  mixer.update(clips.death.duration * 0.999); const d = head().sub(h0); // model frame (faces +Z) -> body frame (faces -Z): rotate PI around Y
  for (const t of ['ATK', 'DEF']) Object.assign(A[t], { clips, deathAngle: Math.atan2(-d.x, -d.z), crowds: A.crowds, all: A });
  return A;
}
// infected players (mode Infecté): the zombies' bodies on the soldiers' skeleton. Decided here from the side and the mode, so the
// bots, the killcam and the first-person arms all agree without being told
const isInfected = (team, ctx) => team === 'DEF' && ctx?.game?.mode === 'inf';
/** zombie body number i for a player of that side, null for a soldier (or while the zombies are loading) */
export function infectedBody(team, ctx, i = 0) {
  const Z = zombieAssets(); if (!asset || !Z || !isInfected(team, ctx)) return null;
  const all = (asset.infected ||= []), k = i % Z.types.length, t = Z.types[k];
  if (!all[k]) {
    all[k] = Object.assign(prepareTeam(t.gltf, 'ZOM', t.material), { clips: asset.ATK.clips, deathAngle: asset.ATK.deathAngle, crowds: asset.crowds, all: asset });
    if (k) all[k].armsScene = infectedBody(team, ctx, 0).armsScene; // only the first one has the finer first-person arms
  }
  return all[k];
}
/** HD assets once loaded (null before): { ATK, DEF }, used by the first-person arms */
export const soldierAssets = () => asset;

// ---------------------------------------------------------------- weapon holds (holder frame: metres, barrel -Z, up +Y,
// origin = top of the pistol grip), see hands.js. c = palm, f = hand direction, p = palm normal
const GRIP = hold([0.017, -0.036, 0.021], [0.1, -0.12, -1], [-1, 0.05, -0.3], 'trigger');
const STOCK = hold([0.02, -0.014, 0.015], [0.05, -0.5, -0.86], [-0.9, 0.35, -0.25], 'trigger'); // straight stock (SR-8): hand around its neck
const FIST = hold([0.017, -0.046, 0.016], [0.02, -0.1, -1], [-1, 0.02, -0.22], [50, 62, 30, 54, 66, 30, 56, 68, 32, 60, 68, 32, 30, 34, 26]); // knife
const SUPPORT = hold([-0.034, -0.046, -0.012], [0.42, -0.25, -0.87], [0.95, 0.12, 0.2], 'support');
const foreHold = p => hold([p.x - 0.006, p.y - 0.004, p.z + 0.01], [0.5, 0.12, -0.86], [0.35, 0.93, 0.05], 'hold');
const gripHold = g => hold([g.x - 0.016, g.y - 0.042, g.z + 0.012], [0.16, -0.05, -0.98], [0.98, 0.1, 0.16], 'support'); // around a vertical grip (attach3p.js)
const magHold = m => hold([m.x - 0.014, m.y - 0.045, m.z + 0.012], [0.3, 0.3, -0.9], [0.95, 0.25, 0.25], 'mag');
// magazine on the side of the weapon (ANCHOR.pull): held from below, palm up, halfway along
const _v0 = new THREE.Vector3(), sideMagHold = (m, d) => hold([m.x + d[0] * 0.07, m.y + d[1] * 0.07 - 0.02, m.z + 0.012], [0.5, 0.12, -0.86], [0.2, 0.97, 0.05], 'mag');
const BOLT = hold([0.05, 0.035, -0.005], [-0.25, 0.25, -0.93], [-0.85, -0.5, 0.1], 'pinch');
const POUCH = hold([-0.12, -0.3, 0.12], [0.5, -0.75, -0.3], [0.8, 0.5, 0.2], 'mag');
const PORT = hold([-0.004, -0.045, -0.1], [0.45, 0.3, -0.84], [0.35, 0.93, 0.1], 'pinch');
const smooth = (a, b, t) => { const x = Math.min(1, Math.max(0, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
// hand holds of a weapon and the way it is reloaded: 'mag' (magazine), 'shell' (one round at a time)
function holdsFor(t) {
  const d = ARSENAL[t.id] || {}, H = { right: t.melee ? FIST : ANCHOR[t.id]?.straight ? STOCK : GRIP, left: t.grip?.kind === 'grip' ? gripHold(t.grip.at) : t.pistol || !t.palm ? SUPPORT : foreHold(t.palm), reload: d.shell ? 'shell' : 'mag', bolt: d.bolt || (d.cat === 'sniper' ? 0.8 : 0), pump: d.pump || 0 };
  const pull = ANCHOR[t.id]?.pull;
  if (t.magRest) { H.mag = pull ? sideMagHold(t.magRest, pull) : magHold(t.magRest); H.below = copyHold(hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'mag'), H.mag); if (pull) H.below.c.addScaledVector(_v0.set(...pull).normalize(), 0.13); else H.below.c.y -= 0.13; }
  else { H.mag = PORT; H.below = PORT; }
  H.port = H.bolt ? hold([0.02, 0.075, -0.05], [0.2, -0.2, -0.95], [0.1, -1, 0], 'pinch') : PORT;
  return H;
}

// ---------------------------------------------------------------- small math helpers
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _wr = new THREE.Vector3();
const HL = hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax'), HR = hold([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax');
const Y = new THREE.Vector3(0, 1, 0);
const _frustum = new THREE.Frustum(), _pm = new THREE.Matrix4();
// Cheaper LODs for the passes that do not need the full mesh: the dynamic shadow refresh draws every soldier at LOD2
// (~36 texels tall in the 4096 map: same silhouette) and the half-res AO pre-pass at LOD1 at most. The world module calls
// the hooks in scene.userData.passHooks around those passes; the colour pass keeps the camera LOD.
const live = new Set();
// weapons.glb usually lands after the soldiers: those already armed swap the stand-in (the
// procedural model) for the real weapon right away instead of at the next round
hdWeapons.then(L => { if (L) for (const s of live) if (s.weaponId) s.setWeapon(s.weaponId, s.camo, s.att); });
function passLod(mode) {
  for (const s of live) {
    if (!s.root.parent?.parent) { live.delete(s); continue; } // disposed bot
    // shadow / AO passes also drop the magazine mesh (no visible effect)
    s.showLod(mode === 'shadow' ? 2 : mode === 'ao' ? Math.max(1, s.lod) : s.lod, !!mode);
    s.crowd?.pass(mode);
  }
}
// ---------------------------------------------------------------- one HD soldier
class HDSoldier {
  constructor(A, ctx) {
    this.A = A; this.ctx = ctx;
    this.root = new THREE.Group(); this.root.name = 'soldier';
    this.pivot = new THREE.Group(); this.pivot.rotation.y = Math.PI; this.root.add(this.pivot);
    this.model = cloneSkinned(A.scene); this.pivot.add(this.model);
    const by = n => this.model.getObjectByName(sanitize(n));
    this.b = {};
    for (const n of ['DEF-hips', 'DEF-spine.001', 'DEF-spine.002', 'DEF-spine.003', 'DEF-neck', 'DEF-head', 'DEF-upper_arm.L', 'DEF-forearm.L', 'DEF-hand.L',
      'DEF-upper_arm.R', 'DEF-forearm.R', 'DEF-hand.R', 'DEF-thigh.L', 'DEF-shin.L', 'DEF-foot.L', 'DEF-thigh.R', 'DEF-shin.R', 'DEF-foot.R'])
      this.b[n.slice(4)] = by(n);
    this.fingers = {}; for (const h of ['L', 'R']) this.fingers[h] = A.hands[h].joints.map(j => this.model.getObjectByName(j.name));
    this.curl = { L: new Float32Array(15), R: new Float32Array(15) };
    this.lods = [[], [], []];
    this.model.traverse(o => { if (o.isSkinnedMesh) this.lods[/LOD2/.test(o.name) ? 2 : /LOD1/.test(o.name) ? 1 : 0].push(o); });
    // weapon holder in the body frame (forward -Z, up +Y, origin = top of the pistol grip)
    this.holder = new THREE.Group(); this.root.add(this.holder);
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, 0.04, -0.62); this.holder.add(this.muzzle);
    this.mag = null; this.magWant = true; this.w3 = null; this.w3s = new Map(); this.wt = null; this.team = A.team; this.holds = null;
    // animation
    this.mixer = new THREE.AnimationMixer(this.model);
    this.act = {};
    for (const k of ['idle', 'walk', 'jog', 'sprint', 'cidle', 'cwalk']) {
      const a = this.mixer.clipAction(A.clips[k]); a.play(); a.setEffectiveWeight(0); this.act[k] = a;
    }
    this.act.death = this.mixer.clipAction(A.clips.death); this.act.death.setLoop(THREE.LoopOnce, 1); this.act.death.clampWhenFinished = true;
    this.phase = Math.random(); this.crouch = 0; this.ready = 1; this.recoil = 0; this.speedS = 0; this.twist = 0; this.blade = 0; this.cyc = -1; this.dead = false;
    this.model.updateMatrixWorld(true);
    this.armLen = { L: A.hands.L.lens, R: A.hands.R.lens };
    // hitbox proxies (same conventions as the procedural model: -Y runs along limbs, +Y up the torso/neck)
    const P = () => { const o = new THREE.Object3D(); o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; return o; };
    this.hips = P(); this.spine = P(); this.neck = P();
    this.arms = [-1, 1].map(s => ({ sh: P(), el: P(), side: s }));
    this.legs = [-1, 1].map(s => ({ th: P(), kn: P(), side: s }));
    this.meshes = this.lods.flat();
    this.lod = -1;
    // frustum culling (was off: every soldier was skinned and drawn in the colour, AO and shadow passes, even behind the
    // camera). Fixed sphere in each mesh's local frame, sized for any pose (computeBoundingSphere on a SkinnedMesh would
    // skin all vertices on the CPU).
    this.root.updateMatrixWorld(true);
    const c = new THREE.Vector3(0, CULL_Y, 0);
    for (const o of this.meshes) {
      const inv = new THREE.Matrix4().copy(o.matrixWorld).invert();
      o.boundingSphere = new THREE.Sphere(c.clone().applyMatrix4(inv), CULL_R / o.matrixWorld.getMaxScaleOnAxis());
      o.frustumCulled = true;
    }
    this.cullSphere = new THREE.Sphere(new THREE.Vector3(), CULL_R); // same as the meshes' culling spheres this.offscreen = false;
    this.deadPos = new THREE.Vector3(); this.settled = false; this.shown = -1;
    this.slot = SLOT++; this.tick = 0; this.dist = 0; this.rawDist = 0; this.skipDt = 0; this.cast = true;
    this.posedRoot = new THREE.Matrix4(); // root matrixWorld at the last full pose / carry (skeleton)
    this.proxyRoot = new THREE.Matrix4(); // same for the hitbox proxies (always carried)
    this.stale = false; // off-screen far soldier: skeleton left where it was, re-posed as soon as it comes into view
    this.nodes = []; this.root.traverse(o => o !== this.root && this.nodes.push(o));
    this.proxies = [this.hips, this.spine, this.neck, ...this.arms.flatMap(a => [a.sh, a.el]), ...this.legs.flatMap(l => [l.th, l.kn])];
    const hooks = ctx?.scene && (ctx.scene.userData.passHooks ||= []);
    if (hooks && !hooks.includes(passLod)) hooks.push(passLod);
    // instanced far crowd (one per scene, both teams)
    if (ctx?.scene && CROWD_INSTANCING && !A.zombie) {
      if (!A.crowds.has(ctx.scene)) A.crowds.set(ctx.scene, createCrowd(A.all, ctx.scene));
      this.crowd = A.crowds.get(ctx.scene);
      this.crowdBones = this.lods[2][0]?.skeleton.bones; if (!this.crowdBones) this.crowd = null;
    }
    this.inCrowd = false; this.enlist();
  }
  // in the scene (again): counted in the battle size, passes and far crowd (both lists drop the soldiers taken out)
  enlist() { live.add(this); this.crowd?.add(this); }

  // weapon in hand (weapons3p.js) and the way it is held
  setWeapon(id, camo = null, att = null) {
    this.weaponId = id; this.camo = camo; this.att = att; const t = weapon3p(id, camo, att);
    if (this.w3) this.w3.group.visible = false;
    this.wt = t; this.w3 = null; this.mag = null; this.holds = t ? holdsFor(t) : null; this.cyc = -1; this.stale = true; // posed again on the next frame
    if (t) {
      if (this.w3s.get(id)?.t !== t) { this.w3s.get(id)?.group.removeFromParent(); const w = makeWeapon3p(t); this.holder.add(w.group); this.w3s.set(id, w); this.nodes?.push(w.group); w.group.traverse(o => o !== w.group && this.nodes?.push(o)); }
      this.w3 = this.w3s.get(id); this.w3.group.visible = true;
      this.mag = this.w3.mag; this.magRest = t.magRest; this.muzzle.position.copy(t.muzzle);
    }
    this.magWant = true;
    if (this.mag) { this.mag.position.copy(this.magRest); this.mag.visible = this.lod < 2; }
    this.showLod(this.shown < 0 ? 0 : this.shown, this.lite, true);
  }
  reset() {
    this.dead = false; this.settled = false; this.act.death.stop(); this.pivot.rotation.y = Math.PI; this.recoil = 0;
    for (const k of LOOPS) this.act[k].reset().play();
    if (this.holder.parent !== this.root) this.root.add(this.holder);
    this.holder.visible = true;
    if (this.mag) { this.mag.position.copy(this.magRest); this.magWant = true; this.mag.visible = this.lod < 2; }
  }
  kill(fallYawLocal) {
    this.dead = true; this.settled = false; this.deadT = 0; this.drop = null;
    if (this.posed) { this.root.updateMatrixWorld(true); this.b['hand.R'].attach(this.holder); } // the weapon stays in the right hand
    else this.holder.visible = false;
    for (const k of LOOPS) this.act[k].stop(); // (puts the skeleton back in its rest pose)
    this.pivot.rotation.y = Math.PI + (fallYawLocal - this.A.deathAngle);
    const d = this.act.death; d.reset(); d.setEffectiveWeight(1); d.play();
    for (const h of ['L', 'R']) { this.curl[h].set(CURL.relax); poseFingers(this.A.hands[h], this.fingers[h], this.curl[h]); }
  }

  updateLod() {
    const cam = this.ctx?.camera; let l = 0;
    if (cam) {
      cam.getWorldPosition(_v1); const raw = _v1.distanceTo(this.root.position), d = raw * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) / TAN_HIP;
      l = d < LOD_DIST[0] ? 0 : d < LOD_DIST[1] ? 1 : 2; this.dist = d; this.rawDist = raw;
      // off-screen soldiers are posed at half rate like far ones (camera matrices of the last render: generous sphere)
      _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _frustum.setFromProjectionMatrix(_pm);
      this.cullSphere.center.copy(this.root.position).y += CULL_Y;
      this.offscreen = !_frustum.intersectsSphere(this.cullSphere);
    }
    // big battle: a visible LOD2 soldier beyond SHADOW_FAR (no dynamic shadow there anyway) is drawn by the instanced
    // crowd (crowd.js) instead of its own meshes; nearer ones keep their own meshes and shadow
    const inCrowd = !!this.crowd && this.ctx.scene.userData.crowdOff !== true && live.size > CROWD && l === 2 && this.rawDist > SHADOW_FAR && !this.offscreen;
    this.lod = l; if (l !== this.shown || inCrowd !== this.inCrowd) { this.inCrowd = inCrowd; this.showLod(l, false, true); }
    this.crowd?.touch();
    // big battles: soldiers far from the camera stop casting into the dynamic shadow refresh (fewer rects to repair, fewer
    // shadow draw calls; a 2 m figure's shadow at 60+ m is a few pixels)
    const cast = !(live.size > CROWD && this.rawDist > SHADOW_FAR);
    if (cast !== this.cast) { this.cast = cast; this.root.traverse(o => { if (o.isMesh) o.castShadow = cast; }); }
  }
  showLod(l, lite = false, force = false) {
    if (l < 0 || (l === this.shown && lite === this.lite && !force)) return;
    const changed = l !== this.shown; this.shown = l; this.lite = lite;
    const crowd = this.inCrowd && l === 2; // crowd: drawn instanced
    this.lods.forEach((arr, i) => arr.forEach(o => (o.visible = i === l && !crowd)));
    if (this.mag) this.mag.visible = this.magWant && !lite && l < 2; // magazine: not drawn beyond 30 m
    if (this.w3) { this.w3.group.visible = !crowd; this.w3.showLod(l === 0 && !lite); }
    if (changed) for (const o of this.lods[l]) if (o.bindMode === 'attached') o.bindMatrixInverse.copy(o.matrixWorld).invert();
  }

  /** s: {pos, yaw, pitch, speed, moveX, moveZ, crouch, ready, reload(-1|0..1), headYaw, fired, dt} */
  pose(s) {
    let dt = s.dt || 0; const r = this.root;
    r.position.copy(s.pos); r.rotation.y = s.yaw;
    this.updateLod();
    this.posed = true;
    // animation LOD: far / off-screen soldiers get a full pose every `rate` frames (staggered by slot); the skipped frames
    // carry the last pose along with the root (hitboxes follow too, so shots still land on the visible body)
    if (!this.dead) {
      const T = live.size > CROWD ? POSE_RATE.crowd : POSE_RATE.normal, tiers = this.offscreen ? T.offscreen : T.onscreen;
      let rate = 1; for (const [dm, n] of tiers) if (this.dist < dm) { rate = n; break; }
      const away = this.offscreen && this.dist > STALE_DIST;
      if (rate > 1 && (++this.tick + this.slot) % rate && !(this.stale && !away)) { this.skipDt += dt; this.carry(away); return; }
    }
    if (this.skipDt) { dt += this.skipDt; this.skipDt = 0; }
    if (this.dead) {
      // a corpse whose death clip has finished and that no longer moves keeps its matrices and hitboxes
      const still = this.act.death.paused && r.position.equals(this.deadPos) && r.rotation.y === this.deadYaw;
      if (still && this.settled) return;
      this.settled = still; this.deadPos.copy(r.position); this.deadYaw = r.rotation.y;
      this.mixer.update(dt); r.updateMatrixWorld(true); this.armsOnGround(); this.dropWeapon(dt); this.posedDone(); return;
    }
    const ek = k => 1 - Math.exp(-dt * k);
    this.crouch += ((s.crouch || 0) - this.crouch) * ek(10);
    this.ready += ((s.ready ?? 1) - this.ready) * ek(6);
    this.speedS += ((s.speed || 0) - this.speedS) * ek(10);
    this.recoil = Math.max(0, this.recoil - dt * 9); if (s.fired) this.recoil = Math.min(1, this.recoil + 0.55);
    // ---- locomotion weights (standing: idle/walk/jog/sprint, crouched: cidle/cwalk), shared phase
    const v = this.speedS, c = this.crouch;
    const wl = THREE.MathUtils.clamp;
    let wIdle = wl(1 - v / LOCO.walk.speed, 0, 1), wWalk, wJog, wSprint;
    if (v <= LOCO.walk.speed) { wWalk = 1 - wIdle; wJog = 0; wSprint = 0; }
    else if (v <= LOCO.jog.speed) { const t = (v - LOCO.walk.speed) / (LOCO.jog.speed - LOCO.walk.speed); wWalk = 1 - t; wJog = t; wSprint = 0; }
    else { const t = wl((v - LOCO.jog.speed) / (LOCO.sprint.speed - LOCO.jog.speed), 0, 1); wWalk = 0; wJog = 1 - t; wSprint = t; }
    const wcMove = wl(v / LOCO.cwalk.speed, 0, 1);
    const W = { idle: wIdle * (1 - c), walk: wWalk * (1 - c), jog: wJog * (1 - c), sprint: wSprint * (1 - c), cidle: (1 - wcMove) * c, cwalk: wcMove * c };
    const dist = (1 - c) * (wWalk * LOCO.walk.dist + wJog * LOCO.jog.dist + wSprint * LOCO.sprint.dist + (wIdle) * LOCO.walk.dist) + c * LOCO.cwalk.dist;
    // backpedal: play the cycle in reverse and twist the hips toward the opposite of the move dir
    const mx = s.moveX || 0, mz = s.moveZ || 0;
    let ang = v > 0.2 ? Math.atan2(-mx, -mz) : 0, dirSign = 1;
    if (Math.abs(ang) > Math.PI * 0.6) { ang -= Math.sign(ang) * Math.PI; dirSign = -1; }
    ang = wl(ang, -1.2, 1.2);
    this.twist += (ang - this.twist) * ek(8);
    this.phase = (this.phase + dirSign * dt * v / Math.max(0.5, dist) + 1) % 1;
    for (const k in W) {
      const a = this.act[k]; a.setEffectiveWeight(W[k]);
      a.time = (k === 'idle' || k === 'cidle') ? (a.time + dt) % a.getClip().duration : this.phase * a.getClip().duration;
    }
    this.mixer.update(0);
    r.updateWorldMatrix(true, false); setTop(r); // descendants are refreshed lazily (wm) until the full update below
    const B = this.b;
    // ---- lower body twist (strafe), upper body stays on the aim direction. Two-handed long guns: combat stance, left side
    // forward (feet too when standing still), head back on the target
    const rq = r.getWorldQuaternion(new THREE.Quaternion());
    const up = Y, turn = (b, a) => rotateWorld(b, _qa.setFromAxisAngle(up, a)), pistol = !!this.wt?.pistol;
    this.blade += ((this.wt?.melee ? -0.25 : pistol ? 0.14 : 0.5) * this.ready - this.blade) * ek(6);
    const hipsY = this.twist - this.blade * (0.35 + 0.5 * Math.max(0, 1 - v)), chestY = -this.blade;
    turn(B.hips, hipsY); turn(B['spine.001'], (chestY - hipsY) * 0.5); turn(B['spine.002'], (chestY - hipsY) * 0.3); turn(B['spine.003'], (chestY - hipsY) * 0.2);
    // ---- aim pitch through the spine (+ lean when running, crouch hunch)
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(rq);
    const run = wl((v - 3) / 2, 0, 1) * (1 - c);
    const breathe = Math.sin(performance.now() * 0.0021 + s.pos.x) * 0.01;
    const pitch = (s.pitch || 0) * this.ready;
    const lean = -0.1 * run - 0.08 * c - (this.A.zombie ? 0.2 : 0); // the infected are hunched
    const sp = (pitch + lean) / 3 + breathe - this.recoil * 0.02;
    for (const n of ['spine.001', 'spine.002', 'spine.003']) rotateWorld(B[n], new THREE.Quaternion().setFromAxisAngle(right, sp));
    // head on the target whatever the back does (leaning, crouched, bladed): brought back towards the aim direction
    for (const [b, k, rest] of [[B.neck, 0.5, this.A.neckRest], [B.head, 0.92, this.A.headRest]]) {
      const goal = _qh.setFromAxisAngle(right, pitch * 0.75 - 0.06 * this.ready).multiply(_qa.setFromAxisAngle(up, (s.headYaw || 0) * 0.8)).multiply(rq).multiply(rest);
      setWorldQuat(b, wquat(b, new THREE.Quaternion()).slerp(goal, k));
    }
    // ---- weapon placement in body frame, anchored to the shoulder line: stock in the right shoulder, sights at the eye
    const chest = r.worldToLocal(wpos(B.neck, new THREE.Vector3())), lr = 1 - this.ready, rl = s.reload ?? -1, h = this.holder, W3 = this.holds;
    if (this.wt?.melee) { // blade up in front of the right shoulder (seen from afar), thrown across the body at each blow
      if (s.fired) this.swing = 0; else if (this.swing >= 0 && (this.swing += dt / 0.45) >= 1) this.swing = -1;
      const u = this.swing ?? -1, up = u < 0 ? 0 : smooth(0, 0.18, u) * (1 - smooth(0.2, 0.5, u)), cut = u < 0 ? 0 : smooth(0.16, 0.5, u) * (1 - smooth(0.6, 1, u)), sway = Math.sin(this.phase * 6.283) * run * 0.06;
      h.position.set(chest.x + 0.24 + 0.06 * up - 0.34 * cut, chest.y - 0.24 - 0.12 * lr + 0.32 * up - 0.02 * cut + sway * 0.5, chest.z - 0.3 - 0.1 * up - 0.3 * cut + 0.08 * lr + sway);
      h.rotation.set(pitch * 0.6 + 0.65 - 1.5 * cut + 0.35 * up, 0.45 + 0.5 * cut, -0.9 + 1.8 * cut, 'YXZ');
    } else if (pistol) { // two-handed pistol: arms pushed out toward the target, gun near eye level on the centre line
      h.position.set(chest.x + 0.03 - 0.02 * lr, chest.y + 0.03 - 0.36 * lr, chest.z - 0.5 + 0.2 * lr + this.recoil * 0.04);
      h.rotation.set(pitch - 0.9 * lr + this.recoil * 0.2, 0.02 + 0.2 * lr, 0.05 * lr, 'YXZ');
    } else {
      h.position.set(chest.x + 0.1 - 0.04 * lr, chest.y - 0.02 - 0.2 * lr, chest.z - 0.33 + 0.05 * lr + this.recoil * 0.05);
      h.rotation.set(pitch - 0.75 * lr + this.recoil * 0.07, 0.03 + 0.6 * lr, 0.15 * lr, 'YXZ');
    }
    // ---- hands on the weapon (targets in its frame), moved by the reload, the bolt or the pump
    this.magWant = true; if (this.mag) this.mag.position.copy(this.magRest);
    if (W3) {
      copyHold(HL, W3.left); copyHold(HR, W3.right);
      if (rl >= 0) this.reloadPose(rl, h, W3);
      else if (W3.bolt || W3.pump) { // worked after each shot
        if (s.fired) this.cyc = -0.15; else if (this.cyc > -1) { this.cyc += dt / (W3.bolt || W3.pump); if (this.cyc >= 1) this.cyc = -1; }
        const c = this.cyc;
        if (c > 0 && W3.pump) HL.c.z += 0.085 * smooth(0, 0.4, c) * (1 - smooth(0.5, 0.9, c));
        else if (c > 0) this.workBolt(c, h);
      }
    }
    if (this.mag) this.mag.visible = this.magWant && this.lod < 2;
    h.updateMatrix(); h.matrixWorld.multiplyMatrices(r.matrixWorld, h.matrix);
    // ---- arms: IK to the wrists, part of the wrist twist in the forearm, hand orientation, fingers
    const hq = _qh.copy(rq).multiply(h.quaternion), RHx = this.A.hands, q = new THREE.Quaternion(), down = new THREE.Vector3(0, -1, 0);
    if (W3) for (const [s1, T, pole] of this.wt.melee ? [['R', HR, right.clone().multiplyScalar(0.55).add(down)]] : [['R', HR, right.clone().multiplyScalar(0.55).add(down)], ['L', HL, right.clone().multiplyScalar(-0.3).add(down)]]) {
      const R = RHx[s1], fa = B['forearm.' + s1]; handWorld(R, T, h.matrixWorld, hq, q, _wr);
      solveIK(B['upper_arm.' + s1], fa, B['hand.' + s1], _wr, pole, ...this.armLen[s1]);
      fa.quaternion.multiply(forearmTwist(wquat(fa, _qa), q, R.rel, R.armAxis, 0.6, _q2));
      setWorldQuat(B['hand.' + s1], q);
      if (this.lod < 2) { // fingers: only when their pose changes
        const c = this.curl[s1], t = T.curl; let diff = false; for (let i = 0; i < 15; i++) if (Math.abs(c[i] - t[i]) > 0.5) { diff = true; break; }
        if (diff) { c.set(t); poseFingers(R, this.fingers[s1], t); }
      }
    }
    setTop(null);
    r.updateMatrixWorld(true); this.posedDone();
  }
  // reload (k 0..1): the weapon comes up and rolls towards the soldier, the left hand does the work
  reloadPose(k, h, W3) {
    const tilt = smooth(0, 0.14, k) * (1 - smooth(0.8, 0.98, k));
    h.rotation.z += (this.wt.pistol ? 0.3 : 0.45) * tilt; h.rotation.x += 0.28 * tilt; h.position.y -= 0.03 * tilt; h.position.x -= 0.02 * tilt; if (this.wt.pistol) h.position.z += 0.14 * tilt;
    if (W3.reload === 'shell') { // one round at a time, from the pouch to the port
      const inK = smooth(0, 0.1, k) * (1 - smooth(0.9, 1, k)), u = (k * 7) % 1, away = smooth(0, 0.35, u) * (1 - smooth(0.4, 0.8, u));
      blendHold(HL, W3.port, inK); blendHold(HL, POUCH, away * inK * 0.85);
      if (W3.bolt) { const b = smooth(0, 0.08, k) * (1 - smooth(0.92, 1, k)); if (b > 0 && b < 1) blendHold(HR, BOLT, b * (1 - b) * 4); }
      return;
    }
    // magazine: grabbed, pulled out, stowed; a fresh one comes up, is seated; hand back
    if (k < 0.62) blendHold(HL, W3.mag, smooth(0, 0.1, k));
    blendHold(HL, W3.below, smooth(0.11, 0.18, k) * (1 - smooth(0.5, 0.58, k)));
    blendHold(HL, POUCH, smooth(0.18, 0.32, k) * (1 - smooth(0.36, 0.48, k)));
    if (k >= 0.62) { copyHold(HL, W3.mag); blendHold(HL, W3.left, smooth(0.64, 0.82, k)); }
    if (this.mag) {
      if (k > 0.1 && k < 0.6) this.mag.position.add(_v1.subVectors(HL.c, W3.mag.c));
      this.magWant = k < 0.32 || k > 0.36;
    }
    if (W3.bolt && k > 0.8) this.workBolt((k - 0.8) / 0.2, h);
  }
  // lying body: the death clip was captured on slimmer arms, elbows and hands would sink into the ground. Each joint that is
  // too low swings its bone back up (same length, same heading)
  armsOnGround() {
    const r = this.root, floor = r.matrixWorld.elements[13]; setTop(r); let moved = false;
    for (const s of ['L', 'R']) for (const [bone, tip, min] of [[this.b['upper_arm.' + s], this.b['forearm.' + s], 0.06], [this.b['forearm.' + s], this.b['hand.' + s], 0.05], [this.b['hand.' + s], this.fingers[s][5], 0.04]]) {
      const a = wpos(bone, _v1), d = wpos(tip, _v2).sub(a), len = d.length(), y = floor + min - a.y; if (d.y >= y - 1e-4 || y >= len) continue;
      d.divideScalar(len); const ny = y / len, h = Math.hypot(d.x, d.z), k = h > 1e-4 ? Math.sqrt(1 - ny * ny) / h : 0; if (!k) continue;
      rotateWorld(bone, _qa.setFromUnitVectors(d, _v3.set(d.x * k, ny, d.z * k))); moved = true;
    }
    setTop(null); if (moved) r.updateMatrixWorld(true);
  }
  // killed: the weapon leaves the hand as the body goes down and ends flat on the ground
  dropWeapon(dt) {
    const h = this.holder, D = this.drop; if (!h.visible) return;
    this.deadT += dt;
    if (!D) {
      if (this.deadT < 0.4 || h.parent === this.root) return;
      this.root.attach(h); const f = new THREE.Vector3(0, 0, -1).applyQuaternion(h.quaternion).setY(0); if (f.lengthSq() < 0.05) f.set(0.6, 0, -0.8);
      const z = f.normalize().negate(), y = new THREE.Vector3().crossVectors(z, Y); // on its side: the weapon's up axis lies in the ground plane
      this.drop = { t: 0, p: h.position.clone(), q: h.quaternion.clone(), g: new THREE.Quaternion().setFromRotationMatrix(_pm.makeBasis(Y, y.clone(), z)) };
      return;
    }
    D.t = Math.min(1, D.t + dt / 0.38); const k = D.t * D.t;
    h.position.copy(D.p); h.position.y += (0.035 - D.p.y) * k; h.position.x += 0.1 * D.t; h.quaternion.slerpQuaternions(D.q, D.g, D.t);
    h.updateMatrixWorld(true);
  }
  // bolt-action: the right hand leaves the grip, lifts the handle, pulls it back, pushes it home
  workBolt(c, h) {
    const reach = smooth(0, 0.16, c) * (1 - smooth(0.82, 1, c)), back = smooth(0.26, 0.44, c) * (1 - smooth(0.5, 0.68, c)), lift = smooth(0.14, 0.26, c) * (1 - smooth(0.68, 0.8, c));
    blendHold(HR, BOLT, reach); HR.c.z += 0.075 * back * reach; HR.c.y += 0.018 * lift * reach;
    h.rotation.z += 0.12 * reach; h.rotation.x += 0.03 * back;
  }
  posedDone() { this.posedRoot.copy(this.root.matrixWorld); this.proxyRoot.copy(this.root.matrixWorld); this.stale = false; this.root.visible = true; this.updateProxies(); }

  // rigid move of the posed skeleton with the root: D = newRoot * oldRoot^-1 applied to every world matrix (no re-pose).
  // skeleton=false (off-screen and far): only the hitboxes move; the skeleton is re-posed when the soldier comes into view.
  carry(away) {
    const r = this.root; r.updateMatrix();
    if (!r.matrix.equals(this.proxyRoot)) {
      _D.multiplyMatrices(r.matrix, _inv.copy(this.proxyRoot).invert()); this.proxyRoot.copy(r.matrix);
      const rigid = isYawMove(_D);
      for (const o of this.proxies) { if (rigid) yawPremul(o.matrixWorld, _D); else o.matrixWorld.premultiply(_D); o.matrix.copy(o.matrixWorld); }
    }
    // a stale skeleton is hidden (it would stay frozen where it left the view); only its far shadow disappears meanwhile
    if (away) { if (!this.stale && !r.matrix.equals(this.posedRoot)) { this.stale = true; r.visible = false; } return; }
    if (r.matrix.equals(this.posedRoot)) return;
    _D.multiplyMatrices(r.matrix, _inv.copy(this.posedRoot).invert());
    r.matrixWorld.copy(r.matrix); this.posedRoot.copy(r.matrix);
    if (isYawMove(_D)) for (const o of this.nodes) yawPremul(o.matrixWorld, _D);
    else for (const o of this.nodes) o.matrixWorld.premultiply(_D);
    // attached skinned meshes cancel their own transform (bindMatrixInverse = matrixWorld^-1): keep the visible LOD in step
    // (showLod refreshes the others when they get shown)
    for (const o of this.lods[this.shown] || this.meshes) if (o.bindMode === 'attached') o.bindMatrixInverse.copy(o.matrixWorld).invert();
  }

  // proxies for bot hitboxes: position at the joint, -Y along the limb (+Y for torso/neck)
  updateProxies() {
    const B = this.b, set = (o, p, yDir) => {
      const y = yDir.normalize(), x = _v3.set(0, 0, 1).cross(y); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
      const z = _v4.crossVectors(x, y);
      o.matrixWorld.makeBasis(x, y, z).setPosition(p); o.matrix.copy(o.matrixWorld);
    };
    const P = b => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); // matrices were fully updated just before
    const hips = P(B.hips), s3 = P(B['spine.003']), neck = P(B.neck), head = P(B.head);
    set(this.hips, hips, s3.clone().sub(hips));
    set(this.spine, hips.clone().setY(hips.y + 0.05), neck.clone().sub(hips));
    set(this.neck, head.clone().addScaledVector(head.clone().sub(neck).normalize(), -0.02), head.clone().sub(neck));
    for (const [i, s] of [[0, 'L'], [1, 'R']]) {
      // arms[0]/legs[0] = side -1 = left (procedural convention: x<0)... left side in body frame is -X
      const sh = P(B[`upper_arm.${s}`]), el = P(B[`forearm.${s}`]), ha = P(B[`hand.${s}`]);
      set(this.arms[i].sh, sh, sh.clone().sub(el)); set(this.arms[i].el, el, el.clone().sub(ha));
      const th = P(B[`thigh.${s}`]), kn = P(B[`shin.${s}`]), ft = P(B[`foot.${s}`]);
      set(this.legs[i].th, th, th.clone().sub(kn)); set(this.legs[i].kn, kn, kn.clone().sub(ft));
    }
  }
}

// ---------------------------------------------------------------- public drop-in facade
let VARIANT = 0;
export class SoldierModel {
  constructor(team, ctx) {
    this.team = team; this.ctx = ctx; this.variant = VARIANT++; // which zombie he becomes once infected
    this.root = new THREE.Group(); this.root.name = 'bot';
    this.impl = new ProceduralSoldier(team); this.root.add(this.impl.root);
    this.lastState = null; this.deadYaw = null;
    if (asset) this.upgrade(asset);
    else preloadSoldiers(ctx?.renderer)?.then(A => A && this.upgrade(A));
  }
  upgrade(A) {
    this.assets = A; const bodyA = this.body(), back = this.hd?.get(bodyA); // teams swap at half-time: the soldier of each side is kept
    const hd = back || new HDSoldier(bodyA, this.ctx); (this.hd ||= new Map()).set(bodyA, hd);
    this.root.remove(this.impl.root); this.impl = hd; this.root.add(hd.root); if (back) { hd.enlist(); hd.reset(); hd.posed = false; hd.stale = true; } this.applyWeapon();
    // Perf: pose() ends with a full matrix update of the soldier, so the renderer's per-pass scene.updateMatrixWorld()
    // (colour + AO passes) can skip the ~130 nodes of each soldier. The facade root itself never moves (identity).
    this.root.updateMatrixWorld(true); this.root.matrixWorldAutoUpdate = false;
    if (this.deadYaw !== null) { hd.kill(this.deadYaw); hd.mixer.update(5); }
    if (this.lastState) hd.pose({ ...this.lastState, dt: 0 });
    else hd.root.updateMatrixWorld(true);
  }
  body() { // the body to show: the side's soldier, or a zombie for an infected player
    if (isInfected(this.team, this.ctx) && !zombieAssets()) loadZombies(this.ctx.renderer)?.then(Z => Z && this.impl.A !== this.body() && this.upgrade(this.assets));
    return infectedBody(this.team, this.ctx, this.variant) || this.assets[uniform(this.team)];
  }
  get hips() { return this.impl.hips; } get spine() { return this.impl.spine; } get neck() { return this.impl.neck; }
  get arms() { return this.impl.arms; } get legs() { return this.impl.legs; } get muzzle() { return this.impl.muzzle; }
  get meshes() { return this.impl.meshes; }
  get isHD() { return this.impl instanceof HDSoldier; }
  setTeam(team) {
    const same = team === this.team; this.team = team;
    if (this.isHD ? this.impl.A !== this.body() : this.assets) this.upgrade(this.assets);
    else if (!same) this.impl.setTeam?.(team);
  }
  // id: 'rifle' | 'sniper' | an arsenal id (weapon/arsenal.js)
  setWeapon(id, camo = null, att = null) { this.weaponId = id; this.camo = camo; this.att = att; this.applyWeapon(); }
  applyWeapon() {
    const id = this.weaponId; if (!id) return;
    if (this.isHD) this.impl.setWeapon(id, this.camo, this.att);
    else this.impl.setWeapon?.(ARSENAL[id]?.cat === 'sniper' ? 'sniper' : 'rifle');
  }
  reset() { this.deadYaw = null; this.impl.reset(); if (!this.isHD && this.impl.gun) this.impl.gun.visible = true; }
  // the weapon fell to the ground (game/drops.js): the body no longer holds it
  hideWeapon() { if (this.isHD) this.impl.holder.visible = false; else if (this.impl.gun) this.impl.gun.visible = false; }
  kill(fallYawLocal) { this.deadYaw = fallYawLocal; this.impl.kill(fallYawLocal); }
  pose(s) { this.lastState = s; this.impl.pose(s); }
}
