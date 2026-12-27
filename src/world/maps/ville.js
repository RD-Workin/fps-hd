// « Centre-ville »: a modern city centre on both sides of an expressway in a trench, for the same five modes as « Ville en ruine » with
// more people: 120 x 80 m, 20 to 32 players (40 at most).
// Same cell codes as layout.js: the expressway 0, banks +3, Terrasses +6. The west half is described, then turned
// by 180 degrees. Three bridges cross the expressway and one also walks UNDER them (BRIDGES): there the grid gives the deck,
// the passage below is a `tunnel` of world/index.js and bots/nav.js.
// Plan, measures and rules: docs/decisions/carte3.md. Look: maps/villelook.js.
const GX0 = -60, GZ0 = -40, GW = 60, GH = 40;
const BOUNDS = { minX: -60, maxX: 60, minZ: -40, maxZ: 40 };

const TURNED = { '^': 'v', v: '^', '>': '<', '<': '>' };
const turn = l => l.map(([c, a, b, p, q]) => [TURNED[c] || c, -b, -a, -q, -p]);
const HALF = [
  [',', -58, -46, -14, 14],                                                           // base
  [',', -56, -48, -26, -14], [',', -56, -6, -36, -26],                                // north lane -> north bridge
  [',', -56, -48, 14, 22], [',', -56, -22, 20, 30], [',', -22, -6, 22, 36],           // south lane -> south bridge
  [',', -46, -20, 4, 12], [',', -20, -6, -14, 14],                                    // Grand-rue -> Parvis -> Grand pont
  ['C', -40, -24, -18, -4],                                                           // Galerie, and its four ways out
  [',', -38, -28, -26, -18], [',', -38, -28, -4, 4], [',', -24, -20, -12, -8], [',', -46, -40, -18, -14],
  [',', -32, -26, 12, 18], ['>', -26, -20, 14, 18], [':', -20, -6, 14, 22],           // Terrasse
  ['v', -10, -6, 8, 14], ['^', -20, -16, 22, 28],                                     // Terrasse <-> Parvis, <-> south lane
  [',', -18, -12, -26, -14], ['<', -12, -6, -24, -20], ['<', -12, -6, 22, 26],        // ways down to the expressway
  ['#', -34, -30, -14, -10], ['#', -30, -26, -32, -28],                               // pillar of the Galerie, hut of the north lane
];
const EXPRESSWAY = [['.', -6, 6, -38, 38]], ROCK = [['#', -6, -2, 10, 14]];
// decks at +3 over the expressway: [x0, x1, z0, z1]
const BRIDGES = [[-6, 6, -34, -28], [-6, 6, -6, 6], [-6, 6, 28, 34]];
const deck = BRIDGES.map(b => [',', ...b]);
const CARVES = [...HALF, ...turn(HALF), ...EXPRESSWAY, ...ROCK, ...turn(ROCK), ...deck, ['#', -2, 2, -2, 2]];

const WALLS_HALF = [ // Galerie
  { ax: 'x', p: -18, a: -40, b: -24, y: 3, open: [[-37.4, -32.6, 'gate'], [-31.6, -29, 'win']] },
  { ax: 'x', p: -4, a: -40, b: -24, y: 3, open: [[-37.2, -34.6, 'win'], [-33.4, -28.6, 'gate']] },
  { ax: 'z', p: -24, a: -18, b: -4, y: 3, open: [[-11.4, -8.6, 'door']] },
  { ax: 'z', p: -40, a: -18, b: -4, y: 3, open: [[-17.4, -14.6, 'door']] },
];
const WALLS = [...WALLS_HALF, ...WALLS_HALF.map(w => ({ ...w, p: -w.p, a: -w.b, b: -w.a, open: w.open.map(([s, t, k]) => [-t, -s, k]) }))];

