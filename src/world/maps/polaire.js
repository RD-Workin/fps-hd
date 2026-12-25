// « Station polaire »: a research station on both banks of a crevasse, for the same five modes as « Ville en ruine » with
// more people: 120 x 80 m, 20 to 32 players (40 at most).
// Same cell codes as layout.js: bottom of the crevasse 0, banks +3, Belvédères +6. The west half is described, then turned
// by 180 degrees. Three bridges cross the crevasse and one also walks UNDER them (BRIDGES): there the grid gives the deck,
// the passage below is a `tunnel` of world/index.js and bots/nav.js.
// Plan, measures and rules: docs/decisions/carte3.md. Look: maps/polarlook.js.
const GX0 = -60, GZ0 = -40, GW = 60, GH = 40;
const BOUNDS = { minX: -60, maxX: 60, minZ: -40, maxZ: 40 };

const TURNED = { '^': 'v', v: '^', '>': '<', '<': '>' };
const turn = l => l.map(([c, a, b, p, q]) => [TURNED[c] || c, -b, -a, -q, -p]);
const HALF = [
  [',', -58, -46, -14, 14],                                                           // base
  [',', -56, -48, -26, -14], [',', -56, -6, -36, -26],                                // north lane -> north bridge
  [',', -56, -48, 14, 22], [',', -56, -22, 20, 30], [',', -22, -6, 22, 36],           // south lane -> south bridge
  [',', -46, -20, 4, 12], [',', -20, -6, -14, 14],                                    // Grand-rue -> Quai -> Grand pont
  ['C', -40, -24, -18, -4],                                                           // Halle, and its four ways out
  [',', -38, -28, -26, -18], [',', -38, -28, -4, 4], [',', -24, -20, -12, -8], [',', -46, -40, -18, -14],
  [',', -32, -26, 12, 18], ['>', -26, -20, 14, 18], [':', -20, -6, 14, 22],           // Belvédère
  ['v', -10, -6, 8, 14], ['^', -20, -16, 22, 28],                                     // Belvédère <-> Quai, <-> south lane
  [',', -18, -12, -26, -14], ['<', -12, -6, -24, -20], ['<', -12, -6, 22, 26],        // ways down into the crevasse
  ['#', -34, -30, -14, -10], ['#', -30, -26, -32, -28],                               // pillar of the Halle, hut of the north lane
];
const CREVASSE = [['.', -6, 6, -38, 38]], ROCK = [['#', -6, -2, 10, 14]];
// decks at +3 over the crevasse: [x0, x1, z0, z1]
const BRIDGES = [[-6, 6, -34, -28], [-6, 6, -6, 6], [-6, 6, 28, 34]];
const deck = BRIDGES.map(b => [',', ...b]);
const CARVES = [...HALF, ...turn(HALF), ...CREVASSE, ...ROCK, ...turn(ROCK), ...deck, ['#', -2, 2, -2, 2]];

const WALLS_HALF = [ // Halle
  { ax: 'x', p: -18, a: -40, b: -24, y: 3, open: [[-37.4, -32.6, 'gate'], [-31.6, -29, 'win']] },
  { ax: 'x', p: -4, a: -40, b: -24, y: 3, open: [[-37.2, -34.6, 'win'], [-33.4, -28.6, 'gate']] },
  { ax: 'z', p: -24, a: -18, b: -4, y: 3, open: [[-11.4, -8.6, 'door']] },
  { ax: 'z', p: -40, a: -18, b: -4, y: 3, open: [[-17.4, -14.6, 'door']] },
];
const WALLS = [...WALLS_HALF, ...WALLS_HALF.map(w => ({ ...w, p: -w.p, a: -w.b, b: -w.a, open: w.open.map(([s, t, k]) => [-t, -s, k]) }))];

