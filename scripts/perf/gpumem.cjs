// GPU memory + hitch bench (dev only, Playwright + Chromium): tracks the bytes of every live WebGL texture / renderbuffer
// (texImage2D / texStorage2D / compressed uploads, x4/3 for mip chains), shader programs linked, and the time spent in
// uploads + program links once the game is running (first-sight stalls).
// npx vite build && npx vite preview --port 4173 ; node scripts/perf/gpumem.cjs http://localhost:4173/ [spinFrames]
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://localhost:4173/?carte';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  p.on('console', m => { if (/^\[world\]|^\[soldiers\]/.test(m.text())) console.log('LOG', m.text()); });
  await p.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype, T = new Map(), RB = new Map(); let bound = {}, boundRB = null;
    const S = window.__gpu = { tex: T, rb: RB, uploads: 0, uploadMs: 0, links: 0, linkMs: 0, phase: 'load', inGame: { uploads: 0, uploadMs: 0, links: 0, linkMs: 0 } };
    const bpp = (ifmt, type) => { const g = WebGL2RenderingContext; if (ifmt === g.RGBA16F || type === g.HALF_FLOAT) return 8; if (ifmt === g.RGBA32F) return 16; if (ifmt === g.DEPTH24_STENCIL8 || ifmt === g.DEPTH_COMPONENT24 || ifmt === g.DEPTH_COMPONENT32F) return 4; if (ifmt === g.DEPTH_COMPONENT16) return 2; if (ifmt === g.R8 || ifmt === g.LUMINANCE) return 1; if ((ifmt >= 0x83F0 && ifmt <= 0x83F1) || ifmt === 0x8C4C || ifmt === 0x8C4D || (ifmt >= 0x9274 && ifmt <= 0x9277)) return 0.5; if ((ifmt >= 0x83F2 && ifmt <= 0x83F3) || ifmt === 0x8E8C || ifmt === 0x8E8D || (ifmt >= 0x9278 && ifmt <= 0x9279) || (ifmt >= 0x93B0 && ifmt <= 0x93DD)) return 1; if (ifmt === g.RG8) return 2; return 4; };
    const wrap = (name, fn) => { const o = G[name]; G[name] = function (...a) { const t = performance.now(); const r = fn ? fn.call(this, o, a) : o.apply(this, a); const dt = performance.now() - t; return r; }; };
    const bt = G.bindTexture; G.bindTexture = function (tg, t) { bound[tg] = t; return bt.call(this, tg, t); };
    const set = (gl, tg, bytes) => { const t = bound[tg === gl.TEXTURE_2D || tg === gl.TEXTURE_2D_ARRAY || tg === gl.TEXTURE_3D ? tg : gl.TEXTURE_CUBE_MAP]; if (!t) return; const e = T.get(t) || { b: 0 }; if (bytes > e.b) { e.b = bytes; e.m = 0; } T.set(t, e); };
    const timed = (k, f) => function (...a) { const t = performance.now(); const r = f.apply(this, a); const dt = performance.now() - t; S[k + 's']++; S[k + 'Ms'] += dt; if (S.phase === 'game') { S.inGame[k + 's']++; S.inGame[k + 'Ms'] += dt; } return r; };
    const ti = G.texImage2D; G.texImage2D = timed('upload', function (...a) { if (a[1] === 0) { const w = a.length >= 9 ? a[3] : (a[5]?.width || a[5]?.videoWidth || 0), h = a.length >= 9 ? a[4] : (a[5]?.height || a[5]?.videoHeight || 0); set(this, a[0], w * h * bpp(a[2], a.length >= 9 ? a[7] : a[4]) * (a[0] === this.TEXTURE_2D ? 1 : 6) * 1.0); } return ti.apply(this, a); });
    const ts = G.texStorage2D; G.texStorage2D = timed('upload', function (tg, lv, f, w, h) { set(this, tg, w * h * bpp(f) * (lv > 1 ? 4 / 3 : 1) * (tg === this.TEXTURE_CUBE_MAP ? 6 : 1)); if (lv > 1) { const t = bound[tg]; const e = t && T.get(t); if (e) e.m = 1; } return ts.apply(this, arguments); });
    const ts3 = G.texStorage3D; G.texStorage3D = function (tg, lv, f, w, h, d) { set(this, tg, w * h * d * bpp(f)); return ts3.apply(this, arguments); };
    const tsi = G.texSubImage2D; G.texSubImage2D = timed('upload', tsi);
    const ci = G.compressedTexImage2D; G.compressedTexImage2D = timed('upload', function (...a) { if (a[1] === 0) set(this, a[0], a[6]?.byteLength * 4 / 3 || 0); return ci.apply(this, a); });
    const gm = G.generateMipmap; G.generateMipmap = function (tg) { const t = bound[tg]; const e = t && T.get(t); if (e && !e.m) { e.b *= 4 / 3; e.m = 1; } return gm.call(this, tg); };
    const dt = G.deleteTexture; G.deleteTexture = function (t) { T.delete(t); return dt.call(this, t); };
    const br = G.bindRenderbuffer; G.bindRenderbuffer = function (tg, r) { boundRB = r; return br.call(this, tg, r); };
    const rs = G.renderbufferStorage; G.renderbufferStorage = function (tg, f, w, h) { if (boundRB) RB.set(boundRB, w * h * 4); return rs.apply(this, arguments); };
    const rsm = G.renderbufferStorageMultisample; G.renderbufferStorageMultisample = function (tg, s, f, w, h) { if (boundRB) RB.set(boundRB, w * h * 4 * s); return rsm.apply(this, arguments); };
    const dr = G.deleteRenderbuffer; G.deleteRenderbuffer = function (r) { RB.delete(r); return dr.call(this, r); };
    G.linkProgram = timed('link', G.linkProgram);
    S.hist = () => { const h = {}; for (const e of T.values()) { const k = Math.round(e.b / 1048576 * 10) / 10; h[k] = (h[k] || 0) + 1; } return Object.entries(h).sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 14).map(([k, n]) => `${n}x${k}MB`).join(' '); };
    S.report = () => { let tb = 0; for (const e of T.values()) tb += e.b; let rb = 0; for (const v of RB.values()) rb += v; return { texMB: +(tb / 1048576).toFixed(0), textures: T.size, rbMB: +(rb / 1048576).toFixed(0), uploads: S.uploads, uploadMs: +S.uploadMs.toFixed(0), links: S.links, inGame: { ...S.inGame, uploadMs: +S.inGame.uploadMs.toFixed(0), linkMs: +S.inGame.linkMs.toFixed(0) } }; };
  });
  await p.goto(url, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx && window.__ctx.bots, null, { timeout: 120000 });
  if (process.env.WAIT) await p.waitForTimeout(+process.env.WAIT); // builds without the prewarm flag
  else await p.waitForFunction(() => window.__prewarmed, null, { timeout: 300000, polling: 1000 }).catch(() => console.log('no prewarm (old build?)'));
  await p.waitForTimeout(5000); // menu: HD map + props + soldiers load, warm-up
  const menu = await p.evaluate(() => window.__gpu.report());
  const spin = +(process.argv[3] || 120);
  const game = await p.evaluate(async (spin) => {
    const ctx = window.__ctx; ctx.game.setTeamSizes?.(9, 10); ctx.game.start(); ctx.paused = false;
    window.__gpu.phase = 'game';
    const worst = []; let last = performance.now();
    // walk the player through the map, turning around: everything comes into view once
    const pts = [[0, 40], [-30, 20], [-55, -10], [-30, -25], [0, -45], [30, -25], [55, -10], [30, 20], [0, 0]];
    for (let i = 0; i < spin; i++) {
      const k = i / spin * pts.length, a = pts[Math.floor(k) % pts.length], c = pts[(Math.floor(k) + 1) % pts.length], f = k % 1;
      const x = a[0] + (c[0] - a[0]) * f, z = a[1] + (c[1] - a[1]) * f;
      ctx.player.position.set(x, ctx.world.minimap.floorAt(x, z) ?? 0, z); ctx.player.yaw = i * 0.6;
      await new Promise(r => requestAnimationFrame(r));
      const now = performance.now(); worst.push(now - last); last = now;
    }
    worst.sort((x, y) => y - x);
    return { ...window.__gpu.report(), worstFramesMs: worst.slice(0, 5).map(x => Math.round(x)), calls: ctx.renderer.info.render.calls, programs: ctx.renderer.info.programs.length };
  }, spin);
  console.log('MENU', JSON.stringify(menu)); console.log('HIST', await p.evaluate(() => window.__gpu.hist()));
  console.log('GAME', JSON.stringify(game));
  await b.close();
})();
