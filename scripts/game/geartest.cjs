// Throwing knife and tactical beacon: node scripts/game/geartest.cjs [outdir|-]   (vite dev server on :5199)
// Real key presses in a Match à mort: gravity, one-hit kill, knife stuck then picked up, beacon placed, respawn on it, beacon shot.
const { chromium } = require('playwright'), fs = require('fs');
(async () => {
  const [out = '-'] = process.argv.slice(2), pics = out !== '-'; if (pics) fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(() => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'medium' })); localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); });
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = __ctx; window.requestAnimationFrame = () => 0; window.__lock = false; Object.defineProperty(c.input, 'locked', { get: () => window.__lock, configurable: true });
    window.step = (n, bots = false) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.grenades.update(dt); c.beacons.update(dt); c.streaks?.update(dt); c.effects?.update?.(dt); c.hud.update(dt); c.input.endFrame(); } };
    window.key = (code, down = true) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    window.kit = () => { const it = c.grenades.inventory(c.player); for (const k in it) delete it[k]; Object.assign(it, { knife: 1, beacon: 1 }); return it; };
    window.V3 = (x, y, z) => new c.THREE.Vector3(x, y, z);
    // free direction with `need` m of clear view, or a wall between a and b m
    // stand the player in the open: flat ground and nothing in the way over L m, from the knees to the eyes
    window.open = L => {
      const ray = (o, d, m) => c.physics.raycast(o, d, m), pts = [...c.world.spawns.ATK, ...c.world.spawns.DEF].map(s => s.pos), g = q => ray(V3(q.x, q.y + 1, q.z), V3(0, -1, 0), 3)?.point.y;
      for (const o of pts) for (let k = 0; k < 32; k++) {
        const a = k * Math.PI / 16, d = V3(-Math.sin(a), 0, -Math.cos(a)), r = V3(d.z, 0, -d.x), at = n => V3(o.x, o.y, o.z).addScaledVector(d, n), y = g(o);
        if (y == null || [0.3, 0.9, 1.6].some(h => [-0.35, 0, 0.35].some(x => ray(at(0).addScaledVector(r, x).setY(y + h), d, L + 1))) || [0.25, 0.5, 0.75, 1].some(f => Math.abs((g(at(L * f)) ?? 99) - y) > 0.06)) continue;
        c.player.position.set(o.x, y, o.z); c.player.velocity.set(0, 0, 0); c.player.yaw = a; c.player.pitch = 0; step(3); return d;
      }
      throw new Error('no open ground');
    };
    window.look = (min, max) => { const o = c.player.getEyePosition(V3()); for (let k = 0; k < 64; k++) { const a = k * Math.PI / 32, d = V3(-Math.sin(a), 0, -Math.cos(a)), h = c.physics.raycast(o, d, 200), L = h?.distance ?? 200; if (L >= min && L <= max && (max > 100 || Math.abs(h.normal.y) < 0.2 && h.normal.dot(d) < -0.8)) { c.player.yaw = a; c.player.pitch = 0; return L; } } return 0; };
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (!pics) return; await ev(() => { __ctx.world.render(1 / 60); }); await p.screenshot({ path: `${out}/${n}.png`, timeout: 90000 }); };
  await ev(() => { const c = __ctx; c.game.setMode('tdm'); c.game.start(); __lock = true; c.hud.showMenu(null); step(3); for (let i = 0; i < 40 && c.game.phase === 'freeze'; i++) step(10); for (const x of c.bots.list) x.position.y = -50; });
  ok('kits without them: no slot', await ev(() => { step(1); return document.querySelector('.gr-slot[data-k=knife]').hidden && !document.querySelector('.gr-slot[data-k=frag]').hidden; }));

  let r = await ev(() => { const c = __ctx; kit(); step(1); const L = look(2.5, 16); key('KeyV'); step(12); return { L, holding: c.grenades.holding, slots: [...document.querySelectorAll('.gr-slot')].filter(e => !e.hidden).map(e => e.dataset.k) }; });
  ok('V raises the knife, two slots', r.holding === 'knife' && r.slots.join() === 'knife,beacon' && r.L, r); await shot('1_couteau_main');
  r = await ev(() => { const c = __ctx; key('KeyV', false); step(2); const g = c.grenades.projectiles[0], a = g && g.pos.y; step(60); const k = c.grenades.knives[0]; return { flew: !!g, a, left: c.grenades.inventory(c.player).knife, k: k && k.pos.toArray(), me: c.player.position.toArray() }; });
  // straight to the knife, without a player frame: furniture under it would push him away
  ok('thrown, stuck in the wall, none left', r.flew && r.k && r.left === 0, r); await shot('2_plante');
  r = await ev(() => { const c = __ctx, k = c.grenades.knives[0]; c.player.position.set(k.pos.x + 0.8 * Math.sin(c.player.yaw), c.player.position.y, k.pos.z + 0.8 * Math.cos(c.player.yaw)); c.grenades.update(1 / 30); return { n: c.grenades.inventory(c.player).knife, left: c.grenades.knives.length }; });
  ok('picked up by walking to it', r.n === 1 && r.left === 0, r);
  r = await ev(() => { const c = __ctx, o = V3(0, 60, 0), v = V3(0, 0, -25), pts = []; const e = c.grenades.simulate(o, v, 'knife', pts); const t = 20 / 40; return { drop: 60 - pts[20].y, want: 0.5 * 9.8 * t * t, z: pts[20].z }; });
  ok('falls like a grenade', Math.abs(r.drop - r.want) < 0.2, r);
  // enemy 10 m ahead
  r = await ev(() => {
    const c = __ctx, f = c.bots.list.find(x => x.alive && x.team !== c.player.team), d = open(12), L = 12;
    f.position.copy(c.player.position).addScaledVector(d, 10); f.position.y = c.player.position.y; f.protectedUntil = 0; f.velocity.set(0, 0, 0); f.model.pose(f.poseState(0)); c.scene.updateMatrixWorld(); f.updateHitboxes();
    let w = null; const off = c.events.on('actor:killed', e => { w = e.weapon; }); const e0 = c.player.getEyePosition(V3()); c.player.pitch = Math.atan2(f.position.y + 1.1 - e0.y, 10) + 0.01;
    key('KeyV'); step(12); key('KeyV', false); step(40); off?.(); return { L, alive: f.alive, w, rest: c.grenades.knives.map(k => +(k.pos.distanceTo(f.position)).toFixed(2)), y: c.grenades.knives[0]?.pos.y - f.position.y };
  });
  ok('one hit kills, the knife lies beside the body', !r.alive && r.w === 'throwknife' && r.rest[0] < 3, r); await shot('3_tue');
  // hit rate, high above the map (nothing in the way): crosshair on the chest, 0 / 15 / 30 cm off to each side
  r = await ev(() => {
    const c = __ctx, P = c.player, G = c.grenades, home = P.position.clone(), x = c.bots.list.find(q => q.alive && q.team !== P.team), out = {}, y = 90, dt = 1 / 60;
    const tick = () => { c.time += dt; G.update(dt); }, put = (px, D, v = 0) => { x.position.set(px, y, -D); x.velocity.set(v, 0, 0); x.model.pose(x.poseState(0)); c.scene.updateMatrixWorld(); x.updateHitboxes(); };
    const cases = { still: [0, 0, 0], strafing: [4.5, 0, 0], crossing: [0, 3, 0], led: [0, 4.5, 1] }; // speed of the player, of the target; does he aim ahead?
    for (const n in cases) for (const D of [1.5, 4, 8, 12, 16, 20]) {
      const [mine, his, lead] = cases[n]; let hits = 0; const off = [-0.3, -0.15, 0, 0.15, 0.3];
      for (const e of off) {
        G.reset(); kit(); P.position.set(0, y, 0); P.velocity.set(0, 0, 0); let px = 0, hit = false; put(0, D, his);
        const h0 = c.combat.applyDamage; c.combat.applyDamage = a => { if (a === x) hit = true; return false; };
        key('KeyV'); for (let i = 0; i < 20; i++) tick(); key('KeyV', false);
        const o = P.getEyePosition(V3()), ax = e + (lead ? his * D / G.knifeSpeed : 0), dy = y + 1.2 - o.y; P.yaw = Math.atan2(-ax, D); P.pitch = Math.atan2(dy, Math.hypot(ax, D)); P.velocity.set(mine, 0, 0);
        for (let i = 0; i < 70 && !hit; i++) { px += his * dt * (G.projectiles.length ? 1 : 0); put(px, D, his); tick(); }
        c.combat.applyDamage = h0; if (hit) hits++;
      }
      (out[n] ||= []).push(hits + '/' + off.length);
    }
    G.reset(); kit(); x.position.set(0, -50, 0); P.position.copy(home); P.velocity.set(0, 0, 0); P.pitch = 0; step(3); return out;
  });
  console.log('     hits at 1.5, 4, 8, 12, 16, 20 m:', JSON.stringify(r));
  const sum = (n, k = 6) => r[n].slice(0, k).reduce((a, q) => a + +q[0], 0);
  ok('the knife goes to the crosshair, still or strafing, up to 20 m', sum('still') === 30 && sum('strafing') === 30, r);
  ok('a runner is hit, crosshair on him or ahead of him', sum('crossing') >= 28 && sum('led') >= 28, r);
  // beacon
  r = await ev(() => { const c = __ctx; key('KeyT'); step(12); return c.grenades.holding; }); ok('T takes the beacon', r === 'beacon', r); await shot('4_balise_main');
  r = await ev(() => { const c = __ctx; key('KeyT', false); step(12); const k = c.beacons.of(c.player); window.__at = c.player.position.clone(); return { k: !!k, n: c.grenades.inventory(c.player).beacon }; });
  ok('beacon on the ground', r.k && r.n === 0, r); await ev(() => { __ctx.player.pitch = -0.75; step(2); }); await shot('5_balise_sol');
  r = await ev(() => { const c = __ctx; c.player.position.x += 3; c.player.protectedUntil = 0; const k = c.bots.list.find(x => x.alive && x.team !== c.player.team); c.combat.applyDamage(c.player, 999, k, { weapon: 'rifle' }); for (let i = 0; i < 40 && !c.player.alive; i++) step(10); return { alive: c.player.alive, d: c.player.position.distanceTo(__at), left: !!c.beacons.of(c.player) }; });
  ok('back on the beacon, used up', r.alive && r.d < 0.3 && !r.left, r);
  r = await ev(() => {
    const c = __ctx, f = c.bots.list.find(x => x.alive && x.team !== c.player.team); const d = open(8);
    f.position.copy(c.player.position).addScaledVector(d, 5); f.yaw = 0; c.beacons.place(f); const b = c.beacons.of(f), at = b.at.clone(); f.position.y = -50; at.y += 0.08; step(12); const o = c.player.getEyePosition(V3());
    c.player.yaw = Math.atan2(-(at.x - o.x), -(at.z - o.z)); c.player.pitch = Math.atan2(at.y - o.y, Math.hypot(at.x - o.x, at.z - o.z)); step(20); let n = 0; while (c.beacons.of(f) && n++ < 20) { c.player.recoilPitch = c.player.recoilYaw = 0; c.input.firePressed = true; step(1); step(8); } return { shots: n, left: !!c.beacons.of(f) };
  });
  ok('an enemy beacon is shot', !r.left, r);
  r = await ev(() => { const c = __ctx, x = c.bots.list.filter(x => x.alive), a = x.find(q => q.team !== c.player.team), v = x.find(q => q.team === c.player.team), d = open(12); a.position.copy(c.player.position); c.player.position.addScaledVector(d, 9); c.player.protectedUntil = 0; a.yaw = c.player.yaw; const it = c.grenades.inventory(a); it.knife = 1; const s = c.grenades.solveThrow(a, 'knife', V3(c.player.position.x, c.player.position.y + 1.1, c.player.position.z)); if (!s) return 'no throw'; c.grenades.throwFrom(a, 'knife', s.vel); step(30); return { alive: c.player.alive }; });
  ok('a bot\'s throw kills the player', r.alive === false, r); await ev(() => step(35)); await shot('6_killcam');
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.message.slice(0, 800)); process.exit(1); });