// Covers: [x0, x1, z0, z1, height, height of the floor under it, what it is drawn as (polarprops.js; the box is the same)]. 1.1 = crouched, 2.6 = standing.
const COVERS_HALF = [
  [-47.5, -46, -5, 2, 2.6, 3, 'stack'], [-51, -49, 8, 9.2, 1.1, 3, 'snowmobile'], [-50, -47.6, -14, -11.6, 2.6, 3, 'generator'], [-51, -48.6, 13, 15.4, 2.6, 3, 'container'],                                       // base
  [-46, -43, -30, -27.4, 2.6, 3, 'snowcat'], [-38, -35.4, -36, -33, 2.6, 3, 'tank'], [-21, -18.6, -36, -33.4, 2.6, 3, 'container'], [-24, -22, -28, -26.8, 1.1, 3, 'sledge'], [-10, -8.8, -30, -27.4, 1.1, 3, 'drums'], [-14, -11.4, -28.6, -26, 2.6, 3, 'drums'], // north lane
  [-44, -41.4, 24, 27, 2.6, 3, 'tank'], [-35, -32.4, 22.6, 25, 2.6, 3, 'generator'], [-33, -30, 27.6, 30, 2.6, 3, 'snowcat'], [-26, -23.6, 23.6, 24.8, 1.1, 3, 'cases'], [-15, -12.4, 30, 33, 2.6, 3, 'container'],     // south lane
  [-40, -37.6, 9.4, 12, 2.6, 3, 'container'], [-31, -28.6, 5, 6.2, 1.1, 3, 'snowmobile'], [-23, -20.6, 4, 6.6, 2.6, 3, 'drums'],                                                                      // Grand-rue
  [-17, -14.4, -4, -1.4, 2.6, 3, 'generator'], [-15, -12.4, 7.4, 9.8, 2.6, 3, 'container'], [-10, -8.8, -10, -7.4, 1.1, 3, 'drums'], [-9.6, -8.4, -1.6, 1.6, 1.1, 3, 'cases'],                                 // Quai
  [-38, -36, -9, -6.6, 1.1, 3, 'bench'], [-28, -26, -16, -13.4, 2.6, 3, 'rack'], [-28.5, -26, -7, -5.6, 1.1, 3, 'drums'],                                                                    // Halle
  [-14.6, -12, 17, 18.2, 1.1, 6, 'cases'], [-1.15, 1.15, -32.15, -29.85, 2.6, 3, 'container'],                                                                                               // Belvédère, north bridge
  [-6, -4, -18, -15.4, 1.1, 0, 'sledge'], [-1.6, 1, 17.5, 20, 2.6, 0, 'container'], [2.4, 5, 7, 8.2, 1.1, 0, 'snowmobile'], [-1.4, 1.4, 31, 34, 2.6, 0, 'container'],                                                // crevasse (the last one is under the south bridge)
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
  [-30.3, -17, -31, -30, 0], [-35.9, -5, -36, 8, 0], [-25.2, -8, -13, -10, 0],     // Halle: north lane, Grand-rue, Quai
  [-13.3, 16.2, -13, 0, 0], [-7.2, 19, 4, 0, 0], [-15.4, 20.8, -14, 30, 0], [-9, 15.2, 0, 4, 0], // Belvédère: Quai, Grand pont, south lane
  [-7.6, -2.6, 10, -4, 1], [-7.4, 11, 0, 4, 0], [-8, -28, 10, -31, 1], [-13.7, 29, 0, 31, 0], [0, -14, 0, -24, 0], // bridges, crevasse
];
const POSTS = [...POSTS_HALF, ...POSTS_HALF.map(([x, z, a, b, c]) => [-x, -z, -a, -b, c])].map(([x, z, tx, tz, c]) => ({ x, z, look: { x: tx, z: tz }, crouch: !!c }));

const LABELS_HALF = [['Voie nord', -34, -31], ['Voie sud', -34, 25], ['Grand-rue', -33, 8]];
const LABELS = [['Base Ouest', -52, 0], ['Base Est', 52, 0], ['Halle ouest', -32, -9], ['Halle est', 32, 9], ['Quai ouest', -13, 0], ['Quai est', 13, 0], ['Belvédère ouest', -13, 18], ['Belvédère est', 13, -18],
  ['Grand pont', 0, 4], ['Pont nord', 0, -31], ['Pont sud', 0, 31], ['Crevasse', 0, -17], ['Crevasse', 0, 17],
  ...LABELS_HALF, ...LABELS_HALF.map(([t, x, z]) => [t.replace(/nord|sud/, k => (k === 'nord' ? 'sud' : 'nord')), -x, -z])];

export const POLAR = {
  LIGHT: { elev: 27, az: 232, fog: 0xb9cbdc, haze: 0.0052, sun: 0xffe2bd, sunPower: 3.6, sky: 0xc4d8ec, ground: 0xa9bfd4, groundPower: 2.4, bounce: 0xbdd4ee }, // low cold sun; the snow sends a blue light back into the shade

  HIGH: 5, // posts above that height overlook a site: the Belvédères, not the banks
  GX0, GZ0, GW, GH, BOUNDS, CARVES, BRIDGES, WALLS, COVERS, SPAWNS, LABELS,
  // B turns around the control tower, on the deck of the Grand pont (y: the middle is inside the tower, without a floor)
  DOMINATION: [{ name: 'A', x: -31, z: -7, radius: 5, zone: 'Halle ouest' }, { name: 'B', x: 0, z: 0, y: 3, radius: 7, zone: 'Grand pont' }, { name: 'C', x: 31, z: 7, radius: 5, zone: 'Halle est' }],
  // both sites on the defenders' side: 35 and 50 m from their base, 92 and 87 m for the attackers. marks: see maps/ruins.js
  SITES: [
    { name: 'A', x: 31, z: 7, radius: 5, zone: 'Halle est', marks: [[32.4, 3, 7.2, 2.6, 'up'], [32, 5, 10, 1.8, '-z'], [26.4, 5, 4.15, 1.6, '+z']] },
    { name: 'B', x: 13, z: -18, radius: 4.5, zone: 'Belvédère est', marks: [[10, 6, -17.6, 2.6, 'up'], [15, 4.6, -14, 2.2, '+z'], [11, 4.6, -22, 2.2, '-z']] },
  ],
  NAV: { routes: { A: [], B: [] }, holds: { A: [], B: [] }, chokes: [[-9, -31], [9, 31], [-9, 31], [9, -31], [-9, 4], [9, -4], [-9, -22], [9, 22], [-35, -20], [35, 20], [-31, 2], [31, -2]], zones: ZONES, posts: POSTS, reach: 0.8 },
  CTF: { bases: { ATK: [-52, 0], DEF: [52, 0] }, lanes: [] }, // not played here, but the game modules expect the bases to exist
};
