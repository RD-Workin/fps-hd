// World module — "Citadelle de Port-Cassis": 10v10 terraced harbour town on 3 levels. Contract: ARCHITECTURE.md + world.md.
import { PHONE, LITE } from '../core/device.js';
import * as THREE from 'three';
import { buildTextures } from './textures.js';
import { Geo, grime, sway, groundMaterial, col } from './build.js';
import { BOUNDS, CORE_BOUNDS, SPAWNS, LABELS, NAV, CTF, DOMINATION, DOMINATION_STARTS, ESCOUADE, GX0, GZ0, GW, GH, CELL } from './layout.js';
import { ALL_SITES, INSERTIONS, POSTS, OBJECTIVES, REGION } from './grand.js';
import { createTerrain, buildTerrain } from './terrain.js';
import { buildBuildings } from './buildings.js';
import { buildRoofAccess, roofNav, roofFloorAt } from './roofaccess.js';
import { createKit } from './props.js';
import { buildShip } from './ship.js';
import { dressZones } from './zones.js';
import { extendKit } from './kit2.js';
import { buildAtmosphere, buildDistant, buildDust, buildComposer } from './env.js';
import { createShadowCache } from './shadowCache.js';
import { buildStoreys, storeyFloorAt, HOUSE_HOLDS } from './storeys.js';
import { createBreakables } from './breakables.js';
import { createNight } from './night.js';
import { createWeather } from './weather.js';
import { createDebris } from './debris.js';
import { loadScans, HD_NEED } from './scans.js';
import { hdEnabled, loadHDMap, hdMaterials, DETAIL } from './hdmap.js';
import { buildGroundMask, createHDDetail } from './hddetail.js';
import { createHDProps } from './hdprops.js';
import { chunkStatics } from '../core/chunks.js';
import { buildShots, loadFit, applyFit } from './shots.js';
import { releaseHidden, prewarm } from './gpuMemory.js';
import { ALT, MAP } from './maps/index.js';
import { buildRuins } from './maps/ruinslook.js';
import { buildSiteMarks } from './maps/sitemarks.js';
import { buildCity } from './maps/villelook.js';
import { buildArchipel } from './maps/archipellook.js';

const LOOKS = { ruines: buildRuins, ville: buildCity, archipel: buildArchipel };

