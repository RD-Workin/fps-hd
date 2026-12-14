// Soldier close-up: node scripts/gfx/viewer.cjs out.png "query"   (vite dev server on :5199)
const { chromium } = require('playwright');
(async () => {
  const [out, q = 'n=2&cam=0.5&dist=2.6'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text()); });
  await p.goto('http://localhost:5199/src/soldiers/pipeline/viewer.html?' + q);
  await p.waitForFunction(() => window.__ready, null, { timeout: 180000 });
  await p.screenshot({ path: out }); await b.close();
})();
