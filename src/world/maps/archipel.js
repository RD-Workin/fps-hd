// « L'Archipel »: the big map made for the Escouade mode with 4 or 8 teams: 180 x 180 m, one island per team around a lagoon, wooden
// bridges between neighbours, four sandbanks to the lighthouse in the middle.
// One eighth of the map is described; the 8 symmetries of the square do the rest, so that no team has a better place than another.
// Same cell codes as layout.js, but cells of 1 m. 'w' is the lagoon: nobody goes there (invisible walls along the shores, archipellook.js).
// Plan, measures and rules: docs/decisions/archipel.md. Look: maps/archipellook.js.
const H = 90;
// [a, b, c, d]: (x, z) -> (ax + bz, cx + dz). The first four of TURNS are plain rotations, the others are mirrored
export const SYM = [[1, 0, 0, 1], [-1, 0, 0, 1], [1, 0, 0, -1], [-1, 0, 0, -1], [0, 1, 1, 0], [0, -1, 1, 0], [0, 1, -1, 0], [0, -1, -1, 0]];
export const ap = (m, x, z) => [m[0] * x + m[1] * z + 0, m[2] * x + m[3] * z + 0]; // + 0: no -0
const box = (m, [a, b, p, q]) => { const [x0, z0] = ap(m, a, p), [x1, z1] = ap(m, b, q); return [Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1)]; };
const uniq = l => [...new Map(l.map(r => [r.join(), r])).values()];
const all = l => uniq(l.flatMap(([a, b, p, q, ...o]) => SYM.map(m => [...box(m, [a, b, p, q]), ...o])));

// ground, in this order
const ISLANDS = [[26, 52, -88, -62], [0, 6, -78, -68], [60, 72, -72, -60], [22, 44, -46, -34], [0, 28, -26, 0]]; // base, head of the sandbank, corner islet, inner island, middle
const BRIDGES = [[0, 26, -77, -71], [52, 62, -71, -65], [35, 41, -62, -46], [20, 26, -34, -26]];
const SANDBANK = [[0, 6, -68, -26]];
// what stands on it. HUTS are houses, GARDENS long planted walls, ROCKS boulders in the lagoon (they cut the view, nobody reaches them)
const HUTS = [[31, 35, -69, -63], [41, 49, -66, -62], [26, 30, -66, -62], [28, 36, -43, -38], [38, 44, -46, -43], [10, 18, -24, -19], [20, 24, -7, -2], [6, 10, -26, -23]];
const GARDENS = [[28, 30, -82, -71], [44, 51, -73, -71], [22, 24, -46, -40]];
const ROCKS = [[11, 18, -64, -55], [50, 57, -57, -50]];
const TOWER = [-3, 3, -3, 3], SHELTERS = [[44, 51, -86, -78]]; // open shelter: a roof on posts
const c = (ch, l) => all(l).map(r => [ch, ...r]);
const CARVES = [['w', -H, H, -H, H], ...c('.', ISLANDS), ...c('.', BRIDGES), ...c('.', SANDBANK), [',', -12, 12, -12, 12],
  ['v', -4, 4, -18, -12], ['^', -4, 4, 12, 18], ['>', -18, -12, -4, 4], ['<', 12, 18, -4, 4],
  ...c('#', HUTS), ...c('#', GARDENS), ...c('#', ROCKS), ['#', ...TOWER]];

