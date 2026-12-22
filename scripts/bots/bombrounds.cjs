// Is the bomb picked up at every round start and after each carrier death? needs: npx vite build && npx vite preview --port 4173
// bomb pickup bench: node scripts/bots/bombrounds.cjs <map> <mode> <perSide> <rounds> <obj>
const { chromium } = require('playwright');
(async () => {
  const [map='port', mode='sd', side='5', rounds='8', obj='auto'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 320, height: 180 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message + (e.stack||'').split('\n').slice(1,3)));
  await p.goto(`http://localhost:4173/?carte=${map}`, { waitUntil: 'commit', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; });
  await p.waitForTimeout(9000);
  const r = await p.evaluate(async ([mode, side, rounds, obj]) => {
    const ctx = window.__ctx, g = ctx.game, DT = 1/30; g.setObjectiveMode?.(obj);
    g.setMode(mode); g.setTeamSizes(side - 1, side); g.start(); ctx.paused = true;
    const S = { rounds: 0, open: [], redrop: [], never: 0, plants: 0, rescues: 0, atk: 0, lay: [], bad: [] };
    const rb = g.rescueBomb; const real = ctx.game; 
    let since = null, opening = false, why = null;
    ctx.events.on('round:end', e => { S.rounds++; if (e.winner === 'ATK') S.atk++; if (g.bomb.state === 'dropped') { S.never++; S.bad.push([+(ctx.time - since).toFixed(0), opening ? 'open' : 'drop', e.reason, ctx.actors.filter(a => a.team === 'ATK' && a.alive).length, g.bomb.position.toArray().map(v => +v.toFixed(1)).join()]); } since = null; });
    ctx.events.on('round:live', () => { since = ctx.time; opening = true; const q = g.bomb.position; S.lay.push([...ctx.actors].filter(a => a.team === 'ATK').map(a => Math.hypot(a.position.x - q.x, a.position.z - q.z)).sort((a, b) => a - b)[0].toFixed(1)); });
    ctx.events.on('bomb:pickup', () => { if (since == null) return; const t = +(ctx.time - since).toFixed(1); (opening ? S.open : S.redrop).push(t); if (t > 20) S.bad.push([t, opening ? 'open' : 'drop', 'picked', g.bomb.position.toArray().map(v => +v.toFixed(1)).join()]); since = null; opening = false; });
    ctx.events.on('bomb:dropped', () => { since = ctx.time; opening = false; });
    ctx.events.on('bomb:planted', () => S.plants++);
    let wasF = null; const t0 = performance.now();
    while (S.rounds < rounds && performance.now() - t0 < 70000) {
      for (let i = 0; i < 300; i++) {
        ctx.time += DT; ctx.player.update(DT); ctx.bots.update(DT); ctx.weapon.update(DT); g.update(DT); ctx.world.update?.(DT); ctx.paused = false; ctx.grenades?.update(DT); ctx.paused = true; ctx.effects?.update?.(DT);
        const F = ctx.bots.brain.plan.fetch; if (F?.fails && F !== wasF && F.fails >= 2) { S.rescues++; wasF = F; }
        if (g.phase === 'live' && ctx.player.alive) ctx.combat.applyDamage(ctx.player, 999, ctx.actors.find(a => a.team !== ctx.player.team && a.alive));
        if (g.phase === 'over') g.restart();
      }
      await new Promise(r => setTimeout(r, 0));
    }
    S.redropN = S.redrop.length; S.redropMean = +(S.redrop.reduce((a, b) => a + b, 0) / (S.redrop.length || 1)).toFixed(1); S.redropMax = Math.max(0, ...S.redrop); delete S.redrop; return S;
  }, [mode, +side, +rounds, obj]);
  console.log(map, mode, side, JSON.stringify(r)); if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 4));
  await b.close();
})();
