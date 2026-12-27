// Atmosphere & rendering: sky, sun + shadows, hemi fill, PMREM env, fog, distant skyline/hills, dust motes, post-processing.
import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { rng } from './textures.js';
import { col } from './build.js';
import { hdEnabled } from './hdmap.js';
import { ALT } from './maps/index.js';

// HD look (photoreal map): lower late-afternoon sun, long shadows, less fill light (contrast), deeper haze
export const HD_LOOK = hdEnabled();
const LIGHT = HD_LOOK && ALT?.LIGHT || null; // a map's own sun and haze
export const SUN_ELEV = LIGHT?.elev ?? (HD_LOOK ? 26 : 38), SUN_AZ = LIGHT?.az ?? 245; // degrees; azimuth measured from -z (north) clockwise -> 220 = south-west

// Aerial perspective for every fogged material (three's fog chunks): the haze scatters the sun forward, so it glows warm
// towards the sun and stays pale and cooler away from it, and it lies thicker near the ground. The colours scale the
// scene's fog colour: night and weather keep working. Costs a few instructions, no pass.
function sunHaze(sunDir) {
  const C = THREE.ShaderChunk, v = `vec3(${sunDir.x.toFixed(4)}, ${sunDir.y.toFixed(4)}, ${sunDir.z.toFixed(4)})`;
  C.fog_pars_vertex = C.fog_pars_vertex.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogV;');
  C.fog_vertex = C.fog_vertex.replace('vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogV = mvPosition.xyz;');
  C.fog_pars_fragment = C.fog_pars_fragment.replace('varying float vFogDepth;', 'varying float vFogDepth; varying vec3 vFogV;');
  C.fog_fragment = C.fog_fragment.replace('gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );', `
    float fogL = length( vFogV ); vec3 fogD = ( vec4( vFogV / max( fogL, 1e-3 ), 0.0 ) * viewMatrix ).xyz; // view -> world (rotation only)
    float fogS = max( dot( fogD, ${v} ), 0.0 ), fogY = cameraPosition.y + fogD.y * fogL;
    vec3 fogC = fogColor * mix( vec3( 0.93, 0.98, 1.06 ), vec3( 1.22, 1.06, 0.82 ), smoothstep( 0.0, 1.0, fogS ) ) * ( 1.0 + 0.9 * pow( fogS, 6.0 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, clamp( fogFactor * ( 0.72 + 0.6 * exp( - max( fogY, 0.0 ) * 0.12 ) ) * ( 1.0 + 0.8 * pow( fogS, 4.0 ) ), 0.0, 1.0 ) );`);
}

