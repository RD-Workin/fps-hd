// Moving background of the home menu: a picture in two layers (the place, and the soldiers cut out in front of it) that slowly
// zooms and follows the mouse, plus dust, rain or fog drawn above it for the weather chosen. Pictures: scripts/menu/shots.cjs
//   <name>.jpg   the whole picture          <name>-front.webp   its soldiers alone (optional: the layer stays empty without it)
const PULL = [10, 26]; // px each layer moves for the mouse at the edge of the screen
const FX = { clear: [46, 'dust'], random: [46, 'dust'], rain: [150, 'rain'], storm: [230, 'rain'], fog: [18, 'dust'] };

export function createBackdrop(box, asset) {
  box.innerHTML = '<div class="lay"><img alt=""><img alt=""></div><div class="lay"><img alt=""><img alt=""></div><div class="fog"></div><canvas></canvas><i></i>';
  const lays = [...box.querySelectorAll('.lay')], cv = box.querySelector('canvas'), g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  let front = null, want = '', on = false, raf = 0, last = 0, kind = 'clear', night = false, bits = [], bolt = 0;
  const to = { x: 0, y: 0 }, at = { x: 0, y: 0 };

  function set(name, s) {
    night = s.night === 'night'; if (kind !== s.weather) { kind = s.weather; bits = []; }
    box.dataset.wx = kind; box.classList.toggle('night', night);
    if (want === name) return; want = name;
    const next = front === lays[0] ? lays[1] : lays[0], [a, b] = next.children;
    a.src = asset(name + '.jpg'); b.hidden = true; b.src = asset(name + '-front.webp');
    const cut = b.decode().then(() => true, () => false);
    a.decode().then(async () => { const has = await cut; if (want !== name) return; b.hidden = !has; next.classList.add('on'); front?.classList.remove('on'); front = next; }, () => { /* the live view of the map stays visible */ });
  }

  function seed(W, H) {
    const [n, type] = FX[kind] || FX.clear;
    bits = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, z: 0.3 + Math.random() * 0.7, p: Math.random() * 6.28 })); bits.type = type;
  }
  function frame(t) {
    raf = on ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    const k = 1 - Math.exp(-dt * 4); at.x += (to.x - at.x) * k; at.y += (to.y - at.y) * k;
    if (front) [...front.children].forEach((im, i) => { im.style.translate = `${(-at.x * PULL[i]).toFixed(2)}px ${(-at.y * PULL[i] * 0.5).toFixed(2)}px`; });
    const W = box.clientWidth, H = box.clientHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; bits = []; }
    if (!bits.length) seed(W, H);
    g.clearRect(0, 0, W, H);
    if (bits.type === 'rain') {
      g.strokeStyle = night ? 'rgba(170, 195, 220, .34)' : 'rgba(225, 236, 246, .42)'; g.lineWidth = 1.2; g.beginPath();
      for (const b of bits) { b.y += (900 + 700 * b.z) * dt; b.x -= 190 * b.z * dt; if (b.y > H) { b.y = -30; b.x = Math.random() * (W + 200); } g.moveTo(b.x, b.y); g.lineTo(b.x + 5 * b.z, b.y - 26 * b.z); }
      g.stroke();
      if (kind === 'storm') { if (bolt <= 0 && Math.random() < dt * 0.12) bolt = 0.45; if (bolt > 0) { bolt -= dt; g.fillStyle = `rgba(214, 230, 255, ${(Math.max(0, bolt) * (bolt > 0.3 || bolt < 0.2 ? 0.55 : 0.1)).toFixed(3)})`; g.fillRect(0, 0, W, H); } }
    } else {
      g.fillStyle = night ? '#9fc3e6' : '#ffe7c2';
      for (const b of bits) { b.p += dt * 0.6; b.x += (14 * b.z + Math.sin(b.p) * 6) * dt; b.y -= (7 * b.z + Math.cos(b.p * 1.3) * 4) * dt; if (b.x > W + 5) b.x = -5; if (b.y < -5) b.y = H + 5;
        g.globalAlpha = (0.16 + 0.3 * b.z) * (0.6 + 0.4 * Math.sin(b.p * 2)); g.beginPath(); g.arc(b.x, b.y, 0.6 + b.z * 1.5, 0, 6.29); g.fill(); }
      g.globalAlpha = 1;
    }
  }
  addEventListener('pointermove', e => { if (on) { to.x = e.clientX / innerWidth * 2 - 1; to.y = e.clientY / innerHeight * 2 - 1; } });
  return {
    set,
    get ready() { return !!front; },
    run(v) { on = v && !calm.matches; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } },
  };
}
