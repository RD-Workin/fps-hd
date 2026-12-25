// Light snow falling around the camera, world-anchored: one draw call, no CPU work per flake. Nothing falls under a deck, a
// roof or indoors (weather.js keeps the height of the colliders' tops). Colour: the fog's, a little lighter, so night and
// weather take it along.
import * as THREE from 'three';

export function buildSnowfall(scene, uTime, roof, { flakes = 3200, box = 17, height = 14 } = {}) {
  const a = new Float32Array(flakes * 4); let s = 987654321; for (let i = 0; i < a.length; i++) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; a[i] = s / 4294967296; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flakes * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(a, 4));
  const U = { uTime, uCam: { value: new THREE.Vector3() }, uSize: { value: 1 }, uRoof: { value: null }, uRoofB: { value: null }, uFog: { value: scene.fog.color } };
  const m = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 seed; uniform float uTime, uSize; uniform vec3 uCam; uniform sampler2D uRoof; uniform vec4 uRoofB; varying float vA;
      const float B = ${box.toFixed(1)}, H = ${height.toFixed(1)};
      void main(){
        float t = uTime * (0.8 + 0.4 * seed.w), a = seed.w * 40.0 + uTime * (0.7 + seed.z); vec3 q = vec3(seed.x * 2.0 * B + 1.1 * t, seed.y * H - 1.15 * t, seed.z * 2.0 * B + 0.5 * t), lo = uCam - vec3(B, H * 0.4, B);
        vec3 p = lo + mod(q - lo, vec3(2.0 * B, H, 2.0 * B)) + 0.18 * vec3(sin(a), 0.0, cos(a * 0.8));
        float d = distance(p, uCam), roof = texture2D(uRoof, (p.xz - uRoofB.xy) * uRoofB.zw).r;
        vA = p.y < roof ? 0.0 : smoothstep(0.6, 2.0, d) * (1.0 - smoothstep(B * 0.6, B, d));
        gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = max(1.0, uSize * (0.016 + 0.018 * seed.w) / gl_Position.w);
      }`,
    fragmentShader: `uniform vec3 uFog; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = vA * 0.85 * smoothstep(0.5, 0.22, d); if (a < 0.01) discard; gl_FragColor = vec4(uFog * 1.5 + 0.05, a); }`,
  });
  const pts = new THREE.Points(g, m), size = new THREE.Vector2(); pts.frustumCulled = false; pts.name = 'snowfall'; pts.renderOrder = 3;
  pts.onBeforeRender = (r, _, cam) => { if (!U.uRoof.value) { const h = roof(); U.uRoof.value = h.tex; U.uRoofB.value = h.rect; } cam.getWorldPosition(U.uCam.value); r.getDrawingBufferSize(size); U.uSize.value = size.y * cam.projectionMatrix.elements[5]; };
  scene.add(pts); return pts;
}
