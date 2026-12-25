// Soldiers v4, last step: LODs (meshopt simplifier), KTX2 textures (UASTC), meshopt geometry.
// Tools are not project deps (see scripts/gfx/ktx2/compress.mjs): run from a folder that has them.
// node finish.mjs in.glb out.glb   (also used for the zombies: NOR=2304x1536 sets the size of the normal map; a file without a
// mesh, i.e. animation clips only, is just cleaned and compressed)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRTextureBasisu } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, weld, tangents } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
const [,, src, dst] = process.argv, RATIO = [0.42, 0.13], RDO = { col: 3, nor: 2, orm: 2 }, NOR = (process.env.NOR || '2048x1024').split('x').map(Number);
await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src), root = doc.getRoot();
await doc.transform(weld(), dedup(), prune(), resample({ tolerance: 1e-4 }));
const n0 = root.listNodes().find(n => n.getName() === 'Soldier_LOD0');
if (!n0) {
  for (const a of root.listAnimations()) for (const c of a.listChannels()) if (/DEF-(f_|thumb|toe)/.test(c.getTargetNode()?.getName() || '') || c.getTargetPath() === 'scale' || (c.getTargetPath() === 'translation' && !/hips/.test(c.getTargetNode().getName()))) c.dispose();
  await doc.transform(prune({ keepLeaves: true }), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(dst, doc); process.exit(0);
}
const p0 = n0.getMesh().listPrimitives()[0];
for (const s of ['COLOR_0', 'TEXCOORD_1']) for (const m of root.listMeshes()) for (const p of m.listPrimitives()) p.setAttribute(s, null);
RATIO.forEach((r, i) => {
  const P = p0.getAttribute('POSITION'), N = p0.getAttribute('NORMAL'), T = p0.getAttribute('TEXCOORD_0'), idx = new Uint32Array(p0.getIndices().getArray()), n = P.getCount();
  const at = new Float32Array(n * 5), a = [], b = []; for (let k = 0; k < n; k++) { N.getElement(k, a); T.getElement(k, b); at.set([...a.slice(0, 3), b[0], b[1]], k * 5); }
  const [out, err] = MeshoptSimplifier.simplifyWithAttributes(idx, new Float32Array(P.getArray()), 3, at, 5, [0.3, 0.3, 0.3, 1, 1], null, Math.floor(idx.length * r / 3) * 3, 0.5, []);
  const map = new Int32Array(n).fill(-1); let c = 0; const ni = out.map(v => map[v] < 0 ? (map[v] = c++) : map[v]);
  const p = doc.createPrimitive().setMaterial(p0.getMaterial()).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(ni)).setBuffer(root.listBuffers()[0]));
  for (const s of p0.listSemantics()) { const A = p0.getAttribute(s), k = A.getElementSize(), S = A.getArray(), arr = new S.constructor(c * k); for (let v = 0; v < n; v++) if (map[v] >= 0) for (let q = 0; q < k; q++) arr[map[v] * k + q] = S[v * k + q];
    p.setAttribute(s, doc.createAccessor().setType(A.getType()).setNormalized(A.getNormalized()).setArray(arr).setBuffer(root.listBuffers()[0])); }
  const m = doc.createMesh('Soldier_LOD' + (i + 1)).addPrimitive(p), nd = doc.createNode('Soldier_LOD' + (i + 1)).setMesh(m).setSkin(n0.getSkin()); n0.getParentNode() ? n0.getParentNode().addChild(nd) : root.listScenes()[0].addChild(nd);
  console.log('LOD' + (i + 1), out.length / 3, 'tris, error', err.toFixed(4));
});
const dec = async buf => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
const m = p0.getMaterial(); m.setMetallicFactor(1).setRoughnessFactor(1);
if (process.env.FAST) { // quick look: WebP textures, no KTX2
  for (const t of root.listTextures()) t.setImage(new Uint8Array(await sharp(Buffer.from(t.getImage())).webp({ quality: 88, effort: 2 }).toBuffer())).setMimeType('image/webp').setURI('');
  doc.createExtension(EXTTextureWebP).setRequired(true); await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' })); await io.write(dst, doc); process.exit(0);
}
for (const [t, k] of [[m.getBaseColorTexture(), 'col'], [m.getNormalTexture(), 'nor'], [m.getMetallicRoughnessTexture(), 'orm']]) {
  let im = sharp(Buffer.from(t.getImage())); if (k === 'nor') im = im.resize(NOR[0], NOR[1], { kernel: 'lanczos3' }); // folds only: the albedo carries the weave
  const png = new Uint8Array(await im.png().toBuffer());
  const d = await encodeToKTX2(png, { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true, generateMipmap: true, enableRDO: true, rdoQualityLevel: RDO[k], isNormalMap: k === 'nor', isPerceptual: k === 'col', isSetKTX2SRGBTransferFunc: k === 'col', imageDecoder: dec });
  t.setImage(d).setMimeType('image/ktx2').setURI(''); console.log(k, (d.byteLength / 1048576).toFixed(2), 'MB');
}
doc.createExtension(KHRTextureBasisu).setRequired(true);
await doc.transform(prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(dst, doc);
