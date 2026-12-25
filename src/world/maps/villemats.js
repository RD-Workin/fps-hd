// Materials of « Centre-ville » that are not scans: glass walls with rooms behind them, screens and shop signs (canvas).
import * as THREE from 'three';

// Glass wall in world space, on plain boxes: panes of w metres and floors of h metres starting at y0, metal frame, opaque sill;
// the glass mirrors the sky and one sees rooms behind it, worked out from the direction of the eye (no geometry, no texture).
// solid: colour of the sills and frames (default: dark metal) · lit: share of rooms with the lights on · shop: goods on shelves
// · far: skyline, windows without a room behind them. The vertex colour is the tint of the glass.
export function curtain({ w, h, y0, frame, sill, lit, solid = null, shop = false, far = false }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 1 }), F = v => v.toFixed(3);
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec3 vCp; varying vec3 vCn;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCp = (modelMatrix * vec4(transformed, 1.0)).xyz; vCn = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `varying vec3 vCp; varying vec3 vCn;
      float cH(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 17.31); }\n` + sh.fragmentShader
      .replace('#include <map_fragment>', `
        bool cX = abs(vCn.x) > 0.5; float cWall = step(abs(vCn.y), 0.5), cSide = floor(dot(vCn, vec3(2.0, 0.0, 5.0)) + 0.5);
        vec2 cQ = vec2((cX ? vCp.z : vCp.x) / ${F(w)}, (vCp.y - ${F(y0)}) / ${F(h)}), cId = floor(cQ), cF = cQ - cId, cPx = fwidth(cQ);
        float cM = ${frame ? `mix(1.0 - smoothstep(${F(frame / w)} - cPx.x, ${F(frame / w)} + cPx.x, min(cF.x, 1.0 - cF.x)), ${F(2 * frame / w)}, clamp(cPx.x * 3.0, 0.0, 1.0))` : '0.0'};
        float cS = ${sill ? `mix(1.0 - smoothstep(${F(sill / h)} - cPx.y, ${F(sill / h)} + cPx.y, cF.y), ${F(sill / h)}, clamp(cPx.y * 2.5 - 0.5, 0.0, 1.0))` : '0.0'};
        float cO = max(max(cM, cS), 1.0 - cWall); // 1: opaque
        vec3 cRoom = vec3(0.0);
        { vec3 rd = normalize(vCp - cameraPosition); float ri = max(-dot(rd, vCn), 0.02), ru = cX ? rd.z : rd.x; vec2 rid = vec2(floor(cQ.x${shop ? '' : ' * 0.5'}), cId.y + cSide * 7.0); float hR = cH(rid + 3.7), on = step(hR, ${F(lit)});
          vec3 tone = mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.86, 0.68), cH(rid + 11.0));
          ${far ? `cRoom = tone * on * (0.35 + 0.4 * cH(rid + 5.0));` : `
          float RW = ${F(shop ? w : w * 2)}, RD = ${F(shop ? 4.2 : 5.0)}, u = fract(cQ.x${shop ? '' : ' * 0.5'}) * RW, v = cF.y * ${F(h)};
          float tu = (ru > 0.0 ? RW - u : u) / max(abs(ru), 1e-3), tv = (rd.y > 0.0 ? ${F(h)} - v : v) / max(abs(rd.y), 1e-3), td = RD / ri, t = min(min(tu, tv), td); bool isV = tv <= tu && tv <= td, isD = !isV && td <= tu; // exact cases: comparing t again would leave noise
          vec3 p = vec3(u + ru * t, v + rd.y * t, ri * t), k;
          if (isV) k = rd.y > 0.0 ? vec3(0.62) + 2.4 * step(0.72, fract(p.z * 0.55)) * step(abs(p.x - RW * 0.5), RW * 0.3) : vec3(0.26, 0.21, 0.17);
          else { vec2 s = isD ? p.xy : p.zy; float sh = cH(floor(s * vec2(${shop ? '3.6, 2.6' : '1.1, 0.9'}) ) + rid * 3.0);
            k = vec3(0.6, 0.55, 0.48) * (isD ? 1.0 : 0.8);
            ${shop ? `float far = clamp(cPx.x * 14.0 - 0.3, 0.0, 1.0); vec2 sid = vec2(floor(rid.x / 3.0), rid.y); float kind = cH(sid + 61.0), a, it; vec3 wood = vec3(0.30, 0.20, 0.12); // one shop every three panes
              vec3 wall = kind < 0.3 ? vec3(0.5, 0.38, 0.28) : kind < 0.55 ? vec3(0.66, 0.6, 0.53) : kind < 0.78 ? vec3(0.16, 0.24, 0.23) : vec3(0.6, 0.42, 0.4); k = wall;
              if (kind < 0.3) { vec2 q = s * vec2(6.5, 2.4), qi = floor(q), qf = q - qi; a = cH(qi + rid * 5.0); it = step(qf.y, 0.25 + 0.6 * a) * step(0.1, qf.x) * step(qf.x, 0.55 + 0.4 * cH(qi + 31.0)) * step(0.12, qf.y) * step(0.12, a); // books and boxes
                vec3 thing = mix(vec3(0.50, 0.34, 0.20), vec3(cH(qi + 41.0), cH(qi + 47.0), cH(qi + 53.0)), 0.45) * (0.3 + 0.5 * a); if (s.y < 2.3) k = mix(mix(mix(wood * 0.7, thing, it), wood * 1.5, step(qf.y, 0.12)), vec3(0.27, 0.2, 0.14), far); }
              else if (kind < 0.55) { vec2 q = vec2(s.x * 5.5, 0.0); float c = floor(q.x), f = fract(q.x); a = cH(vec2(c, 3.0) + rid * 5.0); float lo = 0.72 + 0.35 * cH(vec2(c, 9.0) + rid); // clothes on a rail, folded ones under
                vec3 cloth = mix(vec3(0.5, 0.46, 0.42), vec3(cH(vec2(c, 41.0)), cH(vec2(c, 47.0)), cH(vec2(c, 53.0))), 0.55) * (0.25 + 0.6 * a); if (s.y > lo && s.y < 1.62 - 0.1 * abs(f - 0.5) && abs(f - 0.5) < 0.46) k = mix(cloth * (0.75 + 0.5 * f), vec3(0.32, 0.28, 0.26), far); if (abs(s.y - 1.66) < 0.02) k = vec3(0.1); if (s.y < 0.42) k = wood * (s.y > 0.36 ? 1.6 : 0.8); }
              else if (kind < 0.78) { vec2 q = s * vec2(9.0, 2.6), qi = floor(q), qf = q - qi; a = cH(qi + rid * 5.0); if (s.y < 1.08) k = s.y > 1.0 ? vec3(0.75, 0.7, 0.62) : wood * (0.7 + 0.5 * step(0.5, fract(s.x * 4.0))); // café: counter, bottles, menu board
                else if (s.y < 2.25) k = mix(mix(wall, mix(vec3(0.1, 0.22, 0.1), vec3(0.6, 0.3, 0.08), a) * (0.5 + a), step(0.25, qf.x) * step(qf.x, 0.75) * step(qf.y, 0.45 + 0.35 * a) * step(0.1, qf.y)), vec3(0.95, 0.75, 0.45), step(qf.y, 0.1)); vec2 l = vec2(fract(s.x / 0.9) * 0.9 - 0.45, s.y - 2.52); if (dot(l, l) < 0.012) k = vec3(5.0, 3.6, 2.0); }
              else { vec2 q = s / vec2(1.0, 1.1), qi = floor(q), l = fract(q) - 0.5; a = cH(qi + rid * 5.0); if (s.y > 1.1 && s.y < 2.2 && abs(l.x) < 0.33 && abs(l.y) < 0.3) k = abs(l.x) > 0.3 || abs(l.y) > 0.27 ? vec3(0.08) : mix(vec3(0.2, 0.3, 0.42), vec3(0.75, 0.45, 0.2), a) * (0.5 + 0.8 * cH(floor(l * 9.0) + qi)); if (s.y < 0.5) k = wood; }` : `k *= s.y < 1.05 ? 0.35 + 0.4 * sh : sh > 0.8 && s.y < 2.0 ? 0.45 : 1.0;`} }
          cRoom = k * tone * (on * ${shop ? '1.0' : '0.62'} + ${shop ? '0.12' : '0.035'}) * (0.55 + 0.6 * cH(rid + 5.0)) / (1.0 + 0.10 * t);`}
          cRoom *= (1.0 - cO) * (1.0 - pow(1.0 - ri, 4.0)); }
        diffuseColor.rgb = mix(diffuseColor.rgb * ${shop ? '0.12' : far ? '0.75' : '0.55'}, ${solid ? `vec3(${solid.map(F).join()})` : 'vec3(0.10, 0.11, 0.12)'}, cO);`)
      .replace('#include <color_fragment>', '').replace('void main() {', 'void main() {').replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse * vColor, opacity );')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.6, cO);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor = mix(1.0, ${solid ? '0.0' : '0.4'}, cO);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec2 q = vec2(cH(cId + 0.5), cH(cId + 9.5)) - 0.5; vec3 b = cX ? vec3(0.0, q.y, q.x) : vec3(q.x, q.y, 0.0); normal = normalize(normal + (viewMatrix * vec4(b * 0.03 * (1.0 - cO), 0.0)).xyz); } // no two panes are quite parallel`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= mix(0.12, 1.0, cO); // the sun in a pane: a flash, not a wall of light')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += cRoom;');
  };
  m.customProgramCacheKey = () => 'curtain' + JSON.stringify([w, h, y0, frame, sill, lit, solid, shop, far]);
  return m;
}

