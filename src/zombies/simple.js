// Stand-in look of the horde: box and cylinder zombies, shown only while the real models (look.js) are loading or if their
// files are missing. Same interface as look.js.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();
const _base = new THREE.Matrix4(), _torso = new THREE.Matrix4(), _head = new THREE.Matrix4(), _loc = new THREE.Matrix4(), _out = new THREE.Matrix4();
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
const rand = (a, b) => a + Math.random() * (b - a);

// Procedural grime texture (cloth + skin stains), tinted per instance with instanceColor.
function grimeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) {
    const v = 120 + Math.random() * 130 | 0, a = Math.random() * 0.35;
    g.fillStyle = `rgba(${v},${v * 0.92 | 0},${v * 0.85 | 0},${a})`;
    g.beginPath(); g.ellipse(Math.random() * 128, Math.random() * 128, rand(2, 14), rand(2, 9), Math.random() * 3, 0, 6.3); g.fill();
  }
  for (let i = 0; i < 14; i++) { // dark blood / mud streaks
    g.strokeStyle = `rgba(${40 + Math.random() * 40 | 0},10,8,${rand(0.25, 0.6)})`; g.lineWidth = rand(1, 4);
    g.beginPath(); const x = Math.random() * 128; g.moveTo(x, Math.random() * 60); g.lineTo(x + rand(-8, 8), 60 + Math.random() * 68); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function createSimpleLook(ctx, ZCFG) {
  const scene = ctx.scene;
  const map = typeof document !== 'undefined' ? grimeTexture() : null;
  const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1a1200, emissive: 0xffc23a, emissiveIntensity: 2.6 });
  const torsoG = new THREE.BoxGeometry(0.4, 0.62, 0.24, 2, 3, 1);
  { const p = torsoG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = 0.82 + (y + 0.31) * 0.42; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * (0.9 + (y + 0.31) * 0.2)); } torsoG.translate(0, 0.31, 0); torsoG.computeVertexNormals(); }
  const headG = new THREE.SphereGeometry(0.125, 12, 9); headG.scale(1, 1.18, 1.08);
  { const p = headG.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.04 && p.getZ(i) < 0) p.setZ(i, p.getZ(i) * 1.12); } // jaw
  headG.computeVertexNormals();
  const armG = new THREE.CylinderGeometry(0.058, 0.04, 0.66, 7, 2); armG.translate(0, -0.33, 0);
  const legG = new THREE.CylinderGeometry(0.085, 0.06, 0.95, 7, 2); legG.translate(0, -0.475, 0);
  const eyeG = new THREE.SphereGeometry(0.018, 6, 4);
  const mk = (geo, m, n) => {
    const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) im.setMatrixAt(i, _zero);
    if (m !== eyeMat) { im.setColorAt(0, new THREE.Color(1, 1, 1)); }
    im.count = 0; im.name = 'zombies'; scene.add(im); return im;
  };
  const M = { torso: mk(torsoG, mat, ZCFG.MAX), head: mk(headG, mat, ZCFG.MAX), arm: mk(armG, mat, ZCFG.MAX * 2), leg: mk(legG, mat, ZCFG.MAX * 2), eye: mk(eyeG, eyeMat, ZCFG.MAX * 2) };
  const meshes = Object.values(M);
  const SKIN = [[0.42, 0.48, 0.36], [0.5, 0.52, 0.42], [0.36, 0.42, 0.34], [0.55, 0.5, 0.44], [0.4, 0.4, 0.38]];
  const CLOTH = [[0.24, 0.28, 0.36], [0.36, 0.3, 0.24], [0.5, 0.48, 0.44], [0.42, 0.18, 0.16], [0.2, 0.24, 0.2], [0.62, 0.6, 0.55], [0.3, 0.3, 0.32]];
  const TROUSER = [[0.16, 0.18, 0.24], [0.3, 0.26, 0.2], [0.22, 0.22, 0.22], [0.34, 0.32, 0.26]];
  const col = new THREE.Color();
  function paint(z) {
    const s = SKIN[Math.random() * SKIN.length | 0], c = CLOTH[Math.random() * CLOTH.length | 0], tr = TROUSER[Math.random() * TROUSER.length | 0];
    const j = rand(0.85, 1.1);
    M.head.setColorAt(z.slot, col.setRGB(s[0] * j, s[1] * j, s[2] * j));
    M.torso.setColorAt(z.slot, col.setRGB(c[0] * j, c[1] * j, c[2] * j));
    for (let k = 0; k < 2; k++) {
      M.arm.setColorAt(z.slot * 2 + k, col.setRGB(s[0] * j * 0.95, s[1] * j * 0.95, s[2] * j * 0.95));
      M.leg.setColorAt(z.slot * 2 + k, col.setRGB(tr[0] * j, tr[1] * j, tr[2] * j));
    }
    for (const m of [M.head, M.torso, M.arm, M.leg]) m.instanceColor.needsUpdate = true;
  }
  function hide(z) {
    M.torso.setMatrixAt(z.slot, _zero); M.head.setMatrixAt(z.slot, _zero);
    for (let k = 0; k < 2; k++) { M.arm.setMatrixAt(z.slot * 2 + k, _zero); M.leg.setMatrixAt(z.slot * 2 + k, _zero); M.eye.setMatrixAt(z.slot * 2 + k, _zero); }
  }
  const part = (mesh, idx, parent, x, y, z, rx, ry, rz) => {
    _loc.makeRotationFromEuler(_e.set(rx, ry, rz, 'XYZ')); _loc.setPosition(x, y, z);
    _out.multiplyMatrices(parent, _loc); mesh.setMatrixAt(idx, _out); return _out;
  };
  // Pose one zombie: body hunched forward, arms reaching out, shambling run. fall (rad) tips it backward around the feet.
  function pose(z) {
    const sc = z.scale, ph = z.phase, run = Math.min(1, z.moveSpeed / 5);
    let fall = 0, lift = 0;
    if (z.state === 'dead') { const k = Math.min(1, z.t / 0.55); fall = 1.5 * k * k; lift = z.t > ZCFG.CORPSE ? -(z.t - ZCFG.CORPSE) * 0.9 : 0; }
    const bob = z.state === 'dead' ? 0 : Math.abs(Math.sin(ph)) * 0.06 * run;
    _q.setFromEuler(_e.set(fall * z.fallDir, z.yaw, fall * z.fallSide * 0.3, 'YXZ'));
    _base.compose(_v.set(z.position.x, z.position.y + lift + bob, z.position.z), _q, _s.set(sc, sc, sc));
    const hunch = z.state === 'dead' ? -0.1 : -0.32 - run * 0.18 + (z.flinch > 0 ? 0.35 : 0);
    const sway = Math.sin(ph * 0.5) * 0.12;
    _torso.multiplyMatrices(_base, _loc.makeRotationFromEuler(_e.set(hunch, sway * 0.5, sway, 'XYZ')).setPosition(0, 0.95, 0));
    M.torso.setMatrixAt(z.slot, _torso);
    const hd = part(M.head, z.slot, _torso, 0, 0.78, -0.02, 0.25 + Math.sin(ph * 0.7) * 0.1, Math.sin(ph * 0.31 + z.seed) * 0.35, z.tilt);
    _head.copy(hd); z.head.setFromMatrixPosition(_head);
    z.neck.setFromMatrixPosition(_loc.copy(_torso).multiply(_out.makeTranslation(0, 0.62, 0)));
    for (let k = 0; k < 2; k++) part(M.eye, z.slot * 2 + k, _head, k ? 0.045 : -0.045, 0.02, -0.112, 0, 0, 0);
    // arms: reaching forward, swinging when attacking
    let reach = 1.35, swing = 0;
    if (z.state === 'attack') { const k = z.swingT; swing = k < ZCFG.WINDUP ? -(k / ZCFG.WINDUP) * 0.9 : Math.max(0, 1 - (k - ZCFG.WINDUP) / 0.25) * 0.9 - 0.9 + 1.5 * Math.max(0, 1 - (k - ZCFG.WINDUP) / 0.3); }
    if (z.state === 'dead') reach = 0.4 + 0.6 * Math.min(1, z.t * 2);
    if (z.state === 'emerge') reach = 2.1;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, w = Math.sin(ph + k * Math.PI) * 0.22 * run + Math.sin(z.t * 3 + k * 2 + z.seed) * 0.08;
      part(M.arm, z.slot * 2 + k, _torso, s * 0.24, 0.56, 0, reach + w + swing * (k ? 1 : 0.85) - hunch * 0.5, 0, s * (0.12 + (k ? z.armOff : -z.armOff)));
    }
    // legs: pivot at the hips (base frame), stride from the run phase
    const stride = z.state === 'dead' ? 0.25 : z.state === 'attack' || z.state === 'emerge' ? 0.15 : 0.75 * run + 0.08;
    for (let k = 0; k < 2; k++) {
      const s = k ? 1 : -1, a = Math.sin(ph + k * Math.PI) * stride;
      part(M.leg, z.slot * 2 + k, _base, s * 0.11, 0.95, 0, a + (z.state === 'dead' ? 0.2 * s : 0), 0, s * 0.05);
    }
  }
  return {
    paint, hide, pose,
    commit() { for (const m of meshes) { m.count = m === M.arm || m === M.leg || m === M.eye ? ZCFG.MAX * 2 : ZCFG.MAX; m.instanceMatrix.needsUpdate = true; } },
    clear() { for (const m of meshes) { m.count = 0; m.instanceMatrix.needsUpdate = true; } },
    dispose() { for (const m of meshes) { scene.remove(m); m.dispose(); } },
  };
}
