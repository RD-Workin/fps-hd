// "Gare de Triage" — 160 x 128 m rail yard. Plan: project file carte/plans/3-gare.png. Same 2 m cell format as layout.js.
// Levels: trench tracks 0, yard ground +3, platforms +4.5, viaduct +10 (railway, crosses the whole map). The viaduct has
// three arches ('A' cells, ground +3) under a deck: players walk on over them, bots see the deck as 4 separate stretches
// (DECK below, terrain.js). ATK start in the Rue du Fret (south), DEF in the station hall (north).
// Site A = Poste d'aiguillage (west, +3), site B = depot pit (east, trench level 0, joined to the trench).
import * as THREE from 'three';
import { rows, borderMass, track, wagon } from './common.js';

const ARCHES = [[-30, -22], [-4, 4], [22, 30]]; // x ranges, z [-40, -32]
const CARVES = [
  ['X', -80, 80, -64, 64],                                   // perimeter walls
  [',', -78, 78, -62, 62],                                   // yard ground (+3)
  ['V', -78, 78, -40, -32],                                  // viaduct (+10)
  ...ARCHES.map(([a, b]) => ['A', a, b, -40, -32]),          // arches (ground +3 under the deck)
  ['.', -78, 78, 4, 10],                                     // tracks in a cutting (0)
  ['.', 30, 58, -12, 4],                                     // depot pit (0), site B
  ['=', -60, 30, -12, -4],                                   // platforms (+4.5)
  // buildings
  ['#', -78, -56, -62, -46], ['#', 56, 78, -62, -46],        // north corners
  ['#', -40, -30, -28, -18],                                 // switch tower annex
  ['#', 30, 50, -28, -18],                                   // depot workshop
  ['#', -70, -50, 16, 36], ['#', 8, 30, 16, 36], ['#', 50, 70, 16, 36], // Rue du Fret blocks
  // viaduct stairs (+3 -> +10)
  ['^', -78, -74, -32, -20], ['^', 72, 76, -32, -20], ['^', 50, 54, -32, -20], ['^', -16, -12, -32, -20], ['^', 12, 16, -32, -20],
  ['v', -44, -40, -48, -40], ['v', 40, 44, -48, -40],        // from the station forecourt
  // cutting crossings (down to the tracks and up again)
  ['v', -76, -70, 10, 16], ['^', -76, -70, -2, 4], ['v', -40, -34, 10, 16], ['^', -40, -34, -2, 4], ['v', -4, 4, 10, 16], ['^', -4, 4, -2, 4],
  ['v', 40, 46, 10, 16], ['v', 70, 76, 10, 16], ['^', 70, 76, -2, 4],
  // platforms (+4.5)
  ['>', -64, -60, -12, -4], ['^', -24, -20, -4, -2], ['^', 16, 20, -4, -2], ['v', -10, -6, -14, -12],
  // depot pit
  ['<', 30, 36, -10, -6], ['^', 52, 56, -12, -6], ['>', 58, 64, -10, -4],
];

const ROOMS = [
  { ch: 'H', m: 'stone', x0: -40, x1: 40, z0: -60, z1: -48, y: 3, sides: {                                                  // Hall de la gare (DEF)
    S: [[-34, 'win'], [-26, 'gate'], [-18, 'win'], [-10, 'win'], [0, 'gate'], [10, 'win'], [18, 'win'], [26, 'gate'], [34, 'win']],
    N: [[-30, 'win'], [-15, 'win'], [0, 'win'], [15, 'win'], [30, 'win']], W: [[-54, 'door']], E: [[-54, 'door']] } },
  { ch: 'C', m: 'corr', x0: -30, x1: -8, z0: 16, z1: 36, y: 3, sides: { N: [[-24, 'gate'], [-14, 'gate']], S: [[-26, 'gate'], [-12, 'door']], W: [[26, 'win']], E: [[24, 'door']] } }, // Entrepôt
];
const HOUSES = [
  { id: 'aiguillage', x0: -50, x1: -42, z0: -28, z1: -20, base: 3, floors: 3, roof: true, stair: 'E', doors: [['W', -24], ['S', -46]], win: 'WSN', m: 'stone' }, // over site A
  { id: 'lampisterie', x0: 18, x1: 26, z0: -28, z1: -20, base: 3, floors: 2, roof: true, stair: 'N', doors: [['S', 22], ['W', -24]], win: 'SE' },               // over the platforms
];
const SITES = [{ name: 'A', x: -60, z: -22, radius: 7, zone: "Poste d'aiguillage" }, { name: 'B', x: 44, z: -4, radius: 7, zone: 'Dépôt' }];

