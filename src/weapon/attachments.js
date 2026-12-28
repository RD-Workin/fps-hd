// Attachments of the primary weapon of a class (docs/decisions/attachments.md): what exists, what fits which weapon and what it
// changes. No three.js here: also read by the menu. The models are in attachparts.js.
export const SLOTS = [['muzzle', 'Bouche'], ['optic', 'Viseur'], ['grip', 'Poignée'], ['mag', 'Chargeur']];
export const ATTACH = {
  silencer: { slot: 'muzzle', name: 'Silencieux', text: 'Vos tirs ne vous signalent plus : pas de flamme, et les adversaires ne les entendent qu\'à moins de 10 m. Dégâts réduits au-delà de 15 m, jusqu\'à 20 % en moins.' },
  reddot: { slot: 'optic', name: 'Point rouge', text: 'Un tube court et robuste avec un point net sur la cible. Vous visez un peu plus vite.' },
  reflex: { slot: 'optic', name: 'Point rouge ouvert', text: 'Une petite vitre au cadre fin, presque rien ne cache la vue. Vous visez un peu plus vite.' },
  cobra: { slot: 'optic', name: 'Mire à chevron', text: 'Une vitre abritée sous un long capot, avec un chevron rouge. Vous visez un peu plus vite.' },
  holo: { slot: 'optic', name: 'Holographique', text: 'Une grande fenêtre avec un cercle et un point, et un léger grossissement.' },
  holo2: { slot: 'optic', name: 'Holographique compact', text: 'Une coque arrondie couleur sable, un cercle ouvert et un point, et un léger grossissement.' },
  scope2: { slot: 'optic', name: 'Lunette ×2', text: 'Grossit deux fois : un bon milieu entre le point rouge et les grandes lunettes. Vous visez un peu moins vite.' },
  scope3: { slot: 'optic', name: 'Lunette ×3', text: 'Grossit trois fois pour tirer de loin, avec un chevron rouge. Vous visez moins vite.' },
  scope4: { slot: 'optic', name: 'Lunette ×4', text: 'Grossit quatre fois, avec une croix fine et des repères. La plus précise de loin, et la plus lente à lever.' },
  grip: { slot: 'grip', name: 'Poignée verticale', text: 'Le recul baisse d\'un quart. L\'arme est un peu plus lente à sortir.' },
  bigmag: { slot: 'mag', name: 'Grand chargeur', text: 'Environ 50 % de coups en plus dans l\'arme. Recharger prend 15 % de temps en plus.' },
};
// weapons not listed here take none (pistols, knife)
const FULL = ['silencer', 'reddot', 'reflex', 'cobra', 'holo', 'holo2', 'scope2', 'scope3', 'scope4', 'grip', 'bigmag'], SNIPER = ['silencer', 'bigmag']; // they have their own scope
export const FITS = {
  rifle: FULL, kr7: FULL, c2: FULL, frelon: FULL, brisant: FULL, enclume: FULL,
  faucon: FULL, mistral: FULL, guepard: FULL, trident: FULL, murene: FULL, tonnerre: FULL, rempart: FULL,
  vega: FULL.filter(k => k !== 'grip'), rafale: FULL.filter(k => k !== 'grip'), vipere: FULL.filter(k => k !== 'grip'), // they already have a foregrip
  sr3: SNIPER, sniper: SNIPER, orage: SNIPER, colosse: SNIPER,
};
export const BIG = { rifle: 45, kr7: 45, c2: 50, frelon: 45, vega: 40, brisant: 12, enclume: 150, sr3: 15, sniper: 8,
  faucon: 45, mistral: 30, guepard: 45, rafale: 75, vipere: 60, trident: 45, murene: 54, tonnerre: 12, rempart: 110, orage: 30, colosse: 8 };
