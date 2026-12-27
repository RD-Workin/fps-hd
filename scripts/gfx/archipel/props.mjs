// Models of L'Archipel: Poly Haven models (CC0) cut down for the game, with the palms, plants and crates of the other maps. One GLB out, then
// ktx2/compress.mjs. Sources and licences: public/assets/world/LICENSES.md. Run from a folder with the tools of ktx2/compress.mjs:
//   node <repo>/scripts/gfx/archipel/props.mjs <folder of the 1k models> <ville/props.glb, textures as png> <props/props.glb, textures as png> out.glb
//   node <repo>/scripts/gfx/archipel/props.mjs map map_raw.glb <repo>/public/assets/world/archipel/map.glb      (geometry of build.py, compressed)
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { readdirSync, existsSync } from 'node:fs';
const req = createRequire(process.cwd() + '/'), load = n => import(pathToFileURL(req.resolve(n)));
const { NodeIO, Document } = await load('@gltf-transform/core'), { ALL_EXTENSIONS } = await load('@gltf-transform/extensions'), F = await load('@gltf-transform/functions'), { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer'), sharp = (await load('sharp')).default;
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
if (process.argv[2] === 'map') { const d = await io.read(process.argv[3]); await d.transform(F.weld(), F.meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 16, quantizeTexcoord: 14, quantizeNormal: 10 })); await io.write(process.argv[4], d); process.exit(0); }
const [,, src, ville, port, dst] = process.argv, PALE = [[1.62, 1.55, 1.3], 0.6], WARM = [[1.7, 1.6, 1.45], 0.9];
const ph = n => readdirSync(src).map(d => `${src}/${d}/${n}/1k/${n}_1k.gltf`).find(existsSync);
// name: [file, nodes kept, triangles, texture size, [tint, saturation], flowers: colour of the petals]
const LIST = {
  roche_a: [ph('namaqualand_boulder_04'), /./, 3200, 1024, PALE], roche_b: [ph('boulder_01'), /./, 1500, 512, PALE], roche_c: [ph('namaqualand_boulder_02'), /./, 1500, 512, PALE],
  galet_a: [ph('rock_moss_set_01'), /rock03/, 190, 256, [[1.5, 1.45, 1.35], 0.6]], galet_b: [ph('rock_moss_set_01'), /rock05/, 220, 256, [[1.5, 1.45, 1.35], 0.6]],
  tonneau_a: [ph('wine_barrel_01'), /./, 420, 512, WARM], tonneau_b: [ph('wooden_barrels_01'), /barrel01/, 420, 512, WARM], coffre: [ph('treasure_chest'), /./, 1600, 512, WARM], lanterne: [ph('wooden_lantern_01'), /./, 420, 256], bouee: [ph('lifebuoy'), /./, 420, 256],
  ponton: [ph('modular_wooden_pier'), /section_01/, 1800, 512, WARM], navire: [ph('ship_pinnace'), /./, 6000, 256],
  palmier_a: [port, /^prop_arabic_palmtree$/, 1e9, 512], palmier_b: [port, /^prop_date_palm$/, 4200, 512], caisse_a: [port, /^prop_wooden_military_crate$/, 1e9, 512], caisse_b: [port, /^prop_wooden_crate_02$/, 1e9, 512], sacs: [port, /^prop_sandbag_wall$/, 1e9, 512, [[0.92, 0.74, 0.5], 0.9]], jarre_a: [port, /^prop_old_pot_a$/, 600, 512], jarre_b: [port, /^prop_old_pot_f$/, 600, 512], panier: [port, /^prop_wicker_basket_01$/, 300, 256],
  fougere: [ville, /^prop_fougere$/, 1e9, 512], calathea: [ville, /^prop_calathea$/, 1e9, 512], pachira: [ville, /^prop_pachira$/, 1800, 512], table: [ville, /^prop_table$/, 1e9, 512], chaise: [ville, /^prop_chaise$/, 1e9, 512],
  fleurs_rose: [ville, /^prop_buisson_a$/, 1e9, 512, null, [0.95, 0.07, 0.22]], fleurs_or: [ville, /^prop_buisson_b$/, 1e9, 512, null, [1, 0.42, 0.03]], fleurs_blanc: [ville, /^prop_buisson_a$/, 1e9, 512, null, [0.95, 0.9, 0.86]],
};
const doc = new Document(), scene = doc.createScene('Scene'), lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
let seed = 5; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
for (const [name, [file, keep, tris, size, look, petals]] of Object.entries(LIST)) {
  const d = await io.read(file), r = d.getRoot(), sc = r.getDefaultScene() || r.listScenes()[0]; const under = n => { for (let o = n; o; o = o.getParentNode()) if (keep.test(o.getName())) return true; return keep.source === '.'; };
  for (const n of r.listNodes()) if (n.getMesh() && !under(n)) n.setMesh(null);
  for (const m of r.listMaterials()) for (const e of m.listExtensions()) m.setExtension(e.extensionName, null);
  await d.transform(F.dequantize(), F.prune(), F.dedup(), F.flatten(), F.join({ keepNamed: false, keepMeshes: false }), F.weld(), F.prune());
  const count = () => r.listMeshes().flatMap(m => m.listPrimitives()).reduce((t, p) => t + p.getIndices().getCount() / 3, 0), before = count(); if (before > tris * 1.05) for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { // 'Permissive': seams of the uv may be crossed, the scans have thousands of them
    const I = Uint32Array.from(p.getIndices().getArray()), P = p.getAttribute('POSITION').getArray(), N = p.getAttribute('NORMAL').getArray(), U = p.getAttribute('TEXCOORD_0').getArray(), n = P.length / 3, A = new Float32Array(n * 5); for (let i = 0; i < n; i++) A.set([N[i * 3], N[i * 3 + 1], N[i * 3 + 2], U[i * 2], U[i * 2 + 1]], i * 5);
    const [J] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 5, [0.2, 0.2, 0.2, 1, 1], null, Math.max(36, Math.round(I.length / 3 * tris / before)) * 3, 0.2, ['Permissive', 'Prune']); p.setIndices(d.createAccessor().setType('SCALAR').setArray(J)); }
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) F.compactPrimitive(p);
  await d.transform(F.prune());
  const b = F.getBounds(sc), c = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2], dim = b.max.map((v, i) => +(v - b.min[i]).toFixed(3));
  for (const t of r.listTextures()) { const slots = F.listTextureSlots(t); if (!slots.length) continue; const z = slots.some(s => /baseColor/.test(s)) ? size : size / 2; let s = sharp(Buffer.from(t.getImage())).resize(z, z, { fit: 'fill' });
    if (look && slots.includes('baseColorTexture')) { const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true }), [tint, sat] = look; for (let i = 0; i < data.length; i += 4) { const q = [0, 1, 2].map(k => lin(data[i + k] / 255)), g = q[0] * 0.2126 + q[1] * 0.7152 + q[2] * 0.0722; for (let k = 0; k < 3; k++) data[i + k] = Math.round(255 * srgb(Math.min(0.92, Math.max(0, (g + (q[k] - g) * sat) * tint[k])))); } s = sharp(data, { raw: info }); }
    t.setImage(await s.png().toBuffer()).setMimeType('image/png').setName(`${name}_${t.getName()}`).setURI(''); }
  for (const m of r.listMaterials()) m.setName(`${name}_${m.getName()}`);
  const map = F.mergeDocuments(doc, d), root = doc.createNode('prop_' + name).setExtras({ size: dim }), body = doc.createNode('mesh_' + name).setTranslation(c.map(v => -v)); root.addChild(body); for (const n of sc.listChildren()) body.addChild(map.get(n)); map.get(sc).dispose(); scene.addChild(root);
  if (petals) { // blossoms over the bush: five petals each
    const P = [], N = [], I = [], [w, h, l] = dim; for (let i = 0; i < 16; i++) { const a = rnd() * 6.283, v = rnd() * 1.1 - 0.15, q = Math.sqrt(Math.max(0, 1 - v * v * 0.8)) * (0.8 + rnd() * 0.25), o = [w / 2 * q * Math.cos(a), h * (0.52 + 0.42 * v), l / 2 * q * Math.sin(a)], e = 0.085 + rnd() * 0.04; for (let k = 0; k < 5; k++) { const t = k * 1.2566 + i, x = Math.cos(t) * e, z = Math.sin(t) * e, s = P.length / 3; P.push(...o, o[0] + x * 0.7 - z * 0.45, o[1] + e * 0.3, o[2] + z * 0.7 + x * 0.45, o[0] + x * 1.1, o[1] + e * 0.4, o[2] + z * 1.1, o[0] + x * 0.7 + z * 0.45, o[1] + e * 0.3, o[2] + z * 0.7 - x * 0.45); for (let j = 0; j < 4; j++) N.push(Math.cos(a) * 0.5, 0.86, Math.sin(a) * 0.5); I.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
    const buf = doc.getRoot().listBuffers()[0], acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf), m = doc.createMaterial(name + '_petales').setBaseColorFactor([...petals, 1]).setRoughnessFactor(0.7).setMetallicFactor(0).setDoubleSided(true); root.addChild(doc.createNode('petals_' + name).setMesh(doc.createMesh('petals_' + name).addPrimitive(doc.createPrimitive().setMaterial(m).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N)))))); }
  console.log(name.padEnd(13), String(Math.round(before)).padStart(7), '->', count(), dim.join(' x '), r.listMaterials().length, 'materials');
}
doc.getRoot().setDefaultScene(scene); await doc.transform(F.unpartition(), F.dedup(), F.prune({ keepExtras: true }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(dst, doc);
