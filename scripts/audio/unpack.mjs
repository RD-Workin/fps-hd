// Voice models taken from npm, where they are published as base64 chunks (no Hugging Face access needed). See voices.py.
//   node scripts/audio/unpack.mjs <dir of the extracted npm packages> <outdir>
//   npm pack @3sln/donki-lle-voice-multi @3sln/donki-lle-voice-multi-2 @3sln/donki-lle-voice-multi-3   (each one extracted in <dir>/<name>/)
import fs from 'node:fs';
import path from 'node:path';

const [src, out] = process.argv.slice(2);
if (!src || !out) { console.error('usage: node unpack.mjs <packages> <outdir>'); process.exit(1); }
const read = f => fs.readFileSync(path.join(src, f), 'utf8');
const index = read('donki-lle-voice-multi/package/voice.js');
const { files } = JSON.parse(index.slice(index.indexOf('export default') + 14).trim().replace(/;$/, ''));
fs.mkdirSync(out, { recursive: true });
for (const [name, { size, parts }] of Object.entries(files)) {
  if (name !== path.basename(name)) throw new Error('unexpected file name ' + name);
  const data = Buffer.concat(parts.map(p => {
    const [, pkg, chunk] = p.match(/^@3sln\/([\w-]+)@[\d.]+\/(c\/\d+\.js)$/), text = read(`${pkg}/package/${chunk}`);
    return Buffer.from(text.slice(text.indexOf('"') + 1, text.lastIndexOf('"')), 'base64');
  }));
  if (data.length !== size) throw new Error(`${name}: ${data.length} bytes instead of ${size}`);
  fs.writeFileSync(path.join(out, name), data);
}