const NAV = {
  routes: {
    A: [
      [[-8, 57], [-40, 50], [-73, 40], [-73, 18], [-73, 13], [-73, 7], [-73, -1], [-73, -6], [-66, -14], [-62, -20]],                    // west crossing
      [[-4, 57], [-20, 44], [-26, 38], [-26, 30], [-24, 18], [-24, 13], [-32, 13], [-37, 17.5], [-37, 7], [-37, -3], [-62, -2], [-66, -13], [-60, -20]], // Entrepôt -> cutting
      [[0, 57], [0, 40], [0, 17.5], [0, 7], [0, -3], [-22, -1], [-22, -8], [-50, -8], [-59, -8], [-65, -8], [-62, -18]],                 // platforms
    ],
    B: [
      [[4, 57], [4, 40], [2, 17.5], [2, 7], [30, 7], [48, 4], [48, -2], [44, -4]],                                                        // along the cutting
      [[8, 57], [38, 46], [43, 20], [43, 17.5], [43, 8], [44, -4]],                                                                        // east crossing
      [[10, 57], [73, 50], [73, 17.5], [73, 7], [73, -3], [74, -18], [74, -34], [52, -36], [52, -18], [54, -13], [54, -5], [46, -4]],      // viaduct flank
      [[0, 57], [0, 17.5], [0, 7], [0, -3], [16, -1], [18, -8], [28, -8], [34, -8], [37, -4], [44, -4]],                                   // platforms -> pit
    ],
  },
  holds: {
    A: [[-72, -28, -60, -22], [-70, -14, -60, -24], [-52, -30, -60, -20], [-54, -16, -62, -24], [-64, -30, -58, -18], [-46, -18, -60, -24],
      [-66, -18, -56, -26], [-60, -31, -60, -14], [-72, -20, -56, -22], [-56, -24, -66, -18], [-62, -14, -60, -30]],
    B: [[34, -11, 46, -2], [57, -2, 44, -2], [30.5, -2, 44, -4], [52, 2, 42, -8], [44, -14, 44, 0], [60, -14, 46, -4], [26, -8, 40, -4],
      [40, 8, 44, -4], [62, -2, 46, -4], [44, -36, 44, -6], [52, -36, 44, -4]],
  },
  chokes: [[-73, 13], [-37, 13], [0, 13], [43, 13], [73, 13], [-73, 0], [-37, 0], [0, 0], [-26, -36], [0, -36], [26, -36], [-66, -14], [49, 2],
    [61, -7], [54, -14], [74, -24], [-42, -44], [42, -44], [-24, 14]],
};

const CTF = {
  bases: { ATK: [0, 56], DEF: [0, -54] },
  lanes: [
    [[0, 56], [-40, 50], [-73, 40], [-73, 13], [-73, -3], [-66, -14], [-64, -22], [-76, -18], [-76, -34], [-70, -37.7], [-42, -37.7], [-42, -50], [-40, -54], [0, -54]],
    [[0, 56], [-26, 38], [-26, 30], [-24, 18], [-24, 13], [-32, 13], [-37, 17.5], [-37, 7], [-37, -3], [-22, -1], [-22, -8], [-8, -8], [-8, -16], [-26, -24], [-26, -36], [-26, -46], [-20, -54], [0, -54]],
    [[0, 56], [0, 17.5], [0, 7], [0, -3], [-22, -1], [-22, -8], [-8, -8], [-8, -16], [0, -24], [0, -36], [0, -46], [0, -54]],
    [[0, 56], [43, 20], [43, 8], [44, -4], [54, -5], [54, -14], [52, -18], [52, -34], [42, -36], [42, -50], [40, -54], [0, -54]],
    [[0, 56], [73, 50], [73, 13], [73, -3], [74, -18], [74, -34], [52, -36], [42, -36], [42, -50], [40, -54], [0, -54]],
  ],
};

const LABELS = [
  ['Gare', 0, -56], ['Site A', -60, -30], ['Site B', 44, -12], ["Poste d'aiguillage", -46, -16], ['Viaduc', -50, -36], ['Viaduc', 50, -36], ['Quais', -20, -8],
  ['Tranchée', -56, 7], ['Dépôt', 50, 1], ['Atelier', 40, -23], ['Entrepôt', -19, 26], ['Parvis', 0, -44], ['Rue du Fret', 30, 46], ['Lampisterie', 22, -24],
];

