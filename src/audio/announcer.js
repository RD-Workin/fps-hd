// The announcer: one voice for the player's side, one line at a time. Events and state of the game -> lines (lines.json).
// A line waits for the one being said, the most important first, and is dropped when it comes too late to be true.
const PRIO = { low: 1, info: 2, alert: 3, key: 4 };
const AGAIN = 8;     // s before the same line is said again
const BREATH = 0.25; // s between two lines
// spectator: nobody's side is "ours", only these lines are said
const NEUTRAL = /^(over|sides|tdm|dom|ffa|gun|inf|bomb|defused|overtime|oneMinute|thirty|wave|overrun|gunLastEnemy|infHeld|infWon)/;
const OPENING = { tdm: 'tdm', dom: 'dom', ctf: 'ctf', ffa: 'ffa', gun: 'gun', inf: 'inf', zombie: 'zombie' };

export function createAnnouncer(ctx, { ac, play, duck, has, volume }) {
  const E = ctx.events, P = () => ctx.player, me = a => !!a && a === ctx.player, g = () => ctx.game;
  const mine = t => t === P()?.team, ally = a => !!a && !a.ffa && mine(a.team);
  let queue = [], busyUntil = 0, said = new Map(), closed = false;
  // opts: prio, delay (s), ttl (s it stays true once due), about: replaces what is waiting on the same subject
  function say(line, { prio = PRIO.info, delay = 0, ttl = 4, about = line, again = AGAIN } = {}) {
    const now = ac.currentTime;
    if (closed || (ctx.spectator?.on && !NEUTRAL.test(line)) || now - (said.get(line) ?? -1e9) < again) return;
    queue = queue.filter(q => q.about !== about);
    queue.push({ line, prio, about, at: now + delay, until: now + delay + ttl });
  }
  function speak() {
    const now = ac.currentTime;
    queue = queue.filter(q => q.until > now);
    if (now < busyUntil) return;
    let best = null; for (const q of queue) if (q.at <= now && (!best || q.prio > best.prio)) best = q;
    if (!best) return;
    queue.splice(queue.indexOf(best), 1);
    if (!has('ann:' + best.line) || !volume()) return;
    const v = play('ann:' + best.line, { bus: 'ann', send: 0, prio: 8, max: 1, pitchVar: 0, gainVar: 0 }); if (!v) return;
    said.set(best.line, now); busyUntil = v.end + BREATH; api.last = best.line;
    duck('music', 0.45, v.end - now, 0.4); duck('amb', 0.5, v.end - now, 0.4);
  }

  // ---------------------------------------------------------------- match flow
  let S = {}; // what has been said or seen since the start of the round
  const sd = () => g()?.mode === 'sd';
  E.on('sides:swap', () => { queue = []; say('sides', { prio: PRIO.key, delay: 0.6 }); });
  E.on('round:start', ({ round = 1 } = {}) => {
    closed = false; queue = queue.filter(q => q.line === 'sides'); said = new Map(); S = { lost: {}, attack: {}, lead: 0, leadAt: -1e9, time: Infinity, bomb: Infinity };
    const mode = g()?.mode;
    if (g()?.isMatchPoint) say('matchPoint', { prio: PRIO.key, delay: 1, ttl: 6 });
    if (sd()) say(mine('ATK') ? 'attack' : 'defend', { delay: 1.2, ttl: 6 });
    else if (round === 1 && OPENING[mode]) say(OPENING[mode], { delay: 1, ttl: 6 });
  });
  E.on('round:end', p => {
    queue = [];
    if (p && !p.matchOver) say(p.weWon ? 'roundWon' : 'roundLost', { prio: PRIO.key, delay: g()?.bomb?.state === 'exploded' ? 2 : 1.1 });
  });
  E.on('match:end', p => {
    const mode = g()?.mode; queue = []; busyUntil = Math.min(busyUntil, ac.currentTime + 0.8);
    const line = mode === 'zombie' ? 'overrun' : mode === 'inf' ? (g().winner === 'ATK' ? 'infHeld' : 'infWon')
      : ctx.spectator?.on ? 'over' : p?.weWon ? 'victory' : mode === 'ffa' || mode === 'gun' ? 'over' : 'defeat';
    say(line, { prio: PRIO.key, delay: 1, again: 0 }); closed = true; // the last word
  });

  // ---------------------------------------------------------------- bomb
  E.on('bomb:planted', ({ site } = {}) => { S.bomb = Infinity; say('bomb' + site, { prio: PRIO.alert, delay: 0.5, about: 'bomb' }); });
  E.on('bomb:dropped', ({ actor } = {}) => { if (ally(actor)) say('bombDown', { prio: PRIO.alert, about: 'bomb' }); });
  E.on('bomb:pickup', () => { queue = queue.filter(q => q.line !== 'bombDown'); });
  E.on('bomb:defused', () => say('defused', { prio: PRIO.key, about: 'bomb' }));
  E.on('actor:killed', () => { S.count = true; });
  function lastOnes() { // counted once per frame: the event is sent in the middle of the shot
    S.count = false; if (!sd() || g().phase !== 'live') return;
    let us = 0, them = 0, all = 0; for (const a of ctx.actors) { if (mine(a.team)) { all++; if (a.alive) us++; } else if (a.alive) them++; }
    if (us === 1 && all > 1 && P().alive && !S.alone) { S.alone = true; say('lastAlive', { prio: PRIO.alert, delay: 0.7 }); }
    if (them === 1 && us && !S.one) { S.one = true; say('lastEnemy', { delay: 0.7 }); }
  }

  // ---------------------------------------------------------------- zones
  const zone = (line, z, o) => say(line + z.name, { about: 'zone' + z.name, ...o });
  const holders = () => (g()?.zones || []).map(z => z.owner);
  E.on('zone:neutral', ({ zone: z, from } = {}) => { if (mine(from)) { S.lost[z.name] = ctx.time; zone('zoneLost', z, { prio: PRIO.alert }); } });
  E.on('zone:captured', ({ zone: z, team } = {}) => {
    const all = holders().every(o => o === team), ours = mine(team);
    if (all) say(ours ? 'allZones' : 'noZones', { prio: PRIO.alert, about: 'zone' + z.name });
    else if (ours) zone('zoneTaken', z);
    else if (ctx.time - (S.lost[z.name] ?? -1e9) > 20) zone('zoneEnemy', z, { prio: PRIO.low }); // its loss has just been told
  });
  E.on('zone:attacked', ({ zone: z, team } = {}) => {
    if (mine(team) || g()?.zoneAt?.(P()) === z || ctx.time - (S.attack[z.name] ?? -1e9) < 15) return; // he can see it for himself
    S.attack[z.name] = ctx.time; zone('zoneAttacked', z, { ttl: 2.5 });
  });

  // ---------------------------------------------------------------- flags
  E.on('flag:taken', ({ team, actor } = {}) => mine(team) ? say('flagStolen', { prio: PRIO.alert, about: 'flagOurs' }) : say(me(actor) ? 'flagMine' : 'flagOurs', { prio: PRIO.alert, about: 'flagTheirs' }));
  E.on('flag:dropped', ({ team } = {}) => mine(team) ? say('flagOursDown', { about: 'flagOurs' }) : say('flagTheirsDown', { about: 'flagTheirs' }));
  E.on('flag:returned', ({ team } = {}) => mine(team) ? say('flagOursBack', { about: 'flagOurs' }) : say('flagTheirsBack', { about: 'flagTheirs', prio: PRIO.low }));
  E.on('flag:captured', ({ weScored } = {}) => say(weScored ? 'flagWon' : 'flagLost', { prio: PRIO.key, about: weScored ? 'flagTheirs' : 'flagOurs' }));
  E.on('ctf:overtime', () => say('overtime', { prio: PRIO.key, delay: 0.5 }));

  // ---------------------------------------------------------------- kill streaks
  const side = (line, a, o) => say(line + (me(a) || ally(a) ? 'Ally' : 'Enemy'), { prio: PRIO.alert, about: line, ...o });
  E.on('streak:ready', ({ id } = {}) => say({ drone: 'readyDrone', supply: 'readySupply', strike: 'readyStrike', nuke: 'readyNuke', rcxd: 'readyRcxd', vest: 'readyVest', lightning: 'readyLightning', heli: 'readyHeli', pack: 'readyPack' }[id], { delay: 0.6 }));
  E.on('drone:launch', ({ actor } = {}) => side('drone', actor));
  E.on('strike:call', ({ actor, kind } = {}) => side(kind || 'strike', actor, { ttl: 2 })); // useless once the shells are there
  E.on('rcxd:launch', ({ actor } = {}) => { if (!me(actor) && !ally(actor)) say('rcxdEnemy', { ttl: 3, again: 25 }); });
  E.on('heli:launch', ({ actor } = {}) => side('heli', actor));
  E.on('pack:launch', ({ actor } = {}) => side('pack', actor));
  E.on('target:down', ({ kind, owner } = {}) => { if (kind === 'heli') say(me(owner) || ally(owner) ? 'heliLost' : 'heliDown', { prio: PRIO.alert, delay: 0.5, about: 'heli' }); });
  E.on('nuke:launch', ({ actor } = {}) => side('nuke', actor, { prio: PRIO.key, delay: 0.8 }));
  E.on('supply:drop', ({ actor, pos } = {}) => { if (ally(actor) && !me(actor) && P()?.alive && pos?.distanceTo(P().position) < 45) say('supplyAlly', { prio: PRIO.low }); });

  // ---------------------------------------------------------------- zombies, Course aux armes, Infecté
  E.on('zombie:wave', ({ wave } = {}) => { if (wave > 1) say('wave', { delay: 0.4, about: 'wave' }); });
  E.on('zombie:cleared', () => say('waveClear', { delay: 0.6, about: 'wave' }));
  E.on('gun:level', ({ actor, last } = {}) => { if (last && !S.gun?.has(actor)) { (S.gun ||= new Set()).add(actor); say(me(actor) ? 'gunLast' : 'gunLastEnemy', { prio: PRIO.alert }); } });
  E.on('inf:first', ({ actor } = {}) => say(me(actor) ? 'infMe' : 'infFirst', { prio: PRIO.key, delay: 0.4 }));
  E.on('inf:turned', ({ actor } = {}) => { if (me(actor)) say('infMe', { prio: PRIO.alert, about: 'infFirst' }); });
  E.on('inf:last', ({ actor } = {}) => say(me(actor) ? 'infLastMe' : 'infLast', { prio: PRIO.key }));

  // ---------------------------------------------------------------- score and clocks
  function watch() {
    const G = g(); if (G?.phase !== 'live') return;
    if (S.count) lastOnes();
    const t = G.roundTimeLeft, was = S.time; S.time = t;
    const timed = sd() ? G.bomb?.state !== 'planted' : G.mode === 'ctf' ? !G.overtime : G.mode === 'inf' && !!G.first;
    if (timed) for (const [s, line] of [[60, 'oneMinute'], [30, 'thirty']]) if (was > s && t <= s && !(sd() && s === 60)) say(line, { ttl: 2 });
    if (sd() && G.bomb?.state === 'planted') { const b = G.bomb.timeLeft; if (S.bomb > 10.5 && b <= 10.5) say('bombTen', { prio: PRIO.alert, ttl: 1, about: 'bomb' }); S.bomb = b; }
    if (G.mode === 'tdm' || G.mode === 'dom') {
      const { us, them } = G.score, d = us - them, max = G.scoreToWin, lead = Math.abs(d) >= max * 0.02 ? Math.sign(d) : S.lead;
      if (lead !== S.lead && ctx.time - S.leadAt > 25) { S.lead = lead; S.leadAt = ctx.time; say(lead > 0 ? 'lead' : 'behind', { prio: PRIO.low, about: 'score' }); }
      const near = Math.max(us, them) >= max * 0.9;
      if (near && !S.near) { S.near = true; say(us >= them ? 'almostWon' : 'almostLost', { prio: PRIO.alert, about: 'score' }); }
    }
  }
  const api = { say, last: '', get waiting() { return queue.map(q => q.line); }, update() { if (g()?.started) watch(); speak(); } };
  return api;
}
