// GPU texture compression of a glTF (dev only, docs/PERF.md "Passe mémoire vidéo"). Every WebP / PNG / JPEG texture
// becomes KTX2 / Basis UASTC (+ Zstandard): the GPU keeps it compressed after transcoding (BC7 on desktop, ASTC 4x4 on
// Apple / mobile, ETC2 elsewhere) = 1 byte per texel instead of 4. UASTC is the near-lossless Basis mode (no ETC1S
// blocks). Per slot: colour / emissive are sRGB-tagged, normal / ORM / roughness / metal stay linear (three's KTX2Loader
// takes the colour space from the file), normal maps use the encoder's normal-map tuning.
//
// Texel-density cap (optional, DENSITY=1): props (root nodes carrying extras.size = model size in metres, as written by
// scripts/gfx/props_hd/build.py) get their textures halved while they stay above COL texels / m (colour), NOR (normal),
// ARM (ORM / roughness / metal). The Citadelle walls run at ~340 texels / m colour, 170 normal, 85 ORM: the caps keep
// every prop at least twice as sharp as the walls around it.
//
// Tools are not project deps: install them OUTSIDE the repo, then run from there:
//   mkdir /tmp/tools && cd /tmp/tools && npm i @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 ktx2-encoder meshoptimizer sharp
//   cp <repo>/scripts/gfx/ktx2/compress.mjs /tmp/tools/ && DENSITY=1 node /tmp/tools/compress.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { cpus } from 'os';
import sharp from 'sharp';

const CAP = { col: +(process.env.COL || 768), nor: +(process.env.NOR || 384), arm: +(process.env.ARM || 256) };
const RDO = +(process.env.RDO ?? 1); // UASTC rate-distortion optimisation (smaller Zstd output); 0 = off

if (!isMainThread) { // worker: encode its share of the jobs
  const { encodeToKTX2 } = await import('ktx2-encoder');
  const imageDecoder = async (buf) => { const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
  for (const j of workerData) {
    const out = await encodeToKTX2(j.png, { isUASTC: true, uastcLDRQualityLevel: 2, needSupercompression: true, generateMipmap: true,
      enableRDO: RDO > 0, rdoQualityLevel: RDO, isNormalMap: j.kind === 'nor', isPerceptual: j.srgb, isSetKTX2SRGBTransferFunc: j.srgb, imageDecoder });
    parentPort.postMessage({ i: j.i, data: out });
  }
  process.exit(0);
}

const [,, src, dst] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(src);
const root = doc.getRoot();

// slot kind and largest model size (m) of every texture
const info = new Map(); // texture -> { srgb, kind, size }
const note = (tex, kind, srgb, size) => { if (!tex) return; const e = info.get(tex) || { kind, srgb, size: 0, kinds: new Set() }; e.kinds.add(kind); e.srgb ||= srgb; if (kind === 'col') e.kind = 'col'; else if (kind === 'nor' && e.kind !== 'col') e.kind = 'nor'; e.size = Math.max(e.size, size); info.set(tex, e); };
const visitMat = (m, size) => {
  if (!m) return;
  note(m.getBaseColorTexture(), 'col', true, size); note(m.getEmissiveTexture(), 'col', true, size);
  note(m.getNormalTexture(), 'nor', false, size); note(m.getMetallicRoughnessTexture(), 'arm', false, size); note(m.getOcclusionTexture(), 'arm', false, size);
  for (const ext of m.listExtensions()) for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(ext))) {
    if (!/^get\w*Texture$/.test(k)) continue; const t = ext[k](); if (!t) continue;
    const srgb = /Color|Sheen(?!Rough)/.test(k) && !/Roughness/.test(k); note(t, srgb ? 'col' : 'arm', srgb, size);
  }
};
for (const scene of root.listScenes()) for (const top of scene.listChildren()) {
  const size = Math.max(...(top.getExtras()?.size || [0]));
  top.traverse(n => { const mesh = n.getMesh(); if (mesh) for (const p of mesh.listPrimitives()) visitMat(p.getMaterial(), size); });
}
for (const m of root.listMaterials()) visitMat(m, 0); // materials not under a sized root: no density cap

const jobs = []; let before = 0, after = 0;
for (const tex of root.listTextures()) {
  if (!/image\/(png|jpeg|webp)/.test(tex.getMimeType())) continue;
  const e = info.get(tex) || { kind: 'col', srgb: true, size: 0 };
  const img = sharp(Buffer.from(tex.getImage())); const meta = await img.metadata();
  let w = meta.width, h = meta.height;
  if (process.env.DENSITY && e.size > 0) { const cap = CAP[e.kind]; while (Math.max(w, h) > 64 && Math.max(w, h) / 2 / e.size >= cap) { w = Math.max(4, w >> 1); h = Math.max(4, h >> 1); } }
  // UASTC is 4x4 blocks: power-of-two sizes for clean mips
  before += meta.width * meta.height; after += w * h;
  const png = await (w !== meta.width ? img.resize(w, h, { kernel: 'lanczos3' }) : img).png().toBuffer();
  jobs.push({ i: jobs.length, tex, png: new Uint8Array(png), kind: e.kind, srgb: e.srgb, name: tex.getName(), w, h, w0: meta.width });
}
console.log(`${jobs.length} textures, ${(before / 1e6).toFixed(1)} -> ${(after / 1e6).toFixed(1)} Mtexels; encoding on ${Math.min(4, cpus().length)} threads...`);
const t0 = Date.now(), N = Math.min(4, cpus().length), results = new Array(jobs.length);
// biggest first, round-robin over the workers
const order = [...jobs].sort((a, b) => b.w * b.h - a.w * a.h);
await Promise.all(Array.from({ length: N }, (_, k) => new Promise((res, rej) => {
  const share = order.filter((_, i) => i % N === k).map(({ i, png, kind, srgb }) => ({ i, png, kind, srgb }));
  const wk = new Worker(new URL(import.meta.url), { workerData: share });
  let done = 0; wk.on('message', m => { results[m.i] = m.data; if (++done % 10 === 0) console.log(`  worker ${k}: ${done}/${share.length}`); });
  wk.on('error', rej); wk.on('exit', c => c === 0 ? res() : rej(new Error('worker ' + k + ' exit ' + c)));
})));
let bytes = 0;
for (const j of jobs) { const d = results[j.i]; j.tex.setImage(d).setMimeType('image/ktx2'); if (j.tex.getURI()) j.tex.setURI(j.tex.getURI().replace(/\.\w+$/, '.ktx2')); bytes += d.byteLength; }
doc.createExtension(KHRTextureBasisu).setRequired(true);
// geometry untouched: the document keeps EXT_meshopt_compression / KHR_mesh_quantization from the source, re-encoded as is
await io.write(dst, doc);
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${(bytes / 1048576).toFixed(1)} MB of KTX2`);
