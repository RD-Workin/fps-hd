// How the horde looks: real zombie models (public/assets/zombies, built by scripts/gfx/zombie from Microsoft Rocketbox avatars),
// motion-captured runs, limps and falls, plus procedural layers (hunched back, head on the prey, arms reaching out, claw swipes).
// Up to 96 animated bodies in a handful of draw calls: every zombie's 20 bones are posed here on the CPU (no Object3D, no
// AnimationMixer) into one row of a float texture, and each type x level of detail is one instanced mesh that skins from it.
// Also loads the zombie bodies used by the soldiers' model for infected players (soldiers/index.js infectedBody).
// Interface (same as simple.js, used until the files are there): paint(z), hide(z), pose(z, dt, visible, distance), commit(), clear().
import * as THREE from 'three';
import { gltfLoader } from '../soldiers/index.js';
import { handRig, poseFingers } from '../soldiers/hands.js';

// two families, told apart at a glance: the infected players are fresh and bloody with yellow eyes, the horde is made of the
// drowned (blue-grey skin, weed, barnacles) with icy eyes
export const INFECTED = ['worker', 'nurse', 'tee', 'woman', 'builder', 'shorts'];
export const DROWNED = ['captain', 'docker', 'fisher', 'dress', 'girl', 'swimmer'];
const YELLOW = 'vec3(1.0, 0.62, 0.16)', ICE = 'vec3(0.04, 0.52, 1.0)';
const LOD_DIST = [8, 22], SHADOW_DIST = 32, SHADOW_MAX = 28, MAX = 96; // m at the hip FOV
const TAN_HIP = Math.tan(THREE.MathUtils.degToRad(75) / 2);
const EYE_GLOW = 3.2;
// bones kept (parents first); the fingers are baked into the hand as claws, the toes into the foot
const BONES = ['hips', 'spine.001', 'spine.002', 'spine.003', 'neck', 'head', 'shoulder.L', 'upper_arm.L', 'forearm.L', 'hand.L', 'shoulder.R', 'upper_arm.R', 'forearm.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'thigh.R', 'shin.R', 'foot.R'];
const NB = BONES.length, I = Object.fromEntries(BONES.map((n, i) => [n, i]));
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];
const CLAW = [18, 46, 34, 22, 52, 38, 26, 54, 38, 30, 50, 34, 14, 26, 20];
// metres travelled per cycle of each clip (they are played in place)
const CYCLE = { stagger: 2.04, limp: 1.3, limprun: 2.3, sprint: 3.5 };
const clean = n => THREE.PropertyBinding.sanitizeNodeName('DEF-' + n);

// ---------------------------------------------------------------- loading (once, on demand)
const TRIES = [0, 1000, 3000], pause = ms => new Promise(r => setTimeout(r, ms));
async function load(renderer, f) { // a dropped connection must not cost the models: three tries
  let err; for (const ms of TRIES) { if (ms) await pause(ms); try { return await gltfLoader(renderer).loadAsync('./assets/zombies/' + f + '.glb'); } catch (e) { err = e; } }
  throw err;
}
async function loadTypes(renderer, names) { // the files that did arrive are enough, whatever their number
  const got = await Promise.allSettled(names.map(n => load(renderer, n)));
  const types = got.flatMap((r, i) => { if (!r.value) { console.warn('[zombies] missing model', names[i], r.reason); return []; } let material; r.value.scene.traverse(o => { if (o.isMesh) material ||= o.material; }); return [{ name: names[i], gltf: r.value, material }]; });
  if (!types.length) throw new Error('no zombie model'); return types;
}
let infected = null, horde = null, assets = null;
/** the infected players' bodies: resolves to { types: [{ name, gltf, material }] }, null if none could be loaded (asked again next time) */
export function loadZombies(renderer) {
  return (infected ||= loadTypes(renderer, INFECTED).then(types => (assets = { types })).catch(e => { infected = null; console.warn('[zombies] infected bodies unavailable', e); return null; }));
}
export const zombieAssets = () => assets;
/** the horde: resolves to { types, clips }, null if it could not be loaded (asked again next time) */
export function loadHorde(renderer) {
  return (horde ||= Promise.all([load(renderer, 'clips'), loadTypes(renderer, DROWNED)]).then(([clips, types]) => ({ clips: bakeClips(clips), types })).catch(e => { horde = null; console.warn('[zombies] horde unavailable', e); return null; }));
}

