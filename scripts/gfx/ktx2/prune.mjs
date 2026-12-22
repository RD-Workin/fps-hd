// Drops from props.glb the models the game never places, and merges identical textures (dev only, docs/PERF.md). A model
// is kept when its name appears in src/world/*.js or in scatter.json. Textures are copied as they are (no re-encode).
// Dropped models stay in git history (props.glb at commit 684f8ff) and in scripts/gfx/props_hd/build.py.
// Tools: same install as compress.mjs, then from there: node prune.mjs <repo> in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';

const [,, repo, src, dst] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const dir = repo + '/src/world/';
const used = fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(dir + f, 'utf8')).join('\n') + fs.readFileSync(repo + '/public/assets/world/map/scatter.json', 'utf8');
const doc = await io.read(src), dropped = [];
for (const scene of doc.getRoot().listScenes()) for (const top of scene.listChildren()) {
  const n = top.getName().replace(/^prop_/, '');
  if (used.includes(`'${n}'`) || used.includes(`"${n}"`)) continue;
  dropped.push(n); const all = []; top.traverse(x => all.push(x)); for (const x of all) x.dispose();
}
await doc.transform(dedup({ propertyTypes: ['Texture'] }), prune({ propertyTypes: ['Mesh', 'Primitive', 'Accessor', 'Material', 'Texture', 'TextureInfo'], keepAttributes: true, keepExtras: true, keepLeaves: true, keepSolidTextures: true }));
await io.write(dst, doc);
console.log('dropped', dropped.join(', ')); console.log((fs.statSync(src).size / 1e6).toFixed(1), '->', (fs.statSync(dst).size / 1e6).toFixed(1), 'MB');