// Covers: [x0, x1, z0, z1, height, height of the floor under it, what it is drawn as (villelook.js; the box is the same)].
// 1.1 = crouched, 2.6 = standing. Vehicles have their real size.
const COVERS_HALF = [
  [-47.5, -46, -5, 2, 2.6, 3, 'shelter'], [-51, -49, 8, 9.2, 1.1, 3, 'bench'], [-50, -47.6, -14, -11.6, 2.6, 3, 'kiosk'], [-51, -48.6, 13, 15.4, 2.6, 3, 'tree'],                                     // base
  [-46.6, -41.6, -29.6, -27.6, 2.5, 3, 'van'], [-39.4, -33.6, -35.9, -33.5, 3, 3, 'truck'], [-21, -18.6, -36, -33.4, 2.6, 3, 'tree'], [-25, -20.6, -28.2, -26.3, 1.45, 3, 'car'], [-10, -8.8, -30, -27.4, 1.1, 3, 'barrier'], [-14, -11.4, -28.6, -26, 2.6, 3, 'tree'], // north avenue
  [-45.4, -37.2, 24.2, 26.7, 3, 3, 'bus'], [-35, -32.4, 22.6, 25, 2.6, 3, 'works'], [-34, -29, 27.9, 29.9, 2.5, 3, 'van'], [-27, -22.6, 22.9, 24.8, 1.45, 3, 'car'], [-15, -12.4, 30, 33, 2.6, 3, 'tree'], // south avenue
  [-41.4, -36.4, 10, 12, 2.5, 3, 'van'], [-32.2, -27.8, 4.6, 6.5, 1.45, 3, 'car'], [-23, -20.6, 4, 6.6, 2.6, 3, 'tree'],                                                                     // Grand-rue
  [-17, -14.4, -4, -1.4, 2.6, 3, 'kiosk'], [-15, -12.4, 7.4, 9.8, 2.6, 3, 'tree'], [-10, -8.8, -10, -7.4, 1.1, 3, 'barrier'], [-9.6, -8.4, -1.6, 1.6, 1.1, 3, 'bench'],                     // Parvis
  [-38, -36, -9, -6.6, 1.1, 3, 'bench'], [-28, -26, -16, -13.4, 2.6, 3, 'kiosk'], [-28.5, -26, -7, -5.6, 1.1, 3, 'desk'],                                                                  // Galerie
  [-7.6, -6.4, 18.4, 21.6, 2.6, 6, 'hedge'], [-14.6, -12, 17, 18.2, 1.1, 6, 'bench'], [-1.15, 1.15, -32.15, -29.85, 2.6, 3, 'tree'],                                                                                                 // Terrasse, north bridge
  [-5.4, -3.5, -19.6, -15.2, 1.45, 0, 'car'], [-2.2, -0.2, 16.6, 21.6, 2.5, 0, 'van'], [2.6, 4.5, 5.8, 10.2, 1.45, 0, 'car'], [-1.4, 1.4, 31, 34, 2.6, 0, 'pier'],                         // expressway (the last one is under the south bridge)
];
const COVERS = [...COVERS_HALF, ...COVERS_HALF.map(([a, b, p, q, h, y, k]) => [-b, -a, -q, -p, h, y, k])];

// 10 per row, two rows, against the back wall of each base. yaw 0 looks -z: the west side looks +x, the east side -x.
const WEST = [-56.6, -54.4].flatMap(x => Array.from({ length: 10 }, (_, k) => ({ x, z: -10.8 + 2.4 * k, yaw: -Math.PI / 2 })));
const SPAWNS = { ATK: WEST, DEF: WEST.map(s => ({ x: -s.x, z: -s.z, yaw: Math.PI / 2 })) };

// Bots: places their routes go through and spots worth holding, both described for the west half (see maps/ruins.js).
const ZONES_HALF = [[-52, 0], [-52, -20], [-41, -32], [-25, -34], [-13, -31], [-52, 18], [-40, 28], [-28, 25], [-14, 27], [-33, 8], [-24, 9], [-13, 3, 1.3], [-13, -10], [-37, -7], [-28, -10],
  [-15, -20], [-13, 19], [0, -31], [0, -4, 1.4], [0, -22], [0, -11]];
