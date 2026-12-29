// Where each attachment goes on each weapon, for the soldiers: read off the first person model (weapon/attachparts.js), so that
// nothing has to be looked for during a match. Writes src/soldiers/attachPlaces.json. To run again after a change of weapon, of
// attachment or of PLACE.   node scripts/gfx/optics/places3p.cjs [--check]   (vite dev server on :5199; --check: compares only)
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-proxy-server'] }), p = await b.newPage();
  p.on('pageerror', e => { console.log('PAGE ERROR', e.message); process.exitCode = 1; });
  await p.goto('http://localhost:5199/scripts/weapons/lab/index.html'); await p.waitForFunction(() => window.lab && lab.ready, null, { timeout: 60000 });
  const all = await p.evaluate(async () => {
    const [{ kit }, H, { dress }, { FITS, ATTACH }, THREE, { ARSENAL }] = await Promise.all(['/src/weapon/gunmodel.js', '/src/weapon/hdskin.js', '/src/weapon/attachparts.js', '/src/weapon/attachments.js', '/node_modules/three/build/three.module.js', '/src/weapon/arsenal.js'].map(f => import(f)));
    const L = await H.hdWeapons, out = {}, r = v => +v.toFixed(4), names = new Set(H.attachLib().children.map(o => o.name));
    for (const [id, fits] of Object.entries(FITS)) for (const k of fits) {
      const vm = kit(), model = ARSENAL[id].model || id, fit = H.skinViewmodel(vm, model, L), z0 = vm.muzzle.position.z; dress(vm, id, { [ATTACH[k].slot]: k }, fit); vm.rifle.updateMatrixWorld(true);
      const e = { n: {} }, inv = vm.rifle.matrixWorld.clone().invert(), m = new vm.rifle.matrix.constructor(); let seen = new Set();
      vm.rifle.traverse(o => { if (!names.has(o.name) || seen.has(o.name) || !o.name.startsWith(`${{ fastmag: 'loop', shells: 'saddle' }[k] || k}_`)) return; seen.add(o.name);
        const P = o.position.clone(), Q = o.quaternion.clone(), S = o.scale.clone(); m.multiplyMatrices(inv, o.parent.matrixWorld).decompose(P, Q, S); const z = 2 * Math.atan2(Q.z, Q.w), a = P.toArray().map(r); if (Math.abs(z) > 0.01 || S.toArray().some(v => Math.abs(v - 1) > 0.001)) a.push(...S.toArray().map(r)); if (Math.abs(z) > 0.01) a.push(r(z)); e.n[o.name] = a; });
      if (vm.muzzle.position.z !== z0) e.mz = r(z0 - vm.muzzle.position.z);
      if (k === 'bigmag') { const D = vm.dress.parts.tube; if (D) e.tube = D.position.toArray().map(r); else vm.mag.traverse(o => { if (e.mag || !o.userData.rest) return; m.multiplyMatrices(o.matrix, o.userData.rest.clone().invert()); const q = m.elements; e.mag = [q[0], q[5], q[10], q[12], q[13], q[14]].map(r); }); }
      if (k === 'twinmag') { const q = vm.dress.mags.twinmag[0].matrix.elements; e.twin = [r(q[12]), r(q[13])]; }
      (out[id] ||= {})[k] = e;
    }
    return out;
  });
  await b.close();
  const text = '{\n' + Object.entries(all).map(([id, w]) => `"${id}": {${Object.entries(w).map(([k, e]) => `\n  "${k}": ${JSON.stringify(e)}`).join(',')}}`).join(',\n') + '\n}\n', file = path.join(__dirname, '../../../src/soldiers/attachPlaces.json');
  const empty = Object.entries(all).flatMap(([id, w]) => Object.entries(w).filter(([, e]) => !Object.keys(e.n).length && !e.tube && !e.mag && !e.twin).map(([k]) => `${id}:${k}`)); if (empty.length) { console.log('EMPTY', empty.join(' ')); process.exitCode = 1; }
  if (process.argv.includes('--check')) { const same = fs.readFileSync(file, 'utf8') === text; console.log(same ? 'ok   up to date' : 'FAIL attachPlaces.json is out of date'); if (!same) process.exitCode = 1; } else { fs.writeFileSync(file, text); console.log(Object.keys(all).length, 'weapons,', text.length, 'bytes'); }
})();
