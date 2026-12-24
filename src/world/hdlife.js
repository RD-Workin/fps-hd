// Life in the photoreal town (HD map only): washing lines and electric cables strung across the streets (from
// scatter.json, written by map.py), smoke rising from the burnt-out wrecks and from fires in the distance, and gulls
// circling over the port. Everything is GPU-animated from one time uniform: 4 draw calls, no per-frame CPU work but
// the birds (16 matrices).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const hash = (x, z, k = 0) => { const s = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - Math.floor(s); };
// faded fabric colours: whites, sheets, work clothes, a few bright ones
const CLOTH = [0xeeeae0, 0xe6e2d6, 0xd9d4c4, 0xb9c7d6, 0x55657e, 0x2f3a4c, 0xa8473c, 0xc98f3c, 0x6f7f4f, 0xd8a7a0, 0x8a8a86, 0x3b3b38, 0xe2d29c, 0x7aa0b8];

function sagPoints(a, b, sag, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); }
  return pts;
}

function linesMesh(lines) {
  const wires = [], cloth = [];
  for (const [kind, x0, y0, z0, x1, y1, z1] of lines) {
    const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), L = a.distanceTo(b);
    const laundry = kind === '~laundry', sag = laundry ? 0.12 + L * 0.03 : 0.25 + L * 0.05;
    const pts = sagPoints(a, b, sag, 14);
    const curve = new THREE.CatmullRomCurve3(pts);
    wires.push(new THREE.TubeGeometry(curve, 16, laundry ? 0.006 : 0.011, 4, false));
    if (!laundry) { // a second, slacker cable now and then
      if (hash(x0, z0, 3) < 0.5) wires.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sagPoints(a.clone().add(new THREE.Vector3(0, -0.25, 0)), b.clone().add(new THREE.Vector3(0, -0.2, 0)), sag * 1.6, 14)), 16, 0.009, 4, false));
      continue;
    }
    const dir = new THREE.Vector3().subVectors(b, a).setY(0).normalize(), nrm = new THREE.Vector3(-dir.z, 0, dir.x);
    let t = 0.06 + hash(x0, z0) * 0.08, k = 0;
    while (t < 0.94) {
      const h = (i) => hash(x0 + t * 7.1, z0 + t * 3.3, i + k * 5);
      const w = 0.32 + h(1) * 0.5, hh = h(2) < 0.25 ? 0.85 + h(3) * 0.4 : 0.38 + h(3) * 0.45, tw = w / L;
      if (t + tw > 0.96) break;
      if (h(4) > 0.15) { // a gap now and then
        const col = new THREE.Color(CLOTH[Math.floor(h(5) * CLOTH.length)]).convertSRGBToLinear();
        const g = new THREE.PlaneGeometry(1, 1, 2, 3), P = g.attributes.position, n = P.count;
        const cols = new Float32Array(n * 3), sw = new Float32Array(n * 4), ph = h(6) * 6.28;
        for (let i = 0; i < n; i++) {
          const u = P.getX(i) + 0.5, v = 0.5 - P.getY(i); // u 0..1 along the line, v 0 (peg line) .. 1 (hem)
          const p = curve.getPoint(Math.min(1, t + u * tw)); p.y -= v * hh - 0.01;
          P.setXYZ(i, p.x, p.y, p.z);
          const shade = 1 - v * 0.12;
          cols[i * 3] = col.r * shade; cols[i * 3 + 1] = col.g * shade; cols[i * 3 + 2] = col.b * shade;
          sw[i * 4] = nrm.x; sw[i * 4 + 1] = nrm.z; sw[i * 4 + 2] = v * Math.min(1, hh * 1.4); sw[i * 4 + 3] = ph + u * 0.6;
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); g.setAttribute('aSw', new THREE.BufferAttribute(sw, 4));
        g.computeVertexNormals(); cloth.push(g);
      }
      t += tw + 0.05 / L + h(7) * 0.12 / L * 3; k++;
    }
  }
  const group = new THREE.Group(), uT = { value: 0 };
  if (wires.length) {
    const m = new THREE.Mesh(mergeGeometries(wires), new THREE.MeshStandardMaterial({ color: 0x1b1b1a, roughness: 0.6, metalness: 0.2 }));
    m.name = 'hd_cables'; m.castShadow = true; group.add(m);
  }
  if (cloth.length) {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = uT;
      s.vertexShader = 'uniform float uT;\nattribute vec4 aSw;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float gust = 0.6 + 0.4 * sin(uT * 0.37 + aSw.w * 0.2);
        float sway = (sin(uT * 2.1 + aSw.w) * 0.7 + sin(uT * 3.7 + aSw.w * 1.7) * 0.3) * aSw.z * 0.16 * gust;
        transformed.x += aSw.x * sway; transformed.z += aSw.y * sway; transformed.y += abs(sway) * 0.25;`);
    };
    const m = new THREE.Mesh(mergeGeometries(cloth), mat); m.name = 'hd_laundry'; m.castShadow = true; group.add(m);
  }
  return { group, uT };
}

function puffTexture() {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  const img = x.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = (i + 0.5) / S * 2 - 1, dy = (j + 0.5) / S * 2 - 1, r = Math.hypot(dx, dy);
    let n = 0, a = 1; for (let o = 1; o <= 4; o++) { n += a * (Math.sin(i * 0.21 * o + Math.sin(j * 0.17 * o) * 2) * Math.cos(j * 0.19 * o - i * 0.07 * o) * 0.5 + 0.5); a *= 0.5; }
    const v = Math.min(1, Math.max(0, 1 - r) ** 1.1 * (0.7 + 0.5 * n / 1.9) * 1.25);
    const k = (j * S + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = 255; img.data[k + 3] = Math.round(v * 255);
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); return t;
}

// smoke columns: N particles per emitter, each loops (rise, drift with the wind, grow, fade) from the time uniform
function smokeMesh(emitters, uT) {
  const N = 28, pos = [], seed = [];
  for (const [x, y, z, s] of emitters) for (let i = 0; i < N; i++) { pos.push(x, y, z); seed.push(i / N, hash(x, z, i), s, hash(z, x, i)); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uMap: { value: null }, uScale: { value: 1 } }]),
    vertexShader: `uniform float uT; uniform float uScale; attribute vec4 aSeed; varying float vA; varying float vR;
      #include <fog_pars_vertex>
      void main() {
        float s = aSeed.z, t = fract(uT * 0.05 / (0.6 + 0.4 * s) + aSeed.x);
        vec3 p = position + vec3((aSeed.y - 0.5) * 0.8 * s, 0.0, (aSeed.w - 0.5) * 0.8 * s);
        p += vec3(0.9, 0.0, -0.35) * t * t * 14.0 * s + vec3(0.0, t * 16.0 * s, 0.0) + vec3(aSeed.y - 0.5, 0.0, aSeed.w - 0.5) * t * 4.0 * s;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float size = (0.8 + t * 5.5) * s;
        gl_PointSize = min(size * uScale / -mvPosition.z, 512.0);
        vA = smoothstep(0.0, 0.1, t) * pow(1.0 - t, 1.4) * 0.95; vR = aSeed.y;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; varying float vA; varying float vR;
      #include <fog_pars_fragment>
      void main() {
        vec2 uv = gl_PointCoord - 0.5; float c = cos(vR * 6.28), sn = sin(vR * 6.28); uv = mat2(c, -sn, sn, c) * uv + 0.5;
        float a = texture2D(uMap, uv).a * vA; if (a < 0.004) discard;
        gl_FragColor = vec4(vec3(0.16, 0.155, 0.15) + vR * 0.06, a);
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uT = uT; mat.uniforms.uMap.value = puffTexture(); // set after merge (cloned textures are never uploaded)
  const pts = new THREE.Points(g, mat); pts.name = 'hd_smoke'; pts.frustumCulled = false; pts.renderOrder = 2;
  return pts;
}

// gulls: two-wing silhouettes on wide circles above the port, flapping by flipping the wing-tip height
function birdsMesh() {
  const g = new THREE.BufferGeometry();
  // body along -z (nose), wings along x; tips at y = 1 so a y-scale flaps them
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, -0.55, 0.35, 0.05, 0, 0, -0.25, 0.55, 0.35, 0.05, 0, 0, 0.25,
    -0.55, 0.35, 0.05, -0.95, -0.1, 0.15, 0, 0, 0.05, 0.55, 0.35, 0.05, 0, 0, 0.05, 0.95, -0.1, 0.15], 3));
  g.computeVertexNormals();
  const n = 16, im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xbdbdb6, roughness: 0.9, side: THREE.DoubleSide }), n);
  im.name = 'hd_birds'; im.frustumCulled = false;
  const B = []; for (let i = 0; i < n; i++) B.push({ cx: 10 + hash(i, 1) * 60 - 30, cz: 62 + hash(i, 2) * 20, r: 10 + hash(i, 3) * 22, y: 18 + hash(i, 4) * 16, w: (0.08 + hash(i, 5) * 0.06) * (hash(i, 6) < 0.5 ? 1 : -1), a: hash(i, 7) * 6.28, f: 6 + hash(i, 8) * 3 });
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), E = new THREE.Euler();
  im.userData.update = (t) => {
    B.forEach((b, i) => {
      const a = b.a + t * b.w, glide = Math.sin(t * 0.5 + i) > 0.3; // glide part of the time
      V.set(b.cx + Math.cos(a) * b.r, b.y + Math.sin(t * 0.3 + i) * 1.5, b.cz + Math.sin(a) * b.r);
      Q.setFromEuler(E.set(0, -a + (b.w > 0 ? Math.PI : 0), (b.w > 0 ? -1 : 1) * 0.25, 'YXZ'));
      const fl = glide ? 0.35 : Math.sin(t * b.f + i);
      M.compose(V, Q, S.set(0.9, fl * 0.9 + 0.1, 0.9)); im.setMatrixAt(i, M);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  return im;
}

// port: false for another map: neither its distant fires nor its gulls
export function createLife({ lines = [], smokes = [], port = true }) {
  const { group, uT } = linesMesh(lines);
  group.name = 'world_life_hd';
  // distant fires behind the citadel and on the far quay: the battle is not only here
  const sm = smokeMesh([...smokes, ...(port ? [[-30, 2, -92, 3.2], [55, 2, -88, 2.6], [-95, 0, 20, 2.2]] : [])], uT);
  group.add(sm);
  const birds = port ? birdsMesh() : null; if (birds) group.add(birds);
  let t = 0;
  group.userData.update = (dt, renderer, cam) => {
    t += dt; uT.value = t; birds?.userData.update(t);
    sm.material.uniforms.uScale.value = renderer.domElement.height * 0.5 / Math.tan(THREE.MathUtils.degToRad((cam.fov || 70) / 2));
  };
  return group;
}