// optics: ads = speed of the aim (default 16), zoom (scope: from the 75 degree view, otherwise from the weapon's own aim), sens while aiming
const DOT = { ads: 20 }, HOLO = { zoom: 1.2 };
const SIGHT = { reddot: DOT, reflex: DOT, cobra: DOT, holo: HOLO, holo2: HOLO, scope2: { scope: true, zoom: 2, ads: 13, sens: 0.55 }, scope3: { scope: true, zoom: 3, ads: 11, sens: 0.42 }, scope4: { scope: true, zoom: 4, ads: 9.5, sens: 0.33 } };
export const QUIET = { hear: 10, from: 15, to: 45, loss: 0.2 }; // m heard by the bots; damage lost between `from` and `to` m

export const optionsFor = (id, slot) => (FITS[id] || []).filter(k => ATTACH[k].slot === slot);
export const NONE = Object.freeze({ muzzle: null, optic: null, grip: null, mag: null });
// what is saved in a class: any known attachment of the right slot (kept even if the weapon of the moment cannot take it)
export const cleanAttach = a => Object.fromEntries(SLOTS.map(([s]) => [s, ATTACH[a?.[s]]?.slot === s ? a[s] : null]));
// what the weapon really carries
export const fitAttach = (id, a) => Object.fromEntries(SLOTS.map(([s]) => [s, a?.[s] && FITS[id]?.includes(a[s]) ? a[s] : null]));
export const namesOf = (id, a) => Object.values(fitAttach(id, a)).filter(Boolean).map(k => ATTACH[k].name);

const zoom = (fov, k) => Math.atan(Math.tan(fov * Math.PI / 360) / k) * 360 / Math.PI;
// weapon definition with its attachments: a new object, or the definition itself when there are none
export function withAttach(def, att) {
  const a = fitAttach(def.id, att);
  if (!Object.values(a).some(Boolean)) return def;
  const d = { ...def, att: a, feel: { ...def.feel } };
  if (a.muzzle) d.quiet = true;
  const O = SIGHT[a.optic];
  if (O?.zoom) d.adsFov = O.scope ? zoom(75, O.zoom) : zoom(def.adsFov, O.zoom);
  if (O?.ads) d.feel.ads = O.ads;
  if (O?.sens) d.adsSens = O.sens;
  if (a.grip) { d.recoilK = 0.75; d.feel.draw = (def.feel?.draw ?? 0.55) * 1.2; }
  if (a.mag) {
    d.magSize = BIG[def.id]; d.reloadTac = def.reloadTac * 1.15; d.reloadEmpty = def.reloadEmpty * 1.15;
    if (def.shell) d.shell = { ...def.shell, per: def.shell.per * 1.15 };
  }
  return d;
}
// share of the damage kept by a silenced shot at `dist` m
export const quietDamage = dist => 1 - QUIET.loss * Math.min(1, Math.max(0, (dist - QUIET.from) / (QUIET.to - QUIET.from)));

// 24x24, currentColor; optics: pictures
const svg = b => `<svg class="nv-aico" viewBox="0 0 24 24" aria-hidden="true">${b}</svg>`;
export const ATTACH_ICONS = {
  silencer: svg('<rect x="1" y="8" width="17" height="8" rx="1.5" fill="currentColor"/><path d="M18 10.5h5v3h-5z" fill="currentColor"/><path d="M5 8v8M9 8v8M13 8v8" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>'),
  ...Object.fromEntries(Object.keys(SIGHT).map(k => [k, `<img class="nv-aico pic" alt="" src="${import.meta.env?.BASE_URL ?? './'}assets/ui/optics/${k}.webp">`])), // renders of the models (scripts/gfx/optics/icons.cjs)
  grip: svg('<path d="M4 3h16v5H4z" fill="currentColor"/><path d="M9 8h6l1 12.5a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 20.5z" fill="currentColor"/><path d="M9 12h6M9 15h6M9 18h6" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>'),
  bigmag: svg('<path d="M8 1h9c0 8-1 15-5 22l-8-3C7 14 8 8 8 1z" fill="currentColor"/><path d="M8 6h9M7.5 10.5h9M6.5 15h8.5" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>'),
};
