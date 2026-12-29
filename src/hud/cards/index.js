// Calling cards on screen. cardArt(id): the drawing alone, inline SVG, 4:1, as wide as its box.
// Moving parts are plain CSS (cards.css), stopped by `prefers-reduced-motion` and by the class `still` on any parent.
import './cards.css';
import COMBAT from './combat.js';
import MODES from './modes.js';
import MORE from './more.js';
import { svg } from './draw.js';
import { FIRST_CARD } from '../../career/cards.js';

export const ART = { ...COMBAT, ...MODES, ...MORE };
const drawn = {}; // drawings hold no id: the same text serves everywhere
export const cardArt = id => { const k = ART[id] ? id : FIRST_CARD; return (drawn[k] ||= svg(ART[k]())); };
