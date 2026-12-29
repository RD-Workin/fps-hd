// Menu pictures of the attachments (public/assets/ui/optics/<id>.webp, transparent), rendered from public/assets/weapons/optics.glb.
// node scripts/gfx/optics/icons.cjs [id ...]   (vite dev server on :5199)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const IDS = ['reddot', 'reflex', 'cobra', 'holo', 'holo2', 'scope2', 'scope3', 'scope4', 'silencer', 'comp', 'brake', 'hider', 'barrel', 'grip', 'angled', 'stop', 'bipod', 'laser', 'laser2', 'micro', 'saddle'], W = 240, H = 180, root = path.join(__dirname, '../../..');
(async () => {
  const out = path.join(root, 'public/assets/ui/optics'); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage(); p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  const html = `<!doctype html><script type="module">
    import * as THREE from '/node_modules/three/build/three.module.js'; import { GLTFLoader } from '/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
    import { RoomEnvironment } from '/node_modules/three/examples/jsm/environments/RoomEnvironment.js'; import { MeshoptDecoder } from '/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), k = 3; r.setSize(${W} * k, ${H} * k); r.toneMapping = THREE.ACESFilmicToneMapping;
    const s = new THREE.Scene(); s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.03).texture; s.environmentIntensity = 1.5;
    for (const [c, i, ...q] of [[0xffffff, 4, 3, 4, 2], [0xcfe2ff, 5, -4, 2, -2], [0xffffff, 1.2, -1, 1, 4]]) { const l = new THREE.DirectionalLight(c, i); l.position.set(...q); s.add(l); }
    const g = (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets/weapons/optics.glb')).scene; s.add(g);
    const lens = new THREE.MeshStandardMaterial({ color: 0x7fb4ff, roughness: 0.05, metalness: 1, transparent: true, opacity: 0.3, depthWrite: false });
    g.traverse(o => { if (o.isMesh && o.material.name === 'glass') o.material = lens; });
    const SEEN = { silencer: [-0.9, 0.3, -0.6], comp: [-0.8, 0.6, -0.6], brake: [-0.8, 0.5, -0.6], hider: [-0.8, 0.45, -0.6], barrel: [-0.9, 0.35, -0.6], grip: [-0.8, 0.15, 0.6], angled: [-1, 0.05, 0.35], stop: [-1, 0.05, 0.45], bipod: [-0.8, 0.35, -0.6], laser: [-0.9, 0.35, -0.6], laser2: [-0.9, 0.35, -0.6], micro: [-0.9, 0.25, -0.6], saddle: [-1, 0.3, 0.4], loop: [-0.9, 0.1, 0.5] };
    window.shot = id => { const box = new THREE.Box3(); for (const o of g.children) { o.visible = o.name.startsWith(id + '_') && !/_(eye|neck)$/.test(o.name); if (o.visible) box.expandByObject(o); }
      const c = new THREE.PerspectiveCamera(20, ${W} / ${H}, 0.01, 5), m = box.getCenter(new THREE.Vector3()), v = new THREE.Vector3(...(SEEN[id] || [0.72, 0.42, 0.95])).normalize(); let d = 0.1; const q = new THREE.Vector3();
      for (; d < 2; d += 0.004) { c.position.copy(m).addScaledVector(v, d); c.lookAt(m); c.updateMatrixWorld(); let ok = true; for (let i = 0; i < 8; i++) { q.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(c); if (Math.abs(q.x) > 1.08 || Math.abs(q.y) > 1.08) ok = false; } if (ok) break; }
      r.render(s, c); const e = document.createElement('canvas'); e.width = ${W}; e.height = ${H}; const x = e.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(r.domElement, 0, 0, ${W}, ${H}); return e.toDataURL('image/webp', 0.88); };
    window.ready = 1; </script>`;
  await p.route('**/icons.html', q => q.fulfill({ contentType: 'text/html', body: html })); await p.goto('http://localhost:5199/icons.html'); await p.waitForFunction(() => window.ready, null, { timeout: 60000 });
  for (const id of process.argv.length > 2 ? process.argv.slice(2) : IDS) { const d = await p.evaluate(i => shot(i), id); fs.writeFileSync(path.join(out, id + '.webp'), Buffer.from(d.split(',')[1], 'base64')); }
  await b.close();
})();