export const SHOPS = ['CAFÉ DU PONT', 'LIBRAIRIE', 'PHARMACIE', 'HÔTEL AZUR', 'BOULANGERIE', 'CINÉMA LUX', 'BANQUE NOVA', 'FLEURS', 'OPTIQUE', 'PRESSE', 'MÉTRO', 'GALERIE 21'];
export const NAMES = [...SHOPS, 'GARE OUEST', 'GARE EST', 'GALERIE OUEST', 'GALERIE EST']; // the 16 lines of the sheet of signs
const AW = h => new THREE.Color(h).toArray();
export const AWNINGS = [AW(0xa3281f), AW(0x23503c), null, null, AW(0xc07a22), null, null, AW(0x9c3f63), null, AW(0x274a78), null, null]; // cloth over the window, by shop
const TINT = ['#ffd9a0', '#ffffff', '#7dffb0', '#ffe6bf', '#ffcf8a', '#ff6f6f', '#9fd0ff', '#ffb3d1', '#ffffff', '#ffe27a', '#8fc7ff', '#ffffff', '#fff4e0', '#fff4e0', '#ffe0ae', '#ffe0ae'];
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Helvetica Neue", Arial, sans-serif';

export function signSheet() { const [c, x] = canvas(1024, 2816); x.fillStyle = '#0b0c0e'; x.fillRect(0, 0, 1024, 2816); x.textAlign = 'center'; x.textBaseline = 'middle'; // 16 lines
  NAMES.forEach((t, i) => { x.fillStyle = TINT[i]; x.font = `${i % 3 === 1 ? '300' : 'bold'} 112px ${i % 4 === 0 ? 'Georgia, serif' : FONT}`; x.fillText(t, 512, i * 176 + 92, 960); }); return texture(c); }