export function buildAtmosphere(ctx) {
  const { scene, renderer } = ctx;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - SUN_ELEV), THREE.MathUtils.degToRad(180 - SUN_AZ));
  if (HD_LOOK) sunHaze(sunDir);
  // Sky dome
  const sky = new Sky(); sky.scale.setScalar(900);
  const u = sky.material.uniforms;
  u.turbidity.value = LIGHT?.turbidity ?? (HD_LOOK ? 7.5 : 5.5); u.rayleigh.value = LIGHT?.rayleigh ?? (HD_LOOK ? 1.2 : 1.5); u.mieCoefficient.value = HD_LOOK ? 0.009 : 0.006; u.mieDirectionalG.value = 0.86; u.sunPosition.value.copy(sunDir);
  scene.add(sky);
  // Environment lighting from the sky
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene(); const sky2 = new Sky(); sky2.scale.setScalar(900); sky2.material.uniforms = THREE.UniformsUtils.clone(u); sky2.material.uniforms.sunPosition.value.copy(sunDir); envScene.add(sky2);
  scene.environment = pm.fromScene(envScene, 0.02, 1, 1000).texture; scene.environmentIntensity = HD_LOOK ? 0.5 : 0.6; // readability pass: brighter shade
  // Real-world reflections: CC0 Poly Haven HDRI (vendored from the three.js repo). Falls back to the sky PMREM.
  let hdrSrc = null; // kept (CPU copy) to rebuild the PMREM after a WebGL context loss (render targets are lost)
  let envReady; const ready = new Promise(r => { envReady = r; }); // the final reflections are in (another PMREM = other shaders)
  if (LIGHT?.env === 'sky') { pm.dispose(); envReady(); } else new RGBELoader().load( // 'sky': a map at noon keeps the reflections of its own sky
    './assets/world/venice_sunset_1k.hdr', (hdr) => {
    hdr.mapping = THREE.EquirectangularReflectionMapping; hdrSrc = hdr;
    const env = pm.fromEquirectangular(hdr).texture; hdr.dispose(); pm.dispose();
    scene.environment = env; scene.environmentRotation = new THREE.Euler(0, THREE.MathUtils.degToRad(-SUN_AZ + 90), 0); envReady();
  }, undefined, () => { pm.dispose(); envReady(); });
  const rebuildEnv = () => {
    const g = new THREE.PMREMGenerator(renderer);
    scene.environment = hdrSrc ? g.fromEquirectangular(hdrSrc).texture : g.fromScene(envScene, 0.02, 1, 1000).texture;
    hdrSrc?.dispose(); g.dispose();
  };
  scene.fog = HD_LOOK ? new THREE.FogExp2(LIGHT?.fog ?? 0xc9bba6, LIGHT?.haze ?? 0.0042) : new THREE.FogExp2(0xd8c0a0, 0.0022); // lighter haze for readability
  // Sun
  const sun = HD_LOOK ? new THREE.DirectionalLight(LIGHT?.sun ?? 0xffcf9a, LIGHT?.sunPower ?? 5.0) : new THREE.DirectionalLight(0xffdcb0, 4.2);
  sun.position.copy(sunDir).multiplyScalar(120); sun.castShadow = true;
  scene.add(sun, sun.target);
  const sc = sun.shadow.camera;
  // fit an ortho frustum to a box of the map in light view space. The grand map is 352 m wide: the shadow map covers the
  // region of the active objectives only (index.js setObjectives), so texel density stays as on the Citadelle alone.
  function fitShadow(x0 = -83, x1 = 83, z0 = -67, z1 = 59) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    sun.position.copy(sunDir).multiplyScalar(120).add(new THREE.Vector3(cx, 0, cz)); sun.target.position.set(cx, 0, cz); sun.target.updateMatrixWorld();
    const cam = new THREE.OrthographicCamera(); cam.position.copy(sun.position); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld();
    const inv = cam.matrixWorld.clone().invert(); let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
    for (const x of [x0, x1]) for (const y of [0, 22]) for (const z of [z0, z1]) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(inv);
      mnx = Math.min(mnx, p.x); mxx = Math.max(mxx, p.x); mny = Math.min(mny, p.y); mxy = Math.max(mxy, p.y); mnz = Math.min(mnz, -p.z); mxz = Math.max(mxz, -p.z);
    }
    sc.left = mnx; sc.right = mxx; sc.bottom = mny; sc.top = mxy; sc.near = Math.max(0.5, mnz - 5); sc.far = mxz + 5; sc.updateProjectionMatrix();
    sun.updateMatrixWorld();
  }
  fitShadow();
  sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2;
  const hemi = HD_LOOK ? new THREE.HemisphereLight(LIGHT?.sky ?? 0xcdd0d4, LIGHT?.ground ?? 0xa88a62, 0.72) : new THREE.HemisphereLight(0xcfe0ff, 0xb08a64, 0.95); scene.add(hemi); if (HD_LOOK && LIGHT?.groundPower) hemi.groundColor.multiplyScalar(LIGHT.groundPower); // snow sends much more light back up than streets do
  // bounce fill from the opposite side (no shadow): lifts shaded streets so soldiers stay readable
  const bounce = new THREE.DirectionalLight(LIGHT?.bounce ?? 0xffd9b0, HD_LOOK ? 0.5 : 0.55); bounce.position.set(-sunDir.x * 100, 40, -sunDir.z * 100); scene.add(bounce);
  return { sky, sun, hemi, bounce, sunDir, fitShadow, rebuildEnv, ready };
}

