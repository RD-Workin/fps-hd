// Menu pictures of the game modes: node scripts/menu/shots.cjs [ids...]   (vite dev server on :5199, about 15 s per picture)
// Poses soldiers in the real map, high quality, 1920x1080 -> public/assets/ui/modes/<id>.jpg
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
// cam / look: [x, height above the floor, z]. bots: position, at = point aimed at, run = speed, ph = animation frame, w = weapon id
const SCENES = [
  {id: 'sd', fov: 38, cam: [-52.6, 1.25, -21], look: [-56.2, 1.4, -8], bots: [{team: 'ATK', x: -53.9, z: -16.9, at: [-52, -23], crouch: 1}, {team: 'ATK', x: -55.6, z: -15.4, at: [-53.5, -22]}, {team: 'ATK', x: -52.9, z: -14.4, at: [-58, -19], run: 4, ph: 7}]},
  {id: 'comp', fov: 38, cam: [8.2, 1.2, 25.6], look: [8.2, 1.45, 0], bots: [{team: 'DEF', x: 7.0, z: 20.6, at: [7.0, 27]}, {team: 'DEF', x: 8.3, z: 21.0, at: [8.6, 27], ready: 0}, {team: 'DEF', x: 9.5, z: 20.5, at: [9.8, 27], ready: 0}, {team: 'DEF', x: 6.2, z: 18.6, at: [4, 27]}, {team: 'DEF', x: 10.5, z: 19.0, at: [12, 27]}]},
  {id: 'tdm', fov: 40, cam: [-28.5, 1.25, 48.2], look: [20, 2.6, 41], bots: [{team: 'ATK', x: -24.7, z: 47.3, at: [-10, 44], run: 4, ph: 5}, {team: 'ATK', x: -23.4, z: 48.6, at: [-6, 45], crouch: 1}, {team: 'DEF', x: -14, z: 44.8, at: [-24, 47]}, {team: 'DEF', x: -12.4, z: 46.6, at: [-24, 47], crouch: 1}, {team: 'ATK', x: -21, z: 45.8, at: [-10, 44]}]},
  {id: 'dom', fov: 42, cam: [9.5, 1.3, -11.5], look: [0.5, 1.5, 0], zone: 'C', bots: [{team: 'ATK', x: 4.6, z: -6.6, at: [12, -14], crouch: 1}, {team: 'ATK', x: 9.6, z: -4.4, at: [16, -14]}, {team: 'ATK', x: 6.6, z: -3.4, at: [16, -10]}, {team: 'ATK', x: 4.6, z: -0.6, at: [-6, -12], run: 4, ph: 5}]},
  {id: 'ctf', fov: 40, cam: [1.4, 1.1, -38.2], look: [-1.6, 2.1, -56], bots: [{team: 'DEF', x: -2.2, z: -43, at: [4, -34], crouch: 1}, {team: 'DEF', x: 1.2, z: -43.4, at: [2, -34]}, {team: 'DEF', x: -3.6, z: -45.6, at: [-8, -36]}], flags: [[-20, -52], [-0.6, -44]]},
  {id: 'ffa', fov: 36, cam: [-46.5, 1.35, -6], look: [-56.2, 1.7, -13], bots: [{team: 'DEF', x: -49.6, z: -8.25, at: [-46.3, -5.7]}, {team: 'ATK', x: -55, z: -17, at: [-60, -8]}, {team: 'DEF', x: -59, z: -10.5, at: [-55, -17], run: 4}]},
  {id: 'gun', fov: 36, cam: [-28.5, 1.15, 48.2], look: [-20, 1.35, 46.6], bots: [{team: 'DEF', w: 'p9', x: -24.6, z: 48.9, at: [-28, 49.6]}, {team: 'ATK', w: 'brisant', x: -24.2, z: 47.3, at: [-28.5, 47.6]}, {team: 'DEF', w: 'kr7', x: -23.4, z: 45.9, at: [-28, 45.6]}, {team: 'ATK', w: 'enclume', x: -21.4, z: 48.4, at: [-28, 50]}, {team: 'DEF', w: 'sniper', x: -20.6, z: 46.2, at: [-28, 46.4]}]},
  {id: 'inf', fov: 40, cam: [-28.5, 1.2, 48.2], look: [-18, 1.45, 46.2], bots: [{team: 'ATK', w: 'kr7', x: -25.2, z: 48.6, at: [-14, 46]}, {team: 'DEF', w: 'knife', x: -21.6, z: 46.6, at: [-28, 47.6], run: 6, ph: 4}, {team: 'DEF', w: 'knife', x: -19.6, z: 45.1, at: [-28, 47], run: 6, ph: 9}, {team: 'DEF', w: 'knife', x: -18.2, z: 47.5, at: [-28, 48], run: 6, ph: 13}, {team: 'DEF', w: 'knife', x: -15.6, z: 46, at: [-28, 47.6], run: 6, ph: 1}, {team: 'DEF', w: 'knife', x: -13.4, z: 47.6, at: [-28, 48], run: 6, ph: 6}]},
  {id: 'zombie', fov: 42, cam: [-28.5, 1.35, 47], look: [20, 1.9, 43], bots: [{team: 'ATK', x: -24.6, z: 46.9, at: [-10, 46]}, {team: 'ATK', x: -23.6, z: 48.6, at: [-10, 46], crouch: 1}, {team: 'ATK', x: -22.4, z: 45.2, at: [-10, 45]}], weather: 'fog', dusk: 1, zombies: [[-20.4, 47.6], [-19.2, 44.6], [-18.2, 46.6], [-16.6, 48.7], [-16.2, 45.6], [-14.5, 44.9], [-13.6, 47.4], [-12.5, 46], [-11.5, 48.8], [-11, 43.6], [-10, 45.2], [-9.4, 47.4], [-8, 44], [-7.2, 46.4], [-6, 48.6], [-5.4, 45], [-4, 47], [-3, 43.6], [-2, 45.8], [0, 47.6], [2, 45]]},
];
(async () => {
  const out = path.join(__dirname, '../../public/assets/ui/modes'), only = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } }); p.on('pageerror', e => console.log('error', e.message));
  await p.addInitScript(() => localStorage.setItem('nova.hud', JSON.stringify({ quality: 'high', mode: 'sd' })));
  await p.goto('http://localhost:5199/'); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 600000 });
  await p.evaluate(async () => {
    const c = __ctx; c.game.setTeamSizes(9, 10); c.game.start(); c.loading = true; // stops the game loop: frames are drawn by hand
    window.__pool = { ATK: c.bots.list.filter(x => x.team === 'ATK'), DEF: c.bots.list.filter(x => x.team === 'DEF') };
    window.__horde = (await import('/src/zombies/index.js')).createHorde(c); await __horde.ready; Object.defineProperty(c.game, 'mode', { configurable: true, get: () => window.__mode }); window.__flags = (await import('/src/game/flagModel.js')).createFlagVisuals(c); window.__zones = (await import('/src/game/zoneModel.js')).createZoneVisuals(c);
  });
  for (const s of SCENES.filter(x => !only.length || only.includes(x.id))) {
    const url = await p.evaluate(s => {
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
      __flags.hide(); __zones.hide(); __horde.clear();
      if (s.zone) for (let i = 0; i < 20; i++) __zones.update(0.05, c.world.domination.filter(z => z.name === s.zone).map(z => ({ ...z, owner: 'ATK', control: 1, contested: false, pull: null })));
      if (s.flags) { const F = (team, q) => ({ team, state: 'base', carrier: null, base: V(...q), position: V(...q), returnLeft: 0 }); for (let i = 0; i < 20; i++) __flags.update(0.05, { flags: { ATK: F('ATK', s.flags[0]), DEF: F('DEF', s.flags[1]) } }); }
      if (s.zombies) {
        s.zombies.forEach((q, i) => { const z = __horde.spawn(0, { speed: 6 }); z.state = 'walk'; z.t = 1; z.position.set(q[0], 0, q[1]); z.yaw = Math.PI / 2 + Math.sin(i * 7) * 0.25; z.moveSpeed = 6; z.td = 4 + i; z.cyc = i * 0.37 % 1; });
        for (const z of __horde.pool) if (z.active) for (let i = 0; i < 25; i++) __horde.look().pose(z, 1 / 30, true, 10); // into their stride
        c.scene.updateMatrixWorld(); for (let i = 0; i < 6; i++) __horde.update(1 / 60, [{ alive: true, position: new T.Vector3(-28, 0, 47), height: 1.8 }]);
      }
      for (let i = 0; i < 3; i++) c.world.update(1 / 30); for (let i = 0; i < 2; i++) c.world.render(1 / 60);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      if (s.dusk) g.filter = 'saturate(.45) contrast(1.25)'; g.drawImage(c.renderer.domElement, 0, 0); g.filter = 'none';
      if (s.dusk) { g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(92, 118, 112)'; g.fillRect(0, 0, W, H); }
      return cv.toDataURL('image/jpeg', 0.8);
    }, s);
    const buf = Buffer.from(url.split(',')[1], 'base64'); fs.writeFileSync(path.join(out, s.id + '.jpg'), buf); console.log(s.id, Math.round(buf.length / 1024) + ' KB');
  }
  await b.close();
})();
