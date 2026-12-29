// Look of the camouflages (career/camos.js): tiling patterns painted here on a canvas the first time they are needed (no file to load),
// projected on the weapon from its three sides in the model's own space, so that a pattern runs across the parts and needs no UV.
// The weapon keeps its relief, its worn edges and the light and dark of its own texture. Lenses, scopes and magazines stay bare.
//  setCamo(vm, id)      first person kit already dressed by hdskin.js (null = bare again)
//  setBlade(group, id)  either knife (BLADE: its painted materials) · camoFor(ctx, actor, weapon): what an actor wears on it
//  camoModel(L, w, id)  whole HD model for the menu preview · camo3p(t, id) template of weapons3p.js · swatch(id) small picture
import * as THREE from 'three';

const N = 512;
// size: length of a tile (m). metal, rough: finish. glow: light of the saturated colours. facet: cut like a gem. drift: moving stars
const LOOK = {
  desert: { size: 0.24, rough: 0.8 }, foret: { size: 0.24, rough: 0.8 }, urbain: { size: 0.2, rough: 0.75 }, arctique: { size: 0.24, rough: 0.6 },
  tigre: { size: 0.2, rough: 0.55 }, cranes: { size: 0.13, rough: 0.6 }, braise: { size: 0.2, rough: 0.7, glow: 2.2 },
  ecailles: { size: 0.11, rough: 0.35, metal: 0.55 }, cerisier: { size: 0.2, rough: 0.4 }, ruche: { size: 0.13, rough: 0.4, metal: 0.4, glow: 0.7 },
  carbone: { size: 0.045, rough: 0.28, metal: 0.4 }, foudre: { size: 0.24, rough: 0.4, metal: 0.3, glow: 2.4 },
  relief: { size: 0.2, rough: 0.55 }, aurore: { size: 0.26, rough: 0.3, metal: 0.35, glow: 1.1 },
  or: { size: 0.3, rough: 0.2, metal: 1 }, diamant: { size: 0.085, rough: 0.07, metal: 1, facet: true }, nova: { size: 0.3, rough: 0.25, metal: 0.5, glow: 1.5, drift: true },
};