// Hills ring, out-of-bounds skyline, landmarks (bell tower N, cranes E, water tower W). No colliders.
export function buildDistant(G, scene) {
  const r = rng(99);
  // hills
  const hg = new THREE.CylinderGeometry(330, 360, 1, 96, 6, true); const P = hg.attributes.position;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), t = P.getY(i) + 0.5;
    const south = Math.max(0, Math.sin(a)); const hh = (22 + 18 * Math.sin(a * 3 + 1) + 10 * Math.sin(a * 7.3) + 6 * Math.sin(a * 17.1)) * (1 - south * 0.97); P.setY(i, t * hh - 2); const k = 1 - t * 0.12; P.setX(i, x * k); P.setZ(i, z * k); }
  hg.computeVertexNormals();
  const hills = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: 0x8c8460, roughness: 1, side: THREE.BackSide })); scene.add(hills);
  const land = new THREE.Mesh(new THREE.PlaneGeometry(800, 456), new THREE.MeshStandardMaterial({ color: 0xa8956f, roughness: 1 })); land.rotation.x = -Math.PI / 2; land.position.set(0, -0.05, 56 - 228); scene.add(land);
  // skyline blocks around the walls
  const tints = [0xe9d3a8, 0xf1e4c8, 0xdcae7e, 0xe8c9a6, 0xd59a6f, 0xe6d9b8];
  for (let i = 0; i < 150; i++) { // out-of-bounds town around the grand map (x[-176,176], z[-64,56])
    const a = r() * Math.PI * 2, d = 196 + r() * 70, x = Math.cos(a) * d * 1.12, z = Math.sin(a) * d * 0.62 - 40, w = 8 + r() * 14, dd = 8 + r() * 14, h = 10 + r() * 16;
    if (z > 30 || (Math.abs(x) < 190 && z > -82)) continue;
    G.plaster.box(x - w / 2, 0, z - dd / 2, x + w / 2, h, z + dd / 2, col(tints[i % tints.length]), 'ny', 4);
  }
  // bell tower (north)
  const tx = -24, tz = -100; G.stone.box(tx - 3, 0, tz - 3, tx + 3, 26, tz + 3, col(0xe8d8bd), 'ny');
  G.stone.box(tx - 3.4, 26, tz - 3.4, tx + 3.4, 27, tz + 3.4, col(0xf0e2c8), 'ny');
  G.roof.add(new THREE.ConeGeometry(4.2, 7, 4), new THREE.Matrix4().compose(new THREE.Vector3(tx, 30.5, tz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)), new THREE.Vector3(1, 1, 1)), [1, 1, 1], 2);
  // cranes (east, docks)
  for (const [cx, cz, ry] of [[206, 20, 0.4], [214, 52, -0.3]]) {
    const yel = col(0xd9a230); const m = new THREE.Matrix4();
    const add = (x0, y0, z0, x1, y1, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.compose(new THREE.Vector3(cx, 0, cz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(1, 1, 1)); G.paint.add(g, m, yel); };
    add(-1, 0, -1, 1, 38, 1); add(-30, 38, -0.8, 18, 40, 0.8); add(-2, 40, -0.6, 2, 46, 0.6); add(10, 34, -2, 16, 38, 2);
  }
  // water tower (west)
  const wx = -206, wz = -20; for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) G.metal.box(wx + a - 0.3, 0, wz + b - 0.3, wx + a + 0.3, 18, wz + b + 0.3, col(0x6d6f70), 'ny');
  G.metal.add(new THREE.CylinderGeometry(5, 5, 7, 20), new THREE.Matrix4().makeTranslation(wx, 21.5, wz), col(0xc9c4b8));
  G.metal.add(new THREE.ConeGeometry(5.3, 2.5, 20), new THREE.Matrix4().makeTranslation(wx, 26.2, wz), col(0x8f8a80));
}

