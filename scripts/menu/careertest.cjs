// Career test: node scripts/menu/careertest.cjs <part> [outdir]   parts: match | profiles | pad | challenges | arms   (vite dev server on :5199, or GAME_URL=…)
// match: first launch (name), rename, a Match à mort par équipe won, statistics, XP, saving. profiles: second one, choice at launch, deletion.
// pad: gamepad, damaged save. challenges: medals and daily challenges, XP paid once, new day. arms: tab « Armes », last matches, maps, profile from before them. The parts are independent: they can run at the same time.
const { chromium } = require('playwright');
const { page, enter } = require('./enter.cjs');
(async () => {
  const [part = 'match', out = '/tmp/career'] = process.argv.slice(2); require('fs').mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const cx = await b.newContext({ viewport: { width: 1440, height: 810 } }); let p, bad = 0;
  const ok = (name, v, x) => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', name, v || x === undefined ? '' : JSON.stringify(x)); };
  const ev = (f, a) => p.evaluate(f, a), shot = async n => { await ev(() => document.getAnimations().forEach(a => { try { a.finish(); } catch { /* endless */ } })); await p.screenshot({ path: `${out}/${n}.png`, timeout: 60000 }); };
  await cx.addInitScript(() => {
    if (!localStorage.getItem('nova.hud')) localStorage.setItem('nova.hud', JSON.stringify({ quality: 'low', rscale: 50, allies: 4, enemies: 5, mode: 'tdm', tscore: 3000 }));
    window.__btn = -1; navigator.getGamepads = () => (window.__usePad ? [{ index: 0, id: 'Test pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === window.__btn, value: +(i === window.__btn) })) }] : []);
  });
  const open = async () => { // new tab = new launch
    await p?.close(); p = await cx.newPage(); p.on('pageerror', e => { bad++; console.log('PAGE ERROR', e.message, (e.stack || '').split('\n')[1]); }); await load(() => p.goto(process.env.GAME_URL || 'http://localhost:5199/?carte=port'));
  };
  const load = async go => { await go(); await p.waitForFunction(() => window.__ctx && !window.__ctx.loading, null, { timeout: 240000 }); await ev(() => { __ctx.world.render = () => {}; }); await p.waitForTimeout(900); };
  const gate = () => p.isVisible('.nv-gate'), me = () => ev(() => { const p = __ctx.career.profile; return p && { name: p.name, actor: __ctx.player.name, xp: p.xp, modes: p.modes, weapons: p.weapons, arms: p.arms, killedBy: p.killedBy, maps: p.maps, recent: p.recent, t: __ctx.career.totals() }; });
  const stored = () => ev(() => JSON.parse(localStorage.getItem('nova.profiles')));
  const locked = v => p.waitForFunction(v => __ctx.input.locked === v, v, { timeout: 8000 }).then(() => true, () => false);

  if (part === 'match') {
  await open(); ok('first launch asks for a name', await gate() && (await p.textContent('.nv-gate h2')) === 'Choisissez votre pseudo' && !(await p.isVisible('.nv-gate .back'))); await shot('1_pseudo');
  await p.keyboard.press('Escape'); ok('cannot be skipped', await gate());
  await p.keyboard.type('a'); await p.keyboard.press('Enter'); ok('too short: refused', await gate() && /2 caractères/.test(await p.textContent('.nv-gate .err')));
  await p.fill('.nv-gate input', ''); await p.keyboard.type('Max  <b>M</b> N'); ok('typing does not trigger the shortcuts', await ev(() => !__ctx.audio.muted && !__ctx.hud.bigmap)); await p.keyboard.press('Enter');
  let m = await me(); ok('profile created, name given to the player', !(await gate()) && m.name === 'Max <b>M</b> N'.slice(0, 16) && m.actor === m.name, m); ok('name shown as text', (await p.textContent('.nv-chip')).includes('<b>'));
  await page(p, 'career'); await p.click('[data-p=rename]'); await p.fill('.nv-gate input', 'Maxime'); await p.click('.nv-gate .ok'); ok('renamed', (await me()).actor === 'Maxime' && (await stored()).list[0].name === 'Maxime'); await shot('2_carriere_vide');

  await enter(p); ok('game started', await locked(true));
  const r = await ev(async () => { // real events: kills by the player through the damage pipeline, one assist, two deaths, then the end of the match
    const c = __ctx, P = c.player, us = P.team, wait = t => new Promise(r => setTimeout(r, t)), foe = () => c.actors.find(a => a.team !== us && a.alive), mate = c.actors.find(a => !a.isPlayer && a.team === us); let kills = 0, hs = 0, deaths = 0, assist = false, held = 0, was = 0;
    c.bots.update = () => {}; // nobody else shoots
    for (let i = 0; i < 900 && c.game.phase !== 'over'; i++) {
      const now = c.game.phase === 'live' && P.alive ? c.time : 0; if (now && was) held += now - was; was = now; // what the career should find by itself, to one frame of the test
      for (const a of c.actors) { a.protectedUntil = 0; if (a.tdm?.respawnAt) a.tdm.respawnAt = 0; }
      const v = foe();
      if (c.game.phase === 'live' && v && P.alive) {
        const shoot = (dmg, headshot) => { const killed = c.combat.applyDamage(v, dmg, P, { headshot, weapon: 'rifle' }); c.events.emit('weapon:hit', { actor: v, headshot, killed, weapon: 'rifle' }); c.events.emit('weapon:fire', { weapon: 'rifle' }); };
        c.events.emit('weapon:fire', { weapon: 'rifle' }); // a miss
        if (kills === 3 && !assist) { shoot(20, false); c.combat.applyDamage(v, 999, mate); assist = true; }
        else if (kills === 10 && deaths < 1) { c.combat.applyDamage(P, 999, v, { weapon: 'kr7' }); deaths++; }
        else { const h = kills % 4 === 0; shoot(999, h); kills++; if (h) hs++; }
      }
      await wait(25); await new Promise(requestAnimationFrame); // one kill per frame: the game checks the target score once per frame
    }
    return { kills, hs, deaths, time: held, held: c.weapon.current, us: c.game.score.us };
  });
  m = await me(); const c = m.modes.tdm;
  ok('match counted: 1 played, 1 won', c.matches === 1 && c.wins === 1 && m.recent.length === 1 && m.recent[0].won && m.recent[0].us === 3000, { c, r });
  ok('kills, headshots, deaths, assist', c.kills === r.kills && c.hs === r.hs && c.deaths === 1 && c.assists === 1, { c, r }); ok('best streak, cut by the death', c.streak === Math.max(10, r.kills - 10), c);
  ok('accuracy: one shot in two', c.hits === r.kills + 1 && c.shots === 2 * r.kills + 3, c); ok('damage and time', c.damage === r.kills * 100 + 20 && c.time > 3, c); ok('weapon', m.weapons.rifle.kills === r.kills, m.weapons);
  const A = m.arms.rifle; ok('weapon by weapon: kills, headshots, one hit per shot, damage', A.kills === r.kills && A.hs === r.hs && A.shots === c.shots && A.hits === c.hits && A.damage === c.damage && A.dist > 0 && A.far >= A.dist / A.kills, A);
  ok('death given to the weapon in hand, and to the one that killed; time in hand', r.held === 'rifle' && A.deaths === 1 && m.killedBy.kr7 === 1 && A.time > 0 && Math.abs(A.time - r.time) < 0.25 && A.time < c.time, { r, A, k: m.killedBy }); ok('map counted', m.maps.port?.matches === 1 && m.maps.port.wins === 1 && m.maps.port.kills === r.kills && m.maps.port.deaths === 1, m.maps);
  const won = await ev(() => __ctx.career.match.earned.map(e => ({ id: e.medal?.id, tier: e.tier, xp: e.xp }))); // the daily ones depend on the date
  ok('XP', m.xp === r.kills * 100 + r.hs * 25 + 25 + 250 + 500 + won.reduce((n, e) => n + e.xp, 0) && m.recent[0].xp === m.xp, m.xp); ok('medals: streak up to gold, 25 kills with the weapon', won.filter(e => e.id === 'streak').length === 3 && won.some(e => e.id === 'arme-rifle' && e.tier === 1), won); ok('saved', JSON.stringify((await stored()).list[0].modes) === JSON.stringify(m.modes));
  ok('same assists on the scoreboard', await ev(() => { __ctx.hud.showMenu('end'); document.querySelector('[data-act=scores]').click(); const t = [...document.querySelectorAll('.nv-sb-end tr.me td')].map(e => e.textContent); document.querySelector('.nv-sb-x').click(); return t[2] === '1' && /Maxime/.test(t[0]); }));
  await ev(() => __ctx.input.exitLock()); await locked(false); await p.waitForSelector('.nv-end', { state: 'visible' }); await p.waitForTimeout(1200); ok('XP on the end screen', /\+\d.?\d\d\d XP/.test(await p.innerText('.nv-xpwon')) && /Niveau \d atteint/.test(await p.innerText('.nv-xpwon')), await p.innerText('.nv-xpwon')); await shot('3_fin_de_partie');
  await p.click('.nv-chip'); ok('chip opens the page', await p.isVisible('.nv-career .tiles')); await shot('4_carriere');
  }
  if (part === 'profiles') {
  await cx.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 3875, modes: { tdm: { matches: 1, wins: 1, kills: 28 } } }] })); });
  await open(); ok('one profile: straight to the menu', !(await gate()) && (await me()).name === 'Maxime'); await page(p, 'career');

  await p.click('[data-p=switch]'); await p.click('[data-new]'); await p.fill('.nv-gate input', 'maxime'); await p.click('.nv-gate .ok'); ok('same name refused', /déjà pris/.test(await p.textContent('.nv-gate .err')));
  await p.fill('.nv-gate input', 'Léa'); await p.click('.nv-gate .ok'); m = await me(); ok('second profile starts from zero', m.name === 'Léa' && m.xp === 0 && m.t.kills === 0 && (await stored()).list.length === 2, m);
  await load(() => p.reload()); ok('page reloaded (map change): same player, no question', !(await gate()) && (await me()).name === 'Léa');
  await open(); ok('new launch with two profiles: who is playing?', await gate() && (await p.locator('.nv-gate [data-id]').count()) === 2 && !(await me())); await shot('5_qui_joue');
  await p.click('.nv-gate [data-id] >> text=Maxime'); m = await me(); ok('profile found again with its statistics', m.name === 'Maxime' && m.t.kills === 28 && m.xp === 3875);
  await page(p, 'career'); await p.click('[data-p=switch]'); await p.click('[aria-label="Supprimer le profil Léa"]'); ok('deletion asks to confirm', (await stored()).list.length === 2); await p.click('[aria-label="Supprimer le profil Léa"]'); ok('deleted', (await stored()).list.length === 1); await p.click('.nv-gate .back'); ok('back to the page', !(await gate()));
  }
  if (part === 'challenges') {
  await cx.addInitScript(() => { if (!localStorage.getItem('nova.profiles')) localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 1000, modes: { tdm: { matches: 4, wins: 1, kills: 120 } }, weapons: { kr7: { kills: 30 } } }] })); });
  await open(); const paid = 1000 + 3 * 250; ok('medals already deserved are paid', (await me()).xp === paid && (await ev(() => __ctx.career.profile.medals.kills)) === 1, (await me()).xp);
  await load(() => p.reload()); ok('only once', (await me()).xp === paid);
  const y = await ev(async () => { const m = await import('/src/career/challenges.js'), seen = new Set(), t = Date.UTC(2026, 0, 1, 12); let same = 0; for (let i = 0; i < 132; i++) { const l = m.dailyFor(m.dayKey(new Date(t + i * 864e5))); l.forEach(c => seen.add(c.text)); if (new Set(l.map(c => c.glyph)).size < 3) same++; } return { n: seen.size, all: m.POOLS.flat().length, same, medals: new Set(m.MEDALS.map(x => x.id)).size === m.MEDALS.length }; });
  ok('every challenge comes up, never twice the same in a day', y.n === y.all && y.same === 0 && y.medals, y);
  const r = await ev(async () => { // whatever today's three challenges are: every weapon, assists, objectives, a wave, two wins in every mode
    const c = __ctx, P = c.player, E = c.events, C = c.career, foe = () => ({ team: 'x', stats: {}, position: P.position }), earned = []; E.on('career:earned', e => earned.push({ daily: !!e.daily, title: e.title, xp: e.xp })); c.hud.banner = () => {};
    let mode = 'sd'; Object.defineProperty(c.game, 'mode', { get: () => mode, configurable: true }); // the game itself stays in the menu: only the career is tested
    const own = Object.getOwnPropertyDescriptor(c, 'game'), fake = new Proxy({}, { get: (t, k) => (k === 'mode' ? mode : k === 'phase' ? 'live' : undefined) }); c.game = fake;
    const only = (n, d) => { for (const f of [...E.map.get(n)]) if (/match|profile|hurt|progress|objective/.test(f) && !/banner|roundKills|bomb|ensureStats/.test(f)) f(d); };
    for (const m of ['sd', 'tdm', 'dom', 'esc', 'ctf', 'ffa', 'gun', 'inf', 'zombie']) for (let k = 0; k < 2; k++) {
      mode = m; only('round:start', { round: 1 });
      if (m === 'tdm' && !k) { for (const w of ['rifle', 'kr7', 'c2', 'frelon', 'vega', 'brisant', 'enclume', 'sr3', 'sniper', 'p9', 'frag']) for (let i = 0; i < 15; i++) only('actor:killed', { killer: P, victim: foe(), headshot: true, weapon: w });
        for (let i = 0; i < 6; i++) { const v = foe(); only('weapon:hit', { actor: v, weapon: 'rifle' }); only('actor:killed', { killer: { team: P.team }, victim: v }); only('actor:assist', { actor: P, victim: v }); only('flag:returned', { actor: P }); } }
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
  if (part === 'arms') {
  await cx.addInitScript(() => { if (localStorage.getItem('nova.profiles')) return; const D = 864e5, now = Date.now();
    const arm = (kills, hs, deaths, shots, hits, time, m) => ({ kills, hs, deaths, shots, hits, damage: kills * 104, time, dist: kills * m, far: m * 2 }), arms = { rifle: arm(96, 21, 60, 1500, 420, 3900, 24), vega: arm(41, 6, 38, 900, 210, 1500, 12), sr3: arm(33, 14, 18, 95, 44, 1700, 46), brisant: arm(18, 0, 21, 70, 31, 800, 6), p9: arm(9, 3, 11, 160, 40, 420, 11), knife: arm(5, 0, 2, 0, 0, 120, 2), frag: arm(12, 0, 0, 0, 0, 0, 15) };
    const weapons = Object.fromEntries(Object.entries(arms).map(([w, a]) => [w, { kills: a.kills, hs: a.hs }])); weapons.rifle.kills += 150; weapons.rifle.hs += 30;
    const recent = Array.from({ length: 24 }, (_, i) => ({ at: now - i * D / 3, mode: ['tdm', 'dom', 'zombie', 'sd'][i % 4], map: ['port', 'ruines', 'ville'][i % 3], won: i % 5 < 3, us: 75, them: 60, kills: 8 + (i * 7) % 15, deaths: 5 + (i * 5) % 9, xp: 1500, wave: 4 }));
    const old = recent.slice(0, 10).map(r => ({ ...r })), modes = { tdm: { matches: 20, wins: 12, kills: 364, deaths: 150, shots: 2725, hits: 745, hs: 74, time: 9000 } };
    localStorage.setItem('nova.profiles', JSON.stringify({ last: 'm', list: [{ id: 'm', name: 'Maxime', xp: 42000, modes, weapons, arms, armsSince: now - 9 * D, killedBy: { kr7: 31, enclume: 22, sniper: 17, frag: 9, heli: 4, knife: 2 }, recent, maps: { port: { matches: 12, wins: 7, kills: 180, deaths: 95 }, ruines: { matches: 6, wins: 2, kills: 70, deaths: 61 } } }, { id: 'o', name: 'Ancien', xp: 9000, modes, weapons: { rifle: { kills: 80, hs: 10 } }, recent: old }] })); sessionStorage.setItem('nova.profileChosen', '1'); });
  await open(); await page(p, 'career'); ok('last matches: 18 columns, no zombies', (await p.locator('.nv-career .plot button').count()) === 18); await p.hover('.nv-career .plot button >> nth=9'); ok('a column says its match', /mort/.test(await p.innerText('.nv-career .tip.on'))); await shot('8_statistiques');
  ok('maps', /Port-Cassis\s+12\s+58 %\s+180\s+95\s+1,89/.test(await p.innerText('.nv-career .sum')), await p.innerText('.nv-career .sum'));
  await p.click('.nv-career .more'); const first = () => p.innerText('.guntable tbody tr >> nth=0'), rows = () => p.locator('.guntable tbody tr').count();
  ok('weapons ordered by kills: ratio on the measured part', /NV-4\s+246\s+60\s+1,60\s+28 %/.test(await first()) && (await rows()) === 7, await first()); await shot('9_armes');
  const all = await p.innerText('.guntable tfoot'); ok('whole: grenades out of the ratio', /364\s+150\s+1,35/.test(all), all);
  await p.click('[data-sort=ratio]'); ok('ordered by ratio', /Couteau/.test(await first()), await first()); ok('best ratio among those used enough', /MEILLEUR RATIO|Meilleur ratio/.test(await p.innerText('.bests')) && /SR-3/.test(await p.innerText('.bests > div >> nth=0')), await p.innerText('.bests'));
  await p.click('[data-group=sniper]'); ok('one kind of weapon', (await rows()) === 1 && /SR-3/.test(await first())); await p.click('[data-group=other]'); ok('a grenade has neither deaths nor ratio', /Grenade\s+12\s+—\s+—/.test(await p.innerText('.guntable tbody'))); await p.click('[data-group=all]');
  ok('what kills most', /KR-7/.test(await p.innerText('.killers li >> nth=0')) && (await p.locator('.killers li').count()) === 6);
  await p.setViewportSize({ width: 800, height: 700 }); await ev(() => document.querySelector('.guntable').scrollIntoView()); await shot('10_armes_etroit'); ok('no page wider than the screen', await ev(() => { const e = document.querySelector('.nv-career'); return e.scrollWidth <= e.clientWidth + 1; }), await ev(() => { const e = document.querySelector('.nv-career'); return [e.scrollWidth, e.clientWidth, ...[...e.querySelectorAll('*')].filter(x => !x.closest('.wide') && x.getBoundingClientRect().right > innerWidth).slice(0, 6).map(x => x.className || x.tagName)]; })); await p.setViewportSize({ width: 1440, height: 810 });
  await ev(() => __ctx.career.select('o')); m = await me(); ok('older profile: maps taken from its last matches', Object.values(m.maps).reduce((n, c) => n + c.matches, 0) === m.recent.filter(r => r.mode !== 'zombie').length, m.maps); ok('its kills are there, the rest is not invented', /NV-4\s+80\s+—\s+—\s+—/.test(await first()), await first()); await shot('11_ancien_profil');
  }
  if (part === 'pad') {
  await open();
  await ev(() => { window.__usePad = true; dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: navigator.getGamepads()[0] })); });
  const press = async i => { await ev(i => { window.__btn = i; }, i); await p.waitForTimeout(250); await ev(() => { window.__btn = -1; }); await p.waitForTimeout(250); };
  await press(9); ok('gamepad: Menu does not start a game behind the window', await gate() && await ev(() => !__ctx.game.started)); await press(0); await press(0); ok('gamepad: A keeps the proposed name', !(await gate()) && (await me())?.name === 'Joueur 1', await me());
  await ev(() => __ctx.career.remove(__ctx.career.profile)); await ev(() => localStorage.setItem('nova.profiles', '{"list":[null,{"id":3},{"id":"a","name":"Abîmé","modes":{"sd":null},"recent":7}]}')); await open(); await page(p, 'career'); ok('damaged save: still opens', (await me()).name === 'Abîmé');
  }
  console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAILED', e.stack.slice(0, 900)); process.exit(1); });
