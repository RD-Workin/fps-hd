// Camouflage of a bot: drawn once for the match, the rarer the better he plays (`camos` in skill.js). Looks: weapon/camoskin.js.
const KINDS = [['desert', 'foret', 'urbain', 'arctique'], ['tigre', 'cranes', 'braise', 'ecailles', 'cerisier', 'ruche', 'carbone', 'foudre', 'relief', 'aurore'], ['or'], ['diamant'], ['nova']];
// luck, taste: 0..1, his own for the whole match, so that he keeps the same one from life to life
export function botCamo(chances, luck, taste) {
  let k = KINDS.length; while (k--) { if (luck < chances[k]) return KINDS[k][Math.floor(taste * KINDS[k].length)]; luck -= chances[k]; }
  return null;
}