// ---------------------------------------------------------------- patterns (all tile)
const rng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// fractal noise over the tile, 0..1. fx, fy: cells across the tile
function noise(seed, fx, fy = fx, oct = 4) {
  const out = new Float32Array(N * N); let amp = 1, sum = 0;
  for (let o = 0; o < oct; o++, amp /= 2, fx *= 2, fy *= 2) {
    const r = rng(seed + o * 97), g = Float32Array.from({ length: fx * fy }, r); sum += amp;
    for (let y = 0; y < N; y++) {
      const v = y / N * fy, j = Math.floor(v), b = v - j, sb = b * b * (3 - 2 * b), r0 = j * fx, r1 = (j + 1) % fy * fx;
      for (let x = 0; x < N; x++) {
        const u = x / N * fx, i = Math.floor(u), a = u - i, sa = a * a * (3 - 2 * a), i1 = (i + 1) % fx;
        out[y * N + x] += amp * ((g[r0 + i] * (1 - sa) + g[r0 + i1] * sa) * (1 - sb) + (g[r1 + i] * (1 - sa) + g[r1 + i1] * sa) * sb);
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}
const rgb = h => [h >> 16, h >> 8 & 255, h & 255];
function pixels(x, f) { const d = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const c = f(i % N, i / N | 0, i); d.data[i * 4] = c[0]; d.data[i * 4 + 1] = c[1]; d.data[i * 4 + 2] = c[2]; d.data[i * 4 + 3] = 255; } x.putImageData(d, 0, 0); }
// patches of flat colour, one noise per colour on top of the previous ones. cell: side of the square pixels, 0 = smooth edges
function patches(x, seed, colors, { fx = 4, fy = 4, cut = 0.53, cell = 0, oct = 3 } = {}) {
  const base = rgb(colors[0]), L = colors.slice(1).map((c, k) => [rgb(c), noise(seed + k * 31, fx, fy, oct)]);
  pixels(x, (px, py, i) => { if (cell) i = (py - py % cell) * N + px - px % cell; let c = base; for (const [q, n] of L) if (n[i] > cut) c = q; return c; });
}
// draw(x) at (px, py), and again across the edges of the tile
const wrap = (x, px, py, draw) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { x.save(); x.translate(px + dx, py + dy); draw(x); x.restore(); } };
const fill = (x, c) => { x.fillStyle = c; x.fillRect(0, 0, N, N); };
// distances to the two nearest of n scattered points: f(d1, d2, index of the nearest)
function cells(x, seed, n, f) {
  const r = rng(seed), P = Array.from({ length: n * n }, (_, i) => [(i % n + 0.1 + r() * 0.8) * N / n, ((i / n | 0) + 0.1 + r() * 0.8) * N / n]);
  pixels(x, (px, py) => {
    let a = 1e9, b = 1e9, k = 0; const cx = px / N * n | 0, cy = py / N * n | 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const id = (cy + j + n) % n * n + (cx + i + n) % n; let dx = Math.abs(P[id][0] - px), dy = Math.abs(P[id][1] - py); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; k = id; } else if (d < b) b = d;
    }
    return f(a, b, k);
  });
}
const PAINT = {
  desert: x => patches(x, 11, [0xb59a6d, 0x8a6b43, 0xd3c098, 0x5d4a31], { fx: 3, fy: 5 }),
  foret: x => patches(x, 23, [0x5b6236, 0x2f3d22, 0x6a4a2b, 0x15180f], { fx: 3, fy: 5 }),
  urbain: x => patches(x, 37, [0x8b9196, 0x5a6066, 0xc3c8cb, 0x24282c], { fx: 5, fy: 7, cell: 8, cut: 0.54 }),
  arctique(x) { // splinters of ice
    fill(x, '#dfe7ec'); const r = rng(5);
    for (let i = 0; i < 46; i++) { const c = ['#9db4c4', '#f8fbfd', '#5d7688', '#c2d1db'][i % 4], a = -0.5 + (r() - 0.5) * 0.7 + (r() < 0.3 ? 1.5 : 0), l = 60 + r() * 120, w = 12 + r() * 30, k = r() * 0.6 - 0.3;
      wrap(x, r() * N, r() * N, q => { q.rotate(a); q.fillStyle = c; q.beginPath(); q.moveTo(-l / 2, 0); q.lineTo(l * k, -w / 2); q.lineTo(l / 2, 0); q.lineTo(l * k * 0.4, w / 2); q.fill(); }); }
  },
  tigre(x) {
    const n = noise(3, 3, 3, 3), m = noise(77, 4, 4, 3);
    pixels(x, (px, py, i) => { const s = Math.sin((px / N * 7 + (n[i] - 0.5) * 3.4) * Math.PI * 2 + Math.sin(py / N * Math.PI * 2) * 1.2) + (m[i] - 0.5) * 2.6, k = 0.75 + m[i] * 0.45; return s > 0.35 ? [20, 14, 10] : [226 * k, 112 * k, 24 * k]; });
  },
  cranes(x) {
    fill(x, '#17181a'); const r = rng(8), S = [];
    const skull = (q, s, c) => { q.scale(s, s); q.fillStyle = c; q.beginPath(); q.arc(0, -4, 22, 0, 7); q.fill(); q.beginPath(); q.roundRect(-13, 8, 26, 20, 5); q.fill();
      q.fillStyle = '#17181a'; for (const e of [-1, 1]) { q.beginPath(); q.ellipse(e * 9, -1, 6.5, 7.5, e * 0.3, 0, 7); q.fill(); } q.beginPath(); q.moveTo(0, 6); q.lineTo(-4, 13); q.lineTo(4, 13); q.fill(); for (const t of [-7, 0, 7]) q.fillRect(t - 1, 18, 2, 10); };
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) S.push([(i + (j % 2) / 2 + 0.25) * 128 + (r() - 0.5) * 16, (j + 0.5) * 128 + (r() - 0.5) * 14, 1.45 + r() * 0.5, (r() - 0.5) * 0.5, ['#d9d4c6', '#a9a496', '#77736a'][r() * 3 | 0]]);
    for (const [a, b, s, t, c] of S) wrap(x, a, b, q => { q.rotate(t); skull(q, s, c); });
    for (let i = 0; i < 26; i++) wrap(x, r() * N, r() * N, q => { q.rotate(r() * 6); skull(q, 0.35 + r() * 0.2, '#4b4a46'); });
  },
  braise(x) { cells(x, 4, 6, (a, b, k) => { const e = b - a, c = Math.max(0, 1 - e / 15), h = c * c; const g = 20 + (k * 37 % 17); return [g + h * 245, g * 0.85 + h * h * 170, g * 0.8 + h * h * h * 50]; }); },
  ecailles(x) {
    fill(x, '#06231f'); const s = N / 8;
    for (let j = 17; j >= -1; j--) for (let i = -1; i <= 8; i++) { const cx = (i + (j & 1 ? 0.5 : 0) + 0.5) * s, cy = j * s / 2, g = x.createRadialGradient(cx, cy - s * 0.1, 2, cx, cy, s * 0.62), h = 150 + ((i + 8) % 8 * 5 + (j + 16) % 16 * 3) % 40;
      g.addColorStop(0, `hsl(${h} 70% 42%)`); g.addColorStop(0.75, `hsl(${h + 12} 75% 22%)`); g.addColorStop(0.93, `hsl(${h + 20} 70% 60%)`); g.addColorStop(1, '#03110f'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, s * 0.6, 0, 7); x.fill(); }
  },
  cerisier(x) {
    const n = noise(51, 3, 3, 3); pixels(x, (px, py, i) => { const k = 0.8 + n[i] * 0.4; return [38 * k, 34 * k, 48 * k]; });
    const r = rng(21); x.lineCap = 'round';
    for (let b = 0; b < 6; b++) { let a = r() * 6, X = r() * N, Y = r() * N, w = 11; for (let i = 0; i < 9; i++) { const l = 34, X1 = X, Y1 = Y, a1 = a, w1 = w; wrap(x, X1, Y1, q => { q.strokeStyle = '#6d4a3d'; q.lineWidth = w1; q.beginPath(); q.moveTo(0, 0); q.lineTo(Math.cos(a1) * l, Math.sin(a1) * l); q.stroke(); }); X += Math.cos(a) * l; Y += Math.sin(a) * l; a += (r() - 0.5) * 1.1; w *= 0.84; } }
    const flower = (q, s, c) => { for (let i = 0; i < 5; i++) { q.save(); q.rotate(i * Math.PI * 0.4); q.fillStyle = c; q.beginPath(); q.moveTo(0, 0); q.bezierCurveTo(-s * 0.75, -s * 0.5, -s * 0.45, -s * 1.15, 0, -s * 0.9); q.bezierCurveTo(s * 0.45, -s * 1.15, s * 0.75, -s * 0.5, 0, 0); q.fill(); q.restore(); } q.fillStyle = '#b8315f'; q.beginPath(); q.arc(0, 0, s * 0.2, 0, 7); q.fill(); };
    for (let i = 0; i < 40; i++) { const s = 14 + r() * 24, c = ['#f7c3d4', '#ee94b3', '#fbe3ea'][i % 3], t = r() * 6; wrap(x, r() * N, r() * N, q => { q.rotate(t); flower(q, s, c); }); }
  },
  ruche(x) { // honeycomb: 6 x 6 cells, stretched by 1 % to close the tile
    fill(x, '#0b1016'); const w = N / 6, h = N / 6, r = rng(14), R = w * 0.5;
    for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const lit = r(), c = lit < 0.2 ? '#0fb4e6' : lit < 0.34 ? '#0a5f82' : ['#1b242e', '#232e3a', '#151c24'][r() * 3 | 0];
      wrap(x, (i + (j % 2) / 2 + 0.25) * w, (j + 0.5) * h, q => { q.beginPath(); for (let k = 0; k < 6; k++) { const a = Math.PI / 6 + k * Math.PI / 3; q.lineTo(Math.cos(a) * R, Math.sin(a) * R * 1.13); } q.closePath(); q.fillStyle = c; q.fill(); }); }
  },
  carbone(x) { const c = N / 8; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const up = (i + j) % 4 < 2, g = up ? x.createLinearGradient(0, j * c, 0, (j + 1) * c) : x.createLinearGradient(i * c, 0, (i + 1) * c, 0); g.addColorStop(0, '#1c1d20'); g.addColorStop(0.5, up ? '#73787f' : '#43474c'); g.addColorStop(1, '#0e0f10'); x.fillStyle = g; x.fillRect(i * c, j * c, c, c); } },
  foudre(x) {
    const n = noise(61, 3, 3, 4); pixels(x, (px, py, i) => { const k = n[i]; return [16 + k * 22, 16 + k * 26, 34 + k * 52]; });
    const r = rng(33), bolt = (X, Y, a, w, l) => { const P = [[0, 0]]; let px = 0, py = 0; for (let i = 0; i < l; i++) { a += (r() - 0.5) * 1.5; px += Math.cos(a) * 24; py += Math.sin(a) * 24; a *= 0.92; P.push([px, py]); if (w > 3 && r() < 0.3) bolt(X + px, Y + py, a + (r() < 0.5 ? 1 : -1), w * 0.5, 4 + r() * 4 | 0); }
      for (const [k, c] of [[4, 'rgba(60,80,255,.22)'], [2, 'rgba(90,140,255,.55)'], [0.8, '#bfe0ff']]) wrap(x, X, Y, q => { q.strokeStyle = c; q.lineWidth = w * k; q.lineJoin = 'round'; q.beginPath(); for (const p of P) q.lineTo(...p); q.stroke(); }); };
    for (let i = 0; i < 5; i++) bolt(r() * N, (i + r() * 0.6) * N / 5, r() - 0.5, 5, 13);
  },
  relief(x) { // contour lines of a map, every fifth one thicker
    const n = noise(101, 3, 3, 3), lv = i => n[i] * 34; pixels(x, (px, py, i) => { const v = lv(i), gx = lv(py * N + (px + 1) % N) - v, gy = lv((py + 1) % N * N + px) - v, g = Math.hypot(gx, gy) + 1e-4, k = Math.round(v), d = Math.abs(v - k) / g, w = k % 5 ? 1.1 : 2.6, l = Math.max(0, Math.min(1, w + 0.6 - d)), h = Math.max(0, Math.min(1, (n[i] - 0.3) / 0.4));
      const a = [34 + h * 70, 58 + h * 52, 52 + h * 18]; return a.map((c, j) => c + ([232, 214, 170][j] - c) * l * (k % 5 ? 0.6 : 0.95)); });
  },
  aurore(x) { // curtains of light over a night sky
    const a = noise(111, 3, 3, 3), b = noise(113, 16, 2, 3), c = noise(115, 3, 3, 3);
    pixels(x, (px, py, i) => { const y = py / N, u = y * 2 + (a[i] - 0.5) * 1.5, s = u - Math.floor(u), k = Math.pow(1 - s, 3) * Math.min(1, s * 14) * (0.45 + b[i] * 1.1), q = Math.max(0, Math.min(1, (c[i] - 0.35) / 0.3)), t = Math.min(1, s * 1.8); return [8 + k * (30 + 190 * t * q), 14 + k * (250 - 150 * t * q), 34 + k * (130 + 120 * q)]; });
  },
  or: x => { const n = noise(71, 8, 8, 4); pixels(x, (px, py, i) => { const k = 0.9 + n[i] * 0.2; return [255 * Math.min(1, k), 196 * k, 92 * k]; }); },
  diamant: x => { const r = rng(91), F = Array.from({ length: 100 }, () => [r() * 255, r() * 255, r() * 255]); cells(x, 17, 10, (a, b, k) => F[k]); }, // slope of each facet, read by the shader
  nova(x) {
    const a = noise(81, 3, 3, 5), b = noise(83, 4, 4, 5), c = noise(85, 3, 3, 4);
    pixels(x, (px, py, i) => { const v = Math.max(0, a[i] - 0.46) * 5.5, u = Math.max(0, b[i] - 0.5) * 5, d = 0.25 + c[i]; return [8 + (v * 170 + u * 20) * d, 6 + (v * 26 + u * 110) * d, 18 + (v * 200 + u * 190) * d]; });
    const r = rng(87); for (let i = 0; i < 230; i++) { const s = r() ** 5 * 4 + 0.7, h = ['#ffffff', '#ffd9f4', '#bfe9ff'][i % 3]; wrap(x, r() * N, r() * N, q => { q.fillStyle = h; q.beginPath(); q.arc(0, 0, s, 0, 7); q.fill(); if (s > 2.2) { q.globalAlpha = 0.6; q.fillRect(-s * 5, -0.6, s * 10, 1.2); q.fillRect(-0.6, -s * 5, 1.2, s * 10); } }); }
  },
};
const canvases = new Map(), textures = new Map(), thumbs = new Map();
function canvas(id) {
  if (!canvases.has(id)) { const c = document.createElement('canvas'); c.width = c.height = N; PAINT[id](c.getContext('2d', { willReadFrequently: true })); canvases.set(id, c); }
  return canvases.get(id);
}
function texture(id) {
  if (!textures.has(id)) { const t = new THREE.CanvasTexture(canvas(id)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = LOOK[id].facet ? THREE.NoColorSpace : THREE.SRGBColorSpace; textures.set(id, t); }
  return textures.get(id);
}
// data URL, 160 x 100. Gold and diamond are finishes more than patterns: their light is painted
export function swatch(id) {
  if (!LOOK[id]) return '';
  if (!thumbs.has(id)) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 160; c.height = 100;
    if (id === 'or') { const g = x.createLinearGradient(0, 0, 160, 100); [['#6d4310', 0], ['#e0a83c', 0.25], ['#fff2b8', 0.42], ['#c98d28', 0.56], ['#8a5a16', 0.72], ['#f3c960', 0.88], ['#7a4d12', 1]].forEach(([k, a]) => g.addColorStop(a, k)); x.fillStyle = g; x.fillRect(0, 0, 160, 100); }
    else if (id === 'diamant') { x.drawImage(canvas(id), 0, 0, 320, 200, 0, 0, 160, 100); const d = x.getImageData(0, 0, 160, 100), a = d.data; for (let i = 0; i < a.length; i += 4) { const k = 0.35 + a[i] / 255 * 0.75; a[i] = 190 * k; a[i + 1] = 235 * k; a[i + 2] = 255 * Math.min(1, k * 1.05); } x.putImageData(d, 0, 0); }
    else x.drawImage(canvas(id), 0, 0, 480, 300, 0, 0, 160, 100);
    thumbs.set(id, c.toDataURL('image/png'));
  }
  return thumbs.get(id);
}

