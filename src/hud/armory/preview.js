// The weapon of the page « gun » in 3D, with its attachments and its camouflage. The mouse turns it by hand. The same renderer makes
// the pictures of the weapons as they are equipped, for the pages that show several (picture()).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { hdWeapons, wantWeapons } from '../../weapon/hdskin.js';
import { gunModel } from '../../weapon/gunmodel.js';
import { PHONE } from '../../core/device.js';

const PIC = PHONE ? [720, 276] : [1200, 460], KEPT = 40; // size of a picture, as the photos (scripts/menu/weapons.cjs); how many are kept

// the weapon in 3D, turning slowly; the mouse turns it by hand. Its own small renderer, made the first time the page opens, drawn only while it is.
// seen(): called once a weapon is on the canvas
export function createPreview(canvas, seen) {
  let R = null, dead = false, gun = null, want = null, running = false, yaw = 0, held = null, hold = 0;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), dpr = () => Math.min(2, devicePixelRatio), pics = new Map();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  function init() {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15; r.setPixelRatio(dpr());
    const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture; pm.dispose(); scene.environmentIntensity = 0.75;
    for (const [c, i, ...p] of [[0xfff0dc, 3, 2, 3, 2.5], [0x9fd4ff, 1.6, -3, 1, -2]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); scene.add(l); }
    const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20); R = { r, scene, cam };
  }
  function build(L) {
    gun?.removeFromParent(); gun = null; const m = R && gunModel(L, ...want); if (!m) return;
    const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
    m.position.copy(b.getCenter(new THREE.Vector3())).negate(); gun = new THREE.Group(); gun.add(m); gun.userData.size = s; R.scene.add(gun); seen();
  }
  // same view and same light as the photos of the menu, so that both can stand side by side
  function shoot(m) {
    const scene = R.studio ||= (() => { const s = new THREE.Scene(); s.environment = R.scene.environment; s.environmentIntensity = 0.75; for (const [c, i, ...p] of [[0xfff0dc, 3.2, -2.5, 3, -1], [0x9fd8ff, 2.2, 1.5, 2.5, 2]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(...p); s.add(l); } return s; })();
    scene.add(m); m.updateMatrixWorld(true);
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 20); cam.position.set(c.x - 4, c.y + 0.35, c.z - 0.9); cam.lookAt(c); cam.updateMatrixWorld();
    const v = new THREE.Vector3(), lo = new THREE.Vector2(9, 9), hi = new THREE.Vector2(-9, -9), M = new THREE.Matrix4(), [w, h] = PIC;
    m.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; M.multiplyMatrices(cam.matrixWorldInverse, o.matrixWorld); for (let i = 0; i < n; i += 5) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M); lo.min(v); hi.max(v); } });
    const k = Math.max(hi.y - lo.y, (hi.x - lo.x) * h / w) * 0.53, x = (lo.x + hi.x) / 2, y = (lo.y + hi.y) / 2;
    Object.assign(cam, { left: x - k * w / h, right: x + k * w / h, top: y + k, bottom: y - k }); cam.updateProjectionMatrix();
    R.r.setDrawingBufferSize(w, h, 1); R.r.toneMappingExposure = 1.25; R.r.render(scene, cam); const url = canvas.toDataURL('image/webp', 0.88);
    m.removeFromParent(); R.r.toneMappingExposure = 1.15; R.r.setPixelRatio(dpr()); R.r.clear(); return url;
  }
  const ready = () => { if (!R && !dead) try { init(); } catch (e) { dead = true; console.warn('[armory] preview', e); } return !!R; }; // no second WebGL context: the pages keep the photos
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
    show(...ask) { // weapon, camouflage, attachments
      if (gun && same(want, ask)) return; if (want?.[0] !== ask[0]) { gun?.removeFromParent(); gun = null; } want = ask;
      wantWeapons(); hdWeapons.then(L => { if (want !== ask || !R) return; const by = gun?.userData.by; build(L); if (gun) gun.userData.by = by || 0; });
    },
    // the same three -> promise of a picture (data URL), null when it cannot be made. The canvas must not be on screen
    async picture(...ask) {
      const key = JSON.stringify(ask); if (pics.has(key)) return pics.get(key);
      wantWeapons(); const L = await hdWeapons, m = L && ready() && gunModel(L, ...ask); if (!m) return null;
      if (pics.size >= KEPT) pics.delete(pics.keys().next().value); const url = shoot(m); pics.set(key, url); return url;
    },
    made: (...ask) => pics.get(JSON.stringify(ask)),
    run(alive) {
      if (!ready() || running) return; running = true;
      const loop = t => { if (!alive()) { running = false; return; } draw(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    },
  };
}
