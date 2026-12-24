// Props of « Ville en ruine »: the few models it needs, copied out of Port-Cassis' props.glb (41 MB), textures untouched.
//   npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer   (outside the project)
//   NODE_PATH-style: run from that folder: node <repo>/scripts/gfx/ruins/props.mjs <repo>
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const req = createRequire(process.cwd() + '/'), load = n => import(pathToFileURL(req.resolve(n)));
const { NodeIO } = await load('@gltf-transform/core'), { ALL_EXTENSIONS } = await load('@gltf-transform/extensions'), { prune } = await load('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await load('meshoptimizer');
const KEEP = ['old_tyre', 'metal_trash_can', 'power_box_01', 'security_light', 'exterior_aircon_unit', 'trashbag', 'cardboard_box_01', 'Barrel_01', 'Barrel_02', 'barrel_03', 'wooden_crate_01', 'wooden_crate_02', 'plastic_monobloc_chair_01', 'wooden_military_crate', 'cement_bag', 'concrete_road_barrier_02', 'metal_tool_chest', 'metal_jerrycan', 'utility_box_02', 'plastic_crate_02', 'hand_truck', 'portable_generator', 'rusted_wheel_rim_01', 'industrial_storage_cart'];
const root = process.argv[2] || '.', W = root + '/public/assets/world/';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(W + 'props/props.glb');
for (const s of doc.getRoot().listScenes()) for (const n of s.listChildren()) if (!KEEP.includes(n.getName().replace('prop_', ''))) n.dispose();
await doc.transform(prune());
await io.write(W + 'ruins/props.glb', doc);
console.log(doc.getRoot().listScenes()[0].listChildren().map(n => n.getName()).join(' '));
