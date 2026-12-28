// Pencils of the calling cards: every drawing is a 480 x 120 SVG strip, thick dark outline and flat colours, no gradient (so no
// id to keep unique) and no file. A shape takes the outline of its group; `N` as last argument removes it.
export const INK = '#17121c', N = 'stroke="none"';
export const p = (d, fill = 'none', x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
export const c = (x, y, r, fill = 'none', a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${a}/>`;
export const e = (x, y, rx, ry, fill = 'none', a = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${a}/>`;
export const r = (x, y, w, h, rx, fill = 'none', a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${a}/>`;
export const g = (s, t = '', a = '') => `<g${t && ` transform="${t}"`} ${a}>${s}</g>`;
// anim: class of cards.css (cf float, cs shake, cr turn, cb blink, cg glide), around the drawing so that a transform inside stays
export const move = (kind, s) => `<g class="${kind}">${s}</g>`;
export const t = (x, y, size, text, fill = '#fff', a = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" stroke-width="${Math.max(3, size / 6)}" paint-order="stroke" text-anchor="middle" ${a}>${text}</text>`;
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join(''), n1 = v => +v.toFixed(1);

// backgrounds
export const sky = (col, more = '') => r(0, 0, 480, 120, 0, col, N) + more;
export const rays = (x, y, a, b, n = 18) => sky(a) + p(list(n, i => { const A = i * 2 * Math.PI / n, B = A + Math.PI / n; return `M${x} ${y}L${n1(x + 520 * Math.cos(A))} ${n1(y + 520 * Math.sin(A))}L${n1(x + 520 * Math.cos(B))} ${n1(y + 520 * Math.sin(B))}Z`; }), b, N);
export const stripes = (a, b, w = 26) => sky(a) + p(list(Math.ceil(600 / w / 2) + 1, i => `M${i * w * 2} 0h${w}l-60 120h-${w}Z`), b, N);
export const dots = (a, b, s = 20) => sky(a) + list(Math.ceil(120 / s) + 1, j => list(Math.ceil(480 / s) + 1, i => c(i * s + (j % 2) * s / 2, j * s, s / 6, b, N)));
export const hills = (col, y = 92, k = 14) => p(`M0 ${y}q60-${k} 120 0t120 0 120 0 120 0V120H0Z`, col, N);
export const floor = (col, y = 96) => r(0, y, 480, 124 - y, 0, col, N);
export const clouds = (col = '#fff', o = 0.75, at = [[60, 28, 1], [400, 24, 1.2], [250, 18, 0.7]]) => at.map(([x, y, k]) => g(p('M-26 8a9 9 0 0 1 4-17 15 15 0 0 1 28-4A11 11 0 0 1 24 8Z', col, `${N} opacity="${o}"`), `translate(${x} ${y}) scale(${k})`)).join('');
export const stars = (n = 26, col = '#fff', seed = 7) => list(n, i => { const a = (i * 97 + seed * 31) % 480, b = (i * 53 + seed * 17) % 104 + 5; return c(a, b, i % 4 ? 1.2 : 2.2, col, N); });
export const confetti = (cols, n = 34, seed = 3) => list(n, i => `<rect x="${(i * 83 + seed * 41) % 480}" y="${(i * 47 + seed * 13) % 118}" width="8" height="4" fill="${cols[i % cols.length]}" transform="rotate(${(i * 67) % 180} ${(i * 83 + seed * 41) % 480} ${(i * 47 + seed * 13) % 118})" ${N}/>`);
export const grass = (y, col, n = 40) => p(list(n, i => `M${i * 12} ${y}l${3 + i % 3} -${7 + i * 5 % 7}l5 ${8 + i * 5 % 7}`), col, `stroke="${col}" stroke-width="2"`);

// faces: two eyes looking at (lx, ly), sizes in the units of the card
export const eyes = (x, y, gap, s, lx = 0, ly = 0, white = '#fff') => [-gap / 2, gap / 2].map(d => c(x + d, y, s, white, 'stroke-width="3"') + c(x + d + lx, y + ly, s * 0.45, INK, N)).join('');
export const beads = (x, y, gap, s = 3.5) => [-gap / 2, gap / 2].map(d => c(x + d, y, s, INK, N) + c(x + d + 1, y - 1.2, s / 3, '#fff', N)).join('');
export const shades = (x, y, w, tilt = 0) => g(p(`M${-w / 2} -4H${w / 2}l-2 7a8 8 0 0 1-15 1L3 -1H-3l-${w / 2 - 17} 5a8 8 0 0 1-15-1Z`, INK) + p(`M${-w / 2 + 6} -1l8 0M7 -1l8 0`, 'none', 'stroke="#fff" stroke-width="2" opacity=".8"'), `translate(${x} ${y}) rotate(${tilt})`);
// soldier's helmet, 0 0 at the middle of its rim, w: width
export const helmet = (x, y, w, col = '#5f7a3c', tilt = 0) => g(p('M-30 0C-32 -26 -16 -36 0 -36S32 -26 30 0Z', col) + p('M-36 0H36', 'none', 'stroke-width="7"') + p('M-20 -12a24 24 0 0 1 8-14M8 -26l9 4M2 -14l10 3M-12 -8l8-2', 'none', 'stroke-width="3" opacity=".45"'), `translate(${x} ${y}) rotate(${tilt}) scale(${n1(w / 72)})`);
export const crown = (x, y, k = 1, tilt = 0) => g(p('M-20 0 -24 -22 -11 -11 0 -27 11 -11 24 -22 20 0Z', '#ffd23f') + c(0, -7, 3, '#e8384f', 'stroke-width="2"'), `translate(${x} ${y}) rotate(${tilt}) scale(${k})`);
export const flame = (x, y, k = 1, a = '#ff7a1a', b = '#ffd23f') => g(p('M0 0C-20 0 -22 -20 -11 -34 -10 -24 -5 -24 -4 -28 -4 -42 4 -50 10 -56 8 -44 22 -34 20 -16 18 -4 10 0 0 0Z', a) + p('M1 -2C-9 -2 -9 -13 0 -24 2 -16 12 -14 9 -6 7 -2 4 -2 1 -2Z', b, N), `translate(${x} ${y}) scale(${k})`);
export const boom = (x, y, R, col, b, n = 12) => { const star = k => 'M' + list(n * 2, i => { const A = i * Math.PI / n, q = (i % 2 ? 0.6 : 1) * R * k; return `${i ? 'L' : ''}${n1(x + Math.cos(A) * q)} ${n1(y + Math.sin(A) * q)}`; }) + 'Z'; return p(star(1), col) + p(star(0.6), b, N); };
export const spark = (x, y, s, col = '#fff') => p(`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`, col, N);
export const bullet = (x, y, k = 1, a = 0) => g(p('M-14 -5H2Q14 -5 16 0 14 5 2 5H-14Z', '#e8a33a') + p('M-8 -5V5', 'none', 'stroke-width="3"'), `translate(${x} ${y}) rotate(${a}) scale(${k})`);
export const target = (x, y, R) => c(x, y, R, '#fff') + c(x, y, R * 0.68, '#e8384f', 'stroke-width="2"') + c(x, y, R * 0.34, '#fff', 'stroke-width="2"');
export const cross = (x, y, R, col = '#e8384f') => c(x, y, R, 'none', `stroke="${col}"`) + p(`M${x} ${y - R - 9}v18M${x} ${y + R + 9}v-18M${x - R - 9} ${y}h18M${x + R + 9} ${y}h-18`, 'none', `stroke="${col}"`);
export const say = (x, y, w, text, size = 18, tail = -1) => p(`M${x - w / 2 + 8} ${y - 15}H${x + w / 2 - 8}q8 0 8 8V${y + 7}q0 8-8 8H${x + tail * (w / 2 - 26) + 9}l${tail * 16} 12 ${-tail * 2} -12H${x - w / 2 + 8}q-8 0-8-8V${y - 7}q0-8 8-8Z`, '#fff', 'stroke-width="3"') + t(x, y + size * 0.34, size, text, INK, N);
export const svg = s => `<svg class="nv-card" viewBox="0 0 480 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none">${s}</g></svg>`;
