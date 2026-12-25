// Météo : dégagé / pluie / orage / brouillard. Combines with « Ops de nuit » (night.js) and every game mode.
//
// Look (no shader recompile when switching: only uniforms, light intensities, fog and material scalars change):
//   - overcast: sun dimmed (same direction, so the cached shadow map stays valid), hemi / env / exposure lowered, sky dome
//     replaced by a flat background of the fog colour (the horizon melts into the fog), denser fog;
//   - wet streets: rougness x0.5 and albedo x0.8 on the stone / plaster / ground materials (puddle-like sheen);
//   - rain: ONE instanced draw call of camera-facing streaks in a box around the camera, world-anchored (they do not
//     follow the view), cut under roofs / awnings / inside buildings by a height map of the collider tops (vertex-shader
//     texture fetch, built once) + ONE draw call of ground splashes (HIGH only) placed on that same height map;
//   - storm: heavier rain + lightning flashes (hemi / background spike) and thunder ('weather:thunder', audio module);
//   - fog: dense pale fog, bots see less far (world.visibility, read by bots/bot.js perception).
// Cost: 2 draw calls, ~30 k vertices (HIGH) / 1 draw call, ~10 k vertices (LOW). No CPU work per drop.
import * as THREE from 'three';

export const WEATHERS = ['clear', 'rain', 'storm', 'fog'];
const P = {
  //        sun   hemi  bounce env   expo  fog colour (day / night)       fog density (min)  visibility (m, bots)  rain  wet
  clear: null,
  rain: { sun: 0.32, hemi: 0.82, bounce: 0.45, env: 0.7, expo: 0.94, fog: 0x8b939c, fogN: 0x0b0f16, dens: 0.0075, densN: 0.02, vis: 120, rain: 0.65, wet: 1 },
  storm: { sun: 0.16, hemi: 0.7, bounce: 0.3, env: 0.55, expo: 0.9, fog: 0x6c7480, fogN: 0x080b12, dens: 0.0105, densN: 0.023, vis: 95, rain: 1, wet: 1 },
  fog: { sun: 0.42, hemi: 0.95, bounce: 0.5, env: 0.8, expo: 1.0, fog: 0xbfc3c2, fogN: 0x161b24, dens: 0.03, densN: 0.042, vis: 48, rain: 0, wet: 0.35 },
};
const RAIN = { box: 22, height: 22, speed: 15, len: 0.55, width: 0.011, dropsHigh: 9000, dropsLow: 3500, splashes: 900, splashR: 13 };

