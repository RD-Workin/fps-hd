// Letters of the bomb sites painted on the small map (ALT.SITES[].marks, see ruins.js). One mesh, shown only while the mode
// has bomb sites: in Domination the same places carry other letters.
import { Geo } from '../build.js';
import { DECAL } from '../textures.js';
import { decalUV } from '../buildings.js';

const OFF = 0.045; // m in front of the surface: over the plaster and the ground scans

export function buildSiteMarks(sites, material) {
  const G = new Geo(1);
  for (const s of sites) for (const [x, y, z, size, face] of s.marks || []) {
    const h = size / 2, uv = decalUV(DECAL[s.name]);
    if (face === 'up') { G.quad([x - h, y + OFF, z + h], [x + h, y + OFF, z + h], [x + h, y + OFF, z - h], [x - h, y + OFF, z - h], [0, 1, 0], uv, [1, 1, 1]); continue; }
    const d = face === '+z' ? 1 : -1, l = x - d * h, r = x + d * h, p = z + d * OFF;
    G.quad([l, y - h, p], [r, y - h, p], [r, y + h, p], [l, y + h, p], [0, 0, d], uv, [1, 1, 1]);
  }
  const m = G.mesh(material, { cast: false }); m.name = 'site_marks'; m.renderOrder = 1; m.visible = false; return m;
}