// One sheet of 2048: 4 tall screens (512 x 1360), 2 motorway signs, 2 lines of running text. A poster is the middle of a tall one.
const S = 2048, uv = (x, y, w, h) => [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S];
export const SCREENS = { tall: [0, 1, 2, 3].map(i => uv(i * 512 + 3, 0, 506, 1360)), poster: [0, 1, 2, 3].map(i => uv(i * 512 + 3, 270, 506, 814)), route: [uv(0, 1370, 1024, 154), uv(1024, 1370, 1024, 154)], ticker: [uv(0, 1540, 1240, 140), uv(0, 1690, 1240, 140)] };
export function screenSheet() {
  const [c, x] = canvas(S, S); x.fillStyle = '#050608'; x.fillRect(0, 0, S, S); x.textAlign = 'center'; x.textBaseline = 'middle';
  const page = (i, stops, draw) => { x.save(); x.translate(i * 512, 0); x.beginPath(); x.rect(0, 0, 512, 1360); x.clip(); const q = x.createLinearGradient(0, 0, 0, 1360); stops.forEach(([k, v]) => q.addColorStop(k, v)); x.fillStyle = q; x.fillRect(0, 0, 512, 1360); draw(); x.restore(); };
  const text = (t, y, s, col = '#fff', w = 'bold', f = FONT) => { x.fillStyle = col; x.font = `${w} ${s}px ${f}`; x.fillText(t, 256, y, 460); };
  page(0, [[0, '#1b1140'], [0.45, '#b23a6e'], [0.7, '#ff9a4d'], [1, '#2a1030']], () => { // film
    x.fillStyle = '#ffe3a6'; x.beginPath(); x.arc(256, 690, 150, 0, 7); x.fill(); x.fillStyle = '#1a0c22'; for (let k = 0; k < 14; k++) x.fillRect(k * 38, 760 - ((k * 73) % 170), 36, 700); text('VOL DE', 390, 104); text('NUIT', 495, 128); text('au cinéma le 14', 1000, 42, '#ffd9a0', '400'); text('LUX FILMS', 180, 34, '#ffd0c0'); });
  page(1, [[0, '#04303a'], [0.6, '#0b8a8f'], [1, '#04222a']], () => { // radio
    x.strokeStyle = '#d6fff4'; x.lineWidth = 9; for (let k = 0; k < 30; k++) { const a = 24 + 130 * Math.abs(Math.sin(k * 0.71) * Math.sin(k * 0.23 + 1)); x.beginPath(); x.moveTo(30 + k * 15.6, 720 - a); x.lineTo(30 + k * 15.6, 720 + a); x.stroke(); } text('ONDE', 410, 130); text('98.2', 520, 92, '#aef7e6', '300'); text('la ville en direct', 985, 44, '#d6fff4', '400'); text('24 H / 24', 1220, 48, '#aef7e6'); });
  page(2, [[0, '#f3e6d2'], [0.7, '#e2b27e'], [1, '#a8683c']], () => { // perfume
    x.fillStyle = '#7a3d1c'; x.fillRect(216, 520, 80, 70); x.fillStyle = 'rgba(255,240,215,.85)'; x.fillRect(136, 590, 240, 300); x.fillStyle = 'rgba(214,120,40,.75)'; x.fillRect(152, 690, 208, 184); x.strokeStyle = '#7a3d1c'; x.lineWidth = 5; x.strokeRect(136, 590, 240, 300); text('LUMEN', 400, 104, '#5a2a12', '300', 'Georgia, serif'); text('eau du soir', 980, 50, '#4a210d', 'italic 400', 'Georgia, serif'); });
  page(3, [[0, '#0c1b4d'], [0.5, '#1f56c9'], [1, '#0a1230']], () => { // marathon
    x.lineCap = 'round'; for (let k = 0; k < 9; k++) { x.strokeStyle = ['#ffd21f', '#ff5a36', '#ffffff'][k % 3]; x.lineWidth = 20 - k; x.beginPath(); x.moveTo(-20, 940 - k * 46); x.bezierCurveTo(180, 900 - k * 60, 260, 640 - k * 10, 540, 600 - k * 30); x.stroke(); } text('42 KM', 370, 124); text('MARATHON DE LA VILLE', 470, 40, '#ffd21f'); text('dimanche', 1010, 60, '#fff', '300'); });
  x.textAlign = 'left'; [['CENTRE-VILLE', 'Parvis  ·  Tour-Écran', 0], ['PORT-CASSIS', 'Tunnel fermé', 1024]].forEach(([a, b, o]) => { x.fillStyle = '#f4f6f8'; x.fillRect(o + 2, 1370, 1020, 154); x.fillStyle = '#0d4fa0'; x.fillRect(o + 9, 1377, 1006, 140); x.fillStyle = '#fff'; x.font = `bold 78px ${FONT}`; x.fillText(a, o + 40, 1420, 700); x.font = `400 44px ${FONT}`; x.fillText(b, o + 40, 1486, 700); x.lineWidth = 16; x.strokeStyle = '#fff'; x.lineCap = 'butt'; x.beginPath(); x.moveTo(o + 900, 1500); x.lineTo(o + 900, 1410); x.moveTo(o + 862, 1442); x.lineTo(o + 900, 1402); x.lineTo(o + 938, 1442); x.stroke(); });
  [['19:42   VOIE RAPIDE FERMÉE   ·   DÉVIATION', '#ffb347'], ['24°   CIEL DÉGAGÉ   ·   MÉTRO TOUTES LES 3 MIN', '#8fe3ff']].forEach(([t, q], i) => { x.fillStyle = '#08090b'; x.fillRect(0, 1540 + i * 150, 1240, 140); x.fillStyle = q; x.font = `bold 72px "Courier New", monospace`; x.fillText(t, 20, 1612 + i * 150, 1200); });
  return texture(c);
}
