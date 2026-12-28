// Fast first-person weapon check (lab page, no map): hip, ADS and reload frames per weapon (vite dev server on :5199).
// node scripts/weapons/vmlab.cjs outdir [ids...]   env: FRAMES=0.08,0.2,... (reload fractions), TAC=1 (tactical reload), SHEET=1
const { chromium } = require('playwright');
(async () => {
  const [out = '/tmp/vm', ...argIds] = process.argv.slice(2);
  require('fs').mkdirSync(out, { recursive: true });
  const ids = argIds.length ? argIds : ['rifle', 'sniper', 'p9', 'g45', 'm50', 'frelon', 'vega', 'brisant', 'enclume', 'kr7', 'c2', 'sr3', 'faucon', 'mistral', 'guepard', 'rafale', 'vipere', 'trident', 'murene', 'orage', 'colosse', 'tonnerre', 'rempart', 'guepe', 'lynx'];
  const frames = (process.env.FRAMES || '0.06,0.15,0.25,0.35,0.45,0.52,0.6,0.7,0.8,0.92').split(',').map(Number);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('http://localhost:5199/scripts/weapons/lab/index.html');
  await p.waitForFunction(() => window.lab && window.lab.ready, null, { timeout: 60000 });
  const shot = async name => { await p.waitForTimeout(120); await p.screenshot({ path: `${out}/${name}.png` }); };
  for (const id of ids) {
    await p.evaluate(id => { lab.ctx.input.aimDown = false; lab.give(id); }, id); await shot(`${id}_hip`);
    await p.evaluate(() => { lab.ctx.input.aimDown = true; lab.step(60); }); await shot(`${id}_ads`);
    await p.evaluate(() => { lab.ctx.input.aimDown = false; lab.step(60); });
    const dur = await p.evaluate(tac => { const w = lab.w; w.mag = tac ? 3 : 0; w.reserve = 90; w.startReload(); return w.def.shell ? 0 : (tac ? w.def.reloadTac : w.def.reloadEmpty) || 2; }, !!process.env.TAC);
    if (!dur) { await p.evaluate(() => lab.step(400)); continue; }
    let t = 0;
    for (const f of frames) { const n = Math.max(0, Math.round((f * dur - t) * 120)); await p.evaluate(n => lab.step(n, 1 / 120), n); t += n / 120; await shot(`${id}_r${String(Math.round(f * 100)).padStart(2, '0')}`); }
    await p.evaluate(() => lab.step(400));
  }
  console.log('errors', JSON.stringify(errs.slice(0, 12)));
  await b.close();
  if (process.env.SHEET !== '0') {
    const { execFileSync } = require('child_process');
    execFileSync('python3', ['-c', `
import sys,glob,os
from PIL import Image
out=sys.argv[1]
for id in sys.argv[2:]:
  fs=[f'{out}/{id}_hip.png',f'{out}/{id}_ads.png']+sorted(glob.glob(f'{out}/{id}_r*.png'))
  fs=[f for f in fs if os.path.exists(f)]
  W,H=480,270; S=Image.new('RGB',(W*3,H*((len(fs)+2)//3)))
  for i,f in enumerate(fs): S.paste(Image.open(f).resize((W,H)),((i%3)*W,(i//3)*H))
  S.save(f'{out}/sheet_{id}.png')
`, out, ...ids]);
  }
})();
