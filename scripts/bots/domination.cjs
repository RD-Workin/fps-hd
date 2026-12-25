// Domination played by bots only (the player stays out), without rendering: is it balanced, do the zones change hands, do bots
// take and hold them? npx vite build && npx vite preview --port 4173, then
// node scripts/bots/domination.cjs http://localhost:4173/ <perSide> <matches> [target score]
// Per match: winner and score, duration (s), captures per zone, share of the time each side holds 0/1/2/3 zones; then the totals.
// lead: changes of leader · stuck: bots alive that did not move for 20 s outside a zone · onZone: living bots within 20 m of a zone.
const { chromium } = require('playwright');
(async () => {
  const [url, side = '10', matches = '3', target = '500'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; });
  await p.waitForTimeout(6000); // HD map props and their colliders
  const r = await p.evaluate(async ([side, matches, target]) => {
    const c = window.__ctx, g = c.game, DT = 1 / 30, hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), out = [];
    g.setMode('dom'); g.setTeamSizes(side, side); g.setDomSettings({ score: target }); g.start();
    let caps = {}, kills = 0; c.events.on('zone:captured', ({ zone, team }) => { caps[zone.name + team] = (caps[zone.name + team] || 0) + 1; }); c.events.on('actor:killed', () => kills++);
    for (let m = 0; m < matches; m++) {
      caps = {}; kills = 0; const held = { ATK: [0, 0, 0, 0], DEF: [0, 0, 0, 0] }; let n = 0, on = 0, alive = 0, lead = 0, last = 0, stuck = 0, dead = 0; const pos = new Map();
      for (let f = 0; f < 1800 / DT && g.phase !== 'over'; f++) {
        c.time += DT; c.bots.update(DT); g.update(DT); c.paused = false; c.grenades.update(DT); c.gear?.update(DT); c.paused = true; c.effects?.update?.(DT);
        c.player.alive = false; if (c.player.dom) c.player.dom.respawnAt = null; c.player.position.set(0, -50, 0);
        if (f % 900 === 0) await new Promise(r => setTimeout(r, 0));
        if (f % 30 || g.phase !== 'live') continue;
        n++; for (const t of ['ATK', 'DEF']) held[t][g.held(t)]++;
        const s = Math.sign(g.score.us - g.score.them); if (s && s !== last) { if (last) lead++; last = s; }
        for (const a of c.bots.list) {
          if (!a.alive) continue; alive++;
          const z = g.zones.some(z => hd(z.center, a.position) < 20); on += z;
          const q = pos.get(a); if (!q || hd(q, a.position) > 0.5 || z) pos.set(a, { x: a.position.x, z: a.position.z, t: c.time }); else if (c.time - q.t > 20) { stuck++; pos.set(a, { x: q.x, z: q.z, t: c.time }); }
        }
      }
      const pct = l => l.map(v => Math.round(100 * v / n)).join('/');
      out.push({ side: c.player.team, winner: g.lastResult?.winner, us: g.score.us, them: g.score.them, secs: Math.round(g.elapsed), caps, heldATK: pct(held.ATK), heldDEF: pct(held.DEF), lead, stuck, onZone: Math.round(100 * on / alive), kpm: Math.round(kills / g.elapsed * 60) });
      if (m < matches - 1) g.restart();
    }
    return out;
  }, [+side, +matches, +target]);
  for (const m of r) console.log(side + 'c' + side, JSON.stringify(m));
  console.log('ATK wins', r.filter(m => m.winner === 'ATK').length, '/', r.length); if (errs.length) console.log('ERRORS', [...new Set(errs)].slice(0, 6));
  await b.close();
})();
