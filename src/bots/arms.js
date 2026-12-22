// Weapons handed to the bots outside Compétitif (there they come from their purchases, game/comp.js).
// Dealt from a shuffled deck rather than drawn one by one, so that even a squad of four shows different silhouettes.
// Same deck for both teams: the mix must not tilt the attack / defence balance.
const DECK = ['rifle', 'kr7', 'c2', 'rifle', 'kr7', 'c2', 'frelon', 'vega', 'brisant', 'enclume'];
const AUTO = ['rifle', 'kr7', 'c2', 'enclume']; // against the zombie horde: automatic weapons with reach only

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function dealer(cards) { let deck = []; return () => (deck.length ? deck : (deck = shuffle([...cards]))).pop(); }
const sniper = () => (Math.random() < 0.3 ? 'sr3' : 'sniper');

// each team usually fields one sniper (sometimes two)
export function armTeams(bots) {
  for (const team of ['ATK', 'DEF']) {
    const next = dealer(DECK);
    shuffle(bots.filter(b => b.team === team)).forEach((b, i) => b.setWeapon?.(Math.random() < (i === 0 ? 0.85 : i === 1 ? 0.2 : 0) ? sniper() : next()));
  }
}
// free for all: about one sniper in six
export function armSolo(bots) { const next = dealer(DECK); for (const b of bots) b.setWeapon?.(Math.random() < 0.16 ? sniper() : next()); }
export function armHorde(bots) { const next = dealer(AUTO); for (const b of bots) b.setWeapon?.(next()); }
