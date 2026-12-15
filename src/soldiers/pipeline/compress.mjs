import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { ktx2 } from 'ktx2-encoder/gltf-transform';
import sharp from 'sharp';
import { fixLegWeights } from './fixw.mjs';
const [,, src, dst] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const imageDecoder = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
fixLegWeights(doc);
await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), prune(), resample());
// colour + ORM: WebP (ETC1S blocks were visible on the dense atlas); normal: UASTC
if (!process.env.NOKTX) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 92, slots: /baseColor|occlusion|metallicRoughness/ }));
if (!process.env.NOKTX) await doc.transform(ktx2({ isUASTC: true, generateMipmap: true, needSupercompression: true, uastcLDRQualityLevel: 2, slots: /normal/, imageDecoder }));
if (!process.env.NOMO) await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(dst, doc);
for (const t of doc.getRoot().listTextures()) console.log('tex', t.getName(), t.getMimeType(), t.getImage().byteLength);
// v2: the defenders' albedo (same atlas) as a standalone WebP swapped in at runtime (soldiers/index.js)
import { statSync } from 'fs';
const def = dst.replace(/\.glb$/, '_def_albedo.webp');
await sharp('./out_albedo_DEF.png').webp({ quality: 92 }).toFile(def);
console.log('def albedo', def, statSync(def).size);
