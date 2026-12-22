// Bomb visuals (owned by the game module): HD charge (bomb.glb) with its LCD countdown and blinking red LED (beep rate
// accelerates as the timer runs out), pickup marker on the ground, copy on the carrier's back, scorch mark after the explosion.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { track } from '../core/loading.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return { tex: t, canvas: c, g };
}

function glowTexture(inner, outer) {
  return canvasTex(64, 64, (g, w, h) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, inner); gr.addColorStop(0.35, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }).tex;
}

// HD model (scripts/gfx/bomb: modelled in Blender, one baked 1024 atlas). Nodes: 'bomb' (one mesh), 'lcd' (screen plane) and
// 'led' (lens) driven below, 'bomb_far' (light copy for the carrier's back). Front (keypad legends) = +Z.
const BASE = (import.meta.env?.BASE_URL ?? '/') + 'assets/weapons/';
export const bombReady = typeof document === 'undefined' ? Promise.resolve(null)
  : new Promise((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(BASE + 'bomb.glb', g => res(g.scene), track('bomb.glb'), rej))
    .catch(e => { console.warn('[game] bomb model unavailable', e); return null; });

const LCD_W = 256, LCD_H = 104;
function createBomb() {
  const root = new THREE.Group(); root.name = 'bomb';
  const lcd = canvasTex(LCD_W, LCD_H, () => {});
  lcd.tex.flipY = false; // glTF UVs
  const lcdMat = new THREE.MeshBasicMaterial({ map: lcd.tex, toneMapped: false });
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x5a0a08, roughness: 0.12, metalness: 0, emissive: 0xff2010, emissiveIntensity: 0 });
  const led = new THREE.Object3D(); led.position.set(0.05, 0.17, -0.05); root.add(led); // replaced by the lens position
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture('rgba(255,90,70,1)', 'rgba(255,0,0,0.45)'), color: 0xffffff,
    blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
  }));
  root.add(glow);
  // soft contact shadow under the tray: grounds it where the sun does not reach
  const under = canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#000'; g.filter = 'blur(5px)'; g.fillRect(13, 13, w - 26, h - 26);
  }).tex;
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.52),
    new THREE.MeshBasicMaterial({ map: under, color: 0x000000, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  contact.rotation.x = -Math.PI / 2; contact.position.y = 0.006; root.add(contact);
  const pack = new THREE.Group(); // light copy, base against the back
  bombReady.then(scene => {
    if (!scene) { // file missing: a plain case, still visible
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.28), new THREE.MeshStandardMaterial({ color: 0x3a3a22, roughness: 0.6 }));
      box.position.y = 0.07; box.castShadow = box.receiveShadow = true; root.add(box); pack.add(box.clone()); return;
    }
    scene.updateMatrixWorld(true);
    const take = n => { const o = scene.getObjectByName(n); if (o) o.removeFromParent(); return o; };
    const body = take('bomb'), screen = take('lcd'), lens = take('led'), far = take('bomb_far');
    for (const o of [body, far]) o.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; if (m.material.map) m.material.map.anisotropy = 8; } });
    screen.material = lcdMat; lens.material = ledMat;
    root.add(body, screen, lens); pack.add(far);
    new THREE.Box3().setFromObject(lens).getCenter(led.position); // (still at the origin of its own scene)
    root.worldToLocal(led.position); glow.position.copy(led.position); glow.position.y += 0.01;
  });
  return { root, pack, lcd, led, ledMat, glow, contact };
}