// ---------------------------------------------------------------- material
const time = { value: 0 }, tick = () => { time.value = performance.now() / 1000 % 1000; };
const mats = new Map(); // base material -> { camo id: material }
export function camoMaterial(base, id) {
  const L = LOOK[id]; if (!L || !base?.isMeshStandardMaterial || base.transparent) return base;
  if (!mats.has(base)) mats.set(base, {});
  const own = mats.get(base); if (own[id]) return own[id];
  const m = own[id] = base.clone(), before = base.onBeforeCompile, key = base.customProgramCacheKey();
  m.name = `${base.name}+${id}`; m.envMapIntensity = (base.envMapIntensity ?? 1) * (L.metal ? 1.35 : 1);
  if (L.drift) m.onBeforeRender = tick;
  m.onBeforeCompile = (sh, r) => {
    before.call(base, sh, r);
    Object.assign(sh.uniforms, { uCamo: { value: texture(id) }, uCamoK: { value: new THREE.Vector4(1 / L.size, L.metal || 0, L.rough, L.glow || 0) }, uCamoT: time });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 camoP; varying vec3 vCp; varying vec3 vCn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCp = camoP; vCn = objectNormal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vCp; varying vec3 vCn; uniform sampler2D uCamo; uniform vec4 uCamoK; uniform float uCamoT; vec3 camoC = vec3(0.0);
      vec3 camoAt(vec2 o) { vec3 w = pow(abs(normalize(vCn)), vec3(5.0)), p = vCp * uCamoK.x; w /= w.x + w.y + w.z;
        return texture2D(uCamo, p.zy * vec2(1.0, -1.0) + o).rgb * w.x + texture2D(uCamo, p.zx + o).rgb * w.y + texture2D(uCamo, p.xy * vec2(1.0, -1.0) + o).rgb * w.z; }`)
      // light and dark of the weapon's own texture around its local average: joints, screws and engravings stay readable
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float det = 1.0;
        #ifdef USE_MAP
          const vec3 LU = vec3(0.3, 0.59, 0.11); float here = dot(texture2D(map, vMapUv).rgb, LU), around = dot(texture2D(map, vMapUv, 5.0).rgb, LU); det = clamp(pow((here + 0.012) / (around + 0.012), 0.6), 0.45, 1.3);
        #endif
        #ifdef USE_COLOR
          det *= vColor.r; // baked shade of the optics
        #endif
        camoC = camoAt(vec2(0.0));
        ${L.facet ? 'diffuseColor.rgb = vec3(0.62, 0.86, 1.0) * (0.55 + 0.6 * camoC.r) * det;' : L.drift ? 'camoC = max(camoC * 0.6, camoAt(vec2(uCamoT * 0.012, uCamoT * 0.007)));\n diffuseColor.rgb = camoC * det;' : 'diffuseColor.rgb = camoC * det;'} }`)
      .replace('#include <lights_physical_fragment>', `{ float keep = clamp((roughnessFactor - 0.5) * 0.3, -0.08, 0.12);
        metalnessFactor = max(uCamoK.y, metalnessFactor * (uCamoK.y > 0.0 ? 1.0 : 0.25)); roughnessFactor = clamp(uCamoK.z + keep, 0.05, 1.0);
        ${L.facet ? 'normal = normalize(normal + (camoC - 0.5) * 0.85);' : ''}
        float sat = max(camoC.r, max(camoC.g, camoC.b)) - min(camoC.r, min(camoC.g, camoC.b)); totalEmissiveRadiance += camoC * smoothstep(0.18, 0.7, sat) * uCamoK.w * (0.8 + 0.2 * sin(uCamoT * 2.0)); }
      #include <lights_physical_fragment>`);
  };
  m.customProgramCacheKey = () => `${key}|camo${L.facet ? 'f' : ''}${L.drift ? 'd' : ''}`;
  return m;
}

