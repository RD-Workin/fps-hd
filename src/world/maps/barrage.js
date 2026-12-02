// "Barrage de la Gorge" — 160 x 128 m, river in a gorge under a dam, two bridges. Plan: project file carte/plans/2-barrage.png.
// Same 2 m cell format as layout.js. Levels: river bed 0 (shallow water), banks +3, low bridge +4.5, high bridge +7.5,
// dam crest +10.5. The bridges are weirs: solid causeways with stairs on both faces, so the river stays a lane (up and
// over each bridge) and every crossing is on the bots' ground grid.
// ATK start on the south-west bank, DEF on the dam crest. Site A = factory yard (west bank, +3), site B = foot of the
// dam, in front of / inside the turbine hall (river level 0).
import * as THREE from 'three';
import { rows, borderMass, waterSurface } from './common.js';

const R = Math.PI / 2;

const CARVES = [
  ['X', -80, 80, -64, 64],                                   // gorge walls (rock), carved below
  [',', -76, -14, -60, 62], [',', 14, 76, -60, 62],          // west / east banks (+3)
  ['.', -14, 14, -48, 64],                                   // river bed (0), runs out of the map to the south
  ['L', -24, 24, -64, -48],                                  // dam crest (+10.5)
  // buildings
  ['#', -76, -52, -60, -48], ['#', 52, 76, -60, -48],        // dam offices / substation
  ['#', -24, -18, -64, -58], ['#', 18, 24, -64, -58],        // gate houses on the crest
  ['#', 26, 50, -20, -8],                                    // control room (east)
  ['#', -72, -54, 10, 28], ['#', 54, 72, 10, 28],            // mid-bank blocks
  ['#', -40, -24, 40, 52], ['#', 24, 40, 40, 52],            // south blocks
  // bridges (weirs)
  ['k', -14, 14, -6, 0], ['=', -14, 14, 24, 30],
  // stairs: high bridge (banks + river faces), low bridge, bank <-> river, dam
  ['>', -22, -14, -6, 0], ['<', 14, 22, -6, 0], ['^', -4, 4, 0, 12], ['v', -4, 4, -18, -6],
  ['>', -18, -14, 24, 30], ['<', 14, 18, 24, 30], ['^', 4, 10, 30, 38], ['v', 4, 10, 16, 24],
  ['<', -14, -8, 44, 52], ['>', 8, 14, 44, 52],              // south: down into the river / up to the east bank
  ['<', -14, -10, 6, 12], ['>', 8, 14, 4, 10],               // middle pool
  ['<', -14, -10, -28, -22], ['>', 8, 14, -30, -24],         // basin (site B)
  ['>', -40, -24, -56, -52], ['<', 24, 40, -56, -52],        // banks -> crest
  ['^', -12, -8, -48, -30],                                  // crest -> basin (the "escalier de la vanne")
];

// covered rooms (grand.js ROOMS format): side N (z = z0), S (z = z1), W (x = x0), E (x = x1)
const ROOMS = [
  { ch: 'C', m: 'corr', x0: -50, x1: -26, z0: -20, z1: -8, y: 3, sides: { N: [[-44, 'gate'], [-36, 'win'], [-30, 'door']], S: [[-46, 'door'], [-38, 'gate'], [-31, 'win']], W: [[-14, 'win']], E: [[-15, 'door']] } }, // Usine
  { ch: 'c', m: 'stone', x0: 0, x1: 14, z0: -48, z1: -38, y: 0, sides: { S: [[3.5, 'gate'], [10, 'gate']], W: [[-43, 'door']] } },                                                         // Salle des turbines
];

// multi-storey houses (storeys.js format), base +3 ('I')
const HOUSES = [
  { id: 'gardien', x0: -62, x1: -54, z0: -4, z1: 4, base: 3, floors: 2, roof: true, stair: 'S', doors: [['W', 0], ['E', 0]], win: 'NE', m: 'stone' },   // Maison du gardien: over the west lane, toward A
  { id: 'vannes', x0: 60, x1: 68, z0: -38, z1: -30, base: 3, floors: 3, roof: true, stair: 'E', doors: [['S', 63], ['N', 63]], win: 'WN' },           // Poste des vannes: east bank, over the basin road
];

const SITES = [{ name: 'A', x: -38, z: -34, radius: 7, zone: "Cour de l'usine" }, { name: 'B', x: -3, z: -40, radius: 7, zone: 'Salle des turbines' }];

