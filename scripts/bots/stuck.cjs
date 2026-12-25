// Where do bots get stuck? Full games without rendering, bots only (the player is killed at each round start).
// Grenades only live while the game is not paused: the loop un-pauses just around their update.
// npx vite build && npx vite preview --port 4173, then
// node scripts/bots/stuck.cjs http://localhost:4173/ <sd|ctf|ffa|zombie|comp> <perSide> <simulated seconds>
// A bot is "stuck" when it wants to move (goal farther than its tolerance, no enemy in sight, not planting / throwing / holding a cover)
// and stays within 0.35 m for 2.5 s. Prints the share of travel time lost, the longest cases and the 2 m cells involved.
const { chromium } = require('playwright');
(async () => {
  const [url, mode = 'sd', side = '10', secs = '600'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForFunction(() => window.__ctx?.bots && window.__ctx.game, null, { timeout: 120000 });
  await p.evaluate(() => { window.__ctx.world.render = () => {}; });
  await p.waitForFunction(() => window.__ctx.world.hiddenRoots || window.__ctx.world.map !== 'port', null, { timeout: 180000 }); // HD map props and their colliders (a fixed delay could start before them)
  const r = await p.evaluate(async ([mode, side, secs]) => {
    const ctx = window.__ctx, g = ctx.game, DT = 1 / 30;
    g.setMode?.(mode); g.setTeamSizes?.(side - 1, side); g.setFfaSettings?.({ bots: side * 2 }); g.start(); ctx.paused = true;
    const st = new Map(), cells = new Map(), S = { travel: 0, stuck: 0, rounds: 0, kills: 0, err: 0 }, worst = [], air = { n: 0 };
    ctx.events.on('round:end', () => S.rounds++); ctx.events.on('actor:killed', () => S.kills++);
    const flush = s => { if (s.t < 2.5) return; S.stuck += s.t; const k = Math.round(s.x / 2) * 2 + ',' + Math.round(s.y) + ',' + Math.round(s.z / 2) * 2, c = cells.get(k) || { t: 0, n: 0 }; c.t += s.t; c.n++; cells.set(k, c);
      worst.push([+s.t.toFixed(1), +s.x.toFixed(2), +s.y.toFixed(2), +s.z.toFixed(2), s.why]); };
    const t0 = performance.now();
    for (let f = 0; f < secs / DT && performance.now() - t0 < 540000; f++) {
      ctx.time += DT; ctx.player.update(DT); ctx.bots.update(DT); ctx.weapon.update(DT); g.update(DT); ctx.world.update?.(DT); ctx.paused = false; ctx.grenades?.update(DT); ctx.gear?.update(DT); ctx.paused = true; ctx.effects?.update?.(DT);
      if (g.phase === 'over') { g.restart?.(); }
      if (g.phase === 'live' && ctx.player.alive && mode !== 'zombie') ctx.combat.applyDamage(ctx.player, 999, ctx.actors.find(a => a !== ctx.player && a.alive));
      if (f % 3) continue;
      for (const o of ctx.bots.list) {
        const q = o.goal, P = o.position; let s = st.get(o);
        const go = g.phase === 'live' && o.alive && !o.frozen && !o.using && !o.throwPlan && !o.blind && !o.holding && q && !(o.target && o.isVisible(o.target)) && !(q.use && o.inUseRange(q)) && Math.hypot(q.x - P.x, q.z - P.z) > (q.tol ?? 1) + 0.3;
        if (!go) { if (s) { flush(s); st.delete(o); } continue; }
        S.travel += DT * 3;
        if (!s || Math.hypot(P.x - s.x, P.y - s.y, P.z - s.z) > 0.35) { if (s) flush(s); st.set(o, { x: P.x, y: P.y, z: P.z, t: 0, why: '' }); continue; }
        s.t += DT * 3; s.why = `goal ${q.x.toFixed(1)},${q.z.toFixed(1)}${q.y != null ? ' y' + q.y.toFixed(1) : ''} ${q.kind || ''} path ${o.path ? o.pathI + '/' + o.path.length : 'none'} walk ${ctx.bots.nav.isWalkable(P.x, P.z, P.y) ? 1 : 0} og ${o.onGround ? 1 : 0} wp ${o.path?.[o.pathI] ? o.path[o.pathI].x.toFixed(1) + ',' + o.path[o.pathI].z.toFixed(1) + (o.path[o.pathI].jump || '') : ''} v ${o.moveSpeed.toFixed(1)}${o.target ? ' hunting ' + (o.flank?.p ? 'flank' : '') : ''}${o.reloadT >= 0 ? ' reload' : ''}`;
      }
      if (f % 900 === 0) await new Promise(r => setTimeout(r, 0));
    }
    for (const s of st.values()) flush(s);
    return { ...S, travel: Math.round(S.travel), stuck: Math.round(S.stuck), pct: +(100 * S.stuck / Math.max(1, S.travel)).toFixed(2), simT: Math.round(ctx.time), wall: Math.round((performance.now() - t0) / 1000), colliders: ctx.physics.colliders.length,
      cells: [...cells].sort((a, b) => b[1].t - a[1].t).slice(0, 14).map(([k, c]) => `${k}: ${c.t.toFixed(0)}s x${c.n}`), worst: worst.sort((a, b) => b[0] - a[0]).slice(0, 12) };
  }, [mode, +side, +secs]);
  console.log(mode, JSON.stringify(r, null, 1)); if (errs.length) console.log('ERRORS', [...new Set(errs)].slice(0, 5));
  await b.close();
})();
