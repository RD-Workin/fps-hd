// Escouade played by bots only (the player stays out), without rendering: how long is a match, are both sides equal, do the bots
// attack and defend the relays, do they fetch the parcels? npx vite build && npx vite preview --port 4173, then
// node scripts/bots/escouade.cjs http://localhost:4173/ <perSide> <matches> [HP per member] [respawn s]   (another map: http://localhost:4173/?carte=ville)
// Per match: winner, duration (s), when each relay fell, its health at the end, share of the damage by explosives, kills, parcels opened
// per side, jobs: % of the time per job and distance to the enemy relay (x 12 m, 5: 60 m or more), kills while a relay was still up / after, stuck: bots alive that did not move for 20 s outside a base or a parcel.
// DUEL='{"guards":0.5}': one team, by turns, plays with these settings instead of those of PLAY (src/bots/escouade.js); prints for each match
// (SQUADS=4 or 8, on a map that has them: that many teams of <perSide>; with DUEL, half of the teams play with the settings, and the numbers are for that half)
// after: the teams whose relay fell while others stood (v: 1 with the settings): members left then, health they took from relays since, place
// PLAY='{...}': every team plays with these settings.
// 1 if it won and how much more damage it did to the enemy relay (part of its health). PARCELS=1: parcels at the centre, rewards only from them.
const { chromium } = require('playwright');
(async () => {
  const [url, side = '6', matches = '2', hp = '', respawn = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = []; p.on('pageerror', e => errs.push(e.message + (e.stack || '').split('\n')[1])); p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await p.route(u => !u.href.startsWith('http://localhost'), r => r.abort());
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game && !window.__ctx.loading, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; window.requestAnimationFrame = () => 0; });
  for (let m = 0; m < +matches; m++) {
    const r = await p.evaluate(([side, hp, respawn, first, duel, parcels, vt, squads, play]) => {
      const c = window.__ctx, g = c.game, DT = 1 / 30, hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
      if (first) {
        window.L = null; const on = (n, f) => c.events.on(n, e => window.L && f(e, window.L));
        on('relay:destroyed', (e, L) => { L.fell[e.team] = Math.round(g.elapsed); if (g.relays.some(r => r.alive)) L.after[e.team] = { left: g.inPlay(e.team), at: g.elapsed, dmg: 0, out: null }; }); on('relay:hit', (e, L) => { L.dmg += e.dmg; const A = L.after[e.by.team]; if (A && A.out == null) A.dmg += e.dmg / e.relay.max; if (L.blast) L.boom += e.dmg; });
        on('parcel:opened', (e, L) => { L.parcels[e.actor.team] = (L.parcels[e.actor.team] || 0) + 1; L.got[e.id] = (L.got[e.id] || 0) + 1; }); on('actor:killed', (e, L) => { L.kills++; if (L.fell[e.victim.team]) L.late++; });
        const frag = c.events.emit.bind(c.events); c.events.emit = (n, e) => { if (window.L) window.L.blast = n === 'grenade:frag' ? 1 : window.L.blast; const x = frag(n, e); if (window.L && n === 'grenade:frag') window.L.blast = 0; return x; };
        g.setMode('esc'); g.playOn = true; g.setEscSettings({ squads }); g.setTeamSizes(side, side * (squads - 1)); if (hp) g.rules.HP = hp; if (respawn) g.setEscSettings({ respawn });
      }
      if (parcels) c.world.escouade.parcels = c.world.escouade.centre;
      const RP = c.bots.brain.relayPlay; const half = squads === 2 ? [vt] : ['ATK', 'DEF', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'].slice(0, squads).filter((t, i) => (i % 2 === 0) === (vt === 'ATK')); RP.plays = duel ? Object.fromEntries(half.map(t => [t, { ...RP.play('?'), ...duel }])) : {}; if (play) for (const r of ['ATK', 'DEF', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8']) RP.plays[r] = { ...RP.play('?'), ...play, ...(duel && half.includes(r) ? duel : {}) };
      window.L = { after: {}, fell: {}, dmg: 0, boom: 0, parcels: {}, got: {}, kills: 0, late: 0 };
      first ? g.start() : g.restart();
      { const E = Math.min(...g.relays.map(r => r.max)); for (const r of g.relays) r.max = r.hp = E; } // the player stays out, his team's relay must not count him
      let stuck = 0; const pos = new Map(), t0 = performance.now(), acts = {}, where = {}, jobs = {};
      for (let f = 0; f < 1500 / DT && g.phase !== 'over'; f++) {
        c.time += DT; c.player.alive = false; if (c.player.esc) c.player.esc.respawnAt = null; c.player.position.set(0, -50, 0);
        c.bots.update(DT); g.update(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.streaks?.update(DT); c.paused = true;
        if (f % 30 || g.phase !== 'live') continue;
        for (const a of c.bots.list) {
          if (!a.alive) continue; { const E = g.relays.filter(r => r.team !== a.team).reduce((x, y) => (hd(y.position, a.position) < hd(x.position, a.position) ? y : x)), k = (c.bots.brain.relayPlay.job.get(a)?.what || '-') + Math.min(5, Math.floor(hd(E.position, a.position) / 12)); jobs[k] = (jobs[k] || 0) + 1; } acts[a.act] = (acts[a.act] || 0) + 1;
          const base = g.relays.some(r => hd(r.position, a.position) < 30) || g.parcels.some(q => hd(q.position, a.position) < 16), q = pos.get(a);
          if (!q || hd(q, a.position) > 0.5 || base) pos.set(a, { x: a.position.x, z: a.position.z, t: c.time }); else if (c.time - q.t > 20) { stuck++; const k = Math.round(a.position.x / 4) * 4 + ',' + Math.round(a.position.z / 4) * 4; where[k] = (where[k] || 0) + 1; pos.set(a, { x: q.x, z: q.z, t: c.time }); }
        }
      }
      const L = window.L; window.L = null;
      const after = Object.entries(L.after).map(([t, a]) => ({ t, v: +half.includes(t), left: a.left, dmg: +a.dmg.toFixed(2), place: g.placeOf(t), win: +(g.lastResult?.winner === t) }));
      if (duel && squads > 2) { const P = t => g.placeOf(t), all = g.relays.map(r => r.team), av = l => l.reduce((n, t) => n + P(t), 0) / l.length; return { won: +half.includes(g.lastResult?.winner), edge: +(av(all.filter(t => !half.includes(t))) - av(half)).toFixed(2), secs: Math.round(g.elapsed), side: vt, after }; }
      if (duel) { const lost = t => { const r = g.relayOf(t); return 1 - r.hp / r.max; }, o = vt === 'ATK' ? 'DEF' : 'ATK'; return { won: g.lastResult?.winner ? +(g.lastResult.winner === vt) : 0.5, edge: +(lost(o) - lost(vt)).toFixed(2), secs: Math.round(g.elapsed), side: vt, after }; }
      const n = Object.values(acts).reduce((x, y) => x + y, 0);
      return { winner: g.lastResult?.winner, secs: Math.round(g.elapsed), fell: L.fell, hp: Object.fromEntries(g.relays.map(r => [r.team, Math.round(r.hp / r.max * 100) + '%'])), boom: Math.round(100 * L.boom / (L.dmg || 1)) + '%', kills: L.kills, late: L.late, parcels: L.parcels, got: L.got, stuck, where, jobs: Object.fromEntries(Object.entries(jobs).sort().map(([k, v]) => [k, Math.round(1000 * v / n) / 10])),
        acts: Object.fromEntries(Object.entries(acts).map(([k, v]) => [k, Math.round(100 * v / n)])), wall: Math.round((performance.now() - t0) / 1000) };
    }, [+side, +hp, +respawn, m === 0, process.env.DUEL ? JSON.parse(process.env.DUEL) : null, !!process.env.PARCELS, m % 2 ? 'DEF' : 'ATK', +(process.env.SQUADS || 2), process.env.PLAY ? JSON.parse(process.env.PLAY) : null]);
    console.log(new URL(url).search || '?carte=port', side + 'c' + side, JSON.stringify(r));
  }
  if (errs.length) console.log('ERRORS', [...new Set(errs)].slice(0, 6));
  await b.close(); process.exit(errs.length ? 1 : 0);
})();
