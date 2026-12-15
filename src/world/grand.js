// Port-Cassis: formerly the "Grande carte" (352 x 120 m); now the Citadelle alone (160 x 120 m), see world.md.
import { ALT } from './maps/index.js'; // alternative map: rooms / sites / objectives come from its data

// [char, x0, x1, z0, z1] (world metres, multiples of 2)
// Citadelle seule (v7): the Vieille-Ville / Gare extension was removed at the player's request. The exports stay (empty
// or reduced to the classic A/B pair) so the world / bots / game modules keep one code path.
export const GRAND_CARVES = [];

// Enterable rooms: covered floor + thin walls on the listed sides. side: N (z = z0), S (z = z1), W (x = x0), E (x = x1).
// open: [centre, kind] with kind 'door' (1.6 m), 'win' (1.8 m), 'gate' (3.2 m). ch: covered char (c 0, e +1.5, C +3, H hall 0).
export const ROOMS = ALT ? (ALT.ROOMS || []) : [];
export const HALL_CEIL = 7; // clear height of the station hall ('H')
const OPEN_W = { door: 1.6, win: 1.8, gate: 3.2 };
export const ROOM_WALLS = [];
for (const r of ROOMS) {
  for (const [side, list] of Object.entries(r.sides)) {
    const alongX = side === 'N' || side === 'S';
    const p = side === 'N' ? r.z0 : side === 'S' ? r.z1 : side === 'W' ? r.x0 : r.x1;
    const a = alongX ? r.x0 : r.z0, b = alongX ? r.x1 : r.z1;
    ROOM_WALLS.push({ m: r.m, ax: alongX ? 'x' : 'z', p, a, b, y: r.y, ceil: r.ch === 'H' ? HALL_CEIL : undefined,
      open: list.map(([t, k]) => [t - OPEN_W[k] / 2, t + OPEN_W[k] / 2, k]) });
  }
}

// The four bomb sites. Each round activates some of them (see OBJECTIVES); both teams are told which.
export const ALL_SITES = ALT ? ALT.SITES.map(s => ({ ...s })) : [
  { name: 'A', x: -56, z: -12, radius: 7, zone: "Place de l'Église" },
  { name: 'B', x: 60, z: -6, radius: 7, zone: 'Chantier naval' },
];

// Spawn blocks: two staggered rows of 10 points (x0 + 2k, z) / (x0 + 1 + 2k, z2). yaw 0 looks -z.
const rows = (x0, z, z2, yaw) => [z, z2].flatMap((zz, r) => Array.from({ length: 10 }, (_, k) => ({ x: x0 + 2 * k + r, z: zz, yaw })));
// ATK insertions (landing points on the coast) and DEF posts (where each site's defenders start).
export const INSERTIONS = { port: null };   // layout.SPAWNS.ATK (quay in front of the landing ship)
export const POSTS = { A: null, B: null };  // layout.SPAWNS.DEF (citadel yard)
export const OBJECTIVES = { 2: [{ sites: ['A', 'B'], insertion: ['port'] }] };
// Region (x range) that matters for each site: shadows are fitted to it.
export const REGION = ALT ? { A: [ALT.BOUNDS.minX, ALT.BOUNDS.maxX], B: [ALT.BOUNDS.minX, ALT.BOUNDS.maxX] } : { A: [-80, 10], B: [10, 80] };

export const GRAND_LABELS = [];

// CTF and chokes are unchanged (the Citadelle). Extra chokes for the defenders' roamers on the wings:
export const GRAND_CHOKES = [];
