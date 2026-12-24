// « Ville en ruine », the small map for Match à mort par équipe and Mêlée générale: 80 x 60 m, 8 to 16 players (20 at most).
// Same cell codes as layout.js. Everything is described for the west half, then turned by 180 degrees around the centre:
// both sides have exactly the same routes. Look: maps/ruinslook.js.
// Plan, measures and rules: docs/decisions/carte2.md. The measures are checked by scripts/maps/smallmap.cjs.
const GX0 = -40, GZ0 = -30, GW = 40, GH = 30;
const BOUNDS = { minX: -40, maxX: 40, minZ: -30, maxZ: 30 };

const TURNED = { '^': 'v', v: '^', '>': '<', '<': '>' };
const turn = l => l.map(([c, a, b, p, q]) => [TURNED[c] || c, -b, -a, -q, -p]);
const HALF = [
  ['.', -38, -28, -12, 12],                                  // base
  ['.', -38, -32, -20, -12], ['.', -38, -8, -28, -20],       // north way out -> north lane
  ['.', -34, -28, 12, 16], ['.', -34, -8, 16, 24],           // south way out -> south lane
  ['.', -28, -12, 2, 8],                                     // Ruelle: straight to the centre
  ['c', -28, -12, -20, -8], ['.', -22, -18, -8, 2],          // Atelier, and the Coupe down to the Ruelle
  ['>', -28, -22, 8, 12], ['C', -22, -14, 8, 16],            // stairs of the base -> Galerie (+3)
  ['c', -8, 8, -28, -16], ['.', -6, 0, -16, -12],            // Hall and its passage to the Place
];
const PLACE = [['.', -12, 12, -12, 12], [';', -6, 6, -4, 4]];
const OVER = [['#', -2, 2, -24, -20], ['<', -14, -8, 8, 12], ['>', -10, -6, -2, 2]]; // pillar of the Hall, Galerie -> Place, Place -> Perchoir
const CARVES = [...HALF, ...turn(HALF), ...PLACE, ...OVER, ...turn(OVER), ['#', -2, 2, -2, 2]];

const WALLS_HALF = [
  { ax: 'x', p: -20, a: -28, b: -12, y: 0, open: [[-26, -23, 'gate'], [-21.8, -19.8, 'win'], [-15.7, -13.5, 'door']] }, // Atelier
  { ax: 'z', p: -28, a: -12, b: -8, y: 0, open: [[-11.2, -9, 'door']] },
  { ax: 'z', p: -12, a: -12, b: -8, y: 0, open: [[-11.2, -9, 'door']] },
  { ax: 'x', p: -8, a: -22, b: -18, y: 0, open: [[-21.2, -19, 'door']] },
  { ax: 'x', p: 16, a: -22, b: -14, y: 3, open: [[-20.6, -18.8, 'win'], [-17, -15.2, 'win']] },                         // Galerie
  { ax: 'x', p: 8, a: -22, b: -14, y: 3, open: [[-20.6, -18.8, 'win'], [-17, -15.2, 'win']] },
  { ax: 'z', p: -22, a: 8, b: 12, y: 3, open: [[8.3, 10, 'door']] },
  { ax: 'z', p: -14, a: 8, b: 12, y: 3, open: [[10, 11.7, 'door']] },
  { ax: 'z', p: -8, a: -28, b: -20, y: 0, open: [[-27, -23.9, 'gate'], [-23, -21, 'win']] },                            // Hall
  { ax: 'z', p: 8, a: -24, b: -16, y: 0, open: [[-23, -21, 'win'], [-20, -16.9, 'gate']] },
  { ax: 'x', p: -16, a: -6, b: 0, y: 0, open: [[-4.6, -1.4, 'gate']] },
];
const WALLS = [...WALLS_HALF, ...WALLS_HALF.map(w => ({ ...w, p: -w.p, a: -w.b, b: -w.a, open: w.open.map(([s, t, k]) => [-t, -s, k]) }))];