// seven-segment digits, unlit segments faintly visible like on a real display
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g' };
function drawLcd(lcd, text, color, off) {
  const { g } = lcd, W = LCD_W, H = LCD_H;
  g.shadowBlur = 0; g.fillStyle = '#090b0a'; g.fillRect(0, 0, W, H);
  const seg = (x, y, w, h, n) => { // one segment as a bar with pointed ends
    const t = 8, m = y + h / 2, L = { a: [x, y, 1], g: [x, m, 1], d: [x, y + h, 1], f: [x, y, 0], b: [x + w, y, 0], e: [x, m, 0], c: [x + w, m, 0] }[n];
    const len = L[2] ? w : h / 2, k = 2.5, r = t / 2, p = L[2] ? (u, v) => [L[0] + u, L[1] + v] : (u, v) => [L[0] + v, L[1] + u];
    g.beginPath(); [[k, 0], [k + r, -r], [len - k - r, -r], [len - k, 0], [len - k - r, r], [k + r, r]].forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...p(...q))); g.fill();
  };
  const w = 30, h = 62, y = (H - h) / 2, xs = [22, 72, 0, 150, 200];
  g.save(); g.transform(1, 0, -0.08, 1, 6, 0);
  for (const lit of [false, true]) {
    g.fillStyle = lit ? color : off; g.shadowColor = color; g.shadowBlur = lit ? 9 : 0;
    [...text].forEach((c, i) => {
      if (c === ':') { for (const v of [0.3, 0.7]) { g.beginPath(); g.arc(126, y + h * v, 5, 0, 7); g.fill(); } return; }
      for (const n of lit ? SEG[c] || '' : 'abcdefg') seg(xs[i], y, w, h, n);
    });
  }
  g.restore(); g.shadowBlur = 0;
  const gl = g.createLinearGradient(0, 0, W * 0.7, H); gl.addColorStop(0, 'rgba(255,255,255,.09)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.fillStyle = gl; g.fillRect(0, 0, W, H); // glass
  lcd.tex.needsUpdate = true;
}

