// A lobby: who is there, and the vote for the map. No DOM, no network: bots take every place but the player's. To play online later,
// the arrivals and the votes made up here have to come from a server; the screen (hud/lobby.js) only reads this object.
//   phase 'search' (players come in) > 'vote' (they still can) > 'chosen' (the result is shown) > 'ready' (map loaded) > 'match'
import { createIdentities } from './identity.js';

export const VOTE = 20, SHOWN = 3;

// h: lineup() -> [{ seat, side: 'us' | 'them' | 'all', lv }] bots wanted by the settings, maps() -> ids that can be voted, me() -> pseudonym
// of the player, on(what: 'phase' | 'players' | 'vote' | 'second'), rnd: tests
export function createLobby({ mode, lineup, maps, me, on = () => {}, rnd = Math.random }) {
  const pick = a => a[rnd() * a.length | 0], who = createIdentities(rnd), votes = new Map(); // seat -> map
  let here = [], wait = 0, second = -1, at = new Map(); // here: seats, in the order they came; at: seconds left when each one votes
  const L = { mode, phase: 'search', left: 0, mine: null, map: null };
  const bot = b => ({ ...who.of(b.seat, b.lv, me()), side: b.side }), missing = () => { const s = new Set(here); return lineup().filter(b => !s.has(b.seat)); };

  function join() {
    const b = pick(missing()); if (!b) return false;
    here.push(b.seat); at.set(b.seat, L.phase === 'vote' ? L.left - 1 - rnd() * 4 : VOTE - 2 - rnd() * 9); return true;
  }
  function startVote() { L.phase = 'vote'; L.left = VOTE; L.mine = null; votes.clear(); on('phase'); }
  function close() {
    while (join());
    const n = L.counts(), ids = maps(), top = Math.max(...ids.map(m => n[m])); // a tie is drawn
    L.map = pick(ids.filter(m => n[m] === top)); L.phase = 'chosen'; L.left = SHOWN; on('phase');
  }

  return Object.assign(L, {
    /** bots who are there: { seat, side, skill, name, level, luck, camo, vote } */
    players() { const by = new Map(lineup().map(b => [b.seat, b])); return here.filter(s => by.has(s)).map(s => ({ ...bot(by.get(s)), vote: votes.get(s) ?? null })); },
    get size() { return lineup().length + 1; },
    get missing() { return missing().length; },
    counts() { const n = {}, seats = new Set(lineup().map(b => b.seat)); for (const m of maps()) n[m] = L.mine === m ? 1 : 0; for (const s of here) if (seats.has(s) && votes.get(s) in n) n[votes.get(s)]++; return n; },
    vote(map) { if (L.phase !== 'vote' || !maps().includes(map) || L.mine === map) return; L.mine = map; on('vote'); },
    /** the settings have changed: fewer players, other ones, a map that is too small now */
    sync() {
      const seats = new Set(lineup().map(b => b.seat)), ids = maps(); here = here.filter(s => seats.has(s));
      if (!ids.includes(L.mine)) L.mine = null; for (const [s, m] of votes) if (!ids.includes(m)) votes.delete(s);
      if (L.phase === 'ready') while (join()); // too late to wait for anybody
      if (L.phase === 'chosen' && !ids.includes(L.map)) startVote();
      on('phase');
    },
    tick(dt) {
      if (L.phase === 'ready' || L.phase === 'match') return;
      if (L.phase !== 'chosen' && (wait -= dt) <= 0) { // about six seconds to fill any lobby
        let n = 0; const pace = 6 / L.size; while (wait <= 0) { wait += pace * (0.4 + rnd() * 1.2); if (join()) n++; else { wait = 0.5; break; } }
        if (n) on('players');
      }
      if (L.phase === 'search') { if (here.length + 1 >= L.size / 2) startVote(); return; }
      L.left -= dt;
      if (L.phase === 'vote') {
        const ids = maps(); let news = false;
        for (const s of here) if (!votes.has(s) && L.left <= at.get(s)) { votes.set(s, pick(ids)); news = true; }
        if (news) on('vote');
        if (L.mine !== null && !missing().length && here.every(s => votes.has(s))) L.left = Math.min(L.left, 3); // nobody left to wait for
        if (L.left <= 0) { close(); return; }
      } else if (L.left <= 0) { L.phase = 'ready'; on('phase'); return; }
      const s = Math.ceil(L.left); if (s !== second) { second = s; on('second'); }
    },
    /** after a match: a few leave, others come in their place, and the vote starts again */
    again() { here = here.filter(s => { if (rnd() > 0.25) return true; who.renew(s); return false; }); at = new Map(here.map(s => [s, VOTE - 2 - rnd() * 9])); votes.clear(); L.mine = L.map = null; L.phase = 'search'; wait = 1; on('phase'); },
    /** for the game: the bots of each side (game/roster.js), and how well each one plays (bots/index.js) */
    roster() { const all = lineup().map(bot), of = side => all.filter(w => w.side === side); return all[0]?.side === 'all' ? { all } : { us: of('us'), them: of('them') }; },
    levels: () => Object.fromEntries(lineup().map(b => [b.seat, who.skill(b.seat, b.lv)])),
    alias: (seat, lv) => who.of(seat, lv, me()).name,
    // kept over the reload that loads another map
    save: () => ({ mode: L.mode, map: L.map, here, who: who.save() }),
    load(s) { here = s.here; who.load(s.who); L.map = s.map; L.phase = 'ready'; while (join()); },
  });
}