export function createWeather(ctx, { atm, night, mats, dust, noAO, bounds }) {
  const { scene, camera, renderer, physics } = ctx;
  let kind = 'clear', quality = 'high', base = null;

  // ---------- collider-top height map (rain cut under roofs, splash height) ----------
  const RES = 0.5, X0 = bounds.minX - 24, Z0 = bounds.minZ - 24, W = Math.ceil((bounds.maxX - bounds.minX + 48) / RES), H = Math.ceil((bounds.maxZ - bounds.minZ + 48) / RES);
  const hData = new Float32Array(W * H);
  let hTex = null;
  function buildHeights() {
    hData.fill(0);
    for (const c of physics.colliders) {
      const b = c.box; if (b.max.y < 0.15 || b.max.y - b.min.y > 60) continue;
      const i0 = Math.max(0, Math.floor((b.min.x + 0.1 - X0) / RES)), i1 = Math.min(W - 1, Math.floor((b.max.x - 0.1 - X0) / RES));
      const j0 = Math.max(0, Math.floor((b.min.z + 0.1 - Z0) / RES)), j1 = Math.min(H - 1, Math.floor((b.max.z - 0.1 - Z0) / RES));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * W + i; if (b.max.y > hData[k]) hData[k] = b.max.y; }
    }
    hTex = new THREE.DataTexture(hData, W, H, THREE.RedFormat, THREE.FloatType);
    hTex.minFilter = hTex.magFilter = THREE.NearestFilter; hTex.needsUpdate = true;
    U.uRoof.value = hTex;
  }
  // top of the highest collider over (x, z): a roof / awning above the camera means "under cover"
  const roofAt = (x, z) => { const i = Math.floor((x - X0) / RES), j = Math.floor((z - Z0) / RES); return i < 0 || j < 0 || i >= W || j >= H ? 0 : hData[j * W + i]; };

  // ---------- rain streaks: instanced camera-facing quads ----------
  const U = {
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uRoof: { value: null }, uRoofB: { value: new THREE.Vector4(X0, Z0, 1 / (W * RES), 1 / (H * RES)) },
    uWind: { value: new THREE.Vector2(1.2, 0.6) }, uColor: { value: new THREE.Color(0.62, 0.66, 0.72) }, uAlpha: { value: 0.32 }, uFlash: { value: 0 },
  };
  const quad = (corners) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const rng = (() => { let s = 1234567; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; })();
  const dropGeo = quad([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]);
  { const n = RAIN.dropsHigh, a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = rng(); dropGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); }
  dropGeo.instanceCount = RAIN.dropsHigh;
  const dropMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform sampler2D uRoof; uniform vec4 uRoofB;
      varying float vA; varying float vX;
      const float B = ${RAIN.box.toFixed(1)}, HH = ${RAIN.height.toFixed(1)}, SPD = ${RAIN.speed.toFixed(1)};
      void main(){
        float spd = SPD * (0.85 + 0.3 * seed.w);
        vec3 p;
        p.x = uCam.x - B + mod(seed.x * 2.0 * B + uWind.x * uTime - (uCam.x - B), 2.0 * B);
        p.z = uCam.z - B + mod(seed.y * 2.0 * B + uWind.y * uTime - (uCam.z - B), 2.0 * B);
        p.y = uCam.y - HH * 0.35 + mod(seed.z * HH - uTime * spd - (uCam.y - HH * 0.35), HH);
        float roof = texture2D(uRoof, (p.xz - uRoofB.xy) * uRoofB.zw).r;
        vec3 v = normalize(vec3(uWind.x, -spd, uWind.y));
        vec3 side = normalize(cross(v, p - uCam));
        float len = ${RAIN.len.toFixed(2)} * (0.7 + 0.6 * seed.w);
        vec3 w = p - v * len * position.y + side * ${RAIN.width.toFixed(3)} * position.x * (1.0 + 0.05 * distance(p, uCam));
        float d = distance(p.xz, uCam.xz);
        vA = (p.y < roof ? 0.0 : 1.0) * smoothstep(0.5, 2.0, distance(p, uCam)) * (1.0 - smoothstep(B * 0.7, B, d));
        vX = position.x;
        gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(w, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha, uFlash; varying float vA; varying float vX;
      void main(){ float a = uAlpha * vA * (1.0 - vX * vX); if (a < 0.004) discard; gl_FragColor = vec4(uColor * (1.0 + uFlash * 3.0), a); }`,
  });
  const drops = new THREE.Mesh(dropGeo, dropMat);
  drops.frustumCulled = false; drops.visible = false; drops.renderOrder = 3; drops.name = 'weather_rain';
  scene.add(drops); noAO.push(drops);

  // ---------- splashes: little crowns on the ground / roofs around the camera (HIGH) ----------
  const splGeo = quad([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]);
  { const n = RAIN.splashes, a = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) a[i] = rng(); splGeo.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); }
  splGeo.instanceCount = RAIN.splashes;
  const splMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    vertexShader: `attribute vec4 seed; uniform float uTime; uniform vec3 uCam; uniform sampler2D uRoof; uniform vec4 uRoofB;
      varying float vA; varying vec2 vUv; varying float vK;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float per = 0.45 + 0.35 * seed.w, t = uTime / per + seed.z, cyc = floor(t); float k = fract(t);
        float a = h(cyc * 12.9898 + seed.x * 78.233) * 6.2831, r = sqrt(h(cyc * 4.1414 + seed.y * 37.719)) * ${RAIN.splashR.toFixed(1)};
        vec2 xz = uCam.xz + vec2(cos(a), sin(a)) * r;
        float y = texture2D(uRoof, (xz - uRoofB.xy) * uRoofB.zw).r;
        float s = 0.04 + 0.14 * k;
        vA = (1.0 - k) * (1.0 - smoothstep(4.0, 8.0, abs(y - uCam.y + 1.0))) * smoothstep(0.6, 2.0, r);
        vUv = position.xz; vK = k;
        gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(xz.x + position.x * s, y + 0.02, xz.y + position.z * s, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: `uniform vec3 uColor; uniform float uAlpha; varying float vA; varying vec2 vUv; varying float vK;
      void main(){ float d = length(vUv); float ring = smoothstep(0.55, 0.85, d) * (1.0 - smoothstep(0.85, 1.0, d)) + (1.0 - smoothstep(0.0, 0.35, d)) * (1.0 - vK) * 0.6;
        float a = ring * vA * uAlpha * 1.4; if (a < 0.004) discard; gl_FragColor = vec4(uColor * a, 1.0); }`,
  });
  const splashes = new THREE.Mesh(splGeo, splMat);
  splashes.frustumCulled = false; splashes.visible = false; splashes.renderOrder = 3; splashes.name = 'weather_splash';
  scene.add(splashes); noAO.push(splashes);

  // ---------- look: snapshot of the current (day / night) lighting, weather applied on top ----------
  const wetMats = mats.filter(m => m && m.isMeshStandardMaterial).map(m => ({ m, r: m.roughness, c: m.color.clone() }));
  const bg0 = scene.background;
  function snapshot() {
    base = {
      sun: atm.sun.intensity, hemi: atm.hemi.intensity, bounce: atm.bounce?.intensity ?? 0, env: scene.environmentIntensity, expo: renderer.toneMappingExposure,
      fog: scene.fog.color.getHex(), dens: scene.fog.density, sky: atm.sky.visible, nsky: night.sky?.visible ?? false,
    };
  }
  const fogCol = new THREE.Color(), flashCol = new THREE.Color(0xc4cfe6), bgCol = new THREE.Color();
  function restore() {
    if (!base) return;
    atm.sun.intensity = base.sun; atm.hemi.intensity = base.hemi; if (atm.bounce) atm.bounce.intensity = base.bounce;
    scene.environmentIntensity = base.env; renderer.toneMappingExposure = base.expo;
    scene.fog.color.setHex(base.fog); scene.fog.density = base.dens;
    atm.sky.visible = base.sky; if (night.sky) night.sky.visible = base.nsky; scene.background = bg0;
    for (const w of wetMats) { w.m.roughness = w.r; w.m.color.copy(w.c); }
  }
  function apply() {
    api.flash = 0; bolt.t = -1; U.uFlash.value = 0;
    restore(); snapshot();
    const p = P[kind], nightOn = night.on;
    drops.visible = splashes.visible = false; api.visibility = Infinity; api.rain = 0;
    if (dust) dust.visible = dustBase && !p;
    if (!p) return;
    atm.sun.intensity = base.sun * p.sun; atm.hemi.intensity = base.hemi * p.hemi; if (atm.bounce) atm.bounce.intensity = base.bounce * p.bounce;
    scene.environmentIntensity = base.env * p.env; renderer.toneMappingExposure = base.expo * p.expo;
    fogCol.setHex(nightOn ? p.fogN : p.fog); scene.fog.color.copy(fogCol); scene.fog.density = Math.max(base.dens, nightOn ? p.densN : p.dens);
    atm.sky.visible = false; if (night.sky) night.sky.visible = false; bgCol.copy(fogCol); scene.background = bgCol;
    for (const w of wetMats) { w.m.roughness = Math.max(0.12, w.r * (1 - 0.5 * p.wet)); w.m.color.copy(w.c).multiplyScalar(1 - 0.2 * p.wet); }
    api.visibility = p.vis; api.rain = p.rain;
    if (p.rain) {
      if (!hTex) buildHeights();
      drops.visible = true; splashes.visible = quality === 'high';
      const lo = quality === 'low';
      dropGeo.instanceCount = Math.round((lo ? RAIN.dropsLow : RAIN.dropsHigh) * (0.55 + 0.45 * p.rain));
      U.uAlpha.value = nightOn ? 0.22 : (kind === 'storm' ? 0.3 : 0.34);
      U.uColor.value.setRGB(...(nightOn ? [0.3, 0.34, 0.42] : [0.62, 0.66, 0.72]));
      U.uWind.value.set(kind === 'storm' ? 3.2 : 1.2, kind === 'storm' ? 1.4 : 0.6);
    }
    if (kind === 'storm') bolt.next = 6 + Math.random() * 8;
  }
  let dustBase = dust?.visible ?? false;

  // ---------- lightning ----------
  const bolt = { next: 8, t: -1, pulses: [] };
  function strike() {
    bolt.t = 0; bolt.pulses = [[0, 0.07, 1], [0.12, 0.05, 0.6], [0.22 + Math.random() * 0.1, 0.12, 0.9]];
    const dist = 300 + Math.random() * 2200; // m: sound travels 343 m/s
    ctx.events?.emit?.('weather:thunder', { delay: dist / 343, dist });
  }

  const _cp = new THREE.Vector3();
  const api = {
    get kind() { return kind; }, visibility: Infinity, rain: 0, covered: 0, flash: 0,
    WEATHERS,
    set(k) { k = WEATHERS.includes(k) ? k : 'clear'; if (k === kind) return kind; kind = k; apply(); ctx.events?.emit?.('world:weather', { kind }); return kind; },
    // world: night.set() just rewrote the base lighting (day <-> night): take it as the new base, weather on top
    onNight(dustVisible) { dustBase = dustVisible; base = null; apply(); },
    setQuality(q, dustVisible) { quality = q; dustBase = dustVisible; apply(); },
    roofAt, roofs() { if (!hTex) buildHeights(); return { tex: hTex, rect: U.uRoofB.value }; }, // the height map, for the snow of maps/polaire.js
    // materials that arrive later (photoreal map, hdmap.js) join the wet look; the current weather is re-applied
    addMats(list) { restore(); for (const m of list) if (m?.isMeshStandardMaterial && !wetMats.some(w => w.m === m)) wetMats.push({ m, r: m.roughness, c: m.color.clone() }); base = null; apply(); },
    update(dt) {
      if (!P[kind]) return;
      U.uTime.value += dt;
      camera.getWorldPosition(_cp); U.uCam.value.copy(_cp);
      const cov = roofAt(_cp.x, _cp.z) > _cp.y + 0.3 ? 1 : 0; // under a roof / awning / inside
      api.covered += (cov - api.covered) * Math.min(1, dt * 3);
      if (kind !== 'storm') return;
      if (bolt.t < 0 && (bolt.next -= dt) <= 0) { strike(); bolt.next = 7 + Math.random() * 14; }
      let f = 0;
      if (bolt.t >= 0) {
        bolt.t += dt;
        for (const [t0, d, k] of bolt.pulses) if (bolt.t >= t0 && bolt.t < t0 + d) f = Math.max(f, k * (1 - (bolt.t - t0) / d * 0.5));
        if (bolt.t > 0.6) bolt.t = -1;
      }
      if (f !== api.flash) {
        api.flash = f; const p = P.storm;
        atm.hemi.intensity = base.hemi * p.hemi + f * (night.on ? 1.6 : 2.4);
        bgCol.setHex(night.on ? p.fogN : p.fog).lerp(flashCol, f * (night.on ? 0.55 : 0.4)); scene.fog.color.copy(bgCol);
        U.uFlash.value = f;
      }
    },
  };
  return api;
}
