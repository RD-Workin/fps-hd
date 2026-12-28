// How a bot plays the weapon he holds. The team brain decides WHAT he does (site, bomb, zone, flag, relay) and never asks his
// weapon; the weapon only decides HOW: which street, which of the posts to fill, where in the column, and how he fights.
// `onDuty`: the objective is in his hands or the clock is running out, nothing below applies. See docs/decisions/bots.md.
// How many bots do it: `craft` in skill.js (a recruit seldom, a veteran always), drawn once per life.
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// open: cost of open ground on his way (+ keeps to the narrow streets, - prefers the long ones) · front: place in the column, first to last
// inside: m added to his distance when somebody has to stand on the objective among several (the others cover) · home: same for staying to guard
// view: [least, most] length of the sight line of a post that suits him (m), and how much a metre off counts · posts: x chance to go and hold one
// duel: 'rush' closes in, 'press' comes nearer when the enemy is busy, 'anchor' fires crouched, 'scope' stops to shoot then changes place
// best: m from which the duel style starts · chase: m up to which he goes after an enemy out of sight · watch: s he keeps aiming there instead
export const STYLES = {
  rifle: { open: 0, front: 1, inside: 0, home: 0, view: null, posts: 1, duel: null, chase: Infinity, watch: 0 },
  smg: { open: 0.45, front: 0.5, inside: -3, home: 6, view: [0, 18, 0.4], posts: 0.7, duel: 'press', best: 13, chase: 22, watch: 0 },
  shotgun: { open: 1, front: 0.5, inside: -5, home: 0, view: [0, 12, 0.8], posts: 0.7, duel: 'rush', best: 8, chase: 16, watch: 0 },
  lmg: { open: 0, front: 2, inside: 4, home: -8, view: [18, 99, 0.5], posts: 1.3, duel: 'anchor', best: 12, chase: 14, watch: 2.5 },
  sniper: { open: -0.35, front: 3, inside: 7, home: -8, view: [28, 99, 0.7], posts: 1.8, duel: 'scope', best: 12, chase: 0, watch: 2.2 },
};
export const familyOf = def => (def?.cat === 'heavy' ? (def.bot?.shotgun ? 'shotgun' : 'lmg') : def?.cat === 'smg' || def?.cat === 'pistol' ? 'smg' : def?.cat === 'sniper' ? 'sniper' : 'rifle');

// The objective is his own job right now, or the round is about to be lost: he plays it like anybody else.
export function onDuty(b) {
  const g = b.goal, G = b.ctx.game; if (b.hasBomb || b.hasFlag || g?.use || g?.push || g?.noHunt) return true;
  if (G?.mode !== 'sd') return false;
  const planted = G.bomb?.state === 'planted';
  return b.team === 'DEF' ? planted : !planted && (G.roundTimeLeft ?? 99) < 40;
}

// m added to the distance of a post that does not suit his weapon. The posts to fill are the same, only who takes which changes.
export function misfit(b, post, reach = 1) {
  const v = b.style?.view; if (!v || !post.look) return 0;
  const near = hd(post, post.look), far = post.far ? hd(post, post.far) : near;
  return (Math.max(0, v[0] * reach - far) + Math.max(0, near - v[1] * Math.max(0.8, reach))) * v[2];
}

// Free ground around a point, from -1 (alley) to 1 (square), 0 = the average of the map: mean length of 16 lines on the nav grid, 40 m at
// most. One value per block of 2 m, for the whole map at once (at load, index.js).
const maps = new WeakMap(), DIRS = Array.from({ length: 16 }, (_, i) => [Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
function free(nav, x, z) {
  let s = 0; for (const [c, k] of DIRS) { let d = 1; while (d < 40) { const j = nav.index(x + c * d, z + k * d); if (j < 0 || nav.blocked[j]) break; d++; } s += d; }
  return s / 16;
}
export function openMap(nav) {
  let M = maps.get(nav); if (M) return M;
  const n = Math.max(1, Math.round(2 / nav.cell)), w = Math.ceil(nav.w / n), h = Math.ceil(nav.h / n), v = new Float32Array(w * h); let sum = 0, cnt = 0;
  for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) {
    let at = -1; for (let k = 0; k < n * n && at < 0; k++) { const i = Math.min(nav.h - 1, z * n + (k / n | 0)) * nav.w + Math.min(nav.w - 1, x * n + k % n); if (!nav.blocked[i]) at = i; }
    if (at >= 0) { sum += v[z * w + x] = free(nav, nav.centerX(at), nav.centerZ(at)); cnt++; }
  }
  const avg = sum / Math.max(1, cnt) || 1; for (let i = 0; i < v.length; i++) v[i] = v[i] ? Math.max(-1, Math.min(1, v[i] / avg - 1)) : 0;
  // the same for the path search: open ground costs a short weapon up to 2.5 times the distance. `soft`: see nav.js, pathcache.js
  const pen = new Float32Array(nav.w * nav.h); for (let i = 0; i < pen.length; i++) pen[i] = Math.max(0, v[(((i / nav.w) | 0) / n | 0) * w + ((i % nav.w) / n | 0)]) * 1.5; pen.soft = true;
  maps.set(nav, M = { v, w, n, pen }); return M;
}
export function openness(nav, x, z) { const M = openMap(nav), i = nav.index(x, z); return i < 0 ? 0 : M.v[(((i / nav.w) | 0) / M.n | 0) * M.w + ((i % nav.w) / M.n | 0)]; }
// average of the points of a street ([[x, z], ...])
export function streetOpen(nav, route) { let s = 0; for (const [x, z] of route) s += openness(nav, x, z); return s / Math.max(1, route.length); }
