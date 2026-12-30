// Career: who is playing (profiles, src/career/store.js), what he does in each match, his XP and level (levels.js).
// ctx.career = { profile, list, needsChoice, create, select, rename, remove, check, totals(), match, daily(), medals(),
// camos(weapon), camoOf(weapon), wear(weapon, camo), cards(), card, wearCard(id) }. Only listens to the
// bus: the game modes do not know it exists. UI: src/hud/career.js. See docs/decisions/career.md.
import { foes } from '../core/teams.js';
import { WEAPONS } from '../weapon/index.js';
import { MAP } from '../world/maps/index.js';
import { XP, levelOf } from './levels.js';
import { gunOf, createUnlocks } from './unlocks.js';
import { MEDALS, TIER_XP, tierOf, DAILY_XP, DAILY_BONUS, dailyFor, dayKey } from './challenges.js';
import { claimCamos, challenge, hasCamo, CAMOS, doubleTime, farFrom } from './camos.js';
import { CARDS, FIRST_CARD, claimCards } from './cards.js';
import { createStore, blank, blankMap, COUNTERS, MAXED, RECENT_MAX } from './store.js';
import { createArms } from './arms.js';

const SESSION = 'nova.profileChosen'; // changing map reloads the page: do not ask again who is playing
const chosen = () => { try { return sessionStorage.getItem(SESSION) === '1'; } catch { return false; } };

