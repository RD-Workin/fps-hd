// Arsenal HD v2, step 2 of 2: <dir>/<id>.glb (prepare.py) -> public/assets/weapons/arsenal.glb
// usage: node pack.mjs <dir> <out.glb> [ids] (models.py: arsenal2.glb and its thirteen ids)      needs: @gltf-transform/{core,functions,extensions} meshoptimizer sharp
// 'w_<id>' = first person, 'w3_<id>' = third person (lo_* meshes, ~3k triangles, same materials); materials 'tx_*' (textured:
// no procedural wear in game, src/weapon/hdskin.js). Textures 1k colour + normal, 512 roughness / metal, WebP.
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, quantize, prune, dedup, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [dir, out, ...ids] = process.argv.slice(2), IDS = ids.length ? ids : ['p9', 'frelon', 'vega', 'brisant', 'enclume', 'c2', 'kr7', 'sr3'];
const HIGH = 24000, LOW = 3000, SMALL = { rpk_gear: 512, ScopeMaterial: 512 }; // triangles; second texture sets
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const D = new Document(), buf = D.createBuffer(), scene = D.createScene();
D.createExtension(EXTTextureWebP).setRequired(true);
const acc = (type, a) => D.createAccessor().setType(type).setArray(a).setBuffer(buf);
const tex = async (t, size, quality) => D.createTexture(t.getName()).setMimeType('image/webp').setImage(await sharp(t.getImage()).resize(size, size, { kernel: 'lanczos3' }).removeAlpha().webp({ quality }).toBuffer());
for (const id of IDS) {
  const S = await io.read(`${dir}/${id}.glb`), mats = new Map(), parts = []; await S.transform(weld());
  for (const m of S.getRoot().listMaterials()) {
    const n = m.getName(), s = SMALL[n] || 1024;
    mats.set(m, D.createMaterial('tx_' + n).setDoubleSided(true).setRoughnessFactor(1).setMetallicFactor(1).setBaseColorTexture(await tex(m.getBaseColorTexture(), s, 82))
      .setNormalTexture(await tex(m.getNormalTexture(), s, 84)).setMetallicRoughnessTexture(await tex(m.getMetallicRoughnessTexture(), s / 2, 78)));
  }
  for (const n of S.getRoot().listNodes()) for (const pr of n.getMesh()?.listPrimitives() || []) {
    const m = n.getWorldMatrix(), f = (k, w) => { const a = pr.getAttribute(k), r = new Float32Array(a.getCount() * 3), e = []; for (let i = 0; i < a.getCount(); i++) { const [x, y, z] = a.getElement(i, e); for (let c = 0; c < 3; c++) r[i * 3 + c] = m[c] * x + m[4 + c] * y + m[8 + c] * z + w * m[12 + c]; } return r; };
    parts.push({ name: n.getName().replace(/\.\d+$/, ''), mat: mats.get(pr.getMaterial()), pos: f('POSITION', 1), nor: f('NORMAL', 0), uv: new Float32Array(pr.getAttribute('TEXCOORD_0').getArray()), idx: new Uint32Array(pr.getIndices().getArray()) });
  }
  const total = parts.reduce((a, p) => a + p.idx.length / 3, 0);
  for (const [root, max] of [['w_' + id, HIGH], ['w3_' + id, LOW]]) {
    const g = D.createNode(root); scene.addChild(g); let n = 0;
    for (const p of parts) {
      let idx = p.idx; const label = max === LOW ? 'lo_' + p.name : p.name;
      if (total > max) idx = MeshoptSimplifier.simplifyWithAttributes(idx, p.pos, 3, p.nor, 3, [0.3, 0.3, 0.3], null, Math.max(90, Math.floor(idx.length * max / total / 3) * 3), max === LOW ? 0.08 : 0.02, max === LOW ? ['Prune', 'Permissive'] : ['Prune'])[0];
      g.addChild(D.createNode(label).setMesh(D.createMesh(label).addPrimitive(D.createPrimitive().setMaterial(p.mat).setIndices(acc('SCALAR', idx)).setAttribute('POSITION', acc('VEC3', p.pos)).setAttribute('NORMAL', acc('VEC3', p.nor)).setAttribute('TEXCOORD_0', acc('VEC2', p.uv)))));
      n += idx.length / 3;
    }
    console.log(root, n, 'triangles', g.listChildren().map(c => c.getName()).join(' '));
  }
}
D.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await D.transform(dedup(), prune(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
await io.write(out, D);
