// Calling cards test: node scripts/menu/cardtest.cjs [outdir]   (vite dev server on :5199, or GAME_URL=…)
// Every card has its drawing; what was done before counts, silently; a feat gives its card once, with its announcement; choice, saving,
// damaged save; cards of the bots by level; card of the killer in the killcam; end screen.
const { chromium } = require('playwright');
(async () => {
  const [out = '/tmp/cards'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }), p = await cx.newPage(); let bad = 0;
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); }, ev = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); });
  await cx.addInitScript(() => {
    if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, allies: 4, enemies: 5, mode: 'tdm', tscore: 3000 }));
    if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 90000, cards: { won: 7, on: 'nova' }, modes: { tdm: { matches: 4, wins: 1, kills: 620, hs: 30, assists: 12, deaths: 140 } }, weapons: { frag: { kills: 9 }, vega: { kills: 60 }, frelon: { kills: 50 } }, camos: { vega: { won: ['or'], on: 'or' } } }] }));
  });
  const load = async go => { await go(); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 }); await p.waitForTimeout(900); };
  await load(() => p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port'));
  const won = () => ev(() => __ctx.career.profile.cards.won);

  const d = await ev(async () => { const { CARDS, botCard } = await import('/src/career/cards.js'), { ART } = await import('/src/hud/cards/index.js'), n = {};
    for (const s of ['easy', 'normal', 'veteran']) { n[s] = [0, 0, 0, 0]; for (let i = 0; i < 2000; i++) n[s][CARDS.find(c => c.id === botCard('Bot ' + i, s)).rare]++; }
    return { a: CARDS.map(c => c.id).sort().join(), b: Object.keys(ART).sort().join(), n, same: botCard('Karim', 'easy') === botCard('Karim', 'easy'), xml: CARDS.filter(c => new DOMParser().parseFromString(ART[c.id]().replace(/^/, '<g>') + '</g>', 'text/xml').querySelector('parsererror') || /NaN|undefined/.test(ART[c.id]())).map(c => c.id) }; });
  ok('every card has a drawing, every drawing a card', d.a === d.b); ok('drawings are well formed', !d.xml.length, d.xml);
  ok('bots: rarer cards for better ones, always the same for a name', d.same && d.n.easy[2] + d.n.easy[3] === 0 && d.n.veteran[3] > 300 && d.n.normal[3] < 60 && d.n.normal[1] > 700, d.n);
  let w = await won(); ok('what was done before counts', ['recrue', 'casque', 'faucheuse', 'fantome', 'manchots', 'hamster', 'toilettes'].every(k => w.includes(k)) && !['patate', 'pizza', 'nova', 'boomerang'].some(k => w.includes(k)), w);
  ok('without announcement', !(await p.locator('.nv-earn.on').count())); ok('a card not won is not worn', await ev(() => __ctx.career.card) === 'recrue');

  await p.click('.nv-chip'); await p.click('[data-view=cards]'); ok('page: all of them', await p.locator('.nv-cards button').count() === d.a.split(',').length); await shot('1_page');
  await p.click('[data-card=nova]', { force: true }); ok('locked: cannot be chosen', await ev(() => __ctx.career.card) === 'recrue');
  await p.click('[data-card=faucheuse]'); ok('chosen', await ev(() => __ctx.career.card) === 'faucheuse' && await p.locator('.nv-cards .on').getAttribute('data-card') === 'faucheuse');
  await p.locator('.nv-career').evaluate(e => { e.scrollTop = 900; }); await shot('2_page_bas');
  await load(() => p.reload()); ok('saved', await ev(() => __ctx.career.card) === 'faucheuse');

  await require('./enter.cjs').enter(p, 'tdm'); await p.waitForFunction(() => __ctx.game.phase === 'freeze'); await ev(() => { __ctx.game.phaseTimeLeft = 0.01; }); await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 });
  await ev(() => { __ctx.bots.update = () => {}; window.__got = []; __ctx.events.on('career:card', e => __got.push(e.card.id)); for (const a of __ctx.actors) a.protectedUntil = 0; });
  const kill = (weapon, prep) => ev(([weapon, prep]) => { const c = __ctx, P = c.player, v = c.actors.find(a => !a.isPlayer && a.team !== P.team && a.alive); v.protectedUntil = 0; if (prep) P.onGround = false; c.combat.applyDamage(v, 9999, P, { weapon }); }, [weapon, prep]);
  await kill('frag'); const said = await p.waitForFunction(() => /Patate chaude/.test(document.querySelector('.nv-earn.on')?.textContent), null, { timeout: 20000 }).then(() => true, () => false); ok('10th grenade kill: the card, announced', said && (await ev(() => __got.join())) === 'patate'); await p.waitForTimeout(400); await shot('3_annonce');
  const f0 = await ev(() => ({ ...__ctx.career.profile.feats })); await kill('rifle', true); ok('kill while jumping', await ev(() => __ctx.career.profile.feats.jump) === (f0.jump || 0) + 1);
  // feats of the longer challenges: each one alone, on the same enemy brought back
  const F = await ev(() => { const c = __ctx, P = c.player, W = c.weapon, v = c.actors.find(a => !a.isPlayer && a.team !== P.team), f = () => ({ ...c.career.profile.feats }), out = {}, keep = { h: P.height, hp: P.health, mag: W.mag, g: P.onGround, at: v.position.clone() };
    const run = (name, prep, weapon = 'frag', n = 1, gap = 10) => { const b = f(); for (let i = 0; i < n; i++) { c.time += i ? gap : 10; v.alive = true; v.health = 100; v.protectedUntil = 0; v.position.copy(P.position); v.position.x += 5; P.onGround = true; P.height = P.standHeight; P.health = 100; W.mag = 9; prep?.(); c.combat.applyDamage(v, 9999, P, { weapon }); } const e = f(); out[name] = Object.keys(e).filter(k => e[k] !== b[k]).map(k => k + (e[k] - (b[k] || 0))).sort().join(); };
    const gun = W.def.id;
    run('plain', null, gun); run('crouch', () => { P.height = P.crouchHeight; }); run('low', () => { P.health = 20; }); run('last', () => { W.mag = 0; }, gun); run('lastNade', () => { W.mag = 0; });
    run('far', () => { v.position.x += 70; }, gun); run('farStrike', () => { v.position.x += 70; }, 'strike'); run('chain5', null, gun, 5, 3); run('slow5', null, gun, 5, 5);
    const E = (n, d) => { const b = f(); c.events.emit(n, d); const e = f(); return Object.keys(e).filter(k => e[k] !== b[k]).join(); }, o = c.actors.find(a => a !== P);
    out.ev = [E('bomb:defused', { actor: P }), E('bomb:defused', { actor: o }), E('flag:captured', { actor: P, team: P.team, weScored: true, caps: { us: 1, them: 0 } }), E('flag:returned', { actor: P, team: P.team }), E('relay:destroyed', { by: P, team: v.team, relay: { position: v.position } }), E('target:down', { kind: 'rcxd', attacker: P, owner: v, pos: v.position }), E('target:down', { kind: 'rcxd', attacker: P, owner: P, pos: v.position })].join('|');
    P.height = keep.h; P.health = keep.hp; W.mag = keep.mag; P.onGround = keep.g; v.position.copy(keep.at); return out; });
  ok('new feats: each one counts what it says, and nothing else', JSON.stringify(F) === JSON.stringify({ plain: '', crouch: 'crouch1', low: 'low1', last: 'last1', lastNade: '', far: 'far1', farStrike: '', chain5: 'penta1,triple1', slow5: '', ev: 'defuse||flag||relay|rcxd|' }), F); ok('five kills in a row: the fireworks', (await won()).includes('artifice'));
  const wear = await ev(async () => { const c = __ctx, P = c.player, k = c.actors.find(a => a.team !== P.team && a.alive); k.card = 'cervelle'; window.__killer = k; P.protectedUntil = 0; c.combat.applyDamage(P, 9999, k, { weapon: 'rifle', fromPos: k.position }); return (await import('/src/career/cards.js')).cardFor(c, k); });
  const seen = await p.waitForSelector('.nv-kc.on .cd svg', { timeout: 45000 }).then(() => true, () => false); ok('killcam: card of the killer', wear === 'cervelle' && seen && await ev(async () => document.querySelector('.nv-kc .cd').innerHTML === Object.assign(document.createElement('div'), { innerHTML: (await import('/src/hud/cards/index.js')).cardArt('cervelle') }).innerHTML)); await p.waitForTimeout(700); await shot('4_killcam');
  await p.waitForFunction(() => { if (__ctx.player.tdm) __ctx.player.tdm.respawnAt = 0; return __ctx.player.alive; }, null, { timeout: 40000 });
  await ev(() => { const c = __ctx, P = c.player; __killer.alive || (__killer.alive = true, __killer.health = 100); __killer.protectedUntil = 0; c.combat.applyDamage(__killer, 9999, P, { weapon: 'rifle' }); }); ok('revenge counted once', await ev(() => __ctx.career.profile.feats.revenge) === 1);
  await ev(() => { __ctx.player.protectedUntil = 0; __ctx.combat.applyDamage(__ctx.player, 9999, __ctx.player, { weapon: 'frag' }); }); ok('killed by himself: the card', (await won()).includes('boomerang'));
  await ev(() => __ctx.events.emit('nuke:blast', { actor: __ctx.actors.find(a => !a.isPlayer) })); ok('nuke of a bot: nothing', !(await won()).includes('nuke'));
  await ev(() => __ctx.events.emit('match:end', { weWon: true, score: { us: 3000, them: 100 } })); ok('win on a map: one of the four', await ev(() => { const k = __ctx.career.cards().find(c => c.id === 'touriste'); return k.n === 1 && k.need === 4 && !k.won; })); await ev(() => __ctx.input.exitLock()); await p.waitForTimeout(600); await ev(() => __ctx.hud.showMenu('end')); await p.waitForTimeout(800); ok('end screen lists the cards, the rarest first', /Bouquet final/.test(await p.textContent('.nv-xpwon')), await p.textContent('.nv-xpwon')); await shot('5_fin');
  // a real nuke, from the launch to the blast
  { const H = require('./enter.cjs'); await H.back(p); await H.vote(p); await H.started(p); } await p.waitForFunction(() => __ctx.game.phase === 'freeze'); await ev(() => { __ctx.game.phaseTimeLeft = 0.01; }); await p.waitForFunction(() => __ctx.game.phase === 'live', null, { timeout: 60000 });
  await ev(() => { __ctx.world.render = () => {}; __ctx.streaks.ready = () => true; __ctx.streaks.spend = () => {}; __ctx.nuke.launch(); }); ok('nuke launched: not yet', !(await won()).includes('nuke')); await p.waitForFunction(() => __ctx.career.profile.cards.won.includes('nuke'), null, { timeout: 90000 }).then(() => ok('nuke exploded: its card', true), async () => ok('nuke exploded: its card', false, await ev(() => ({ paused: __ctx.paused, phase: __ctx.game.phase, left: __ctx.nuke.timeLeft, active: __ctx.nuke.active, since: __ctx.nuke.since, feats: __ctx.career.profile.feats, time: __ctx.time })))); ok('saved at once', await ev(() => JSON.parse(localStorage.getItem('nova.profiles')).list[0].cards.won.includes('nuke')));
  w = await won(); ok('each card once, saved', new Set(w).size === w.length && await ev(() => JSON.parse(localStorage.getItem('nova.profiles')).list[0].cards.won.includes('boomerang')));
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
