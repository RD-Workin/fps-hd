// Career test: node scripts/menu/careertest.cjs <part> [outdir]   parts: match | profiles | pad | challenges   (vite dev server on :5199, or GAME_URL=…)
// match: first launch (name), rename, a Match à mort par équipe won, statistics, XP, saving. profiles: second one, choice at launch, deletion.
// pad: gamepad, damaged save. challenges: medals and daily challenges, XP paid once, new day. The parts are independent: they can run at the same time.
const { chromium } = require('playwright');
(async () => {
  const [part = 'match', out = '/tmp/career'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }); let p, bad = 0;
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  const ev = (f, a) => p.evaluate(f, a), shot = n => p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 });
  await cx.addInitScript(() => {
    if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, allies: 4, enemies: 5, mode: 'tdm', tscore: 3000 }));
    window.__btn = -1; navigator.getGamepads = () => (window.__usePad ? [{ index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__btn, value: +(i === window.__btn) })) }] : []);
  });
  const open = async () => { // new tab = new launch
    await p?.close(); p = await cx.newPage(); p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); }); await load(() => p.goto(process.env.GAME_URL || 'http://localhost:5199/'));
  };
  const load = async go => { await go(); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 }); await ev(() => { __ctx.world.render = () => {}; }); await p.waitForTimeout(900); };
  const gate = () => p.isVisible('.nv-gate'), me = () => ev(() => { const p = __ctx.career.profile; return p && { name: p.name, actor: __ctx.player.name, xp: p.xp, modes: p.modes, weapons: p.weapons, recent: p.recent, t: __ctx.career.totals() }; });
  const stored = () => ev(() => JSON.parse(localStorage.getItem('nova.profiles')));
  const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);

  if (part === 'match') {
  await open(); ok('first launch asks for a name', await gate() && (await p.textContent('.nv-gate h2')) === 'Choisissez votre pseudo' && !(await p.isVisible('.nv-gate .back'))); await shot('1_pseudo');
  await p.keyboard.press('Escape'); ok('cannot be skipped', await gate());
  await p.keyboard.type('a'); await p.keyboard.press('Enter'); ok('too short: refused', await gate() && /2 caractères/.test(await p.textContent('.nv-gate .err')));
  await p.fill('.nv-gate input', ''); await p.keyboard.type('Max  <b>M</b> N'); ok('typing does not trigger the shortcuts', await ev(() => !__ctx.audio.muted && !__ctx.hud.bigmap)); await p.keyboard.press('Enter');
  let m = await me(); ok('profile created, name given to the player', !(await gate()) && m.name === 'Max <b>M</b> N'.slice(0, 16) && m.actor === m.name, m); ok('name shown as text', (await p.textContent('.nv-chip')).includes('<b>'));
  await p.click('.nv-nav [data-page=career]'); await p.click('[data-p=rename]'); await p.fill('.nv-gate input', 'Maxime'); await p.click('.nv-gate .ok'); ok('renamed', (await me()).actor === 'Maxime' && (await stored()).list[0].name === 'Maxime'); await shot('2_carriere_vide');

  await p.click('.nv-nav [data-page=home]'); await p.click('.nv-play'); ok('game started', await locked(true));
  const r = await ev(async () => { // real events: kills by the player through the damage pipeline, one assist, two deaths, then the end of the match
    const c = __ctx, P = c.player, us = P.team, wait = t => new Promise(r => setTimeout(r, t)), foe = () => c.actors.find(a => a.team !== us && a.alive), mate = c.actors.find(a => !a.isPlayer && a.team === us); let kills = 0, hs = 0, deaths = 0, assist = false;
    c.bots.update = () => {}; // nobody else shoots
    for (let i = 0; i < 900 && c.game.phase !== 'over'; i++) {
      for (const a of c.actors) { a.protectedUntil = 0; if (a.tdm?.respawnAt) a.tdm.respawnAt = 0; }
      const v = foe();
      if (c.game.phase === 'live' && v && P.alive) {
        const shoot = (dmg, headshot) => { const killed = c.combat.applyDamage(v, dmg, P, { headshot, weapon: 'rifle' }); c.events.emit('weapon:hit', { actor: v, headshot, killed, weapon: 'rifle' }); c.events.emit('weapon:fire', { weapon: 'rifle' }); };
        c.events.emit('weapon:fire', { weapon: 'rifle' }); // a miss
        if (kills === 3 && !assist) { shoot(20, false); c.combat.applyDamage(v, 999, mate); assist = true; }
        else if (kills === 10 && deaths < 1) { c.combat.applyDamage(P, 999, v); deaths++; }
        else { const h = kills % 4 === 0; shoot(999, h); kills++; if (h) hs++; }
      }
      await wait(25); await new Promise(requestAnimationFrame); // one kill per frame: the game checks the target score once per frame
    }
    return { kills, hs, deaths, us: c.game.score.us };
  });
  m = await me(); const c = m.modes.tdm;
  ok('match counted: 1 played, 1 won', c.matches === 1 && c.wins === 1 && m.recent.length === 1 && m.recent[0].won && m.recent[0].us === 3000, { c, r });
  ok('kills, headshots, deaths, assist', c.kills === r.kills && c.hs === r.hs && c.deaths === 1 && c.assists === 1, { c, r }); ok('best streak, cut by the death', c.streak === Math.max(10, r.kills - 10), c);
  ok('accuracy: one shot in two', c.hits === r.kills + 1 && c.shots === 2 * r.kills + 3, c); ok('damage and time', c.damage === r.kills * 100 + 20 && c.time > 3, c); ok('weapon', m.weapons.rifle.kills === r.kills, m.weapons);
  const won = await ev(() => __ctx.career.match.earned.map(e => ({ id: e.medal?.id, tier: e.tier, xp: e.xp }))); // the daily ones depend on the date
  ok('XP', m.xp === r.kills * 100 + r.hs * 25 + 25 + 250 + 500 + won.reduce((n, e) => n + e.xp, 0) && m.recent[0].xp === m.xp, m.xp); ok('medals: streak up to gold, 25 kills with the weapon', won.filter(e => e.id === 'streak').length === 3 && won.some(e => e.id === 'arme-rifle' && e.tier === 1), won); ok('saved', JSON.stringify((await stored()).list[0].modes) === JSON.stringify(m.modes));
  ok('same assists on the scoreboard', await ev(() => { __ctx.hud.showMenu('end'); document.querySelector('[data-act=scores]').click(); const t = [...document.querySelectorAll('.nv-sb-end tr.me td')].map(e => e.textContent); document.querySelector('.nv-sb-x').click(); return t[2] === '1' && /Maxime/.test(t[0]); }));
  await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForSelector('.nv-end', { state: 'visible' }); await p.waitForTimeout(1200); ok('XP on the end screen', /\+\d.?\d\d\d XP/.test(await p.innerText('.nv-xpwon')) && /Niveau \d atteint/.test(await p.innerText('.nv-xpwon')), await p.innerText('.nv-xpwon')); await shot('3_fin_de_partie');
  await p.click('.nv-chip'); ok('chip opens the page', await p.isVisible('.nv-career .tiles')); await shot('4_carriere');
  }
  if (part === 'profiles') {
  await cx.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 3875, modes: { tdm: { matches: 1, wins: 1, kills: 28 } } }] })); });
  await open(); ok('one profile: straight to the menu', !(await gate()) && (await me()).name === 'Maxime'); await p.click('.nv-nav [data-page=career]');

  await p.click('[data-p=switch]'); await p.click('[data-new]'); await p.fill('.nv-gate input', 'maxime'); await p.click('.nv-gate .ok'); ok('same name refused', /déjà pris/.test(await p.textContent('.nv-gate .err')));
  await p.fill('.nv-gate input', 'Léa'); await p.click('.nv-gate .ok'); m = await me(); ok('second profile starts from zero', m.name === 'Léa' && m.xp === 0 && m.t.kills === 0 && (await stored()).list.length === 2, m);
  await load(() => p.reload()); ok('page reloaded (map change): same player, no question', !(await gate()) && (await me()).name === 'Léa');
  await open(); ok('new launch with two profiles: who is playing?', await gate() && (await p.locator('.nv-gate [data-id]').count()) === 2 && !(await me())); await shot('5_qui_joue');
  await p.click('.nv-gate [data-id] >> text=Maxime'); m = await me(); ok('profile found again with its statistics', m.name === 'Maxime' && m.t.kills === 28 && m.xp === 3875);
  await p.click('.nv-nav [data-page=career]'); await p.click('[data-p=switch]'); await p.click('[aria-label="Supprimer le profil Léa"]'); ok('deletion asks to confirm', (await stored()).list.length === 2); await p.click('[aria-label="Supprimer le profil Léa"]'); ok('deleted', (await stored()).list.length === 1); await p.click('.nv-gate .back'); ok('back to the page', !(await gate()));
  }
  if (part === 'challenges') {
  await cx.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 1000, modes: { tdm: { matches: 4, wins: 1, kills: 120 } }, weapons: { kr7: { kills: 30 } } }] })); });
  await open(); const paid = 1000 + 3 * 250; ok('medals already deserved are paid', (await me()).xp === paid && (await ev(() => __ctx.career.profile.medals.kills)) === 1, (await me()).xp);
  await load(() => p.reload()); ok('only once', (await me()).xp === paid);
  const y = await ev(async () => { const m = await import('/src/career/challenges.js'), seen = new Set(), t = Date.UTC(2026, 0, 1, 12); let same = 0; for (let i = 0; i < 132; i++) { const l = m.dailyFor(m.dayKey(new Date(t + i * 864e5))); l.forEach(c => seen.add(c.text)); if (new Set(l.map(c => c.glyph)).size < 3) same++; } return { n: seen.size, same, medals: new Set(m.MEDALS.map(x => x.id)).size === m.MEDALS.length }; });
  ok('every challenge comes up, never twice the same in a day', y.n === 12 + 11 + 7 && y.same === 0 && y.medals, y);
  const r = await ev(async () => { // whatever today's three challenges are: every weapon, assists, objectives, a wave, two wins in every mode
    const c = __ctx, P = c.player, E = c.events, C = c.career, foe = () => ({ team: 'x', stats: {}, position: P.position }), earned = []; E.on('career:earned', e => earned.push({ daily: !!e.daily, title: e.title, xp: e.xp })); c.hud.banner = () => {};
    let mode = 'sd'; Object.defineProperty(c.game, 'mode', { get: () => mode, configurable: true }); // the game itself stays in the menu: only the career is tested
    const own = Object.getOwnPropertyDescriptor(c, 'game'), fake = new Proxy({}, { get: (t, k) => (k === 'mode' ? mode : k === 'phase' ? 'live' : undefined) }); c.game = fake;
    const only = (n, d) => { for (const f of [...E.map.get(n)]) if (/match|profile|hurt|progress|objective/.test(f) && !/banner|roundKills|bomb|ensureStats/.test(f)) f(d); };
    for (const m of ['sd', 'tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'zombie']) for (let k = 0; k < 2; k++) {
      mode = m; only('round:start', { round: 1 });
      if (m === 'tdm' && !k) { for (const w of ['rifle', 'kr7', 'c2', 'frelon', 'vega', 'brisant', 'enclume', 'sr3', 'sniper', 'p9', 'frag']) for (let i = 0; i < 15; i++) only('actor:killed', { killer: P, victim: foe(), headshot: true, weapon: w });
        for (let i = 0; i < 6; i++) { const v = foe(); only('weapon:hit', { actor: v, weapon: 'rifle' }); only('actor:killed', { killer: { team: P.team }, victim: v }); only('flag:returned', { actor: P }); } }
      if (m === 'zombie') only('zombie:wave', { wave: 5 });
      if (m === 'ffa') for (let i = 0; i < 3; i++) only('actor:killed', { killer: P, victim: foe(), weapon: 'rifle' });
      only('match:end', { weWon: m !== 'zombie', wave: 5, score: { us: 1, them: 0 } });
    }
    Object.defineProperty(c, 'game', own); return { earned, daily: C.daily().map(d => [d.text, d.done, d.need]), paid: C.profile.daily.paid, medals: C.profile.medals };
  });
  ok('the three of the day are done', r.daily.every(d => d[1] === d[2]) && r.paid, r.daily); ok('each paid once, then the bonus', r.earned.filter(e => e.daily).map(e => e.xp).sort().join() === '400,400,400,600', r.earned.filter(e => e.daily));
  ok('medals of weapons, modes, clean win, wave', r.medals['arme-p9'] === undefined && r.medals['arme-frag'] === 1 && r.medals.clean >= 1 && r.medals['mode-zombie'] === 1 && r.medals.streak === 4 && r.medals.kills === 1, r.medals);
  ok('saved with the profile', (await stored()).list[0].daily.paid === true && (await stored()).list[0].medals.streak === 4);
  await p.click('.nv-chip'); ok('page: three done', (await p.locator('.nv-career .daily .ok').count()) === 3 && (await p.locator('.nv-chip .days .on').count()) === 3); await p.click('[data-view=medals]'); ok('medals page', (await p.locator('.nv-career .medals > div').count()) === await ev(async () => (await import('/src/career/challenges.js')).MEDALS.length)); await shot('6_medailles');
  await p.click('[data-view=ranks]'); ok('ranks page', (await p.locator('.nv-career .ranks > div').count()) === 11); await shot('7_grades');
  await ev(() => { __ctx.career.profile.daily.day = '2020-01-01'; document.querySelector('[data-view=stats]').click(); }); ok('new day: three new challenges from zero', (await p.locator('.nv-career .daily .ok').count()) === 0 && await ev(() => __ctx.career.daily().every(c => c.done === 0)));
  }
  if (part === 'pad') {
  await open();
  await ev(() => { window.__usePad = true; dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: navigator.getGamepads()[0] })); });
  const press = async i => { await ev(i => { window.__btn = i; }, i); await p.waitForTimeout(250); await ev(() => { window.__btn = -1; }); await p.waitForTimeout(250); };
  await press(9); ok('gamepad: Menu does not start a game behind the window', await gate() && await ev(() => !__ctx.game.started)); await press(0); await press(0); ok('gamepad: A keeps the proposed name', !(await gate()) && (await me())?.name === 'Joueur 1', await me());
  await ev(() => __ctx.career.remove(__ctx.career.profile)); await ev(() => localStorage.setItem('nova.profiles', '{"list":[null,{"id":3},{"id":"a","name":"Abîmé","modes":{"sd":null},"recent":7}]}')); await open(); await p.click('.nv-nav [data-page=career]'); ok('damaged save: still opens', (await me()).name === 'Abîmé');
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
