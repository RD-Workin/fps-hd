// Menu test: node scripts/menu/menutest.cjs <part> [outdir]   parts: mouse | wheel | flow | ffa | ffalost | tdm | tdmlost | bots | zombies   (vite dev server on :5199, or GAME_URL=…)
// Drives the real page with the mouse and the keyboard, checks what the game received. The lobby itself, the maps and the gamepad: lobbytest.cjs. Exit code 1 on failure.
const { chromium } = require('playwright');
const H = require('./enter.cjs');
(async () => {
  const [part = 'mouse', out = '/tmp/menu'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 780 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name); };
  const ev = f => p.evaluate(f), hud = () => ev(() => JSON.parse(localStorage.getItem('nova.hud') || '{}'));
  const shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 });
  await p.addInitScript(() => { if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ v: 2, quality: 'low', rscale: 50, allies: 4, enemies: 5 })); });
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur', xp: 1e6 }] })); }); // every weapon unlocked; otherwise the menu asks who is playing
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port'); p.quiet = true; await H.ready(p); // the menus are DOM: no software rendering while testing them
  // the best action of the match is replayed before the end screen (hud/killcam.js): Space skips it
  const ending = async () => { const seen = await p.waitForFunction(() => __ctx.hud.killcam.state?.final && __ctx.hud.killcam.state.clock > 0.6, null, { timeout: 40000 }).then(() => true, () => false); ok('best action replayed', seen); await p.keyboard.down('Space'); await p.waitForTimeout(400); await p.keyboard.up('Space'); };

  const at = () => H.at(p), home = () => H.home(p), page = id => H.page(p, id);
  // lobby of a mode / its « Paramètres » / the match, on the map that is loaded
  const mode = m => H.open(p, m), play = () => H.vote(p).then(() => H.started(p)), lobbyBack = async () => { for (let i = 0; i < 4 && await at() !== 'lobby'; i++) await p.keyboard.press('Escape'); };
  const rules = async (tab = 'game') => { await lobbyBack(); await p.click('.nv-lobby .lk-rules'); await p.click(`[data-rules=${tab}]`); };
  const quit = () => H.quit(p);

  if (part === 'bots') { // Paramètres > Niveau des bots > Avancé: level and side of each bot, the quick setting still there. Bots are found by their seat
    const lv = n => p.evaluate(n => { const b = __ctx.bots.list.find(b => b.seat === n), S = __ctx.bots.skills; return b && [Object.keys(S).find(k => S[k] === __ctx.bots.skillOf(b)), b.team === __ctx.player.team ? 'us' : 'them'].join(); }, n);
    const bot = n => `.nv-bot[data-name="${n}"]`, sizes = () => ev(() => { const l = __ctx.hud.lobby.room.roster(); return [l.us.length, l.them.length].join(); }), adv = async () => { await rules(); await p.click('[data-set=skill] [data-v=adv]'); };
    const start = async () => { await lobbyBack(); await play(); await p.waitForFunction(() => __ctx.game.started && __ctx.game.phase !== 'over' && !__ctx.paused, null, { timeout: 20000 }); }, menuOut = async () => { await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await p.waitForSelector('.nv-acts [data-act=modes]:visible'); await p.waitForTimeout(1300); };
    const again = async m => { await menuOut(); await quit(); await mode(m); }, settled = async n => { await p.waitForTimeout(700); await shot(n); }; // the page slides in
    await mode('tdm'); await rules(); await p.click('[data-set=skill] [data-v=veteran]'); ok('quick setting: every bot veteran', await ev(() => Object.values(__ctx.hud.lobby.room.levels()).every(l => l === 'veteran')));
    await p.click('[data-set=skill] [data-v=adv]'); ok('Avancé opens the page', await at() === 'bots'); ok('starts from the quick setting', await p.isVisible(bot('Spectre') + ' .on[data-lv=veteran]') && await p.isVisible(bot('Faucon') + ' .on[data-lv=veteran]'));
    await p.click(bot('Spectre') + ' [data-lv=easy]'); await p.click(bot('Cobra') + ' [data-lv=normal]'); await p.click(bot('Orage') + ' [data-lv=rand]');
    await p.click(bot('Vipère') + ' .mv'); ok('moved: 4 against 6', await sizes() === '3,6' && await p.isVisible('.them ' + bot('Vipère'))); await shot('bots');
    await start(); ok('in the match', await lv('Spectre') === 'easy,them' && await lv('Faucon') === 'veteran,us' && await lv('Cobra') === 'normal,them' && await lv('Lynx') === 'veteran,them' && await lv('Vipère') === 'veteran,them' && await ev(() => __ctx.bots.list.length === 9));
    ok('Au hasard: drawn for good', /^(easy|normal|veteran),them$/.test(await lv('Orage'))); const kept = await lv('Orage'); await ev(() => __ctx.events.emit('round:start', { round: 2 })); ok('kept from round to round', await lv('Orage') === kept);
    await menuOut(); await p.click('.nv-acts [data-page=rules]'); await p.click('[data-set=skill] [data-v=adv]'); ok('pause: levels only', await at() === 'bots' && !(await p.isVisible('.nv-bots .mv')) && !(await p.isVisible('.nv-bots [data-add]'))); await p.click(bot('Lynx') + ' [data-lv=easy]'); ok('applied at once', await lv('Lynx') === 'easy,them'); await settled('bots-pause');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await quit(); await mode('tdm');
    await adv(); await p.click(bot('Vipère') + ' .mv'); await p.click(bot('Loup') + ' .mv'); await p.click(bot('Cobra') + ' .mv'); ok('sent back, others moved', await sizes() === '4,5'); await start(); ok('same sizes, new teams at the next match', await lv('Vipère') === 'veteran,us' && await lv('Loup') === 'veteran,them' && await lv('Cobra') === 'normal,us');
    await again('tdm'); ok('summed up in the lobby', /un par un/.test(await p.textContent('.nv-lobby .lk-rules')));
    await adv(); await p.click('.them [data-add="1"]'); ok('one more enemy', await sizes() === '4,6'); await p.click('.them [data-all] [data-lv=rand]'); ok('whole team at once', await ev(() => [...document.querySelectorAll('.them .ls .nv-bot')].every(r => r.querySelector('.on').dataset.lv === 'rand')));
    await rules(); await p.click('[data-set=preset] [data-v="40"]'); await adv(); await p.click(bot('Corbeau') + ' .mv'); ok('full team: somebody comes back', await sizes() === '39,40' && await ev(() => document.querySelectorAll('.us .ls .nv-bot').length === 39 && document.querySelectorAll('.them .ls .nv-bot').length === 40 && new Set([...document.querySelectorAll('.ls .nv-bot')].map(b => b.dataset.name)).size === 79)); await rules(); await p.click('[data-set=preset] [data-v="5"]');
    await adv(); await p.click('.nv-breset'); await p.click(bot('Faucon') + ' .mv'); ok('moved', await sizes() === '3,6'); await p.click('.nv-breset'); ok('reset gives teams and sizes back', await sizes() === '4,5' && await p.isVisible('.us ' + bot('Faucon')) && !(await p.isVisible('.us ' + bot('Cobra'))));
    await mode('ffa'); await adv(); ok('ffa: one list, no sides', await p.isVisible('.nv-bteam.all') && !(await p.isVisible('.nv-bots .mv'))); await p.click(bot('Faucon') + ' [data-lv=easy]'); await settled('bots-ffa'); await start(); ok('ffa: the bots of the list play', await lv('Faucon') === 'easy,them' && await lv('Vipère') === 'veteran,them');
    await again('inf'); await adv(); await p.click(bot('Vipère') + ' [data-lv=easy]'); await start(); ok('inf', await lv('Vipère') === 'easy,us');
    await again('esc'); await adv(); const e = await sizes(); await p.click(bot('Faucon') + ' .mv'); ok('esc: exchanged, equal teams', await sizes() === e && await p.isVisible('.them ' + bot('Faucon'))); await settled('bots-esc'); await start(); ok('esc: in the match', (await lv('Faucon')).endsWith('them'));
    await again('tdm'); await rules(); await p.click('[data-set=skill] [data-v=easy]'); await p.waitForTimeout(100); const quick = (await hud()).bots.on === false; await lobbyBack(); ok('back to the quick setting in one click', quick && /recrue/.test(await p.textContent('.nv-lobby .lk-rules')));
    await adv(); for (const [w, h, n] of [[1100, 508, 'phone'], [800, 900, 'narrow'], [1920, 1080, 'large']]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); ok(`${n}: nothing sticks out`, await ev(() => { const s = document.querySelector('.nv-bots'); return s.scrollWidth <= s.clientWidth + 1 && [...s.querySelectorAll('.nv-bot b')].every(b => b.scrollWidth <= b.clientWidth + 1); })); await shot('bots-' + n); }
  }
  if (part === 'mouse') {
    await p.waitForTimeout(1000); await shot('accueil');
for (const m of ['tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'sd']) { await mode(m); ok(`mode ${m}`, await p.evaluate(m => __ctx.game.mode === m && document.querySelector('.nv-lobby h1').textContent.length > 3, m)); }
    await home(); await p.click('.nv-home [data-mode=zombie]'); ok('zombies', await at() === 'rules' && await ev(() => __ctx.game.mode === 'zombie') && await p.isVisible('.nv-zplay .nv-play')); await shot('zombies');
    ok('every picture is there', await ev(async () => { const all = ['sd', 'tdm', 'dom', 'ctf', 'ffa', 'gun', 'inf'].map(m => `modes/${m}.jpg`).concat(...['modes/ctf', 'modes/zombie'].map(u => [u + '-back.jpg', u + '-front.webp']), ...['port', 'ruines', 'ville', 'archipel'].map(m => ['.jpg', '-back.jpg', '-front.webp'].map(x => `maps/${m}${x}`))); return (await Promise.all(all.map(u => fetch('assets/ui/' + u).then(r => /^image/.test(r.headers.get('content-type')))))).every(Boolean); }));
    await home(); await p.click('.nv-home [data-page=multi]'); await shot('multijoueur'); await p.click('.nv-page.on [data-page=play]'); await shot('jouer'); await p.click('.nv-page.on [data-page=solo]'); await p.hover('.nv-page.on [data-mode=gun]'); ok('picture and rules of the mode under the mouse', /gun\.jpg/.test(await p.getAttribute('.nv-page.on .nv-peek img', 'src')) && /12 armes/.test(await p.textContent('.nv-page.on .nv-peek p'))); await shot('solo'); await p.click('.nv-page.on .nv-bk'); ok('Retour goes up one page', await at() === 'play'); await p.keyboard.press('Escape'); ok('Escape too', await at() === 'multi');
    await mode('sd');
    await rules(); await p.click('[data-set=preset] [data-v="20"]'); ok('20 v 20', await ev(() => __ctx.game.allyCount === 19 && __ctx.game.enemyCount === 20 && __ctx.hud.lobby.room.size === 40)); await p.click('[data-set=preset] [data-v="5"]');
    await p.click('[data-set=skill] [data-v=veteran]'); ok('skill', (await hud()).skill === 'veteran'); await shot('regles'); ok('one group of rules at a time', !(await p.isVisible('[data-set=side]')) && !(await p.isVisible('[data-set=night]')));
    await rules('mood'); await p.click('[data-set=night] [data-v=night]'); ok('night, on the picture too', await ev(() => __ctx.world.night === true && document.querySelector('.nv-menu-bg').classList.contains('night'))); await p.click('[data-set=night] [data-v=day]');
    await p.click('[data-set=weather] [data-v=storm]'); ok('storm, on the picture too', await ev(() => __ctx.world.weather.kind === 'storm' && document.querySelector('.nv-menu-bg').dataset.wx === 'storm')); await shot('ambiance'); await p.click('[data-set=weather] [data-v=clear]');
    await rules('adv'); await p.click('[data-set=side] [data-v=DEF]'); ok('side in the advanced rules', (await hud()).side === 'DEF'); await lobbyBack(); ok('rules summed up in the lobby', /5 contre 5, vétéran/.test(await p.textContent('.nv-lobby .lk-rules')));
    await p.click('.nv-lobby .lk-arms'); await p.click('.nv-cmain'); ok('page of the weapon', await at() === 'gun' && await p.isVisible('.nv-gunpic img')); await shot('arme'); await p.click('.nv-swap'); await p.hover('.nv-cards [data-w=kr7]'); ok('described under the mouse', await p.textContent('.nv-wview h3') === 'KR-7' && await ev(() => __ctx.weapon.loadout.primary !== 'kr7')); await shot('armes');
    await p.click('.nv-cards [data-w=kr7]'); ok('weapon taken, back on its page', await at() === 'gun' && await ev(() => __ctx.weapon.loadout.primary === 'kr7' && document.querySelector('.nv-gunp h2').textContent === 'KR-7'));
    await ev(() => { __ctx.career.profile.weapons.kr7 = { kills: 900, hs: 0 }; __ctx.events.emit('career:weapon', { id: 'kr7', from: 1, level: 12 }); }); await p.click('[data-place=optic]'); await p.click('[data-part=holo]'); ok('attachment', await ev(() => __ctx.weapon.loadout.current.attach.optic === 'holo')); await shot('accessoires');
    await p.keyboard.press('Escape'); ok('back to the classes', await at() === 'arms'); await p.click('.nv-ctabs [data-i="2"]'); ok('third class', await ev(() => __ctx.weapon.loadout.index === 2));
    await p.click('.nv-cslots [data-slot=lethal]'); await p.click('.nv-cards [data-w=claymore]'); await p.click('.nv-cslots [data-slot=tactical]'); await shot('equipement'); await p.click('.nv-cards [data-w=stim]'); await shot('classes');
    await p.fill('.nv-cname input', 'Mamie <b>'); await p.keyboard.press('Enter'); ok('saved, renamed', await ev(() => { const s = JSON.parse(localStorage.getItem('nova.classes')), c = s.list[2]; return s.index === 2 && c.name === 'Mamie <b>' && c.lethal === 'claymore' && c.tactical === 'stim' && document.querySelector('.nv-ctabs [data-i="2"] b').textContent === 'Mamie <b>'; }));
    await p.fill('.nv-cname input', ' '); await p.keyboard.press('Enter'); ok('an empty name gives the default back', await ev(() => __ctx.weapon.loadout.current.name === 'Tireur'));
    await p.keyboard.press('Escape'); ok('Escape goes back, class shown in the lobby', await at() === 'lobby' && /Tireur/.test(await p.textContent('.nv-lobby .lk-arms')));
    await page('opts'); await p.click('[data-tab=keys]'); await p.click('.nv-bind[data-code=KeyG]'); await p.keyboard.press('p'); ok('rebind smoke to P', await ev(() => __ctx.input.binds.keyOf('KeyG') === 'KeyP' && document.querySelector('.nv-bind[data-code=KeyG] kbd').textContent === 'P'));
    await p.click('.nv-bind[data-code=KeyG]'); await p.keyboard.press('Escape'); ok('Escape cancels the capture, stays on the page', await p.isVisible('.nv-binds')); await shot('commandes'); await p.click('.nv-bind-reset'); ok('default keys', await ev(() => __ctx.input.binds.keyOf('KeyG') === 'KeyG'));
    for (const t of ['xh', 'pad', 'snd', 'gfx']) { await p.click(`[data-tab=${t}]`); ok(`settings ${t}`, await p.isVisible(`[data-pane=${t}]`)); }
    await p.click('[data-set=quality] [data-v=medium]'); ok('quality', await ev(() => __ctx.world.quality === 'medium'));
  }
  if (part === 'wheel') { // the click of the wheel is a key like the others: chosen in the settings, then the knife in a match
    const wheel = { button: 'middle' }, kbd = c => p.textContent(`.nv-bind[data-code=${c}] kbd`), bind = async c => { await p.click(`.nv-bind[data-code=${c}]`); await p.mouse.click(700, 400, wheel); }, keyOf = c => p.evaluate(c => __ctx.input.binds.keyOf(c), c);
    await mode('tdm'); await page('opts'); await p.click('[data-tab=keys]'); await bind('KeyG'); ok('smoke on the wheel', await kbd('KeyG') === 'Clic molette');
    await bind('IntlBackslash'); ok('knife on the wheel, keys exchanged', await kbd('IntlBackslash') === 'Clic molette' && await keyOf('KeyG') === 'IntlBackslash'); await shot('molette-reglages');
    await p.click('.nv-bind-reset'); ok('default keys', await keyOf('IntlBackslash') === 'IntlBackslash'); await bind('IntlBackslash');
    await mode('tdm'); await play(); await p.waitForFunction(() => __ctx.game.phase === 'live' && __ctx.player.alive && !__ctx.paused, null, { timeout: 60000 }); // the page may have been loaded again: read from the saved keys
    ok('kept for the match', await keyOf('IntlBackslash') === 'MouseMiddle');
    await ev(() => { window.blows = 0; window.held = []; window.prevented = null; __ctx.player.protectedUntil = 1e9; __ctx.events.on('weapon:melee', () => window.blows++); addEventListener('mousedown', e => { if (e.button === 1) window.prevented = e.defaultPrevented; }); });
    await p.mouse.down(wheel); await p.waitForFunction(() => window.blows, null, { timeout: 15000 }).catch(() => {}); ok('one click, one blow, no scrolling of the page', await ev(() => window.blows === 1 && window.prevented && __ctx.input.keys.has('IntlBackslash')));
    await p.mouse.up(wheel); ok('released', await ev(() => !__ctx.input.keys.has('IntlBackslash')));
    await ev(() => { __ctx.input.binds.set('KeyC', 'MouseMiddle'); }); await p.mouse.down(wheel); const low = await ev(() => __ctx.input.crouch); await p.mouse.up(wheel); ok('held like a key: crouched as long as it is down', low && !(await ev(() => __ctx.input.crouch)));
    await ev(() => { for (const c of ['KeyV', 'KeyG']) { __ctx.input.binds.set(c, 'MouseMiddle'); } }); await p.waitForTimeout(800); await shot('molette-en-jeu');
  }
  if (part === 'flow') { // home (arrow keys) -> lobby -> game -> pause -> end screen -> lobby
    const walk = async (key, test, n = 8) => { for (let i = 0; i < n && !(await ev(test)); i++) await p.keyboard.press(key); return ev(test); };
    ok('arrow keys: Multijoueur', await walk('ArrowDown', () => document.activeElement?.dataset.page === 'multi')); await p.keyboard.press('Enter'); ok('arrow keys: Jouer', await at() === 'multi' && await walk('ArrowDown', () => document.activeElement?.dataset.page === 'play')); await p.keyboard.press('Enter');
    ok('arrow keys: Équipe', await walk('ArrowDown', () => document.activeElement?.dataset.page === 'team')); await p.keyboard.press('Enter'); ok('arrow keys: Capture du drapeau', await walk('ArrowDown', () => document.activeElement?.dataset.mode === 'ctf')); await p.keyboard.press('Enter'); ok('Enter opens its lobby', (await hud()).mode === 'ctf' && await at() === 'lobby');
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    const pause = async () => { await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); }; // Chrome refuses a new lock for a moment
    ok('arrow keys: vote', await walk('ArrowDown', () => !!document.activeElement?.dataset.map)); await p.keyboard.press('Enter'); await H.skip(p);
    ok('the game starts', await locked(true) && await ev(() => __ctx.game.started && __ctx.game.mode === 'ctf' && !document.querySelector('.nv-menu.on'))); await pause(); ok('pause menu', await p.isVisible('.nv-pause') && !(await p.isVisible('.nv-play'))); await shot('pause'); await quit();
    await mode('tdm'); await rules(); await p.click('[data-set=tscore] [data-v="3000"]'); await lobbyBack(); await play(); ok('new game in the new mode', await locked(true) && await ev(() => __ctx.game.mode === 'tdm' && __ctx.game.scoreToWin === 3000));
    await ev(() => { Object.defineProperty(__ctx.game, 'score', { value: { us: 3000, them: 2100 }, configurable: true }); __ctx.game.lastResult = { weWon: true }; __ctx.game.phase = 'over'; __ctx.events.emit('match:end', { weWon: true, score: __ctx.game.score }); __ctx.input.exitLock(); }); await locked(false); await p.waitForTimeout(1200);
    await shot('fin'); ok('end screen', await p.isVisible('.nv-end') && await ev(() => document.querySelector('.nv-result .r').textContent === 'VICTOIRE'));
    await p.click('[data-act=scores]'); ok('final board', await p.isVisible('.nv-sb-end')); await p.keyboard.press('Escape'); await p.waitForTimeout(400); await H.back(p); ok('back to the lobby', await at() === 'lobby'); await play(); ok('next match', await locked(true) && await ev(() => __ctx.game.phase !== 'over'));
  }
  if (part === 'zombies') { // start, restart
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    const pause = async () => { await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); };
    await p.click('.nv-home [data-mode=zombie]'); await p.click('.nv-zplay .nv-play'); ok('Zombies', await locked(true) && await ev(() => __ctx.game.mode === 'zombie')); await pause(); await p.click('.nv-pause [data-act=restart]'); ok('restart asks to confirm', await ev(() => !__ctx.input.locked && !!document.querySelector('.sure'))); await p.click('.nv-pause [data-act=restart]'); ok('restart', await locked(true));
  }
  if (part === 'ffa' || part === 'ffalost') { // Mêlée générale: target score from the menu, then a real win (ffa) or defeat (ffalost)
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    // kills for the player (0) or for a bot (1) until the match is over
    const win = who => p.evaluate(async who => { const c = __ctx, g = c.game, a = who ? c.actors.find(x => !x.isPlayer) : c.player;
      for (let i = 0; i < 600 && g.phase !== 'over'; i++) { const v = c.actors.find(x => x !== a && x !== c.player && x.alive); if (g.phase === 'live' && v) c.combat.applyDamage(v, 999, a); await new Promise(r => setTimeout(r, 30)); } return g.phase; }, who);
    const end = async () => { await ending(); await p.waitForSelector('.nv-end', { state: 'visible', timeout: 20000 }).catch(() => {}); return ev(() => document.querySelector('.nv-result').innerText.replace(/\s+/g, ' ')); };
    await mode('ffa'); await rules(); await p.click('[data-set=fscore] [data-v="1000"]'); ok('no advanced rules', !(await p.isVisible('[data-rules=adv]')));
    await H.home(p); await H.go(p, 'multi'); await H.go(p, 'play'); await H.go(p, 'solo'); await p.waitForTimeout(400); await p.hover('.nv-page.on [data-mode=gun]'); await p.hover('.nv-page.on [data-mode=ffa]'); ok('score in the description', /1\s?000 points/.test(await p.textContent('.nv-page.on .nv-peek p'))); await shot('ffa_accueil');
    await mode('ffa'); await play(); ok('target score sent to the game', await locked(true) && await ev(() => __ctx.game.mode === 'ffa' && __ctx.game.scoreToWin === 1000));
    if (part === 'ffalost') { ok('a bot reaches the target', await win(1) === 'over'); const d = await end(); ok('defeat screen: ' + d, /PLACE/.test(d) && /1000/.test(d)); await shot('ffa_defaite'); }
    else {
    await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); const info = await ev(() => document.querySelector('.nv-pause').innerText); ok('pause: points, target, rank', /Vos points/i.test(info) && /Objectif/i.test(info) && /1000/.test(info) && !/vies/i.test(info)); await shot('ffa_pause');
    await p.click('.nv-pause [data-act=resume]'); await locked(true); ok('win reaches the target', await win(0) === 'over'); const w = await end(); ok('win screen: ' + w, /VICTOIRE 1000/.test(w)); await shot('ffa_victoire');
    }
  }
  if (part === 'tdm' || part === 'tdmlost') { // Match à mort par équipe: a whole match at 3000 points, won by the allies (tdm) or lost (tdmlost)
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    // kills for one team only, shared between its bots, until the match is over
    const win = ally => p.evaluate(async ally => { const c = __ctx, g = c.game, us = c.player.team;
      for (let i = 0; i < 1200 && g.phase !== 'over'; i++) { const side = a => !a.isPlayer && (a.team === us) === ally, k = c.actors.filter(side)[i % 4], v = c.actors.find(x => !x.isPlayer && x.team !== k.team && x.alive); for (const x of c.actors) { x.protectedUntil = 0; if (x.tdm?.respawnAt) x.tdm.respawnAt = 0; } if (g.phase === 'live' && v) c.combat.applyDamage(v, 999, k); await new Promise(r => setTimeout(r, 30)); } return g.phase; }, ally);
    await mode('tdm'); await rules(); await p.click('[data-set=tscore] [data-v="3000"]'); await home(); await H.go(p, 'multi'); await H.go(p, 'play'); await H.go(p, 'team'); await p.waitForTimeout(400); await p.hover('.nv-page.on [data-mode=dom]'); await p.hover('.nv-page.on [data-mode=tdm]');
    ok('score in the description', /3\s?000 points/.test(await p.textContent('.nv-page.on .nv-peek p'))); await shot('tdm_accueil');
    await mode('tdm'); await play(); ok('target score and teams sent to the game', await locked(true) && await ev(() => __ctx.game.mode === 'tdm' && __ctx.game.scoreToWin === 3000 && __ctx.actors.length === 10));
    await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); const info = await ev(() => document.querySelector('.nv-pause').innerText); ok('pause: ' + info.replace(/\s+/g, ' ').slice(0, 120), /3\s?000/.test(info) && !/manche|vies/i.test(info)); await shot('tdm_pause');
    await p.click('.nv-pause [data-act=resume]'); await locked(true); const lost = part === 'tdmlost';
    ok('one team reaches the target', await win(!lost) === 'over' && await ev(() => Math.max(__ctx.game.score.us, __ctx.game.score.them) === 3000));
    await ending(); await p.waitForSelector('.nv-end', { state: 'visible', timeout: 20000 }).catch(() => {}); const r = await ev(() => document.querySelector('.nv-result').innerText.replace(/\s+/g, ' '));
    ok('end screen: ' + r, (lost ? /DÉFAITE/ : /VICTOIRE/).test(r) && /3\s?000/.test(r) && !/manche/i.test(r)); await shot(lost ? 'tdm_defaite' : 'tdm_victoire');
    await p.click('[data-act=scores]'); ok('final board', await p.isVisible('.nv-sb-end')); await shot('tdm_tableau'); await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    await H.back(p); ok('ranking of the match in the lobby', await p.isVisible('.last') && await ev(() => document.querySelectorAll('.pl .sc').length === 10 && !__ctx.world)); await play(); ok('next match from 0', await locked(true) && await ev(() => __ctx.game.phase === 'freeze' && __ctx.game.score.us === 0 && __ctx.game.score.them === 0));
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.message.slice(0, 600)); process.exit(1); });
