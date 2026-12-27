// Menu test: node scripts/menu/menutest.cjs <part> [outdir]   parts: mouse | flow | ffa | ffalost | tdm | tdmlost | pad | map   (vite dev server on :5199, or GAME_URL=…)
// Drives the real page with the mouse, the keyboard and a fake gamepad, checks what the game received. Exit code 1 on failure.
const { chromium } = require('playwright');
(async () => {
  const [part = 'mouse', out = '/tmp/menu'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 780 } }); let bad = 0;
  p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message); });
  const ok = (name, v) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name); };
  const ev = f => p.evaluate(f), hud = () => ev(() => JSON.parse(localStorage.getItem('nova.hud') || '{}'));
  const shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 });
  await p.addInitScript(() => { if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, allies: 4, enemies: 5 })); });
  await p.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'test', list: [{ id: 'test', name: 'Testeur', xp: 1e6 }] })); }); // every weapon unlocked; otherwise the menu asks who is playing
  await p.addInitScript(() => { window.__btn = -1; const pad = () => ({ index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__btn, value: +(i === window.__btn) })) }); if (window.__pad !== 0) navigator.getGamepads = () => (window.__usePad ? [pad()] : []); });
  await p.goto(process.env.GAME_URL || 'http://localhost:5199/'); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 });
  // the best action of the match is replayed before the end screen (hud/killcam.js): Space skips it
  const ending = async () => { const seen = await p.waitForFunction(() => __ctx.hud.killcam.state?.final && __ctx.hud.killcam.state.clock > 0.6, null, { timeout: 40000 }).then(() => true, () => false); ok('best action replayed', seen); await p.keyboard.down('Space'); await p.waitForTimeout(400); await p.keyboard.up('Space'); };
  await ev(() => { __ctx.world.render = () => {}; }); // the menus are DOM: no software rendering while testing them

  // the path to a mode: Jouer > Mode de jeu > family > mode (> map, when there is a choice); then back home
  const FAM = { tdm: 'team', dom: 'team', esc: 'team', sd: 'team', ctf: 'team', ffa: 'solo', gun: 'solo', inf: 'horde', zombie: 'horde' }, at = () => ev(() => document.querySelector('.nv-menu').dataset.page), home = async () => { if (await at() !== 'home') await p.click('.nv-nav [data-page=home]'); };
  const mode = async (m, map) => { await home(); await p.click('.lk-mode'); await p.click(`.nv-fams [data-fam=${FAM[m]}]`); await p.click(`.nv-modes [data-v=${m}]`); const asked = await at() === 'map'; if (map) await p.click(`[data-set=map] [data-v=${map}]`); await home(); return asked; };
  const pickMap = async m => { await home(); await p.click('.lk-map'); await p.click(`[data-set=map] [data-v=${m}]`); };
  const rules = async (tab = 'game') => { await home(); await p.click('.lk-rules'); await p.click(`[data-rules=${tab}]`); };

  if (part === 'map') { // the small map: offered for the modes made for it, loaded by a page reload, with its own team sizes
    const play = () => p.textContent('.nv-play'), loaded = () => ev(() => __ctx.world.map), presets = () => ev(() => [...document.querySelectorAll('[data-set=preset] button')].filter(b => !b.hidden).map(b => b.dataset.v).join());
    const load = async () => { await Promise.all([p.waitForNavigation({ waitUntil: 'commit' }), p.click('.nv-play')]); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 }); await ev(() => { __ctx.world.render = () => {}; }); };
    for (const m of ['ctf', 'zombie']) ok('no choice in ' + m, !(await mode(m)) && await p.isDisabled('.lk-map'));
    ok('map asked after the mode', await mode('tdm')); ok('Port-Cassis first', await loaded() === 'port' && await play() === 'Jouer' && await presets() === '5,10,20,40');
    await pickMap('ruines'); ok('other map: loads first', await play() === 'Charger la carte' && await presets() === '5,6,8,10'); await shot('carte');
    await load(); ok('small map loaded, 6 v 6', await loaded() === 'ruines' && await play() === 'Jouer' && await ev(() => __ctx.game.mode === 'tdm' && __ctx.game.allyCount === 5 && __ctx.game.enemyCount === 6));
    for (const m of ['sd', 'dom', 'esc', 'gun', 'tdm']) { const asked = await mode(m); ok(m + ' on the same map', asked && await play() === 'Jouer' && await p.evaluate(m => __ctx.game.mode === m, m)); }
    await p.click('.nv-play'); await p.waitForFunction(() => __ctx.game.started && !__ctx.paused, null, { timeout: 20000 }); ok('game started', true);
    await ev(() => document.exitPointerLock()); await p.waitForSelector('.nv-acts [data-act=modes]', { state: 'visible' }); await p.click('.nv-pause [data-act=modes]');
    await mode('ffa'); ok('ffa on the same map, 19 bots at most', await play() === 'Jouer' && await ev(() => document.querySelector('[data-set=fbots]').max === '19'));
    await pickMap('ville'); ok('third map: loads first, 31 bots at most', await play() === 'Charger la carte' && await ev(() => document.querySelector('[data-set=fbots]').max === '31'));
    await mode('tdm'); ok('its own sizes', await presets() === '8,10,12,16'); await load(); ok('third map loaded, 10 v 10', await loaded() === 'ville' && await play() === 'Jouer' && await ev(() => __ctx.game.allyCount === 9 && __ctx.game.enemyCount === 10)); await shot('carte3');
    await mode('ctf'); ok('ctf asks for Port-Cassis', await play() === 'Charger la carte');
    await load(); ok('back on Port-Cassis, 4 + 1 v 5 kept', await loaded() === 'port' && await ev(() => __ctx.game.mode === 'ctf' && __ctx.game.allyCount === 4 && __ctx.game.enemyCount === 5));
  }
  if (part === 'mouse') {
    await p.waitForTimeout(1000); await shot('accueil');
    for (const m of ['tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'zombie', 'sd']) { await mode(m); ok(`mode ${m}`, await p.evaluate(m => __ctx.game.mode === m && document.querySelector('.nv-lm').textContent.length > 3 && document.querySelector('.lk-mode b').textContent === document.querySelector('.nv-lm').textContent, m)); }
    ok('every picture is there', await ev(async () => { const all = [...document.querySelectorAll('.nv-strips img')].map(i => i.src).flatMap(u => (/maps\/|ctf|zombie/.test(u) ? [u, u.replace('.jpg', '-back.jpg'), u.replace('.jpg', '-front.webp')] : [u])); return (await Promise.all(all.map(u => fetch(u).then(r => /^image/.test(r.headers.get('content-type')))))).every(Boolean); }));
    await p.click('.lk-mode'); await shot('familles'); await p.click('.nv-fams [data-fam=team]'); await shot('modes'); await p.click('.nv-bk:visible'); ok('Retour goes up one page', await at() === 'fam'); await p.keyboard.press('Escape'); ok('Escape too', await at() === 'home');
    await rules(); await p.click('[data-set=preset] [data-v="20"]'); ok('20 v 20', await ev(() => __ctx.game.allyCount === 19 && __ctx.game.enemyCount === 20)); await p.click('[data-set=preset] [data-v="5"]');
    await p.click('[data-set=skill] [data-v=veteran]'); ok('skill', (await hud()).skill === 'veteran'); await shot('regles'); ok('one group of rules at a time', !(await p.isVisible('[data-set=side]')) && !(await p.isVisible('[data-set=night]')));
    await rules('mood'); await p.click('[data-set=night] [data-v=night]'); ok('night, on the picture too', await ev(() => __ctx.world.night === true && document.querySelector('.nv-menu-bg').classList.contains('night'))); await p.click('[data-set=night] [data-v=day]');
    await p.click('[data-set=weather] [data-v=storm]'); ok('storm, on the picture too', await ev(() => __ctx.world.weather.kind === 'storm' && document.querySelector('.nv-menu-bg').dataset.wx === 'storm')); await shot('ambiance'); await p.click('[data-set=weather] [data-v=clear]');
    await rules('adv'); await p.click('[data-set=side] [data-v=DEF]'); ok('side in the advanced rules', (await hud()).side === 'DEF'); await home(); ok('rules summed up on the home page', /5 contre 5, vétéran/.test(await p.textContent('.lk-rules')));
    await p.click('.lk-arms'); await p.click('.nv-cmain'); ok('page of the weapon', await at() === 'gun' && await p.isVisible('.nv-gunpic img')); await shot('arme'); await p.click('.nv-swap'); await p.hover('.nv-cards [data-w=kr7]'); ok('described under the mouse', await p.textContent('.nv-wview h3') === 'KR-7' && await ev(() => __ctx.weapon.loadout.primary !== 'kr7')); await shot('armes');
    await p.click('.nv-cards [data-w=kr7]'); ok('weapon taken, back on its page', await at() === 'gun' && await ev(() => __ctx.weapon.loadout.primary === 'kr7' && document.querySelector('.nv-gunp h2').textContent === 'KR-7'));
    await ev(() => { __ctx.career.profile.weapons.kr7 = { kills: 900, hs: 0 }; __ctx.events.emit('career:weapon', { id: 'kr7', from: 1, level: 12 }); }); await p.click('[data-place=optic]'); await p.click('[data-part=holo]'); ok('attachment', await ev(() => __ctx.weapon.loadout.current.attach.optic === 'holo')); await shot('accessoires');
    await p.keyboard.press('Escape'); ok('back to the classes', await at() === 'arms'); await p.click('.nv-ctabs [data-i="2"]'); ok('third class', await ev(() => __ctx.weapon.loadout.index === 2));
    await p.click('.nv-cslots [data-slot=lethal]'); await p.click('.nv-cards [data-w=claymore]'); await p.click('.nv-cslots [data-slot=tactical]'); await shot('equipement'); await p.click('.nv-cards [data-w=stim]'); await shot('classes');
    await p.fill('.nv-cname input', 'Mamie <b>'); await p.keyboard.press('Enter'); ok('saved, renamed', await ev(() => { const s = JSON.parse(localStorage.getItem('nova.classes')), c = s.list[2]; return s.index === 2 && c.name === 'Mamie <b>' && c.lethal === 'claymore' && c.tactical === 'stim' && document.querySelector('.nv-ctabs [data-i="2"] b').textContent === 'Mamie <b>'; }));
    await p.fill('.nv-cname input', ' '); await p.keyboard.press('Enter'); ok('an empty name gives the default back', await ev(() => __ctx.weapon.loadout.current.name === 'Tireur'));
    await p.keyboard.press('Escape'); ok('Escape goes back, class shown on the home page', await p.isVisible('.nv-play') && /Tireur/.test(await p.textContent('.lk-arms')));
    await p.click('.nv-nav [data-page=opts]'); await p.click('[data-tab=keys]'); await p.click('.nv-bind[data-code=KeyG]'); await p.keyboard.press('p'); ok('rebind smoke to P', await ev(() => __ctx.input.binds.keyOf('KeyG') === 'KeyP' && document.querySelector('.nv-bind[data-code=KeyG] kbd').textContent === 'P'));
    await p.click('.nv-bind[data-code=KeyG]'); await p.keyboard.press('Escape'); ok('Escape cancels the capture, stays on the page', await p.isVisible('.nv-binds')); await shot('commandes'); await p.click('.nv-bind-reset'); ok('default keys', await ev(() => __ctx.input.binds.keyOf('KeyG') === 'KeyG'));
    for (const t of ['xh', 'pad', 'snd', 'gfx']) { await p.click(`[data-tab=${t}]`); ok(`settings ${t}`, await p.isVisible(`[data-pane=${t}]`)); }
    await p.click('[data-set=quality] [data-v=medium]'); ok('quality', await ev(() => __ctx.world.quality === 'medium'));
  }
  if (part === 'flow') { // home (arrow keys) -> game -> pause -> change mode -> back -> restart -> new mode -> end screen
    const walk = async (key, test, n = 8) => { for (let i = 0; i < n && !(await ev(test)); i++) await p.keyboard.press(key); return ev(test); };
    ok('arrow keys: Mode de jeu', await walk('ArrowDown', () => !!document.activeElement?.matches('.lk-mode'))); await p.keyboard.press('Enter'); ok('Enter opens the families', await at() === 'fam');
    ok('arrow keys: En équipe', await walk('ArrowRight', () => document.activeElement?.dataset.fam === 'team')); await p.keyboard.press('Enter'); ok('arrow keys: Capture du drapeau', await walk('ArrowRight', () => document.activeElement?.dataset.v === 'ctf')); await p.keyboard.press('Enter'); ok('Enter selects it, back home', (await hud()).mode === 'ctf' && await at() === 'home');
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    const pause = async () => { await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); }; // Chrome refuses a new lock for a moment
    await p.click('.nv-play'); ok('JOUER starts the game', await locked(true) && await ev(() => __ctx.game.started && __ctx.game.mode === 'ctf' && !document.querySelector('.nv-menu.on')));
    await pause(); ok('pause menu', await p.isVisible('.nv-pause') && !(await p.isVisible('.nv-play'))); await shot('pause');
    await p.click('[data-act=modes]:visible'); await mode('tdm'); ok('game kept while choosing', await ev(() => __ctx.game.mode === 'ctf' && __ctx.game.started)); await shot('modes_en_partie');
    await p.click('.nv-back'); ok('back to the same game', await locked(true) && (await hud()).mode === 'ctf' && await ev(() => !__ctx.game.pendingMode));
    await pause(); const t0 = await ev(() => __ctx.game); await p.click('.nv-pause [data-act=restart]'); ok('restart asks to confirm', await ev(() => !__ctx.input.locked && !!document.querySelector('.sure'))); await p.click('.nv-pause [data-act=restart]'); ok('restart', await locked(true));
    await pause(); await p.click('[data-act=modes]:visible'); await mode('tdm'); await rules(); await p.click('[data-set=tscore] [data-v="3000"]'); await home(); await p.click('.nv-play'); ok('new game in the new mode', await locked(true) && await ev(() => __ctx.game.mode === 'tdm' && __ctx.game.scoreToWin === 3000));
    await ev(() => { Object.defineProperty(__ctx.game, 'score', { value: { us: 3000, them: 2100 }, configurable: true }); __ctx.game.lastResult = { weWon: true }; __ctx.game.phase = 'over'; __ctx.events.emit('match:end', { weWon: true, score: __ctx.game.score }); __ctx.input.exitLock(); }); await locked(false); await p.waitForTimeout(400);
    await shot('fin'); ok('end screen', await p.isVisible('.nv-end') && await ev(() => document.querySelector('.nv-result .r').textContent === 'VICTOIRE'));
    await p.click('[data-act=scores]'); ok('final board', await p.isVisible('.nv-sb-end')); await p.keyboard.press('Escape'); await p.waitForTimeout(1200); await p.click('[data-act=replay]'); ok('replay', await locked(true) && await ev(() => __ctx.game.phase !== 'over'));
  }
  if (part === 'ffa' || part === 'ffalost') { // Mêlée générale: target score from the menu, then a real win (ffa) or defeat (ffalost)
    const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);
    // kills for the player (0) or for a bot (1) until the match is over
    const win = who => p.evaluate(async who => { const c = __ctx, g = c.game, a = who ? c.actors.find(x => !x.isPlayer) : c.player;
      for (let i = 0; i < 600 && g.phase !== 'over'; i++) { const v = c.actors.find(x => x !== a && x !== c.player && x.alive); if (g.phase === 'live' && v) c.combat.applyDamage(v, 999, a); await new Promise(r => setTimeout(r, 30)); } return g.phase; }, who);
    const end = async () => { await ending(); await p.waitForSelector('.nv-end', { state: 'visible', timeout: 20000 }).catch(() => {}); return ev(() => document.querySelector('.nv-result').innerText.replace(/\s+/g, ' ')); };
    await mode('ffa'); await rules(); await p.click('[data-set=fscore] [data-v="1000"]'); ok('no advanced rules', !(await p.isVisible('[data-rules=adv]'))); await home();
    ok('score in the description', /1\s?000 points/.test(await ev(() => document.querySelector('.nv-modes [data-v=ffa] .more').textContent))); await shot('ffa_accueil');
    await p.click('.nv-play'); ok('target score sent to the game', await locked(true) && await ev(() => __ctx.game.mode === 'ffa' && __ctx.game.scoreToWin === 1000));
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
    await mode('tdm'); await rules(); await p.click('[data-set=tscore] [data-v="3000"]'); await home();
    ok('score in the description', /3\s?000 points/.test(await ev(() => document.querySelector('.nv-modes [data-v=tdm] .more').textContent))); await shot('tdm_accueil');
    await p.click('.nv-play'); ok('target score and teams sent to the game', await locked(true) && await ev(() => __ctx.game.mode === 'tdm' && __ctx.game.scoreToWin === 3000 && __ctx.actors.length === 10));
    await p.waitForTimeout(400); await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForTimeout(1500); const info = await ev(() => document.querySelector('.nv-pause').innerText); ok('pause: ' + info.replace(/\s+/g, ' ').slice(0, 120), /3\s?000/.test(info) && !/manche|vies/i.test(info)); await shot('tdm_pause');
    await p.click('.nv-pause [data-act=resume]'); await locked(true); const lost = part === 'tdmlost';
    ok('one team reaches the target', await win(!lost) === 'over' && await ev(() => Math.max(__ctx.game.score.us, __ctx.game.score.them) === 3000));
    await ending(); await p.waitForSelector('.nv-end', { state: 'visible', timeout: 20000 }).catch(() => {}); const r = await ev(() => document.querySelector('.nv-result').innerText.replace(/\s+/g, ' '));
    ok('end screen: ' + r, (lost ? /DÉFAITE/ : /VICTOIRE/).test(r) && /3\s?000/.test(r) && !/manche/i.test(r)); await shot(lost ? 'tdm_defaite' : 'tdm_victoire');
    await p.click('[data-act=scores]'); ok('final board', await p.isVisible('.nv-sb-end')); await shot('tdm_tableau'); await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
    await p.click('[data-act=replay]'); ok('replay from 0', await locked(true) && await ev(() => __ctx.game.phase === 'freeze' && __ctx.game.score.us === 0 && __ctx.game.score.them === 0));
  }
  if (part === 'pad') {
    await ev(() => { window.__usePad = true; dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: navigator.getGamepads()[0] })); });
    const press = async i => { await p.evaluate(i => { window.__btn = i; }, i); await p.waitForTimeout(250); await ev(() => { window.__btn = -1; }); await p.waitForTimeout(250); };
    const page = () => ev(() => document.querySelector('.nv-menu').dataset.page);
    ok('pad hints', await p.isVisible('.nv-pk')); await press(5); ok('RB next page', await page() === 'arms'); await press(4); await press(4); ok('LB wraps to the settings', await page() === 'opts'); await press(1); ok('B goes back', await page() === 'home');
    await press(13); ok('focus on a control', await ev(() => !!document.querySelector('.nv-pf'))); await p.click('.lk-mode'); await press(15); await press(0); ok('A goes one page down, the focus follows', await at() === 'mode' && await ev(() => !!document.querySelector('.nv-modes .nv-pf'))); await press(1); ok('B one page up', await at() === 'fam'); await press(1); await p.waitForTimeout(300); await shot('manette');
    await press(9); ok('Menu starts the game', await ev(() => __ctx.input.locked && __ctx.game.started)); await press(9); await p.waitForTimeout(500); ok('Menu pauses', await p.isVisible('.nv-pause')); await press(1); ok('B resumes', await ev(() => __ctx.input.locked));
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.message.slice(0, 600)); process.exit(1); });
