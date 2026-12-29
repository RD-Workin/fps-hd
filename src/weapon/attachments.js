// Attachments of the two weapons of a class (docs/decisions/attachments.md): what exists, what fits which weapon and what it
// changes. No three.js here: also read by the menu. The models are in attachparts.js.
export const SLOTS = [['muzzle', 'Bouche'], ['optic', 'Viseur'], ['grip', 'Poignée'], ['side', 'Laser'], ['mag', 'Chargeur']];
export const ATTACH = {
  silencer: { slot: 'muzzle', name: 'Silencieux', text: 'Vos tirs ne vous signalent plus : pas de flamme, et les adversaires ne les entendent qu\'à moins de 10 m. Dégâts réduits au-delà de 15 m, jusqu\'à 20 % en moins.' },
  comp: { slot: 'muzzle', name: 'Compensateur', text: 'Des fentes sur le dessus poussent le canon vers le bas : l\'arme monte 30 % de moins en tirant.' },
  brake: { slot: 'muzzle', name: 'Frein de bouche', text: 'Deux grandes chambres chassent les gaz sur les côtés : l\'arme part moitié moins à gauche et à droite, et monte un peu moins.' },
  hider: { slot: 'muzzle', name: 'Cache-flamme', text: 'Plus de flamme devant vos yeux, et vos tirs ne vous éclairent plus la nuit. Ils s\'entendent toujours. L\'arme monte 10 % de moins.' },
  barrel: { slot: 'muzzle', name: 'Canon long', text: 'Vos balles gardent leur force bien plus loin : un tir à 40 m fait les dégâts d\'un tir à 26 m. Vous visez un peu moins vite.' },
  reddot: { slot: 'optic', name: 'Point rouge', text: 'Un tube court et robuste avec un point net sur la cible. Vous visez un peu plus vite.' },
  reflex: { slot: 'optic', name: 'Point rouge ouvert', text: 'Une petite vitre au cadre fin, presque rien ne cache la vue. Vous visez un peu plus vite.' },
  cobra: { slot: 'optic', name: 'Mire à chevron', text: 'Une vitre abritée sous un long capot, avec un chevron rouge. Vous visez un peu plus vite.' },
  holo: { slot: 'optic', name: 'Holographique', text: 'Une grande fenêtre avec un cercle et un point, et un léger grossissement.' },
  holo2: { slot: 'optic', name: 'Holographique compact', text: 'Une coque arrondie couleur sable, un cercle ouvert et un point, et un léger grossissement.' },
  scope2: { slot: 'optic', name: 'Lunette ×2', text: 'Grossit deux fois : un bon milieu entre le point rouge et les grandes lunettes. Vous visez un peu moins vite.' },
  scope3: { slot: 'optic', name: 'Lunette ×3', text: 'Grossit trois fois pour tirer de loin, avec un chevron rouge. Vous visez moins vite.' },
  scope4: { slot: 'optic', name: 'Lunette ×4', text: 'Grossit quatre fois, avec une croix fine et des repères. La plus précise de loin, et la plus lente à lever.' },
  grip: { slot: 'grip', name: 'Poignée verticale', text: 'Le recul baisse d\'un quart. L\'arme est un peu plus lente à sortir.' },
  angled: { slot: 'grip', name: 'Poignée inclinée', text: 'La main pousse l\'arme droit vers l\'œil : vous visez 30 % plus vite.' },
  stop: { slot: 'grip', name: 'Butée de main', text: 'Une prise courte et légère : l\'arme sort 35 % plus vite et tire plus tôt après un sprint.' },
  bipod: { slot: 'grip', name: 'Bipied', text: 'Ses pieds s\'ouvrent quand vous êtes accroupi : le recul baisse de 60 %. Debout, il n\'aide pas, et l\'arme est un peu plus lente à sortir.' },
  laser: { slot: 'side', name: 'Boîtier laser', text: 'Un point rouge montre où part la balle quand vous ne visez pas, et vos tirs à la hanche sont 35 % plus groupés.' },
  laser2: { slot: 'side', name: 'Laser compact', text: 'Un point rouge montre où part la balle, et courir ou sauter disperse moitié moins vos tirs à la hanche.' },
  micro: { slot: 'side', name: 'Laser de pistolet', text: 'Un point rouge montre où part la balle quand vous ne visez pas, et vos tirs à la hanche sont 35 % plus groupés.' },
  bigmag: { slot: 'mag', name: 'Grand chargeur', text: 'Environ 50 % de coups en plus dans l\'arme. Recharger prend 15 % de temps en plus.' },
  fastmag: { slot: 'mag', name: 'Chargeur à boucle', text: 'Une boucle sous le chargeur pour l\'arracher d\'un doigt : recharger prend 20 % de temps en moins.' },
  twinmag: { slot: 'mag', name: 'Chargeurs jumelés', text: 'Deux chargeurs fixés l\'un à l\'autre : un rechargement sur deux prend deux fois moins de temps.' },
  shells: { slot: 'mag', name: 'Porte-cartouches', text: 'Cinq cartouches sur le flanc de l\'arme, tout près de la main : recharger prend 25 % de temps en moins.' },
};
// weapons not listed here take none (knives). A weapon lists what it cannot take: vega, rafale, vipere have a foregrip already,
// frelon, rafale, vipere and the drums hold a magazine that cannot be paired, enclume, rempart, orage and colosse have their own bipod, the magazine of m50 has no room for a loop
const FULL = Object.keys(ATTACH).filter(k => !['micro', 'shells'].includes(k)), but = (...no) => FULL.filter(k => !no.includes(k));
const SNIPER = ['silencer', 'brake', 'bipod', 'bigmag', 'fastmag'], PISTOL = ['silencer', 'comp', 'micro', 'bigmag', 'fastmag']; // snipers have their own scope
const GRIPS = ['grip', 'angled', 'stop', 'bipod'];
export const FITS = {
  rifle: FULL, kr7: FULL, c2: FULL, faucon: FULL, mistral: FULL, trident: FULL, guepard: but('bipod'), murene: but('bipod'), frelon: but('bipod', 'twinmag'),
  vega: but(...GRIPS), rafale: but(...GRIPS, 'fastmag', 'twinmag'), vipere: but(...GRIPS, 'twinmag'),
  brisant: [...but('bipod', 'fastmag', 'twinmag'), 'shells'], tonnerre: but('bipod', 'twinmag'), enclume: but('bipod', 'twinmag'), rempart: but('bipod', 'twinmag'),
  sr3: SNIPER, sniper: SNIPER, orage: SNIPER.filter(k => k !== 'bipod'), colosse: SNIPER.filter(k => k !== 'bipod'), p9: PISTOL, g45: PISTOL, m50: PISTOL.filter(k => k !== 'fastmag'), lynx: PISTOL, guepe: PISTOL,
};
export const BIG = { rifle: 45, kr7: 45, c2: 50, frelon: 45, vega: 40, brisant: 12, enclume: 150, sr3: 15, sniper: 8,
  faucon: 45, mistral: 30, guepard: 45, rafale: 75, vipere: 60, trident: 45, murene: 54, tonnerre: 12, rempart: 110, orage: 30, colosse: 8,
  p9: 30, g45: 18, m50: 10, lynx: 30, guepe: 30 };
