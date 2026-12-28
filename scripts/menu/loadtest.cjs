// Loading screen: node scripts/menu/loadtest.cjs [folder for captures]   (GAME_URL=…, default vite on :5199)
// Every map, desktop and phone, with the 3D game held back: right pictures and names, tips that change, nothing left at the end.
const { chromium, devices } = require('playwright'), fs = require('fs'), dir = process.argv[2];
const RUNS = [['port', 'sd'], ['ruines', 'dom'], ['ville', 'tdm'], ['archipel', 'esc'], ['port', 'zombie', 1], ['archipel', 'esc', 1]];
(async () => {
  const b = await chromium.launch(); let bad = 0; const check = (ok, what) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what); };
  if (dir) fs.mkdirSync(dir, { recursive: true });
  await Promise.all(RUNS.map(async ([map, mode, phone]) => {
    const c = await b.newContext(phone ? { ...devices['iPhone 13 landscape'], defaultBrowserType: undefined } : { viewport: { width: 1600, height: 900 } }), p = await c.newPage(), name = `${map} ${mode}${phone ? ' phone' : ''}`, asked = [], errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('response', r => /ui\/loading\//.test(r.url()) && asked.push([r.url().split('/').pop(), r.status()]));
    await p.route(/\/main(-\w+)?\.js|\.glb/, () => {}); // the game never starts: only the loading screen runs
    await p.addInitScript(([map, mode]) => localStorage.setItem('nova.hud', JSON.stringify({ map, mode })), [map, mode]);
    await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte', { waitUntil: 'commit' });
    const state = () => p.evaluate(() => ({ tip: document.getElementById('ld-tip').textContent, map: document.getElementById('ld-map').textContent, mode: document.getElementById('ld-mode').textContent, pics: [...document.querySelectorAll('.ld-pics img')].map(i => i.src), box: (r => [r.left, r.right, r.bottom, innerWidth, innerHeight])(document.getElementById('ld-tip').getBoundingClientRect()) }));
    await p.waitForSelector('.ld-pics img.on', { timeout: 20000 }); await p.waitForTimeout(1500); const one = await state();
    if (dir) await p.screenshot({ path: `${dir}/${name.replace(/ /g, '-')}.jpg`, type: 'jpeg', quality: 88 });
    await p.waitForTimeout(8000); const two = await state();
    check(one.tip && two.tip && one.tip !== two.tip && !/[{}]|undefined/.test(one.tip + two.tip), `${name}: ${one.map} / ${one.mode}: « ${one.tip} » then « ${two.tip} »`);
    check(one.pics.length === 1 && two.pics.length === 1 && one.pics[0] !== two.pics[0] && asked.every(([f, s]) => s === 200 && f.startsWith(map + '-') && f.includes('-s.') === !!phone), `${name}: pictures ${asked.join(' ')}`);
    check(one.box[0] >= 0 && one.box[1] <= one.box[3] && one.box[2] <= one.box[4], `${name}: tip inside the screen`); check(!errors.length, `${name}: no error ${errors}`);
    await c.close();
  }));
  await b.close(); console.log(bad ? `${bad} FAILED` : 'all passed'); process.exit(bad ? 1 : 0);
})();
