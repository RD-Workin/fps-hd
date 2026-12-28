// Memory test: node scripts/touch/memtest.cjs [outdir]   (vite preview on :4173, or GAME_URL=…)
// Loads the game on an emulated phone and prints what the page takes along the loading bar (Safari kills a tab that takes
// too much): page = the renderer process (JS, decoded files), gpu = what WebGL holds, both in MB. Exit code 1 over the budget.
const { chromium } = require('playwright'), fs = require('fs');
const BUDGET = { page: +process.env.PAGE_MB || 900, gpu: +process.env.GPU_MB || 350 };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: 844, height: 342 }, screen: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
  const p = await c.newPage(), sys = await b.newBrowserCDPSession(); p.on('pageerror', e => console.log('PAGE ERROR', e.message));
  let full = 0; p.on('request', r => { if (/\/assets\/(world|weapons|soldiers|zombies)\/.*\.(glb|webp)$/.test(r.url()) && !/\/(phone|lite)\/assets/.test(r.url())) { full++; console.log('FULL SIZE', r.url()); } });
  await p.addInitScript(() => { // sizes of the live WebGL objects
    const M = window.__gl = { tex: 0, buf: 0, rb: 0, peak: 0, list: new Map() }, P = WebGL2RenderingContext.prototype, bound = {}; let unit = 0, tick = 0;
    const set = (kind, o, key, n, info) => { if (!o) return; let r = M.list.get(o); if (!r) M.list.set(o, r = { kind, parts: new Map(), n: 0 }); const d = n - (r.parts.get(key) || 0); r.parts.set(key, n); r.n += d; M[kind] += d; if (info) r.info ||= info; M.peak = Math.max(M.peak, M.tex + M.buf + M.rb); };
    const wrap = (name, f) => { const old = P[name]; P[name] = function (...a) { f.call(this, a); return old.apply(this, a); }; };
    const del = (name) => wrap(name, a => { const r = M.list.get(a[0]); if (r) { M[r.kind] -= r.n; M.list.delete(a[0]); } });
    const T = t => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t), bpp = f => ({ 0x8229: 1, 0x822b: 2, 0x8c43: 4, 0x8058: 4, 0x881a: 8, 0x8814: 16, 0x822d: 2, 0x822f: 4, 0x8c3a: 4, 0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x822e: 4 })[f] || 4;
    wrap('activeTexture', a => { unit = a[0]; }); wrap('bindTexture', a => { bound[unit + ':' + a[0]] = a[1]; }); const cur = t => bound[unit + ':' + T(t)];
    wrap('texStorage2D', a => { let n = 0, w = a[3], h = a[4]; const o = cur(a[0]), cz = a[2] >= 0x9270 && a[2] <= 0x9279 || a[2] >= 0x93b0 && a[2] <= 0x93dd || a[2] >= 0x83f0 && a[2] <= 0x83f3 || a[2] >= 0x8e8c && a[2] <= 0x8e8f || a[2] >= 0x8c4c && a[2] <= 0x8c4f ? 1 : bpp(a[2]); for (let i = 0; i < a[1]; i++) { n += w * h * cz; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } set('tex', o, 's', n * (T(a[0]) === 0x8513 ? 6 : 1), `${a[3]}x${a[4]} ${cz === 1 ? 'packed' : cz + 'B'}`); });
    wrap('texStorage3D', a => set('tex', cur(a[0]), 's', a[3] * a[4] * a[5] * bpp(a[2]) * (a[1] > 1 ? 4 / 3 : 1), `${a[3]}x${a[4]}x${a[5]}`));
    wrap('texImage2D', a => { const el = a.length < 9 ? a[5] : null, w = el ? el.width : a[3], h = el ? el.height : a[4]; if (w) set('tex', cur(a[0]), a[0] + '/' + a[1], w * h * bpp(a[2]), `${w}x${h}`); });
    wrap('compressedTexImage2D', a => set('tex', cur(a[0]), a[0] + '/' + a[1], a[6]?.byteLength || 0, `${a[3]}x${a[4]} packed`));
    wrap('bindBuffer', a => { bound['b' + a[0]] = a[1]; }); wrap('bufferData', a => set('buf', bound['b' + a[0]], 'd', typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0));
    wrap('bindRenderbuffer', a => { bound.rb = a[1]; }); wrap('renderbufferStorage', a => set('rb', bound.rb, 'd', a[2] * a[3] * bpp(a[1]), `${a[2]}x${a[3]}`)); wrap('renderbufferStorageMultisample', a => set('rb', bound.rb, 'd', a[1] * a[3] * a[4] * bpp(a[2]), `${a[3]}x${a[4]} x${a[1]}`));
    del('deleteTexture'); del('deleteBuffer'); del('deleteRenderbuffer');
  });
  const pss = pid => { try { return Math.round(+/^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))[1] / 1024); } catch { return 0; } };
  let pids = [], peak = 0, last = -1, end = false;
  const sample = (async () => { while (!end) { let m = 0; for (const { id } of pids) m = Math.max(m, pss(id)); peak = Math.max(peak, m); await new Promise(r => setTimeout(r, 60)); } })();
  const t0 = Date.now(); await p.goto((process.env.GAME_URL || 'http://localhost:4173/') + (process.env.Q || '?carte'), { waitUntil: 'commit' });
  for (;;) {
    pids = (await sys.send('SystemInfo.getProcessInfo')).processInfo.filter(x => x.type === 'renderer');
    const s = await p.evaluate(() => ({ pct: document.getElementById('ld-pct')?.textContent || '', on: !window.__ctx || __ctx.loading, heap: performance.memory.usedJSHeapSize / 1048576 | 0, tex: __gl.tex / 1048576 | 0, buf: __gl.buf / 1048576 | 0, rb: __gl.rb / 1048576 | 0, gp: __gl.peak / 1048576 | 0 }));
    if (s.pct !== last || !s.on) { last = s.pct; console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`.padEnd(6), s.pct.padEnd(6), `page peak ${peak} | heap ${s.heap} | gpu textures ${s.tex} geometry ${s.buf} targets ${s.rb} (peak ${s.gp})`); }
    if (!s.on) { end = true; await sample; const g = s.gp, bad = full || peak > BUDGET.page || g > BUDGET.gpu;
      const top = await p.evaluate(() => { const by = {}; for (const r of __gl.list.values()) { const k = r.kind + ' ' + (r.info || ''); (by[k] ||= [0, 0])[0]++; by[k][1] += r.n; } return Object.entries(by).sort((a, b) => b[1][1] - a[1][1]).slice(0, 24).map(([k, [n, s]]) => `${(s / 1048576).toFixed(1).padStart(7)} MB  ${n} x ${k}`).join('\n'); });
      console.log(top); console.log(bad ? 'FAIL' : 'ok  ', `page ${peak} / ${BUDGET.page} MB, gpu ${g} / ${BUDGET.gpu} MB`); await b.close(); process.exit(bad ? 1 : 0); }
    await p.waitForTimeout(400);
  }
})().catch(e => { console.error(e); process.exit(1); });
