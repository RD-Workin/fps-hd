// Competitive-mode arsenal ("Compétitif"): every weapon the shop sells, with its price, kill reward and handling.
// Prices, rewards, damage, armour penetration, fire rates, magazines, reload times, range modifiers and movement speeds follow
// the usual tactical-shooter economy balance (see docs/decisions/competitive.md); names and models are this game's own.
// Fields used by weapon/index.js on top of the legacy NV-4 / SR-8 ones:
//   cat 'pistol'|'smg'|'heavy'|'rifle'|'sniper', slot 'primary'|'secondary', side 'ATK'|'DEF'|undefined (both),
//   price $, reward $ per kill, pen = armour ratio (share of the damage that goes through a vest), rangeMod (damage x per 12.7 m),
//   speed (move speed, 225 = rifle baseline), spread {base, move, air, bloom, maxBloom, recover, ads}, recoil {pitch, yaw, climb},
//   pellets + pelletCone (shotgun), pump (s, pump-action cycle), shell {start, per, end} (shell-by-shell reload), bolt (s), scope,
//   scopeFov, model (models/index.js), adsZ (ADS depth; ADS height comes from the model's sightY), chargeHand / chargePull,
//   (left hand offset to the charging handle / slide during a reload), chargeTravel, lockBack (slide stays back when empty),
//   adsEyeGrip (HD models: eye distance behind the grip when aiming; default 0.13, pistols 0.3; sight line from hdskin.js VM_FIT)
//   sound {name, rate, gain}, bot {accuracy, rangeK, burst, interval, ...} (bots/bot.js).
export const ARSENAL = {
  // ---------------------------------------------------------------- pistols
  p9: {
    id: 'p9', name: 'P9 Vesna', label: 'PISTOLET', blurb: '9 mm · 20 coups', cat: 'pistol', slot: 'secondary', side: 'ATK',
    price: 200, reward: 300, magSize: 20, reserve: 120, maxReserve: 120, loot: 20, interval: 0.15, auto: false,
    dmg: 30, headMult: 4, pen: 0.47, rangeMod: 0.85, speed: 240, reloadTac: 2.2, reloadEmpty: 2.3,
    spread: { base: 0.006, move: 0.032, air: 0.09, bloom: 0.011, maxBloom: 0.05, recover: 0.12, ads: 0.5 }, recoil: { pitch: 0.022, yaw: 0.006 },
    model: 'p9', base: [0.095, -0.055, -0.4], brot: [0.04, 0.09, 0.03], adsZ: -0.4, adsFov: 64,
    magHand: [0.035, -0.06, -0.05], palm: [-0.035, -0.11, 0.1], chargeHand: [0.035, 0.095, 0.0], chargePull: 0.03, chargeTravel: 0.028, lockBack: true,
    sound: { name: 'rifle', rate: 1.32, gain: 0.75 }, bot: { accuracy: 0.48, rangeK: 30, burst: [1, 3], interval: 0.24 },
  },
  g45: {
    id: 'g45', name: 'G45 Garde', label: 'PISTOLET', blurb: '.45 · 12 coups', cat: 'pistol', slot: 'secondary', side: 'DEF',
    price: 200, reward: 300, magSize: 12, reserve: 72, maxReserve: 72, loot: 12, interval: 0.17, auto: false,
    dmg: 35, headMult: 4, pen: 0.505, rangeMod: 0.91, speed: 240, reloadTac: 2.2, reloadEmpty: 2.3,
    spread: { base: 0.005, move: 0.03, air: 0.09, bloom: 0.012, maxBloom: 0.05, recover: 0.12, ads: 0.55 }, recoil: { pitch: 0.025, yaw: 0.006 },
    model: 'g45', base: [0.095, -0.055, -0.4], brot: [0.04, 0.09, 0.03], adsZ: -0.4, adsFov: 64,
    magHand: [0.035, -0.06, -0.05], palm: [-0.035, -0.11, 0.1], chargeHand: [0.035, 0.095, 0.0], chargePull: 0.03, chargeTravel: 0.03, lockBack: true,
    sound: { name: 'rifle', rate: 1.24, gain: 0.8 }, bot: { accuracy: 0.5, rangeK: 32, burst: [1, 3], interval: 0.26 },
  },
  m50: {
    id: 'm50', name: 'M50 Magnum', label: 'PISTOLET LOURD', blurb: '.50 · 7 coups', cat: 'pistol', slot: 'secondary',
    price: 700, reward: 300, magSize: 7, reserve: 35, maxReserve: 35, loot: 7, interval: 0.225, auto: false,
    dmg: 53, headMult: 4, pen: 0.932, rangeMod: 0.81, speed: 230, reloadTac: 2.2, reloadEmpty: 2.4,
    spread: { base: 0.006, move: 0.045, air: 0.12, bloom: 0.03, maxBloom: 0.07, recover: 0.09, ads: 0.55 }, recoil: { pitch: 0.06, yaw: 0.012 },
    model: 'm50', base: [0.095, -0.06, -0.41], brot: [0.04, 0.09, 0.03], adsZ: -0.43, adsFov: 62,
    magHand: [0.035, -0.07, -0.05], palm: [-0.035, -0.11, 0.1], chargeHand: [0.035, 0.1, 0.0], chargePull: 0.035, chargeTravel: 0.035, lockBack: true,
    sound: { name: 'sniper', rate: 1.35, gain: 0.85 }, bot: { accuracy: 0.52, rangeK: 40, burst: [1, 2], interval: 0.45 },
  },
  // ---------------------------------------------------------------- SMGs
  frelon: {
    id: 'frelon', name: 'Frelon', label: 'PISTOLET-MITRAILLEUR', blurb: '9 mm · 30 coups · 800 cps/min', cat: 'smg', slot: 'primary',
    price: 1050, reward: 600, magSize: 30, reserve: 100, maxReserve: 100, loot: 30, interval: 0.075, auto: true,
    dmg: 29, headMult: 4, pen: 0.575, rangeMod: 0.8, speed: 240, reloadTac: 2.6, reloadEmpty: 2.8,
    spread: { base: 0.009, move: 0.016, air: 0.06, bloom: 0.006, maxBloom: 0.05, recover: 0.09, ads: 0.4 }, recoil: { pitch: 0.008, yaw: 0.006, climb: 0.002 },
    model: 'frelon', base: [0.14, -0.12, -0.38], brot: [0, 0.04, 0], adsZ: -0.24, adsFov: 62, adsEyeGrip: 0.22,
    magHand: [0, -0.14, 0.28], palm: [0, -0.059, -0.15], chargeHand: [0, 0.1, 0.03], chargePull: 0.07, chargeTravel: 0.05,
    sound: { name: 'rifle', rate: 1.22, gain: 0.75 }, bot: { accuracy: 0.5, rangeK: 34, burst: [4, 8], interval: 0.075 },
  },
  vega: {
    id: 'vega', name: 'Vega .45', label: 'PISTOLET-MITRAILLEUR', blurb: '.45 · 25 coups', cat: 'smg', slot: 'primary',
    price: 1200, reward: 600, magSize: 25, reserve: 100, maxReserve: 100, loot: 25, interval: 0.09, auto: true,
    dmg: 35, headMult: 4, pen: 0.65, rangeMod: 0.75, speed: 230, reloadTac: 3.2, reloadEmpty: 3.5,
    spread: { base: 0.007, move: 0.016, air: 0.06, bloom: 0.006, maxBloom: 0.045, recover: 0.09, ads: 0.55 }, recoil: { pitch: 0.009, yaw: 0.005, climb: 0.002 },
    model: 'vega', base: [0.155, -0.15, -0.44], brot: [0, 0.04, 0], adsZ: -0.16, adsFov: 58, adsEyeGrip: 0.24,
    magHand: [0, -0.155, 0.155], palm: [0, -0.045, -0.2], chargeHand: [-0.04, 0.06, -0.05], chargePull: 0.06, chargeTravel: 0.06,
    sound: { name: 'rifle', rate: 1.12, gain: 0.8 }, bot: { accuracy: 0.52, rangeK: 38, burst: [3, 7], interval: 0.09 },
  },
  // ---------------------------------------------------------------- heavy
  brisant: {
    id: 'brisant', name: 'Brisant', label: 'FUSIL À POMPE', blurb: 'Calibre 12 · 8 cartouches', cat: 'heavy', slot: 'primary',
    price: 1050, reward: 900, magSize: 8, reserve: 32, maxReserve: 32, loot: 8, interval: 0.88, auto: false,
    dmg: 26, pellets: 9, pelletCone: 0.042, headMult: 4, pen: 0.5, rangeMod: 0.7, speed: 220,
    pump: 0.55, shell: { start: 0.42, per: 0.5, end: 0.35 }, reloadTac: 4, reloadEmpty: 4,
    spread: { base: 0.012, move: 0.02, air: 0.06, bloom: 0, maxBloom: 0, recover: 0.1, ads: 0.3 }, recoil: { pitch: 0.075, yaw: 0.014 },
    model: 'brisant', base: [0.15, -0.12, -0.38], brot: [0, 0.04, 0], adsZ: -0.22, adsFov: 62, adsEyeGrip: 0.26,
    magHand: [0, 0, 0], palm: [0, -0.033, -0.33],
    sound: { name: 'sniper', rate: 0.82, gain: 1 }, bot: { accuracy: 0.85, shotgun: true, burst: [1, 1], interval: 0.95 },
  },
  enclume: {
    id: 'enclume', name: 'Enclume', label: 'MITRAILLEUSE', blurb: '5.56 · tambour de 100', cat: 'heavy', slot: 'primary',
    price: 5200, reward: 300, magSize: 100, reserve: 200, maxReserve: 200, loot: 50, interval: 0.08, auto: true,
    dmg: 32, headMult: 4, pen: 0.8, rangeMod: 0.97, speed: 195, reloadTac: 5.7, reloadEmpty: 5.7,
    spread: { base: 0.012, move: 0.05, air: 0.08, bloom: 0.004, maxBloom: 0.05, recover: 0.06, ads: 0.5 }, recoil: { pitch: 0.012, yaw: 0.008, climb: 0.003 },
    model: 'enclume', base: [0.15, -0.14, -0.36], brot: [0, 0.04, 0], adsZ: -0.17, adsFov: 58,
    magHand: [-0.004, -0.063, 0.21], palm: [0, -0.067, -0.28], chargeHand: [0.045, 0.055, 0.1], chargePull: 0.09, chargeTravel: 0.06,
    sound: { name: 'rifle', rate: 0.9, gain: 1.05 }, bot: { accuracy: 0.47, rangeK: 50, burst: [6, 12], interval: 0.08 },
  },
  // ---------------------------------------------------------------- rifles
  c2: {
    id: 'c2', name: 'C-2', label: 'CARABINE', blurb: '5.56 · 35 coups · viseur point rouge', cat: 'rifle', slot: 'primary',
    price: 2000, reward: 300, magSize: 35, reserve: 90, maxReserve: 90, loot: 35, interval: 0.09, auto: true,
    dmg: 30, headMult: 4, pen: 0.775, rangeMod: 0.98, speed: 215, reloadTac: 3.0, reloadEmpty: 3.0,
    spread: { base: 0.005, move: 0.024, air: 0.05, bloom: 0.006, maxBloom: 0.05, recover: 0.08, ads: 0.6 }, recoil: { pitch: 0.012, yaw: 0.006 },
    model: 'c2', base: [0.15, -0.13, -0.36], brot: [0, 0.04, 0], adsZ: -0.2, adsFov: 56,
    magHand: [0, -0.165, 0.22], palm: [0, -0.045, -0.3], chargeHand: [0.04, 0.06, 0.24], chargePull: 0.07, chargeTravel: 0.07,
    sound: { name: 'rifle', rate: 1.04, gain: 0.95 }, bot: { accuracy: 0.52, rangeK: 50 },
  },
  kr7: {
    id: 'kr7', name: 'KR-7', label: "FUSIL D'ASSAUT", blurb: '7.62 · 30 coups · tête en 1 balle', cat: 'rifle', slot: 'primary', side: 'ATK',
    price: 2700, reward: 300, magSize: 30, reserve: 90, maxReserve: 90, loot: 30, interval: 0.1, auto: true,
    dmg: 36, headMult: 4, pen: 0.775, rangeMod: 0.98, speed: 215, reloadTac: 2.45, reloadEmpty: 2.8,
    spread: { base: 0.005, move: 0.028, air: 0.05, bloom: 0.008, maxBloom: 0.055, recover: 0.08, ads: 0.6 }, recoil: { pitch: 0.015, yaw: 0.008, climb: 0.002 },
    model: 'kr7', base: [0.15, -0.13, -0.36], brot: [0, 0.04, 0], adsZ: -0.3, adsFov: 56,
    magHand: [0, -0.137, 0.19], palm: [0, -0.053, -0.29], chargeHand: [0.05, 0.066, 0.278], chargePull: 0.08, chargeTravel: 0.08,
    sound: { name: 'rifle', rate: 0.9, gain: 1.1 }, bot: { accuracy: 0.55, rangeK: 55 },
  },
  // NV-4 and SR-8 keep their own handling (weapon/index.js WEAPONS); only the shop data lives here
  rifle: { id: 'rifle', cat: 'rifle', slot: 'primary', side: 'DEF', price: 3100, reward: 300, pen: 0.7, speed: 225, bot: { accuracy: 0.55, rangeK: 55 } },
  sr3: {
    id: 'sr3', name: 'SR-3 Éclair', label: 'FUSIL DE PRÉCISION LÉGER', blurb: 'Verrou · 10 coups · mobile', cat: 'sniper', slot: 'primary',
    price: 1700, reward: 300, magSize: 10, reserve: 90, maxReserve: 90, loot: 10, interval: 1.0, auto: false,
    dmg: 88, headMult: 4, pen: 0.85, rangeMod: 0.98, speed: 230, reloadTac: 3.0, reloadEmpty: 3.6, bolt: 0.7, scope: true, scopeFov: 22,
    spread: { base: 0.04, move: 0.03, air: 0.05, scoped: 0.0008, scopedMove: 0.012, scopedAir: 0.03 }, recoil: { pitch: 0.04, yaw: 0.01 },
    model: 'sr3', base: [0.17, -0.15, -0.42], brot: [0, 0.03, 0], adsZ: -0.2, adsFov: 44,
    magHand: [0, -0.055, 0.3], palm: [0, -0.045, -0.34],
    sound: { name: 'sniper', rate: 1.15, gain: 0.85 }, bot: { sniper: true, damage: 70, headDamage: 150, shotInterval: 1.1, mag: 10, reload: 3.4 },
  },
  sniper: { id: 'sniper', cat: 'sniper', slot: 'primary', price: 4750, reward: 100, pen: 0.975, speed: 200, bot: { sniper: true } },
};

