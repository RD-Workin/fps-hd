// Player profiles kept in this browser: localStorage 'nova.profiles' = { v, last: id, list: [profile] }.
// profile = { id, name, created, played, xp, modes: { <mode>: counters }, weapons: { <id>: { kills, hs, triples, doubles, back, far, air } }, recent: [match],
//   camos: { <weapon>: { won: [camouflage], on: the one worn or null } } (career/camos.js),
//   cards: { won: [card], on: the one worn }, feats: { <what cards.js counts>: n } (career/cards.js),
//   medals: { <id>: tier already paid }, daily: { day, done: [n, n, n], paid, level that morning } } (career/challenges.js)
//   arms, armsSince, killedBy (career/arms.js), maps: { <map>: { matches, wins, kills, deaths } }, finished matches only, without the zombies
const LS = 'nova.profiles';
export const NAME_MIN = 2, NAME_MAX = 16, PROFILES_MAX = 8, RECENT_MAX = 30;
export const COUNTERS = ['matches', 'wins', 'kills', 'deaths', 'assists', 'hs', 'shots', 'hits', 'damage', 'time', 'obj', 'streak', 'wave', 'clean'];
export const MAXED = new Set(['streak', 'wave']); // best values, the others add up
export const blank = () => Object.fromEntries(COUNTERS.map(k => [k, 0]));

export const ARM_COUNTERS = ['kills', 'hs', 'deaths', 'shots', 'hits', 'damage', 'time', 'dist', 'far'], blankArm = () => Object.fromEntries(ARM_COUNTERS.map(k => [k, 0])); // career/arms.js
export const blankMap = () => ({ matches: 0, wins: 0, kills: 0, deaths: 0 });

const num = v => (Number.isFinite(v) && v > 0 ? v : 0);
const obj = v => (v && typeof v === 'object' ? v : {});
// what is read back is never trusted: a damaged entry must not stop the game from starting
function clean(p) {
  if (!p || typeof p.id !== 'string' || typeof p.name !== 'string') return null;
  const modes = {}, weapons = {};
  for (const [m, c] of Object.entries(obj(p.modes))) modes[m] = Object.fromEntries(COUNTERS.map(k => [k, num(c?.[k])]));
  for (const [w, c] of Object.entries(obj(p.weapons))) { const n = weapons[w] = Object.fromEntries(['kills', 'hs', 'triples', 'doubles', 'back', 'far', 'air'].map(k => [k, num(c?.[k])])); n.triples ||= Math.floor(num(c?.streak) / 3); } // streak: best one, kept until 28 Dec. 2026
  const camos = {}; for (const [w, c] of Object.entries(obj(p.camos))) { const won = (Array.isArray(c?.won) ? c.won : []).filter(x => typeof x === 'string'); camos[w] = { won, on: won.includes(c?.on) ? c.on : null }; }
  const medals = {}, d = obj(p.daily); for (const [k, v] of Object.entries(obj(p.medals))) medals[k] = Math.min(4, Math.floor(num(v)));
  const cw = Array.isArray(p.cards?.won) ? p.cards.won.filter(x => typeof x === 'string') : [], cards = { won: cw, on: cw.includes(p.cards?.on) ? p.cards.on : null };
  const feats = Object.fromEntries(Object.entries(obj(p.feats)).map(([k, v]) => [k, num(v)]));
  const recent = Array.isArray(p.recent) ? p.recent.filter(r => r && typeof r === 'object').slice(0, RECENT_MAX) : [];
  const arms = {}, killedBy = {}, maps = {};
  for (const [w, c] of Object.entries(obj(p.arms))) arms[w] = Object.fromEntries(ARM_COUNTERS.map(k => [k, num(c?.[k])]));
  for (const [w, n] of Object.entries(obj(p.killedBy))) killedBy[w] = num(n);
  if (p.maps) for (const [m, c] of Object.entries(obj(p.maps))) maps[m] = Object.fromEntries(Object.keys(blankMap()).map(k => [k, num(c?.[k])]));
  else for (const r of recent) if (r.mode !== 'zombie' && typeof r.map === 'string') { const m = (maps[r.map] ||= blankMap()); m.matches++; if (r.won) m.wins++; m.kills += num(r.kills); m.deaths += num(r.deaths); } // profile from before the maps were counted: its last matches
  return { arms, killedBy, maps, armsSince: num(p.armsSince) || Date.now(), cards, feats, camos, medals, daily: { day: String(d.day || ''), done: [0, 1, 2].map(i => num(d.done?.[i])), paid: !!d.paid, level: num(d.level) }, id: p.id, name: p.name.slice(0, NAME_MAX), created: num(p.created), played: num(p.played), xp: num(p.xp), modes, weapons, recent };
}
function read() {
  try { const d = obj(JSON.parse(localStorage.getItem(LS))); return { last: d.last, list: (Array.isArray(d.list) ? d.list : []).map(clean).filter(Boolean) }; } catch { return null; }
}
function write(data) { try { localStorage.setItem(LS, JSON.stringify({ v: 1, ...data })); return true; } catch { return false; /* private mode or full: the profile lives until the page closes */ } }

export function createStore() {
  const data = read() || { last: null, list: [] };
  // Another tab may have saved since: start from what is stored now and only change the profile concerned.
  const commit = change => { const now = read(); if (now) { change(now); write(now); } };
  const put = p => d => { const i = d.list.findIndex(x => x.id === p.id); if (i < 0) d.list.push(p); else d.list[i] = p; };
  return {
    get list() { return data.list; },
    get last() { return data.list.find(p => p.id === data.last) || null; },
    // -> { name } cleaned, or { error } to show to the player. `self`: profile being renamed
    check(raw, self = null) {
      const name = String(raw ?? '').replace(/\s+/g, ' ').trim();
      if ([...name].length < NAME_MIN) return { error: `Il faut au moins ${NAME_MIN} caractères.` };
      if (name.length > NAME_MAX) return { error: `Pas plus de ${NAME_MAX} caractères.` };
      if (data.list.some(p => p !== self && p.name.toLowerCase() === name.toLowerCase())) return { error: 'Ce pseudo est déjà pris par un autre profil.' };
      return { name };
    },
    add(name) {
      const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, created: Date.now(), played: 0, xp: 0, modes: {}, weapons: {}, arms: {}, armsSince: Date.now(), killedBy: {}, maps: {}, recent: [], camos: {}, cards: { won: [], on: null }, feats: {}, medals: {}, daily: { day: '', done: [0, 0, 0], paid: false, level: 0 } };
      data.list.push(p); commit(put(p)); return p;
    },
    use(p) { data.last = p.id; commit(d => { d.last = p.id; }); },
    save(p) { commit(put(p)); },
    remove(p) { data.list = data.list.filter(x => x !== p); commit(d => { d.list = d.list.filter(x => x.id !== p.id); }); },
  };
}
