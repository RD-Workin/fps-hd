// The weapons of the classes shown as they are equipped (hud/classes.js, hud/armory/preview.js, weapon/gunmodel.js): attachments and camouflage
// on the pictures and on the page of the weapon, in the menu and over the match. node scripts/menu/equiptest.cjs [outdir]   (vite dev server on :5199). Exit code 1 on failure.
const { chromium } = require('playwright');
const { page, enter } = require('./enter.cjs');
const out = process.argv[2]; if (out) require('fs').mkdirSync(out, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await (await b.newContext({ viewport: { width: 1440, height: 810 } })).newPage(); let bad = 0;
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  p.on('console', m => { if (/\[classes\]|\[armory\]/.test(m.text()) || (m.type() === 'error' && /shader|WebGLProgram/i.test(m.text()))) { bad++; console.log('CONSOLE', m.text().slice(0, 400)); } });
  const ev = (f, a) => p.evaluate(f, a), shot = (n, o = {}) => out && p.screenshot({ path: `${out}/${n}.png`, ...o });
  const idle = () => p.waitForFunction(() => ![...document.querySelectorAll('img[data-ask]')].some(o => o.offsetParent), null, { timeout: 60000, polling: 30 });
  const src = s => p.getAttribute(s, 'src').then(v => (v.startsWith('data:image/') ? v : v.split('/').pop())); // a photo by its name, a picture made here in full
  await p.addInitScript(() => {
    localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, mode: 'tdm' })); sessionStorage.setItem('nova.profileChosen', '1');
    const K = ['rifle', 'kr7', 'c2', 'faucon', 'mistral', 'trident', 'frelon', 'vega', 'guepard', 'rafale', 'vipere', 'murene', 'brisant', 'tonnerre', 'enclume', 'rempart', 'sr3', 'orage', 'sniper', 'colosse'];
    if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'a', list: [{ id: 'a', name: 'Recrue', xp: 1e6, weapons: Object.fromEntries(K.map(k => [k, { kills: 5000 }])), camos: { rifle: { won: ['or', 'foret'], on: null }, p9: { won: ['tigre'], on: 'tigre' }, knife: { won: ['nova'], on: 'nova' }, vega: { won: ['cerisier'], on: 'cerisier' } } }] }));
  });
  await p.goto('http://localhost:5199/?carte=port', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx && __ctx.hud && !__ctx.loading, null, { timeout: 240000 });
  await ev(() => { window.__draw = __ctx.world.render; __ctx.world.render = () => {}; });
  const main = '.nv-cmain > img';
  await page(p, 'arms'); await idle();
  ok('bare weapon: its photo', await src(main) === 'rifle.webp' && await p.innerText('.nv-cmain .nv-eq') === 'Sans accessoire', await src(main));
  ok('pistol and knife with their camouflage', (await src('.nv-cslots [data-slot=secondary] .pic img')).startsWith('data:') && (await src('.nv-cslots [data-slot=knife] .pic img')).startsWith('data:'));

  // page of the weapon: what is under the mouse is shown on it, then what is worn
  const canvas = () => ev(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => { const c = document.querySelector('.nv-gunpic canvas'), k = document.createElement('canvas'), x = k.getContext('2d'); k.width = 90; k.height = 40; x.drawImage(c, 0, 0, 90, 40); r([...x.getImageData(0, 0, 90, 40).data].filter((v, i) => i % 4 === 3 && v > 60).length); }))));
  await p.emulateMedia({ reducedMotion: 'reduce' }); // it does not turn: only the attachments change the shape
  await p.click('.nv-cmain'); await p.click('[data-place=mag]'); await p.mouse.move(5, 5); await p.waitForTimeout(900); const bare = await canvas();
  await p.hover('[data-part=bigmag]'); await p.waitForTimeout(700); const tried = await canvas(); ok('attachment under the mouse shown on the weapon, not taken', tried !== bare && !await ev(() => __ctx.weapon.loadout.current.attach.mag), [bare, tried]);
  await p.mouse.move(5, 5); await p.waitForTimeout(700); ok('and taken off when the mouse leaves', await canvas() === bare, [bare, await canvas()]);
  for (const [place, part] of [['muzzle', 'silencer'], ['optic', 'scope4'], ['grip', 'grip'], ['mag', 'bigmag']]) { await p.click(`[data-place=${place}]`); await p.click(`[data-part=${part}]`); }
  await p.mouse.move(5, 5); await p.waitForTimeout(700); await shot('arme'); await p.click('.nv-gunp .nv-bk'); await idle();
  const dressed = await src(main); ok('class: picture with the attachments, and their names', dressed.startsWith('data:') && /Silencieux\s*Lunette ×4\s*Poignée verticale\s*Grand chargeur$/.test(await p.innerText('.nv-cmain .nv-eq')), await p.innerText('.nv-cmain .nv-eq'));
  ok('its tab shows the same', await src('.nv-ctabs [data-i="0"] img') === dressed);
  await p.click('.nv-cmain'); await p.click('[data-tab-gun=camo]'); await p.click('.nv-camos [data-c=or]'); await p.waitForTimeout(500); await p.click('.nv-gunp .nv-bk'); await idle();
  ok('class: the camouflage too', (await src(main)).startsWith('data:') && await src(main) !== dressed && /Or$/.test(await p.innerText('.nv-cmain .nv-eq'))); await p.waitForTimeout(600); await shot('classe');
  await p.click('.nv-cmain'); await p.click('.nv-swap'); await idle(); ok('list of the weapons: the same picture', await src('.nv-cards [data-w=rifle] img') === await src('.nv-wview .pic img') && await src('.nv-cards [data-w=kr7] img') === 'kr7.webp'); await p.waitForTimeout(500); await shot('liste');
  await p.click('.nv-slot .nv-bk'); await p.click('.nv-gunp .nv-bk');
  for (const [n, width, height] of [['telephone', 1100, 510], ['etroit', 420, 860]]) { await p.setViewportSize({ width, height }); await p.waitForTimeout(300); ok(`${n}: nothing sticks out`, await ev(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.nv-cmain .nv-eq, .nv-cslots .nv-eq')].every(e => { const r = e.getBoundingClientRect(), q = e.closest('button').getBoundingClientRect(); return r.right <= q.right && r.bottom <= q.bottom; }))); await shot(n); }
  await p.setViewportSize({ width: 1440, height: 810 });

  // every weapon takes its attachments: a picture for each
  const done = [], ids = await ev(() => __ctx.weapon.loadout.items.map(d => d.id));
  for (const [i, id] of ids.entries()) {
    await ev(async ([id, i]) => { const A = await import('/src/weapon/attachments.js'), a = {}; for (const [s] of A.SLOTS) { const l = A.optionsFor(id, s); a[s] = l[i % l.length] || null; } __ctx.weapon.loadout.edit(0, { primary: id, attach: a }); }, [id, i]);
    await idle(); if ((await src(main)).startsWith('data:')) done.push(id); if (out) { await p.waitForTimeout(550); await shot(`toutes_${id}`, { clip: { x: 406, y: 160, width: 986, height: 336 } }); }
  }
  ok('each of the weapons', done.length === ids.length && ids.length === 20, ids.filter(i => !done.includes(i)));
  await ev(() => __ctx.weapon.loadout.edit(0, { primary: 'rifle', attach: { muzzle: null, optic: null, grip: null, mag: null } })); await p.click('.nv-cmain'); await p.click('[data-tab-gun=camo]'); await p.click('.nv-camos [data-c=""]'); await p.click('.nv-gunp .nv-bk'); await idle(); ok('all taken off: the photo again', await src(main) === 'rifle.webp', await src(main));

  // over the match
  await ev(() => { __ctx.weapon.loadout.edit(0, { attach: { muzzle: 'silencer', optic: 'holo', grip: 'grip', mag: null } }); __ctx.world.render = window.__draw; });
  await enter(p); await p.waitForFunction(() => __ctx.input.locked, null, { timeout: 60000 }); await p.keyboard.press('KeyP'); await p.waitForFunction(() => !__ctx.input.locked, null, { timeout: 60000 }); await idle();
  ok('over the match', (await src(main)).startsWith('data:') && await ev(() => document.querySelector('.nv-menu').classList.contains('live') && !__ctx.paused)); await p.waitForTimeout(600); await shot('partie');
  await b.close(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
