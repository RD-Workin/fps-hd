// Insignia of the career, drawn in SVG for this project: one per rank (richer at every rank: metal, chevrons, stars,
// laurels, wings, crown, rays) with the level inside and pips for the levels of the rank, and the medals (four metals).
//   insignia(level)          full drawing, 120 x 120 units     insignia(level, true)   shield alone, for small sizes
//   medal(glyph, tier)       tier 0 (not won) .. 4 (diamond); glyph: GLYPHS key, or a weapon id (hud/weaponicons.js)
import { ITEM_ICONS } from '../gear/items.js';
import { SVG as GEAR, iconFor } from './weaponicons.js';

// metals: light, middle, dark
const METAL = { iron: ['#b9c2c9', '#7a858d', '#3a4248'], bronze: ['#f0b98a', '#a9643a', '#4d2814'], silver: ['#ffffff', '#aebbc6', '#55626d'], gold: ['#fff0b0', '#e0a52c', '#7a4a08'], ice: ['#ffffff', '#9fe6ff', '#3c7fd0'] };
// field of the shield: top, bottom
const FIELD = { slate: ['#434e57', '#232b31'], olive: ['#5f6a45', '#2c3320'], navy: ['#2d5582', '#12253f'], blue: ['#1f86d6', '#0a2f66'], ruby: ['#d13a4c', '#5a0c1c'], violet: ['#7b5cff', '#1d1259'] };
const RANKS = [
  { m: 'iron', f: 'slate' },
  { m: 'iron', f: 'olive', chev: 1 },
  { m: 'bronze', f: 'olive', chev: 2 },
  { m: 'bronze', f: 'olive', chev: 3, rim: 1 },
  { m: 'silver', f: 'navy', chev: 1, stars: 1, rim: 1 },
  { m: 'silver', f: 'navy', chev: 2, stars: 1, rim: 1, wings: 2 },
  { m: 'gold', f: 'navy', stars: 1, rim: 1, laurel: 1 },
  { m: 'gold', f: 'blue', stars: 3, rim: 1, laurel: 1 },
  { m: 'gold', f: 'blue', stars: 3, rim: 1, laurel: 1, wings: 3, sheen: 1 },
  { m: 'gold', f: 'ruby', stars: 3, rim: 1, laurel: 1, wings: 4, rays: 1, sheen: 1 },
  { m: 'ice', trim: 'gold', f: 'violet', crown: 1, rim: 1, laurel: 1, wings: 5, rays: 1, sheen: 1 },
];
let uid = 0; // gradients are referenced by id: one set per drawing, a hidden one would take the others down with it
const lin = (id, c, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${c.map((k, i) => `<stop offset="${i / (c.length - 1)}" stop-color="${k}"/>`).join('')}</linearGradient>`;
const n1 = v => +v.toFixed(1);
const starPath = (x, y, r) => `M${Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.44 : r; return `${n1(x + Math.cos(a) * q)} ${n1(y + Math.sin(a) * q)}`; }).join('L')}Z`;
const both = s => `${s}<g transform="matrix(-1 0 0 1 120 0)">${s}</g>`; // drawn on the left, mirrored on the right
const SHIELD = 'M60 21 88 30V61C88 80 76 91 60 99 44 91 32 80 32 61V30Z', INNER = 'M60 27.5 82 34.6V61C82 76.5 72.6 85.7 60 92.3 47.4 85.7 38 76.5 38 61V34.6Z';

function rays(fill, r0, r1, n) {
  return `<g fill="${fill}" opacity=".55">${Array.from({ length: n }, (_, i) => { const a = i * 2 * Math.PI / n, w = Math.PI / n * 0.55, r = i % 2 ? r1 * 0.86 : r1, p = (t, q) => `${n1(60 + Math.cos(t) * q)} ${n1(60 + Math.sin(t) * q)}`; return `<path d="M${p(a - w, r0)}L${p(a, r)}L${p(a + w, r0)}Z"/>`; }).join('')}</g>`;
}
function wings(n, fill, edge) { // long feathers above, short below
  return both(Array.from({ length: n }, (_, i) => { const y = 38 + i * 8.5, len = 31 - i * 4.2, up = 17 - i * 3.6; return `<path d="M36 ${n1(y)}C${n1(36 - len * 0.5)} ${n1(y - 2)} ${n1(36 - len * 0.85)} ${n1(y - up * 0.6)} ${n1(36 - len)} ${n1(y - up)}C${n1(36 - len * 0.98)} ${n1(y + 2)} ${n1(36 - len * 0.55)} ${n1(y + 9)} 36 ${n1(y + 9.5)}Z" fill="${fill}" stroke="${edge}" stroke-width=".9"/>`; }).reverse().join(''));
}
function laurel(fill, edge, R = 45) {
  return both(`<path d="M56 105A${R} ${R} 0 0 1 17.5 48" fill="none" stroke="${edge}" stroke-width="1.6"/>` + Array.from({ length: 8 }, (_, i) => { const a = (102 + i * 12.5) * Math.PI / 180, out = i % 2 ? 3.6 : -3.6, x = 60 + Math.cos(a) * (R + out), y = 60 + Math.sin(a) * (R + out); return `<ellipse cx="${n1(x)}" cy="${n1(y)}" rx="6.4" ry="2.7" transform="rotate(${n1(102 + i * 12.5 + 90 + (i % 2 ? -28 : 28))} ${n1(x)} ${n1(y)})" fill="${fill}" stroke="${edge}" stroke-width=".6"/>`; }).join(''));
}

export function insignia(level, small = false) {
  const R = RANKS[Math.min(RANKS.length - 1, Math.floor(level / 5))], id = `nvi${uid++}`, M = METAL[R.m], T = METAL[R.trim || R.m], u = k => `url(#${id}${k})`;
  let back = '', front = '';
  if (!small) {
    if (R.rays) back += rays(u('t'), 30, 59, 28);
    if (R.wings) back += wings(R.wings, u('m'), M[2]);
    if (R.laurel) back += laurel(u('t'), T[2]);
    if (R.crown) front += `<path d="M42 20 39 5l10 7L60 1l11 11 10-7-3 15Z" fill="${u('t')}" stroke="${T[2]}" stroke-width="1"/><circle cx="60" cy="14" r="2.6" fill="#ff5a78"/><circle cx="49" cy="16" r="1.7" fill="#9fe6ff"/><circle cx="71" cy="16" r="1.7" fill="#9fe6ff"/>`;
    const s = R.stars || 0; front += (s === 1 ? [[60, 20, 9]] : s === 3 ? [[60, 17, 9], [41, 24, 6.5], [79, 24, 6.5]] : []).map(a => `<path d="${starPath(...a)}" fill="${u('t')}" stroke="${T[2]}" stroke-width="1"/>`).join('');
    const k = level % 5; for (let i = 0; i < 4 && level < 50; i++) front += `<path d="M${45 + i * 10} 111l3.6 4-3.6 4-3.6-4Z" fill="${i < k ? u('t') : 'rgba(255,255,255,.16)'}"/>`;
  }
  for (let i = 0; i < (small ? 0 : R.chev || 0); i++) front += `<path d="M${44 + i * 2.5} ${66 + i * 6}l${16 - i * 2.5} 6 ${16 - i * 2.5}-6" fill="none" stroke="${u('m')}" stroke-width="3.6"/>`;
  const ny = small ? 73 : R.chev ? 61 : 71;
  return `<svg class="nv-ins${R.sheen ? ' sheen' : ''}" viewBox="${small ? '28 17 64 86' : '0 0 120 120'}" aria-hidden="true"><defs>${lin(id + 'm', M, 0.35)}${lin(id + 't', T, 0.35)}${lin(id + 'f', FIELD[R.f])}<clipPath id="${id}c"><path d="${SHIELD}"/></clipPath></defs>${back}` +
    `<path d="${SHIELD}" fill="${u('m')}" stroke="${M[2]}" stroke-width="1.2"/><path d="${INNER}" fill="${u('f')}" stroke="${M[2]}" stroke-width="1"/>` +
    (R.rim ? `<path d="${INNER}" fill="none" stroke="${T[0]}" stroke-width="1.3" transform="translate(60 60) scale(.88) translate(-60 -60)" opacity=".75"/>` : '') +
    `<path d="M38 34.6 60 27.5 82 34.6V50C68 44 52 44 38 54Z" fill="#fff" opacity=".13"/>${front}` +
    `<text x="60" y="${ny}" text-anchor="middle" font-size="${small ? 38 : 31}" fill="#fff" stroke="rgba(0,0,0,.55)" stroke-width="3" paint-order="stroke">${level}</text>` +
    (R.sheen ? `<g clip-path="${u('c')}"><path class="sh" d="M20 10h14L14 110H0Z" fill="#fff" opacity=".34"/></g>` : '') + '</svg>';
}

