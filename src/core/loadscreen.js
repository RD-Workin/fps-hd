// What the loading screen shows while the game gets ready (bar and steps: core/loading.js): the map and the mode about to be played,
// pictures of that map and tips, both changing every BEAT ms. Runs from boot.js, before the game's code is read.
// Pictures: public/assets/ui/loading/<map>-<n>.webp, `-s` = small copy for phones (scripts/menu/shots.cjs). One is downloaded at a
// time and the previous one is taken out: phones are short of memory at that moment.
import { MAP, LS_HUD } from '../world/maps/index.js';
import { MODE_NAMES } from '../game/modeNames.js';
import { PHONE, TOUCH } from './device.js';
import { keyName, savedKeys } from './keybinds.js';
import { tipsFor } from './tips.js';

const BEAT = 7000, PICTURES = 5;

export function startLoadScreen() {
  const root = document.getElementById('loading'), pics = root?.querySelector('.ld-pics'), tip = document.getElementById('ld-tip');
  if (!pics || !tip) return;
  let mode = 'sd'; try { mode = JSON.parse(localStorage.getItem(LS_HUD))?.mode; } catch { /* private mode */ }
  if (!MODE_NAMES[mode]) mode = 'sd';
  document.getElementById('ld-map').textContent = MAP.name;
  document.getElementById('ld-mode').textContent = MODE_NAMES[mode];

  const keys = savedKeys(), tips = tipsFor(mode, MAP.id, !TOUCH); let layout = null;
  navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; }, () => {});
  const say = n => { tip.textContent = tips[n % tips.length].replace(/\{(\w+)\}/g, (_, c) => keyName(keys[c] ?? c, layout)); tip.classList.remove('off'); };
  const first = Math.random() * PICTURES | 0;
  const show = n => {
    const img = new Image(); img.alt = ''; img.fetchPriority = 'high';
    img.src = `${import.meta.env?.BASE_URL ?? './'}assets/ui/loading/${MAP.id}-${(first + n) % PICTURES + 1}${PHONE ? '-s' : ''}.webp`;
    img.decode().then(() => {
      const old = [...pics.children]; pics.append(img); void img.offsetWidth; img.classList.add('on');
      setTimeout(() => old.forEach(o => o.remove()), 1100);
    }, () => {}); // missing or too slow: the one on screen stays
  };

  let n = 0; show(0); say(0);
  const timer = setInterval(() => {
    if (!root.isConnected || root.matches('.out, .err')) { clearInterval(timer); return; }
    n++; show(n); tip.classList.add('off'); setTimeout(() => say(n), 350);
  }, BEAT);
}