const NAV = {
  routes: {
    A: [
      [[-52, 57], [-74, 48], [-74, 30], [-74, 0], [-74, -20], [-60, -28], [-42, -32]],                       // west alley
      [[-46, 57], [-46, 36], [-44, 10], [-46, -4], [-46, -14], [-44, -22], [-40, -30]],                       // through the factory
      [[-30, 57], [-20, 36], [-20, 10], [-24, -4], [-24, -24], [-34, -32]],                                   // riverside
    ],
    B: [
      [[-40, 57], [-18, 48], [-7, 48], [0, 42], [7, 40], [7, 34], [7, 27], [7, 20], [2, 14], [0, 12], [0, 4], [0, -3], [0, -8], [0, -19], [-2, -34]], // river: over both weirs
      [[-30, 57], [-20, 36], [-20, 27], [0, 27], [20, 27], [24, 10], [24, -12], [22, -26], [12, -27], [4, -30], [0, -36]],                         // low bridge -> east bank
      [[-36, 57], [-22, 36], [-22, 10], [-24, -3], [-18, -3], [0, -3], [18, -3], [24, -3], [24, -22], [12, -27], [0, -36]],                       // high bridge
      [[-40, 57], [-18, 48], [-7, 48], [7, 48], [16, 48], [20, 36], [44, 30], [44, 0], [52, -4], [52, -24], [24, -26], [12, -27], [0, -36]],       // river crossing -> east bank
    ],
  },
  holds: {
    A: [[-60, -40, -38, -34], [-28, -44, -38, -30], [-20, -38, -38, -30], [-46, -24, -40, -36], [-56, -28, -38, -34], [-32, -24, -38, -40],
      [-68, -44, -50, -30], [-22, -28, -40, -30], [-44, -44, -38, -26], [-64, -24, -40, -34], [-36, -46, -38, -24]],
    B: [[-6, -46, -2, -30], [7, -41, -6, -40], [10, -40, 2, -34], [6, -32, -4, -42], [-6, -22, -2, -42], [4, -26, -2, -40],
      [-4, -52, -2, -38], [6, -52, 0, -36], [-18, -40, -2, -40], [18, -42, -2, -40], [-20, -26, -4, -38]],
  },
  chokes: [[-74, 20], [-46, -4], [-24, -14], [-24, -3], [24, -3], [0, 27], [-11, 48], [11, 48], [0, -12], [24, -24], [-62, -14], [11, -27],
    [-32, -54], [32, -54], [52, -10], [-46, -22], [-10, -40]],
};

const CTF = {
  bases: { ATK: [-36, 57], DEF: [0, -55] },
  lanes: [
    [[-36, 57], [-52, 57], [-74, 48], [-74, 0], [-74, -20], [-60, -28], [-44, -44], [-43, -54], [-32, -54], [-20, -55], [0, -55]],
    [[-36, 57], [-46, 36], [-44, 10], [-46, -4], [-46, -14], [-44, -22], [-40, -40], [-43, -54], [-20, -55], [0, -55]],
    [[-36, 57], [-18, 48], [-7, 48], [0, 42], [7, 40], [7, 27], [7, 20], [2, 14], [0, 12], [0, -3], [0, -19], [-8, -29], [-10, -40], [-10, -50], [0, -55]],
    [[-36, 57], [-20, 36], [-20, 27], [0, 27], [20, 27], [24, 10], [24, -22], [30, -40], [43, -54], [32, -54], [20, -55], [0, -55]],
    [[-36, 57], [-22, 10], [-24, -3], [0, -3], [24, -3], [24, -22], [43, -44], [43, -54], [20, -55], [0, -55]],
  ],
};

const LABELS = [
  ['Barrage', 0, -60], ['Site A', -38, -42], ['Site B', -3, -32], ['Usine', -38, -14], ['Turbines', 7, -43], ['Rive Ouest', -64, 40], ['Rive Est', 64, 40],
  ['Pont haut', 0, -3], ['Pont bas', 0, 27], ['Rivière', 0, 52], ['Bureaux', -64, -54], ['Poste électrique', 64, -54], ['Salle de commande', 38, -14],
  ['Gardien', -58, 0], ['Bassin', -4, -26], ['Vannes', 64, -34], ['Cour', -56, -38],
];

