// Optics of the attachments, step 2 of 2: <raw.glb> (build.py) -> public/assets/weapons/optics.glb (quantized, meshopt)
// usage: node pack.mjs <raw.glb> <out.glb>      needs: @gltf-transform/{core,functions,extensions} meshoptimizer
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, weld, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const [src, out] = process.argv.slice(2), D = await io.read(src);
await D.transform(dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }));
await io.write(out, D);