const TEXT = {
  sd: "Une gare de triage coupée par une tranchée de voies et dominée par un viaduc. Les attaquants partent de la rue du Fret, au sud ; site A au poste d'aiguillage, site B au fond du dépôt, au niveau des voies. Pas de réapparition : chaque balle compte. Première équipe à 4 manches.",
  ctf: 'Un drapeau rue du Fret, un dans le hall de la gare.',
  ctfSides: ['RUE DU FRET', 'GARE'], ctfFrom: ['de la rue du Fret', 'de la gare'], ctfSwap: 'Les équipes échangent la rue du Fret et la gare',
  zombie: "Les morts sortent des tunnels et envahissent la tranchée des voies, par vagues, toujours plus nombreux ou plus rapides. Munitions illimitées. Vos alliés vous suivent et tiennent la position avec vous : choisissez bien où vous arrêter. Tenez le plus de vagues possible.",
  zombieBanner: 'Ils sortent des <b>tunnels</b> de la tranchée — trouvez une position',
  ffaWhere: 'dans la gare de triage',
};

// players standing on the deck over an arch: floor = deck (bots: world.nav.floorAt(x, z, y))
function deckFloorAt(x, z, y) {
  if (y == null || y < 8.3 || z < -40 || z > -32) return null;
  for (const [a, b] of ARCHES) if (x >= a && x <= b) return 10;
  return null;
}

