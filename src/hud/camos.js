// « Camouflages » page of the menu: the weapon, its camouflages and the challenge of each, and the weapon in 3D wearing the one
// looked at (even locked). A click on one already won puts it on. Data: ctx.career (career/camos.js), look: weapon/camoskin.js.
import './camos.css';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ARSENAL } from '../weapon/arsenal.js';
import { hdWeapons, frameInv, splitMag } from '../weapon/hdskin.js';
import { camoModel, swatch } from '../weapon/camoskin.js';
import { bladeModel } from '../weapon/blades.js';
import { CAMO_WEAPONS, CAMOS, CATS, BLADES, camoCat, camoName } from '../career/camos.js';

const pic = id => `${import.meta.env?.BASE_URL ?? './'}assets/ui/weapons/${id}.webp`;
export const camosPage = `<section class="nv-page nv-camos" data-page="camos">
  <div class="arms"></div>
  <div class="main"><div class="show"><canvas></canvas><div class="tx" aria-live="polite"></div></div><div class="grid"></div></div>
</section>`;

export function createCamosUi(ctx, el) {
  const page = el.querySelector('.nv-camos'), arms = page.querySelector('.arms'), grid = page.querySelector('.grid'), text = page.querySelector('.tx');
  const C = ctx.career, view = preview(page.querySelector('canvas'));
  let weapon = null, looked = null; // camouflage shown: null = bare weapon

  arms.innerHTML = Object.entries(CATS).map(([c, n]) => { const l = CAMO_WEAPONS.filter(w => camoCat(w) === c); return l.length ? `<h3>${n}</h3>${l.map(w => `<button data-w="${w}"><img alt="" src="${pic(w)}"><b>${camoName(w)}</b><small></small></button>`).join('')}` : ''; }).join('');
  grid.innerHTML = `<button data-c=""><span class="sw none"></span><b>Aucun</b><small></small></button>${CAMOS.map(c => `<button data-c="${c.id}" class="${c.on ? 'rare' : ''}"><span class="sw"></span><b>${c.name}</b><small></small><i></i></button>`).join('')}`;
  const mark = (b, on) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); };

  function render() {
    if (!C.profile) return;
    weapon ||= ctx.weapon.loadout.primary;
    for (const b of arms.querySelectorAll('button')) { const w = b.dataset.w, n = C.profile.camos[w]?.won.length || 0; mark(b, w === weapon); b.querySelector('small').textContent = `${n} / ${CAMOS.length}`; }
    const list = C.camos(weapon), worn = list.find(c => c.on)?.id || null;
    for (const b of grid.children) {
      const c = list.find(c => c.id === b.dataset.c), won = !c || c.won, on = (c?.id || null) === worn;
      b.classList.toggle('worn', on); b.classList.toggle('off', !won); mark(b, (c?.id || null) === looked);
      b.querySelector('small').textContent = on ? 'Équipé' : won ? 'Débloqué' : `${c.n} / ${c.need}`;
      if (c) { const s = b.firstChild; if (!s.style.backgroundImage) s.style.backgroundImage = `url(${swatch(c.id)})`; b.querySelector('i').style.setProperty('--k', `${won ? 100 : c.n / c.need * 100}%`); }
    }
    const c = list.find(c => c.id === looked), on = looked === worn;
    text.innerHTML = `<div><h2>${camoName(weapon)}</h2><p class="n">${c ? c.name : 'Sans camouflage'}</p></div><div>${c ? `<p>${c.won ? 'Défi réussi : ' : 'Défi : '}${c.text}${c.won ? '' : ` (${c.n} sur ${c.need})`}</p>` : ''}<p class="st">${on ? (c ? 'Équipé sur cette arme' : '') : c && !c.won ? 'Pas encore débloqué' : ''}</p></div>`;
    view.show(weapon, looked);
  }
  const pick = w => { weapon = w; looked = C.camoOf(w); render(); };
  arms.addEventListener('click', e => { const b = e.target.closest('button'); if (b) pick(b.dataset.w); });
  grid.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; looked = b.dataset.c || null; C.wear(weapon, looked); render(); }); // wear() ignores a locked one
  // pointing at a camouflage describes nothing by itself: the choice is the click, the same with a gamepad
  ctx.events.on('career:profile', () => { looked = C.profile && weapon ? C.camoOf(weapon) : null; if (page.classList.contains('on')) render(); });
  return { open() { if (!C.profile) return; pick(weapon || ctx.weapon.loadout.primary); view.run(() => page.classList.contains('on') && page.offsetParent !== null); } };
}

// the weapon in 3D, turning slowly; the mouse turns it by hand. Its own small renderer, made the first time the page opens, drawn only while it is.
function preview(canvas) {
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
    m.position.copy(b.getCenter(new THREE.Vector3())).negate(); gun = new THREE.Group(); gun.add(m); gun.userData.size = s; R.scene.add(gun);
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
    show(w, c) { if (want && want[0] === w && want[1] === c && gun) return; const by = want?.[0] === w ? gun?.userData.by : 0; want = [w, c]; hdWeapons.then(L => { if (want[0] !== w || want[1] !== c || !R) return; build(L); if (gun) gun.userData.by = by || 0; }); },
    run(alive) {
      if (!R) try { init(); } catch (e) { console.warn('[camos] preview', e); return; } // no second WebGL context: the page works without the picture
      if (running) return; running = true;
      const loop = t => { if (!alive()) { running = false; return; } draw(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    },
  };
}