// clips sampled at 30 Hz: local rotations of the kept bones (4 floats each) and the position of the hips
function bakeClips(gltf) {
  const out = {};
  for (const a of gltf.animations) {
    const n = Math.max(2, Math.round(a.duration * 30) + 1), q = new Float32Array(n * NB * 4), h = new Float32Array(n * 3);
    for (const t of a.tracks) {
      const [node, prop] = t.name.split(/\.(?=[^.]+$)/), b = BONES.findIndex(x => clean(x) === node); if (b < 0) continue;
      const it = t.createInterpolant();
      for (let f = 0; f < n; f++) {
        const v = it.evaluate(Math.min(a.duration, f / 30));
        if (prop === 'quaternion') q.set(v, (f * NB + b) * 4); else if (prop === 'position' && b === 0) h.set(v, f * 3);
      }
    }
    out[a.name] = { n, q, h, dur: a.duration };
  }
  return out;
}

// ---------------------------------------------------------------- one type: geometry on 20 bones, rest skeleton
function prepareType({ gltf, material }) {
  const scene = gltf.scene, meshes = [], node = n => scene.getObjectByName(clean(n)); scene.updateMatrixWorld(true);
  scene.traverse(o => { if (o.isSkinnedMesh && /LOD/.test(o.name)) meshes.push(o); }); meshes.sort((a, b) => a.name.localeCompare(b.name));
  const rest = BONES.map(n => node(n).position.clone()), restQ = BONES.map(n => node(n).quaternion.clone()), root = node('hips').parent.matrixWorld.clone();
  const M = meshes[0], sk = M.skeleton, invAt = new Map(sk.bones.map((b, i) => [b.name, sk.boneInverses[i].clone().multiply(M.bindMatrix)])), inv = BONES.map(n => invAt.get(clean(n)));
  // claws: the bend of every finger, seen from the hand
  const restHand = {}, rig = handRig(n => scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))), saved = [];
  for (const s of ['L', 'R']) {
    restHand[s] = node('hand.' + s).matrixWorld.clone(); const f = rig[s].joints.map(j => scene.getObjectByName(j.name)); f.forEach(o => saved.push([o, o.quaternion.clone()]));
    poseFingers(rig[s], f, CLAW);
  }
  scene.updateMatrixWorld(true);
  const claw = sk.bones.map(b => {
    const m = /DEF-?(f_|thumb).*([LR])$/.exec(b.name); if (!m) return null; const s = m[2];
    return new THREE.Matrix4().copy(restHand[s]).multiply(invAt.get(clean('hand.' + s))).invert().multiply(b.matrixWorld).multiply(invAt.get(b.name));
  });
  const slot = sk.bones.map(b => { let o = b; while (o && !BONES.some(n => clean(n) === o.name)) o = o.parent; return o ? BONES.findIndex(n => clean(n) === o.name) : 0; });
  for (const [o, q] of saved) o.quaternion.copy(q); scene.updateMatrixWorld(true);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), p2 = new THREE.Vector3(), n2 = new THREE.Vector3(), t = new THREE.Vector3(), nm = new THREE.Matrix3();
  const lods = meshes.map(m => {
    const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, J = g.attributes.skinIndex, W = g.attributes.skinWeight, c = P.count;
    const pos = new Float32Array(c * 3), nor = new Float32Array(c * 3), ji = new Uint8Array(c * 4), wt = new Float32Array(c * 4);
    for (let i = 0; i < c; i++) {
      v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); p2.set(0, 0, 0); n2.set(0, 0, 0); let s = 0;
      for (let k = 0; k < 4; k++) {
        const w = W.getComponent(i, k), j = J.getComponent(i, k), C = claw[j]; s += w; ji[i * 4 + k] = w > 0 ? slot[j] : 0; wt[i * 4 + k] = w;
        if (C) { p2.addScaledVector(t.copy(v).applyMatrix4(C), w); n2.addScaledVector(t.copy(n).applyMatrix3(nm.setFromMatrix4(C)), w); } else { p2.addScaledVector(v, w); n2.addScaledVector(n, w); }
      }
      if (s > 0) { p2.divideScalar(s); for (let k = 0; k < 4; k++) wt[i * 4 + k] /= s; } n2.normalize();
      p2.toArray(pos, i * 3); n2.toArray(nor, i * 3);
    }
    const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', g.attributes.uv); out.setAttribute('zBone', new THREE.BufferAttribute(ji, 4)); out.setAttribute('zWeight', new THREE.BufferAttribute(wt, 4)); out.setIndex(g.index); return out;
  });
  const hb = node('head').matrixWorld, skull = new THREE.Vector3().setFromMatrixPosition(hb).add(new THREE.Vector3(0, 0.09, 0.02)).applyMatrix4(hb.clone().invert()).toArray(); // middle of the head, bone space
  const axis = new Float32Array(NB * 3); // direction of each limb bone (towards its child), bone space
  for (const [b, c] of [['upper_arm.L', 'forearm.L'], ['forearm.L', 'hand.L'], ['upper_arm.R', 'forearm.R'], ['forearm.R', 'hand.R']]) rest[I[c]].clone().normalize().toArray(axis, I[b] * 3);
  return { lods, material, rest: Float32Array.from(rest.flatMap(r => r.toArray())), restQ: Float32Array.from(restQ.flatMap(r => r.toArray())), root, inv: inv.map(m => m.elements), axis, skull, hipY: rest[0].length() };
}

