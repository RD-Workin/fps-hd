// Camouflages: node scripts/menu/camotest.cjs [outdir]   (vite dev server on :5199, or GAME_URL=…)
// Challenges counted from real events (kills, heads, streak without dying, chained kills), gold, diamond and Nova, saving, the
// menu page (locked: looked at, not worn), the paint on the weapon in hand, on the ground and on the player's soldier.
const { chromium } = require('playwright');
const { page, enter } = require('./enter.cjs');
(async () => {
  const out = process.argv[2] || '/tmp/camos'; require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }), p = await cx.newPage(); let bad = 0;
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  const ev = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 90000 });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  p.on('console', m => { if (/shader|THREE\.WebGLProgram/i.test(m.text()) && m.type() === 'error') { bad++; console.log('GL', m.text().slice(0, 500)); } });
  await cx.addInitScript(() => {
    if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 60, allies: 3, enemies: 4, mode: 'tdm', tscore: 5000 }));
    // an old profile: 34 kills with the NV-4, none of the new counters, a damaged entry
    if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 1e6, modes: { tdm: { kills: 34 } }, weapons: { rifle: { kills: 34, hs: 2 } }, camos: { kr7: { won: 'x', on: 'or' } } }] }));
  });
  const load = async go => { await go(); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 300000 }); await ev(() => { window.__render = __ctx.world.render; __ctx.world.render = () => {}; }); await p.waitForTimeout(800); };
  await load(() => p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port'));
  const won = w => ev(w => __ctx.career.profile.camos[w]?.won.join() || '', w);
  ok('kills made before count, damaged entry ignored', await won('rifle') === 'desert,foret' && await ev(() => __ctx.career.camoOf('kr7') === null), await won('rifle'));

  // the page of a weapon: Classes > the weapon, or the pistol > Camouflages
  const open = async w => { await page(p, 'arms'); if (/knife/.test(w)) { await p.click('.nv-cslots [data-slot=knife]'); if (w === 'throwknife') await p.click('.nv-swap'); return; } const pistol = await ev(w => { const L = __ctx.weapon.loadout, side = !L.items.some(d => d.id === w); L.edit(L.index, { [side ? 'secondary' : 'primary']: w }); return side; }, w); await p.click(pistol ? '.nv-cslots [data-slot=secondary]' : '.nv-cmain'); await p.click('[data-tab-gun=camo]'); };
  await open('rifle'); await p.waitForTimeout(1500); ok('tab: 17 camouflages, the weapon in 3D', await p.locator('.nv-camos button').count() === 18 && await p.locator('.nv-gunpic.three').count() === 1);
  await p.click('.nv-camos [data-c=braise]'); await p.waitForTimeout(900);
  ok('locked one: shown, not worn', await ev(() => __ctx.career.camoOf('rifle') === null) && /40 éliminations d'un tir à la tête \(2 sur 40\)/.test(await p.textContent('.box > p')), await p.textContent('.box > p')); await shot('1_verrouille');
  await p.click('.nv-camos [data-c=foret]'); await p.waitForTimeout(900); ok('won one: worn', await ev(() => __ctx.career.camoOf('rifle')) === 'foret'); await shot('2_equipe');
  const painted = () => ev(() => { const n = []; __ctx.weapon.viewmodel.rifle.traverse(o => { if (o.isMesh && o.visible && /\+/.test(o.material.name)) n.push(o.material.name.split('+')[1]); }); return [...new Set(n)].join(); });
  ok('weapon in hand painted', await painted() === 'foret', await painted());
  await load(() => p.reload()); ok('kept after reloading', await ev(() => __ctx.career.camoOf('rifle')) === 'foret' && await painted() === 'foret');

  // challenges: events only, the career is what is tested
  await ev(async () => { window.__arms = (await import('/src/career/camos.js')).CAMO_WEAPONS; });
  const r = await ev(() => {
    const c = __ctx, P = c.player, E = c.events, got = []; E.on('career:camo', e => got.push(`${e.weapon}:${e.camo.id}`)); c.hud.banner = () => {};
    const only = (n, d) => { for (const f of [...E.map.get(n)]) if (/match|profile|hurt|progress/.test(f) && !/banner|roundKills|bomb|ensureStats/.test(f)) f(d); };
    const kill = (weapon, headshot, dt = 10, front = false, m = 1) => { c.time += dt; only('actor:killed', { killer: P, victim: { team: 'x', stats: {}, yaw: P.yaw + (front ? Math.PI : 0), position: { x: P.position.x - Math.sin(P.yaw) * m, y: 0, z: P.position.z - Math.cos(P.yaw) * m } }, headshot, weapon }); }, die = () => only('actor:killed', { killer: null, victim: P });
    only('round:start', { round: 1 }); const S = {}, take = k => { S[k] = got.splice(0).join(); };
    kill('kr7'); kill('kr7'); die(); kill('kr7'); kill('kr7'); take('a'); kill('kr7'); take('streak'); die();
    kill('kr7'); kill('kr7', false, 3); kill('kr7', false, 3); kill('kr7', false, 5); take('b'); die(); kill('kr7', false, 9); kill('kr7', false, 2); take('double'); die();
    for (let i = 0; i < 5; i++) { kill('kr7', true); die(); } take('heads');
    for (let i = 0; i < 3; i++) { kill('kr7'); kill('kr7'); kill('kr7'); die(); } S.t3 = c.career.profile.weapons.kr7.triples; take('triples');
    for (let i = 0; i < 5; i++) kill('kr7', false, 10, false, 29); take('near'); for (let i = 0; i < 5; i++) kill('kr7', false, 10, false, 31); take('far');
    for (let i = 0; i < 200; i++) kill('kr7', true, 2, false, 50); take('gold');
    const all = window.__arms;
    for (const w of all.filter(w => c.weapon.defs[w]?.cat === 'rifle')) for (let i = 0; i < 160; i++) kill(w, true, 2, false, 50); take('diamond');
    const g = P.onGround; P.onGround = true; const K = () => c.career.profile.weapons.knife; for (let i = 0; i < 3; i++) kill('knife', false, 20, true); S.front = K().back; take('k0'); for (let i = 0; i < 3; i++) kill('knife', false, 20); S.back = K().back; S.kb = got.splice(0).join(); P.onGround = false; for (let i = 0; i < 3; i++) kill('knife', false, 20); S.air = got.splice(0).join(); for (let i = 0; i < 7; i++) kill('knife', false, 20); P.onGround = g;
    die(); kill('throwknife', false, 9); kill('throwknife', false, 9); kill('throwknife', false, 9); take('thrown');
    const guns = all.filter(w => !/knife/.test(w)); for (const w of guns) for (let i = 0; i < 160; i++) kill(w, true, 2, false, 50);
    S.guns = guns.every(w => c.career.profile.camos[w].won.length === 17) && !c.career.profile.camos.knife.won.includes('nova'); for (const w of all) for (let i = 0; i < 160; i++) kill(w, true, 2, false, 50);
    S.nova = all.every(w => c.career.profile.camos[w].won.length === 17); kill('frag'); kill(undefined); return S;
  });
  ok('three in a row without dying, not two + two', r.a === '' && r.streak === 'kr7:ecailles', r); ok('chained: under 4 s, three times', !/carbone/.test(r.b) && /kr7:carbone/.test(r.double), r);
  ok('five heads', /kr7:tigre/.test(r.heads), r); ok('triples add up from life to life', r.t3 >= 4 && /kr7:cerisier/.test(r.b + r.double + r.heads + r.triples), r); ok('long shots from 30 m with a rifle', !/relief/.test(r.near) && /kr7:relief/.test(r.far), r); ok('knife: kills in the air instead', /knife:relief/.test(r.air), r.air);
  ok('the first fourteen give the gold', /kr7:or$/.test(r.gold) && !/diamant/.test(r.gold), r.gold);
  ok('gold on every rifle gives them the diamond', ['rifle', 'kr7', 'c2'].every(w => r.diamond.includes(`${w}:diamant`)) && !/nova/.test(r.diamond), r.diamond); ok('everything gives Nova', r.nova);
  ok('knife: in the back only when he looks away', !r.front && r.back === 3 && /knife:tigre/.test(r.kb), r); ok('thrown knives chained under 10 s', /throwknife:carbone/.test(r.thrown), r.thrown); ok('Nova of the guns does not ask for the knives', r.guns);

  for (const [w, c] of [['rifle', 'or'], ['kr7', 'nova'], ['sniper', 'diamant'], ['vega', 'cranes'], ['m50', 'or'], ['brisant', 'braise'], ['sr3', 'cerisier'], ['frelon', 'ecailles'], ['enclume', 'tigre'], ['p9', 'ruche'], ['g45', 'foudre'], ['c2', 'carbone'], ['rifle', 'relief'], ['kr7', 'aurore'], ['sniper', 'aurore'], ['m50', 'relief'], ['faucon', 'foret'], ['mistral', 'nova'], ['guepard', 'cranes'], ['rafale', 'foudre'], ['vipere', 'or'], ['trident', 'foudre'], ['murene', 'cranes'], ['orage', 'braise'], ['colosse', 'diamant'], ['tonnerre', 'tigre'], ['rempart', 'desert'], ['guepe', 'cerisier'], ['lynx', 'ecailles'], ['knife', 'or'], ['throwknife', 'nova'], ['knife', 'cerisier'], ['throwknife', 'ecailles'], ['knife', 'diamant']]) {
    await open(w); await p.click(`.nv-camos [data-c=${c}]`); await p.waitForTimeout(700); await p.locator('.nv-gunpic').screenshot({ path: `${out}/arme_${w}_${c}.png` });
    if (await ev(w => __ctx.career.camoOf(w), w) !== c) ok(`${w} wears ${c}`, false);
  }
  await shot('3_tout_debloque');
  const third = await ev(async () => { const { weapon3p } = await import('/src/soldiers/weapons3p.js'); const names = t => t.body.map(([, m]) => m.name).join(); return { mine: names(weapon3p('kr7', 'nova')), bare: names(weapon3p('kr7')) }; });
  ok('in the hands of his soldier', /\+nova/.test(third.mine) && !/\+/.test(third.bare), third);

  // in the game, in the scene's light
  await enter(p); await p.waitForFunction(() => __ctx.game.started, null, { timeout: 20000 }); await p.waitForTimeout(1500);
  await ev(() => { window.requestAnimationFrame = () => 0; });
  for (const w of ['rifle', 'kr7', 'sniper', 'vega', 'm50', 'vipere', 'enclume']) {
    await ev(async w => { const c = __ctx; c.paused = false; c.weapon.give(w); await new Promise(r => setTimeout(r, 50)); for (let i = 0; i < 45; i++) { c.time += 1 / 30; c.player.update(1 / 30); c.weapon.update(1 / 30); } c.world.render = __render; c.world.render(1 / 30); }, w); await shot(`jeu_${w}`);
  }
  // knives: quick one, then the thrown one and the blade of the infected; bots
  const knives = await ev(async () => { const c = __ctx, out = {}; c.weapon.quickKnife(); for (let i = 0; i < 6; i++) { c.time += 1 / 30; c.player.update(1 / 30); c.weapon.update(1 / 30); } const seen = root => { const n = new Set(); root.traverse(o => { if (o.isMesh && /^(alloy|blade)\+/.test(o.material.name)) n.add(o.material.name); }); return [...n].join(); };
    out.quick = seen(c.camera); c.world.render(1 / 30); return out; });
  ok('quick knife painted', /alloy\+diamant/.test(knives.quick), knives); await shot('jeu_couteau');
  const inf = await ev(async () => { const c = __ctx; c.weapon.give('knife'); for (let i = 0; i < 45; i++) { c.time += 1 / 30; c.player.update(1 / 30); c.weapon.update(1 / 30); } c.world.render(1 / 30); const { weapon3p } = await import('/src/soldiers/weapons3p.js'); return weapon3p('knife', 'or').body.map(([, m]) => m.name).join(); }); await shot('jeu_couteau_infecte');
  ok('knife of a soldier painted', /alloy\+or/.test(inf), inf); await ev(() => __ctx.weapon.give('enclume'));
  const bots = await ev(async () => {
    const { botCamo } = await import('/src/bots/camos.js'), { SKILLS } = await import('/src/bots/skill.js'), S = {};
    for (const k in SKILLS) { const n = {}; for (let i = 0; i < 4000; i++) { const c = botCamo(SKILLS[k].camos, Math.random(), Math.random()) || 'none'; n[c] = (n[c] || 0) + 1; } S[k] = n; }
    const list = __ctx.bots.list; return { S, same: list.every(b => { const c = b.camo; b.setWeapon(b.weaponId); return b.camo === c && (b.model.camo || null) === c; }) };
  });
  const B = bots.S; ok('bots: gold for the better ones only', !B.easy.or && B.normal.or < B.veteran.or && B.veteran.nova > 0 && !B.normal.nova && B.easy.none > B.normal.none && B.normal.none > B.veteran.none, B); ok('each bot keeps his own', bots.same);
  ok('painted in the game', await painted() === 'tigre', await painted());
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