export function createWorld(ctx) {
  const { scene, physics, renderer } = ctx;
  const Tx = buildTextures(renderer);
  const scansDone = () => { ctx.events?.emit?.('world:scans'); renderer.shadowMap.needsUpdate = true; };
  const HD = hdEnabled() && !ALT; // photoreal Port-Cassis (hdmap.js)
  const scans = ALT ? Promise.resolve() : loadScans(Tx, scansDone, HD ? HD_NEED : {});
  const uTime = { value: 0 };
  renderer.toneMappingExposure = 1.22; // readability: bright, readable shade

  // ---------- materials (one merged mesh each) ----------
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  const pbr = (t, o = {}) => std({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, ...o });
  const MAT = {
    plaster: grime(pbr(Tx.plaster), { amount: 0.26 }),
    stone: grime(pbr(Tx.stone), { amount: 0.2, streak: 0.12 }),
    concrete: grime(pbr(Tx.concrete), { amount: 0.22, ground: 1.0 }),
    corr: grime(pbr(Tx.corrugated, { metalness: 0.35 }), { amount: 0.26, ground: 1.2, streak: 0.25 }),
    roof: pbr(Tx.roof),
    metal: pbr(Tx.metal, { metalness: 0.55 }),
    paint: pbr(Tx.metal, { metalness: 0.3 }),
    hull: grime(pbr(Tx.metal, { metalness: 0.45 }), { amount: 0.3, ground: 0.01, streak: 0.3, rust: 0.85 }),
    wood: pbr(Tx.crate),
    bark: pbr(Tx.bark),
    leaf: sway(std({ roughness: 0.92, emissive: 0x16240e }), uTime, { amp: 0.035, freq: 1.2, key: 'leaf', weight: '0.6' }),
    cloth: sway(std({ map: Tx.cloth, side: THREE.DoubleSide, roughness: 0.9 }), uTime, { amp: 0.06, key: 'cloth' }),
    frond: sway(std({ map: Tx.frond, side: THREE.DoubleSide, alphaTest: 0.5, roughness: 0.8 }), uTime, { amp: 0.12, freq: 1.4, key: 'frond', weight: 'uv.y' }),
    facade: std({ map: Tx.facade.map, normalMap: Tx.facade.normalMap, roughnessMap: Tx.facade.roughnessMap, alphaTest: 0.5, vertexColors: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    decal: std({ map: Tx.decals, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 0.9 }),
    glass: std({ roughness: 0.08, metalness: 0.6 }),
    glow: std({ color: 0xffffff, emissive: 0xffb860, emissiveIntensity: 3.0, roughness: 0.4 }),
  };
  const TILE = { plaster: 4, stone: 1.4, concrete: 4, corr: 2.4, roof: 2, metal: 1, paint: 1.5, hull: 3, wood: 1.2, bark: 1, leaf: 1, cloth: 1, frond: 1, facade: 1, decal: 1, glow: 1, glass: 1 };
  const G = {}; for (const k in MAT) G[k] = new Geo(TILE[k]);
  G.groundTop = new Geo(2.4); G.letters = new Geo(1);

  // ---------- colliders: physics + nav (heights relative to the local floor) ----------
  const T = createTerrain();
  const navColliders = [];
  function addSolid(box, material, o = {}) {
    if (!o.navOnly) { const c = physics.add(box, material, null); if (o.floor || (o.invisible && !o.open)) physics.addBase(c, o.invisible); } // open: stops the feet only, a grenade flies through
    if (o.floor || o.noNav) return;
    const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2;
    const f = T.floorAt(cx, cz);
    let h = o.navH ?? (f == null ? 12 : box.max.y - f);
    if (o.navH === 0 || (o.navH == null && box.min.y - (f ?? 0) > 1.7)) return; // overhead masses don't block walking
    navColliders.push({ box: new THREE.Box3(new THREE.Vector3(box.min.x, 0, box.min.z), new THREE.Vector3(box.max.x, Math.max(0.2, h), box.max.z)), material });
  }

  // ---------- content ----------
  // terrain + buildings: colliders as always; their procedural look goes to a separate set (GO) that is hidden once the
  // photoreal Citadelle (hdmap.js) is loaded, and stays as the fallback if it fails / with ?hd=0
  const GO = {}; for (const k in MAT) GO[k] = new Geo(TILE[k]); GO.groundTop = new Geo(2.4);
  const other = ALT ? LOOKS[MAP.id](T, ALT, addSolid) : null; // another map: its colliders and its look (maps/*look.js)
  if (!ALT) { buildTerrain(T, GO, addSolid); buildBuildings(GO, T, addSolid); }
  const B3 = a => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]));
  const storeyNav = buildStoreys(G, addSolid, B3, col);
  // floor under (x, z): with a height y, the storey of a multi-storey house the actor stands on (else the terrain)
  let roofLayers = []; // filled once the roof stairs exist (below)
  const floorAt = (x, z, y) => storeyFloorAt(x, z, y) ?? roofFloorAt(roofLayers, x, z, y) ?? T.underAt(x, z, y) ?? T.floorAt(x, z);
  const K = extendKit(createKit(G, Tx, T, physics, addSolid, scene));
  const HDP = HD ? createHDProps() : null; // photoreal props: kit look redirected to the legacy set
  if (HDP) HDP.wrap(K, GO);
  if (!ALT) { buildShip(K); dressZones(K); }
  const breakables = createBreakables(ctx, { T, navColliders, Tx }); // boards / fences / doors that bullets break
  // roofs are out of play (no outdoor stairs up to them): simpler, denser street-level dressing. ?roofs=1 brings them back
  const ROOFS = typeof location !== 'undefined' && /[?&]roofs=1\b/.test(location.search);
  const roofStairs = ROOFS ? buildRoofAccess(G, T, physics, addSolid, col) : []; // outdoor stairs up to the walkable flat roofs
  if (ROOFS) { const R = roofNav(roofStairs, T); roofLayers = R.nav; storeyNav.push(...R.nav); HOUSE_HOLDS.push(...R.holds); } // bots: roofs = one-floor 'houses'
  const { waterMat } = K.finish();
  if (HDP) HDP.fromKit(K);
  if (!ALT) buildDistant(G, scene);
  const noAO = [];
  const GB = { minX: -82, maxX: 82, minZ: -66, maxZ: 66 };
  const groundMat = groundMaterial(Tx, groundMask(T, navColliders, GB), GB);
  if (other) { scene.add(...other.meshes); const b = other.bulbs.mesh(MAT.glow, { cast: false }); b.name = 'world_glow'; scene.add(b); K.lights.push(...other.lights); }
  if (ALT) for (const p of ALT.NAV.posts) { const y = T.floorAt(p.x, p.z) ?? 0; if (y > (ALT.HIGH ?? 2.8)) HOUSE_HOLDS.push({ x: p.x, z: p.z, y, high: true }); } // windows of the Galerie: a defender watches the site from there
  // painted letters of the bomb sites. Domination gives A and B to other places, so they are hidden there
  const siteMarks = other ? buildSiteMarks(ALL_SITES, MAT.decal) : G.letters.mesh(MAT.decal, { cast: false }); siteMarks.name = 'site_marks'; siteMarks.renderOrder = 1; scene.add(siteMarks); noAO.push(siteMarks);
  for (const k in G) {
    if (!G[k].p.length || k === 'letters') continue;
    const m = G[k].mesh(k === 'groundTop' ? groundMat : MAT[k], { cast: k !== 'decal' && k !== 'glow' && k !== 'groundTop', receive: true });
    m.name = 'world_' + k; m.userData.static = true; scene.add(m);
    if (k === 'decal') { m.renderOrder = 1; noAO.push(m); }
  }
  const legacy = new THREE.Group(); legacy.name = 'world_legacy'; scene.add(legacy);
  for (const k in GO) {
    if (!GO[k].p.length) continue;
    const m = GO[k].mesh(k === 'groundTop' ? groundMat : MAT[k], { cast: k !== 'decal' && k !== 'glow' && k !== 'groundTop', receive: true });
    m.name = 'legacy_' + k; m.userData.static = true; legacy.add(m);
    if (k === 'decal') { m.renderOrder = 1; noAO.push(m); }
  }
  // ground plane (level 0) + sea
  const gGeo = new Geo(2.4); const E = 300;
  const ZS = 56; // the sea starts at the quay (z 56)
  gGeo.quad([-E, 0, ZS], [E, 0, ZS], [E, 0, -E], [-E, 0, -E], [0, 1, 0], [-E / 2.4, -ZS / 2.4, E / 2.4, E / 2.4], [1, 1, 1]);
  const ground = gGeo.mesh(groundMat, { cast: false }); ground.name = 'world_ground'; ground.userData.static = true; if (!ALT) legacy.add(ground);
  const seaMat = new THREE.MeshStandardMaterial({ color: 0x2f6474, roughness: 0.1, metalness: 0.15, normalMap: Tx.sand.normalMap, normalScale: new THREE.Vector2(0.35, 0.35) });
  seaMat.normalMap = Tx.sand.normalMap.clone(); seaMat.normalMap.repeat.set(40, 40); seaMat.normalMap.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 500), seaMat); sea.rotation.x = -Math.PI / 2; sea.position.set(0, -1.1, 306); sea.receiveShadow = true; sea.userData.static = true; if (!ALT) scene.add(sea);

  // ---------- atmosphere / lights / post ----------
  const atm = buildAtmosphere(ctx);
  if (other?.hazeSky) scene.add(other.hazeSky(scene.fog));
  if (ALT) atm.fitShadow(BOUNDS.minX, BOUNDS.maxX, BOUNDS.minZ, BOUNDS.maxZ);
  const dust = buildDust(scene, uTime);
  noAO.push(atm.sky, dust);
  const post = buildComposer(ctx, { noAO });
  const night = createNight(ctx, { atm, dust, post, glowMat: MAT.glow, lights: K.lights, floorAt: T.floorAt, noAO });
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { o.updateMatrix(); o.updateMatrixWorld(true); } if (o.isMesh) o.userData.static = true; });
  // light destructibles (jars, crates): instanced, NOT static (instances vanish when shot, so no chunking / shadow bake)
  const debris = createDebris(ctx, { navColliders, floorAt: T.floorAt, Tx, bounds: BOUNDS, none: !!ALT, avoid: [...SPAWNS.ATK, ...SPAWNS.DEF, ...Object.values(INSERTIONS).flat(), ...Object.values(POSTS).flat(), ...ALL_SITES, ...Object.values(CTF.bases).map(([x, z]) => ({ x, z })), ...NAV.chokes.map(([x, z]) => ({ x, z })), ...Object.values(NAV.routes).flat(2).map(([x, z]) => ({ x, z }))].filter(Boolean), breakables });
  // weather (rain / storm / fog) over the day or night lighting: weather.js
  const weather = createWeather(ctx, { atm, night, mats: [MAT.plaster, MAT.stone, MAT.concrete, MAT.roof, MAT.wood, MAT.metal, MAT.paint, groundMat], dust, noAO, bounds: BOUNDS });
  if (other?.clear) noAO.push(...other.clear);

  // ---------- shadows: static map cached; dynamic casters (soldiers, bomb) composited over it at a capped rate on HIGH ----------
  // The world (~700 k shadow triangles) is rendered into the 4096 map ONCE (and on quality change). On HIGH, every 2nd
  // frame only the texels that moving casters touched are restored from a copy of that bake, then soldiers/bomb are drawn
  // on top (shadowCache.js). Before: the whole map was cleared and re-rendered every other frame (alternating heavy/light
  // frames = micro-stutter). LOW never refreshes (static shadows only).
  renderer.shadowMap.autoUpdate = false;
  const SH = createShadowCache(renderer, atm.sun, scene);
  let shadowDirty = true, frame = 0, hdProps = null, hdDetail = null, gMask = null;
  let hdLoad = Promise.resolve(); // settles when the photoreal map is in (or has failed: procedural look kept)
  if (HD) {
    const scat = fetch((import.meta.env?.BASE_URL ?? '/') + 'assets/world/map/scatter.json').then(r => r.ok ? r.json() : []).catch(() => []);
    const fit = loadFit();
    hdLoad = Promise.all([loadHDMap({ scene, renderer }), scat.then(l => { HDP.scatter(l); return HDP.load({ scene, renderer }); })]).then(([root, props]) => {
      for (const n of ['props_crates', 'props_barrels']) { const m = scene.getObjectByName(n); if (m) m.visible = false; }
      console.log('[world] HD props', props.userData.count, 'tris', props.userData.tris);
      // map meshes straight under the scene (baked transforms) and split into 48 m tiles: frustum culling per tile
      const only = new Set(); root.updateMatrixWorld(true);
      for (const o of [...root.children.flatMap(c => [c, ...c.children])]) if (o.isMesh) { o.matrix.copy(o.matrixWorld); o.matrixWorld.copy(o.matrix); scene.add(o); only.add(o); }
      chunkStatics(scene, { tile: 48, minExtent: 30, minTris: 2000, only });
      noAO.push(props); hdProps = props; // props stay out of the AO pre-pass (it was a second full draw of ~240 k triangles)
      // procedural pieces still in view (the harbour master's house, terrace walls, kiosks): HD scans instead of the
      // procedural textures (procedural UVs: 1 per 4 m plaster, 1.4 m stone; scans: 3 m plaster, 1.6 m stone)
      const reskin = async (k, n, rep) => {
        const m = scene.getObjectByName('world_' + k); if (!m || !root.userData.material) return;
        const s = await root.userData.material(n); s.vertexColors = true;
        for (const t of ['map', 'normalMap', 'roughnessMap']) if (s[t]) { s[t] = s[t].clone(); s[t].repeat.set(rep, rep); s[t].needsUpdate = true; }
        m.material = s; SH.reset(); shadowDirty = true;
      };
      const reskins = [reskin('plaster', 'plaster_worn', 4 / 3), reskin('stone', 'stone', 1.4 / 1.6)];
      legacy.visible = false; SH.reset(); shadowDirty = true;
      const hm = new Set(); root.traverse(o => { if (o.isMesh && !/glass|water/.test(o.material.name)) hm.add(o.material); }); weather.addMats([...hm]);
      // video memory: free what only the hidden procedural look used, then upload / compile the HD map and props
      // during the menu instead of at first sight in game (gpuMemory.js)
      // sand, debris, weeds, battle damage (hddetail.js); before the prewarm below so that its textures go up in the menu
      const mask = buildGroundMask({ bounds: { minX: BOUNDS.minX - 1, maxX: BOUNDS.maxX + 1, minZ: BOUNDS.minZ - 1, maxZ: BOUNDS.maxZ + 1 }, colliders: navColliders, floorAt: T.floorAt });
      gMask = mask; DETAIL.tex.value = mask.texture; DETAIL.rect.value.copy(mask.rect);
      const detail = createHDDetail({ renderer, mask, levelAt: T.levelCell, bounds: BOUNDS, planters: HDP.planters, hedges: HDP.hedges, tents: HDP.tents, feet: props.userData.feet, brass: [...Object.values(NAV.holds).flat(), ...NAV.chokes.map(([x, z]) => ({ x, z }))].map(h => [h.x, h.z]) })
        .then(d => { hdDetail = d; scene.add(d.group); noAO.push(...d.noAO); weather.addMats(d.mats); SH.reset(); shadowDirty = true; console.log('[world] HD detail', JSON.stringify(d.stats)); })
        .catch(e => console.warn('[world] HD detail not loaded', e));
      ctx.events?.emit?.('world:hd', root);
      return Promise.all([...reskins, detail]).catch(() => {}).then(() => fit).then(fitted => {
        applyFit(physics, fitted, addSolid); // walking colliders: as close to the models
        world.shots = buildShots({ scene, physics, camera: ctx.camera, debris, breakables }); // bullets and sight lines follow what is drawn
        console.log('[world] shots', JSON.stringify(world.shots));
        const hiddenRoots = [legacy, ...['props_crates', 'props_barrels'].map(n => scene.getObjectByName(n))];
        const freed = releaseHidden(scene, hiddenRoots);
        console.log('[world] freed', freed.textures, 'textures (~' + freed.mb + ' MB) and', freed.geometries, 'geometries of the hidden procedural look');
        world.hiddenRoots = hiddenRoots;
        if (!ctx.loading) return world.prewarm(); // arrived after the player chose not to wait
      });
    }).catch(e => { console.warn('[world] HD map not loaded, procedural kept', e); return loadScans(Tx, scansDone); });
  }
  if (other) hdLoad = loadOther().catch(e => console.warn('[world] map look incomplete', e));
  // the other map: scans on its surfaces, its few props, debris and wall marks, then what bullets and eyes meet
  async function loadOther() {
    const mask = buildGroundMask({ bounds: { minX: BOUNDS.minX - 1, maxX: BOUNDS.maxX + 1, minZ: BOUNDS.minZ - 1, maxZ: BOUNDS.maxZ + 1 }, colliders: navColliders, floorAt: T.floorAt });
    gMask = mask; DETAIL.tex.value = mask.texture; DETAIL.rect.value.copy(mask.rect);
    const material = hdMaterials(renderer, { puddles: other.puddles ?? 0.25 }), P = other.props ? createHDProps() : null; // no props: a look made of its own geometry only; no decals: no grass or marks on the ground
    if (P) { for (const [n, x, y, z, o] of other.props) P.add(n, x, y, z, o); P.scatter(other.lines || []); P.smokes.push(...(other.smokes || [])); }
    const [props, mats] = await Promise.all([P?.load({ scene, renderer, file: other.propsFile || './assets/world/ruins/props.glb', port: false, ...other.culling }), Promise.all(Object.keys(other.bare).map(async n => [other.bare[n], await material(n)]))]);
    const late = await other.load?.(material); // the part of the map built offline (maps/archipellook.js)
    if (late) { scene.add(...late); noAO.push(...late.filter(o => o.userData.clear)); chunkStatics(scene, { noAO, ...other.chunks, only: new Set(late) }); }
    const swap = new Map(mats); for (const [, m] of mats) m.vertexColors = true;
    scene.traverse(o => { if (o.isMesh && swap.has(o.material)) o.material = swap.get(o.material); });
    if (P) { other.dress?.(props); hdProps = props; scene.add(props); noAO.push(props); }
    if (P && other.decals) {
    const d = await createHDDetail({ renderer, mask, levelAt: T.levelCell, bounds: BOUNDS, feet: props.userData.feet, marks: other.decals, amount: 1.6 });
    hdDetail = d; scene.add(d.group); noAO.push(...d.noAO); weather.addMats([...swap.values(), ...d.mats]);
    console.log('[world] map look', JSON.stringify({ props: props.userData.count, ...d.stats }));
    } else weather.addMats([...swap.values()]);
    SH.reset(); shadowDirty = true;
    world.shots = buildShots({ scene, physics, camera: ctx.camera, debris, breakables });
    if (!ctx.loading) return world.prewarm();
  }
  function renderShadowsThisFrame() {
    frame++;
    if (shadowDirty) { SH.beginBake(); shadowDirty = false; return; }
    if (quality !== 'low' && frame % 2 === 0) SH.beginDynamic();
  }

  // ---------- quality ----------
  let quality = 'high', maxPR = 1, renderScale = 1;
  function applyPixelRatio(pr) {
    const box = renderer.domElement.parentElement, w = box?.clientWidth || innerWidth, h = box?.clientHeight || innerHeight; // like fit() in main.js
    renderer.setPixelRatio(pr); renderer.setSize(w, h, false);
    post.composer.setPixelRatio(pr); post.composer.setSize(w, h);
  }
  // BASSE: no AO / bloom, 2048 shadows, static shadows only, pr 1 · MOYENNE: bloom, 4096 shadows + soldiers' shadows, pr
  // <= 1.25, no AO (the AO pre-pass is the 2nd full scene render) · HAUTE: everything, pr <= 1.5. renderScale (menu
  // « Résolution de rendu », 0.5..1) scales the pixel ratio on top (below 1 = upscaled, for weak laptops).
  function setQuality(q) {
    quality = q === 'low' ? 'low' : q === 'medium' ? 'medium' : 'high';
    const hi = quality === 'high', mid = quality === 'medium';
    post.gtao.enabled = hi; post.bloom.enabled = hi || mid;
    maxPR = (hi ? Math.min(devicePixelRatio, 1.5) : mid || (PHONE && !LITE) ? Math.min(devicePixelRatio, 1.25) : 1) * renderScale; // PERF.md: LOW <= 1.0, HIGH <= 1.5
    DR.reset(maxPR); applyPixelRatio(maxPR);
    const sz = hi || mid ? 4096 : 2048;
    if (atm.sun.shadow.mapSize.x !== sz) { atm.sun.shadow.mapSize.set(sz, sz); atm.sun.shadow.map?.dispose(); atm.sun.shadow.map = null; }
    SH.reset(); dust.visible = night.dustVisible(hi); shadowDirty = true;
    if (night.on) night.set(true, quality); // lamp light slots follow the quality (4 / 8)
    world.quality = quality;
    weather.setQuality(quality, dust.visible);
  }
  // ---------- dynamic resolution (HIGH on HiDPI screens, every quality on phones): never below 1.0 (native CSS resolution), 0.75 on phones ----------
  // When the frame time stays above ~20 ms the supersampling is lowered by 0.25 steps, and raised back after a long calm
  // stretch (with a back-off so it does not oscillate). Resizes are rare: each step re-allocates the post-process targets.
  const MIN_PR = PHONE ? 0.75 : 1;
  const DR = {
    pr: 1, acc: 0, n: 0, calm: 0, block: 0,
    reset(pr) { this.pr = pr; this.acc = 0; this.n = 0; this.calm = 0; this.block = 0; },
    tick(dt) {
      if ((quality !== 'high' && !PHONE) || maxPR <= MIN_PR || ctx.paused) { this.acc = 0; this.n = 0; return; }
      this.acc += dt; this.n++; this.block = Math.max(0, this.block - dt);
      if (this.acc < 2) return;
      const ms = this.acc / this.n * 1000; this.acc = 0; this.n = 0;
      if (ms > (PHONE ? 24 : 20) && this.pr > MIN_PR) { this.pr = Math.max(MIN_PR, this.pr - 0.25); this.calm = 0; this.block = 30; applyPixelRatio(this.pr); }
      else if (ms < 17.5 && this.pr < maxPR && this.block <= 0) { if ((this.calm += 2) >= 10) { this.pr = Math.min(maxPR, this.pr + 0.25); this.calm = 0; applyPixelRatio(this.pr); } }
      else this.calm = 0;
    },
  };

  const _sp = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0);
  const V3 = (x, z, y) => new THREE.Vector3(x, y ?? T.floorAt(x, z) ?? 0, z);
  const toSpawn = s => ({ pos: V3(s.x, s.z), yaw: s.yaw });
  const allSites = ALL_SITES.map(s => ({ name: s.name, center: V3(s.x, s.z), radius: s.radius, zone: s.zone }));
  // ---------- objectives (Recherche & Destruction on the grand map) ----------
  // Each round activates 2 to 4 of the sites D A B C (adjacent ones); world.bombSites / world.spawns follow, so the game,
  // the bots and the HUD only ever see the active sites. ATK land on the coast in front of them, DEF start on their posts.
  function interleave(lists) { const out = [], n = Math.max(...lists.map(l => l.length)); for (let i = 0; i < n; i++) for (const l of lists) if (l[i]) out.push(l[i]); return out; }
  let objective = null;
  function setObjectives(o) {
    const set = typeof o === 'string' ? OBJECTIVES[2].find(x => x.sites.join('') === o) : o;
    objective = set || OBJECTIVES[2][0];
    world.bombSites = objective.sites.map(n => allSites.find(s => s.name === n));
    const atk = interleave(objective.insertion.map(k => INSERTIONS[k] || SPAWNS.ATK));
    const classic = objective.sites.length === 2 && objective.sites.includes('A') && objective.sites.includes('B');
    const def = classic ? SPAWNS.DEF : interleave(objective.sites.map(n => POSTS[n] || SPAWNS.DEF.filter(p => (n === 'A' ? p.x < -8 : p.x > -8))));
    world.spawns = { ATK: atk.map(toSpawn), DEF: def.map(toSpawn) };
    const xs = objective.sites.flatMap(n => REGION[n]);
    atm.fitShadow(Math.min(...xs) - 3, Math.max(...xs) + 3, BOUNDS.minZ - 3, BOUNDS.maxZ + 3); shadowDirty = true;
    world.objective = { sites: [...objective.sites], insertion: [...objective.insertion] };
    ctx.events?.emit?.('world:objectives', world.objective);
    return world.objective;
  }
  const escBase = b => ({ team: b.team, relay: V3(...b.relay), yaw: b.yaw, near: b.near, far: b.far, centre: b.centre && V3(...b.centre), starts: (b.starts || DOMINATION_STARTS[b.team]).map(toSpawn) });
  const world = {
    map: MAP.id, // which map is loaded (maps/index.js)
    ready: Promise.all([hdLoad, scans, atm.ready]).catch(() => {}), // every asset of the world is loaded (main.js, loading screen)
    // upload every texture and compile every shader (gpuMemory.js), for the render target the scene is drawn into
    prewarm: (o = {}) => prewarm(renderer, scene, ctx.camera, { skip: world.hiddenRoots || [], target: post.composer.readBuffer, ...o }),
    bounds: { ...BOUNDS }, chunks: other?.chunks,
    coreBounds: { ...CORE_BOUNDS },
    spawns: { ATK: SPAWNS.ATK.map(toSpawn), DEF: SPAWNS.DEF.map(toSpawn) },
    bombSites: allSites.filter(s => s.name === 'A' || s.name === 'B'),
    allSites, objectives: OBJECTIVES, objective: { sites: ['A', 'B'], insertion: ['port'] },
    setObjectives,
    ctf: { bases: { ATK: V3(...CTF.bases.ATK), DEF: V3(...CTF.bases.DEF) }, lanes: CTF.lanes }, // Capture du drapeau
    domination: DOMINATION.map(z => ({ name: z.name, center: V3(z.x, z.z, z.y), radius: z.radius, zone: z.zone })),
    dominationStarts: { ATK: DOMINATION_STARTS.ATK.map(toSpawn), DEF: DOMINATION_STARTS.DEF.map(toSpawn) },
    // Escouade (game/escouade.js): more { 4: bases, 8: bases } without a team, bases [{team, relay, yaw, starts}], centre [Vector3]: where the teams meet first, parcels [Vector3]: where they fall (none: the kills earn the rewards, as in the other modes)
    escouade: ESCOUADE && { hp: ESCOUADE.hp, hpMany: ESCOUADE.hpMany, bases: ESCOUADE.bases.map(escBase), more: Object.fromEntries(Object.entries(ESCOUADE.more || {}).map(([n, l]) => [n, l.map(escBase)])), parcels: (ESCOUADE.parcels || []).map(p => V3(...p)), centre: (ESCOUADE.centre || ESCOUADE.parcels).map(p => V3(...p)) },
    minimap: { labels: LABELS, colliders: navColliders, floorAt },
    // storeys: per house {house, layers:[{k, y, rect, blocks}], portals:[{k, bottom, top}]} (bots/nav.js setLayers)
    // highHolds: window / roof positions {x, z, y, yaw, high, roof?, house} ; holdsHigh[site] = those within 50 m of a site
    nav: { ...NAV, colliders: navColliders, floorAt, storeys: storeyNav, tunnels: ALT?.BRIDGES, highHolds: HOUSE_HOLDS,
      holdsHigh: Object.fromEntries(ALL_SITES.map(s => [s.name, HOUSE_HOLDS.filter(h => Math.hypot(h.x - s.x, h.z - s.z) < 50)])), grid: { x0: GX0, z0: GZ0, w: GW, h: GH, cell: CELL, rows: T.g.map(r => r.join('')) } },
    sun: atm.sun, quality, post, shadows: SH, // post / shadows: debug & perf bench access
    setQuality,
    setRenderScale(s) { renderScale = Math.min(1, Math.max(0.5, +s || 1)); setQuality(quality); return renderScale; },
    get renderScale() { return renderScale; },
    breakables, roofStairs, debris,
    // Météo (weather.js): 'clear' | 'rain' | 'storm' | 'fog'. visibility (m) caps the bots' sight.
    weather,
    setWeather(k) { return weather.set(k); },
    get visibility() { return weather.visibility; },
    // Ops de nuit: night lighting variant (see night.js). Changing it changes the light count -> shaders recompile:
    // call from the menu (main.js warms the shaders up again on 'world:night').
    get night() { return night.on; },
    nightRig: night,
    noAO, // transparent / fake-volume meshes other modules add (flashlight beams) must stay out of the AO pre-pass
    setNight(on) { const was = night.on; night.set(on, quality); dust.visible = night.dustVisible(quality === 'high'); if (night.on !== was) weather.onNight(dust.visible); return night.on; },
    litAt: (p) => night.litAt(p),
    seaAt: (x, z) => other?.seaAt?.(x, z) ?? null, // level of the water under (x, z), null on dry land
    // material under the feet for the footsteps: the collider stood on, sand / rubble at the foot of the walls
    surfaceAt(p) {
      _sp.set(p.x, p.y + 0.3, p.z); const m = physics.raycast(_sp, _down, 0.7)?.collider?.material;
      if (m === 'metal' || m === 'wood' || m === 'dirt') return m;
      return gMask && gMask.at(p.x, p.z) < 0.5 ? 'dirt' : 'concrete';
    },
    update(dt) {
      siteMarks.visible = other ? ctx.game?.mode === 'sd' : !['dom', 'esc'].includes(ctx.game?.mode);
      night.update(dt);
      weather.update(dt);
      hdProps?.userData.update?.(ctx.camera.position, dt);
      hdDetail?.update(ctx.camera.position, dt);
      debris.update(dt);
      uTime.value += dt; other?.update?.(uTime.value);
      if (waterMat?.normalMap) waterMat.normalMap.offset.set(uTime.value * 0.02, uTime.value * 0.013);
      seaMat.normalMap.offset.set(uTime.value * 0.004, uTime.value * 0.006);
      post.grade.uniforms.uTime.value = uTime.value;
    },
    render(dt) {
      if (dt) DR.tick(dt);
      renderShadowsThisFrame();
      post.composer.render();
      SH.end();
    },
    resize(w, h) { post.composer.setSize(w, h); },
    // WebGL context restored (main.js): every GPU resource is gone; three re-uploads textures / buffers by itself, the
    // shadow bake and its copy are rebuilt here, then everything is uploaded / compiled again a few per frame
    onContextRestored() {
      SH.reset(); shadowDirty = true; atm.rebuildEnv(); // the sky / HDRI reflections were a render target too
      world.prewarm();
    },
  };
  setQuality(quality);
  return world;
}

