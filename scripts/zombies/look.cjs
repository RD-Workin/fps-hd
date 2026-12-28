// Pictures of the zombies in the real map: node scripts/zombies/look.cjs <outdir> [ids...]   (vite dev server on :5199)
// Each scene sets the zombies by hand, lets them live for a while with the game stopped, then draws one frame.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const line = (x, z, n, dx, o = {}) => Array.from({ length: n }, (_, i) => ({ x: x + i * dx, z, ...o }));
// cam / look: [x, height, z]; zombies: x, z, yaw, speed, state, t (seconds simulated), td = distance to its prey
const SCENES = {
  lineup: { fov: 40, cam: [-22, 1.45, 43.2], look: [-22, 1.0, 47.5], z: line(-24.6, 47.5, 6, 1.05, { yaw: 0, v: 0, td: 50 }) },
  back: { fov: 40, cam: [-22, 1.45, 51.8], look: [-22, 1.0, 47.5], z: line(-24.6, 47.5, 6, 1.05, { yaw: 0, v: 0, td: 50 }) },
  face: { fov: 26, cam: [-23.6, 1.62, 45.4], look: [-23.5, 1.42, 47.5], z: line(-24.05, 47.5, 2, 1.05, { yaw: 0, v: 0, td: 50 }) },
  run: { fov: 50, cam: [-28.5, 1.55, 47], look: [-14, 1.0, 46], z: [[-24.2, 47.6], [-23.4, 45.6], [-21.8, 46.7], [-20.5, 48.6], [-20, 44.8], [-18.6, 46.2], [-17.4, 47.7], [-16, 45], [-15, 46.8], [-14, 48.6], [-13, 45.6], [-11.6, 47.2], [-10, 46]].map(([x, z], i) => ({ x, z, yaw: Math.PI / 2, v: 6.5, td: i < 3 ? 4 : 20 })) },
  side: { fov: 40, cam: [-22, 1.3, 42.6], look: [-22, 0.95, 47.5], z: line(-24.8, 47.5, 5, 1.4, { yaw: Math.PI / 2, v: 7, td: 20 }) },
  attack: { fov: 45, cam: [-22, 1.45, 43.6], look: [-22, 1.1, 47.5], z: [0.05, 0.2, 0.32, 0.4, 0.5, 0.65].map((swing, i) => ({ x: -24.6 + i * 1.05, z: 47.5, yaw: 0, v: 0.4, td: 1, state: 'attack', swing })) },
  dead: { fov: 45, cam: [-22, 1.8, 43], look: [-22, 0.5, 47.5], z: [0.1, 0.3, 0.6, 1, 2, 3].map((d, i) => ({ x: -25 + i * 1.3, z: 47.5, yaw: 0, v: 5, td: 5, dead: d })) },
  night: { fov: 50, night: 1, cam: [-28.5, 1.55, 47], look: [-14, 1.0, 46], z: [[-24.2, 47.6], [-23.4, 45.6], [-21.8, 46.7], [-20.5, 48.6], [-18.6, 46.2], [-16, 45], [-13, 45.6]].map(([x, z]) => ({ x, z, yaw: Math.PI / 2, v: 6.5, td: 8 })) },
};
(async () => {
  const [out = '/tmp/zombies', ...only] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('error', e.message)); p.on('console', m => /error/i.test(m.type()) && console.log(m.text().slice(0, 600)));
  await p.addInitScript(q => localStorage.setItem('nova.hud', JSON.stringify({ quality: q, mode: localStorage.lookMode || 'sd' })), process.env.QUALITY || 'medium');
  const inf = !only.length || only.includes('infected'), scenes = Object.entries(SCENES).filter(([k]) => !only.length || only.includes(k));
  await p.goto('http://localhost:5199/?carte'); if (scenes.length) await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 300000 });
  if (scenes.length) await p.evaluate(async () => { const c = __ctx; c.game.setTeamSizes(1, 1); c.game.start(); c.loading = true; window.__horde = (await import('/src/zombies/index.js')).createHorde(c); console.log('ready', await __horde.ready); for (const x of c.bots.list) { x.position.set(0, -80, 0); x.model.pose(x.poseState(0)); } });
  for (const [id, s] of scenes) {
    const r = await p.evaluate(s => {
      const c = __ctx, T = c.THREE, W = 1280, H = 720, fl = (x, z) => c.world.nav?.floorAt?.(x, z) ?? 0, L = __horde.look();
      c.renderer.setPixelRatio(1); c.renderer.setSize(W, H); c.camera.aspect = W / H; c.camera.fov = s.fov; c.camera.updateProjectionMatrix(); c.world.resize?.(W, H); c.world.setNight?.(!!s.night);
      for (const o of c.camera.children) o.visible = false;
      c.camera.position.set(s.cam[0], fl(s.cam[0], s.cam[2]) + s.cam[1], s.cam[2]); c.camera.up.set(0, 1, 0); c.camera.lookAt(s.look[0], fl(s.look[0], s.look[2]) + s.look[1], s.look[2]); c.camera.updateMatrixWorld(true);
      __horde.clear(); const Z = s.z.map((q, i) => { const z = __horde.spawn(0, { speed: 6 }); Object.assign(z, { state: q.state || 'walk', yaw: q.yaw, moveSpeed: q.v, td: q.td, swingT: q.swing || 0, q }); z.position.set(q.x, fl(q.x, q.z), q.z); z.cyc = i * 0.37 % 1; return z; });
      const t0 = performance.now(); let n = 0;
      for (let k = 0; k < 40; k++) for (const z of Z) { z.t = 1 + k / 30; L.pose(z, 1 / 30, true, z.position.distanceTo(c.camera.position)); n++; }
      const ms = (performance.now() - t0) / n;
      for (const z of Z) if (z.q.dead) { z.state = 'dead'; z.fallYaw = Math.PI; for (z.t = 0; z.t < z.q.dead; z.t += 1 / 30) L.pose(z, 1 / 30, true, z.position.distanceTo(c.camera.position)); }
      L.commit(); for (let i = 0; i < 4; i++) { c.world.update(1 / 30); c.world.render(1 / 60); }
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; cv.getContext('2d').drawImage(c.renderer.domElement, 0, 0); return { url: cv.toDataURL('image/jpeg', 0.9), ms, stats: L.stats, head: Z[0].head.toArray(), pos: Z[0].position.toArray() };
    }, s);
    fs.writeFileSync(path.join(out, id + '.jpg'), Buffer.from(r.url.split(',')[1], 'base64')); console.log(id, 'pose', r.ms.toFixed(3), 'ms', JSON.stringify(r.stats), 'head', r.head.map(x => x.toFixed(2)).join(), 'at', r.pos.map(x => x.toFixed(2)).join());
  }
  if (inf) { // mode Infecté: every body worn by a player, with a knife or a gun, a survivor on the left
    await p.evaluate(() => localStorage.lookMode = 'inf'); await p.reload(); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 300000 });
    const r = await p.evaluate(async () => {
      const c = __ctx, T = c.THREE, fl = (x, z) => c.world.nav?.floorAt?.(x, z) ?? 0, all = [];
      c.game.start(); c.loading = true; await c.zombiesReady; const B = c.bots.list; for (const o of c.camera.children) o.visible = false;
      c.camera.fov = 40; c.camera.aspect = 1280 / 720; c.camera.updateProjectionMatrix(); c.renderer.setPixelRatio(1); c.renderer.setSize(1280, 720); c.world.resize?.(1280, 720);
      c.camera.position.set(-22, fl(-22, 43) + 1.45, 42.6); c.camera.lookAt(-22, fl(-22, 47.5) + 1, 47.5); c.camera.updateMatrixWorld(true);
      B.forEach((x, i) => { const zed = i > 0 && i < 7; x.model.setTeam(zed ? 'DEF' : 'ATK'); x.model.setWeapon(zed && i % 2 ? 'knife' : 'rifle'); x.model.reset(); const X = -25.6 + i * 0.95; x.position.set(X, i > 7 ? -80 : fl(X, 47.5), 47.5); for (let k = 0; k < 40; k++) x.model.pose({ dt: 1 / 30, pos: x.position, yaw: 0.4 * (i % 3 - 1), pitch: 0, speed: i % 3 === 2 ? 5 : 0, moveX: 0, moveZ: -1, crouch: 0, ready: 1, reload: -1, headYaw: 0 }); const bx = new T.Box3(); x.model.root.traverse(o => { if (o.isBone) bx.expandByPoint(o.getWorldPosition(new T.Vector3())); }); all.push([x.model.variant, ...bx.getSize(new T.Vector3()).toArray().map(v => +v.toFixed(2))]); });
      for (let i = 0; i < 4; i++) { c.world.update(1 / 30); c.world.render(1 / 60); }
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(c.renderer.domElement, 0, 0); return { url: cv.toDataURL('image/jpeg', 0.9), all };
    });
    fs.writeFileSync(path.join(out, 'infected.jpg'), Buffer.from(r.url.split(',')[1], 'base64')); console.log('infected', JSON.stringify(r.all));
    const url = await p.evaluate(async () => { // three infected players on the left, three zombies of the horde on the right
      const c = __ctx, h = (await import('/src/zombies/index.js')).createHorde(c), fl = (x, z) => c.world.nav?.floorAt?.(x, z) ?? 0; await h.ready;
      c.bots.list.forEach((x, i) => { x.position.set(-24.4 + (i - 1) * 0.95, i > 0 && i < 4 ? fl(-24, 47.5) : -80, 47.5); for (let k = 0; k < 20; k++) x.model.pose({ dt: 1 / 30, pos: x.position, yaw: 0, pitch: 0, speed: 0, moveX: 0, moveZ: -1, crouch: 0, ready: 1, reload: -1, headYaw: 0 }); });
      for (let i = 0; i < 3; i++) { const z = h.spawn(0, { speed: 6 }); Object.assign(z, { state: 'walk', yaw: 0, moveSpeed: 0, td: 50 }); z.position.set(-21.4 + i, fl(-21, 47.5), 47.5); for (let k = 0; k < 30; k++) { z.t = 1 + k / 30; h.look().pose(z, 1 / 30, true, 5); } }
      h.look().commit(); for (let i = 0; i < 4; i++) { c.world.update(1 / 30); c.world.render(1 / 60); }
      const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; cv.getContext('2d').drawImage(c.renderer.domElement, 0, 0); return cv.toDataURL('image/jpeg', 0.9);
    });
    fs.writeFileSync(path.join(out, 'compare.jpg'), Buffer.from(url.split(',')[1], 'base64')); console.log('compare');
  }
  await b.close();
})();
