// Lagoon and sky of « L'Archipel ». The water is one plane lit like everything else (sun, shadows, fog, night), whose colour, clearness and
// foam come from a small map of the shores: clear on the sand, turquoise in the lagoon, deep blue at sea. No refraction pass, no reflection pass.
import * as THREE from 'three';

const NOISE = /* glsl */`
  float lgH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float lgN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lgH(i), lgH(i + vec2(1, 0)), f.x), mix(lgH(i + vec2(0, 1)), lgH(i + vec2(1, 1)), f.x), f.y); }
  float lgF(vec2 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++) { a += w * lgN(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 9.7; w *= 0.5; } return a; }`;

// N nodes every metre from x0: height(i, j) of the sand, dist(i, j) to the shore
export function lagoon({ level, N, x0, height, dist }) {
  const D = new Uint8Array(N * N * 2); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { D[(j * N + i) * 2] = Math.max(0, Math.min(255, (level - height(i, j)) / 2 * 255 + 64)); D[(j * N + i) * 2 + 1] = Math.min(255, dist(i, j) / 9 * 255); } // under water: 64 = the waterline
  const map = new THREE.DataTexture(D, N, N, THREE.RGFormat); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true;
  const time = { value: 0 }, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.09, metalness: 0, transparent: true, depthWrite: false }); m.name = 'water_lagoon';
  m.onBeforeCompile = sh => {
    sh.uniforms.uShore = { value: map }; sh.uniforms.uT = time; sh.uniforms.uRect = { value: new THREE.Vector3(x0 - 0.5, x0 - 0.5, N) };
    sh.vertexShader = 'varying vec3 vLg;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vLg = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLg; uniform sampler2D uShore; uniform float uT; uniform vec3 uRect;' + NOISE)
      .replace('#include <map_fragment>', `
        vec2 lgUv = (vLg.xz - uRect.xy) / uRect.z; vec2 lgS = texture2D(uShore, lgUv).rg; float lgIn = step(0.0, min(min(lgUv.x, lgUv.y), min(1.0 - lgUv.x, 1.0 - lgUv.y)));
        float lgD = mix(1.6, (lgS.r - 0.251) * 2.0, lgIn), lgR = mix(9.0, lgS.g * 9.0, lgIn), lgOut = max(abs(vLg.x), abs(vLg.z)) - 96.0; // metres of water, metres to the shore, metres out at sea
        float lgB = lgF(vLg.xz * 0.045 + 3.0), lgA = lgF(vLg.xz * 0.21);
        vec3 lgC = mix(vec3(0.20, 0.66, 0.60), vec3(0.035, 0.47, 0.52), smoothstep(1.0, 5.5, lgR + (lgA - 0.5) * 3.0));
        lgC = mix(lgC, vec3(0.012, 0.33, 0.46), smoothstep(5.0, 9.0, lgR) * smoothstep(0.42, 0.62, lgB) * 0.8);
        lgC = mix(lgC, vec3(0.006, 0.115, 0.27), smoothstep(-4.0, 75.0, lgOut + (lgB - 0.5) * 50.0));
        // light dancing on the sand
        vec2 lgQ = vLg.xz * 0.9 + vec2(lgA * 1.6); float lgK = abs(lgN(lgQ + uT * 0.35) - lgN(lgQ * 1.17 - uT * 0.3 + 5.0)); lgC += vec3(0.10, 0.16, 0.13) * pow(1.0 - lgK, 9.0) * (1.0 - smoothstep(2.0, 8.0, lgR));
        // foam: a line that comes and goes on the beach, a thin one behind it
        float lgW = lgD + 0.035 * sin(uT * 0.8 + lgB * 22.0), lgE = lgN(vLg.xz * 3.1 + uT * 0.2) * 0.6 + lgN(vLg.xz * 8.3 - uT * 0.15) * 0.4;
        float lgFm = lgIn * (smoothstep(0.075, 0.02, lgW) * smoothstep(0.34, 0.62, lgE + 0.10) + 0.4 * smoothstep(0.04, 0.0, abs(lgW - 0.24 - 0.09 * lgA)) * smoothstep(0.45, 0.7, lgE)); lgFm = clamp(lgFm, 0.0, 1.0);
        diffuseColor.rgb = mix(lgC * 0.86, vec3(0.95, 0.98, 0.97), lgFm); diffuseColor.a = max(smoothstep(-0.02, 0.95, lgW) * 0.96 + 0.04 * step(0.0, lgW), lgFm * 0.7) * smoothstep(-0.03, 0.02, lgW);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.9, lgFm);')
      .replace('#include <normal_fragment_maps>', `
        { float lgV = length(vLg - cameraPosition), lgZ = 1.0 / (1.0 + lgV * 0.035); vec2 p = vLg.xz, e = vec2(0.07, 0.0), w = vec2(0.0);
          p = p * 0.62 + uT * vec2(0.16, 0.11); w += vec2(lgN(p + e.xy) - lgN(p - e.xy), lgN(p + e.yx) - lgN(p - e.yx)) * 0.55;
          p = vLg.zx * 1.7 - uT * vec2(0.23, 0.31); vec2 q = vec2(lgN(p + e.xy) - lgN(p - e.xy), lgN(p + e.yx) - lgN(p - e.yx)); w += q.yx * 0.5;
          normal = normalize((viewMatrix * vec4(normalize(vec3(-w.x * lgZ, 0.55, -w.y * lgZ)), 0.0)).xyz); }`);
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700, 1, 1).rotateX(-Math.PI / 2), m); mesh.position.y = level; mesh.name = 'map_water'; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = -1; mesh.userData.static = true;
  return { mesh, update: t => { time.value = t; } };
}

// blue sky and trade-wind clouds; its brightness follows the haze of the scene, so night and weather darken it too
export function islandSky(fog) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(430, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { c: { value: fog.color }, c0: { value: fog.color.clone() } },
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 v; uniform vec3 c, c0;${NOISE}
      void main(){ vec3 d = normalize(v); float h = max(d.y, 0.0); vec3 k = mix(vec3(0.42, 0.72, 0.95), vec3(0.11, 0.39, 0.88), smoothstep(0.0, 0.22, h)); k = mix(k, vec3(0.03, 0.17, 0.60), smoothstep(0.16, 0.9, h));
        vec2 p = d.xz / (h + 0.09) * 0.62; float n = lgF(p + 4.0), f = smoothstep(0.50, 0.74, n + 0.12 * lgF(p * 4.1)) * smoothstep(0.015, 0.12, h), s = smoothstep(0.5, 0.9, lgF(p * 1.02 + 4.05) + 0.1);
        k = mix(k, mix(vec3(1.1), vec3(0.62, 0.74, 0.90), s * 0.8), f * 0.9);
        vec3 q = c / max(c0, vec3(0.01)); gl_FragColor = vec4(k * q, 0.97 * smoothstep(0.03, 0.45, dot(q, vec3(0.333))));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` })); m.name = 'haze_sky'; m.renderOrder = -5; return m;
}
