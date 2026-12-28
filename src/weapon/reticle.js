// Lit reticles of the optics. The mark is a light, not a paint: it is drawn on the glass but computed as if it stood at infinity on the
// line of the barrel (collimated, like a real reflex or holographic sight). When the weapon moves, the housing slides around it, it stays
// on the target and it goes out behind the edge of the window when the eye is off the axis.
// Light: white-hot core, saturated red, halo, a second weaker image from the back of the glass; laser grain on the holographic ones.
import * as THREE from 'three';
import { VM_PROJ, VM_POS } from './viewmodel.js';

const TIME = { value: 0 }, tick = () => { TIME.value = (performance.now() / 1000) % 1000; };
// Shapes: signed distances in metres on the plane where the reticle is laid out (OPTICS, attachparts.js)
const SHAPES = `
float dotD(vec2 p, float r) { return length(p) - r; }
float ringD(vec2 p, float r, float w) { return abs(length(p) - r) - w; }
float segD(vec2 p, vec2 a, vec2 b, float w) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)) - w; }
float arcD(vec2 p, float r, float w, float mid, float half_) { // round ends; mid: direction of its middle, half_: half opening (radians)
  float c = cos(mid), s = sin(mid); p = vec2(c * p.x + s * p.y, abs(c * p.y - s * p.x)); vec2 e = vec2(cos(half_), sin(half_));
  return (e.x * p.y > e.y * p.x ? length(p - r * e) : abs(length(p) - r)) - w; }
float chevD(vec2 p, float s, float w) { return segD(vec2(abs(p.x), p.y), vec2(0.0, -w * 1.5), vec2(s, -s * 1.15), w); } // tip on the target
`;
const VERT = `
uniform mat4 uVmProj; varying vec3 vP; varying vec3 vEye;
void main() { vP = position; vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#include <begin_vertex>
${VM_POS}
}`;
// o: { shape: GLSL float of p, dist: eye to the layout plane once aimed (0: etched on the glass, no collimation), halo: its size, laser }
function material({ shape, dist = 0, halo = 1, laser = false }) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uVmProj: VM_PROJ, uTime: TIME }, vertexShader: VERT, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, // light added, on a background a little hidden: still red on a white wall
    fragmentShader: `
uniform float uTime; varying vec3 vP; varying vec3 vEye;
${SHAPES}
float mark(vec2 p) { return ${shape}; }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main() {
  ${dist ? `vec3 ray = vP - vEye; vec2 p = ray.xy / max(-ray.z, 1e-4) * ${dist.toFixed(5)};` : 'vec2 p = vP.xy;'}
  float px = max(length(fwidth(p)) * 0.6, 1e-6), d = mark(p), out_ = max(d, 0.0);
  float body = 1.0 - smoothstep(-px, px, d), hot = 1.0 - smoothstep(-${(0.00045 * halo).toFixed(6)} - px, px * 0.3, d);
  float near = exp(-out_ / ${(0.00038 * halo).toFixed(6)}), far = exp(-out_ / ${(0.0019 * halo).toFixed(6)});
  float live = 0.97 + 0.03 * sin(uTime * 37.0) * sin(uTime * 11.3);
  ${laser ? `vec2 sp = p * 5200.0 + vEye.xy * 2600.0; // speckle of a laser: boils slowly, slides when the eye moves
  float s = grain(sp + uTime * 0.7) * grain(sp * 1.9 - uTime * 0.5 + 17.0); live *= 0.62 + 1.5 * s;` : ''}
  vec3 col = (vec3(3.4, 0.05, 0.10) * body + vec3(1.9, 0.34, 0.36) * hot * hot) * live + vec3(1.15, 0.012, 0.03) * near * 0.46 + vec3(0.75, 0.006, 0.018) * far * 0.13;
  float a = body * 0.93 + (1.0 - body) * (near * 0.34 + far * 0.06);
  ${dist ? `float g = mark(p - vec2(0.00042, 0.0008) - vEye.xy * 0.12), gb = 1.0 - smoothstep(-px, px * 2.0, g); // back of the glass
  col += vec3(0.42, 0.004, 0.012) * gb * (1.0 - body); a += 0.05 * gb * (1.0 - body);` : ''}
  if (max(col.r, a) < 0.002) discard;
  gl_FragColor = vec4(col, min(a, 1.0));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  return m;
}
const cache = new Map();
export function reticleMesh(geo, o) {
  const k = JSON.stringify(o); if (!cache.has(k)) cache.set(k, material(o));
  const m = new THREE.Mesh(geo, cache.get(k)); m.name = 'lit-reticle'; m.frustumCulled = false; m.renderOrder = 12; m.onBeforeRender = tick; return m;
}
// front pane of an optic's glass (a node of optics.glb), as a geometry in the space of the optic
export function frontPane(lens) {
  const P = [], v = new THREE.Vector3(); lens.updateMatrixWorld(true);
  lens.traverse(o => { if (!o.isMesh) return; const A = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : A.count;
    for (let t = 0; t < n; t += 3) { const q = []; for (let k = 0; k < 3; k++) q.push(...v.fromBufferAttribute(A, I ? I.getX(t + k) : t + k).applyMatrix4(o.matrixWorld).toArray()); if (q[2] + q[5] + q[8] < 0) P.push(...q); } });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
}
