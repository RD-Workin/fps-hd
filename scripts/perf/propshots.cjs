// Close-up screenshots of HD props (dev only): A/B check of a props.glb change (texture compression, resizing).
// node scripts/perf/propshots.cjs http://localhost:4173/ outdir  -> outdir/<model>.png, camera 1.6 m from the first instance
const { chromium } = require('playwright');
const MODELS = (process.env.MODELS || 'wooden_military_crate,cardboard_box_01,Barrel_01,technical_truck,date_palm,exterior_aircon_unit,street_lamp_01,sandbag_wall,ceramic_vase_02,covered_car').split(',');
(async () => {
  const [url = 'http://localhost:4173/?carte=port', out = '/tmp/shots'] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 400 } });
  await p.goto(url + (url.includes('?') ? '&' : '?') + 'hud=0', { waitUntil: 'commit' });
  await p.waitForFunction(() => window.__prewarmed, null, { timeout: 300000, polling: 1000 });
  await p.evaluate(() => { document.querySelectorAll('body > div:not(#app)').forEach(d => d.style.display = 'none'); window.__ctx.world.setQuality('high'); });
  for (const n of MODELS) {
    const ok = await p.evaluate(async (n) => {
      const ctx0 = window.__ctx; ctx0.paused = true; ctx0.game.update = () => {}; ctx0.hud.update = () => {}; ctx0.player.update = () => {}; await new Promise(r => requestAnimationFrame(r));
      const ctx = window.__ctx, THREE = window.__THREE, g = ctx.scene.getObjectByName('world_props_hd');
      const im = g.children.find(m => m.name === 'hdprop_' + n && m.isInstancedMesh); if (!im) return false;
      const M = new THREE.Matrix4(); im.getMatrixAt(0, M); const c = new THREE.Vector3().setFromMatrixPosition(M);
      const big = /truck|palm|car|lamp/.test(n) ? 5 : 1.6;
      ctx.paused = true; ctx.camera.position.set(c.x + big * 0.7, c.y + big * 0.55 + 0.4, c.z + big * 0.7); ctx.camera.lookAt(c.x, c.y + (big > 2 ? 1 : 0.3), c.z); ctx.camera.updateMatrixWorld(true);
      for (const o of ctx.camera.children) o.visible = false;
      for (const m of g.children) if (m.userData.small) m.visible = true; // distance fade follows world.update, not run here
      ctx.world.render(1 / 60); ctx.world.render(1 / 60); return ctx.renderer.domElement.toDataURL('image/png');
    }, n);
    if (ok) require('fs').writeFileSync(`${out}/${n}.png`, Buffer.from(ok.split(',')[1], 'base64'));
  }
  await b.close();
})();