// ---------------------------------------------------------------- materials
/** eyes that glow (R of the ORM map) and per-instance outfit colour (B); `extra` GLSL is added to the emissive light */
export function zombieFragment(src, { tint = false, glow = EYE_GLOW, eyes = YELLOW, extra = '' } = {}) {
  return src.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (tint ? '\n diffuseColor.rgb *= mix(vec3(1.0), vTint, texelRoughness.b);' : ''))
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += ${eyes} * (texelRoughness.r * texelRoughness.r * ${glow.toFixed(2)});\n ${extra}`);
}
/** the glTF material: ORM is not a metalness map here */
export function zombieMaterial(m) { const o = m.clone(); o.metalness = 0; o.metalnessMap = null; o.roughness = 1; o.envMapIntensity = 0.75; o.side = THREE.FrontSide; o.transparent = false; o.depthWrite = true; o.alphaTest = 0.45; o.alphaToCoverage = false; return o; }
const SKIN_HEAD = `uniform highp sampler2D uBones; attribute float aSlot; attribute vec4 zBone; attribute vec4 zWeight;
mat4 zMat(float b) { int x = int(b + 0.5) * 3, y = int(aSlot + 0.5); vec4 a = texelFetch(uBones, ivec2(x, y), 0), c = texelFetch(uBones, ivec2(x + 1, y), 0), d = texelFetch(uBones, ivec2(x + 2, y), 0);
  return mat4(a.x, c.x, d.x, 0.0, a.y, c.y, d.y, 0.0, a.z, c.z, d.z, 0.0, a.w, c.w, d.w, 1.0); }
