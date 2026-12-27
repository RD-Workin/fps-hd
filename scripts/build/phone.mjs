// Light copies of the 3D assets for phones (docs/decisions/mobile.md). Safari kills a page that takes too much memory, and the
// full textures need about 2 GB while they load. Made from public/assets by the build (vite.config.js), never stored in the
// repository: a new model or texture gets its phone copy by itself. dist/phone/assets/… and dist/lite/assets/… ; src/core/device.js asks for them.
//   KTX2 textures: the largest mip levels are cut off, the rest is untouched. WebP: made smaller.
import fs from 'node:fs'; import path from 'node:path'; import sharp from 'sharp';

export const DIRS = ['world', 'weapons', 'soldiers', 'zombies'];
const FILE = /\.(glb|webp)$/;
// largest side by folder: colour, then the maps nobody looks at closely (normals, roughness…)
const MAX = { world: [512, 256], props: [256, 128], weapons: [512, 128], soldiers: [1024, 512], zombies: [512, 256] };
const TIERS = { phone: 1, lite: 2 }; // lite: twice smaller again, for a phone on which the page was killed
const limits = (rel, tier) => MAX[/props\.glb$/.test(rel) ? 'props' : rel.split('/')[0]].map(n => n / TIERS[tier]);

// KTX2 container: drops the levels over `max`, whatever their compression (each level is packed on its own)
export function cutKtx2(b, max) {
  const n = b.readUInt32LE(40), w = b.readUInt32LE(20), h = b.readUInt32LE(24); let k = 0;
  while (k < n - 1 && Math.max(w >> k, h >> k) > max) k++;
  if (!k) return b;
  const level = i => ({ at: Number(b.readBigUInt64LE(80 + i * 24)), len: Number(b.readBigUInt64LE(88 + i * 24)), raw: b.readBigUInt64LE(96 + i * 24) });
  const keep = Array.from({ length: n - k }, (_, i) => level(i + k)), shift = k * 24, dataAt = Math.min(...keep.map(l => l.at)), metaEnd = Math.min(dataAt, ...Array.from({ length: n }, (_, i) => level(i).at));
  const head = Buffer.from(b.subarray(0, 80)), index = Buffer.alloc(keep.length * 24), meta = b.subarray(80 + n * 24, metaEnd);
  head.writeUInt32LE(Math.max(1, w >> k), 20); head.writeUInt32LE(Math.max(1, h >> k), 24); head.writeUInt32LE(keep.length, 40);
  for (const at of [48, 56]) if (b.readUInt32LE(at)) head.writeUInt32LE(b.readUInt32LE(at) - shift, at); // descriptor, key / values
  if (b.readBigUInt64LE(64)) head.writeBigUInt64LE(b.readBigUInt64LE(64) - BigInt(shift), 64);           // global data of the compression
  const parts = [], start = 80 + index.length + meta.length; let at = Math.ceil(start / 16) * 16; parts.push(Buffer.alloc(at - start));
  for (let i = keep.length - 1; i >= 0; i--) { // smallest first, as the format wants
    const l = keep[i], pad = (16 - l.len % 16) % 16;
    index.writeBigUInt64LE(BigInt(at), i * 24); index.writeBigUInt64LE(BigInt(l.len), i * 24 + 8); index.writeBigUInt64LE(l.raw, i * 24 + 16);
    parts.push(b.subarray(l.at, l.at + l.len), Buffer.alloc(pad)); at += l.len + pad;
  }
  return Buffer.concat([head, index, meta, ...parts]);
}
async function smallWebp(b, max) {
  const s = sharp(b), m = await s.metadata(); if (Math.max(m.width, m.height) <= max) return b;
  return s.resize({ width: max, height: max, fit: 'inside' }).webp({ quality: 88, effort: 2 }).toBuffer();
}

async function smallGlb(b, [colour, rest]) {
  const jl = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + jl)), bin = b.subarray(28 + jl), views = j.bufferViews || [];
  const src = t => { const x = j.textures[t], e = x.extensions || {}; return e.KHR_texture_basisu?.source ?? e.EXT_texture_webp?.source ?? x.source; };
  const seen = new Set(); // images shown as colours
  for (const m of j.materials || []) for (const t of [m.pbrMetallicRoughness?.baseColorTexture, m.emissiveTexture]) if (t) seen.add(src(t.index));
  const swap = new Map();
  await Promise.all((j.images || []).map(async (im, i) => {
    const v = views[im.bufferView], d = bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength), max = seen.has(i) ? colour : rest;
    swap.set(im.bufferView, im.mimeType === 'image/ktx2' ? cutKtx2(d, max) : im.mimeType === 'image/webp' ? await smallWebp(d, max) : d);
  }));
  const out = []; let at = 0;
  views.forEach((v, i) => { // meshopt: the packed bytes are described by the extension, the view itself points to an empty buffer
    const r = v.extensions?.EXT_meshopt_compression || v; if (r.buffer) return;
    const d = swap.get(i) || bin.subarray(r.byteOffset || 0, (r.byteOffset || 0) + r.byteLength), pad = (4 - d.length % 4) % 4;
    r.byteOffset = at; r.byteLength = d.length; out.push(d, Buffer.alloc(pad)); at += d.length + pad;
  });
  j.buffers[0].byteLength = at;
  let js = Buffer.from(JSON.stringify(j)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), bh = Buffer.alloc(8);
  head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + js.length + at, 8); head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  bh.writeUInt32LE(at, 0); bh.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([head, js, bh, ...out]);
}

// file: path under public/assets
export async function phoneCopy(assets, file, tier = 'phone') {
  const b = fs.readFileSync(path.join(assets, file)), m = limits(file, tier);
  return file.endsWith('.glb') ? smallGlb(b, m) : smallWebp(b, /_(nor|arm)\.webp$/.test(file) ? m[1] : m[0]);
}

export function phoneAssets() {
  let assets, dist;
  const wanted = f => DIRS.includes(f.split('/')[0]) && FILE.test(f);
  return {
    name: 'phone-assets',
    configResolved(c) { assets = path.join(c.publicDir, 'assets'); dist = path.resolve(c.root, c.build.outDir); },
    configureServer(s) { // vite dev: made when a phone asks for it
      for (const tier in TIERS) s.middlewares.use(`/${tier}/assets`, async (req, res, next) => {
        const f = path.posix.normalize(decodeURIComponent(req.url.split('?')[0])).slice(1); if (!wanted(f) || !fs.existsSync(path.join(assets, f))) return next();
        try { const b = await phoneCopy(assets, f, tier); res.setHeader('Content-Length', b.length); res.end(b); } catch (e) { next(e); }
      });
    },
    async closeBundle() {
      const files = DIRS.flatMap(d => fs.readdirSync(path.join(assets, d), { recursive: true }).map(f => path.posix.join(d, f.split(path.sep).join('/')))).filter(wanted); const full = files.reduce((n, f) => n + fs.statSync(path.join(assets, f)).size, 0);
      for (const tier in TIERS) { let z = 0; for (const f of files) { const b = await phoneCopy(assets, f, tier), to = path.join(dist, tier, 'assets', f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); z += b.length; }
      console.log(`${tier} assets: ${files.length} files, ${(full / 1e6).toFixed(0)} MB -> ${(z / 1e6).toFixed(0)} MB`); }
    },
  };
}
