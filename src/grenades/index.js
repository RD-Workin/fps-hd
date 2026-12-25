// Grenades module: frag, smoke (fumigène) and flash grenades, throwing knife and tactical beacon, for the player and the bots. See docs/decisions/grenades.md.
import { createArms } from '../weapon/arms.js';
import { hold as holdOf, copyHold, blendHold, CURL } from '../soldiers/hands.js';
import { friends } from '../core/teams.js';
// ctx.grenades = {
//   busy (player is holding / throwing one), clouds, inventory(actor) -> {frag, smoke, flash, knife, beacon} (only the kinds of his kit), blocksSight(a, b) -> bool,
//   smokeAt(p) -> 0..1, throwFrom(actor, kind, vel), solveThrow(actor, kind, target, opts) -> {vel, yaw, pitch} | null,
//   teamReady(team, kind, gap), blindness(actor) -> 0..1, update(dt)
// }
// Events: 'grenade:pin' {actor, kind}, 'grenade:throw' {actor, kind, pos}, 'grenade:bounce' {pos, kind, speed},
//         'knife:stick' {pos}, 'knife:pickup' {actor}, 'grenade:frag' {pos, thrower}, 'grenade:smoke' {pos}, 'grenade:flash' {pos, thrower}, 'grenade:flashed' {actor, amount, thrower}
import * as THREE from 'three';
import { SmokeRenderer, SMOKE } from './smoke.js';
import { buildBeacon } from '../gear/beacon.js';
import { buildThrowKnife } from '../gear/knife.js';

export const GRENADES = {
  frag: { label: 'GRENADE', key: 'V', alt: 'Digit5', code: 'KeyV', perRound: 1 },
  smoke: { label: 'FUMIGÈNE', key: 'G', alt: 'Digit3', code: 'KeyG', perRound: 1 },
  flash: { label: 'FLASH', key: 'T', alt: 'Digit4', code: 'KeyT', perRound: 2 },
  // only in the kits that name them (game.grenadeKit): same keys as the frag and the flash
  knife: { label: 'COUTEAU', key: 'V', alt: 'Digit5', code: 'KeyV', perRound: 1 },
  beacon: { label: 'BALISE', key: 'T', alt: 'Digit4', code: 'KeyT', perRound: 1 },
};
const G = 9.8, R = 0.05, FLASH_FUSE = 1.6, SMOKE_MAX_FUSE = 3.2;
const KINDS = Object.keys(GRENADES), each = f => Object.fromEntries(KINDS.map(k => [k, f(k)]));
// throwing knife: same gravity as the grenades. One hit kills; it stays where it lands, until somebody who has the kind in his kit walks on it
export const KNIFE = { speed: 25, lob: 12, dmg: 400, pad: 0.05, reach: 1.25, max: 24, life: 120, carry: 1 };
// frag: fuse from the throw, full damage inside `core` m then linear down to 0 at `radius` m, only what the blast can see
export const FRAG = { fuse: 2.6, core: 2, radius: 8.5, damage: 130, warn: 10 };
const THROW_SPEED = 17, LOB_SPEED = 8.5;
const RAISE_T = 0.28, THROW_T = 0.22;
const BOT_INV = () => ({ frag: Math.random() < 0.5 ? 1 : 0, flash: 1, smoke: Math.random() < 0.55 ? 1 : 0 });
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = x => Math.min(1, Math.max(0, x));

// ---------------------------------------------------------------- meshes (procedural, zero assets)
function buildFragMesh() {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x3f4a2c, roughness: 0.62, metalness: 0.3 }), metal = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.35, metalness: 0.85 });
  const m = (geo, mat, y = 0) => { const o = new THREE.Mesh(geo, mat); o.position.y = y; g.add(o); return o; };
  m(new THREE.SphereGeometry(0.033, 16, 12), body).scale.y = 1.12;
  m(new THREE.CylinderGeometry(0.0335, 0.0335, 0.005, 16), new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.6 }), 0.012); // yellow band: high explosive
  m(new THREE.CylinderGeometry(0.013, 0.016, 0.022, 10), metal, 0.044);
  const lever = m(new THREE.BoxGeometry(0.011, 0.07, 0.004), metal, 0.02); lever.position.x = 0.036; lever.rotation.z = 0.16;
  const ring = m(new THREE.TorusGeometry(0.012, 0.0022, 6, 14), metal, 0.05); ring.position.x = -0.014; ring.rotation.y = Math.PI / 2;
  g.userData.ring = ring; g.userData.lever = lever;
  return g;
}
function buildGrenadeMesh(kind) {
  if (kind === 'frag') return buildFragMesh();
  if (kind === 'knife') return buildThrowKnife();
  if (kind === 'beacon') { const g = buildBeacon(); g.scale.setScalar(0.62); return g; } // held in the hand
  const g = new THREE.Group();
  const body = kind === 'smoke'
    ? new THREE.MeshStandardMaterial({ color: 0x55603f, roughness: 0.7, metalness: 0.25 })
    : new THREE.MeshStandardMaterial({ color: 0x5d646c, roughness: 0.45, metalness: 0.6 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.35, metalness: 0.85 });
  const band = new THREE.MeshStandardMaterial({ color: kind === 'smoke' ? 0xd8d8d0 : 0x2a8fd0, roughness: 0.6, emissive: kind === 'smoke' ? 0x000000 : 0x06243a });
  const h = kind === 'smoke' ? 0.115 : 0.1, r = kind === 'smoke' ? 0.031 : 0.027;
  const m = (geo, mat, y = 0) => { const o = new THREE.Mesh(geo, mat); o.position.y = y; g.add(o); return o; };
  m(new THREE.CylinderGeometry(r, r, h, 14), body);
  m(new THREE.CylinderGeometry(r * 1.01, r * 1.01, 0.014, 14), band, kind === 'smoke' ? 0.02 : -0.02);
  if (kind === 'flash') for (const y of [-0.035, 0.035]) m(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.006, 14), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9 }), y);
  m(new THREE.CylinderGeometry(r * 0.55, r * 0.7, 0.022, 10), metal, h / 2 + 0.011);           // fuse head
  const lever = m(new THREE.BoxGeometry(0.012, 0.085, 0.006), metal, h / 2 - 0.02);             // spoon
  lever.position.x = r + 0.003; lever.rotation.z = -0.12;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0022, 6, 14), metal); ring.position.set(-0.012, h / 2 + 0.016, 0); ring.rotation.y = Math.PI / 2; g.add(ring);
  g.userData.ring = ring; g.userData.lever = lever;
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  return g;
}
function glintTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.18, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function buildHand() {
  const hand = new THREE.Group();
  const glove = new THREE.MeshStandardMaterial({ color: 0x2c2b28, roughness: 0.85 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x5b5a46, roughness: 0.95 });
  const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.05, 4, 10), glove); palm.rotation.z = Math.PI / 2; palm.position.set(0.012, -0.03, 0.01); hand.add(palm);
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.04, 4, 8), glove); thumb.position.set(-0.03, 0.0, -0.012); thumb.rotation.z = 0.5; hand.add(thumb);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.36, 12), sleeve); arm.rotation.x = Math.PI / 2 - 0.35; arm.position.set(0.03, -0.09, 0.19); hand.add(arm);
  hand.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return hand;
}

