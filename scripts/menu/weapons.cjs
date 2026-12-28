// Menu pictures of the weapons (public/assets/ui/weapons/<id>.webp, transparent, barrel to the left).
// Needs the vite dev server on :5199, then: node scripts/menu/weapons.cjs [ids...]
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const IDS = ['rifle', 'kr7', 'c2', 'sr3', 'sniper', 'frelon', 'vega', 'brisant', 'enclume', 'm50', 'p9', 'g45', 'faucon', 'mistral', 'guepard', 'rafale', 'vipere', 'trident', 'murene', 'orage', 'colosse', 'tonnerre', 'rempart', 'guepe', 'lynx', 'knife', 'throwknife'];
(async () => {
  const out = path.join(__dirname, '../../public/assets/ui/weapons'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 200, height: 120 } });
  p.on('pageerror', e => console.log('error', e.message));
  await p.goto((process.env.GAME_URL || 'http://localhost:5199/') + 'scripts/weapons/lab/index.html');
  await p.waitForFunction(() => window.lab?.ready, null, { timeout: 60000 });
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : IDS) {
    const url = await p.evaluate(async id => {
      const { hdLib, frameInv } = await import('/src/weapon/hdskin.js');
      const T = window.__THREE, RoomEnvironment = window.__Room;
      const blade = /knife/.test(id) && (await import('/src/weapon/blades.js')).bladeModel(id), src = blade || hdLib()[id]?.w; if (!src) return null;
      const r = window.__r ||= new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      r.setSize(1200, 460, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.25; r.setClearColor(0, 0);
      const s = new T.Scene(), g = blade || src.clone(true); if (!blade) { g.matrixAutoUpdate = false; g.matrix.copy(src.matrixWorld).premultiply(frameInv(src)); } s.add(g); g.updateMatrixWorld(true);
      s.environment = new T.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.75;
      const key = new T.DirectionalLight(0xfff0dc, 3.2); key.position.set(-2.5, 3, -1); s.add(key);
      const rim = new T.DirectionalLight(0x9fd8ff, 2.2); rim.position.set(1.5, 2.5, 2); s.add(rim);
      const bb = new T.Box3().setFromObject(g), c = bb.getCenter(new T.Vector3());
      const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 20); cam.position.set(c.x - 4, c.y + 0.35, c.z - 0.9); cam.lookAt(c); cam.updateMatrixWorld();
      const v = new T.Vector3(), lo = new T.Vector2(9, 9), hi = new T.Vector2(-9, -9); // fit the projected vertices
      g.traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position; for (let i = 0; i < P.count; i += 3) { v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(cam.matrixWorldInverse); lo.min(v); hi.max(v); } });
      const asp = 1200 / 460, h = Math.max(hi.y - lo.y, (hi.x - lo.x) / asp) * 0.53, mx = (lo.x + hi.x) / 2, my = (lo.y + hi.y) / 2;
      cam.left = mx - h * asp; cam.right = mx + h * asp; cam.top = my + h; cam.bottom = my - h; cam.updateProjectionMatrix();
      r.render(s, cam); return r.domElement.toDataURL('image/webp', 0.88);
    }, id);
    if (!url) { console.log(id, 'no HD model'); continue; }
    const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, id + '.webp'), buf); console.log(id, Math.round(buf.length / 1024) + ' KB');
  }
  await b.close();
})();
