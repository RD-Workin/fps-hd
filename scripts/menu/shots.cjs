// Menu pictures: node scripts/menu/shots.cjs <map> [ids...]   map: port | ruines | ville | archipel (vite dev server on :5199, or GAME_URL=…; about 15 s per picture)
// Poses soldiers in the real map, high quality -> public/assets/ui/modes/<id>.jpg and maps/<id>.jpg (1280x720, for the lists).
// layers: also the two pictures of the moving background (hud/backdrop.js), 1920x1080: <id>-back.jpg, the place with the shadows of
// the soldiers but not them, and <id>-front.webp, the soldiers cut out.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
// cam / look: [x, height above the floor, z]. bots: position, at = point aimed at, run = speed, ph = animation frame, w = weapon id
const SCENES = [
  {id: 'port', dir: 'maps', map: 'port', layers: 1, fov: 40, cam: [-28.5, 1.2, 47.6], look: [20, 2.8, 33], bots: [{team: 'ATK', x: -24.6, z: 47.6, at: [-10, 44], crouch: 1}, {team: 'ATK', x: -23.4, z: 46.1, at: [-10, 43]}, {team: 'ATK', x: -20.4, z: 47.4, at: [-4, 45], run: 4, ph: 5}]},
  {id: 'ruines', dir: 'maps', map: 'ruines', layers: 1, fov: 50, cam: [5.5, 1.2, 15.5], look: [-6.4, 3.9, 3], bots: [{team: 'ATK', x: 3.6, z: 11.2, at: [-6, 8], crouch: 1}, {team: 'ATK', x: 1.4, z: 10.4, at: [-6, 6]}, {team: 'ATK', x: -1.4, z: 9.2, at: [-10, 6], run: 4}]},
  {id: 'ville', dir: 'maps', map: 'ville', layers: 1, fov: 40, cam: [-22, 1.2, 9], look: [-52, 3.2, 7], bots: [{team: 'DEF', x: -25.6, z: 7.5, at: [-30, 14], crouch: 1}, {team: 'DEF', x: -27, z: 8, at: [-36, 12]}, {team: 'DEF', x: -30.2, z: 8.8, at: [-40, 9], run: 4, ph: 6}]},
  {id: 'archipel', dir: 'maps', map: 'archipel', layers: 1, fov: 46, cam: [4.6, 1.3, -70.5], look: [-3.4, 5, -30], bots: [{team: 'ATK', x: 2.6, z: -66.2, at: [2, -50], crouch: 1}, {team: 'ATK', x: 1.2, z: -65, at: [-1, -50]}, {team: 'ATK', x: -2.2, z: -63.4, at: [-3, -50], run: 4, ph: 6}]},
  {id: 'tdm', map: 'ville', fov: 40, cam: [-22, 1.2, 27], look: [-50, 2.8, 25.4], bots: [{team: 'ATK', x: -26.2, z: 27.3, at: [-40, 24]}, {team: 'ATK', x: -26, z: 26, at: [-40, 25], crouch: 1}, {team: 'DEF', x: -31.6, z: 26.9, at: [-24, 26.6], crouch: 1}, {team: 'DEF', x: -34, z: 25.8, at: [-24, 26]}]},
  {id: 'dom', map: 'ville', fov: 42, cam: [-14, 1.2, 5], look: [2, 3.6, -1.5], zone: 'B', bots: [{team: 'ATK', x: -9.6, z: 3.4, at: [-14, -2], crouch: 1}, {team: 'ATK', x: -7.4, z: 1.6, at: [-14, 8]}, {team: 'ATK', x: -6.6, z: -1.6, at: [4, -8], run: 4, ph: 5}]},
  {id: 'sd', map: 'port', fov: 38, cam: [-52.6, 1.25, -21], look: [-56.2, 1.4, -8], bots: [{team: 'ATK', x: -53.9, z: -16.9, at: [-52, -23], crouch: 1}, {team: 'ATK', x: -55.6, z: -15.4, at: [-53.5, -22]}, {team: 'ATK', x: -52.9, z: -14.4, at: [-58, -19], run: 4, ph: 7}]},
  {id: 'ctf', map: 'port', layers: 1, fov: 40, cam: [1.4, 1.1, -38.2], look: [-6.4, 2.1, -56], bots: [{team: 'DEF', x: -2.2, z: -43, at: [4, -34], crouch: 1}, {team: 'DEF', x: 1.2, z: -43.4, at: [2, -34]}, {team: 'DEF', x: -3.6, z: -45.6, at: [-8, -36]}], flags: [[-20, -52], [-0.6, -44]]},
  {id: 'esc', map: 'port', fov: 42, cam: [-13.6, 1.25, 44.6], look: [-6, 2.1, 53], relay: [-8, 52, 0], bots: [{team: 'ATK', x: -10.4, z: 48.4, at: [-20, 40], crouch: 1}, {team: 'ATK', x: -6.2, z: 48.8, at: [2, 38]}, {team: 'ATK', x: -10.8, z: 52.6, at: [-22, 44], run: 4, ph: 5}]},
  {id: 'ffa', map: 'ruines', fov: 44, cam: [-24, 1.2, 4.4], look: [-10, 2.6, 4], bots: [{team: 'DEF', x: -20, z: 4.4, at: [-24, 3.6]}, {team: 'ATK', x: -17.4, z: 2.6, at: [-20, 4]}, {team: 'DEF', x: -16.4, z: 5.4, at: [-24, 4]}]},
  {id: 'gun', map: 'ville', fov: 38, cam: [3.2, 1.15, -27], look: [1.8, 1.8, -10], bots: [{team: 'DEF', w: 'p9', x: 3.6, z: -22.8, at: [3.6, -28]}, {team: 'ATK', w: 'brisant', x: 2.3, z: -22.6, at: [2.8, -28]}, {team: 'DEF', w: 'kr7', x: 1.1, z: -22, at: [2, -28]}, {team: 'ATK', w: 'enclume', x: 4.6, z: -21.4, at: [4.4, -28]}, {team: 'DEF', w: 'sniper', x: 0, z: -20.8, at: [1.6, -28]}]},
  {id: 'inf', map: 'ruines', fov: 42, cam: [-27, 1.2, -21.6], look: [-10, 1.8, -22.4], weather: 'fog', bots: [{team: 'ATK', w: 'kr7', x: -23.4, z: -21.4, at: [-12, -22.6]}, ...[[-21, -22.9, 4], [-19.6, -21.9, 9], [-18, -23.4, 13], [-17, -22.2, 1], [-15.4, -23, 6], [-14.4, -21.6, 11]].map(([x, z, ph]) => ({team: 'DEF', w: 'knife', x, z, at: [-27, -21.8], run: 6, ph}))]},
  {id: 'zombie', map: 'port', layers: 1, fov: 42, cam: [-28.5, 1.35, 47], look: [20, 1.9, 38], bots: [{team: 'ATK', x: -24.6, z: 46.9, at: [-10, 46]}, {team: 'ATK', x: -23.6, z: 48.6, at: [-10, 46], crouch: 1}, {team: 'ATK', x: -22.4, z: 45.2, at: [-10, 45]}], weather: 'fog', dusk: 1, zombies: [[-20.4, 47.6], [-19.2, 44.6], [-18.2, 46.6], [-16.6, 48.7], [-16.2, 45.6], [-14.5, 44.9], [-13.6, 47.4], [-12.5, 46], [-11.5, 48.8], [-11, 43.6], [-10, 45.2], [-9.4, 47.4], [-8, 44], [-7.2, 46.4], [-6, 48.6], [-5.4, 45], [-4, 47], [-3, 43.6], [-2, 45.8], [0, 47.6], [2, 45]]},
];
(async () => {
  const out = path.join(__dirname, '../../public/assets/ui'), [map = 'port', ...only] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => console.log('error', e.message));
  await p.addInitScript(() => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'high', mode: 'sd' })); localStorage.setItem('nova.profiles', JSON.stringify({ last: 't', list: [{ id: 't', name: 'T' }] })); });
  await p.goto(`${process.env.GAME_URL || 'http://localhost:5199/'}?carte=${map}`); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 600000 });
  await p.evaluate(async () => {
    const c = __ctx; c.game.setTeamSizes(9, 10); c.game.start(); c.loading = true; // stops the game loop: frames are drawn by hand
    window.__pool = { ATK: c.bots.list.filter(x => x.team === 'ATK'), DEF: c.bots.list.filter(x => x.team === 'DEF') };
    window.__horde = (await import('/src/zombies/index.js')).createHorde(c); await __horde.ready; Object.defineProperty(c.game, 'mode', { configurable: true, get: () => window.__mode }); window.__flags = (await import('/src/game/flagModel.js')).createFlagVisuals(c); window.__zones = (await import('/src/game/zoneModel.js')).createZoneVisuals(c); window.__relays = (await import('/src/game/relayModel.js')).createRelayVisuals(c);
  });
  for (const s of SCENES.filter(x => x.map === map && (!only.length || only.includes(x.id)))) {
    const pics = await p.evaluate(async s => {
      const c = __ctx, T = c.THREE; window.__mode = s.id; const W = 1920, H = 1080, fl = (x, z) => c.world.nav?.floorAt?.(x, z) ?? 0, V = (x, z) => new T.Vector3(x, fl(x, z), z);
      c.renderer.setPixelRatio(1); c.renderer.setSize(W, H); c.camera.aspect = W / H; c.camera.fov = s.fov; c.camera.updateProjectionMatrix(); c.world.resize?.(W, H);
      if (c.world.weather?.kind !== (s.weather || 'clear')) c.world.setWeather(s.weather || 'clear');
      for (const o of c.camera.children) o.visible = false;
      c.camera.position.set(s.cam[0], fl(s.cam[0], s.cam[2]) + s.cam[1], s.cam[2]); c.camera.up.set(0, 1, 0); c.camera.lookAt(s.look[0], fl(s.look[0], s.look[2]) + s.look[1], s.look[2]); c.camera.updateMatrixWorld(true);
      for (const x of c.bots.list) { x.position.set(0, -80, 0); x.model.pose(x.poseState(0)); }
      const n = { ATK: 0, DEF: 0 };
      for (const d of s.bots) {
        const bt = __pool[d.team][n[d.team]++], yaw = Math.atan2(-(d.at[0] - d.x), -(d.at[1] - d.z)), run = d.run || 0;
        bt.spawn(V(d.x, d.z), yaw, d.team); if (d.w) bt.setWeapon(d.w); bt.crouching = !!d.crouch; bt.ready = d.ready ?? 1; bt.pitch = 0; bt.moveSpeed = run; bt.velocity.set(-Math.sin(yaw) * run, 0, -Math.cos(yaw) * run);
        for (let i = 0; i < 40 + (d.ph || 0); i++) bt.model.pose(bt.poseState(1 / 30));
      }
      __flags.hide(); __zones.hide(); __relays.hide(); __horde.clear();
      if (s.relay) for (let i = 0; i < 3; i++) __relays.update(0.1, [{ team: 'ATK', position: V(s.relay[0], s.relay[1]), yaw: s.relay[2], hp: 1, max: 1, alive: true, hitAt: -99 }], false);
      if (s.zone) for (let i = 0; i < 20; i++) __zones.update(0.05, c.world.domination.filter(z => z.name === s.zone).map(z => ({ ...z, owner: 'ATK', control: 1, contested: false, pull: null })));
      if (s.flags) { const F = (team, q) => ({ team, state: 'base', carrier: null, base: V(...q), position: V(...q), returnLeft: 0 }); for (let i = 0; i < 20; i++) __flags.update(0.05, { flags: { ATK: F('ATK', s.flags[0]), DEF: F('DEF', s.flags[1]) } }); }
      if (s.zombies) {
        s.zombies.forEach((q, i) => { const z = __horde.spawn(0, { speed: 6 }); z.state = 'walk'; z.t = 1; z.position.set(q[0], 0, q[1]); z.yaw = Math.PI / 2 + Math.sin(i * 7) * 0.25; z.moveSpeed = 6; z.td = 4 + i; z.cyc = i * 0.37 % 1; });
        for (const z of __horde.pool) if (z.active) for (let i = 0; i < 25; i++) __horde.look().pose(z, 1 / 30, true, 10); // into their stride
        c.scene.updateMatrixWorld(); for (let i = 0; i < 6; i++) __horde.update(1 / 60, [{ alive: true, position: new T.Vector3(-28, 0, 47), height: 1.8 }]);
      }
      const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; };
      const draw = () => { for (let i = 0; i < 2; i++) c.world.render(1 / 60); };
      const grab = (w, h) => { const [cv, g] = canvas(w, h); if (s.dusk) g.filter = 'saturate(.45) contrast(1.25)'; g.imageSmoothingQuality = 'high'; g.drawImage(c.renderer.domElement, 0, 0, w, h); g.filter = 'none';
        if (s.dusk) { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(92, 118, 112)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; } return [cv, g]; };
      for (let i = 0; i < 3; i++) c.world.update(1 / 30); draw();
      const out = { '.jpg': grab(1280, 720)[0].toDataURL('image/jpeg', 0.8) };
      if (!s.layers) return out;
      const [front, fg] = grab(W, H), who = new Set(), hide = o => o?.traverse?.(m => { if (m.isMesh) who.add(m); });
      for (const x of c.bots.list) hide(x.model.root); // the infected stay in the back layer: their shader has its own skinning
      if (!who.size) throw new Error('no soldier found for the front layer');
      const mats = new Set([...who].flatMap(m => m.material)); // invisible but still casting their shadow
      for (const m of mats) { m.colorWrite = false; m.depthWrite = false; } draw(); out['-back.jpg'] = grab(W, H)[0].toDataURL('image/jpeg', 0.8); for (const m of mats) { m.colorWrite = true; m.depthWrite = true; }
      // silhouette: soldiers white, everything else black, drawn twice as large
      const white = new T.MeshBasicMaterial({ color: 0xffffff, fog: false, toneMapped: false, side: 2 }), black = new T.MeshBasicMaterial({ color: 0, fog: false, toneMapped: false, side: 2 }), was = [], bg = c.scene.background, fog = c.scene.fog;
      c.scene.traverse(o => { if (o.isMesh) { was.push([o, o.material, o.visible]); const m = [o.material].flat()[0]; if (!who.has(o) && (m.transparent || m.alphaTest || o.name === 'zombies')) o.visible = false; else o.material = who.has(o) ? white : black; } else if (o.isSprite || o.isPoints || o.isLine) { was.push([o, null, o.visible]); o.visible = false; } });
      c.scene.background = null; c.scene.fog = null; c.renderer.setSize(W * 2, H * 2); c.renderer.setRenderTarget(null); c.renderer.setClearColor(0, 1); c.renderer.clear(); c.renderer.render(c.scene, c.camera);
      const [, mg] = canvas(W, H); mg.imageSmoothingQuality = 'high'; mg.drawImage(c.renderer.domElement, 0, 0, W, H);
      for (const [o, m, v] of was) { if (m) o.material = m; o.visible = v; } c.scene.background = bg; c.scene.fog = fog; c.renderer.setSize(W, H);
      const A = mg.getImageData(0, 0, W, H).data, F = fg.getImageData(0, 0, W, H); for (let i = 0; i < A.length; i += 4) F.data[i + 3] = A[i]; fg.putImageData(F, 0, 0);
      out['-front.webp'] = front.toDataURL('image/webp', 0.82);
      return out;
    }, s);
    for (const [ext, url] of Object.entries(pics)) { const f = path.join(out, s.dir || 'modes', s.id + ext), buf = Buffer.from(url.split(',')[1], 'base64'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); console.log(path.basename(f), Math.round(buf.length / 1024) + ' KB'); }
  }
  await b.close();
})();