// glyphs drawn in a 48 x 48 box, filled with currentColor
const st = 'fill="none" stroke="currentColor" stroke-width="4"';
const inner = svg => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
const GLYPHS = {
  kills: '<path fill-rule="evenodd" d="M24 5C13 5 6 12 6 22c0 6 3 10 7 12v6c0 2 1 3 3 3h16c2 0 3-1 3-3v-6c4-2 7-6 7-12C42 12 35 5 24 5ZM16 19a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm16 0a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm-8 10 3 6h-6Z"/>',
  hs: `<circle cx="24" cy="24" r="14" ${st}/><circle cx="24" cy="24" r="4.5"/><path d="M24 2v12M24 34v12M2 24h12M34 24h12" ${st}/>`,
  assists: '<circle cx="15" cy="13" r="7"/><circle cx="33" cy="13" r="7"/><path d="M4 42V30c0-5 3-8 8-8h6c3 0 5 1 6 3 1-2 3-3 6-3h6c5 0 8 3 8 8v12H26V32h-4v10Z"/>',
  streak: '<path d="M27 2c2 9 14 14 14 27 0 10-7 17-17 17S7 39 7 29c0-7 4-11 7-15 1 4 2 6 5 7 0-8 3-14 8-19Zm-3 24c-3 4-6 6-6 10s3 6 6 6 6-2 6-6-3-6-6-10Z" fill-rule="evenodd"/>',
  obj: '<path d="M10 4h5v40h-5zM17 6h24l-7 9 7 9H17z"/>',
  wins: '<path d="M13 5h22v4h8c0 9-3 15-11 16-1 3-3 4-5 5v7h8v6H13v-6h8v-7c-2-1-4-2-5-5C8 24 5 18 5 9h8Zm0 8H9c1 4 2 6 5 7-1-2-1-4-1-7Zm22 0c0 3 0 5-1 7 3-1 4-3 5-7Z" fill-rule="evenodd"/>',
  clean: '<path fill-rule="evenodd" d="M24 3 42 9v14c0 11-7 18-18 22C13 41 6 34 6 23V9Zm-3 29 15-15-4-4-11 11-5-5-4 4Z"/>',
  sd: '<path d="M15 12V6h18v6h11v28H4V12Zm4 0h10v-2H19ZM10 18v9h18v-9Zm26 1a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM10 32v3h28v-3Z" fill-rule="evenodd"/>',
  tdm: `<path d="M8 6 34 32M40 6 14 32" ${st}/><path d="m4 32 12 12-4 2-4-4-4 4-2-2 4-4-4-4Zm40 0L32 44l4 2 4-4 4 4 2-2-4-4 4-4Z"/>`,
  dom: '<path d="M24 2 38 26H10Z"/><path d="m12 29 10 17H2Zm24 0 10 17H26Z"/>',
  ctf: '<path d="M9 3h5v42H9z"/><path d="M16 6c9-5 14 5 25 0v20c-11 5-16-5-25 0Z"/>',
  esc: '<path d="M20 18h8l9 27h-7l-2-7h-8l-2 7h-7Zm4 7-2 7h4Z" fill-rule="evenodd"/><circle cx="24" cy="12" r="4"/><path d="M13 2a15 15 0 0 0 0 20M35 2a15 15 0 0 1 0 20" fill="none" stroke="currentColor" stroke-width="4"/>',
  ffa: `<circle cx="24" cy="24" r="7"/><path d="M24 2l5 9h-10ZM24 46l5-9h-10ZM2 24l9-5v10ZM46 24l-9-5v10Z"/>`,
  gun: '<path d="M4 44V32h10V22h10V12h10V3h10v41Z"/>',
  zombie: '<path fill-rule="evenodd" d="M12 46V31L4 20l5-3 6 7V7h5v13h2V2h5v18h2V5h5v17l4-7 5 2-6 15v14Z"/>',
  frag: `<g transform="translate(-49.5 -9) scale(1.5)">${GEAR.frag}</g>`,
  sticky: `<g transform="translate(8 2) scale(1.8)">${inner(ITEM_ICONS.sticky)}</g>`, claymore: `<g transform="translate(8 2) scale(1.8)">${inner(ITEM_ICONS.claymore)}</g>`,
  strike: `<circle cx="24" cy="29" r="15" ${st}/><path d="M24 2 31 14H27V31H21V14H17Z"/>`,
};
const TIERS = [null, METAL.bronze, METAL.silver, METAL.gold, METAL.ice];
export function medal(glyph, tier = 0) {
  const id = `nvm${uid++}`, M = TIERS[tier], u = k => `url(#${id}${k})`, own = GLYPHS[glyph];
  const g = own ? `<g transform="translate(39 39) scale(.875)">${own}</g>` : `<g transform="translate(28 46.5) scale(.64)">${GEAR[glyph] || iconFor(glyph).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
  if (!M) return `<svg class="nv-medal off" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="40" fill="rgba(224,234,244,.07)" stroke="currentColor" stroke-opacity=".35" stroke-width="2"/><g fill="currentColor" opacity=".5">${g}</g></svg>`;
  const teeth = tier < 2 ? '' : `<path d="M${Array.from({ length: 48 }, (_, i) => { const a = i * Math.PI / 24, r = i % 2 ? 41 : 45.5; return `${n1(60 + Math.cos(a) * r)} ${n1(60 + Math.sin(a) * r)}`; }).join('L')}Z" fill="${u('m')}" stroke="${M[2]}" stroke-width="1"/>`;
  return `<svg class="nv-medal t${tier}" viewBox="0 0 120 120" aria-hidden="true"><defs>${lin(id + 'm', M, 0.5)}${lin(id + 'i', [M[1], M[2]], 0.3)}</defs>` +
    `${tier === 4 ? rays(u('m'), 40, 59, 24) : ''}${tier >= 3 ? laurel(tier === 4 ? METAL.gold[1] : u('m'), tier === 4 ? METAL.gold[2] : M[2], 50) : ''}${teeth}<circle cx="60" cy="60" r="40" fill="${u('m')}" stroke="${M[2]}" stroke-width="1.2"/>` +
    `<circle cx="60" cy="60" r="33.5" fill="${u('i')}" stroke="${M[0]}" stroke-opacity=".7" stroke-width="1"/><g fill="#fff" color="#fff" style="filter:drop-shadow(0 1.5px 0 rgba(0,0,0,.45))">${g}</g></svg>`;
}
