// « Ville en ruine », the small map for Recherche & Destruction, Match à mort par équipe, Domination, Mêlée générale and
// Course aux armes: 80 x 60 m, 8 to 16 players (20 at most).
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
  [-21, -18.6, 4.4, 5.6, 1.1], [-15, -12.4, 5.4, 8, 2.6],                                                                                            // Ruelle
  [-24, -21, -15, -13.6, 1.1], [-16.2, -14.9, -13, -8, 2.6],                                                                                         // Atelier
  [-10.6, -8, -9.6, -7, 2.6], [-8.4, -6, 4.8, 7.2, 2.6], [-4, -1.6, 7.6, 8.8, 1.1], [-5.8, -4.4, -3.8, -1, 2.6],                                     // Place, Perchoir
  [-19, -17.4, 11.4, 12.6, 1.1], [-6, -4.6, -19, -17.6, 1.1],                                                                                        // Galerie, Hall
];
const COVERS = [...COVERS_HALF, ...COVERS_HALF.map(([a, b, p, q, h]) => [-b, -a, -q, -p, h])];

// 10 per row, two rows, against the back wall of each base. yaw 0 looks -z: the west side looks +x, the east side -x.
const WEST = [-36.6, -34.6].flatMap(x => Array.from({ length: 10 }, (_, k) => ({ x, z: -9 + 2 * k, yaw: -Math.PI / 2 })));
const SPAWNS = { ATK: WEST, DEF: WEST.map(s => ({ x: -s.x, z: -s.z, yaw: Math.PI / 2 })) };

// Bots. ZONES: the places their routes go through (lanes.js), so that every street, Atelier, Galerie, Hall and the Perchoir
// counts as a way of its own; cut at random the small rooms were swallowed by the streets. The same for both sides.
// Third number: how much dearer the place is; the Ruelle is the short way for everybody, so the lanes and the Halls must be worth it.
const ZONES_HALF = [[-35, 0], [-35, -16], [-25, -22, 0.8], [-13, -25, 0.8], [-20, -14], [-20, -3, 1.6], [-22, 5, 2], [-14, 3, 2], [-18, 10], [-35, 14], [-25, 19, 0.8], [-13, 21, 0.8],
  [-3, -14], [-9, -9], [-9, 5], [-4, 1], [-5, -22, 0.7], [5, -18, 0.7]];
const ZONES = [...ZONES_HALF, ...ZONES_HALF.map(([x, z, k]) => [-x, -z, k])];
// POSTS: windows, doors and corners worth holding for a moment. [x, z, x and z of the place watched, crouched]
const POSTS_HALF = [
  [-19.7, 14.95, -22.8, 23, 0], [-16.1, 14.95, -12.6, 22.8, 0], [-19.7, 9.05, -23, 2.4, 0], [-16.1, 9.05, -12.8, 2.4, 0], [-13, 10.8, -3, 10.4, 0], // Galerie: Voie sud, Ruelle, Place
  [-7, -22, -16, -24, 0], [-6.6, -25.4, -20, -24, 0], [-3, -17, -3, -8, 1],                                                // Hall: Voie nord, Place
  [-20.8, -18.9, -20, -24, 0], [-13, -10.1, -6, -11.4, 1], [-20.1, -9, -20, 2, 1],                                              // Atelier: Voie nord, Place, Coupe
  [-3.4, 1.4, -10, 4, 1], [-3.2, -3.3, -6, -11, 1],                                                                         // Perchoir
];
const POSTS = [...POSTS_HALF, ...POSTS_HALF.map(([x, z, a, b, c]) => [-x, -z, -a, -b, c])].map(([x, z, tx, tz, c]) => ({ x, z, look: { x: tx, z: tz }, crouch: !!c }));

const LABELS_HALF = [['Atelier', -20, -14], ['Galerie', -18, 12], ['Voie nord', -20, -24], ['Voie sud', -20, 20], ['Ruelle', -20, 5]];
const LABELS = [['Base Ouest', -34, 0], ['Base Est', 34, 0], ['Place', 0, 9], ['Perchoir', 0, -3], ['Hall nord', 0, -26], ['Hall sud', 0, 26],
  ...LABELS_HALF, ...LABELS_HALF.map(([t, x, z]) => [t.replace(/nord|sud/, k => (k === 'nord' ? 'sud' : 'nord')), -x, -z])];

export const RUINS = {
  LIGHT: { elev: 34, az: 238, fog: 0xcdb999, haze: 0.0075 }, // late afternoon; the dust is thick on the skyline, thin in the streets (a sand-coloured soldier must stand out at 30 m)

  GX0, GZ0, GW, GH, BOUNDS, CARVES, WALLS, COVERS, SPAWNS, LABELS,
  // B turns around the clock tower: the exact centre, so neither side is closer. Its middle is inside the tower (floor 0):
  // the street and the Perchoir (+1.5 m) both count. A and C fit inside the walls of their Atelier.
  DOMINATION: [{ name: 'A', x: -20, z: -14, radius: 5, zone: 'Atelier ouest' }, { name: 'B', x: 0, z: 0, radius: 7, zone: 'Tour de l’horloge' }, { name: 'C', x: 20, z: 14, radius: 5, zone: 'Atelier est' }],
  // Escouade: each relay behind the low wall of its base; the parcels fall around the clock tower, 40 to 45 m on foot from both
  ESCOUADE: { bases: [{ team: 'ATK', relay: [-32.6, 0], yaw: -Math.PI / 2 }, { team: 'DEF', relay: [32.6, 0], yaw: Math.PI / 2 }], parcels: [[0, -10], [0, 10], [-3, -14], [3, 14]] },
  // Recherche & Destruction: both sites on the defenders' side (24 and 33 m from their base, 65 and 69 m for the attackers).
  // The radius of B stops at the wall of the Galerie, so the bomb cannot be planted upstairs. marks: painted letters,
  // [x, height, z, size, facing] on the ground (up) or on a wall, shown in this mode only (maps/sitemarks.js).
  SITES: [
    { name: 'A', x: 20, z: 14, radius: 5, zone: 'Atelier est', marks: [[18.3, 0, 16.4, 2.6, 'up'], [25.6, 1.9, 8, 1.6, '+z'], [17.6, 1.9, 20, 1.6, '-z']] },
    { name: 'B', x: 18, z: -20.4, radius: 4.5, zone: 'Voie nord', marks: [[20.4, 0, -20.4, 2.6, 'up'], [20.4, 2.1, -24, 1.8, '+z'], [16, 2.1, -16, 1.6, '-z']] },
  ],
  NAV: { routes: { A: [], B: [] }, holds: { A: [], B: [] }, chokes: [[-24, 5], [24, -5], [-24, -21.5], [24, 21.5], [-3, -14], [3, 14], [-10, 3], [10, -3]],
    zones: ZONES, posts: POSTS, reach: 0.6 }, // reach: fights are that much shorter than on Port-Cassis (95 % of the sight lines under 19 m)
  // not played here, but the game modules expect the bases to exist
  CTF: { bases: { ATK: [-35, 0], DEF: [35, 0] }, lanes: [] },
};
