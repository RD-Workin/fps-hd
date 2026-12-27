// Tabs of the page of a weapon (Classes > the weapon). Each one is a file of this folder:
//   { id, name, ready(ctx, weapon)?, note(ctx, weapon)?, render(box, { ctx, weapon, index, changed, show }) }
//   box: what to fill (emptied before each call) · weapon: its id · index: the class · changed(): redraws the page after a choice
//   show(camo): the weapon in 3D above wears this camouflage, null = none (preview.js) · note: small text beside the name of the tab
// A tab whose ready() is false is not shown.
import { attach } from './attach.js';
import { camo } from './camo.js';

export const TABS = [attach, camo];

// Padlock of something not earned yet, null when it can be used. type: 'weapon' | 'attach' | 'camo' | 'item' (career/unlocks)
export const lockOf = (ctx, type, id, weapon) => ctx.unlocks?.lock?.(type, id, weapon) || null;
const PAD = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7V5a4 4 0 0 1 8 0v2h1v8H3V7zm2 0h4V5a2 2 0 0 0-4 0z"/></svg>';
// the same in a sentence, for the description
export const lockLine = lock => (lock ? `<p class="nv-lock">${PAD}Se débloque au niveau ${lock.need}. Vous êtes au niveau ${lock.have}.</p>` : '');
export const lockTag = lock => (lock ? `<span class="nv-lock">${PAD}${lock.text}</span>` : '');