// Equipment sold by the shop (not weapons). Grenade limits match grenades/index.js.
export const GEAR = {
  vest: { id: 'vest', name: 'Gilet pare-balles', blurb: '100 de blindage', price: 650 },
  vesthelm: { id: 'vesthelm', name: 'Gilet + casque', blurb: 'Protège aussi la tête', price: 1000 },
  defuser: { id: 'defuser', name: 'Kit de désamorçage', blurb: 'Désamorçage en 5 s au lieu de 10', price: 400, side: 'DEF' },
  frag: { id: 'frag', name: 'Grenade', blurb: 'À fragmentation · 1 max', price: 300, max: 1 },
  flash: { id: 'flash', name: 'Grenade flash', blurb: '2 max', price: 200, max: 2 },
  smoke: { id: 'smoke', name: 'Fumigène', blurb: '1 max', price: 300, max: 1 },
};

// Shop layout (columns of the buy menu, in order)
export const SHOP = [
  { id: 'pistol', label: 'PISTOLETS', items: ['p9', 'g45', 'm50'] },
  { id: 'smg', label: 'PISTOLETS-MITRAILLEURS', items: ['frelon', 'vega'] },
  { id: 'heavy', label: 'LOURDES', items: ['brisant', 'enclume'] },
  { id: 'rifle', label: 'FUSILS', items: ['c2', 'kr7', 'rifle', 'sr3', 'sniper'] },
  { id: 'gear', label: 'ÉQUIPEMENT', items: ['vest', 'vesthelm', 'defuser', 'flash', 'smoke', 'frag'] },
];

export const ECONOMY = {
  START: 800, MAX: 16000,
  WIN_ELIM: 3250, WIN_TIME: 3250, WIN_BOMB: 3500, WIN_DEFUSE: 3500,
  LOSS_BASE: 1400, LOSS_STEP: 500, LOSS_MAX_STEPS: 4, // 1400 / 1900 / 2400 / 2900 / 3400
  PLANT_BONUS: 300, DEFUSE_BONUS: 300, LOST_PLANT_TEAM: 800, TEAMKILL: -300, OTHER_KILL: 300,
  BUY_TIME: 20, BUY_RADIUS: 14,
};
export const DEFAULT_PISTOL = { ATK: 'p9', DEF: 'g45' };
export const isGear = id => Object.hasOwn(GEAR, id);