// R = sand amount, G = contact AO (obstacle footprints, parapets, building bases), drawn over the whole map.
function groundMask(T, cols, GB) {
  const PPM = 6, W = Math.round((GB.maxX - GB.minX) * PPM), H = Math.round((GB.maxZ - GB.minZ) * PPM);
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const rect = (g, x0, z0, x1, z1) => g.fillRect((x0 - GB.minX) * PPM, (z0 - GB.minZ) * PPM, (x1 - x0) * PPM, (z1 - z0) * PPM);
  // sharp shapes first, then ONE blur per mask (a filter set while drawing re-blurs the whole canvas for every rectangle:
  // several hundred obstacles = seconds of loading)
  const blurred = (src, px) => { const d = mk(), g = d.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); g.filter = `blur(${px}px)`; g.drawImage(src, 0, 0); return g.getImageData(0, 0, W, H).data; };
  const sand = mk(), sg = sand.getContext('2d'); sg.fillStyle = '#000'; sg.fillRect(0, 0, W, H);
  sg.fillStyle = "#fff"; rect(sg, -70, -52, -34, -32); rect(sg, -42, -24, -26, -16); rect(sg, -62, -32, -56, -28);
  sg.fillStyle = "#8a8a8a"; rect(sg, 34, -50, 70, -28); rect(sg, -26, -60, 26, -36); rect(sg, -68, 14, -46, 30); rect(sg, 32, 8, 62, 28);
  sg.fillStyle = "#555"; rect(sg, -74, -28, -44, 0); rect(sg, -24, -26, 24, 2);
  const ao = mk(), ag = ao.getContext('2d'); ag.fillStyle = '#fff'; ag.fillRect(0, 0, W, H); ag.fillStyle = '#000';
  for (const c of cols) { const b = c.box; const e = b.max.y > 2 ? 0.12 : 0.05; rect(ag, b.min.x - e, b.min.z - e, b.max.x + e, b.max.z + e); }
  const out = mk(), og = out.getContext('2d'), od = og.createImageData(W, H), sd = blurred(sand, 8), ad = blurred(ao, 4);
  for (let i = 0; i < W * H; i++) { od.data[i * 4] = sd[i * 4]; od.data[i * 4 + 1] = ad[i * 4]; od.data[i * 4 + 2] = 0; od.data[i * 4 + 3] = 255; }
  og.putImageData(od, 0, 0);
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.NoColorSpace; return t;
}