// optics: ads = speed of the aim (default 16), zoom (scope: from the 75 degree view, otherwise from the weapon's own aim), sens while aiming
const DOT = { ads: 20 }, HOLO = { zoom: 1.2 };
const SIGHT = { reddot: DOT, reflex: DOT, cobra: DOT, holo: HOLO, holo2: HOLO, scope2: { scope: true, zoom: 2, ads: 13, sens: 0.55 }, scope3: { scope: true, zoom: 3, ads: 11, sens: 0.42 }, scope4: { scope: true, zoom: 4, ads: 9.5, sens: 0.33 } };
export const QUIET = { hear: 10, from: 15, to: 45, loss: 0.2 }; // m heard by the bots; damage lost between `from` and `to` m

export const optionsFor = (id, slot) => (FITS[id] || []).filter(k => ATTACH[k].slot === slot);
export const NONE = Object.freeze(Object.fromEntries(SLOTS.map(([s]) => [s, null])));
// what is saved in a class: any known attachment of the right slot (kept even if the weapon of the moment cannot take it)
export const cleanAttach = a => Object.fromEntries(SLOTS.map(([s]) => [s, ATTACH[a?.[s]]?.slot === s ? a[s] : null]));
// what the weapon really carries
export const fitAttach = (id, a) => Object.fromEntries(SLOTS.map(([s]) => [s, a?.[s] && FITS[id]?.includes(a[s]) ? a[s] : null]));
export const namesOf = (id, a) => Object.values(fitAttach(id, a)).filter(Boolean).map(k => ATTACH[k].name);

