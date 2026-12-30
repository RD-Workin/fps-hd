// Weapon styles (src/bots/style.js): does the objective come first, whatever the weapon? npx vite build && npx vite preview --port 4173, then
// node scripts/bots/styletest.cjs http://localhost:4173/ [map]     Steps the game by hand, no rendering. Exit code 1 on failure.
//   bomb     the attackers' last man is a marksman, far from the bomb on the ground: he fetches it and plants it
//   defuse   the defenders' last man is a marksman, the bomb is planted: he comes and defuses it
//   zone     Domination, a marksman alone in his team: he stands in the zones and takes them
//   pistol   an enemy at 6 m: the marksman draws his pistol, takes his rifle back afterwards with its magazine, and drops the rifle if he dies
//   shotgun  an enemy at 11 m: he closes in; at 30 m in the open: he does not fire and does not stay there
//   levels   share of the lives played the weapon's way: recruit < normal < veteran
const { chromium } = require('playwright');
(async () => {
  const [url, map = 'ruines'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); let bad = 0; p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, JSON.stringify(x)); };
  await p.goto(url + '?carte=' + map, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game && !window.__ctx.loading, null, { timeout: 120000 });
  await p.evaluate(() => {
    const c = window.__ctx, g = c.game, DT = 1 / 30; c.world.render = () => {}; window.requestAnimationFrame = () => 0; c.paused = true;
    window.hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
    window.step = (secs, until) => { for (let f = 0; f < secs / DT; f++) { c.time += DT; c.player.alive = false; if (c.player.dom) c.player.dom.respawnAt = null; c.player.position.set(0, -50, 0); c.bots.update(DT); g.update(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.paused = true; if (until?.()) return +(f * DT).toFixed(1); } return null; };
    window.begin = (mode, side) => { for (const b of c.bots.list) { delete b.update; delete b.spawn; } g.setMode(mode); g.setTeamSizes(side, side); g.setObjectiveMode?.('auto'); if (g.started) g.restart(); else g.start(); step(60, () => g.phase === 'live'); };
    window.dummy = a => { a.update = () => {}; }; // an enemy who does nothing
    window.gone = a => { a.alive = false; a.health = 0; a.model.root.visible = false; };
    // two walkable points `d` m apart that see each other, in a place as open as possible
    window.pair = d => { const nav = c.bots.nav, V = c.THREE.Vector3; for (let k = 0; k < 6000; k++) { const i = Math.random() * nav.w * nav.h | 0; if (nav.blocked[i] || nav.clear[i] < 2) continue; const x = nav.centerX(i), z = nav.centerZ(i), a = Math.random() * 6.28, u = x + Math.cos(a) * d, v = z + Math.sin(a) * d; if (!nav.isWalkable(u, v) || !nav.los(x, z, u, v)) continue; const y = c.world.nav.floorAt?.(x, z) ?? 0, w = c.world.nav.floorAt?.(u, v) ?? 0; if (Math.abs(y - w) < 0.4 && c.physics.lineOfSight(new V(x, y + 1.6, z), new V(u, w + 1.5, v))) return [new V(x, y, z), new V(u, w, v)]; } return null; };
    window.duel = (id, d) => { // a bot with weapon `id` and one still enemy, face to face
      const P = pair(d), A = c.bots.list.find(b => b.team === 'ATK'), E = c.bots.list.find(b => b.team === 'DEF'); for (const o of c.bots.list) if (o !== A && o !== E) gone(o);
      const yaw = Math.atan2(-(P[1].x - P[0].x), -(P[1].z - P[0].z)); A.spawn(P[0], yaw); A.setWeapon(id); A.wits = 0; E.spawn(P[1], yaw + Math.PI); dummy(E); A.health = E.health = 1e6; return { A, E }; };
  });
  const run = async (name, f, check) => { const r = await p.evaluate(f); ok(name, check(r), r); };
  for (const [w, label] of [['sniper', 'marksman'], ['enclume', 'machine gun'], ['brisant', 'shotgun']]) await run(`bomb: last man, ${label}`, new Function(`
    const c = __ctx, g = c.game; begin('sd', 6);
    const E = c.bots.list.filter(b => b.team === 'DEF'); E.slice(1).forEach(gone); dummy(E[0]); E[0].health = 1e6; E[0].position.set(0, -40, 0);
    step(12, () => g.bomb.state === 'carried'); const at = c.bots.list.filter(b => b.team === 'ATK'), carrier = at.find(b => b.hasBomb), last = at.find(b => b !== carrier);
    dummy(last); step(20, () => hd(last.position, carrier.position) > 25); delete last.update; // he stayed behind
    last.setWeapon('${w}'); last.wits = 0; for (const b of at) if (b !== last) c.combat.applyDamage(b, 9999, E[0]); const far = Math.round(hd(last.position, g.bomb.position || carrier.position));
    const got = step(60, () => last.hasBomb), planted = step(80, () => g.bomb.state === 'planted'); return { far, style: last.style.duel, got, planted };`), r => r.got != null && r.planted != null);
  await run('defuse: last man, marksman', () => {
    const c = __ctx, g = c.game; begin('sd', 6); const at = c.bots.list.filter(b => b.team === 'ATK'), de = c.bots.list.filter(b => b.team === 'DEF');
    for (const d of de) dummy(d); for (const d of de) d.position.y = -40; const planted = step(100, () => g.bomb.state === 'planted'); if (planted == null) return { planted };
    const last = de[0]; delete last.update; de.slice(1).forEach(gone); at.slice(1).forEach(gone); dummy(at[0]); at[0].position.set(0, -40, 0); at[0].health = 1e6;
    const S = c.world.spawns.DEF[0].pos; last.spawn(S, 0); last.setWeapon('sniper'); last.wits = 0; g.bomb.timeLeft = Math.max(g.bomb.timeLeft, 38);
    const defused = step(40, () => g.bomb.state === 'defused'); return { planted, far: Math.round(hd(S, g.bomb.position)), defused, state: g.bomb.state };
  }, r => r.defused != null);
  await run('zone: a marksman alone takes them', () => {
    const c = __ctx, g = c.game; begin('dom', 6); const at = c.bots.list.filter(b => b.team === 'ATK'); for (const b of c.bots.list) if (b !== at[0]) { gone(b); b.spawn = () => {}; b.update = () => {}; }
    at[0].setWeapon('sniper'); at[0].wits = 0; const first = step(60, () => g.zones.some(z => z.owner === 'ATK')), second = step(90, () => g.zones.filter(z => z.owner === 'ATK').length > 1); return { first, second };
  }, r => r.first != null && r.second != null);
  await run('pistol: close enemy', () => {
    begin('tdm', 6); const c = __ctx, { A, E } = duel('sniper', 6); A.cls = { ...A.cls, secondary: 'p9', perk2: 'visee' }; A.mag = 3; const drawn = step(3, () => A.weaponId === 'p9'); step(3); const shots = A.wstats.mag - A.mag;
    E.alive = false; const back = step(6, () => A.weaponId === 'sniper'), mag = A.mag; E.alive = true; step(4, () => A.weaponId === 'p9'); A.health = 1; let id = null; c.events.on('weapon:dropped', e => { if (e.actor === A) id = e.id; }); c.combat.applyDamage(A, 999, E); step(0.5);
    return { drawn, shots, back, mag, dropped: id };
  }, r => r.drawn != null && r.shots > 0 && r.back != null && r.mag === 3 && r.dropped === 'sniper');
  await run('shotgun: closes in from 11 m', () => { begin('tdm', 6); const { A, E } = duel('brisant', 11); return { near: step(5, () => hd(A.position, E.position) < 8) }; }, r => r.near != null);
  await run('shotgun: 30 m in the open', () => { begin('tdm', 6); const P = pair(30); if (!P) return { skip: 'no such place on this map' }; const { A, E } = duel('brisant', 30), m = A.mag; A.cls = { ...A.cls, secondary: 'p9', perk2: 'visee' }; let seen = 0; step(4, () => { seen += A.isVisible(E) && hd(A.position, E.position) > 18; return false; }); return { fired: hd(A.position, E.position) > 18 ? m - A.mag : 0, seen: +(seen / 120).toFixed(2), act: A.act }; }, r => r.skip || r.fired === 0);
  await run('levels', () => { const c = __ctx, B = c.bots, A = B.list[0], share = l => { let n = 0; B.setLevels(Object.fromEntries(B.list.map(b => [b.name, l]))); A.setWeapon('sniper'); for (let i = 0; i < 400; i++) { A.wits = Math.random(); n += A.style.duel === 'scope'; } return n / 400; }; const r = ['easy', 'normal', 'veteran'].map(share); B.setLevels(null); return r; }, r => r[0] < 0.35 && r[1] > 0.6 && r[1] < 0.9 && r[2] === 1);
  await b.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
})();
