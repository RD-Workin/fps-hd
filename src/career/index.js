// Career: who is playing (profiles, src/career/store.js), what he does in each match, his XP and level (levels.js).
// ctx.career = { profile, list, needsChoice, create, select, rename, remove, check, totals(), match }. Only listens to the
// bus: the game modes do not know it exists. UI: src/hud/career.js. See docs/decisions/career.md.
import { foes } from '../core/teams.js';
import { WEAPONS } from '../weapon/index.js';
import { MAP } from '../world/maps/index.js';
import { XP, levelOf } from './levels.js';
import { createStore, blank, COUNTERS, MAXED } from './store.js';

const SESSION = 'nova.profileChosen'; // changing map reloads the page: do not ask again who is playing
const chosen = () => { try { return sessionStorage.getItem(SESSION) === '1'; } catch { return false; } };

export function createCareer(ctx) {
  const store = createStore(), ev = ctx.events, me = ctx.player;
  let profile = null, match = null, streak = 0, timeAt = 0, seen = null, seenDamage = 0, seenCaptures = 0;
  const hurt = new Set(); // enemies wounded by the player since their last life: assists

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
    const now = levelOf(profile.xp); if (now.level > before) ev.emit('career:level', now);
  }
  // damage and zones taken are only kept in player.stats, which every mode replaces at the start of a match
  function syncStats() { if (me.stats !== seen) { seen = me.stats; seenDamage = seenCaptures = 0; } return seen; }
  function flush() {
    if (!profile) return;
    if (match) {
      const s = syncStats(), d = s?.damage || 0; count('damage', d - seenDamage); seenDamage = d;
      count('time', ctx.time - timeAt); timeAt = ctx.time; profile.played = Date.now();
    }
    store.save(profile);
  }

  ev.on('round:start', ({ round } = {}) => {
    hurt.clear(); if (round !== 1) return;
    match = { mode: mode(), xp: 0, gains: {}, from: profile?.xp || 0, over: false }; streak = 0; timeAt = ctx.time; seen = null; syncStats();
  });
  ev.on('weapon:fire', () => count('shots'));
  ev.on('weapon:hit', ({ actor, killed, weapon } = {}) => { if (WEAPONS[weapon]) count('hits'); if (!killed) hurt.add(actor); });
  ev.on('actor:killed', ({ killer, victim, headshot, weapon } = {}) => {
    if (!victim || !match || match.over) return;
    if (victim === me) { count('deaths'); streak = 0; } else if (foes(me, victim)) {
      if (killer === me) {
        const w = victim.isZombie ? null : (profile && (profile.weapons[weapon || 'autre'] ||= { kills: 0, hs: 0 }));
        count('kills'); count('streak', ++streak); if (w) w.kills++;
        if (headshot) { count('hs'); if (w) w.hs++; }
        gain('Éliminations', victim.isZombie ? XP.ZOMBIE : XP.KILL + (headshot ? XP.HEADSHOT : 0));
      } else if (hurt.has(victim) && !victim.isZombie) { count('assists'); gain('Assistances', XP.ASSIST); }
    }
    hurt.delete(victim);
  });
  const objective = xp => { count('obj'); gain('Objectifs', xp); };
  for (const [name, xp] of [['bomb:planted', XP.BOMB], ['bomb:defused', XP.BOMB], ['flag:captured', XP.FLAG], ['flag:returned', XP.FLAG_BACK]]) ev.on(name, ({ actor } = {}) => { if (actor === me) objective(xp); });
  ev.on('zone:captured', () => { const n = syncStats()?.captures || 0; if (n > seenCaptures) objective(XP.ZONE); seenCaptures = n; });
  ev.on('zombie:cleared', () => gain('Vagues', XP.WAVE));
  ev.on('match:end', ({ weWon, place, wave, score } = {}) => {
    if (!match || match.over || !profile) return;
    const c = counters(), z = mode() === 'zombie', p = me.stats || {};
    count('matches'); gain('Partie terminée', XP.MATCH);
    if (z) count('wave', wave || 0); else if (weWon) { c.wins++; gain('Victoire', XP.WIN); }
    match.over = true;
    profile.recent.unshift({ at: Date.now(), mode: mode(), map: MAP.id, won: !!weWon, place: place || 0, wave: wave || 0, us: score?.us ?? 0, them: score?.them ?? 0, kills: p.kills || 0, deaths: p.deaths || 0, xp: match.xp });
    profile.recent.length = Math.min(10, profile.recent.length);
    flush(); // nothing more is saved until the next match
  });
  // a match left halfway keeps its kills and XP, but is neither a win nor a defeat
  ev.on('round:end', () => { if (!match?.over) flush(); });
  ev.on('game:paused', () => { if (!match?.over) flush(); });
  addEventListener('pagehide', () => { if (profile && !match?.over) flush(); });

  function enter(p) {
    if (profile && !match?.over) flush();
    profile = p; streak = 0; hurt.clear(); me.name = p.name; store.use(p);
    if (match) { match.xp = 0; match.gains = {}; match.from = p.xp; timeAt = ctx.time; seenDamage = syncStats()?.damage || 0; }
    try { sessionStorage.setItem(SESSION, '1'); } catch { /* private mode */ }
    ev.emit('career:profile', { profile: p });
  }
  const career = {
    get profile() { return profile; },
    get list() { return store.list; },
    get match() { return match; }, // current or last match: { mode, xp, gains: { label: xp }, from: xp before it, over }
    // the menu asks who is playing: first launch, or several profiles on this browser
    get needsChoice() { return !profile; },
    check: (name, self) => store.check(name, self),
    create(raw) { const r = store.check(raw); if (r.name) enter(store.add(r.name)); return r; },
    select(id) { const p = store.list.find(x => x.id === id); if (p) enter(p); },
    rename(raw) { const r = store.check(raw, profile); if (r.name) { profile.name = me.name = r.name; store.save(profile); ev.emit('career:profile', { profile }); } return r; },
    remove(p) { store.remove(p); if (p === profile) { profile = null; me.name = 'Vous'; ev.emit('career:profile', { profile: null }); } },
    // every mode against soldiers added up: zombies die by the hundred and would drown the ratio
    totals(p = profile) {
      const t = blank();
      for (const [m, c] of Object.entries(p?.modes || {})) if (m !== 'zombie') for (const k of COUNTERS) t[k] = MAXED.has(k) ? Math.max(t[k], c[k]) : t[k] + c[k];
      return t;
    },
  };
  const { list, last } = store;
  if (last && (list.length === 1 || chosen())) enter(last); else if (list.length === 1) enter(list[0]);
  return career;
}