// ---------------------------------------------------------------- weapons
// position in the model's space (m), written once per geometry: moving parts have an origin of their own
function place(geo, matrix) {
  if (geo.attributes.camoP) return;
  const P = geo.attributes.position, a = new Float32Array(P.count * 3), v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) v.fromBufferAttribute(P, i).applyMatrix4(matrix).toArray(a, i * 3);
  geo.setAttribute('camoP', new THREE.BufferAttribute(a, 3));
}
const SHELL = new Set(['anod', 'tan', 'green', 'matte']); // materials of the attachments that take the pattern
const BARE = /glass|scope|bullet|accessor|gear|wrap/i;
const bare = o => BARE.test(o.name) || BARE.test(o.material.name) && !/^tx_.*_gear$/.test(o.material.name);

// every mesh of root whose bare material is taken, the pattern in the space of root scaled by k
function paint(root, id, takes, k) {
  root.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().copy(root.matrixWorld).invert());
  root.traverse(o => { if (!o.isMesh) return; const b = o.userData.bare ||= o.material; if (!takes(b)) return; if (id) place(o.geometry, new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); o.material = id ? camoMaterial(b, id) : b; });
}
const BLADE = new Set(['alloy', 'blued', 'steel', 'polymer', 'blade', 'bladegrip']), BLADE_K = 2; // a knife is small: finer pattern
export const setBlade = (g, id) => paint(g, id, b => BLADE.has(b.name), BLADE_K);
export const attFor = (ctx, a, w) => (a?.isPlayer ? ctx.weapon?.attOf(w) : a?.weaponId === w ? a.att : a?.mainId === w ? a.attOf?.(w) : null) || null; // attachments of what he carries
export const camoFor = (ctx, a, w) => (a?.isPlayer ? ctx.career?.camoOf(w) : a?.camo) || null; // bots: bots/bot.js