// ---------------------------------------------------------------- DOM overlays + inventory widget
function buildDom(ctx) {
  const app = ctx.renderer.domElement.parentElement || document.body;
  const css = document.createElement('style');
  css.textContent = `
  .gr-ov { position: absolute; inset: 0; pointer-events: none; opacity: 0; }
  .gr-white { background: radial-gradient(ellipse at center, #fffef8 0%, #fffdf2 55%, #f4f1e6 100%); }
  .gr-after { width: 100%; height: 100%; mix-blend-mode: screen; filter: blur(2px) brightness(1.6) contrast(1.2) saturate(.35); }
  .gr-smoke { background: radial-gradient(ellipse at center, rgba(168,170,172,.94) 0%, rgba(150,152,155,.97) 70%, rgba(130,132,136,.99) 100%); }
  .gr-inv { position: fixed; right: 20px; bottom: 132px; z-index: 5; display: flex; gap: 6px; pointer-events: none; transition: opacity .3s;
    font-family: 'Barlow Condensed', 'Rajdhani', 'Arial Narrow', sans-serif; color: #eef5fb; }
  .gr-inv.off { opacity: 0; }
  .gr-slot { position: relative; display: flex; align-items: center; gap: 7px; padding: 6px 12px 6px 9px; background: rgba(7,12,19,.56); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
    clip-path: polygon(8px 0, 100% 0, 100% 100%, 0 100%, 0 8px); border-bottom: 2px solid rgba(64,217,255,.55); transition: opacity .2s, border-color .2s, background .2s; }
  .gr-slot svg { width: 18px; height: 24px; display: block; }
  .gr-slot .n { font: 700 20px/1 'Rajdhani', 'Barlow Condensed', sans-serif; min-width: 10px; text-align: center; }
  .gr-slot .lb { font-size: 11px; letter-spacing: .2em; color: rgba(214,228,242,.62); font-weight: 600; }
  .gr-slot kbd { font: 600 11px/16px 'Rajdhani', monospace; min-width: 16px; padding: 0 3px; text-align: center; border: 1px solid rgba(255,255,255,.35); border-radius: 3px; color: rgba(255,255,255,.8); }
  .gr-slot[hidden] { display: none; }
  .gr-slot.empty { opacity: .38; border-bottom-color: rgba(255,255,255,.15); }
  .gr-slot.hold { background: rgba(64,217,255,.2); border-bottom-color: #40d9ff; }
  .gr-warn { position: absolute; left: 50%; top: 50%; width: 0; height: 0; opacity: 0; pointer-events: none; }
  .gr-warn .in { position: absolute; left: -20px; top: -132px; width: 40px; height: 52px; text-align: center; color: #ffb347; filter: drop-shadow(0 1px 3px #000); }
  .gr-warn .ic { display: block; width: 24px; height: 32px; margin: 0 auto; }
  .gr-warn .ar { display: block; width: 0; height: 0; margin: 0 auto 3px; border: 8px solid transparent; border-top: 0; border-bottom: 10px solid currentColor; }
  .gr-warn.hot .in { color: #ff4438; }
  @media (max-width: 1000px) { .gr-inv { bottom: 120px; } }`;
  document.head.appendChild(css);
  const mk = (cls, tag = 'div') => { const e = document.createElement(tag); e.className = 'gr-ov ' + cls; app.appendChild(e); return e; };
  const smoke = mk('gr-smoke');
  const after = mk('gr-after', 'canvas'); after.width = 480; after.height = 270;
  const white = mk('gr-white');
  const ICON = {
    frag: '<svg viewBox="0 0 18 24"><ellipse cx="8.5" cy="15" rx="6.5" ry="7.6" fill="currentColor"/><rect x="5.8" y="4" width="5.4" height="4.5" rx="1" fill="currentColor"/><path d="M11 4.6h3.6l1.6 8" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M2.4 13h12.2M2.4 17h12.2M8.5 8v14" stroke="rgba(0,0,0,.4)" stroke-width="1.1"/></svg>',
    smoke: '<svg viewBox="0 0 18 24"><rect x="3" y="7" width="12" height="16" rx="2" fill="currentColor"/><rect x="3" y="11" width="12" height="2.4" fill="rgba(0,0,0,.45)"/><rect x="6" y="3" width="6" height="4" rx="1" fill="currentColor"/><path d="M12 4h3v9" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="5" cy="2.6" r="2" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>',
    flash: '<svg viewBox="0 0 18 24"><rect x="3.5" y="7" width="11" height="16" rx="1.6" fill="currentColor"/><path d="M3.5 11h11M3.5 15h11M3.5 19h11" stroke="rgba(0,0,0,.5)" stroke-width="1.3"/><rect x="6" y="3" width="6" height="4" rx="1" fill="currentColor"/><path d="M12 4h3v9" stroke="currentColor" stroke-width="1.6" fill="none"/><circle cx="5" cy="2.6" r="2" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>',
    knife: '<svg viewBox="0 0 18 24"><path d="M9 1c2.6 3 3 7 2.4 12H6.6C6 8 6.6 4 9 1z" fill="currentColor"/><rect x="7.4" y="13.6" width="3.2" height="6" fill="currentColor"/><circle cx="9" cy="21.4" r="1.9" stroke="currentColor" stroke-width="1.3" fill="none"/></svg>',
    beacon: '<svg viewBox="0 0 18 24"><path d="M4 16h10l1.5 4.5H2.5z" fill="currentColor"/><path d="M4 21.5l-2 2M14 21.5l2 2M9 15V9" stroke="currentColor" stroke-width="1.5"/><circle cx="9" cy="7.5" r="1.9" fill="currentColor"/><path d="M5.2 3.7a5.4 5.4 0 0 0 0 7.6M12.8 3.7a5.4 5.4 0 0 1 0 7.6M2.6 1.2a9 9 0 0 0 0 12.6M15.4 1.2a9 9 0 0 1 0 12.6" stroke="currentColor" stroke-width="1.2" fill="none"/></svg>',
  };
  const inv = document.createElement('div'); inv.className = 'gr-inv off';
  inv.innerHTML = KINDS.map(k => `<div class="gr-slot" data-k="${k}">${ICON[k]}<span class="n">0</span><span class="lb">${GRENADES[k].label}</span><kbd>${GRENADES[k].key}</kbd></div>`).join('');
  document.body.appendChild(inv);
  const slots = Object.fromEntries([...inv.querySelectorAll('.gr-slot')].map(s => [s.dataset.k, { el: s, n: s.querySelector('.n') }]));
  const warn = document.createElement('div'); warn.className = 'gr-warn'; warn.innerHTML = `<div class="in"><i class="ar"></i>${ICON.frag.replace('<svg', '<svg class="ic"')}</div>`; app.appendChild(warn);
  return { smoke, after, white, warn, inv, slots, afterCtx: after.getContext('2d') };
}

