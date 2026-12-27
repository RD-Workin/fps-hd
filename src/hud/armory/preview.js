// The weapon of the page « gun » in 3D, with a camouflage or bare. The mouse turns it by hand.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ARSENAL } from '../../weapon/arsenal.js';
import { hdWeapons, frameInv, splitMag } from '../../weapon/hdskin.js';
import { camoModel } from '../../weapon/camoskin.js';
import { bladeModel } from '../../weapon/blades.js';
import { BLADES } from '../../career/camos.js';

// the weapon in 3D, turning slowly; the mouse turns it by hand. Its own small renderer, made the first time the page opens, drawn only while it is.
// seen(): called once a weapon is on the canvas
export function createPreview(canvas, seen) {
  let R = null, gun = null, want = null, running = false, yaw = 0, held = null, hold = 0;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function init() {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setPixelRatio(Math.min(2, devicePixelRatio));
    const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose(); scene.environmentIntensity = 0.75;
    for (const [c, i, ...p] of [[0xfff0dc, 3, 2, 3, 2.5], [0x9fd4ff, 1.6, -3, 1, -2]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); }
    const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20); R = { r, scene, cam };
  }
  function build(L) {
    gun?.removeFromParent(); gun = null; const blade = !!BLADES[want[0]], src = !blade && L?.[ARSENAL[want[0]]?.model || want[0]]?.w; if (!(src || blade) || !R) return;
    const m = blade ? bladeModel(want[0], want[1]) : camoModel(src, want[1], frameInv(src), splitMag(src, ARSENAL[want[0]]?.model || want[0])), b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
    m.position.copy(b.getCenter(new THREE.Vector3())).negate(); gun = new THREE.Group(); gun.add(m); gun.userData.size = s; R.scene.add(gun); seen();
  }
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const s = R.r.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h) { R.r.setSize(w, h, false); R.cam.aspect = w / h; R.cam.updateProjectionMatrix(); } };
  function draw(t) {
    size(); if (!gun) { R.r.clear(); return; }
    if (!held && !still.matches && t > hold) yaw += 0.005;
    gun.rotation.y = Math.PI / 2 + Math.sin(yaw) * 0.55 + (gun.userData.by || 0); // barrel to the left, like the pictures
    const half = Math.tan(THREE.MathUtils.degToRad(R.cam.fov / 2)); const { y, z } = gun.userData.size, far = Math.max(z * 0.56 / (half * R.cam.aspect), y * 0.68 / half, z * 0.95); R.cam.position.set(0, far * 0.06, far); R.cam.lookAt(0, 0, 0);
    R.r.render(R.scene, R.cam);
  }
  canvas.addEventListener('pointerdown', e => { held = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (held === null || !gun) return; gun.userData.by = (gun.userData.by || 0) + (e.clientX - held) * 0.01; held = e.clientX; });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, () => { held = null; hold = performance.now() + 2500; });
  return {
    show(w, c) { if (want && want[0] === w && want[1] === c && gun) return; const by = want?.[0] === w ? gun?.userData.by : 0; if (want?.[0] !== w) { gun?.removeFromParent(); gun = null; } want = [w, c]; hdWeapons.then(L => { if (want[0] !== w || want[1] !== c || !R) return; build(L); if (gun) gun.userData.by = by || 0; }); },
    run(alive) {
      if (!R) try { init(); } catch (e) { console.warn('[camos] preview', e); return; } // no second WebGL context: the page keeps the photo of the weapon
      if (running) return; running = true;
      const loop = t => { if (!alive()) { running = false; return; } draw(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    },
  };
}
