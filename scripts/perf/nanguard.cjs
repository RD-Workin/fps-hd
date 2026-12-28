// NaN guard check (dev only): puts a small quad that outputs NaN in front of the camera and counts the black pixels of
// the final image. Without the bloom guard (world/env.js) the NaN spreads over a large part of the screen.
// node scripts/perf/nanguard.cjs http://localhost:4173/?carte
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  p.on('console', m => { if (/error|shader/i.test(m.text())) console.log(m.text().slice(0, 300)); });
  await p.goto(process.argv[2] || 'http://localhost:4173/?carte=port', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__ctx?.world?.post, null, { timeout: 300000 });
  await p.waitForTimeout(5000);
  const r = await p.evaluate(() => {
    const ctx = window.__ctx, THREE = window.__THREE;
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 0.02), new THREE.ShaderMaterial({ uniforms: { z: { value: 0 } }, vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform float z; void main(){ float n = z > 0.5 ? 1.0 : uintBitsToFloat(0x7fc00000u); gl_FragColor = vec4(n, n, n, 1.0); }' }));
    q.position.set(0, 0, -1); ctx.camera.add(q); ctx.paused = true;
    const R = ctx.renderer, C = ctx.world.post.composer, gt = ctx.world.post.gtao, og = gt.render; let bad = -1;
    gt.render = function (...a) { const t = C.readBuffer, A = new Uint16Array(t.width * t.height * 4); R.readRenderTargetPixels(t, 0, 0, t.width, t.height, A); bad = 0; for (let i = 0; i < A.length; i++) if ((i & 3) !== 3 && (A[i] & 0x7c00) === 0x7c00) bad++; return og.apply(this, a); };
    const count = (zv) => { q.material.uniforms.z.value = zv; q.frustumCulled = false; q.renderOrder = 999; q.material.depthTest = false; ctx.world.render(1 / 60); window.__bad = (window.__bad || '') + ' ' + bad;
      const c = ctx.renderer.domElement, g = document.createElement('canvas'); g.width = 480; g.height = 270; const x = g.getContext('2d'); x.drawImage(c, 0, 0, 480, 270);
      const d = x.getImageData(0, 0, 480, 270).data; let black = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 6) black++; return black; };
    return { blackWithoutNaN: count(1), blackWithNaN: count(0), sceneNonFinite: window.__bad, quadPixels: '~ ' + Math.round((0.02 / (2 * Math.tan(37.5 * Math.PI / 180))) ** 2 * 270 * 270) };
  });
  console.log(JSON.stringify(r));
  await b.close();
})();