const ZONES = [...ZONES_HALF, ...ZONES_HALF.map(([x, z, k]) => [-x, -z, k])];
const POSTS_HALF = [ // [x, z, x and z of the place watched, crouched]
  [-30.3, -17, -31, -30, 0], [-35.9, -5, -36, 8, 0], [-25.2, -8, -13, -10, 0],     // Galerie: north lane, Grand-rue, Parvis
  [-13.3, 16.2, -13, 0, 0], [-15.4, 20.8, -14, 30, 0], [-18.8, 15.2, -8, 14, 1], [-10.4, 16.6, -8, 6, 1], // Terrasse: Parvis, Grand pont, south lane
  [-7.6, -2.6, 10, -4, 1], [-7.4, 11, 0, 4, 0], [-8, -28, 10, -31, 1], [-13.7, 29, 0, 31, 0], [0, -14, 0, -24, 0], // bridges, expressway
];
const POSTS = [...POSTS_HALF, ...POSTS_HALF.map(([x, z, a, b, c]) => [-x, -z, -a, -b, c])].map(([x, z, tx, tz, c]) => ({ x, z, look: { x: tx, z: tz }, crouch: !!c }));

const LABELS_HALF = [['Avenue nord', -34, -31], ['Avenue sud', -34, 25], ['Grand-rue', -33, 8]];
const LABELS = [['Base Ouest', -52, 0], ['Base Est', 52, 0], ['Galerie ouest', -32, -9], ['Galerie est', 32, 9], ['Parvis ouest', -13, 0], ['Parvis est', 13, 0], ['Terrasse ouest', -13, 18], ['Terrasse est', 13, -18],
  ['Grand pont', 0, 4], ['Pont nord', 0, -31], ['Pont sud', 0, 31], ['Voie rapide', 0, -17], ['Voie rapide', 0, 17],
  ...LABELS_HALF, ...LABELS_HALF.map(([t, x, z]) => [t.replace(/nord|sud/, k => (k === 'nord' ? 'sud' : 'nord')), -x, -z])];

export const CITY = {
  LIGHT: { elev: 21, az: 206, fog: 0xe0a283, haze: 0.0046, sun: 0xffae6b, sunPower: 6.4, sky: 0xc9b8c0, ground: 0xb08a72, groundPower: 1.5, bounce: 0xd6b0b8 }, // the sun goes down along the expressway; rosy shade
  NIGHT: { hemi: 0.5, hemiSky: 0x8f86b8, hemiGround: 0x8a6444, env: 0.12 }, // a city is never quite dark

  HIGH: 5, // posts above that height overlook a site: the Terrasses, not the banks
  GX0, GZ0, GW, GH, BOUNDS, CARVES, BRIDGES, WALLS, COVERS, SPAWNS, LABELS,
  // A and C are each in the avenue of one side, at opposite corners of the map. B turns around the screen tower, on the deck of the Grand pont (y: the middle is inside the tower, without a floor)
  DOMINATION: [{ name: 'A', x: -34, z: 25, radius: 6, zone: 'Avenue sud' }, { name: 'B', x: 0, z: 0, y: 3, radius: 7, zone: 'Grand pont' }, { name: 'C', x: 34, z: -25, radius: 6, zone: 'Avenue nord' }],
  // Escouade: a relay in the middle of each base; the parcels fall on the Grand pont, both sides of the tower, and on the expressway below
  ESCOUADE: { bases: [{ team: 'ATK', relay: [-51, 0], yaw: -Math.PI / 2 }, { team: 'DEF', relay: [51, 0], yaw: Math.PI / 2 }], parcels: [[-1, -4.2], [1, 4.2], [0, -24], [0, 24]] },
  // both sites on the defenders' side: 35 and 50 m from their base, 92 and 87 m for the attackers. marks: see maps/ruins.js
  SITES: [
    { name: 'A', x: 31, z: 7, radius: 5, zone: 'Galerie est', marks: [[32.4, 3, 7.2, 2.6, 'up'], [32, 5, 10, 1.8, '-z'], [26.4, 5, 4.15, 1.6, '+z']] },
    { name: 'B', x: 13, z: -18, radius: 4.5, zone: 'Terrasse est', marks: [[10, 6, -17.6, 2.6, 'up'], [15, 4.6, -14, 2.2, '+z'], [11, 4.6, -22, 2.2, '-z']] },
  ],
  NAV: { routes: { A: [], B: [] }, holds: { A: [], B: [] }, second: 0.5, chokes: [[-22.5, 8], [22.5, -8], [-24, 26], [24, -26], [-20, -31], [20, 31], [-16, -10], [16, 10]], zones: ZONES, posts: POSTS, reach: 0.8 },
  CTF: { bases: { ATK: [-52, 0], DEF: [52, 0] }, lanes: [] }, // not played here, but the game modules expect the bases to exist
};
