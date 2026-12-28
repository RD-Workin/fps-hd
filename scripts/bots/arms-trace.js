// How each kind of weapon is played, for scripts/bots/tactics.cjs: TRACE=scripts/bots/arms-trace.js node scripts/bots/tactics.cjs ...
// One line per kind: kills / deaths, median distance of its kills, open: mean free view around him (m, 40 at most), still: share of the time
// he stands still, camp: longest stay within 4 m (s, 95th percentile of the lives), obj: share of the time within 20 m of the objective
// (site aimed at or bomb, zone, flag, relay), did: bombs picked up / planted / defused, flags taken, by this kind.
(() => {
  const K = {}, lives = new Map(), rays = new Map(), hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); let on = false, n = 0;
  const kind = b => { const id = b.mainId || b.weaponId, d = b.weaponDef, c = b.mainId ? 'sniper' : d?.cat; return b.melee ? 'knife' : c === 'heavy' ? (d.bot?.shotgun ? 'shotgun' : 'lmg') : c || (id === 'sniper' ? 'sniper' : 'rifle'); };
  const of = b => K[kind(b)] ||= { kills: 0, deaths: 0, dist: [], open: 0, still: 0, obj: 0, n: 0, camps: [], got: 0, plant: 0, defuse: 0, flag: 0, pistol: 0 };
  const view = (nav, p) => { // free ground around, in the 16 directions
    const k = Math.round(p.x / 2) + ',' + Math.round(p.z / 2); if (rays.has(k)) return rays.get(k); let s = 0;
    for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; let d = 1; while (d < 40) { const j = nav.index(p.x + Math.cos(a) * d, p.z + Math.sin(a) * d); if (j < 0 || nav.blocked[j]) break; d++; } s += d; }
    rays.set(k, s / 16); return s / 16;
  };
  const goals = (c, b) => { const g = c.game; if (g.mode === 'sd') { const P = c.bots.brain.plan, B = g.bomb; return [B.state === 'planted' || B.state === 'dropped' ? B.position : b.team === 'ATK' ? (P.member?.get(b)?.site || c.bots.brain.site(P.site)).center : c.world.bombSites.map(s => s.center)].flat(); }
    if (g.mode === 'dom') return g.zones.map(z => z.center); if (g.mode === 'ctf') return Object.values(g.flags).map(f => f.position || f.base); if (g.mode === 'esc') return g.relays.map(r => r.position); return []; };
  const close = (b, L) => { if (L) of(b).camps.push(L.best); };
  window.__trace = c => {
    if (!on) { on = true;
      c.events.on('actor:killed', e => { const v = e.victim, k = e.killer; if (v?.isBot) { of(v).deaths++; close(v, lives.get(v)); lives.delete(v); } if (k?.isBot && v && k !== v) { const s = of(k); s.kills++; s.dist.push(hd(k.position, v.position)); if (k.mainId) s.pistol++; } });
      const who = e => e?.actor || e?.by || e?.carrier || e?.player || e; const add = (ev, f) => c.events.on(ev, e => { const b = who(e); if (b?.isBot) of(b)[f]++; });
      add('bomb:pickup', 'got'); add('bomb:planted', 'plant'); add('bomb:defused', 'defuse'); add('flag:taken', 'flag'); }
    if (n++ % 15) return;
    for (const b of c.bots.list) { if (!b.alive) continue; const s = of(b); s.n++; s.open += view(c.bots.nav, b.position); if (b.moveSpeed < 0.4) s.still++; if (goals(c, b).some(g => hd(g, b.position) < 20)) s.obj++;
      let L = lives.get(b); if (!L || L.at !== b.spawnedAt) { close(b, L); lives.set(b, L = { at: b.spawnedAt, x: b.position.x, z: b.position.z, t: c.time, best: 0 }); }
      if (hd(L, b.position) > 4) { L.x = b.position.x; L.z = b.position.z; L.t = c.time; } else L.best = Math.max(L.best, c.time - L.t); }
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? +s[Math.floor((s.length - 1) * p)].toFixed(1) : 0; };
    window.__raw = K; window.__out = Object.entries(K).map(([k, s]) => `  ${k.padEnd(8)} ${s.kills}/${s.deaths} kd ${(s.kills / Math.max(1, s.deaths)).toFixed(2)} dist ${q(s.dist, 0.5)} open ${(s.open / s.n).toFixed(1)} still ${Math.round(100 * s.still / s.n)}% camp ${q(s.camps, 0.95)}s obj ${Math.round(100 * s.obj / s.n)}% did ${s.got}/${s.plant}/${s.defuse}/${s.flag}${s.pistol ? ' pistol ' + s.pistol : ''}`);
  };
})();
