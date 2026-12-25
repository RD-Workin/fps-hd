// « Centre-ville »: the plan of maps/polaire.js (same banks, bridges, covers and bots) dressed as a modern city centre at
// sunset: the gap is an expressway in a trench. Look: maps/villelook.js.
import { POLAR } from './polaire.js';

const NAMES = [[/^Crevasse$/, 'Voie rapide'], [/^Belvédère/, 'Terrasse'], [/^Halle/, 'Galerie'], [/^Voie /, 'Avenue '], [/^Quai/, 'Parvis']];
const name = t => NAMES.reduce((s, [a, b]) => s.replace(a, b), t);
// what each cover becomes; the ones of the expressway are vehicles of their real size
const KINDS = { stack: 'hedge', snowmobile: 'bench', generator: 'kiosk', container: 'tree', snowcat: 'tree', tank: 'kiosk', sledge: 'barrier', cases: 'bench', rack: 'kiosk' };
const ROAD = [[-5.4, -3.5, -19.6, -15.2, 1.45, 0, 'car'], [-2.2, -0.2, 16.6, 21.6, 2.5, 0, 'van'], [2.8, 4.7, 5.8, 10.2, 1.45, 0, 'car'], [-1.4, 1.4, 31, 34, 2.6, 0, 'pier']];
const COVERS = [...POLAR.COVERS.filter(c => c[5] > 0).map(([a, b, c, d, h, y, k]) => [a, b, c, d, h, y, k === 'drums' ? (h > 2 ? 'tree' : 'barrier') : KINDS[k] || 'bench']), ...ROAD, ...ROAD.map(([a, b, p, q, h, y, k]) => [-b, -a, -q, -p, h, y, k])];

export const CITY = { ...POLAR, COVERS,
  LIGHT: { elev: 21, az: 206, fog: 0xe0a283, haze: 0.0046, sun: 0xffae6b, sunPower: 6.4, sky: 0xc9b8c0, ground: 0xb08a72, groundPower: 1.5, bounce: 0xd6b0b8 }, // the sun goes down along the expressway; rosy shade
  NIGHT: { hemi: 0.5, hemiSky: 0x8f86b8, hemiGround: 0x8a6444, env: 0.12 }, // a city is never quite dark
  LABELS: POLAR.LABELS.map(([t, x, z]) => [name(t), x, z]),
  DOMINATION: POLAR.DOMINATION.map(d => ({ ...d, zone: name(d.zone) })), SITES: POLAR.SITES.map(s => ({ ...s, zone: name(s.zone) })),
};
