// Multiplayer lobby test: node scripts/menu/lobbytest.cjs <part> [outdir]   parts: vote | teams | match | map | modes | pad | phone | logic   (vite dev server on :5199, or GAME_URL=…)
const { chromium } = require('playwright'), { at, open, vote, skip, choose, started, go, quit, back, reload, ready } = require('./enter.cjs');
(async () => {
  const [part = 'vote', out = '/tmp/lobby'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true }); let bad = 0;
  const ok = (name, v, more = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v ? '' : more); };
  if (part === 'logic') { // no browser: many lobbies, their teams, their names
    const { createLobby, VOTE } = await import('../../src/multiplayer/lobby.js'), { PSEUDONYMS } = await import('../../src/multiplayer/pseudonyms.js');
    const seats = n => Array.from({ length: n }, (_, i) => 'S' + i), crew = (n, us, lv, draw) => seats(n).map((seat, i) => ({ seat, side: i < us ? 'us' : 'them', lv, draw }));
    const make = lineup => createLobby({ mode: 'tdm', lineup: () => lineup, maps: () => ['a', 'b'], me: () => 'Requiem' }), run = L => { for (let i = 0; i < 1000 && L.phase !== 'ready'; i++) L.tick(0.1); };
    ok('names: 16 characters, once each', Object.values(PSEUDONYMS).every(l => new Set(l).size === l.length && l.every(n => n.length <= 16)));
    const L = make(crew(19, 9, 'normal', true)); for (let i = 0; i < 600; i++) L.tick(0.1); ok('full, and nothing starts without a vote', L.missing === 0 && L.phase === 'vote' && L.left === VOTE && L.map === null);
    L.vote('b'); for (let i = 0; i < VOTE * 10 - 5; i++) L.tick(0.1); ok('clock running', L.phase === 'vote'); L.vote('a'); run(L); ok('the map of the last choice', L.map === 'a');
    const us = () => L.roster().us.map(b => b.seat).join(), first = us(), all = new Set([first]); ok('9 with the player, 10 against', L.roster().us.length === 9 && L.roster().them.length === 10 && us() === first);
    for (let i = 0; i < 20; i++) { L.again(); L.vote('a'); run(L); all.add(us()); } ok('drawn again at every match', all.size > 18);
    const S = createLobby({ mode: 'tdm', lineup: () => crew(19, 9, 'normal', true), maps: () => ['a'], me: () => 'x' }); S.load(JSON.parse(JSON.stringify(L.save()))); ok('teams and names kept over a reload', JSON.stringify(S.roster()) === JSON.stringify(L.roster()));
    const F = make(crew(10, 4, 'rand', false)); F.vote('a'); run(F); ok('teams of the player kept as they are', F.roster().us.map(b => b.seat).join() === 'S0,S1,S2,S3' && Object.values(F.levels()).every(l => PSEUDONYMS[l]));
    const B = make(crew(79, 39, 'veteran', true)); B.vote('a'); run(B); const names = [...B.roster().us, ...B.roster().them].map(b => b.name); ok('79 bots, 79 names, not the one of the player', new Set(names).size === 79 && !names.includes('Requiem') && B.players().every(b => b.level >= 35 && b.level <= 50));
    console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
  }
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage(part === 'phone' ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 780 } });
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', (e.stack || e.message).slice(0, 400)); });
  const ev = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: `${out}/${part}_${n}.png`, timeout: 60000 }), phase = () => ev(() => document.querySelector('.nv-lobby').dataset.phase), hud = () => ev(() => JSON.parse(localStorage.getItem('nova.hud')));
  const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 10000 }).then(() => true, () => false);
  const pause = async () => { await p.waitForTimeout(500); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); }; // Chrome refuses a new lock for a moment
  const launch = () => reload(p, () => skip(p).catch(() => {})).then(() => started(p)); // the countdown, in one go, then the map: the match starts by itself
  const over = () => ev(() => { const g = __ctx.game; g.lastResult = { weWon: true }; g.phase = 'over'; __ctx.events.emit('match:end', { weWon: true, score: { us: 3000, them: 100 } }); __ctx.input.exitLock(); });
  // who plays, as the game sees it / as the lobby shows it
  const inGame = () => ev(() => { const t = __ctx.player.team, of = ok => __ctx.bots.list.filter(ok).map(b => b.name).sort().join(); return [of(b => b.team === t), of(b => b.team !== t)].join('|'); });
  const onScreen = () => ev(() => [...document.querySelectorAll('.nv-lobby .col')].map(c => [...c.querySelectorAll('.pl:not(.me) b')].map(b => b.textContent).sort().join()).join('|'));
  await p.addInitScript(() => { if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ v: 2, quality: 'low', rscale: 50, allies: 4, enemies: 5, mode: 'tdm' })); if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur', xp: 120000, weapons: { rifle: { kills: 62, hs: 3 } } }] })); });
  await p.addInitScript(() => { window.__btn = -1; navigator.getGamepads = () => (window.__usePad ? [{ index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__btn, value: +(i === window.__btn) })) }] : []); });
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/'); p.quiet = true; await ready(p);

  if (part === 'vote') {
    await p.click('.nv-home [data-page=multi]'); await p.click('.nv-page.on [data-page=play]'); await p.click('.nv-page.on [data-page=team]'); await p.click('.nv-page.on [data-mode=tdm]'); ok('path to the lobby', await at(p) === 'lobby');
    ok('every map of the mode can be voted', await ev(() => document.querySelectorAll('.maps button:not(:disabled)').length === document.querySelectorAll('.maps button').length && document.querySelectorAll('.maps button').length > 3));
    await p.waitForFunction(() => !document.querySelector('.pl.wait'), null, { timeout: 15000 }); await p.waitForTimeout(1500); ok('full, and it waits for the vote', await phase() === 'vote' && !/\d/.test(await p.textContent('.vt')) && await ev(() => document.querySelectorAll('.pl').length === 10));
    ok('level and pseudonym only', await ev(() => [...document.querySelectorAll('.pl')].every(r => r.children.length === 2 && r.querySelector('.nv-lvl') && r.querySelector('b').textContent)));
    await p.hover('.pl:nth-child(3)'); ok('details of a bot', await p.isVisible('.pc') && /Niveau \d+/.test(await p.textContent('.pc')) && await p.textContent('.pc em') === 'Normal'); await shot('fiche'); await p.hover('.pl.me'); ok('of the player: no difficulty', !(await p.isVisible('.pc em'))); await p.mouse.move(5, 5); ok('gone with the mouse', !(await p.isVisible('.pc')));
    ok('challenges of the day, and the closest ones', await ev(() => document.querySelectorAll('.todo li').length === 5) && /62/.test(await p.textContent('.todo .more + .more, .todo ul.more')));
    await p.click('.maps [data-map=ville]'); ok('one vote starts the clock', /1?\d$/.test(await p.textContent('.vt')) && await p.textContent('.maps .on small') === 'Votre choix'); await p.click('.maps [data-map=port]'); ok('the vote can change', await ev(() => document.querySelectorAll('.maps .on').length === 1 && document.querySelector('.maps .on').dataset.map === 'port'));
    await p.click('.nv-page.on [data-page=rules]'); const t = await ev(() => __ctx.hud.lobby.room.left); await p.waitForTimeout(1200); ok('the clock waits in the settings', await ev(() => __ctx.hud.lobby.room.left) === t); await p.click('[data-set=preset] [data-v="8"]'); await p.keyboard.press('Escape'); ok('more players: the lobby fills again', await at(p) === 'lobby' && await ev(() => document.querySelectorAll('.pl').length === 16));
    await p.click('.nv-page.on [data-page=rules]'); await p.click('[data-set=preset] [data-v="40"]'); await p.keyboard.press('Escape'); ok('40 against 40: maps too small are shut', await ev(() => document.querySelectorAll('.maps .full').length > 0 && !document.querySelector('[data-map=port]').disabled)); await p.waitForTimeout(700); await shot('40');
    await p.waitForFunction(() => __ctx.hud.lobby.room.missing === 0, null, { timeout: 15000 }); // everybody is there
    { const who = await onScreen(), mine = await ev(() => __ctx.hud.lobby.room.mine); await p.click('.nv-page.on [data-page=rules]'); await p.waitForTimeout(500); await shot('parametres'); await p.click('.nv-rules [data-to=keys]'); ok('Paramètres > Commandes: the keys', await at(p) === 'opts' && await p.isVisible('.nv-binds')); await p.waitForTimeout(500); await shot('commandes');
      await p.click('.nv-binds button >> nth=0'); await p.keyboard.press('KeyO'); const key = await p.textContent('.nv-binds button >> nth=0'); await p.click('.nv-tabs [data-tab=snd]'); await p.click('.nv-topback'); ok('Retour: the settings of the lobby', await at(p) === 'rules'); await p.keyboard.press('Escape');
      ok('back in the lobby: key changed, same players, same vote', /O/.test(key) && await at(p) === 'lobby' && await onScreen() === who && await ev(() => __ctx.hud.lobby.room.mine) === mine && mine === 'port', JSON.stringify([key, await at(p), mine, await ev(() => __ctx.hud.lobby.room.mine), who.length, (await onScreen()).length])); }
    await p.click('.nv-lobby .nv-bk'); ok('« Quitter » goes back to the modes', await at(p) === 'play' && await ev(() => !__ctx.hud.lobby.open));
  }
  if (part === 'teams') {
    await open(p, 'tdm'); await skip(p); ok('nothing without a vote', await phase() === 'vote'); await choose(p, 'port'); await p.waitForTimeout(1200); await shot('tirage');
    ok('two teams on screen', (await onScreen()).split('|').map(t => t.split(',').length).join() === '4,5', await onScreen());
    await p.click('.nv-page.on [data-page=rules]'); await p.click('[data-set=skill] [data-v=veteran]'); ok('all the bots at the level chosen', await ev(() => Object.values(__ctx.hud.lobby.room.levels()).every(l => l === 'veteran')));
    await p.click('[data-set=skill] [data-v=adv]'); await p.waitForTimeout(500); await shot('avance'); const names = s => ev(s => [...document.querySelectorAll(`.nv-bteam.${s} .ls b span`)].map(e => e.textContent).sort().join(), s), hero = await ev(() => document.querySelector('.nv-bteam.them .ls .nv-bot').dataset.name);
    await p.click(`.nv-bot[data-name="${hero}"] .mv`); await p.click('.nv-bteam.us .ls .nv-bot:nth-child(1) [data-lv=easy]'); const us = await names('us'), them = await names('them'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
    ok('teams made in « Avancé »: the ones shown', await at(p) === 'lobby' && await onScreen() === `${us}|${them}`, await onScreen() + ' / ' + us + '|' + them); ok('shown as a draw', /équipes (se forment|sont formées)/.test(await p.textContent('.who .st')));
    await launch(); ok('match started with them', await locked(true) && await inGame() === `${us}|${them}`);
  }
  if (part === 'match') { // start, pause, end, back to the lobby and its ranking, second match, quit. No map in the menus
    await open(p, 'dom'); ok('no map in the menus', await ev(() => !__ctx.world && !__ctx.game)); await vote(p, 'port'); await started(p); ok('match started', await locked(true) && await ev(() => __ctx.game.started && __ctx.game.mode === 'dom' && !document.querySelector('.nv-menu.on')));
    await pause(); ok('pause: no restart in a lobby', await p.isVisible('.nv-pause') && !(await p.isVisible('.nv-pause [data-act=restart]')) && /Quitter la partie/.test(await p.innerText('.nv-pause'))); await shot('pause'); await p.click('.nv-pause [data-act=resume]'); ok('back to the game', await locked(true));
    const all = s => s.split(/[|,]/).filter(Boolean).sort().join(), first = await inGame(), best = await ev(() => { __ctx.actors.forEach((a, i) => { Object.assign(a.stats, { kills: i, deaths: 1, score: 100 * i }); }); return __ctx.actors.at(-1).name; });
    await over(); await locked(false); await p.waitForSelector('.nv-end', { state: 'visible', timeout: 20000 }); await shot('fin'); await back(p); ok('back to the lobby, the vote is open, the map is gone', await at(p) === 'lobby' && await phase() === 'vote' && await ev(() => __ctx.hud.lobby.room.mine === null && !__ctx.world));
    ok('same players, ranked', all(await onScreen()) === all(first) && await p.textContent('.pl:first-child b') === best && await p.textContent('.pl:first-child .sc') === '900' && await p.textContent('.pl.me .pn') === '10' && /Port-Cassis, victoire/.test(await p.textContent('.last'))); await shot('classement');
    await choose(p, 'port'); await p.waitForTimeout(300); ok('ranking kept in the teams', await ev(() => document.querySelectorAll('.pl .sc').length === 10)); await p.waitForTimeout(2500); await shot('equipes'); await launch(); ok('second match, other teams', await locked(true) && await inGame() !== first && all(await inGame()) === all(first));
    await pause(); await p.click('.nv-pause [data-act=modes]:visible'); ok('leaving asks to confirm', await p.isVisible('.nv-pause .sure')); await p.click('.nv-pause [data-act=resume]'); await locked(true); await pause(); await quit(p); ok('home, nothing going on', await at(p) === 'home' && await ev(() => !__ctx.world && !__ctx.hud.lobby.open)); await shot('accueil');
    await open(p, 'ffa'); ok('new lobby: no ranking', !(await p.isVisible('.last')) && await ev(() => !document.querySelector('.pl .sc')));
    await p.evaluate(() => { document.querySelector('.nv-lobby .lk-rules').click(); }); await p.click('[data-set=watch] [data-v="1"]'); await p.keyboard.press('Escape'); await choose(p, 'port'); ok('watching: the player is not on the list', !(await p.isVisible('.pl.me')) && /Vous regardez/.test(await p.textContent('.who .st'))); await launch(); ok('watching the bots', await ev(() => __ctx.spectator.on && __ctx.game.started && __ctx.game.mode === 'ffa'));
  }
  if (part === 'map') { // the map comes with the match: the lobby is found again as it was. Then Zombies, whose map comes with « Jouer »
    await open(p, 'tdm'); await choose(p, 'ruines'); const said = () => p.textContent('.nv-lobby .vt'); ok('countdown: the map is settled, the teams form', /Carte validée, début dans[78]/.test(await said()) && /se forment/.test(await p.textContent('.who .st')), await said());
    const R = await ev(() => { const r = __ctx.hud.lobby.room.roster(); return [r.us, r.them].map(l => l.map(b => b.name).sort().join()).join('|'); }); ok('the teams drawn', await onScreen() === R, R + ' / ' + await onScreen()); ok('nothing to press', !(await p.isVisible('.nv-lobby .nv-play')));
    const gone = p.waitForNavigation({ waitUntil: 'commit', timeout: 40000 }); await p.waitForFunction(() => /sont formées/.test(document.querySelector('.who .st').textContent), null, { timeout: 15000 }); await shot('formees'); await p.waitForFunction(() => /Chargement/.test(document.querySelector('.nv-lobby .vt').textContent), null, { timeout: 20000 }); ok('then the map loads', true); await gone; await ready(p); await started(p);
    ok('loaded: in the match, with them, no menu, no click', await ev(() => __ctx.world.map) === 'ruines' && await ev(() => __ctx.game.started && !__ctx.paused && !document.querySelector('.nv-menu.on')) && await inGame() === R, await inGame());
    const t = await ev(() => __ctx.time); await p.waitForTimeout(1500); ok('it runs, a line asks for the mouse', await ev(() => __ctx.time) > t && await p.isVisible('.nv-grab') && await ev(() => __ctx.input.handsFree && !__ctx.input.mouseLocked)); await shot('partie');
    await p.keyboard.down('KeyW'); ok('the first key takes the mouse', await p.waitForFunction(() => __ctx.input.mouseLocked && !__ctx.input.handsFree, null, { timeout: 10000 }).then(() => true, () => false) && !(await p.isVisible('.nv-grab')) && await ev(() => __ctx.input.forward > 0)); await p.keyboard.up('KeyW'); await pause(); ok('then the pause as ever', await p.isVisible('.nv-pause')); await quit(p);
    await p.click('.nv-home [data-mode=zombie]'); ok('Zombies: its settings', await at(p) === 'rules' && await p.textContent('.nv-zplay .nv-play') === 'Jouer'); await shot('zombies');
    await reload(p, () => p.click('.nv-zplay .nv-play')); await started(p); ok('Zombies: started once loaded', await ev(() => __ctx.world.map === 'port' && __ctx.game.started && __ctx.game.mode === 'zombie' && !__ctx.paused && !document.querySelector('.nv-menu.on')));
    await p.keyboard.press('Escape'); ok('Escape before any click: pause', await locked(false) && await p.waitForSelector('.nv-pause', { state: 'visible', timeout: 10000 }).then(() => true, () => false)); ok('restart is there', await p.isVisible('.nv-pause [data-act=restart]')); await quit(p); ok('home, the map is gone', await at(p) === 'home' && await ev(() => !__ctx.world));
  }
  if (part === 'modes') { // every mode starts from its lobby with the players shown
    for (const m of ['tdm', 'dom', 'sd', 'ctf', 'esc', 'ffa', 'gun', 'inf']) {
      await open(p, m); await choose(p, 'port'); const shown = await onScreen(), solo = !shown.includes('|'); await launch(); const on = await locked(true), who = (await inGame()).split('|');
      ok(`${m}: ${shown.split(/[,|]/).length} bots`, on && await p.evaluate(m => __ctx.game.started && __ctx.game.mode === m, m) && (solo ? who.join().split(',').filter(Boolean).sort().join() === shown : who.join('|') === shown), shown + ' / ' + who.join('|')); await pause(); await quit(p);
    }
  }
  if (part === 'pad') {
    const plug = () => ev(() => { window.__usePad = true; dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: navigator.getGamepads()[0] })); }); await plug();
    const press = async i => { await ev(i => { window.__btn = i; }, i); await p.waitForTimeout(220); await ev(() => { window.__btn = -1; }); await p.waitForTimeout(220); }, focus = () => ev(() => { const f = document.querySelector('.nv-pf'); return f ? f.dataset.map || f.dataset.mode || f.dataset.page || f.className : null; });
    const [A, B, UP, DOWN, LEFT, RIGHT] = [0, 1, 12, 13, 14, 15];
    await press(DOWN); ok('focus on the first page', await focus() === 'multi', await focus()); await press(A); await press(B); ok('B goes back', await at(p) === 'home'); await press(A); ok('A goes down', await at(p) === 'multi');
    for (let i = 0; i < 6 && await focus() !== 'play'; i++) await press(DOWN); await press(A); ok('page Jouer', await at(p) === 'play'); await press(A); ok('page Équipe', await at(p) === 'team', await at(p)); await press(A); ok('lobby', await at(p) === 'lobby'); await p.waitForTimeout(3000);
    ok('focus on a map', !!await ev(() => document.querySelector('.maps .nv-pf')), await focus()); await press(RIGHT); ok('to the players: details shown', await p.isVisible('.pc'), await focus()); await press(DOWN); ok('next player', await p.isVisible('.pc')); await shot('fiche'); await press(LEFT); ok('back to the choices', !(await p.isVisible('.pc')), await focus());
    for (let i = 0; i < 8 && !await ev(() => !!document.querySelector('.maps .nv-pf')); i++) await press(DOWN); for (let i = 0; i < 5 && await focus() !== 'port'; i++) await press(UP); await press(A); ok('vote', await ev(() => __ctx.hud.lobby.room.mine) === 'port', await focus()); await reload(p, () => skip(p).catch(() => {})); await started(p); ok('match started, still with the pad: no mouse asked for', await ev(() => __ctx.input.padLocked && !__ctx.paused) && !(await p.isVisible('.nv-grab')));
  }
  if (part === 'phone') {
    const fits = () => ev(() => { const s = document.querySelector('.nv-page.on'); return s.scrollWidth <= s.clientWidth + 1; });
    for (const g of ['multi', 'play', 'team']) { await go(p, g); await p.waitForTimeout(400); ok(g + ' fits', await fits()); await shot(g); }
    await p.tap('.nv-page.on [data-mode=tdm]'); await p.waitForFunction(() => !document.querySelector('.pl.wait'), null, { timeout: 15000 }); ok('lobby fits', await fits()); await shot('lobby'); await p.tap('.pl:nth-child(2)'); ok('details at a tap', await p.isVisible('.pc')); await shot('fiche');
    const hold = () => ev(() => { __ctx.hud.lobby.room.left = 5; }); await choose(p, 'port'); ok('teams', await phase() === 'chosen'); await p.waitForTimeout(1200); await shot('equipes');
    for (const [w, h, n] of [[390, 780, 'portrait'], [1024, 768, 'tablette'], [1920, 1080, 'grand']]) { await hold(); await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); ok(n + ' fits', await fits()); await shot(n); }
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 700)); process.exit(1); });
