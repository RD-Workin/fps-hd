// Infecté: node scripts/game/inftest.cjs [outdir|-] [rules|walk|matches|all] [map]   (vite dev server on :5199)
//   rules    the mode's rules with the real keys, HUD, last survivor on the maps, final killcam (pictures if outdir)
//   walk     the player crosses the map: how many bots follow him, how many infected hunt him
//   matches  bots alone (the player does not move), 3 matches: who wins, when, how
const { chromium } = require('playwright'), fs = require('fs');
const { open } = require('../menu/enter.cjs');
(async () => {
  const [out = '-', what = 'all', map = 'port'] = process.argv.slice(2), pics = out !== '-'; if (pics) fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  p.on('console', m => { if (m.type() === 'warning' && m.text().startsWith('[hud]')) { bad++; console.log('WARN', m.text()); } });
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.addInitScript(map => { localStorage.setItem('nova.hud', JSON.stringify({ quality: 'medium', mode: 'inf', map })); localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur' }] })); }, map);
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte', { waitUntil: 'commit' }); await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
  await p.evaluate(() => {
    const c = __ctx; window.requestAnimationFrame = () => 0; window.__lock = false; Object.defineProperty(c.input, 'locked', { get: () => window.__lock, configurable: true });
    window.V3 = (x, y, z) => new c.THREE.Vector3(x, y, z);
    window.step = (n, { bots = false, hud = true } = {}) => { const dt = 1 / 30; for (let i = 0; i < n; i++) { c.paused = false; c.time += dt; c.player.update(dt); if (bots) c.bots.update(dt); c.weapon.update(dt); c.game.update(dt); c.grenades.update(dt); c.beacons.update(dt); c.streaks.update(dt); if (hud) { c.effects?.update?.(dt); c.hud.update(dt); } c.input.endFrame?.(); } };
    window.key = (code, down = true) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code }));
    window.click = down => dispatchEvent(new MouseEvent(down ? 'mousedown' : 'mouseup', { button: 0 }));
    window.kill = (v, by, weapon = 'rifle') => { v.protectedUntil = 0; c.combat.applyDamage(v, 999, by, { weapon, fromPos: by?.getEyePosition?.(V3()) }); };
    window.ground = v => { const h = c.physics.raycast(V3(v.x, v.y + 1.5, v.z), V3(0, -1, 0), 4); return h?.point.y; };
    // the player in the open with 12 m of clear, flat ground ahead: returns the direction
    window.open = L => {
      for (const s of [...c.world.spawns.ATK, ...c.world.spawns.DEF]) for (let k = 0; k < 32; k++) {
        const o = s.pos, a = k * Math.PI / 16, d = V3(-Math.sin(a), 0, -Math.cos(a)), r = V3(d.z, 0, -d.x), at = n => o.clone().addScaledVector(d, n), y = ground(o);
        if (y == null || [0.3, 0.9, 1.6].some(h => [-0.35, 0, 0.35].some(x => c.physics.raycast(at(0).addScaledVector(r, x).setY(y + h), d, L + 1))) || [0.25, 0.5, 0.75, 1].some(f => Math.abs((ground(at(L * f)) ?? 99) - y) > 0.06)) continue;
        c.player.position.set(o.x, y, o.z); c.player.velocity.set(0, 0, 0); c.player.yaw = a; c.player.pitch = -0.08; return d;
      }
      throw new Error('no open ground');
    };
    // `f` stands `m` ahead of the player, facing him, everybody else far below
    window.ahead = (f, m, d) => { for (const x of c.bots.list) if (x !== f && x.position.y > -40) x.position.y = -50; f.position.copy(c.player.position).addScaledVector(d, m); f.velocity.set(0, 0, 0); f.yaw = f.aimYaw = c.player.yaw + Math.PI; f.protectedUntil = 0; f.model.pose(f.poseState(0.03)); c.scene.updateMatrixWorld(); f.updateHitboxes(); };
    window.begin = first => { c.game.forceFirst = first; c.game.restart(); c.game.forceFirst = null; c.hud.showMenu(null); __lock = true; for (let i = 0; i < 600 && !c.game.first; i++) step(1, { hud: false }); step(1); };
  });
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { if (!pics) return; await ev(() => { __ctx.world.render(1 / 60); }); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 90000 }); };
  let r;
  if (what === 'rules' || what === 'all') {
    await open(p, 'inf'); await ev(() => { document.querySelector('.nv-lobby .lk-rules').click(); document.querySelector('[data-rules=game]').click(); }); // « Paramètres » of the lobby
    r = await ev(() => { const c = __ctx, q = s => document.querySelector(`[data-set="${s}"]`); const set = (s, v) => { q(s).value = v; q(s).dispatchEvent(new Event('input')); q(s).dispatchEvent(new Event('change')); }; set('infN', 8); set('infMin', 3); return { n: c.actors.length, s: c.game.settings, vis: q('infN').offsetHeight > 0, left: Math.round(c.game.roundTimeLeft), txt: '' }; });
    ok('menu: survivors and minutes', r.n === 9 && r.s.survivors === 8 && r.s.minutes === 3 && r.vis && r.left === 180, r); await shot('1_menu');

    r = await ev(async () => { const c = __ctx, g = c.game, q = document.querySelector('[data-set="infK"]'), set = v => { q.value = v; q.dispatchEvent(new Event('input')); q.dispatchEvent(new Event('change')); }; set(3); const vis = q.offsetHeight > 0, n = c.actors.length, txt = (await import('/src/hud/menu.js')).MODES.find(m => m.id === 'inf').text(JSON.parse(localStorage.getItem('nova.hud'))); g.restart(); c.hud.showMenu(null); let k = 0; while (!g.first && k++ < 500) step(1); step(3); const inf = c.actors.filter(a => a.team === 'DEF'); const o = { vis, n, txt, inf: inf.length, knives: inf.every(a => (a.isPlayer ? c.weapon.current : a.weaponId) === 'knife' && c.grenades.inventory(a).knife === 1 && c.grenades.inventory(a).beacon === 1), score: { ...g.score }, b: document.querySelector('.nv-banner')?.innerText.replace(/\s+/g, ' ') }; set(1); c.game.restart(); return { ...o, after: c.actors.length }; });
    ok('three infected at the start, knife only, then one again', r.vis && r.n === 11 && r.inf === 3 && r.knives && r.score.us + r.score.them === 11 && /3 joueurs/.test(r.txt) && r.after === 9, r);
    // --- the start: all survivors, all over the map, one of them turned after 10 s where he stands
    r = await ev(() => { const c = __ctx, g = c.game; g.restart(); c.hud.showMenu(null); const P = c.actors.map(a => a.position.clone()), near = P.map((p, i) => Math.min(...P.filter((_, k) => k !== i).map(q => q.distanceTo(p)))), S = Math.max(...P.flatMap(p => P.map(q => q.distanceTo(p)))), B = c.world.coreBounds || c.world.bounds;
      let k = 0; while (g.phase === 'freeze' && k++ < 400) step(1, { hud: false }); const all = c.actors.every(a => a.team === 'ATK'), left0 = g.roundTimeLeft; step(150); const v = c.bots.list[0], h = document.querySelector('.nv-tm')?.closest('.nv-top')?.innerText.replace(/\s+/g, ' '); kill(v, c.bots.list[1]); step(130, { hud: false }); const same = v.alive && v.team === 'ATK', held = g.roundTimeLeft === left0; const was = new Map(c.actors.map(a => [a, a.position.clone()])); let t = 280; while (!g.first && t++ < 400) step(1, { hud: false });
      const f = g.first; return { near: Math.min(...near), S, size: Math.hypot(B.maxX - B.minX, B.maxZ - B.minZ), all, same, held, t: t / 30, n: c.actors.filter(a => a.team === 'DEF').length, there: f.position.distanceTo(was.get(f)), h, w: f.isPlayer ? c.weapon.current === g.gun : f.weaponId === g.gun }; });
    ok('all survivors, scattered over the map', r.all && r.near > 4 && r.S > r.size * 0.5, r); ok('killed before the infection: back as a survivor, the clock waits', r.same && r.held, r); ok('one turned after 10 s, on the spot, still armed', r.n === 1 && Math.abs(r.t - 10) < 0.2 && r.there < 0.5 && r.w, r);
    await ev(() => { const c = __ctx; c.game.restart(); for (let i = 0; i < 250; i++) step(1); }); await shot('0_depart');
    // --- the player starts as a survivor
    r = await ev(() => { const c = __ctx; begin(c.bots.list[0]); const g = c.game, S = c.actors.filter(a => a.team === 'ATK'); step(2); return { surv: S.length, inf: c.actors.filter(a => a.team === 'DEF').length, guns: [...new Set(c.bots.list.map(x => x.weaponId))], mine: c.weapon.current, gun: g.gun, kit: c.grenades.inventory(c.player), score: g.score}; });
    ok('8 survivors, 1 infected, everybody the same weapon', r.surv === 8 && r.inf === 1 && r.guns.length === 1 && r.guns[0] === r.gun && r.mine === r.gun && r.score.us === 8 && r.score.them === 1, r);
    ok('survivors: grenades, no knife', r.kit.frag === 1 && !r.kit.knife, r);
    r = await ev(() => { const c = __ctx, f = c.bots.list[0], w = c.weapon; w.reserve = 0; f.stats.kills = 0; kill(f, c.player, c.game.gun); const got = w.reserve, mag = w.magSize; for (let i = 0; i < 7; i++) { step(130); kill(f, c.player, c.game.gun); } step(3); const S = c.streaks; return { got, mag, n: S.count, stock: { ...S.stock }, tiles: [...document.querySelectorAll('.nv-streaks .t')].filter(e => e.style.display !== 'none').map(e => e.dataset.id) }; });
    ok('a kill gives a magazine back; the nuke is the only reward', r.got === r.mag && r.n === 8 && !r.stock.drone && !r.stock.supply && !r.stock.strike && r.tiles.join() === 'nuke', r); await ev(() => begin(__ctx.bots.list[0])); await shot('2_survivant');
    r = await ev(() => { const c = __ctx, f = c.bots.list[0], v = c.bots.list[1]; kill(v, f, c.game.gun); step(3); const a = { side: v.team, score: { ...c.game.score }, armed: f.weaponId, kit: { ...c.grenades.inventory(f) } }; step(130, { bots: false }); return { ...a, back: v.alive, team: v.team, w: v.weaponId, vk: c.grenades.inventory(v) }; });
    { const q = await ev(() => { const c = __ctx; begin(c.bots.list[0]); const f = c.bots.list[0], w = f.weaponId; kill(c.bots.list[1], c.bots.list[2], c.game.gun); step(3); const o = { w, gun: c.game.gun, now: f.weaponId, k: f.stats.kills }; begin(f); kill(c.bots.list[1], f, c.game.gun); step(130, { bots: false }); return o; }); ok('a second infected he did not make takes his gun too', q.w === q.gun && q.now === 'knife', q); }
    ok('first infected: knife only after his first kill', r.armed === 'knife' && r.kit.knife === 1 && r.kit.beacon === 1, r);
    ok('the dead man counts at once, comes back infected with a knife', r.score.us === 7 && r.score.them === 2 && r.back && r.team === 'DEF' && r.w === 'knife' && r.vk.knife === 1 && r.vk.beacon === 1, r);
    r = await ev(() => { const c = __ctx, d = open(12), f = c.bots.list[1]; ahead(f, 4.5, d); step(1); const n = c.game.isAlly(f); return { n }; }); ok('he is an enemy now', !r.n); await shot('3_infecte_en_face');
    r = await ev(() => { const c = __ctx, f = c.bots.list[0]; kill(c.player, f, 'knife'); step(5); const t = document.querySelector('.nv-death .r').textContent; for (let i = 0; i < 160 && !c.player.alive; i++) step(1); step(20); return { t, alive: c.player.alive, team: c.player.team, w: c.weapon.current, kit: c.grenades.inventory(c.player), melee: document.querySelector('.nv-hud').classList.contains('is-melee'), us: c.game.score.us }; });
    ok('player infected: knife, throwing knife, beacon', r.alive && r.team === 'DEF' && r.w === 'knife' && r.kit.knife === 1 && r.kit.beacon === 1 && r.melee && r.us === 3 && /infectés/.test(r.t), r);

    // --- the knife
    r = await ev(() => { const c = __ctx, d = open(12), f = c.actors.find(a => a.team === 'ATK' && a.alive); ahead(f, 2.1, d); step(30); const h = f.health; click(true); step(1); click(false); step(20); return { far: f.health === h, name: f.name }; });
    ok('out of reach: nothing', r.far, r); await shot('4_couteau');
    r = await ev(() => { const c = __ctx, d = open(12), f = c.actors.find(a => a.team === 'ATK' && a.alive); step(20); ahead(f, 1.3, d); step(1); let w; const off = c.events.on('actor:killed', e => { w = e.weapon; }); click(true); step(4); click(false); window.__v = f; step(1); off?.(); return { alive: f.alive, w }; });
    ok('one blow kills', !r.alive && r.w === 'knife', r); await shot('5_coup');
    r = await ev(() => { const c = __ctx; step(60); let n = 0; const off = c.events.on('weapon:melee', () => n++); for (let i = 0; i < 90; i++) { click(true); step(1); click(false); } off?.(); return n; });
    ok('one blow a second, however fast the clicks', r === 3, r);
    r = await ev(() => { const c = __ctx, d = open(12); step(150); const f = c.actors.find(a => a.team === 'ATK' && a.alive);
      // a wall between them: found by walking to one
      const s = c.world.spawns.ATK.concat(c.world.spawns.DEF); for (const o of s) for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16, q = V3(-Math.sin(a), 0, -Math.cos(a)), y = ground(o.pos); if (y == null) continue; const h = c.physics.raycast(o.pos.clone().setY(y + 1.6), q, 20), l = c.physics.raycast(o.pos.clone().setY(y + 0.9), q, 20); if (!h || !l || Math.abs(h.distance - l.distance) > 0.05 || h.distance < 1.5) continue; const at = o.pos.clone().addScaledVector(q, h.distance - 0.6).setY(y); c.player.position.copy(at); c.player.velocity.set(0, 0, 0); c.player.yaw = a; c.player.pitch = 0; ahead(f, 1.2, q); step(1); c.player.position.copy(at); f.protectedUntil = 0; click(true); step(12); click(false); return { alive: f.alive }; } return { none: 1 }; });
    ok('not through a wall', r.alive, r);

    // --- last survivor
    r = await ev(() => { const c = __ctx, k = c.bots.list[0]; const S = c.actors.filter(a => a.team === 'ATK' && a.alive); for (const v of S.slice(1)) kill(v, k, 'knife'); step(4); const d = open(12); S[0].position.copy(c.player.position).addScaledVector(d, 11); window.__last = S[0]; step(90, { bots: false }); return { last: c.game.last === S[0], seen: c.game.revealed(S[0]), noSelf: c.game.revealed(S[0], S[0]), phase: c.game.phase, b: document.querySelector('.nv-banner .t').textContent }; });
    ok('one left: shown to the infected only', r.last && r.seen && !r.noSelf && r.phase === 'live', r); await ev(() => step(12)); await shot('6_dernier_minimap');
    await ev(() => { for (let i = 0; i < 2; i++) { key('KeyN'); step(3); key('KeyN', false); step(8); } }); await shot('7_dernier_carte'); await ev(() => { key('KeyN'); step(2); key('KeyN', false); step(4); });

    // --- he falls: the infected win, and the replay is his death, not the best action
    for (const [name, how] of [['couteau', 'knife'], ['balle', 'rifle'], ['seul', 'self']]) {
      r = await ev(how => {
        const c = __ctx; if (how !== 'knife') { begin(c.bots.list[0]); const S = c.actors.filter(a => a.team === 'ATK' && !a.isPlayer), k = c.bots.list[0];
          kill(c.player, k); for (const v of S.slice(1)) kill(v, k); step(150); window.__last = S[0]; } // seven kills in a row: the best action of the match
        const d = open(12), v = window.__last, k = c.bots.list.find(x => x.team === 'DEF' && x.alive); c.player.position.addScaledVector(d, -0.2);
        const o = c.player.position.clone(); for (const x of c.bots.list) if (x !== v && x !== k) x.position.y = -50;
        v.position.copy(o).addScaledVector(d, 9); v.yaw = v.aimYaw = c.player.yaw; k.protectedUntil = 0; k.yaw = k.aimYaw = c.player.yaw;
        for (let i = 0; i < 60; i++) { k.position.copy(o).addScaledVector(d, how === 'rifle' ? 2 : 2 + 5.5 * i / 59); v.model.pose(v.poseState(1 / 30)); k.model.pose(k.poseState(1 / 30)); step(1); }
        kill(v, how === 'self' ? null : k, how === 'self' ? 'fall' : how); step(2);
        const R = c.game.lastResult; return { over: c.game.phase, win: R?.winner, last: R?.lastSurvivor === v, weWon: R?.weWon, best: c.hud.killcam?.best?.kills?.map(q => q.victim.name), name: v.name };
      }, how);
      ok(`${name}: the infected win`, r.over === 'over' && r.win === 'DEF' && r.last && r.weWon, r); if (how === 'knife') { await ev(() => step(30)); await shot('8_fin'); }
      const seen = []; let n = 0;
      for (let i = 0; i < 60 && n < 3; i++) { const s = await ev(() => { step(10); const h = document.querySelector('.nv-hud'); return { on: h.classList.contains('is-killcam'), t: document.querySelector('.nv-kc')?.innerText.replace(/\s+/g, ' ').slice(0, 160) }; }); if (s.on) { seen.push(s.t); if (seen.length === 4 || seen.length === 8 || seen.length === 11) await shot(`9_killcam_${name}_${++n}`); } else if (seen.length) break; }
      ok(`${name}: final killcam on the last survivor`, seen.length > 3 && seen[2].includes('DERNIER SURVIVANT') && seen[2].toLowerCase().includes(r.name.toLowerCase()), { seen: seen.slice(0, 3), r });
    }
    await ev(() => { step(240); __ctx.hud.showMenu('end'); }); await shot('10_ecran_fin');
    r = await ev(() => { const c = __ctx; begin(c.bots.list[0]); const k = c.bots.list[0]; for (const v of c.actors.filter(a => a.team === 'ATK' && !a.isPlayer)) kill(v, k); step(3); kill(c.player, k, 'knife'); step(3); const R = c.game.lastResult; return { w: R?.winner, we: R?.weWon, me: R?.lastSurvivor === c.player }; });
    ok('the player falls last: he wins with the infected', r.w === 'DEF' && r.we && r.me, r);
    // --- the bots stand in two or three packs (the infected bot kept away)
    r = await ev(() => { const c = __ctx, f = c.bots.list[0]; begin(f); __lock = false; for (let i = 0; i < 900 && c.game.survivorCount === 8; i++) { f.health = 0; f.position.y = -50; step(1, { bots: true, hud: false }); } __lock = true;
      const S = c.bots.list.filter(x => x.team === 'ATK' && x.alive), packs = []; for (const x of S) { const near = packs.filter(q => q.some(y => Math.hypot(y.position.x - x.position.x, y.position.z - x.position.z) < 9)); const q = [x, ...near.flat()]; for (const n of near) packs.splice(packs.indexOf(n), 1); packs.push(q); } return { n: S.length, packs: packs.map(q => q.length) }; });
    ok('survivors in packs ' + r.packs, r.packs.length >= 2 && r.packs.length <= 3 && r.n === 7, r);
    // --- time out: the survivors win
    r = await ev(() => { const c = __ctx; begin(c.bots.list[0]); c.game.roundTimeLeft = 0.5; step(30); const R = c.game.lastResult; return { w: R?.winner, we: R?.weWon, n: R?.survivors, t: document.querySelector('.nv-banner .t').textContent }; });
    ok('time out: the survivors win', r.w === 'ATK' && r.we && r.n === 8, r);
    // --- nuke: the owner is turned before it goes off, his side still wins and only the infected fall
    r = await ev(() => { const c = __ctx; begin(c.bots.list[0]); const f = c.bots.list[0]; for (let i = 0; i < 25; i++) { step(125); kill(f, c.player, c.game.gun); } step(2); const n = c.streaks.stock.nuke; key('KeyQ'); step(2); const on = c.nuke.active; step(130); kill(c.player, f, 'knife'); step(130); const turned = c.player.team, S = c.bots.list.filter(b => b.team === 'ATK' && b.alive).length; let i = 0; while (c.game.phase === 'live' && i++ < 400) step(1); step(40); const R = c.game.lastResult; return { n, on, turned, S, w: R?.winner, why: R?.reason, we: R?.weWon, left: c.bots.list.filter(b => b.team === 'ATK' && b.alive).length, inf: c.bots.list.filter(b => b.team === 'DEF' && b.alive).length, again: c.streaks.allowed('nuke', c.player) }; });
    ok('nuke after 25 kills: the survivors win', r.n === 1 && r.on && r.turned === 'DEF' && r.w === 'ATK' && r.why === 'Nuke' && r.we && r.left === r.S && r.inf === 0 && !r.again, r); await shot('12_nuke');
    r = await ev(() => { const c = __ctx; begin(c.player); step(5); return { team: c.player.team, w: c.weapon.current, gun: c.game.gun }; }); ok('the player can be the first infected, armed', r.team === 'DEF' && r.w === r.gun, r); r = await ev(() => { const c = __ctx, it = c.grenades.inventory(c.player), v = c.bots.list[0]; step(5); const k = { ...it }; kill(v, c.player, c.game.gun); step(20); return { k, w: c.weapon.current }; }); await ev(() => step(20)); await shot('11_premier_infecte'); ok('he has the throwing knife at once, the knife after his kill', r.k.knife === 1 && r.k.beacon === 1 && r.w === 'knife', r);
    r = await ev(() => { const c = __ctx; c.game.setMode('tdm'); c.game.restart(); step(5); return { mode: c.game.mode, team: c.player.team, w: c.weapon.current, melee: c.bots.list.some(x => x.melee) || c.player.melee, k: c.beacons.list.length }; });
    ok('back to another mode: nothing left behind', r.mode === 'tdm' && r.w !== 'knife' && !r.melee && !r.k, r);
  }
  if (what === 'walk' || what === 'all') {
    await ev(() => __ctx.game.setMode('inf')); // the rules end in another mode
    // --- the player walks all over the map for a minute (nobody gets hurt): he is one survivor among others for both sides
    r = await ev(() => { const c = __ctx, P = c.player; begin(c.bots.list[0]); for (const v of c.bots.list.slice(1, 4)) kill(v, c.bots.list[0]); step(130);
      const h0 = c.combat.applyDamage; c.combat.applyDamage = () => false; const free = c.bots.brain.infection; let path = [], near = 0, most = 0, n = 0, hunted = 0, fair = 0, went = 0;
      for (let i = 0; i < 1800; i++) {
        if (!path.length) { const g = free.ground || [], to = g[Math.random() * g.length | 0]; path = to && c.bots.brain.mgr.nav ? (c.bots.brain.mgr.nav.findPath(P.position.x, P.position.z, to.x, to.z) || []).slice() : []; }
        let left = 4.5 / 30; while (path.length && left > 0) { const q = path[0], d = Math.hypot(q.x - P.position.x, q.z - P.position.z); if (d <= left) { P.position.x = q.x; P.position.z = q.z; left -= d; went += d; path.shift(); } else { P.position.x += (q.x - P.position.x) / d * left; P.position.z += (q.z - P.position.z) / d * left; went += left; left = 0; } }
        P.velocity.set(0, 0, 0); P.position.y = (c.world.nav?.floorAt?.(P.position.x, P.position.z) ?? P.position.y); step(1, { bots: true, hud: false }); if (i < 450 || i % 15) continue;
        const S = c.bots.list.filter(b => b.alive && b.team === 'ATK'), I = c.bots.list.filter(b => b.alive && b.team === 'DEF'), k = S.filter(b => b.goal && Math.hypot(b.goal.x - P.position.x, b.goal.z - P.position.z) < 14).length; near += k; most = Math.max(most, k); n++; hunted += I.filter(b => b.prey === P).length; fair += I.length / (S.length + 1); }
      c.combat.applyDamage = h0; return { followers: +(near / n).toFixed(2), most, of: c.bots.list.filter(b => b.team === 'ATK').length, hunted: +(hunted / n).toFixed(2), fair: +(fair / n).toFixed(2), went: Math.round(went) }; });
    console.log('     player on the move:', JSON.stringify(r)); ok('one or two bots go with the player, the others live their life', r.followers <= 2.2 && r.went > 100, r);
    // --- no danger: he comes by a group, then walks 45 m away
    r = await ev(() => { const c = __ctx, P = c.player, H = c.bots.brain.infection, k = c.bots.list[0]; begin(k); step(30, { bots: true, hud: false });
      const S = c.bots.list.slice(1), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), floor = q => c.world.nav?.floorAt?.(q.x, q.z) ?? 0, by = n => S.filter(b => hd(b.goal || b.position, P.position) < n).length;
      const run = (n, walk) => { for (let i = 0; i < n; i++) { k.position.set(P.position.x + 500, 0, P.position.z); walk?.(); P.velocity.set(0, 0, 0); step(1, { bots: true, hud: false }); } };
      run(300); const q = H.groups[0].members[0].position; P.position.set(q.x + 1, q.y, q.z); run(450); const joined = H.pals.length;
      const to = H.ground.filter(g => { const d = hd(g, P.position); return d > 32 && d < 60 && H.groups.every(q => hd(g, q.at) > 18); }), g = to[to.length >> 1], path = g ? c.bots.brain.mgr.nav.findPath(P.position.x, P.position.z, g.x, g.z) || [] : []; let went = 0; for (const q of H.groups) q.until = Infinity; // they stay put: only the player could draw them
      run(900, () => { let left = 4 / 30; while (path.length && left > 0 && went < 45) { const w = path[0], d = hd(w, P.position), m = Math.min(d, left); if (d > 0) { P.position.x += (w.x - P.position.x) / d * m; P.position.z += (w.z - P.position.z) / d * m; } P.position.y = floor(P.position); went += m; left -= m; if (d - m < 0.01) path.shift(); } });
      return { joined, after: H.pals.length, beside: H.pals.map(b => +hd(b.position, P.position).toFixed(1)), near: by(14), of: S.length, went: Math.round(went) }; });
    ok('in the calm, one or two come along, not the others ' + JSON.stringify(r), r.went > 30 && r.after >= 1 && r.after <= 2 && r.beside.every(d => d < 18) && r.near <= 4);
  }
  if (what === 'matches' || what === 'all') {
    await ev(() => { const c = __ctx; c.game.setMode('inf'); __lock = false; window.K = []; window.B = 0; c.events.on('actor:killed', e => K.push([Math.round(c.game.elapsed), e.weapon, e.victim.team])); c.events.on('beacon:used', () => B++); });
    for (let k = 0; k < 3; k++) {
      await ev(() => { const c = __ctx; K.length = 0; B = 0; c.game.forceFirst = c.bots.list[0]; c.game.restart(); c.hud.showMenu(null); });
      while (!await ev(() => { for (let i = 0; i < 300 && __ctx.game.phase !== 'over'; i++) step(1, { bots: true, hud: false }); return __ctx.game.phase === 'over'; }));
      r = await ev(() => { const g = __ctx.game, by = {}; for (const x of K) { const n = (x[2] === 'ATK' ? 'survivant' : 'infecté') + ' tué: ' + x[1]; by[n] = (by[n] || 0) + 1; } return { win: g.winner === 'ATK' ? 'survivants' : 'infectés', s: Math.round(g.elapsed), left: g.survivorCount, gun: g.gun, by, beacons: B, falls: K.filter(x => x[2] === 'ATK').map(x => x[0]).join(' ') }; });
      ok('match ' + map + ' ' + JSON.stringify(r), r.s <= 301);
    }
  }
  console.log(bad ? bad + ' problem(s)' : 'all good'); await b.close(); process.exit(bad ? 1 : 0);
})();
