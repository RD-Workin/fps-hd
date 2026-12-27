// The plan of L'Archipel as JSON for build.py: node scripts/gfx/archipel/plan.mjs > plan.json
import { ARCHIPEL as A } from '../../../src/world/maps/archipel.js';
const { HUTS, GARDENS, SHELTERS, BRIDGES_AT, LAND, TOWER, COVERS } = A;
console.log(JSON.stringify({ HUTS, GARDENS, SHELTERS, BRIDGES_AT, LAND, TOWER, COVERS }));