// Covers: [x0, x1, z0, z1, height, height of the floor, what it is drawn as]. 1.1 = crouched, 2.4 = standing.
const COVERS = all([
  [36, 38.4, -70, -67.6, 2.4, 0, 'pile'], [39, 42, -75, -73.8, 1.1, 0, 'pile'],                                                // base
  [18.4, 19, -77, -73.8, 2.4, 0, 'panel'], [16.4, 18.8, -77, -76.6, 2.4, 0, 'panel'], [8.4, 9, -74.2, -71, 2.4, 0, 'panel'], [8.6, 11, -71.4, -71, 2.4, 0, 'panel'], [13, 14.2, -74.8, -73.6, 1.1, 0, 'barrels'], // bridge to the neighbour
  [0, 2, -74.5, -73, 2.4, 0, 'pile'],
  [56.8, 57.4, -71, -67.8, 2.4, 0, 'panel'], [63, 65.4, -67, -65.8, 1.1, 0, 'pile'], [66, 66.8, -70, -66, 2.4, 0, 'wall'],   // corner bridge and islet
  [37.8, 41, -54.6, -54, 2.4, 0, 'panel'], [40.6, 41, -56.6, -54.2, 2.4, 0, 'panel'], [35.4, 37, -50, -48.8, 1.1, 0, 'barrels'], // bridge to the inner island
  [38, 40.4, -40, -37.6, 2.4, 0, 'pile'], [26, 28, -37, -35.8, 1.1, 0, 'pile'], [20, 23.2, -30.4, -29.8, 2.4, 0, 'panel'],
  [2.6, 6, -59, -58.2, 2.4, 0, 'wall'], [0, 2.6, -48.6, -47.6, 2.4, 0, 'rock'], [2.6, 6, -38, -37.2, 2.4, 0, 'wall'], [5.5, 6, -51, -45.5, 1.1, 0, 'boat'], [0, 1.8, -54, -52.8, 1.1, 0, 'barrels'], [3.4, 5.2, -43.6, -42.4, 1.1, 0, 'pile'], // sandbank
  [2.6, 4.8, -24.6, -23.8, 1.1, 0, 'bags'], [17.5, 18.3, -17.6, -15, 1.1, 0, 'bags'], [20, 22, -18, -15.6, 2.4, 0, 'pile'], [8, 10, -9, -7.8, 1.1, 3, 'pile'], // middle, terrace of the lighthouse
]);

// ---------- the 8 bases, clockwise from the north-west one, numbered as on the plan (1..8). With 4 teams: FOUR ----------
const BEACON = [39, -79];
const SPOTS = [...[-85.5, -83].flatMap(z => [31.5, 33.5, 35.5, 37.5, 39.5, 41.5, 43.2].map(x => [x, z])), [31.5, -80.5], [33.5, -80.5], [35.5, -80.5], [31.5, -78], [33.5, -78], [35.5, -78]];
const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)); // 0 looks -z
const TURNS = SYM.map(m => ({ m, at: ap(m, ...BEACON) })).map(o => ({ ...o, id: (((Math.round((Math.atan2(o.at[1], o.at[0]) / Math.PI * 180 + 90 + 22.5) / 45) % 8) + 8) % 8) + 1 })).sort((a, b) => a.id - b.id);
const BASES = TURNS.map(({ m, at, id }) => ({ id, x: at[0], z: at[1], radius: 13, center: ap(m, 39, -75), spawns: SPOTS.map(p => { const [x, z] = ap(m, ...p); return { x, z, yaw: yawTo(x, z, 0, 0) }; }) }));
const FOUR = [2, 4, 6, 8]; // a quarter turn apart: the same island turned, never mirrored
const DROPS = uniq(SYM.flatMap(m => [[0, -21.6], [22.5, -22.5]].map(p => ap(m, ...p)))).map(([x, z]) => ({ x, z })); // supply drops, around the lighthouse
const base = id => BASES.find(b => b.id === id), SPAWNS = { ATK: base(6).spawns, DEF: base(2).spawns }; // two teams: opposite islands

// ---------- bots: places their routes go through, spots worth holding [x, z, x and z of the place watched, crouched] ----------
const pts = l => uniq(l.flatMap(([x, z, k]) => SYM.map(m => [...ap(m, x, z), ...(k ? [k] : [])])));
const ZONES = pts([[39, -83], [38, -72], [38, -64.5], [22, -74], [11, -73.5], [3, -72], [57, -66.6], [66, -64], [38, -58], [38, -50], [33, -36], [25, -36], [23, -28], [3, -62], [3.5, -52], [3, -40], [3, -30], [13, -17], [0, -20.5, 0.9], [8, -8, 0.9]]);
const POSTS = uniq([[19.6, -74.5, 30, -74, 0], [9.6, -72.6, 22, -74, 0], [1, -76, 13, -74, 0], [58, -66.5, 48, -68, 0], [39, -53.4, 38, -64, 0], [37.6, -56.4, 38, -46, 1], [22.5, -29.2, 25, -38, 0], [4.5, -57.4, 3, -68, 0], [4.5, -39.4, 3, -56, 0],
  [3.8, -23.2, 3, -36, 1], [10.6, -10.6, 14, -30, 1], [9, -10.4, 3, -30, 1], [40.8, -39, 38, -52, 0], [18.8, -14, 25, -26, 1]].flatMap(([x, z, a, b, k]) => SYM.map(m => [...ap(m, x, z), ...ap(m, a, b), k]))).map(([x, z, a, b, k]) => ({ x, z, look: { x: a, z: b }, crouch: !!k }));
