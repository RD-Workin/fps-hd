// What the game runs on. PHONE: small touch screen; index.html decides (class `phone` on <html>), because it also sets the
// width of the page there before anything is laid out. TOUCH: the main pointer is a finger (phones and tablets).
const has = typeof document !== 'undefined';
export const PHONE = has && document.documentElement.classList.contains('phone');
export const TOUCH = PHONE || (has && matchMedia('(pointer: coarse)').matches);
export const IOS = has && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
export const STANDALONE = has && (navigator.standalone === true || matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches);
