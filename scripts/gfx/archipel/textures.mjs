// Scans of L'Archipel: Poly Haven textures (CC0) brightened and tinted for a sunlit island, as <name>_{col,nor,arm}.webp (used by hdmap.js).
//   cd <tools of ktx2/compress.mjs> && node <repo>/scripts/gfx/archipel/textures.mjs <folder of the 1k scans> <repo>/public/assets/world/archipel
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { readdirSync, existsSync } from 'node:fs';
const sharp = (await import(pathToFileURL(createRequire(process.cwd() + '/').resolve('sharp')))).default, [,, src, dst] = process.argv;
// name: [scan, tint (linear light), saturation, size]
const LIST = {
  planche: ['weathered_planks', [3.3, 3.1, 2.75], 1, 1024], ecorce: ['palm_tree_bark', [1.0, 0.84, 0.68], 1, 512], natte: ['bamboo_wall_02', [1.5, 1.35, 1.1], 1, 512], bambou: ['bamboo_wall', [1.55, 1.4, 1.1], 1, 512],
  peint: ['distressed_painted_planks', [2.5, 2.45, 2.25], 0.3, 512], corail: ['coral_stone_wall', [1.75, 1.62, 1.42], 1, 1024], marche: ['coral_fort_wall_01', [1.5, 1.4, 1.2], 1, 512], chaume: ['thatch_roof_angled', [5.0, 3.9, 2.35], 0.8, 1024],
  sable: ['coast_sand_01', [1.75, 1.6, 1.35], 0.8, 1024],
};
const lin = v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = v => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const find = n => readdirSync(src).map(d => `${src}/${d}/${n}/1k/${n}`).concat(`${src}/${n}/1k/${n}`).find(p => existsSync(`${p}_diff_1k.jpg`));
for (const [name, [scan, tint, sat, size]] of Object.entries(LIST)) {
  const p = find(scan); if (!p) { console.log('missing', scan); continue; }
  const { data, info } = await sharp(`${p}_diff_1k.jpg`).resize(size, size).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) { const c = [0, 1, 2].map(k => lin(data[i + k] / 255)), g = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; for (let k = 0; k < 3; k++) { const v = (g + (c[k] - g) * sat) * tint[k]; data[i + k] = Math.round(255 * srgb(v > 0.6 ? 0.6 + 0.35 * (1 - Math.exp(-(v - 0.6) / 0.35)) : Math.max(0, v))); } }
  await sharp(data, { raw: info }).webp({ quality: 84 }).toFile(`${dst}/${name}_col.webp`);
  await sharp(`${p}_nor_gl_1k.jpg`).resize(size, size).webp({ quality: 86 }).toFile(`${dst}/${name}_nor.webp`); await sharp(`${p}_arm_1k.jpg`).resize(256, 256).webp({ quality: 80 }).toFile(`${dst}/${name}_arm.webp`); console.log(name);
}
