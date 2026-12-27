// What the game runs on. PHONE: small touch screen; index.html decides (class `phone` on <html>), because it also sets the
// width of the page there before anything is laid out. TOUCH: the main pointer is a finger (phones and tablets).
const has = typeof document !== 'undefined';
export const PHONE = has && document.documentElement.classList.contains('phone');
export const TOUCH = PHONE || (has && matchMedia('(pointer: coarse)').matches);
export const IOS = has && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
export const STANDALONE = has && (navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
// LITE: the page was killed on this phone while it was on screen (Safari does it without a word when memory runs out, then
// loads the page again): from then on, everything twice smaller. A mark is left while the page is visible, and taken back
// when it is hidden or closed; a mark found at the start means that nothing had the time to take it back.
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } return null; };
if (PHONE && store('nova.alive')) store('nova.lite', '1');
export const LITE = PHONE && (store('nova.lite') === '1' || /[?&]lite\b/.test(location.search));
if (PHONE) {
  const mark = () => store('nova.alive', document.visibilityState === 'visible' ? '1' : null);
  mark(); document.addEventListener('visibilitychange', mark); addEventListener('pageshow', mark); addEventListener('pagehide', () => store('nova.alive', null));
}

// Phones load light copies of the 3D assets, made by the build (scripts/build/phone.mjs): the full ones take 2 GB while loading
const SINGLE = import.meta.env?.MODE === 'single'; // the one-file build has no phone copies
export const assetUrl = url => (PHONE && !SINGLE ? url.replace(/(^|\/)assets\/((?:world|weapons|soldiers|zombies)\/[^?]+\.(?:glb|webp))$/, `$1${LITE ? 'lite' : 'phone'}/assets/$2`) : url);
