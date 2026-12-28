// A lobby: who is there, and the vote for the map. No DOM, no network: bots take every place but the player's, and they do not vote. To play
// online later, the arrivals have to come from a server and counts() has to add the votes of the others; the screen (hud/lobby.js) only reads this object.
//   phase 'vote' (players come in; the first vote starts the clock) > 'chosen' (map settled, the teams are made and shown, countdown) > 'ready' (the map loads) > 'match'
import { createIdentities } from './identity.js';

export const VOTE = 10, SHOWN = 8;

// h: lineup() -> [{ seat, side: 'us' | 'them' | 'all', lv, draw }] bots wanted by the settings (draw: the side only counts places, the teams are
// drawn at random; otherwise the player has made them, page « Avancé », and the screen shows them just the same), maps() -> ids that can be voted, me() -> pseudonym
// of the player, on(what: 'phase' | 'players' | 'vote' | 'second'), rnd: tests
export function createLobby({ mode, lineup, maps, me, on = () => {}, rnd = Math.random }) {
  const pick = a => a[rnd() * a.length | 0], who = createIdentities(rnd);
  let sides = new Map(); // seat -> side drawn for this match
  let here = [], wait = 0, second = -1; // here: seats, in the order they came
  const L = { mode, phase: 'vote', left: VOTE, mine: null, map: null, last: null }; // last: the match just played, { map, won, list: [{ name, me, kills, deaths, score }] best first }
  // the settings, with the teams of this match
  function crew() {
    const all = lineup(); if (!all[0]?.draw) return all;
    const us = all.filter(b => b.side === 'us').length, ok = sides.size === all.length && all.every(b => sides.has(b.seat)) && [...sides.values()].filter(s => s === 'us').length === us;
    if (!ok) { const left = all.map(b => b.side); sides = new Map(all.map(b => [b.seat, left.splice(rnd() * left.length | 0, 1)[0]])); }
    return all.map(b => ({ ...b, side: sides.get(b.seat) }));
  }
  const bot = b => ({ ...who.of(b.seat, b.lv, me()), side: b.side }), missing = () => { const s = new Set(here); return lineup().filter(b => !s.has(b.seat)); };

  function join() {
    const b = pick(missing()); if (!b) return false;
    here.push(b.seat); return true;
  }
  function startVote() { L.phase = 'vote'; L.left = VOTE; L.mine = null; on('phase'); }
  function close() {
    while (join());
    const n = L.counts(), ids = maps(), top = Math.max(...ids.map(m => n[m])); // a tie is drawn
    L.map = pick(ids.filter(m => n[m] === top)); L.phase = 'chosen'; L.left = SHOWN; on('phase');
  }

  return Object.defineProperties(L, Object.getOwnPropertyDescriptors({ // not Object.assign: it would read the getters once and for all
    /** bots who are there: { seat, side, skill, name, level, luck, camo } */
    players() { const by = new Map(crew().map(b => [b.seat, b])); return here.filter(s => by.has(s)).map(s => bot(by.get(s))); },
    get size() { return lineup().length + 1; },
    get missing() { return missing().length; },
    counts() { return Object.fromEntries(maps().map(m => [m, L.mine === m ? 1 : 0])); },
    vote(map) { if (L.phase !== 'vote' || !maps().includes(map) || L.mine === map) return; L.mine = map; on('vote'); },
    /** the settings have changed: fewer players, other ones, a map that is too small now */
    sync() {
      const seats = new Set(lineup().map(b => b.seat)), ids = maps(); here = here.filter(s => seats.has(s));
      if (L.phase === 'vote' && L.mine !== null && !ids.includes(L.mine)) startVote(); // nobody has voted any more: the clock waits again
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
      if (L.phase === 'vote' && L.mine === null) return;
      L.left -= dt;
      if (L.left <= 0) { if (L.phase === 'vote') close(); else { L.phase = 'ready'; on('phase'); } return; }
      const s = Math.ceil(L.left); if (s !== second) { second = s; on('second'); }
    },
    /** after a match: the same players, new teams, and the vote is open again. The ranking stays as long as the lobby does */
    again(last = null) { L.last = last; sides = new Map(); L.map = null; wait = 1; startVote(); },
    /** for the game: the bots of each side (game/roster.js), and how well each one plays (bots/index.js) */
    roster() { const all = crew().map(bot), of = side => all.filter(w => w.side === side); return all[0]?.side === 'all' ? { all } : { us: of('us'), them: of('them') }; },
    levels: () => Object.fromEntries(lineup().map(b => [b.seat, who.skill(b.seat, b.lv)])),
    alias: (seat, lv) => who.of(seat, lv, me()).name,
    // kept while the page reloads: the map comes in, or goes out
    save: () => ({ mode: L.mode, map: L.map, here, sides: [...sides], last: L.last, who: who.save() }),
    load(s) { here = s.here; sides = new Map(s.sides); L.last = s.last; who.load(s.who); if (s.map) { L.map = s.map; L.phase = 'ready'; while (join()); } }, // without a map: the vote is open
  }));
}