// ---------------------------------------------------------------- module
export function createGrenades(ctx) {
  const { scene, camera, physics, events } = ctx;
  const smokeR = new SmokeRenderer(ctx);
  const dom = buildDom(ctx);
  const inv = new Map();           // actor -> {frag, smoke, flash}
  const projectiles = [];          // live grenades in the world
  const teamLast = { ATK: each(() => -100), DEF: each(() => -100) }, resting = []; // resting: knives on the ground or stuck in something
  const protos = each(buildGrenadeMesh);
  const pool = each(() => []);
  const getMesh = kind => { const m = pool[kind].pop() || protos[kind].clone(true); m.visible = true; scene.add(m); return m; };
  const freeMesh = (kind, m) => { scene.remove(m); pool[kind].push(m); };

  // first-person hand + grenade (child of the camera)
  const fp = new THREE.Group(); fp.visible = false; camera.add(fp);
  const hand = buildHand(); fp.add(hand);
  const fpG = each(k => protos[k].clone(true));
  for (const k in fpG) { fpG[k].position.set(-0.005, 0.03, -0.01); fpG[k].rotation.set(0.25, 0, -0.15); hand.add(fpG[k]); }
  fpG.knife.position.set(-0.012, 0.055, -0.03); fpG.knife.rotation.set(1.15, 0, 0); fpG.beacon.position.set(-0.03, 0.0, -0.03);
  // the arms of the player's soldier (weapon/arms.js) replace the simple hand: right hand around the body, the left one pulls the pin
  const arms = createArms(ctx, camera, { world: true }), simpleHand = hand.children.filter(o => !Object.values(fpG).includes(o));
  const HOLD = holdOf([0.03, 0.026, 0.004], [-0.1, 0.42, -0.9], [-0.9, 0.05, -0.35], [30, 44, 22, 38, 48, 24, 42, 50, 24, 46, 52, 24, 22, 26, 16]);
  const PIN = holdOf([-0.05, 0.075, 0.05], [0.62, 0.05, -0.78], [0.6, -0.75, 0.2], 'pinch'), PIN_OUT = holdOf([-0.24, -0.02, 0.1], [0.5, 0.1, -0.86], [0.7, -0.7, 0.1], 'pinch'), AWAY = holdOf([-0.4, -0.5, 0.15], [0.4, 0.3, -0.86], [0.8, -0.5, 0.1], 'relax'), left = holdOf([0, 0, 0], [0, 0, -1], [1, 0, 0], 'relax');
  function poseArms() {
    const on = arms.ready(); arms.group.visible = on; for (const o of simpleHand) o.visible = !on; if (!on) return;
    const k = P.state === 'raise' ? P.t / RAISE_T : 1, away = P.state === 'raise' ? 0 : Math.min(1, P.t / 0.25);
    copyHold(left, AWAY); if (P.state !== 'throw' && fpG[P.kind].userData.ring) { blendHold(left, PIN, Math.min(1, k * 1.6)); blendHold(left, PIN_OUT, Math.max(0, k * 4 - 3)); blendHold(left, AWAY, P.state === 'hold' ? away : 0); }
    HOLD.curl.set(P.state === 'throw' && P.t > 0.05 ? CURL.relax : HOLD0); hand.updateMatrix(); arms.solve(left, HOLD, hand.matrix, hand.quaternion);
  }
  const HOLD0 = Float32Array.from(HOLD.curl);
  // trajectory preview: line + landing ring
  const PREV_N = 90;
  const prevGeo = new THREE.BufferGeometry(); prevGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PREV_N * 3), 3));
  const prevLine = new THREE.Line(prevGeo, new THREE.LineBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.75, depthWrite: false, fog: false }));
  prevLine.frustumCulled = false; prevLine.renderOrder = 7; prevLine.visible = false; scene.add(prevLine);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 28), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ring.renderOrder = 7; ring.visible = false; scene.add(ring);

  const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex(), color: 0x8fe9ff, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); glint.visible = false; scene.add(glint);

  const keyLabels = () => { for (const k of KINDS) dom.slots[k].el.querySelector('kbd').textContent = ctx.input.binds?.label(GRENADES[k].code) ?? GRENADES[k].key; };
  keyLabels(); events.on('keys:changed', keyLabels);
  // player throw state: idle | raise | hold | throw
  const P = { state: 'idle', kind: null, t: 0, release: false, lob: false, keyCode: null };
  // flash state of the local player
  const flashFx = { t: 0, hold: 0, dur: 0, peak: 0, after: 0, capture: false };
  const blind = new WeakMap();      // actor -> {until, amount}

  // ---------------------------------------------------------------- physics
  // One integration step for a grenade-like sphere. Mutates p, v. Returns the impact speed (0 if no bounce).
  function step(p, v, dt, s) {
    v.y -= G * dt;
    const len = v.length() * dt; let bounce = 0;
    if (len > 1e-6) {
      _d.copy(v).normalize();
      const hit = physics.throwcast(p, _d, len + R);
      if (hit && hit.distance <= len + R) {
        p.copy(hit.point).addScaledVector(hit.normal, R + 0.002); physics.liftOut(p, R);
        const vn = v.dot(hit.normal);
        if (vn < 0) {
          bounce = -vn;
          v.addScaledVector(hit.normal, -vn * 1.42);                       // restitution 0.42
          const tang = _c.copy(v).addScaledVector(hit.normal, -v.dot(hit.normal));
          v.addScaledVector(tang, -0.28);                                  // friction
          if (hit.normal.y > 0.7) s.ground = true;
        }
      } else p.addScaledVector(v, dt);
    }
    if (p.y < R) { p.y = R; if (v.y < 0) { bounce = Math.max(bounce, -v.y); v.y = -v.y * 0.42; v.x *= 0.72; v.z *= 0.72; } s.ground = true; }
    if (s.ground && Math.abs(v.y) < 0.6) { const k = Math.exp(-dt * 2.6); v.x *= k; v.z *= k; }
    return bounce;
  }
  // Predict where a grenade ends (flash: at the fuse; smoke: when it comes to rest). Fills pts (optional) with the path.
  function simulate(p0, v0, kind, pts) {
    const p = _a.copy(p0), v = _b.copy(v0), s = { ground: false }, dt = 1 / 40;
    if (kind === 'knife') { // straight on until it meets something
      let t = 0, n = 0, w = null; if (pts) pts[n++] = p.clone();
      while (t < 3 && !w) { v.y -= G * dt; const L = v.length() * dt; w = physics.throwcast(p, _d.copy(v).normalize(), L); if (w) p.copy(w.point).addScaledVector(w.normal, 0.02); else p.addScaledVector(v, dt); t += dt; if (pts && n < PREV_N) pts[n++] = p.clone(); }
      if (pts) pts.length = n; return { pos: p.clone(), t };
    }
    const maxT = kind === 'flash' ? FLASH_FUSE : kind === 'frag' ? FRAG.fuse : SMOKE_MAX_FUSE;
    let t = 0, rest = 0, n = 0;
    if (pts) { pts[n++] = p.clone(); }
    while (t < maxT) {
      s.ground = false; step(p, v, dt, s); t += dt;
      if (pts && n < PREV_N) pts[n++] = p.clone();
      if (kind === 'smoke') { if (v.lengthSq() < 0.09 && s.ground) { if ((rest += dt) > 0.15) break; } else rest = 0; }
    }
    if (pts) pts.length = n;
    return { pos: p.clone(), t };
  }

  // ---------------------------------------------------------------- sight
  // length of the segment a->b inside one cloud's ellipsoid
  function chordIn(c, a, b, r, h) {
    const ox = (a.x - c.center.x) / r, oy = (a.y - c.center.y) / h, oz = (a.z - c.center.z) / r;
    const dx = (b.x - a.x) / r, dy = (b.y - a.y) / h, dz = (b.z - a.z) / r;
    const A = dx * dx + dy * dy + dz * dz; if (A < 1e-9) return 0;
    const B = 2 * (ox * dx + oy * dy + oz * dz), C = ox * ox + oy * oy + oz * oz - 1, disc = B * B - 4 * A * C;
    if (disc <= 0) return 0;
    const sq = Math.sqrt(disc); const t0 = Math.max(0, (-B - sq) / (2 * A)), t1 = Math.min(1, (-B + sq) / (2 * A));
    if (t1 <= t0) return 0;
    return (t1 - t0) * a.distanceTo(b);
  }
  function blocksSight(a, b) {
    for (const c of smokeR.clouds) {
      const dens = SmokeRenderer.density(c); if (dens < 0.25) continue;
      const r = SmokeRenderer.radius(c) * 0.92, h = SMOKE.height * (r / SMOKE.radius);
      if (chordIn(c, a, b, r, h) > 1.7 / dens) return true;
    }
    return false;
  }
  // 0..1: how deep a point is inside the smoke (for the screen overlay)
  function smokeAt(p) {
    let best = 0;
    for (const c of smokeR.clouds) {
      const dens = SmokeRenderer.density(c); if (dens <= 0) continue;
      const r = SmokeRenderer.radius(c) * 0.95, h = SMOKE.height * (r / SMOKE.radius);
      const d = Math.hypot((p.x - c.center.x) / r, (p.y - c.center.y) / h, (p.z - c.center.z) / r);
      if (d < 1) best = Math.max(best, Math.min(1, (1 - d) / 0.4) * dens);
    }
    return best;
  }

  // ---------------------------------------------------------------- throwing
  function handPos(actor, out) {
    actor.getEyePosition(out);
    if (actor.isPlayer) {
      actor.getForward(_c); _d.set(Math.cos(actor.yaw), 0, -Math.sin(actor.yaw));
      return out.addScaledVector(_c, 0.3).addScaledVector(_d, 0.12).add(_c.set(0, -0.06, 0));
    }
    const y = actor.yaw ?? 0; return out.add(_c.set(-Math.sin(y) * 0.35, 0.12, -Math.cos(y) * 0.35));
  }
  function throwFrom(actor, kind, vel) {
    const it = inventory(actor); if (!it[kind]) return null;
    it[kind]--;
    const pos = handPos(actor, new THREE.Vector3());
    // don't start inside a wall: pull back toward the eye if the hand is behind geometry
    const eye = actor.getEyePosition(_a); _b.subVectors(pos, eye); const L = _b.length(); _b.divideScalar(L);
    const h = physics.raycast(eye, _b, L + R); if (h) pos.copy(eye).addScaledVector(_b, Math.max(0, h.distance - R - 0.02));
    const mesh = getMesh(kind); mesh.position.copy(pos);
    const g = { kind, mk: kind, from: eye.clone(), owner: actor, team: actor.team, pos, vel: vel.clone(), mesh, t: 0, rest: 0, s: { ground: false }, spin: new THREE.Vector3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).normalize(), w: rnd(8, 14), done: false };
    if (kind === 'knife') { g.dir = vel.clone().normalize(); aimKnife(g, 0); }
    projectiles.push(g);
    teamLast[actor.team] && (teamLast[actor.team][kind] = ctx.time);
    events.emit('grenade:throw', { actor, kind, pos: pos.clone() });
    return g;
  }
  // ---------------------------------------------------------------- throwing knife
  const _m = new THREE.Matrix4(), _o0 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), tip = new THREE.Vector3(1, 0, 0);
  // point first along its path, turning end over end by `spin`
  function aimKnife(g, spin) { _m.lookAt(_o0, g.dir, Math.abs(g.dir.y) > 0.99 ? tip : UP); g.mesh.quaternion.setFromRotationMatrix(_m).multiply(_q.setFromAxisAngle(tip, -spin)); }
  // the player's body on the segment p -> p + d * L (the bots have hitboxes: bots.raycast): distance or -1
  function onPlayer(p, d, L) {
    const a = ctx.player, r = 0.3 + KNIFE.pad; if (!a.alive) return -1;
    for (let s = 0; s <= L; s += 0.08) { const x = p.x + d.x * s, y = p.y + d.y * s, z = p.z + d.z * s; if (Math.hypot(x - a.position.x, z - a.position.z) < r && y > a.position.y && y < a.position.y + (a.height || 1.8) + 0.05) return s; }
    return -1;
  }
  // flight of one frame. A knife that hits somebody, or something too high to be reached, falls and lies on the ground.
  function flyKnife(g, dt) {
    const p = g.pos, v = g.vel, mine = a => a === g.owner || friends(a, g.owner);
    v.y -= G * dt; const L = v.length() * dt; if (L < 1e-6) return false; const d = new THREE.Vector3().copy(v).normalize();
    const w = physics.throwcast(p, d, L);
    if (!g.spent) {
      const max = w ? w.distance : L, b = ctx.bots?.raycast?.(p, d, max, mine, KNIFE.pad), s = mine(ctx.player) ? -1 : onPlayer(p, d, max);
      const at = b && (s < 0 || b.distance < s) ? b.distance : s, who = b && at === b.distance ? b.actor : s >= 0 ? ctx.player : null;
      if (who) {
        const pt = p.clone().addScaledVector(d, at), head = !!b?.headshot && who === b.actor, killed = ctx.combat.applyDamage(who, KNIFE.dmg, g.owner, { headshot: head, fromPos: g.from.clone(), weapon: 'throwknife', pen: 1 });
        ctx.effects?.blood?.(pt, d); events.emit('knife:hit', { pos: pt, actor: who });
        if (g.owner?.isPlayer) events.emit('weapon:hit', { actor: who, headshot: head, killed, point: pt, weapon: 'throwknife' }); else if (!killed) who.onHit?.(g.owner);
        p.copy(pt); g.spent = true; v.set(d.x * 0.6, 0.6, d.z * 0.6); return false;
      }
    }
    if (!w) { p.addScaledVector(v, dt); g.dir.copy(d); return false; }
    const flat = w.normal.y > 0.6, breaks = w.collider?.breakable || w.collider?.debris;
    if (!g.spent) { ctx.effects?.impact?.(w.point, w.normal, w.collider?.material || 'concrete'); if (w.collider) events.emit('weapon:impact', { collider: w.collider, point: w.point, dmg: 60, by: g.owner }); events.emit('knife:stick', { pos: w.point.clone(), material: w.collider?.material }); }
    p.copy(w.point).addScaledVector(w.normal, 0.012);
    const drop = flat ? 0 : p.y - floorUnder(p, w.normal);
    if (!flat && (g.spent || breaks || drop > 1.7)) { g.spent = true; v.copy(w.normal).multiplyScalar(1.4); v.y = Math.min(0, v.y); return false; } // slides off and falls
    if (g.spent) { g.mesh.rotation.set(0, rnd(0, 6.28), Math.PI / 2 - 0.05); p.y = w.point.y + 0.014; } // flat on the ground
    else { g.dir.copy(d); aimKnife(g, 0); p.copy(w.point).addScaledVector(d, -0.085); } // stuck by the point
    return true;
  }
  function floorUnder(p, n) { _c.copy(p).addScaledVector(n, 0.25); const h = physics.throwcast(_c, _d.set(0, -1, 0), 30); return h ? h.point.y : 0; }
  // who can take one back: the kind is in his kit and his hand is free
  const wantsKnife = a => { const it = a.alive && inventory(a); return !!it && 'knife' in it && it.knife < KNIFE.carry; };
  function restKnives(dt) {
    for (let i = resting.length - 1; i >= 0; i--) {
      const g = resting[i]; g.t += dt; let by = null;
      if (g.t > 0.35) for (const a of ctx.actors) { const q = a.position, dy = g.pos.y - q.y; if (dy < -0.8 || dy > 2.2 || Math.abs(q.x - g.pos.x) > KNIFE.reach || Math.hypot(q.x - g.pos.x, q.z - g.pos.z) > KNIFE.reach || !wantsKnife(a)) continue; by = a; break; }
      if (by) { inventory(by).knife++; events.emit('knife:pickup', { actor: by, pos: g.pos.clone() }); }
      if (by || g.t > KNIFE.life) { freeMesh(g.mk, g.mesh); resting.splice(i, 1); }
    }
    const mine = resting.length && wantsKnife(ctx.player); let near = null, nd = 40; // a glint on the nearest one he can take
    if (mine) for (const g of resting) { const d = g.pos.distanceTo(ctx.player.position); if (d < nd) { nd = d; near = g; } }
    glint.visible = !!near; if (near) { glint.position.copy(near.pos); glint.position.y += 0.06; const k = 0.5 + 0.5 * Math.sin(ctx.time * 5); glint.material.opacity = 0.35 + 0.5 * k; glint.scale.setScalar(Math.max(0.22, nd * 0.022) * (0.85 + 0.3 * k)); }
  }
  // the beacon of the kit goes to the ground (player: end of the gesture; bots: when they choose)
  function putBeacon(actor) { const it = inventory(actor); if (!it.beacon || !ctx.beacons?.place(actor)) return false; it.beacon--; return true; }

  // Bots: find a throw that sends the grenade to `target`. opts.victimEye: a flash must see this point when it pops.
  function solveThrow(actor, kind, target, opts = {}) {
    const O = handPos(actor, new THREE.Vector3()), eye = actor.getEyePosition(new THREE.Vector3());
    if (kind === 'knife') { // target: a point of the body; the path must be clear up to it
      for (const k of [1, 0.75, 1.35]) {
        const d = O.distanceTo(target), T = Math.max(0.12, d / KNIFE.speed) * k, v = new THREE.Vector3((target.x - O.x) / T, (target.y - O.y + 0.5 * G * T * T) / T, (target.z - O.z) / T);
        const p = O.clone(), u = v.clone(), dt = 1 / 60; let ok = true;
        for (let t = 0; t < T && ok; t += dt) { u.y -= G * dt; const L = u.length() * dt, w = physics.throwcast(p, _d.copy(u).normalize(), L); if (w && w.point.distanceTo(target) > 0.6) ok = false; p.addScaledVector(u, dt); }
        if (ok) return { vel: v, end: p, yaw: Math.atan2(-v.x, -v.z), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) };
      }
      return null;
    }
    let best = null, bestScore = Infinity;
    const tries = kind === 'flash' ? 9 : 7;
    for (let i = 0; i < tries; i++) {
      const A = new THREE.Vector3(), v = new THREE.Vector3();
      let T;
      if (kind === 'flash') {
        A.set(target.x + rnd(-1.6, 1.6) * (i ? 1 : 0), (target.y ?? 0) + rnd(1.3, 2.6), target.z + rnd(-1.6, 1.6) * (i ? 1 : 0)); T = FLASH_FUSE;
      } else {
        A.set(target.x, target.y ?? 0, target.z); const d = Math.hypot(A.x - O.x, A.z - O.z);
        T = Math.max(0.45, d / 13) * [1, 0.8, 1.25, 0.65, 1.5, 0.9, 1.1][i];
      }
      v.set((A.x - O.x) / T, (A.y - O.y + 0.5 * G * T * T) / T, (A.z - O.z) / T);
      if (kind === 'smoke') v.multiplyScalar(1.06); // bounces / roll eat a bit of the range
      if (v.length() > 21) continue;
      const end = simulate(O, v, kind).pos;
      let score;
      if (kind === 'flash') {
        const vic = opts.victimEye || _c.set(target.x, (target.y ?? 0) + 1.6, target.z);
        if (!physics.lineOfSight(end, vic) || end.distanceTo(vic) > 16) continue;
        score = end.distanceTo(A) * 0.3 + end.distanceTo(vic) * 0.15;
        if (physics.lineOfSight(end, eye)) score += 1.5; // prefer a pop the thrower can't see (he still looks away)
        // don't blind teammates who look at it
        let bad = false;
        for (const o of ctx.actors) {
          if (!o.alive || o === actor || !friends(o, actor)) continue;
          const oe = o.getEyePosition(_d); const dd = oe.distanceTo(end); if (dd > 28) continue;
          if (!physics.lineOfSight(oe, end)) continue;
          const f = facing(o, end); if (f > 0.25 || dd < 5) { bad = true; break; }
        }
        if (bad) continue;
      } else {
        score = Math.hypot(end.x - A.x, end.z - A.z) + Math.abs(end.y - A.y);
        if (score > 3.2) continue;
      }
      if (score < bestScore) { bestScore = score; best = { vel: v.clone(), end }; }
    }
    if (!best) return null;
    const v = best.vel;
    return { vel: v, end: best.end, yaw: Math.atan2(-v.x, -v.z), pitch: Math.atan2(v.y, Math.hypot(v.x, v.z)) * 0.6 };
  }
  function teamReady(team, kind, gap = 5) { return ctx.time - (teamLast[team]?.[kind] ?? -100) > gap; }
  function inventory(actor) {
    let it = inv.get(actor);
    if (!it) { it = ctx.game?.grenadeKit?.(actor) || (actor.isPlayer ? { frag: { sd: GRENADES.frag.perRound, zombie: 3 }[ctx.game?.mode] ?? 2, smoke: GRENADES.smoke.perRound, flash: GRENADES.flash.perRound } : BOT_INV()); inv.set(actor, it); } // competitive: bought grenades
    return it;
  }

  // ---------------------------------------------------------------- detonations
  // direction factor: 1 looking at it, ~0.12 with the back turned
  function facing(actor, p) {
    const eye = actor.getEyePosition(_a); _b.subVectors(p, eye).normalize();
    if (actor.isPlayer) actor.getForward(_c);
    else { const y = actor.aimYaw ?? actor.yaw ?? 0, pt = actor.aimPitch ?? actor.pitch ?? 0; _c.set(-Math.sin(y) * Math.cos(pt), Math.sin(pt), -Math.cos(y) * Math.cos(pt)); }
    return _c.dot(_b);
  }
  function popFlash(g) {
    const p = g.pos;
    ctx.effects?.flashbang?.(p);
    events.emit('grenade:flash', { pos: p.clone(), thrower: g.owner });
    for (const a of ctx.actors) {
      if (!a.alive) continue;
      const eye = a.getEyePosition(_a.clone()), d = eye.distanceTo(p);
      if (d > 45) continue;
      let I;
      const los = physics.lineOfSight(eye, p);
      if (!los) I = d < 3.5 ? 0.25 * (1 - d / 3.5) : 0;    // light around a corner, very close only
      else {
        const dot = facing(a, p);
        const f = dot >= 0.55 ? 1 : dot >= -0.25 ? 0.22 + 0.78 * (dot + 0.25) / 0.8 : 0.12;
        const df = d < 6 ? 1 : Math.pow(Math.max(0, 1 - (d - 6) / 32), 1.3);
        I = f * df;
        if (blocksSight(eye, p)) I *= 0.2;
        if (!a.isPlayer && Math.random() < 0.15) I *= 0.45; // a bot that saw it coming and turned away in time
      }
      if (I < 0.06) continue;
      if (a.isPlayer) {
        const dur = 0.5 + 4.4 * I;
        flashFx.t = 0; flashFx.dur = dur; flashFx.peak = Math.min(1, 0.35 + I * 1.1); flashFx.hold = I > 0.55 ? 0.6 + 2.0 * (I - 0.55) / 0.45 : 0;
        flashFx.after = I > 0.35 ? 1 : 0; flashFx.capture = I > 0.35;
        ctx.effects?.shake?.(0.15 * I, 0.25);
      } else {
        const until = ctx.time + 0.35 + 3.9 * I;
        const b = blind.get(a); if (!b || b.until < until) blind.set(a, { until, amount: I, t0: ctx.time });
        a.onFlashed?.(I, until, g.owner, p);
      }
      events.emit('grenade:flashed', { actor: a, amount: I, thrower: g.owner });
      if (a.isPlayer && g.owner && g.owner !== a && g.owner.team === a.team && I > 0.4) events.emit('hud:toast', { text: `Aveuglé par ${g.owner.name} !`, kind: 'warn' });
      else if (g.owner?.isPlayer && a !== g.owner && a.team === g.owner.team && I > 0.4) events.emit('hud:toast', { text: `Flash alliée sur ${a.name} !`, kind: 'warn' });
    }
  }
  // Frag: damage falls with the distance to the body and needs a clear line from the blast to the head or the chest.
  function popFrag(g) {
    const p = g.pos.clone(); p.y += 0.2;
    ctx.effects?.frag?.(p);
    events.emit('grenade:frag', { pos: p.clone(), thrower: g.owner });
    // crates, jars, boards around it break first (they do not shield)
    for (const c of physics.colliders.filter(c => (c.breakable || c.debris) && c.box.distanceToPoint(p) < 3.5)) events.emit('weapon:impact', { collider: c, point: p.clone(), dmg: 200, by: null });
    const chest = new THREE.Vector3(), head = new THREE.Vector3(), zombies = ctx.game?.mode === 'zombie' ? ctx.game.zombie?.horde?.dots?.() || [] : [];
    for (const a of [...ctx.actors, ...zombies]) {
      if (!a.alive) continue;
      chest.copy(a.position); chest.y += (a.height || 1.8) * 0.55;
      const d = chest.distanceTo(p); if (d > FRAG.radius) continue;
      head.copy(a.position); head.y += (a.height || 1.8) - 0.15;
      if (!physics.lineOfSight(p, chest) && !physics.lineOfSight(p, head)) continue;
      const dmg = FRAG.damage * Math.min(1, (FRAG.radius - d) / (FRAG.radius - FRAG.core));
      const killed = ctx.combat.applyDamage(a, dmg, g.owner, { fromPos: p.clone(), weapon: 'frag', pen: 0.6 });
      if (g.owner?.isPlayer && a !== g.owner && !friends(a, g.owner)) events.emit('weapon:hit', { actor: a, headshot: false, killed, point: chest.clone(), weapon: 'frag' });
      else if (!killed && a !== g.owner) a.onHit?.(g.owner);
      ctx.effects?.blood?.(chest.clone(), chest.clone().sub(p).normalize());
    }
    const dp = ctx.player.getEyePosition(_c).distanceTo(p);
    ctx.effects?.shake?.(Math.max(0, 0.9 - dp / 28), 0.5);
  }
  // bots near a live frag run for it (skill.dodge = chance to notice it in time)
  function warnBots(g) {
    const left = FRAG.fuse - g.t;
    for (const b of ctx.bots?.list || []) {
      if (!b.alive || !b.dodge || b.position.distanceTo(g.pos) > FRAG.radius) continue;
      if (!physics.lineOfSight(b.getEyePosition(_c), _d.copy(g.pos).setY(g.pos.y + 0.1))) continue;
      b.dodge(g.pos, left);
    }
  }
  function popSmoke(g) {
    const base = _a.copy(g.pos); base.y -= R;
    const c = smokeR.add(base.clone());
    events.emit('grenade:smoke', { pos: base.clone(), cloud: c });
    ctx.effects?.smokePop?.(base);
  }
  // blindness 0..1 of an actor right now (bots: drives their perception; player: overlay)
  function blindness(actor) {
    if (actor.isPlayer) return flashFx.dur > 0 ? overlayAlpha() : 0;
    const b = blind.get(actor); if (!b || ctx.time >= b.until) return 0;
    return Math.min(1, b.amount * 1.4) * clamp01((b.until - ctx.time) / 0.8);
  }
  function overlayAlpha() {
    const f = flashFx; if (f.dur <= 0 || f.t >= f.dur) return 0;
    if (f.t < f.hold) return f.peak;
    const k = (f.t - f.hold) / Math.max(0.01, f.dur - f.hold);
    return f.peak * Math.pow(1 - k, 1.6);
  }

  // ---------------------------------------------------------------- player input
  const canStart = () => {
    const p = ctx.player, w = ctx.weapon, g = ctx.game;
    return ctx.input.locked && !ctx.paused && p.alive && !p.frozen && (!g || g.phase === 'live') && !w?.reloading && !w?.cycling && P.state === 'idle';
  };
  // several kinds can share a key: the one of his kit, not used up if possible
  const kindOf = code => { const it = inventory(ctx.player), c = KINDS.filter(k => code === GRENADES[k].code || code === GRENADES[k].alt), mine = c.filter(k => k in it); return mine.find(k => it[k]) || mine[0] || c[0] || null; };
  addEventListener('keydown', e => {
    const k = kindOf(e.code); if (!k || e.repeat) return;
    if (!canStart()) return;
    if (!inventory(ctx.player)[k]) { events.emit('grenade:empty', { kind: k }); return; }
    P.state = 'raise'; P.kind = k; P.t = 0; P.release = false; P.keyCode = e.code;
    for (const kk in fpG) fpG[kk].visible = kk === k;
    if (fpG[k].userData.ring) fpG[k].userData.ring.visible = true;
    if (ctx.weapon) ctx.weapon.aiming = false;
  });
  addEventListener('keyup', e => { if (P.state !== 'idle' && e.code === P.keyCode) P.release = true; });
  addEventListener('blur', () => { if (P.state === 'hold' || P.state === 'raise') P.release = true; });

  function playerThrowVel(out) {
    const p = ctx.player; p.getForward(out);
    const lob = !!ctx.input.aimDown;
    out.y += lob ? 0.12 : 0.08; out.normalize().multiplyScalar(P.kind === 'knife' ? (lob ? KNIFE.lob : KNIFE.speed) : lob ? LOB_SPEED : THROW_SPEED);
    out.x += p.velocity.x * 0.8; out.z += p.velocity.z * 0.8; out.y += Math.max(0, p.velocity.y) * 0.5;
    return out;
  }
  const prevPts = [];
  function updatePlayer(dt) {
    const p = ctx.player;
    if (P.state !== 'idle' && (!p.alive || (ctx.game && ctx.game.phase !== 'live'))) { P.state = 'idle'; ctx.weapon?.redraw?.(); }
    if (P.state === 'idle') { fp.visible = arms.group.visible = false; prevLine.visible = false; ring.visible = false; return; }
    P.t += dt;
    if (P.state === 'raise' && P.t >= RAISE_T) { P.state = 'hold'; P.t = 0; const pin = fpG[P.kind].userData.ring; if (pin) { pin.visible = false; events.emit('grenade:pin', { actor: p, kind: P.kind }); } }
    if (P.state === 'hold' && P.release && P.t > 0.05) {
      P.state = 'throw'; P.t = 0;
      if (P.kind !== 'beacon') throwFrom(p, P.kind, playerThrowVel(new THREE.Vector3()));
      else if (!putBeacon(p)) { P.state = 'hold'; P.release = true; }        // in the air: put down on landing
    }
    if (P.state === 'throw' && P.t >= THROW_T) { P.state = 'idle'; ctx.weapon?.redraw?.(); fp.visible = arms.group.visible = false; prevLine.visible = false; ring.visible = false; return; }
    // hand animation (camera space)
    let x = 0.19, y = -0.17, z = -0.45, rx = 0, rz = 0;
    if (P.state === 'raise') { const k = 1 - Math.pow(1 - P.t / RAISE_T, 3); y -= (1 - k) * 0.22; rx = -(1 - k) * 0.6; }
    else if (P.state === 'hold') { y += Math.sin(ctx.time * 1.7) * 0.002 - (ctx.input.aimDown ? 0.04 : 0); x += 0.02; z += 0.04; rx = -0.25; }
    else if (P.state === 'throw') { const k = P.t / THROW_T; y += 0.05 * Math.sin(k * Math.PI) - k * 0.1; z -= k * 0.25; rx = 0.9 * k; rz = 0.2 * k; }
    hand.position.set(x, y, z); hand.rotation.set(rx, 0.2, rz);
    fpG[P.kind].visible = P.state !== 'throw' || P.t < 0.06;
    fp.visible = true; poseArms();
    // trajectory preview while holding
    if (P.state === 'hold' && P.kind !== 'beacon') {
      const o = handPos(p, new THREE.Vector3()), v = playerThrowVel(new THREE.Vector3());
      const end = simulate(o, v, P.kind, prevPts);
      const arr = prevGeo.attributes.position.array, n = prevPts.length;
      for (let i = 0; i < PREV_N; i++) { const q = prevPts[Math.min(i, n - 1)]; arr[i * 3] = q.x; arr[i * 3 + 1] = q.y; arr[i * 3 + 2] = q.z; }
      prevGeo.attributes.position.needsUpdate = true; prevGeo.setDrawRange(1, Math.max(0, n - 1));
      prevLine.visible = true;
      ring.position.copy(end.pos); ring.position.y -= R - 0.02;
      if (P.kind === 'flash') { ring.position.copy(end.pos); ring.lookAt(camera.getWorldPosition(_c)); ring.scale.setScalar(0.8); }
      else { ring.rotation.set(-Math.PI / 2, 0, 0); ring.scale.setScalar(1.6); }
      ring.visible = true;
    } else { prevLine.visible = false; ring.visible = false; }
  }

  // ---------------------------------------------------------------- overlays
  // afterimage: grab the frame right after it is rendered (WebGL buffer still valid in the same task)
  const world = ctx.world;
  if (world?.render) {
    const render = world.render.bind(world);
    world.render = (dt) => {
      render(dt);
      if (flashFx.capture) {
        flashFx.capture = false;
        try { dom.afterCtx.drawImage(ctx.renderer.domElement, 0, 0, dom.after.width, dom.after.height); } catch { flashFx.after = 0; }
      }
    };
  }
  let lastWarn = 0, lastWhite = -1, lastAfter = -1, lastSmoke = -1, invKey = '';
  function updateOverlays(dt) {
    const p = ctx.player;
    if (flashFx.dur > 0) { flashFx.t += dt; if (flashFx.t >= flashFx.dur) { flashFx.dur = 0; } }
    const wa = p.alive ? overlayAlpha() : 0;
    const k = flashFx.dur > 0 ? clamp01(flashFx.t / flashFx.dur) : 1;
    const aa = p.alive && flashFx.after ? Math.max(0, 1 - k) * 0.85 * (flashFx.t > flashFx.hold ? 1 : 0.4) : 0;
    const sa = p.alive || p.spectating ? smokeAt(camera.getWorldPosition(_c)) * 0.97 : 0;
    const set = (el, v, last) => { const r = Math.round(v * 100) / 100; if (r !== last) el.style.opacity = r; return r; };
    lastWhite = set(dom.white, wa, lastWhite); lastAfter = set(dom.after, aa, lastAfter); lastSmoke = set(dom.smoke, sa, lastSmoke);
    // live frag close enough to hurt: arrow toward it, red inside the lethal zone
    let near = null, nd = FRAG.warn;
    if (p.alive) for (const g of projectiles) if (g.kind === 'frag') { const d = g.pos.distanceTo(p.position); if (d < nd) { nd = d; near = g; } }
    const wo = near ? 1 : 0; if (wo !== lastWarn) dom.warn.style.opacity = lastWarn = wo;
    if (near) {
      const dx = near.pos.x - p.position.x, dz = near.pos.z - p.position.z, y = p.yaw;
      dom.warn.style.transform = `rotate(${(Math.atan2(dx * Math.cos(y) - dz * Math.sin(y), -dx * Math.sin(y) - dz * Math.cos(y)) * 57.2958).toFixed(1)}deg)`;
      dom.warn.classList.toggle('hot', nd < 5.5);
    }
    // inventory widget
    const g = ctx.game, show = !!(g?.started && p.alive && g.phase !== 'over' && g.phase !== 'menu' && !ctx.paused);
    const it = inventory(p), key = `${show}|${KINDS.map(k => it[k])}|${P.state !== 'idle' ? P.kind : ''}`;
    if (key !== invKey) {
      invKey = key; dom.inv.classList.toggle('off', !show);
      for (const kk of KINDS) { const s = dom.slots[kk]; s.el.hidden = !(kk in it); s.n.textContent = it[kk] || 0; s.el.classList.toggle('empty', !it[kk]); s.el.classList.toggle('hold', P.state !== 'idle' && P.kind === kk); }
    }
  }

  // ---------------------------------------------------------------- round lifecycle
  function reset() {
    for (const g of projectiles) freeMesh(g.mk, g.mesh);
    for (const g of resting) freeMesh(g.mk, g.mesh);
    projectiles.length = resting.length = 0; glint.visible = false; smokeR.clear(); inv.clear();
    flashFx.dur = 0; flashFx.t = 0; P.state = 'idle'; fp.visible = false; prevLine.visible = false; ring.visible = false;
    for (const t in teamLast) for (const k of KINDS) teamLast[t][k] = -100;
  }
  events.on('round:start', reset);
  events.on('sides:swap', () => inv.clear());
  events.on('zombie:cleared', () => inv.clear()); // zombies: a full set for every wave
  // CTF: a respawned soldier comes back with a full set
  for (const n of ['player:respawn', 'actor:respawn']) events.on(n, e => { if (e?.actor) inv.delete(e.actor); });
  events.on('player:died', () => { flashFx.dur = 0; });

  const api = {
    defs: GRENADES,
    reset, // also before the final killcam: no smoke or live grenade over the replay
    get busy() { return P.state !== 'idle'; },
    get holding() { return P.state === 'idle' ? null : P.kind; },
    get clouds() { return smokeR.clouds; },
    get projectiles() { return projectiles; },
    smokeDensity: c => SmokeRenderer.density(c), smokeRadius: c => SmokeRenderer.radius(c),
    restock(actor) { inv.delete(actor); }, // back to the full set of the mode (supply crate)
    inventory, putBeacon, knives: resting, blocksSight, smokeAt, throwFrom, solveThrow, teamReady, blindness, simulate, reset,
    update(dt) {
      if (!ctx.paused) {
        updatePlayer(dt); restKnives(dt);
        for (let i = projectiles.length - 1; i >= 0; i--) {
          const g = projectiles[i]; g.t += dt;
          const n = Math.max(1, Math.ceil(dt / (1 / 90))), h = dt / n;
          if (g.kind === 'knife') {
            let rest = g.t > 12; for (let k = 0; k < n && !rest; k++) rest = flyKnife(g, h);
            g.mesh.position.copy(g.pos); if (!rest) aimKnife(g, g.t * (g.spent ? 9 : 26)); else { projectiles.splice(i, 1); g.t = 0; resting.push(g); if (resting.length > KNIFE.max) { const o = resting.shift(); freeMesh(o.mk, o.mesh); } }
            continue;
          }
          for (let k = 0; k < n; k++) {
            g.s.ground = false;
            const b = step(g.pos, g.vel, h, g.s);
            if (b > 1.2) events.emit('grenade:bounce', { pos: g.pos.clone(), kind: g.kind, speed: b });
          }
          const sp = g.vel.length();
          if (g.kind === 'smoke' && sp < 0.3 && g.s.ground) g.rest += dt; else g.rest = 0;
          g.mesh.position.copy(g.pos);
          if (sp > 0.5) { _q.setFromAxisAngle(g.spin, g.w * dt * Math.min(1, sp / 6)); g.mesh.quaternion.premultiply(_q); }
          if (g.kind === 'frag' && !g.warned && g.t > 0.8) { g.warned = true; warnBots(g); }
          const pop = g.kind === 'frag' ? g.t >= FRAG.fuse : g.kind === 'flash' ? g.t >= FLASH_FUSE : (g.rest > 0.25 || g.t >= SMOKE_MAX_FUSE);
          if (pop) {
            if (g.kind === 'frag') { freeMesh(g.mk, g.mesh); projectiles.splice(i, 1); popFrag(g); }
            else if (g.kind === 'flash') { popFlash(g); freeMesh(g.mk, g.mesh); projectiles.splice(i, 1); }
            else if (!g.done) { g.done = true; popSmoke(g); g.t = -100; g.kind = 'spent'; }
          }
          if (g.kind === 'spent' && g.t > -100 + SMOKE.life) { freeMesh(g.mk, g.mesh); projectiles.splice(i, 1); }
        }
      }
      smokeR.update(ctx.paused ? 0 : dt);
      updateOverlays(ctx.paused ? 0 : dt);
    },
  };
  return api;
}