const CHOKES = pts([[14, -75.4], [57, -66.6], [36.4, -55], [24.6, -30], [1.3, -58.6], [3, -28]]).map(p => p.slice(0, 2));

const near = (id, x, z) => ap(TURNS.find(t => t.id === id).m, x, z);
const LABELS = [['Phare', 0, 7], ...BASES.map(b => ['Île ' + b.id, ...b.center]), ...[['nord', 0, -1], ['sud', 0, 1], ['ouest', -1, 0], ['est', 1, 0]].map(([n, x, z]) => ['Banc ' + n, x * 47, z * 47]),
  ...[['Village nord-est', 1, -1], ['Village sud-est', 1, 1], ['Village sud-ouest', -1, 1], ['Village nord-ouest', -1, -1]].map(([n, x, z]) => [n, x * 34, z * 34])];
const C2 = near(2, 31, -36), A2 = near(6, 31, -36);

// Escouade: the relay looks at the lagoon; small islands, so a team comes back anywhere on its own
const escBase = id => { const b = base(id); return { relay: [b.x, b.z], yaw: Math.round(yawTo(b.x, b.z, 0, 0) / (Math.PI / 2)) * (Math.PI / 2), near: 4, far: 15, centre: b.center, starts: b.spawns }; };

export const ARCHIPEL = {
  // noon on the lagoon: high white sun, blue sky, hardly any haze
  LIGHT: { elev: 47, az: 309, fog: 0x9fcbe6, haze: 0.0013, sun: 0xffedcf, sunPower: 3.7, sky: 0xb4d8f5, ground: 0xe6d3a8, bounce: 0xfff0d0, groundPower: 0.9, turbidity: 2.2, rayleigh: 1.05, env: 'sky', sat: 1.2, contrast: 1.2 },
  NIGHT: { hemi: 0.5, hemiSky: 0x8fa8dc, hemiGround: 0x6f6a5c, env: 0.17 }, // moonlight on pale sand
  CELL: 1, GX0: -H, GZ0: -H, GW: 2 * H, GH: 2 * H, BOUNDS: { minX: -H, maxX: H, minZ: -H, maxZ: H },
  CARVES, WALLS: [], COVERS, SPAWNS, LABELS, HIGH: 9,
  // made solid by archipellook.js, drawn by map.glb (scripts/gfx/archipel/build.py): after a change here, build it again
  HUTS: all(HUTS), GARDENS: all(GARDENS), ROCKS: all(ROCKS), SHELTERS: all(SHELTERS), BRIDGES_AT: all(BRIDGES), LAND: all([...ISLANDS, ...SANDBANK]), TOWER,
  // Escouade: teams, their antenna (x, z) and spawns, the supply drops
  BASES, FOUR, DROPS,
  ESCOUADE: { hp: 800, hpMany: 1000, bases: [{ team: 'ATK', ...escBase(6) }, { team: 'DEF', ...escBase(2) }], more: { 4: FOUR.map(escBase), 8: BASES.map(b => escBase(b.id)) }, parcels: DROPS.map(d => [d.x, d.z]) },
  DOMINATION: [{ name: 'A', x: A2[0], z: A2[1], radius: 5.5, zone: 'Village sud-ouest' }, { name: 'B', x: 0, z: 0, y: 3, radius: 9, zone: 'Phare' }, { name: 'C', x: C2[0], z: C2[1], radius: 5.5, zone: 'Village nord-est' }],
  SITES: [{ name: 'A', x: 38, z: -72, radius: 5, zone: 'Île 2' }, { name: 'B', x: 31, z: -36, radius: 4.5, zone: 'Village nord-est' }], // no bombs here, but the game modules expect two sites
  NAV: { routes: { A: [], B: [] }, holds: { A: [], B: [] }, chokes: CHOKES, zones: ZONES, posts: POSTS, reach: 1 },
  CTF: { bases: { ATK: [base(6).x, base(6).z], DEF: [base(2).x, base(2).z] }, lanes: [] },
};
