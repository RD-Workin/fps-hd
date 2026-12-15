// node scripts/maps/dumpgrid.mjs out.json : the Citadelle's 2 m cell grid, walls, sites/spawns AND every collider box
// the world builders register (terrain parapets / stair cheeks, building blocks + parapets, house storeys, roof stairs),
// so the photoreal Blender rebuild (scripts/gfx/street/map.py) puts its walls exactly where the collisions are.
import { writeFileSync } from 'fs';
globalThis.localStorage = { removeItem() {}, getItem() { return null; }, setItem() {} };
const L = await import('../../src/world/layout.js');
const { createTerrain, buildTerrain } = await import('../../src/world/terrain.js');
const { buildBuildings } = await import('../../src/world/buildings.js');
const { buildStoreys } = await import('../../src/world/storeys.js');
const { buildRoofAccess } = await import('../../src/world/roofaccess.js');
const THREE = await import('three');
const noop = new Proxy(function () {}, { get: (t, k) => (k === 'length' ? 0 : noop), apply: () => noop });
const G = new Proxy({}, { get: () => noop });
const T = createTerrain(); const solids = []; let tag = '';
const colliders = [];
const add = (box, material, o = {}) => { if (!o.navOnly) colliders.push({ box: box.clone() }); if (o.navOnly || o.invisible) return; solids.push({ tag, floor: !!o.floor, m: material, b: [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map(v => +v.toFixed(3)) }); };
const B3 = a => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]));
const physics = { colliders, add: (box, m) => colliders.push({ box: box.clone() }) && solids.push({ tag: tag + '_phys', m, b: [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].map(v => +v.toFixed(3)) }) };
tag = 'terrain'; buildTerrain(T, G, add);
tag = 'bld'; buildBuildings(G, T, add);
tag = 'storey'; try { buildStoreys(G, add, B3, () => [1, 1, 1]); } catch (e) { console.warn('storeys', e.message); }
tag = 'roof'; try { buildRoofAccess(G, T, physics, add, () => [1, 1, 1]); } catch (e) { console.warn('roofaccess', e.message); }
const g = L.buildGrid();
writeFileSync(process.argv[2], JSON.stringify({ cell: L.CELL, x0: L.GX0, z0: L.GZ0, w: L.GW, h: L.GH, level: L.LEVEL, covered: L.COVERED, rows: g.map(r => r.join('')),
  walls: L.WALLS, sites: L.SITES, spawns: L.SPAWNS, labels: L.LABELS, solids }));
const c = {}; for (const s of solids) c[s.tag] = (c[s.tag] || 0) + 1;
console.log('grid', L.GW, 'x', L.GH, 'solids', c);