function dress(K, { scene }) {
  const { G, col, mat4, r, addSolid, Crate, Stack, Barrel, Sandbags, Jersey, LowWall, Container, Car, Truck, Lamp, Pallets, Tyres, Dumpster,
    Tree, Bush, Bench, Pillar, Floor, Counter, Rack, Kiosk, Cart } = K;
  const B3 = (a) => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]));
  const BLUE = 0x3f6b8c, RUST = 0x9a4a2a, OCHRE = 0xc9852f, GREEN = 0x3d7a4a, RED = 0xa2412f, GREY = 0x6d6f70, YEL = 0xd9a230;
  const T = K.T;
  borderMass(K, T, GARE, 'wall', 8);
  // out of bounds: town blocks around the yard walls (visual), tunnel portals at both ends of the cutting
  for (let i = 0; i < 60; i++) {
    const a = r() * Math.PI * 2, d = 96 + r() * 50, x = Math.cos(a) * d * 1.05, z = Math.sin(a) * d * 0.9, w = 8 + r() * 12, dd = 8 + r() * 12, h = 10 + r() * 14;
    if (Math.abs(x) < 88 && Math.abs(z) < 72) continue;
    G.plaster.box(x - w / 2, 0, z - dd / 2, x + w / 2, h, z + dd / 2, col([0xe9d3a8, 0xdcae7e, 0xc9b49a, 0xe6d9b8][i % 4]), 'ny', 4);
  }
  for (const s of [-1, 1]) {
    const x = s * 78, d = s * -0.3;
    G.concrete.box(Math.min(x, x + d), 0, 3.4, Math.max(x, x + d), 6.2, 10.6, col(0xbdb5a8), 'ny');
    G.paint.box(Math.min(x, x + d * 0.5) - 0.01, 0, 4.3, Math.max(x, x + d * 0.5) + 0.01, 5.0, 9.7, col(0x0c0c0e), 'ny');
  }
  // ---- arches: deck slab over each arch (walkable), haunches, deck parapets (the viaduct's own ones come from terrain.js)
  for (const [a, b] of ARCHES) {
    G.stone.box(a, 7.2, -40, b, 10, -32, col(0xcbbb9c), '', 1.4);
    addSolid(B3([a, 7.2, -40, b, 10, -32]), 'concrete', {});
    for (const [x0, x1] of [[a, a + 1.2], [b - 1.2, b]]) G.stone.box(x0, 5.8, -40, x1, 7.2, -32, col(0xc2b294), 'py', 1.4);
    G.stone.box(a + 1.2, 6.6, -40, a + 2.2, 7.2, -32, col(0xc2b294), 'py', 1.4); G.stone.box(b - 2.2, 6.6, -40, b - 1.2, 7.2, -32, col(0xc2b294), 'py', 1.4);
    for (const [z0, z1] of [[-40, -39.6], [-32.4, -32]]) { G.stone.box(a, 10, z0, b, 11.1, z1, col(0xd9c8a8), 'ny', 1.4); addSolid(B3([a, 10, z0, b, 11.1, z1]), 'concrete', {}); }
  }
  // ---- tracks: viaduct, cutting, depot pit, platform roads
  track(K, true, 0, -36, -78, 78, 10); track(K, true, 0, 7, -78, 78, 0); track(K, true, 0, -6.5, 30, 58, 0); track(K, true, 0, -0.5, 30, 58, 0);
  track(K, true, 0, 0, -60, 30, 3); track(K, true, 0, -15, -60, 30, 3);
  // catenary masts on the viaduct (north edge), lamps
  for (let x = -70; x <= 70; x += 20) { if (ARCHES.some(([a, b]) => x > a - 1 && x < b + 1)) continue; G.metal.box(x - 0.15, 10, -39.4, x + 0.15, 16, -39.1, col(0x4b4f51), 'ny'); G.metal.box(x - 0.08, 15.4, -39.3, x + 0.08, 15.6, -34.5, col(0x4b4f51)); addSolid(B3([x - 0.15, 10, -39.4, x + 0.15, 16, -39.1]), 'metal', {}); }
  // ---- cutting: freight wagons against the north wall (3 m lane left free on the south side)
  wagon(K, 'box', -60, 5.6, true, 0, 12, RUST); wagon(K, 'tank', -24, 5.6, true, 0, 12, 0x2f3a3f); wagon(K, 'flat', 16, 5.6, true, 0, 12, BLUE); wagon(K, 'box', 63, 5.6, true, 0, 10, GREEN);
  // signal masts in the cutting
  for (const x of [-46, 30]) { G.metal.box(x - 0.1, 0, 9.4, x + 0.1, 5.5, 9.6, col(0x2b2d2e), 'ny'); G.paint.box(x - 0.35, 4.4, 9.25, x + 0.35, 5.6, 9.45, col(0x1d1d1d)); addSolid(B3([x - 0.15, 0, 9.35, x + 0.15, 5.5, 9.65]), 'metal', {}); }
  // ---- depot pit (site B): locomotive + flat wagon as hard cover, oil drums, crates, inspection gantry posts
  wagon(K, 'box', 39, 1.2, true, 0, 14, 0x2e4b6a); G.paint.box(32, 4.15, -0.1, 36, 5.2, 2.5, col(0x2e4b6a)); // loco cab hood
  wagon(K, 'flat', 44, -8, true, 0, 12, OCHRE);
  Barrel(56.5, 2.6, RUST); Barrel(55.8, 3.2, BLUE); Barrel(31.2, 3.2, YEL); Stack(57.4, -10.6, 1, 1.1);
  for (const x of [31.5, 56.5]) { G.metal.box(x - 0.2, 0, -12, x + 0.2, 7, -11.6, col(0xd9a230), 'ny'); }
  G.metal.box(31.3, 6.6, -12, 56.7, 7, -11.6, col(0xd9a230));
  // ---- platforms: canopy posts (two rows, the middle stays free), roof, benches, trolleys, lamps
  Floor(-60, 30, -12, -4, 'stone', 0xd6c8ae);
  for (let x = -54; x <= 26; x += 10) for (const z of [-10.6, -5.4]) Pillar(x, z, 3.6, 0.3, 'metal');
  G.roof.box(-56, 8.1, -11.4, 28, 8.25, -4.6, col(0x8f877a), '', 2);
  for (const [x, z] of [[-39, -10.4], [-19, -5.6], [1, -10.4], [9, -5.6]]) Bench(x, z, 0);
  Cart(-34, -9.6, 0); Cart(6, -6.2, 0); Kiosk(11, -9.6); Crate(-14, -6, 0.9); Stack(-50, -6, 1, 1.0);
  for (const [x, z] of [[-48, -5.6], [-28, -10.4], [2, -5.6]]) Lamp(x, z, 0);
  // passenger coaches on the platform roads (gaps at the stair landings)
  wagon(K, 'box', -50, 0, true, 3, 12, 0x5d7a5a); wagon(K, 'box', 25, 0, true, 3, 10, 0x5d7a5a);
  wagon(K, 'box', -34, -15, true, 3, 12, 0x7a5d4a); wagon(K, 'box', 10, -15, true, 3, 12, 0x7a5d4a);
  // ---- site A: switch tower yard, relay cabinets, cable drums, container (default plant cover)
  Floor(-76, -40, -32, -12, 'concrete', 0xbdb6a8);
  Container(-66, -27, true, GREY); Stack(-55, -19, 2, 1.1); Sandbags(-64, -16, -60, -16);
  for (const [x, z] of [[-70, -24], [-52, -26]]) { G.wood.add(new THREE.CylinderGeometry(0.9, 0.9, 0.8, 16), mat4(x, 3.9, z, 0, 1, 1, 1, Math.PI / 2), col(0x8a6440)); addSolid(B3([x - 0.9, 3, z - 0.4, x + 0.9, 4.8, z + 0.4]), 'wood', {}); }
  for (const x of [-58, -56.8]) { G.paint.box(x - 0.5, 3, -29.4, x + 0.5, 4.5, -28.8, col(0x5d6f78), 'ny'); addSolid(B3([x - 0.5, 3, -29.4, x + 0.5, 4.5, -28.8]), 'metal', {}); }
  Lamp(-68, -16, 0); Lamp(-48, -31, Math.PI);
  // ---- viaduct deck: cover on the long stretches, wagon on the west stretch
  wagon(K, 'flat', -56, -35, true, 10, 10, RED); Jersey(64, -38.6, true, 3); Jersey(36, -33.6, true, 3); Crate(-36, -34, 1.1); Crate(-10, -38.4, 1.0); Crate(10, -34, 1.0);
  for (const x of [-66, 40, 68]) Lamp(x, -32.8, Math.PI);
  // ---- station hall (DEF spawn x[-10, 10] z -57 / -54 kept clear): pillars, benches, ticket counter, kiosk
  Floor(-40, 40, -60, -48, 'tile', 0xe2d8c6);
  for (const x of [-32, 32]) for (const z of [-57.5, -50.5]) Pillar(x, z, 7, 0.7, 'stone');
  for (const x of [-22, 22]) { Bench(x, -57.5, 0); Bench(x, -50.5, 0); }
  Counter(-8, -59.6, 8, -58.8, 1.1, 0x7a5a3a); Kiosk(-36, -51);
  // ---- forecourt (between hall and viaduct)
  Jersey(-14, -44, true, 3); Jersey(14, -44, true, 3); Bench(-34, -41, 0); Tree(-50, -44, 5, 2.0); Tree(50, -44, 5, 2.0);
  for (const x of [-20, 20]) Lamp(x, -41, Math.PI);
  // ---- Rue du Fret (ATK, south): trucks, containers, crates
  Floor(-78, 78, 38, 62, 'concrete', 0xc6beb0);
  Truck(-44, 28, GREEN); Container(16, 44, true, RED); Container(-36, 40, false, BLUE); Stack(-14, 40, 2, 1.2); Stack(30, 40, 2, 1.2);
  Car(56, 44, true, 0x8a8a7a); Jersey(-4, 46, true, 3); Dumpster(26, 54, true); Pallets(-62, 56, 3, 0); Tyres(64, 56, 3); Container(-74, 46, false, OCHRE);
  for (const [x, z] of [[-30, 48], [24, 48], [60, 52], [-60, 50], [-6, 36]]) Lamp(x, z, 0);
  // Entrepôt interior (covered +3)
  Rack(-29.4, 20, -28.6, 32); Pallets(-18, 30, 3, 0); Stack(-12, 20, 2, 1.1); Crate(-20, 22, 1.0);
  // between the cutting and the blocks (ground strip z[10, 16])
  Crate(-56, 12, 1.1); Stack(20, 12, 1, 1.2); Barrel(-12, 12.5, RUST); Barrel(58, 12.4, BLUE); Sandbags(28, 13, 32, 13);
  // east side and depot workshop yard
  Container(60, -26, false, BLUE); Stack(66, -14, 2, 1.1); Crate(40, -15.6, 1.0); Pallets(46, -15.4, 2, 0); Tyres(68, -8, 2);
  for (const [x, z] of [[62, -18], [-26, -18], [36, -14]]) Lamp(x, z, 0);
  return { noAO: [] };
}

export const GARE = {
  id: 'gare', GX0: -80, GZ0: -64, GW: 80, GH: 64, BOUNDS: { minX: -80, maxX: 80, minZ: -64, maxZ: 64 },
  LEVEL: { V: 10, A: 3, H: 3 }, COVERED: { H: 3 }, DECK: { A: 10 },
  CARVES, ROOMS, HOUSES, WALLS: [], BREAKABLES: [
    { kind: 'fence', ax: 'z', p: -48, a: 4, b: 10 },   // hoarding across the cutting (west)
    { kind: 'planks', ax: 'x', p: 36, a: -28, b: -24 }, // Entrepôt east door boarded up
  ],
  SITES, NAV, CTF, LABELS, TEXT, deckFloorAt,
  SPAWNS: { ATK: rows(-10, 56, 59, 0), DEF: rows(-10, -57, -54, Math.PI) },
  zombieShore: Array.from({ length: 101 }, (_, i) => ({ x: -75 + i * 1.5, z: 6.6 })),
  SAND: [['#666', -78, 4, 78, 10], ['#666', 30, -12, 58, 4]],
  styleAt: (x, z) => (z < -44 ? 'stone' : z > 12 || x > 28 ? 'warehouse' : 'plaster'),
  dress,
};