export function buildDust(scene, uTime) {
  const N = 1400, r = rng(7), p = new Float32Array(N * 3), s = new Float32Array(N);
  for (let i = 0; i < N; i++) { p[i * 3] = -78 + r() * 156; p[i * 3 + 1] = 0.2 + r() * 10; p[i * 3 + 2] = -62 + r() * 116; s[i] = r(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('seed', new THREE.BufferAttribute(s, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime, uPR: { value: Math.min(devicePixelRatio, 2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float seed; uniform float uTime, uPR; varying float vA;
      void main(){ vec3 p = position; float t = uTime * (0.08 + seed * 0.1) + seed * 40.0;
        p += vec3(sin(t) * 1.4, sin(t * 1.7) * 0.5, cos(t * 0.8) * 1.4);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        float d = -mv.z; vA = smoothstep(0.5, 2.0, d) * (1.0 - smoothstep(10.0, 22.0, d)) * (0.5 + 0.5 * sin(t * 3.0));
        gl_PointSize = uPR * (1.2 + seed * 2.4) * 18.0 / d; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * 0.35 * vA * smoothstep(0.5, 0.0, d), 1.0); }`,
  });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts); return pts;
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.2 }, uNight: { value: 0 }, uHD: { value: HD_LOOK ? 1 : 0 }, uSat: { value: LIGHT?.sat ?? (HD_LOOK ? 0.94 : 1.1) }, uCon: { value: LIGHT?.contrast ?? (HD_LOOK ? 1.12 : 1.05) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uNight, uHD, uSat, uCon; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, mix(uSat, min(uSat, 1.0), uNight));                   // saturation (HD: photographic, less candy)
      c = mix(c, c * vec3(1.04, 1.0, 0.94), smoothstep(0.4, 1.0, l)); // warm highlights
      c = mix(c, c * mix(vec3(0.97, 0.99, 1.03), vec3(0.97, 0.985, 1.02), uHD), 1.0 - smoothstep(0.0, 0.35, l)); // cool shadows (barely in HD: the shade is lit by the sunlit walls)
      c = mix(c, c * vec3(0.8, 0.92, 1.25), uNight * (1.0 - smoothstep(0.0, 0.45, l))); // night: moonlit blue darks
      c = c + (1.0 - c) * (0.025 - 0.013 * uNight - 0.012 * uHD); // shadow lift for readability (less at night: keep the blacks)
      c = (c - 0.5) * mix(uCon, min(uCon, 1.12), uNight) + 0.5;
      vec2 q = vUv - 0.5; c *= 1.0 - (uVig + uNight * 0.3 + uHD * 0.12) * dot(q, q) * 1.6;
      c += (h(vUv * 1000.0 + fract(uTime)) - 0.5) * (0.018 + 0.012 * uNight); // a touch more grain at night
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`,
};

// Tone mapping and grading in one full-screen pass instead of two (same maths, one half-float round trip less). The grade
// source stays GradeShader: its main() becomes a function of the tone-mapped colour. Returns { uniforms } like a pass, or
// null (separate pass kept) if GradeShader no longer has the expected first / last line.
function mergeGrade(output) {
  const IN = /void main\(\)\{ vec3 c = texture2D\(tDiffuse, vUv\)\.rgb;/, OUT = /gl_FragColor = vec4\(clamp\(c, 0\.0, 1\.0\), 1\.0\); \}\s*$/;
  const src = GradeShader.fragmentShader, m = output.material, end = m.fragmentShader.lastIndexOf('}');
  if (!IN.test(src) || !OUT.test(src) || end < 0) { console.warn('[world] grade not merged'); return null; }
  const fn = src.replace('uniform sampler2D tDiffuse;', '').replace('varying vec2 vUv;', '').replace(IN, 'vec3 gradeColor(vec3 c){').replace(OUT, 'return clamp(c, 0.0, 1.0); }');
  const at = m.fragmentShader.indexOf('void main()');
  m.fragmentShader = m.fragmentShader.slice(0, at) + fn + '\n' + m.fragmentShader.slice(at, end) + '  gl_FragColor = vec4(gradeColor(gl_FragColor.rgb), 1.0);\n}';
  const uniforms = THREE.UniformsUtils.clone(GradeShader.uniforms); delete uniforms.tDiffuse;
  Object.assign(m.uniforms, uniforms); output.uniforms = m.uniforms; m.needsUpdate = true;
  return { uniforms };
}

export function buildComposer(ctx, extras) {
  const { renderer, scene, camera } = ctx;
  const w = innerWidth, h = innerHeight;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, w, h);
  gtao.output = GTAOPass.OUTPUT.Default; gtao.blendIntensity = 0.9;
  gtao.updateGtaoMaterial({ radius: 0.9, distanceExponent: 1.4, thickness: 1.5, scale: 1.0, distanceFallOff: 1.0 });
  gtao.updatePdMaterial?.({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  { // hide viewmodel (camera children), sky, decals & water from the AO normal/depth pre-pass
    const orig = gtao.render.bind(gtao);
    gtao.render = (...a) => {
      const hidden = [...camera.children, ...extras.noAO].filter(o => o.visible); hidden.forEach(o => (o.visible = false));
      const hooks = scene.userData.passHooks; if (hooks) for (const h of hooks) h('ao'); // soldiers: LOD1 at most for AO
      try { orig(...a); } finally { hidden.forEach(o => (o.visible = true)); if (hooks) for (const h of hooks) h(null); }
    };
  }
  // AO is low-frequency and denoised: compute it below the output resolution (the blend upsamples it). The scale follows
  // the pixel ratio so the AO buffer stays ~0.75 of the CSS resolution: 0.75 at pr 1, 0.5 at pr 1.5. 1.8-4x fewer AO
  // fragments, and the normal/depth pre-pass (a 2nd full scene render) shrinks with it.
  { const setSize = gtao.setSize.bind(gtao);
    gtao.setSize = (w, h) => { const s = Math.min(0.75, Math.max(0.5, 0.75 / renderer.getPixelRatio())); setSize(Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))); };
    gtao.setSize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); }
  composer.addPass(gtao);
  const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.22, 0.5, 0.92); composer.addPass(bloom);
  // NaN / Inf guard: one bad pixel (a broken normal map, a specular peak above the half-float range) goes through the
  // bloom's blur chain and comes back as a large black blob over the screen. Its entry (the high-pass) now reads such
  // pixels as black and caps the rest, so at worst a few pixels are wrong, never a patch of the screen.
  { const m = bloom.materialHighPassFilter;
    m.fragmentShader = m.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );',
      'vec4 texel = texture2D( tDiffuse, vUv ); texel.rgb = any(isnan(texel.rgb)) || any(isinf(texel.rgb)) ? vec3(0.0) : min(texel.rgb, vec3(1000.0));');
    m.needsUpdate = true; }
  const output = new OutputPass(); composer.addPass(output);
  const grade = mergeGrade(output) || new ShaderPass(GradeShader); if (grade.isPass) composer.addPass(grade);
  const smaa = new SMAAPass(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); composer.addPass(smaa);
  for (const rt of [smaa.edgesRT, smaa.weightsRT]) rt.texture.type = THREE.UnsignedByteType; // 0..1 masks (RGBA8 in the reference SMAA): half the bandwidth
  return { composer, gtao, bloom, grade, smaa };
}
