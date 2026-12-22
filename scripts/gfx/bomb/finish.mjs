// S&D charge: build.py output -> public/assets/weapons/bomb.glb (WebP textures, meshopt) with a light copy for the bots' back.
// usage: node finish.mjs <work dir> <out.glb>   needs: npm i @gltf-transform/{core,functions,extensions} meshoptimizer sharp
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { reorder, quantize, prune, weld, simplifyPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const [W, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const D = await io.read(W + '/bomb_raw.glb'), R = D.getRoot();
const tex = async (n, q) => D.createTexture(n).setMimeType('image/webp').setImage(await sharp(`${W}/${n}.png`).removeAlpha().webp({ quality: q }).toBuffer());
const m = R.listMaterials().find(m => m.getName() === 'bomb');
const orm = await tex('orm', 82);
m.setBaseColorTexture(await tex('col', 86)).setNormalTexture(await tex('nor', 88)).setMetallicRoughnessTexture(orm).setOcclusionTexture(orm)
  .setBaseColorFactor([1, 1, 1, 1]).setMetallicFactor(1).setRoughnessFactor(1);
await D.transform(weld());
const tris = p => p.getIndices().getCount() / 3, bomb = R.listNodes().find(n => n.getName() === 'bomb'), far = bomb.getMesh().clone().setName('bomb_far');
for (const p of far.listPrimitives()) p.setIndices(p.getIndices().clone());
simplifyPrimitive(bomb.getMesh().listPrimitives()[0], { simplifier: MeshoptSimplifier, ratio: 0.55, error: 0.0015, lockBorder: false }); // flat faces cut for nothing by the bevels
for (const p of far.listPrimitives()) { const q = p.clone(); far.removePrimitive(p); far.addPrimitive(q); simplifyPrimitive(q, { simplifier: MeshoptSimplifier, ratio: 0.22, error: 0.02, lockBorder: false }); console.log('tris', tris(bomb.getMesh().listPrimitives()[0]), '->', tris(q)); }
R.listScenes()[0].addChild(D.createNode('bomb_far').setMesh(far));
D.createExtension(EXTTextureWebP).setRequired(true);
await D.transform(reorder({ encoder: MeshoptEncoder }), quantize(), prune({ keepAttributes: true, keepLeaves: true }));
D.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(out, D);
