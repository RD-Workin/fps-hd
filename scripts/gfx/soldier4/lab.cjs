// Soldier lab: node scripts/gfx/soldier4/lab.cjs outdir shots.json   (vite dev server on :5199)
// shots.json: { name: { list: [...], cam, at, fov, size } } (see lab.html)
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [out, file] = process.argv.slice(2), shots = JSON.parse(fs.readFileSync(file, 'utf8')); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
  p.on('pageerror', e => { console.log('ERR', e.message, e.stack?.slice(0, 300)); if (!ready) process.exit(1); }); p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall/.test(m.text())) console.log(m.text().slice(0, 400)); });
  let ready = false;
  await p.goto('http://localhost:5199/scripts/gfx/soldier4/lab.html');
  await p.waitForFunction(() => window.__ready, null, { timeout: 40000 });
  ready = true;
  for (const [k, s] of Object.entries(shots)) { await p.evaluate(s => window.lab.shot(s), s); await p.locator('canvas').screenshot({ path: `${out}/${k}.jpg`, type: 'jpeg', quality: 88 }); }
  await b.close();
})();