export function createBombVisuals(ctx) {
  const scene = ctx.scene;
  const bomb = createBomb();
  bomb.root.visible = false;
  scene?.add(bomb.root);

  // LED light: always in the scene (toggling lights forces shader recompiles) — intensity 0 when hidden.
  const light = new THREE.PointLight(0xff2a1a, 0, 4, 2);
  scene?.add(light);

  // Pickup marker (bomb on the ground): a thin ring on the floor and a faint column of light, seen from afar.
  const marker = new THREE.Group(); marker.visible = false; scene?.add(marker);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.47, 0.5, 64), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; marker.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.575, 64, 1, 0, Math.PI * 1.5), ringMat.clone());
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.03; marker.add(ring2);
  const beamTex = canvasTex(64, 128, (g, w, h) => { // soft on every side, turned to the camera
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, 'rgba(255,180,40,0)'); gr.addColorStop(0.5, 'rgba(255,180,40,1)'); gr.addColorStop(1, 'rgba(255,180,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, w, h);
  }).tex;
  const beam = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.6),
    new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  beam.position.y = 1.32; marker.add(beam);

  ctx.world?.noAO?.push(marker, bomb.contact, bomb.glow); // see-through: out of the AO pre-pass (the LED glow drew a dark rectangle behind the bomb)

  // On the back of a bot carrier (third person only).
  const pack = new THREE.Group(); pack.visible = false; scene?.add(pack);
  bomb.pack.scale.setScalar(0.86); bomb.pack.rotation.x = Math.PI / 2; pack.add(bomb.pack);

  // Scorch decal after explosion.
  const scorchTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, 'rgba(5,5,5,0.95)'); gr.addColorStop(0.5, 'rgba(15,12,10,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * 80;
      g.strokeStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.4})`; g.lineWidth = 1 + Math.random() * 4;
      g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.stroke();
    }
  }).tex;
  const scorch = new THREE.Mesh(new THREE.PlaneGeometry(7, 7),
    new THREE.MeshStandardMaterial({ map: scorchTex, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
  scorch.rotation.x = -Math.PI / 2; scorch.visible = false; scene?.add(scorch);

  let t = 0, beepClock = 0, lastLcd = '', yawSeed = 0;
  const tmp = new THREE.Vector3(), RED = '#ff3b2f', GREEN = '#55ff66';

  function setLcd(text, color) {
    const key = text + color; if (key === lastLcd) return; lastLcd = key; drawLcd(bomb.lcd, text, color, color === RED ? '#240a08' : '#0c1a0f');
  }
  setLcd('--:--', GREEN);

  return {
    // flash: 0..1 current LED brightness (exposed for HUD/tests)
    flash: 0,
    beepInterval: 1,
    reset() {
      scorch.visible = false; bomb.root.visible = false; marker.visible = false; pack.visible = false;
      light.intensity = 0; beepClock = 0; this.flash = 0;
    },
    placeAt(pos, yaw) {
      bomb.root.position.copy(pos); bomb.root.rotation.set(0, yaw || 0, 0); yawSeed = yaw || 0;
    },
    scorchAt(pos) { scorch.position.set(pos.x, (pos.y || 0) + 0.02, pos.z); scorch.rotation.z = Math.random() * 6.28; scorch.visible = true; },
    update(dt, game) {
      t += dt;
      const b = game.bomb;
      const st = b.state;
      // dropped / planted / defused: bomb visible in world
      const onGround = (st === 'dropped' || st === 'planted' || st === 'defused') && b.position;
      bomb.root.visible = !!onGround;
      if (onGround) bomb.root.position.copy(b.position);
      // LED + LCD
      let flash = 0;
      if (st === 'planted') {
        const tl = Math.max(0, b.timeLeft);
        // interval shrinks from ~1 s to ~0.1 s as the timer runs out
        const k = tl / 40;
        const interval = Math.max(0.09, 0.1 + 0.9 * k * k + (tl > 10 ? 0.0 : 0));
        this.beepInterval = interval;
        beepClock += dt;
        if (beepClock >= interval) beepClock %= interval;
        const on = Math.min(interval * 0.45, 0.12);
        flash = beepClock < on ? 1 : Math.max(0, 1 - (beepClock - on) / 0.08) * 0.0;
        if (tl < 2) flash = Math.max(flash, 0.5 + 0.5 * Math.sin(t * 40));
        const s = Math.ceil(tl);
        setLcd(`${String(s / 60 | 0).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, RED);
      } else if (st === 'defused') {
        flash = 0; setLcd('00:00', GREEN);
      } else if (st === 'dropped') {
        flash = (t % 2) < 0.08 ? 0.4 : 0; setLcd('--:--', GREEN);
      }
      this.flash = flash;
      const safe = st === 'defused';
      bomb.ledMat.emissive.setHex(safe ? 0x18ff40 : 0xff2010); bomb.ledMat.emissiveIntensity = safe ? 1.6 : flash * 6;
      bomb.glow.material.opacity = st === 'defused' ? 0 : flash;
      bomb.glow.scale.setScalar(0.18 + flash * 0.22);
      if (onGround && flash > 0) {
        bomb.led.getWorldPosition(tmp); light.position.copy(tmp).y += 0.1; light.intensity = flash * 1.8;
      } else light.intensity = 0;

      // pickup marker
      marker.visible = st === 'dropped' && !!b.position && (!b.opening || ctx.player?.team === 'ATK'); // not a hint for the defenders
      if (marker.visible) {
        marker.position.copy(b.position);
        const pulse = 0.5 + 0.5 * Math.sin(t * 4);
        ring.scale.setScalar(0.94 + pulse * 0.12); ring.material.opacity = 0.35 + pulse * 0.4;
        ring2.rotation.z = t * 1.5;
        beam.material.opacity = 0.34 + pulse * 0.16;
        const cam = ctx.camera?.position; if (cam) beam.rotation.y = Math.atan2(cam.x - b.position.x, cam.z - b.position.z);
      }

      // backpack on a bot carrier (we need its yaw to orient it)
      const c = b.carrier;
      pack.visible = st === 'carried' && !!c && c.alive && !c.isPlayer && typeof c.yaw === 'number' && !!c.position;
      if (pack.visible) {
        const back = tmp.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
        pack.position.copy(c.position).addScaledVector(back, 0.22); pack.position.y += (c.height || 1.8) * 0.68;
        pack.rotation.set(0, c.yaw, 0);
      }
    },
  };
}