export function createCareer(ctx) {
  const store = createStore(), ev = ctx.events, me = ctx.player;
  let profile = null, match = null, streak = 0, timeAt = 0, seen = null, seenDamage = 0, seenCaptures = 0;

  const mode = () => ctx.game?.mode || 'sd';
  const counters = () => (profile.modes[mode()] ||= blank());
  function count(key, n = 1) {
    if (!profile || !n) return;
    const c = counters(); c[key] = MAXED.has(key) ? Math.max(c[key], n) : c[key] + n;
  }
  function gain(kind, n) {
    if (!profile) return;
    const before = levelOf(profile.xp).level; profile.xp += n;
    if (match) { match.xp += n; match.gains[kind] = (match.gains[kind] || 0) + n; }
    const now = levelOf(profile.xp); if (now.level > before) ev.emit('career:level', { ...now, from: before });
  }
  // ---------------------------------------------------------------- challenges (challenges.js)
  const earned = (what, xp, kind) => { gain(kind, xp); what.xp = xp; match?.earned.push(what); ev.emit('career:earned', what); };
  function today() { // a new day replaces the three challenges
    const d = profile.daily, key = dayKey();
    if (d.day !== key) { d.day = key; d.done = [0, 0, 0]; d.paid = false; d.level = levelOf(profile.xp).level; } // level: the weapon asked for does not change during the day
    return dailyFor(key, d.level).map((c, i) => ({ ...c, i, done: Math.min(c.need, d.done[i]) }));
  }
  function progress(e) {
    if (!profile) return;
    const list = today(), d = profile.daily; let news = false;
    for (const c of list) {
      const n = c.done >= c.need ? 0 : c.on(e); if (!n) continue;
      d.done[c.i] = c.best ? Math.max(d.done[c.i], n) : d.done[c.i] + n;
      if (d.done[c.i] >= c.need) { news = true; earned({ daily: true, glyph: c.glyph, title: 'Défi du jour réussi', text: c.text }, DAILY_XP, 'Défis du jour'); }
    }
    if (news && !d.paid && list.every(c => d.done[c.i] >= c.need)) { d.paid = true; earned({ daily: true, glyph: 'wins', title: 'Les trois défis du jour', text: 'Tous réussis, bonus' }, DAILY_BONUS, 'Défis du jour'); }
    medalsWon();
  }
  function medalsWon(quiet = false) {
    const t = career.totals();
    for (const m of MEDALS) for (let k = profile.medals[m.id] || 0, to = tierOf(m, m.value(profile, t)); k < to;) {
      profile.medals[m.id] = ++k;
      if (quiet) gain('Médailles', TIER_XP[k]); else earned({ medal: m, tier: k, glyph: m.glyph || m.id, title: m.name, text: m.text }, TIER_XP[k], 'Médailles');
    }
    cardsWon(quiet);
  }

  // ---------------------------------------------------------------- calling cards (cards.js): checked with the medals
  let nemesis = null; // who killed the player last
  function cardsWon(quiet = false) { for (const card of claimCards(profile, career.totals())) if (!quiet) { match?.cards.push(card); ev.emit('career:card', { card }); } }
  const feat = key => { profile.feats[key] = (profile.feats[key] || 0) + 1; };
  const CHAIN = 4, FAR = 70, LOW = 20; let chain = 0, chainAt = -99; // s between two kills of a chain, m, health
  function killFeats(weapon, victim) {
    chain = ctx.time - chainAt <= CHAIN ? chain + 1 : 1; chainAt = ctx.time; if (chain === 3) feat('triple'); if (chain === 5) feat('penta');
    const def = WEAPONS[weapon];
    if (def && !def.melee && Math.hypot(victim.position.x - me.position.x, victim.position.z - me.position.z) >= FAR) feat('far');
    if (!me.alive) { feat('ghost'); return; }
    if (!me.onGround) feat('jump'); else if (me.height < (me.standHeight + me.crouchHeight) / 2) feat('crouch');
    if (me.health <= LOW) feat('low');
    if (def && !def.melee && ctx.weapon?.def?.id === weapon && ctx.weapon.mag === 0) feat('last'); // the round is taken before the damage (weapon/index.js, fire)
  }

  // ---------------------------------------------------------------- camouflages (camos.js), weapon by weapon
  let run = {}, lastKill = {}; // with each weapon: kills since the last death, time of the last kill
  const behind = v => { const a = me.position, b = v.position, dx = b.x - a.x, dz = b.z - a.z; return -Math.sin(v.yaw) * dx - Math.cos(v.yaw) * dz > 0.5 * Math.hypot(dx, dz); }; // he looks away from the player
  function camoKill(id, w, victim) {
    run[id] = (run[id] || 0) + 1; if (run[id] % 3 === 0) w.triples = (w.triples || 0) + 1;
    if (ctx.time - (lastKill[id] ?? -99) <= doubleTime(id)) w.doubles = (w.doubles || 0) + 1; lastKill[id] = ctx.time;
    if (id === 'knife') { if (behind(victim)) w.back = (w.back || 0) + 1; if (!me.onGround) w.air = (w.air || 0) + 1; }
    else if (Math.hypot(victim.position.x - me.position.x, victim.position.z - me.position.z) >= farFrom(id)) w.far = (w.far || 0) + 1;
    for (const e of claimCamos(profile)) { match?.camos.push(e); ev.emit('career:camo', e); }
  }

  const arms = createArms(ctx, () => profile, () => !!match && !match.over && mode() !== 'zombie'); // weapon by weapon (arms.js)

  // damage and zones taken are only kept in player.stats, which every mode replaces at the start of a match
  function syncStats() { if (me.stats !== seen) { seen = me.stats; seenDamage = seenCaptures = 0; } return seen; }
  function flush() {
    if (!profile) return;
    if (match) {
      const s = syncStats(), d = s?.damage || 0; count('damage', d - seenDamage); seenDamage = d;
      count('time', ctx.time - timeAt); timeAt = ctx.time; arms.tick(); profile.played = Date.now();
    }
    store.save(profile);
  }

  ev.on('round:start', ({ round } = {}) => {
    if (ctx.spectator?.on) { match = null; return; } if (round !== 1) return; // watching bots earns nothing
    match = { mode: mode(), xp: 0, gains: {}, from: profile?.xp || 0, earned: [], camos: [], cards: [], guns: {}, deaths: 0, kills: 0, over: false }; streak = 0; run = {}; lastKill = {}; nemesis = null; chain = 0; timeAt = ctx.time; seen = null; syncStats(); arms.start();
  });
  ev.on('weapon:fire', () => count('shots'));
  ev.on('weapon:hit', ({ weapon, also } = {}) => { if (!also && WEAPONS[weapon] && !WEAPONS[weapon].melee) count('hits'); });
  ev.on('actor:killed', ({ killer, victim, headshot, weapon } = {}) => {
    if (!victim || !match || match.over) return;
    if (victim === me) { count('deaths'); match.deaths++; streak = 0; run = {}; nemesis = killer; if (profile) { if (killer === me) feat('self'); cardsWon(); } } else if (foes(me, victim)) {
      if (killer === me) {
        const w = victim.isZombie ? null : (profile && (profile.weapons[weapon || 'autre'] ||= { kills: 0, hs: 0, triples: 0, doubles: 0 }));
        count('kills'); count('streak', ++streak); const from = w && gunOf(profile, weapon).level; if (w) w.kills++;
        if (headshot) { count('hs'); if (w) w.hs++; } if (w) camoKill(weapon || 'autre', w, victim);
        if (w) { if (victim === nemesis) { feat('revenge'); nemesis = null; } killFeats(weapon, victim); }
        gain('Éliminations', victim.isZombie ? XP.ZOMBIE : XP.KILL + (headshot ? XP.HEADSHOT : 0));
        const level = w && gunOf(profile, weapon).level; if (w && level > from) { match.guns[weapon] ??= from; ev.emit('career:weapon', { id: weapon, level, from }); }
        match.kills++; if (!victim.isZombie) { progress({ type: 'kill', weapon, hs: headshot }); progress({ type: 'streak', n: streak }); }
      }
    }
  });
  ev.on('actor:assist', ({ actor, victim }) => { if (!match || match.over || actor !== me || victim.isZombie) return; count('assists'); gain('Assistances', XP.ASSIST); progress({ type: 'assist' }); }); // core/combat.js
  ev.on('target:down', ({ kind, attacker, owner } = {}) => { if (!match || match.over || attacker !== me || owner === me) return; if (profile && (kind === 'heli' || kind === 'rcxd')) { feat(kind); cardsWon(); } gain('Séries ennemies détruites', kind === 'heli' ? XP.HELI : XP.ASSIST); });
  ev.on('nuke:blast', ({ actor } = {}) => { if (actor === me && profile) { feat('nuke'); cardsWon(); store.save(profile); } }); // the match is already won: saved at once
  const objective = (xp, key) => { if (key && profile && match && !match.over) feat(key); count('obj'); gain('Objectifs', xp); progress({ type: 'obj' }); };
  for (const [name, xp, key] of [['bomb:planted', XP.BOMB], ['bomb:defused', XP.BOMB, 'defuse'], ['flag:captured', XP.FLAG, 'flag'], ['flag:returned', XP.FLAG_BACK]]) ev.on(name, ({ actor } = {}) => { if (actor === me) objective(xp, key); });
  ev.on('relay:destroyed', ({ by } = {}) => { if (by === me) objective(XP.FLAG, 'relay'); }); // Escouade
  ev.on('zone:captured', () => { const n = syncStats()?.captures || 0; if (n > seenCaptures) objective(XP.ZONE); seenCaptures = n; });
  ev.on('zombie:cleared', () => { if (match) gain('Vagues', XP.WAVE); });
  ev.on('zombie:wave', ({ wave } = {}) => { if (wave && match) { count('wave', wave); progress({ type: 'wave', n: wave }); } });
  ev.on('match:end', ({ weWon, place, wave, score } = {}) => {
    if (!match || match.over || !profile) return;
    const c = counters(), z = mode() === 'zombie', p = me.stats || {};
    count('matches'); gain('Partie terminée', XP.MATCH);
    if (z) count('wave', wave || 0); else if (weWon) { c.wins++; feat('map_' + MAP.id); gain('Victoire', XP.WIN); }
    const clean = !z && !!weWon && !match.deaths && match.kills >= 3; if (clean) c.clean++;
    progress({ type: 'match', mode: mode(), won: !!weWon, clean });
    arms.tick(); match.over = true;
    if (!z) { const m = (profile.maps[MAP.id] ||= blankMap()); m.matches++; if (weWon) m.wins++; m.kills += p.kills || 0; m.deaths += p.deaths || 0; }
    profile.recent.unshift({ at: Date.now(), mode: mode(), map: MAP.id, won: !!weWon, place: place || 0, wave: wave || 0, us: score?.us ?? 0, them: score?.them ?? 0, kills: p.kills || 0, deaths: p.deaths || 0, xp: match.xp });
    profile.recent.length = Math.min(RECENT_MAX, profile.recent.length);
    flush(); // nothing more is saved until the next match
  });
  // a match left halfway keeps its kills and XP, but is neither a win nor a defeat
  ev.on('round:end', () => { if (!match?.over) flush(); });
  ev.on('game:paused', () => { if (!match?.over) flush(); });
  addEventListener('pagehide', () => { if (profile && !match?.over) flush(); });

  function enter(p) {
    if (profile && !match?.over) flush();
    profile = p; streak = 0; run = {}; lastKill = {}; nemesis = null; chain = 0; me.name = p.name; store.use(p);
    if (match) { match.xp = 0; match.gains = {}; match.earned = []; match.guns = {}; match.camos = []; match.cards = []; match.from = p.xp; timeAt = ctx.time; seenDamage = syncStats()?.damage || 0; arms.start(me.alive && ctx.game?.phase === 'live'); }
    claimCamos(p); // kills made before the camouflages existed
    today(); medalsWon(true); if (match) match.gains = {}, match.xp = 0, match.from = p.xp; // medals already deserved when they were added to the game
    try { sessionStorage.setItem(SESSION, '1'); } catch { /* private mode */ }
    ev.emit('career:profile', { profile: p });
  }
  const career = {
    get profile() { return profile; },
    get list() { return store.list; },
    get match() { return match; }, // current or last match: { mode, xp, gains: { label: xp }, earned: [challenge or medal], guns: { weapon: its level before }, from: xp before it, over }
    // the menu asks who is playing: first launch, or several profiles on this browser
    get needsChoice() { return !profile; },
    check: (name, self) => store.check(name, self),
    create(raw) { const r = store.check(raw); if (r.name) enter(store.add(r.name)); return r; },
    select(id) { const p = store.list.find(x => x.id === id); if (p) enter(p); },
    rename(raw) { const r = store.check(raw, profile); if (r.name) { profile.name = me.name = r.name; store.save(profile); ev.emit('career:profile', { profile }); } return r; },
    remove(p) { store.remove(p); if (p === profile) { profile = null; me.name = 'Vous'; ev.emit('career:profile', { profile: null }); } },
    // three challenges of the day: { glyph, text, need, done }, and every medal: { ...MEDALS entry, n, tier }
    daily: () => (profile ? today() : []),
    medals() { const t = career.totals(); return MEDALS.map(m => { const n = m.value(profile, t); return { ...m, n, tier: Math.max(tierOf(m, n), profile.medals[m.id] || 0) }; }); },
    // camouflages of a weapon: [{ ...CAMOS entry, text, n, need, won, on }]; the one it wears; wear one of those won (null: none)
    camos: w => CAMOS.map(c => ({ ...c, ...challenge(profile, w, c), won: hasCamo(profile, w, c.id), on: profile?.camos[w]?.on === c.id })),
    camoOf: w => profile?.camos[w]?.on || null,
    wear(w, id) { if (!profile || (id && !hasCamo(profile, w, id))) return; (profile.camos[w] ||= { on: null, won: [] }).on = id; store.save(profile); ev.emit('career:camos', { weapon: w, camo: id }); },
    // calling cards: [{ ...CARDS entry, n, won, on }]; the one worn; wear one of those won
    cards() { const t = career.totals(); return CARDS.map(k => ({ ...k, n: profile ? Math.min(k.need, k.value(profile, t)) : 0, won: !!profile?.cards.won.includes(k.id), on: career.card === k.id })); },
    get card() { return profile?.cards.on || FIRST_CARD; },
    wearCard(id) { if (!profile?.cards.won.includes(id)) return; profile.cards.on = id; store.save(profile); ev.emit('career:cards', { card: id }); },
    // every mode against soldiers added up: zombies die by the hundred and would drown the ratio
    totals(p = profile) {
      const t = blank();
      for (const [m, c] of Object.entries(p?.modes || {})) if (m !== 'zombie') for (const k of COUNTERS) t[k] = MAXED.has(k) ? Math.max(t[k], c[k]) : t[k] + c[k];
      return t;
    },
  };
  ctx.unlocks = createUnlocks(() => profile);
  const { list, last } = store;
  if (last && (list.length === 1 || chosen())) enter(last); else if (list.length === 1) enter(list[0]);
  return career;
}