const TEXT = {
  sd: "Une rivière encaissée sous un barrage, deux ponts-seuils pour la franchir. Les attaquants partent de la rive ouest ; site A dans la cour de l'usine, site B au pied du barrage, devant la salle des turbines. Pas de réapparition : chaque balle compte. Première équipe à 4 manches.",
  ctf: 'Un drapeau sur la rive ouest, un sur le couronnement du barrage.',
  ctfSides: ['RIVE OUEST', 'BARRAGE'], ctfFrom: ['de la rive ouest', 'du barrage'], ctfSwap: 'Les équipes échangent la rive et le barrage',
  zombie: "Les morts remontent la rivière depuis l'aval et envahissent la gorge, par vagues, toujours plus nombreux ou plus rapides. Munitions illimitées. Vos alliés vous suivent et tiennent la position avec vous : choisissez bien où vous arrêter. Tenez le plus de vagues possible.",
  zombieBanner: 'Ils remontent la <b>rivière</b> — trouvez une position',
  ffaWhere: 'dans la gorge du barrage',
};

// dressing: rock walls, water, dam face, sluice gates, penstocks, turbines, cover props, lamps
function dress(K, { scene, Tx }) {
  const { G, col, mat4, r, addSolid, lift, Crate, Stack, Barrel, Sandbags, Jersey, LowWall, Container, Car, Truck, Lamp, Pallets, Tyres, Dumpster,
    Tree, Bush, Cypress, Bench, Pillar, Floor, Counter, Rack, Kiosk } = K;
  const B3 = (a) => new THREE.Box3(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5]));
  const BLUE = 0x3f6b8c, RUST = 0x9a4a2a, OCHRE = 0xc9852f, GREEN = 0x3d7a4a, RED = 0xa2412f, GREY = 0x6d6f70, YEL = 0xd9a230;
  const T = K.T;
  borderMass(K, T, BARRAGE, 'rock', 16, 26);
  // out-of-bounds gorge: rock massifs beyond the side walls, banks continuing downstream (visual only)
  for (const s of [-1, 1]) {
    for (let z = -120; z < 200; z += 12) { const h = 22 + r() * 18, x0 = s < 0 ? -150 - r() * 10 : 80, x1 = s < 0 ? -80 : 150 + r() * 10; G.concrete.box(x0, 0, z, x1, h, z + 12 + r() * 4, col([0xa39784, 0xb8ab94, 0x948a7a][(r() * 3) | 0], 0.85 + r() * 0.2), 'ny', 9); }
    const x0 = s < 0 ? -80 : 14, x1 = s < 0 ? -14 : 80;
    G.stone.box(x0, 0, 64, x1, 3, 200, col(0xd2c3a8), 'ny', 1.4); G.groundTop.quad([x0, 3, 200], [x1, 3, 200], [x1, 3, 64], [x0, 3, 64], [0, 1, 0], [x0 / 2.4, -200 / 2.4, x1 / 2.4, -64 / 2.4], [1, 1, 1]);
  }
  // reservoir behind the dam (north) and the river downstream
  const reservoir = waterSurface(scene, Tx, -300, 300, -400, -64, 9.6, { color: 0x355f66, opacity: 0.92, rep: 0.02 });
  const river = [waterSurface(scene, Tx, -14, 0, -48, -38, 0.32), waterSurface(scene, Tx, -14, 14, -38, 200, 0.32)];
  // dam: concrete face with buttresses over the basin, spillway lip, crest parapet on the reservoir side
  G.concrete.box(-24, 0, -48.35, 24, 10.5, -48, col(0xbab3a5), 'ny', 4);
  for (const x of [-20, -13, 20]) { G.concrete.box(x - 0.9, 0, -48.35, x + 0.9, 10.2, -46.8, col(0xb1aa9c), 'ny', 4); addSolid(B3([x - 0.9, 0, -48.35, x + 0.9, 10.2, -46.8]), 'concrete', {}); }
  for (const x of [-6, 0, 6]) G.concrete.box(x - 2, 8.6, -48.5, x + 2, 9.6, -47.95, col(0x7d786e), 'ny'); // spillway outlets (dark)
  G.concrete.box(-24, 10.5, -64, 24, 11.6, -63.6, col(0xcfc8bb), 'ny', 4); addSolid(B3([-24, 10.5, -64, 24, 11.6, -63.6]), 'concrete', {});
  // sluice gates on the crest's reservoir edge: steel frames + hoist housings (cover for the DEF spawn)
  for (const x of [-12, -4, 4, 12]) {
    G.concrete.box(x - 2.6, 10.5, -63.6, x - 1.8, 15.5, -61.4, col(0xc4bdb0), 'ny'); G.concrete.box(x + 1.8, 10.5, -63.6, x + 2.6, 15.5, -61.4, col(0xc4bdb0), 'ny');
    G.paint.box(x - 1.8, 10.5, -63.2, x + 1.8, 14.2, -62.6, col(0x4e6a7a), 'ny'); G.concrete.box(x - 2.8, 15.5, -63.8, x + 2.8, 16.4, -61.2, col(0xd2cbbd));
    addSolid(B3([x - 2.6, 10.5, -63.6, x + 2.6, 15.5, -61.4]), 'metal', {});
  }
  // penstocks: three steel pipes from the dam face into the turbine hall roof
  for (const x of [3.5, 7, 10.5]) {
    const a = new THREE.Vector3(x, 9.2, -48.2), b = new THREE.Vector3(x, 5.2, -44.5), d = b.clone().sub(a), L = d.length();
    const m = new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationX(R));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    G.metal.add(new THREE.CylinderGeometry(0.9, 0.9, L, 18, 1, true), m, col(0x5d6466));
  }
  // turbine hall: generators in a row (hard cover inside site B), control desks, floor
  K.Floor(0.2, 13.8, -47.8, -38.2, 'concrete', 0xa9a39a);
  for (const x of [3.5, 10.5]) {
    G.paint.add(new THREE.CylinderGeometry(1.5, 1.7, 1.9, 24), mat4(x, 0.95, -44.2), col(0xd2a02e));
    G.metal.add(new THREE.CylinderGeometry(0.9, 1.1, 0.7, 20), mat4(x, 2.25, -44.2), col(0x6f7375));
    addSolid(B3([x - 1.6, 0, -45.8, x + 1.6, 2.6, -42.6]), 'metal', {});
  }
  Counter(6, -47.4, 8, -46.6, 1.1, 0x5d6f78); Crate(12.6, -39.4, 1.0); Barrel(1.2, -39.2, RED); Barrel(1.8, -39.6, YEL);
  // ---- basin (site B, river level): crates, spare pipe sections, sandbags
  Sandbags(-6, -35, -2, -35); Stack(-13.2, -43, 2, 1.1); Crate(-13.2, -41.6, 1.0); Barrel(-13, -46.6, RUST);
  G.metal.add(new THREE.CylinderGeometry(1.1, 1.1, 5.5, 16, 1, true), mat4(-5, 1.1, -33, 0, 1, 1, 1, 0, R), col(0x6d7274)); addSolid(B3([-7.75, 0, -34.1, -2.25, 2.2, -31.9]), 'metal', {});
  Stack(4, -33, 1, 1.2); Crate(5.2, -33.2, 1.0); Pallets(10, -35.2, 3, 0);
  // ---- crest (DEF spawn): control kiosk, barriers, lamps; spawn rows x[-10,10] z -57 / -54 kept clear
  Jersey(-16, -51.2, true, 3); Jersey(16, -51.2, true, 3); Kiosk(-15, -56); Crate(14.6, -56, 1.1);
  for (const x of [-20, 0, 20]) Lamp(x, -49.4, Math.PI);
  // ---- bridges: lamps, a stalled car on the low bridge, barriers on the high bridge
  Lamp(-12.6, -5.4, R); Lamp(12.6, -0.6, -R); Lamp(-12.6, 29.4, R); Lamp(12.6, 24.6, -R);
  Car(-6, 26.6, true, 0x8a8a7a); Jersey(8.5, -3, true, 3); Jersey(-9, -3.6, true, 2);
  // ---- west bank: factory yard (site A), ATK spawn, lanes
  Floor(-60, -16, -48, -22, 'concrete', 0xc8c0b2);
  Container(-45.4, -38.6, true, BLUE); Container(-45.4, -36.16, true, BLUE, 0, true);                 // default plant cover (double container)
  Stack(-31, -36.6, 2, 1.2); Crate(-29.8, -36.6, 1.1); Sandbags(-35, -28, -31, -28);
  Truck(-24.5, -40, GREEN); Pallets(-52, -32, 3, 0.2); Barrel(-50, -40, RUST); Barrel(-49.4, -40.6, BLUE);
  Container(-68, -42, false, OCHRE); Dumpster(-56, -46.6, true); Tyres(-62, -24, 3); LowWall(-44, -27.4, -40, -26.8, 1.1);
  // usine interior (covered +3): machines and racks
  Rack(-49.6, -18.6, -47, -17.8); Counter(-40, -15, -35, -13.6, 1.1, 0x6f7a80); Stack(-30, -11, 2, 1.1); Crate(-28.8, -11, 1.0); Pallets(-33, -18, 2, 0);
  // west lanes
  Truck(-68.5, 38, BLUE); Container(-60, 33, true, RED); Stack(-50, 30, 2, 1.2); Car(-47, 18, false, 0xc9c4b8); Crate(-64, 4, 1.1);
  Jersey(-42, 4, false, 3); Sandbags(-68, -10, -64, -10); Barrel(-37, -2, OCHRE); Crate(-17, 16, 1.1); Stack(-18, 3, 1, 1.2);
  Container(-56, 46, true, GREY); Pallets(-34, 55, 3, 0.3); Crate(-66, 54, 1.0);
  Tree(-62, 46, 6, 2.4); Tree(-30, 26, 5.5, 2.2); Cypress(-74, -30, 7); Bush(-52, 6, 0.8);
  for (const [x, z] of [[-60, 52], [-30, 30], [-64, -6], [-40, -46], [-20, -20], [-50, 22]]) Lamp(x, z, 0);
  // ---- east bank
  Floor(16, 60, -48, -22, 'concrete', 0xc8c0b2);
  Truck(34, 20, BLUE); Container(36, 2, false, RED); Container(34, -32, true, GREEN); Stack(52, -30, 2, 1.2); Crate(53.2, -30, 1.0);
  Sandbags(18, -30, 22, -30); Jersey(20, 14, false, 3); Car(50, 18, true, 0x3a5a7a); Container(60, 40, true, OCHRE); Stack(44, 52, 1, 1.2); Barrel(62, -12, RUST);
  Pallets(28, -42, 3, 0); Tyres(56, 2, 3); Dumpster(72, -24, false); Crate(30, 56, 1.1); Tree(64, 50, 6, 2.4); Cypress(74, 0, 7); Bush(36, -2, 0.8);
  for (const [x, z] of [[42, 54], [48, 10], [20, -14], [40, -44], [62, 30]]) Lamp(x, z, 0);
  // ---- river: boulders and a stranded boat as cover in the shallow water
  for (const [x, z, s] of [[-6, 56, 1.4], [-8, 36, 1.1], [-8, 18, 1.2], [9, -12, 1.0], [-9, -2, 0.9]]) {
    G.stone.add(new THREE.IcosahedronGeometry(s, 0), mat4(x, s * 0.55, z, r() * 3, 1.2, 0.8, 1.0), col(0x9c9282));
    addSolid(B3([x - s * 0.9, 0, z - s * 0.8, x + s * 0.9, s * 1.2, z + s * 0.8]), 'concrete', {});
  }
  K.Boat?.(6, 58, 0.3, 0xe8e2d2, 0, true);
  return {
    noAO: [reservoir, ...river],
    update(dt, t) { for (const w of [reservoir, ...river]) w.material.normalMap.offset.set(t * 0.01, -t * 0.05); },
  };
}

export const BARRAGE = {
  id: 'barrage', GX0: -80, GZ0: -64, GW: 80, GH: 64, BOUNDS: { minX: -80, maxX: 80, minZ: -64, maxZ: 64 },
  LEVEL: { k: 7.5, L: 10.5 },
  CARVES, ROOMS, HOUSES, WALLS: [], BREAKABLES: [
    { kind: 'fence', ax: 'x', p: -8, a: -76, b: -70 },   // west alley, south of the factory
    { kind: 'planks', ax: 'z', p: -26, a: -16, b: -14 }, // Usine east door
  ],
  SITES, NAV, CTF, LABELS, TEXT,
  SPAWNS: { ATK: rows(-62, 57, 60, 0), DEF: rows(-10, -57, -54, Math.PI) },
  SAND: [['#777', -14, -48, 14, 64], ['#3a3a3a', -76, -48, -14, -22]],
  styleAt: (x, z) => (z < -40 ? 'stone' : Math.abs(x) > 50 && z > 0 ? 'plaster' : 'warehouse'),
  dress,
};
