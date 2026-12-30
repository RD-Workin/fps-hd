// Attachments of the bots. Each visit draws four sets per weapon, from a light one to a full one: few enough to stay cheap to draw
// (soldiers/attach3p.js), and a bot keeps his from life to life. What is seen on a weapon is what it does: tuned() gives the bot
// the effects that can be noticed (shots that are not heard, no flash, magazines, reach). His aim stays set by the difficulty.
import { PERK } from '../gear/perks.js';
import { SLOTS, FITS, BIG, NONE, optionsFor, fitAttach, silent, noFlash } from '../weapon/attachments.js';

const ODDS = [{ muzzle: 0.35, optic: 0.6, grip: 0.25, side: 0.1, mag: 0.15 }, { muzzle: 0.5, optic: 0.7, grip: 0.5, side: 0.2, mag: 0.3 }, { muzzle: 0.7, optic: 0.8, grip: 0.7, side: 0.4, mag: 0.5 }, { muzzle: 0.9, optic: 0.95, grip: 0.9, side: 0.6, mag: 0.8 }];
const sets = {}, one = a => a[Math.floor(Math.random() * a.length)];
const setsOf = id => (sets[id] ||= ODDS.map(odds => { const a = { ...NONE }; for (const [s] of SLOTS) { const o = optionsFor(id, s); if (o.length && Math.random() < odds[s]) a[s] = one(o); }
  if (!Object.values(a).some(Boolean)) { const k = one(FITS[id]); for (const [s] of SLOTS) if (optionsFor(id, s).includes(k)) a[s] = k; } return a; }));
// chance: share of the bots of this level who have some (`gear` in skill.js); luck, taste: 0..1, his own for the whole match
export function botAttach(id, chance, luck, taste) {
  if (!FITS[id] || taste >= chance) return null;
  return setsOf(id)[Math.min(3, Math.floor((luck * 0.5 + chance * 0.5) * 4))];
}
// Perks that change the numbers of a weapon (gear/perks.js), on top of its attachments; the others are read where they act
export function perked(st, ids) {
  const mag = ids.includes('pilleur'), aim = ids.includes('visee'); if (!mag && !aim) return st;
  const own = cache.get(st) || cache.set(st, new Map()).get(st), key = `perks|${mag}|${aim}`; if (own.has(key)) return own.get(key);
  const d = { ...st }; if (mag) d.mag = Math.ceil(st.mag * PERK.MAG); if (aim) d.trackTime = st.trackTime * PERK.BOT_AIM;
  own.set(key, d); return d;
}
const cache = new WeakMap();
export function tuned(st, id, att) {
  const a = att && fitAttach(id, att); if (!a) return st;
  const own = cache.get(st) || cache.set(st, new Map()).get(st), key = `${id}|${Object.values(a)}`; if (own.has(key)) return own.get(key);
  const d = { ...st, quiet: silent(a), noFlash: noFlash(a) };
  if (a.mag === 'bigmag') { d.mag = BIG[id]; d.reload *= 1.15; } else if (a.mag === 'fastmag') d.reload *= 0.8; else if (a.mag === 'shells' || a.mag === 'twinmag') d.reload *= 0.75; // (paired: one in two is twice as quick)
  if (a.muzzle === 'barrel') { d.falloffStart *= 1.5; if (d.rangeK) d.rangeK *= 1.15; }
  own.set(key, d); return d;
}
