// Escouade: what a team does once its relay is down. Bots only, without rendering: a match runs for 75 s, then the relay of one team
// is destroyed and those of the others are left with LEFT of their health; the team has 150 s. One team in two plays with the settings
// given. npx vite build && npx vite preview --port 4173, then
// node scripts/bots/allin.cjs http://localhost:4173/?carte=ruines <teams> <perTeam> <samples> '{"allin":0}'
// Printed for both settings: fell = share of the attacks that destroy a relay, dmg = health taken from relays (1 = a whole one),
// apart = mean distance of a member to the others while they are on their way (m), alone = share of the deaths with no team-mate within 15 m.
const { chromium } = require('playwright');
(async () => {
  const [url, squads = '2', side = '6', n = '20', play = '{"allin":0}'] = process.argv.slice(2), LEFT = +(process.env.LEFT || 0.4);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); let bad = 0; p.on('pageerror', e => { bad++; console.log('ERROR', e.message); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort()); await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game && !window.__ctx.loading, null, { timeout: 150000 });
  await p.evaluate(([squads, side]) => {
    const c = window.__ctx, g = c.game; c.world.render = () => {}; window.requestAnimationFrame = () => 0; g.setMode('esc'); g.playOn = true; g.setEscSettings({ squads }); g.setTeamSizes(side, side * (squads - 1));
    window.S = null; c.events.on('relay:hit', e => { if (window.S && e.by.team === window.S.team) window.S.dmg += e.dmg / e.relay.max; });
    c.events.on('actor:killed', e => { const S = window.S; if (!S || e.victim.team !== S.team || !e.victim.bot && !c.bots.list.includes(e.victim)) return; S.deaths++; if (!c.bots.list.some(o => o !== e.victim && o.alive && o.team === S.team && o.position.distanceTo(e.victim.position) < 15)) S.alone++; });
  }, [+squads, +side]);
  const T = [[], []];
  for (let i = 0; i < +n; i++) {
    const v = i % 2; T[v].push(await p.evaluate(([i, v, play, LEFT]) => {
      const c = window.__ctx, g = c.game, DT = 1 / 30, RP = c.bots.brain.relayPlay; window.S = null; g.started ? g.restart() : g.start();
      const team = g.relays[(i >> 1) % g.relays.length].team, own = g.relayOf(team); RP.plays = v ? { [team]: { ...RP.play('?'), ...play } } : {};
      const run = (s, stop) => { for (let f = 0; f < s / DT && g.phase !== 'over' && !(stop && stop(f)); f++) { c.time += DT; c.player.alive = false; if (c.player.esc) c.player.esc.respawnAt = null; c.player.position.set(0, -50, 0); c.bots.update(DT); g.update(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.streaks?.update(DT); c.paused = true; } };
      const mine = () => c.bots.list.filter(a => a.team === team && a.alive); run(75);
      for (const r of g.relays) r.hp = r.max * LEFT;
      const by = c.bots.list.find(a => a.team !== team && a.alive), at = by.position.clone(); by.position.copy(own.position); c.events.emit('weapon:impact', { collider: own.collider, point: own.position.clone(), dmg: 1e6, by }); by.position.copy(at);
      const S = window.S = { team, dmg: 0, deaths: 0, alone: 0, left: mine().length }, up = g.relays.filter(r => r.alive).length, t0 = g.elapsed; let apart = 0, k = 0;
      run(150, f => { const M = mine(); if (f % 30 === 0 && f > 450 && M.length > 1) { for (const a of M) { const o = M.filter(x => x !== a); apart += o.reduce((s, x) => s + x.position.distanceTo(a.position), 0) / o.length; k++; } } return !M.length || (S.dmg > 0 && g.relays.some(r => !r.alive && r !== own && r.lastBy?.team === team)); });
      window.S = null; const fell = +g.relays.some(r => !r.alive && r !== own && r.lastBy?.team === team); return { fell, dmg: S.dmg, left: S.left, apart: k ? apart / k : null, deaths: S.deaths, alone: S.alone, secs: g.elapsed - t0 };
    }, [i, v, JSON.parse(play), LEFT]));
  }
  T.forEach((l, v) => { const m = (k, L = l.filter(x => x[k] != null)) => L.reduce((s, x) => s + x[k], 0) / (L.length || 1), d = l.reduce((s, x) => s + x.deaths, 0); console.log(new URL(url).search || '?carte=port', squads + 'x' + side, v ? play : 'as is', 'n', l.length, `fell ${Math.round(m('fell') * 100)}% dmg ${m('dmg').toFixed(2)} left ${m('left').toFixed(1)} apart ${m('apart').toFixed(0)} m alone ${Math.round(100 * l.reduce((s, x) => s + x.alone, 0) / (d || 1))}% secs ${m('secs').toFixed(0)}`); });
  await b.close(); process.exit(bad ? 1 : 0);
})();
