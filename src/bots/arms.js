// Weapons handed to the bots.
// Dealt from a shuffled deck rather than drawn one by one, so that even a squad of four shows different silhouettes.
// Same deck for both teams: the mix must not tilt the attack / defence balance.
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Each visit draws the models met on the bots: 8 weapons and 2 scoped rifles out of 20. Everything gets seen from one visit to the
// next, and the video memory (a texture set per model seen up close) stays what it was with 9 primary weapons.
const some = (n, ids) => shuffle([...ids]).slice(0, n);
const RIFLES = some(4, ['rifle', 'kr7', 'c2', 'faucon', 'mistral', 'trident']), SMG = some(2, ['frelon', 'vega', 'guepard', 'rafale', 'vipere', 'murene']), SHOTGUN = some(1, ['brisant', 'tonnerre']), LMG = some(1, ['enclume', 'rempart']);
const DECK = [...RIFLES, ...some(2, RIFLES), ...SMG, ...SHOTGUN, ...LMG];
// second weapon of the classes (classes.js), of the models already met during the visit; two pistols
export const SECOND = { rifle: RIFLES, smg: SMG, pistol: some(2, ['p9', 'g45', 'm50', 'lynx', 'guepe']) };
const AUTO = [...RIFLES, ...LMG]; // against the zombie horde: automatic weapons with reach only
const QUICK = some(1, ['sr3', 'orage'])[0], HEAVY = some(1, ['sniper', 'sniper', 'colosse'])[0];
function dealer(cards) { let deck = []; return () => (deck.length ? deck : (deck = shuffle([...cards]))).pop(); }
const sniper = () => (Math.random() < 0.3 ? QUICK : HEAVY);

// each team usually fields one sniper (sometimes two)
export function armTeams(bots) {
  for (const team of new Set(bots.map(b => b.team))) {
    const next = dealer(DECK);
    shuffle(bots.filter(b => b.team === team)).forEach((b, i) => b.setWeapon?.(Math.random() < (i === 0 ? 0.85 : i === 1 ? 0.2 : 0) ? sniper() : next()));
  }
}
// free for all: about one sniper in six
export function armSolo(bots) { const next = dealer(DECK); for (const b of bots) b.setWeapon?.(Math.random() < 0.16 ? sniper() : next()); }
export function armHorde(bots) { const next = dealer(AUTO); for (const b of bots) b.setWeapon?.(next()); }
