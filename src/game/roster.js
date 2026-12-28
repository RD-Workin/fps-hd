// Who plays: names of the bots and side of each one. Without a plan, the first names of each list; with the « Avancé » page of
// the menu (hud/botsetup.js), a bot sent to the other side is always there, and the others complete its team.
// Plan: ctx.botPlan = { on, camp: { name: 'us' | 'them' } }, set by game.setBotPlan (game/index.js). Levels: bots/index.js.
// Out of a multiplayer lobby come real people: who { us, them } or { all }, each { seat, name, level, luck } (multiplayer/identity.js); seat is the name below.
export const ALLY_NAMES = ['Faucon', 'Vipère', 'Loup', 'Corbeau', 'Aigle', 'Renard', 'Panthère', 'Bison', 'Héron', 'Cerf',
  'Milan', 'Ours', 'Castor', 'Lièvre', 'Hibou', 'Martin', 'Sanglier', 'Busard', 'Chamois',
  'Blaireau', 'Gerfaut', 'Isard', 'Puma', 'Tétras', 'Lynx des neiges', 'Albatros', 'Bouquetin', 'Élan', 'Fennec',
  'Grizzly', 'Jaguar', 'Loutre', 'Mouflon', 'Orque', 'Pélican', 'Rorqual', 'Tigre', 'Vison', 'Zèbre', 'Yack']; // one more than MAX_ALLIES: the player's place in spectator mode
export const ENEMY_NAMES = ['Spectre', 'Cobra', 'Orage', 'Lynx', 'Mistral', 'Scorpion', 'Chacal', 'Tonnerre', 'Fantôme', 'Vautour',
  'Mamba', 'Typhon', 'Hyène', 'Furie', 'Brasier', 'Crotale', 'Sirocco', 'Goule', 'Cyclone', 'Kraken',
  'Aspic', 'Blizzard', 'Cendre', 'Dague', 'Éclipse', 'Foudre', 'Grêle', 'Harpie', 'Iceberg', 'Javelot',
  'Lame', 'Magma', 'Nuée', 'Ouragan', 'Piranha', 'Rafale', 'Silex', 'Tarentule', 'Venin', 'Zénith'];
// everyone for himself, and Infecté
export const SOLO_NAMES = ['Faucon', 'Vipère', 'Loup', 'Corbeau', 'Aigle', 'Renard', 'Panthère', 'Bison', 'Héron', 'Cerf',
  'Spectre', 'Cobra', 'Orage', 'Lynx', 'Mistral', 'Scorpion', 'Chacal', 'Tonnerre', 'Fantôme', 'Vautour',
  'Mamba', 'Typhon', 'Hyène', 'Furie', 'Brasier', 'Crotale', 'Sirocco', 'Goule', 'Cyclone', 'Kraken',
  'Milan', 'Ours', 'Puma', 'Jaguar', 'Tigre', 'Orque', 'Foudre', 'Rafale', 'Silex', 'Venin'];

const shuffle = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** names of both teams, the bots sent over by the player at the end of their new team */
export function teamNames(plan, allies, enemies) {
  const camp = (plan?.on && plan.camp) || {}, all = [...ALLY_NAMES, ...ENEMY_NAMES], used = new Set();
  const pick = (side, home, n) => {
    const placed = all.filter(x => camp[x] === side).slice(0, n), rest = home.filter(x => !camp[x]).slice(0, n - placed.length), own = x => (home.includes(x) ? 0 : 1);
    const out = [...placed, ...rest].sort((a, b) => own(a) - own(b) || all.indexOf(a) - all.indexOf(b));
    for (const x of out) used.add(x);
    return out;
  };
  const us = pick('us', ALLY_NAMES, allies), them = pick('them', ENEMY_NAMES, enemies);
  // very big teams after many moves: a list can run short, the names nobody has complete it
  for (const [list, n] of [[us, allies], [them, enemies]]) for (const x of all) { if (list.length >= n) break; if (!used.has(x)) { used.add(x); list.push(x); } }
  return { us, them };
}
/** names of a mode without teams: drawn again each time, except when the player set his bots one by one */
export const soloNames = (plan, n) => (plan?.on ? SOLO_NAMES : shuffle(SOLO_NAMES)).slice(0, n);

// what the roster depends on in the plan. The one it was built with is kept: another one = to be built again at the next start
const teamKey = p => (p?.who ? whoKey(p) : p?.on ? JSON.stringify(Object.entries(p.camp || {}).sort()) : '[]'), soloKey = p => (p?.who ? whoKey(p) : p?.on ? 'set' : 'drawn');
const SOLO = new Set(['ffa', 'gun', 'inf']);
let built = teamKey(null);
const whoKey = p => p.who && JSON.stringify(p.who);
const seated = (list, names) => names.map((name, i) => list[i] || { name }); // one more than the lobby knows: a name of the list
export function teamRoster(ctx, allies, enemies) {
  const w = ctx.botPlan?.who; built = teamKey(ctx.botPlan);
  if (w?.us) { const t = teamNames(null, allies, enemies); return [...seated(w.us, t.us).map(b => ({ ...b, team: 'ATK', ally: true })), ...seated(w.them, t.them).map(b => ({ ...b, team: 'DEF', ally: false }))]; }
  const { us, them } = teamNames(ctx.botPlan, allies, enemies);
  return [...us.map(name => ({ name, team: 'ATK', ally: true })), ...them.map(name => ({ name, team: 'DEF', ally: false }))];
}
export function soloRoster(ctx, n, side) { built = soloKey(ctx.botPlan); return seated(ctx.botPlan?.who?.all || [], soloNames(ctx.botPlan, n)).map(b => ({ ...b, ...side })); }
export const rosterStale = (ctx, mode) => mode !== 'zombie' && built !== (SOLO.has(mode) ? soloKey : teamKey)(ctx.botPlan);