// Covers: [x0, x1, z0, z1, height above the floor]. 1.1 = crouched, 2.6 = standing.
const COVERS_HALF = [
  [-30.6, -29.2, -1, 5, 2.6], [-34, -32, -6, -4.8, 1.1], [-33, -30.6, 8.4, 9.6, 1.1], [-30.6, -28, 12.8, 15.2, 2.6], [-32.6, -31.4, -11, -8, 2.6], // base
  [-29, -26.6, -25.6, -23, 2.6], [-19, -16, -28, -25.4, 2.6], [-14, -11.6, -22.6, -21.4, 1.1], [-38, -35.4, -16.4, -14, 2.6],                        // north lane
  [-27, -24, 18.6, 21, 2.6], [-17, -14.6, 21.6, 24, 2.6], [-20.5, -18, 17, 18.2, 1.1], [-12.4, -10.4, 17.4, 19.8, 2.6],                              // south lane
  [-21, -18.6, 2.6, 3.8, 1.1], [-15, -12.4, 5.4, 8, 2.6],                                                                                            // Ruelle
  [-24, -21, -15, -13.6, 1.1], [-16.2, -14.9, -13, -8, 2.6],                                                                                         // Atelier
  [-10.6, -8, -9.6, -7, 2.6], [-8.4, -6, 4.8, 7.2, 2.6], [-4, -1.6, 7.6, 8.8, 1.1], [-5.8, -4.4, -3.8, -1, 2.6],                                     // Place, Perchoir
  [-19, -17.4, 11.4, 12.6, 1.1], [-6, -4.6, -19, -17.6, 1.1],                                                                                        // Galerie, Hall
];
const COVERS = [...COVERS_HALF, ...COVERS_HALF.map(([a, b, p, q, h]) => [-b, -a, -q, -p, h])];

// 10 per row, two rows, against the back wall of each base. yaw 0 looks -z: the west side looks +x, the east side -x.
const WEST = [-36.6, -34.6].flatMap(x => Array.from({ length: 10 }, (_, k) => ({ x, z: -9 + 2 * k, yaw: -Math.PI / 2 })));
const SPAWNS = { ATK: WEST, DEF: WEST.map(s => ({ x: -s.x, z: -s.z, yaw: Math.PI / 2 })) };

const LABELS_HALF = [['Atelier', -20, -14], ['Galerie', -18, 12], ['Voie nord', -20, -24], ['Voie sud', -20, 20], ['Ruelle', -20, 5]];
const LABELS = [['Base Ouest', -34, 0], ['Base Est', 34, 0], ['Place', 0, 9], ['Perchoir', 0, -3], ['Hall nord', 0, -26], ['Hall sud', 0, 26],
  ...LABELS_HALF, ...LABELS_HALF.map(([t, x, z]) => [t.replace(/nord|sud/, k => (k === 'nord' ? 'sud' : 'nord')), -x, -z])];

export const RUINS = {
  LIGHT: { elev: 34, az: 238, fog: 0xcdb999, haze: 0.0075 }, // late afternoon; the dust is thick on the skyline, thin in the streets (a sand-coloured soldier must stand out at 30 m)

  GX0, GZ0, GW, GH, BOUNDS, CARVES, WALLS, COVERS, SPAWNS, LABELS,
  // The modes with a bomb, flags or zones are not played here yet (maps/index.js `modes`). The game modules still expect
  // them to exist, so they get plain walkable points of the map.
  SITES: [{ name: 'A', x: -20, z: -11, radius: 5, zone: 'Atelier ouest' }, { name: 'B', x: 20, z: 11, radius: 5, zone: 'Atelier est' }],
  DOMINATION: [{ name: 'A', x: -20, z: -11, radius: 5, zone: 'Atelier ouest' }, { name: 'B', x: 0, z: 8, radius: 5, zone: 'Place' }, { name: 'C', x: 20, z: 11, radius: 5, zone: 'Atelier est' }],
  NAV: { routes: { A: [], B: [] }, holds: { A: [], B: [] }, chokes: [[-24, 5], [24, -5], [-24, -21.5], [24, 21.5], [-3, -14], [3, 14], [-10, 3], [10, -3]] },
  CTF: { bases: { ATK: [-35, 0], DEF: [35, 0] }, lanes: [] },
};