// what the others notice of a shot (also the replay of the last action)
export const silent = a => a?.muzzle === 'silencer', noFlash = a => silent(a) || a?.muzzle === 'hider';
const zoom = (fov, k) => Math.atan(Math.tan(fov * Math.PI / 360) / k) * 360 / Math.PI;
// weapon definition with its attachments: a new object, or the definition itself when there are none
export function withAttach(def, att) {
  const a = fitAttach(def.id, att);
  if (!Object.values(a).some(Boolean)) return def;
  const d = { ...def, att: a, feel: { ...def.feel } };
  const on = k => Object.values(a).includes(k), slow = k => { d.reloadTac = def.reloadTac * k; d.reloadEmpty = def.reloadEmpty * k; if (def.shell) d.shell = { ...def.shell, per: def.shell.per * k }; };
  // recoil: up and sideways, share kept; crouch: share kept once crouched
  d.kick = { up: on('comp') ? 0.7 : on('brake') ? 0.85 : on('hider') ? 0.9 : 1, side: on('brake') ? 0.5 : 1, crouch: on('bipod') ? 0.4 : 1 };
  if (on('grip')) { d.kick.up *= 0.75; d.kick.side *= 0.75; }
  d.quiet = on('silencer'); d.noFlash = noFlash(a); if (on('barrel')) d.reach = 0.65; // the damage of a shot from closer
  const O = SIGHT[a.optic];
  if (O?.zoom) d.adsFov = O.scope ? zoom(75, O.zoom) : zoom(def.adsFov, O.zoom);
  if (O?.sens) d.adsSens = O.sens;
  d.feel.ads = (O?.ads || def.feel?.ads || (def.scope ? 12 : 16)) * (on('angled') ? 1.3 : 1) * (on('barrel') ? 0.88 : 1);
  d.feel.draw = (def.feel?.draw ?? 0.55) * (on('grip') || on('bipod') ? 1.2 : on('stop') ? 0.65 : 1);
  if (on('stop')) d.nimble = 1.6; // back from a sprint
  if (on('laser') || on('micro')) d.hip = { all: 0.65, move: 1 }; else if (on('laser2')) d.hip = { all: 1, move: 0.5 }; // spread kept from the hip
  if (on('bigmag')) { d.magSize = BIG[def.id]; slow(1.15); } else if (on('fastmag')) slow(0.8); else if (on('shells')) slow(0.75); else if (on('twinmag')) d.twin = 0.5; // every other reload
  return d;
}
// share of the damage kept by a silenced shot at `dist` m
export const quietDamage = dist => 1 - QUIET.loss * Math.min(1, Math.max(0, (dist - QUIET.from) / (QUIET.to - QUIET.from)));

// 24x24, currentColor for the magazines, which look like those of the weapon; the others: pictures of the models (scripts/gfx/optics/icons.cjs)
const svg = b => `<svg class="nv-aico" viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`, MAG = '<path d="M8 1h9c0 8-1 15-5 22l-8-3C7 14 8 8 8 1z" fill="currentColor"/><path d="M8 6h9M7.5 10.5h9M6.5 15h8.5" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>', PICTURE = { shells: 'saddle' };
export const ATTACH_ICONS = {
  ...Object.fromEntries(Object.keys(ATTACH).map(k => [k, `<img class="nv-aico pic" alt="" src="${import.meta.env?.BASE_URL ?? './'}assets/ui/optics/${PICTURE[k] || k}.webp">`])),
  bigmag: svg(MAG),
  fastmag: svg('<path d="M8 1h9c0 6-.6 10-2.6 14.500l-8.200-3C7.600 9 8 6 8 1z" fill="currentColor"/><path d="M8 5h9M7.500 9h8.800" stroke="rgba(0,0,0,.45)" stroke-width="1.200"/><path d="M6.300 13.600l-2.300 5.600 6.600 3.200 3.200-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'),
  twinmag: svg('<path d="M5.500 1H11c0 7-.8 12-3.400 18L1.600 17C4.400 11 5.500 7 5.500 1z" fill="currentColor"/><path d="M14.500 5H20c0 7-.8 12-3.400 18l-6-2c2.800-6 3.900-10 3.900-16z" fill="currentColor"/><path d="M4 11.500l15 2.200-.7 3.200-15.400-2.600z" fill="currentColor" stroke="rgba(0,0,0,.55)" stroke-width="1"/>'),
};
