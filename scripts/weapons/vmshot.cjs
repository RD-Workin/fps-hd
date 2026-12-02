// node scripts/weapons/vmshot.cjs out.png "m=p9&view=side" [...more queries -> out_1.png]  (needs `npx vite --port 5199` running)
const { chromium } = require('playwright');
(async () => {
  const [out, ...qs] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1000, height: 560 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  let i = 0;
  for (const q of qs) {
    await p.goto('http://localhost:5199/vmpreview.html?' + q);
    await p.waitForFunction(() => window.done, null, { timeout: 60000 }).catch(() => {});
    await p.screenshot({ path: qs.length > 1 ? out.replace('.png', `_${i++}.png`) : out });
  }
  if (errs.length) console.log('errors', JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