export function setCamo(vm, id) {
  if (vm?.blade) return setBlade(vm.rifle, id); if (!vm?.hd) return;
  vm.rifle.traverse(o => {
    const at = o.userData.local || (o.parent === vm.hd ? o.matrix : null); if (!o.isMesh || !o.userData.hd || !at) return;
    for (let p = o.parent; p && p !== vm.rifle; p = p.parent) if (p === vm.mag || p === vm.magFresh) return;
    const b = o.userData.bare ||= o.material; if (!b.isMeshStandardMaterial || bare(o)) return;
    if (id) place(o.geometry, at); o.material = id ? camoMaterial(b, id) : b;
  });
  // attachments (attachparts.js): the shells only, each with the pattern in its own space (kits are drawn 14 % larger than life)
  for (const part of Object.values(vm.dress?.parts || {})) paint(part.g || part, id, b => SHELL.has(b.name), 0.88);
}
// parts: splitMag(src), the magazine of a model made in one piece
export function camoModel(src, id, frame, parts) {
  const g = new THREE.Group();
  src.traverse(o => { if (!o.isMesh) return;
    const at = new THREE.Matrix4().multiplyMatrices(frame, o.matrixWorld), { body, mag } = parts.get(o);
    const add = (geo, mat) => { const c = new THREE.Mesh(geo, mat); c.matrixAutoUpdate = false; c.matrix.copy(at); g.add(c); };
    if (body) { const on = id && !bare(o); if (on) place(body, at); add(body, on ? camoMaterial(o.material, id) : o.material); }
    if (mag) add(mag, o.material); });
  return g;
}
// the camouflage on the attachments of a template: colour of the pattern seen from afar
function tinted(g, col) {
  if (!g.userData.shell) return g; const q = g.clone(), C = q.attributes.color; // the shading is kept: only the hue changes
  for (const [at, n] of g.userData.shell) for (let i = at; i < at + n; i++) { const s = Math.min(1, 0.45 + C.getY(i) * 22); C.setXYZ(i, col.r * s, col.g * s, col.b * s); }
  return q;
}
const seen3p = new WeakMap(); // template -> { camo id: template }
export function camo3p(t, id) {
  if (!(t?.hd || t?.melee) || !LOOK[id]) return t;
  const own = seen3p.get(t) || seen3p.set(t, {}).get(t); if (own[id]) return own[id];
  const c = canvas(id).getContext('2d').getImageData(0, 0, N, N).data, avg = [0, 0, 0]; for (let i = 0; i < c.length; i += 4 * 64) for (let k = 0; k < 3; k++) avg[k] += c[i + k];
  const col = LOOK[id].facet ? new THREE.Color(0.6, 0.85, 1) : new THREE.Color().setRGB(...avg.map(v => v / (c.length / 256) / 255), THREE.SRGBColorSpace);
  // far away: its average colour. The shape is shared; the crowd (soldiers/crowd.js) draws every camouflage of a weapon in one call, tinted
  const low = new THREE.BufferGeometry(), C = t.low.attributes.color, a = new Float32Array(C.count * 3), mean = [0, 0, 0];
  for (let i = 0; i < C.count; i++) { a.set([col.r, col.g, col.b], i * 3); mean[0] += C.getX(i) / C.count; mean[1] += C.getY(i) / C.count; mean[2] += C.getZ(i) / C.count; }
  for (const k in t.low.attributes) low.setAttribute(k, t.low.attributes[k]); low.setAttribute('color', new THREE.BufferAttribute(a, 3)); low.setIndex(t.low.index); low.boundingSphere = t.low.boundingSphere;
  const tint = new THREE.Color(...['r', 'g', 'b'].map((k, i) => Math.min(6, col[k] / Math.max(0.01, mean[i]))));
  const body = t.body.map(([g, m]) => { if (g.userData.shell) return [tinted(g, col), m]; if (m.transparent || (t.melee ? !BLADE.has(m.name.replace('w3p-', '')) : BARE.test(m.name) && !/^tx_/.test(m.name))) return [g, m]; const k = t.melee ? BLADE_K : 0.88; place(g, new THREE.Matrix4().makeScale(k, k, k)); return [g, camoMaterial(m, id)]; });
  return own[id] = { ...t, body, low, far: t.far || t.low, tint };
}
// the bots wear any of them: patterns painted and sent to the graphics card, and one hidden mesh per kind of shader (three), all
// during the loading (world/gpuMemory.js compiles hidden objects too). templates: weapons3p.js
export function preloadCamos(renderer, scene, templates) {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(0.001, 0.001, 0.001); g.name = 'camo_preload'; g.visible = false; place(geo, new THREE.Matrix4());
  for (const id in LOOK) renderer.initTexture(texture(id));
  for (const t of templates) for (const id of ['desert', 'diamant', 'nova']) for (const [, m] of camo3p(t, id)?.body || []) if (/\+/.test(m.name)) { const o = new THREE.Mesh(geo, m); o.receiveShadow = true; g.add(o); }
  scene.add(g); return g;
}