mat4 zSkin() { return zWeight.x * zMat(zBone.x) + zWeight.y * zMat(zBone.y) + zWeight.z * zMat(zBone.z) + zWeight.w * zMat(zBone.w); }
`;

// ---------------------------------------------------------------- small quaternion maths on plain arrays
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function mul(o, i, ax, ay, az, aw, bx, by, bz, bw) { o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; }
const V = [0, 0, 0];
function rot(q, i, x, y, z) { const a = q[i], b = q[i + 1], c = q[i + 2], w = q[i + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); V[0] = x + w * tx + b * tz - c * ty; V[1] = y + w * ty + c * tx - a * tz; V[2] = z + w * tz + a * ty - b * tx; return V; }

export function createLook(ctx, A) {
  const scene = ctx.scene, clips = A.clips, types = A.types.map(prepareType), group = new THREE.Group(); group.name = 'zombies'; group.matrixWorldAutoUpdate = false; scene.add(group);
  const data = new Float32Array(NB * 3 * 4 * MAX), tex = new THREE.DataTexture(data, NB * 3, MAX, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const uBones = { value: tex }, meshes = [], shadows = [], show = new Uint8Array(MAX), dist = new Float32Array(MAX), kind = new Uint8Array(MAX), tint = new Float32Array(MAX * 3).fill(1);
  const instanced = g0 => {
    const g = new THREE.InstancedBufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index);
    g.setAttribute('aSlot', new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); return g;
  };
  const balls = Array.from({ length: MAX }, () => new THREE.Sphere(new THREE.Vector3(), 1.3));
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = sh => { sh.uniforms.uBones = uBones; sh.vertexShader = SKIN_HEAD + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (zSkin() * vec4(transformed, 1.0)).xyz;'); }; depth.customProgramCacheKey = () => 'zombieDepth';
  const unseen = new THREE.ShaderMaterial({ colorWrite: false, depthWrite: false, depthTest: false, vertexShader: 'void main(){ gl_Position = vec4(0.0, 0.0, 2.0, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }' });
  for (const t of types) {
    const mat = zombieMaterial(t.material);
    mat.onBeforeCompile = sh => {
      sh.uniforms.uBones = uBones;
      sh.vertexShader = SKIN_HEAD + 'attribute vec3 aTint; varying vec3 vTint; mat4 zM;\n' + sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vTint = aTint; zM = zSkin(); objectNormal = mat3(zM) * objectNormal;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = (zM * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'varying vec3 vTint;\n' + zombieFragment(sh.fragmentShader, { tint: true, eyes: ICE });
    };
    mat.customProgramCacheKey = () => 'zombieHorde';
    t.mesh = t.lods.map(g => { const m = new THREE.Mesh(instanced(g), mat); m.name = 'zombies'; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = false; group.add(m); meshes.push(m); return m; });
    // shadow casters: the lightest body of the nearest zombies, drawn in the sun's map only
    const s = new THREE.Mesh(instanced(t.lods.at(-1)), unseen); s.name = 'zombie_shadows'; s.customDepthMaterial = depth; s.frustumCulled = false; s.castShadow = false; s.matrixAutoUpdate = false; s.userData.casters = []; group.add(s); shadows.push(s);
  }
  const hook = mode => { for (const m of meshes) m.visible = !mode && m.geometry.instanceCount > 0; }; // not in the AO pre-pass (it would not skin them)
  (scene.userData.passHooks ||= []).push(hook);

  // where the death clip falls, seen from the body (which faces +Z here)
  const dead = clips.death, W = new Float32Array(NB * 4), P = new Float32Array(NB * 3), Q = new Float32Array(NB * 4), HP = [0, 0, 0];
  const acc = [];
  function blend(list, T) { // weighted local rotations into Q, hips into HP
    Q.fill(0); HP[0] = HP[1] = HP[2] = 0;
    for (const [c, time, w] of list) {
      if (w <= 0.001) continue;
      const f = clamp(time, 0, 0.99999) * (c.n - 1), a = f | 0, k = f - a, i0 = a * NB * 4, i1 = i0 + NB * 4;
      for (let b = 0; b < NB * 4; b += 4) for (const [o, kw] of [[i0 + b, w * (1 - k)], [i1 + b, w * k]]) {
        const s = Q[b] * c.q[o] + Q[b + 1] * c.q[o + 1] + Q[b + 2] * c.q[o + 2] + Q[b + 3] * c.q[o + 3] < 0 ? -kw : kw;
        Q[b] += c.q[o] * s; Q[b + 1] += c.q[o + 1] * s; Q[b + 2] += c.q[o + 2] * s; Q[b + 3] += c.q[o + 3] * s;
      }
      for (let j = 0; j < 3; j++) HP[j] += (c.h[a * 3 + j] * (1 - k) + c.h[a * 3 + 3 + j] * k) * w;
    }
    for (let b = 0; b < NB * 4; b += 4) { const l = Math.hypot(Q[b], Q[b + 1], Q[b + 2], Q[b + 3]) || 1; Q[b] /= l; Q[b + 1] /= l; Q[b + 2] /= l; Q[b + 3] /= l; }
  }
  const turn = (b, x, y, z) => { // extra rotation of bone b about the body's axes (radians, small set of angles)
    const i = b * 4, h = 0.5; let s;
    if (x) { s = Math.sin(x * h); mul(W, i, s, 0, 0, Math.cos(x * h), W[i], W[i + 1], W[i + 2], W[i + 3]); }
    if (y) { s = Math.sin(y * h); mul(W, i, 0, s, 0, Math.cos(y * h), W[i], W[i + 1], W[i + 2], W[i + 3]); }
    if (z) { s = Math.sin(z * h); mul(W, i, 0, 0, s, Math.cos(z * h), W[i], W[i + 1], W[i + 2], W[i + 3]); }
  };
  const aim = (t, b, x, y, z, k) => { // limb bone b swung towards (x, y, z), body axes
    if (k <= 0) return; const i = b * 4, l = Math.hypot(x, y, z), d = rot(W, i, t.axis[b * 3], t.axis[b * 3 + 1], t.axis[b * 3 + 2]), ax = d[0], ay = d[1], az = d[2]; x /= l; y /= l; z /= l;
    let qx = ay * z - az * y, qy = az * x - ax * z, qz = ax * y - ay * x, qw = 1 + ax * x + ay * y + az * z; let n = Math.hypot(qx, qy, qz, qw); if (n < 1e-4) return;
    qx = qx / n * k; qy = qy / n * k; qz = qz / n * k; qw = qw / n * k + 1 - k; n = Math.hypot(qx, qy, qz, qw); mul(W, i, qx / n, qy / n, qz / n, qw / n, W[i], W[i + 1], W[i + 2], W[i + 3]);
  };
  const rootQ = types.map(t => new THREE.Quaternion().setFromRotationMatrix(t.root)), fk = (t, ti, layer) => {
    for (let b = 0; b < NB; b++) {
      const p = PARENT[b], i = b * 4, j = b * 3;
      if (p < 0) { const r = rootQ[ti]; mul(W, i, r.x, r.y, r.z, r.w, Q[0], Q[1], Q[2], Q[3]); const e = t.root.elements, k = t.hipY / clips.idle.h0; const x = HP[0] * k, y = HP[1] * k, z = HP[2] * k; P[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      else { mul(W, i, W[p * 4], W[p * 4 + 1], W[p * 4 + 2], W[p * 4 + 3], Q[i], Q[i + 1], Q[i + 2], Q[i + 3]); const v = rot(W, p * 4, t.rest[j], t.rest[j + 1], t.rest[j + 2]); P[j] = P[p * 3] + v[0]; P[j + 1] = P[p * 3 + 1] + v[1]; P[j + 2] = P[p * 3 + 2] + v[2]; }
      layer?.(b);
    }
  };
  clips.idle.h0 = Math.hypot(...types[0].rest.slice(0, 3));
  blend([[dead, 0, 1]]); fk(types[0], 0); const hx = P[I.head * 3], hz = P[I.head * 3 + 2]; blend([[dead, 1, 1]]); fk(types[0], 0);
  const deathAngle = Math.atan2(P[I.head * 3] - hx, P[I.head * 3 + 2] - hz);

  const body = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const api = {
    paint(z) {
      kind[z.slot] = (z.slot + (z.gen = (z.gen || 0) + 1) * 5) % types.length; col.setHSL(Math.random(), 0.32 * Math.random(), 0.5); const k = 1.5 + 0.7 * Math.random() - 0.5;
      tint.set([col.r * k + 0.12, col.g * k + 0.12, col.b * k + 0.12], z.slot * 3);
      z.cyc = Math.random(); z.near = 0; z.hurt = 0; z.lean = 0; z.fallTurn = null; z.style = Math.random(); z.limp = Math.random() ** 2 * 0.8; z.hand = Math.random() < 0.5 ? 0 : 1; z.poseT = -1;
    },
    hide(z) { show[z.slot] = 0; },
    pose(z, dt, visible, d) {
      const s = z.slot, ti = kind[s], t = types[ti], v = z.moveSpeed, isDead = z.state === 'dead'; show[s] = visible ? 1 : 2; dist[s] = d;
      acc.length = 0; let deadK = 0, y = 0, yaw = z.yaw + Math.PI;
      if (isDead) {
        deadK = ease(0, 0.16, z.t); y = z.t > 3.5 ? -(z.t - 3.5) * 0.75 : 0;
        if (z.fallTurn === null) z.fallTurn = z.fallYaw == null ? 0 : wrap(z.fallYaw - yaw - deathAngle) * 0.9;
        yaw += z.fallTurn * ease(0, 0.45, z.t); acc.push([dead, Math.min(1, 0.04 + z.t * 1.35 / dead.dur), deadK]);
      }
      if (deadK < 1) {
        const run = ease(2.4, 5.2, v), go = ease(0.15, 1.1, v), L = z.limp * (1 - 0.45 * ease(6, 9, v)), k = 1 - deadK, slow = go * (1 - run);
        const len = CYCLE.stagger * slow + (CYCLE.limprun * L + CYCLE.sprint * (1 - L)) * run + (1 - go); if (!isDead) z.cyc = (z.cyc + dt * Math.max(v, z.state === 'emerge' ? 1.6 : 0) / Math.max(0.8, len)) % 1;
        acc.push([clips.idle, (z.t * 0.35 + z.seed) % 1, (1 - go) * k], [z.style < 0.5 ? clips.stagger : clips.limp, z.cyc, slow * k], [clips.limprun, z.cyc, run * L * k], [clips.sprint, z.cyc, run * (1 - L) * k]);
      }
      blend(acc);
      // ---- layers: hunched and swaying, eyes on the prey, arms out when it is close
      const alive = 1 - deadK, ph = z.cyc * Math.PI * 2, e1 = Math.sin(z.t * 2.3 + z.seed * 5), e2 = Math.sin(z.t * 3.7 + z.seed * 9), ez = 1 - Math.exp(-dt * 7);
      z.near += ((z.td < 7 || z.state === 'attack' ? 1 : 0) - z.near) * ez; z.hurt += ((z.flinch > 0 ? 1 : 0) - z.hurt) * (1 - Math.exp(-dt * 22));
      const atk = z.state === 'attack', c = z.swingT, up = atk ? ease(0, 0.3, c) * (1 - ease(0.31, 0.44, c)) : 0, hit = atk ? ease(0.31, 0.43, c) * (1 - ease(0.52, 0.73, c)) : 0, climb = z.state === 'emerge' ? 1 : 0;
      const lean = (0.30 + 0.16 * (z.style - 0.5) + 0.10 * ease(3, 8, v) - 0.34 * up + 0.42 * hit + 0.35 * climb - 0.75 * z.hurt) * alive, twist = ((z.hand ? 1 : -1) * (0.45 * up - 0.55 * hit) + 0.12 * e1 + 0.35 * z.hurt * Math.sin(z.seed * 31)) * alive, sway = (0.09 * Math.sin(ph) + 0.07 * e2 + z.tilt * 0.3) * alive;
      const both = z.style < 0.42, reach = clamp(Math.max(both ? 0.92 : z.style < 0.75 ? 0.15 : 0, z.near), 0, 1) * alive;
      fk(t, ti, b => {
        if (isDead && (b === 7 || b === 8 || b === 11 || b === 12)) { // lying: elbows and wrists stay above the ground
          const j = (b + 1) * 3, v = rot(W, b * 4, t.rest[j], t.rest[j + 1], t.rest[j + 2]), dx = v[0], dy = v[1], dz = v[2], low = 0.065 - P[b * 3 + 1]; if (dy < low) aim(t, b, dx, low, dz, 1);
        }
        if (b >= 1 && b <= 3) turn(b, lean * b / 6, twist * b / 6, sway * b / 6);
        else if (b === 4) turn(b, -lean * 0.42, -twist * 0.45, z.tilt * 0.5 * alive);
        else if (b === 5) turn(b, (-lean * 0.50 + 0.10 * e2 - 0.25 * hit) * alive, (-twist * 0.45 + 0.18 * e1) * alive, (z.tilt * 0.9 + 0.08 * e2) * alive);
        else if (b === 7 || b === 11 || b === 8 || b === 12) {
          const sd = b < 10 ? 1 : -1, main = (b < 10) === !z.hand, fore = b === 8 || b === 12, w = Math.sin(ph + (sd > 0 ? 0 : 2.4)) * 0.16 + (sd > 0 ? e1 : e2) * 0.10 + z.armOff * sd, u = up * (main ? 1 : 0.55), h = hit * (main ? 1 : 0.75);
          const k = Math.max(both || z.style >= 0.75 || main ? reach : reach * z.near * 0.9, atk ? 0.95 : 0, climb * 0.95);
          if (!fore) aim(t, b, sd * (0.30 + 0.45 * u - 0.45 * h), -0.12 + w + 1.05 * u - 0.55 * h + 0.75 * climb, 1 - 0.75 * u, k);
          else aim(t, b, sd * (-0.10 + 0.15 * u - 0.45 * h), 0.12 + w * 1.4 + 0.9 * u - 0.75 * h + 0.35 * climb, 1 - 0.55 * u, k);
        } else if (b === 9 || b === 13) turn(b, (0.35 * reach - 0.5 * up + 0.35 * hit) * alive, 0, 0);
      });
      _q.setFromAxisAngle(Y, yaw); body.compose(_s.copy(z.position).setY(z.position.y + y), _q, Sv.setScalar(z.scale)); const B = body.elements;
      const row = s * NB * 12;
      for (let b = 0; b < NB; b++) {
        const i = b * 4, x = W[i], y1 = W[i + 1], z1 = W[i + 2], w = W[i + 3], m = t.inv[b], px = P[b * 3], py = P[b * 3 + 1], pz = P[b * 3 + 2];
        const r0 = 1 - 2 * (y1 * y1 + z1 * z1), r1 = 2 * (x * y1 - z1 * w), r2 = 2 * (x * z1 + y1 * w), r3 = 2 * (x * y1 + z1 * w), r4 = 1 - 2 * (x * x + z1 * z1), r5 = 2 * (y1 * z1 - x * w), r6 = 2 * (x * z1 - y1 * w), r7 = 2 * (y1 * z1 + x * w), r8 = 1 - 2 * (x * x + y1 * y1);
        for (let r = 0; r < 3; r++) { // row r of body * bone * inverse bind
          const a = B[r], g = B[4 + r], h = B[8 + r], n0 = a * r0 + g * r3 + h * r6, n1 = a * r1 + g * r4 + h * r7, n2 = a * r2 + g * r5 + h * r8, n3 = a * px + g * py + h * pz + B[12 + r], o = row + b * 12 + r * 4;
          data[o] = n0 * m[0] + n1 * m[1] + n2 * m[2]; data[o + 1] = n0 * m[4] + n1 * m[5] + n2 * m[6]; data[o + 2] = n0 * m[8] + n1 * m[9] + n2 * m[10]; data[o + 3] = n0 * m[12] + n1 * m[13] + n2 * m[14] + n3;
        }
      }
      balls[s].center.set(P[0], P[1], P[2]).applyMatrix4(body);
      // hit zones: middle of the skull, base of the neck
      const hv = rot(W, I.head * 4, t.skull[0], t.skull[1], t.skull[2]); z.head.set(P[I.head * 3] + hv[0], P[I.head * 3 + 1] + hv[1], P[I.head * 3 + 2] + hv[2]).applyMatrix4(body); z.neck.set(P[I.neck * 3], P[I.neck * 3 + 1], P[I.neck * 3 + 2]).applyMatrix4(body);
    },
    // draw lists of this frame: every visible zombie at its level of detail, the nearest ones in the shadow map
    commit() {
      const zoom = Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov) / 2) / TAN_HIP, near = [];
      for (const m of meshes) m.geometry.instanceCount = 0; for (const s of shadows) { s.geometry.instanceCount = 0; s.userData.casters.length = 0; }
      const add = (m, s) => { const g = m.geometry, i = g.instanceCount++; g.attributes.aSlot.array[i] = s; g.attributes.aTint.array.set(tint.subarray(s * 3, s * 3 + 3), i * 3); };
      for (let s = 0; s < MAX; s++) {
        if (!show[s]) continue; const d = dist[s] * zoom;
        if (show[s] === 1) add(types[kind[s]].mesh[d < LOD_DIST[0] ? 0 : d < LOD_DIST[1] ? 1 : 2], s);
        if (dist[s] < SHADOW_DIST) near.push(s);
      }
      near.sort((a, b) => dist[a] - dist[b]); if (near.length > SHADOW_MAX) near.length = SHADOW_MAX;
      for (const s of near) { const m = shadows[kind[s]]; add(m, s); m.userData.casters.push(balls[s]); }
      for (const m of [...meshes, ...shadows]) { const g = m.geometry, n = g.instanceCount; m.visible = n > 0; if (!n) continue; for (const k of ['aSlot', 'aTint']) g.attributes[k].needsUpdate = true; }
      for (const s of shadows) s.castShadow = s.visible;
      tex.needsUpdate = true;
    },
    clear() { show.fill(0); this.commit(); },
    dispose() { scene.remove(group); const h = scene.userData.passHooks; h.splice(h.indexOf(hook), 1); tex.dispose(); for (const m of [...meshes, ...shadows]) m.geometry.dispose(); },
    get stats() { return meshes.reduce((a, m) => { const n = m.geometry.instanceCount; if (n) { a.draws++; a.tris += n * m.geometry.index.count / 3; } return a; }, { draws: 0, tris: 0 }); },
  };
  const Sv = new THREE.Vector3();
  return api;
}
