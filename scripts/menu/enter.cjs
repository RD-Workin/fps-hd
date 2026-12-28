// Shared by the tests: the way through the menus to a match. await lobby(page, mode[, map]) opens the lobby of a mode, votes and skips the clocks:
// the match starts (the page reloads with the map, unless it is there already: address with ?carte=<map>). choose(page, map): stops at the teams. home(page): back to the first page;
// page(page, id): a page of the menus.
const GROUP = { tdm: 'team', dom: 'team', sd: 'team', ctf: 'team', ffa: 'solo', gun: 'solo', inf: 'solo' };
const at = p => p.evaluate(() => document.querySelector('.nv-menu').dataset.page);
async function home(p) { for (let i = 0; i < 8 && await at(p) !== 'home'; i++) await p.evaluate(() => document.querySelector('.nv-page.on .nv-bk, .nv-topback').click()); }
const go = (p, page) => p.evaluate(s => document.querySelector(s).click(), `.nv-page.on [data-act=goto][data-page=${page}]`);
async function open(p, mode) { // lobby of the mode, nobody has voted
  await home(p); await go(p, 'multi'); await go(p, 'play'); if (GROUP[mode]) await go(p, GROUP[mode]);
  await p.evaluate(m => document.querySelector(`.nv-page.on [data-mode=${m}]`).click(), mode);
}
// the clock of the lobby, in one go; the game is paused meanwhile
const skip = p => p.evaluate(() => { const L = __ctx.hud.lobby.room; for (let i = 0; i < 400 && L.phase !== 'ready' && L.phase !== 'match'; i++) L.tick(0.1); });
const choose = (p, map) => p.evaluate(m => { const L = __ctx.hud.lobby.room; L.vote(m); for (let i = 0; i < 400 && L.phase === 'vote'; i++) L.tick(0.1); }, map);
// the page reloads: with a map (a match is about to start) or back to the menus, without any. p.quiet = true: no 3D drawing, for the tests of the menus
async function ready(p) { await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 240000 }); if (p.quiet) await p.evaluate(() => { if (__ctx.world) __ctx.world.render = () => {}; }); }
const reload = async (p, act) => { await Promise.all([p.waitForNavigation({ waitUntil: 'commit', timeout: 60000 }), act()]); await ready(p); };
// from the pause: the match is given up / from the end screen: back to the lobby
const quit = p => reload(p, async () => { await p.click('.nv-pause [data-act=modes]:visible'); await p.click('.nv-pause .sure'); }), back = p => reload(p, () => p.click('.nv-end [data-act=replay]:visible'));
async function vote(p, map) {
  const same = await p.evaluate(m => { const L = __ctx.hud.lobby.room, here = __ctx.world?.map; if (L.phase === 'vote') L.vote(m || (here in L.counts() ? here : 'port')); return L.mine === here; }, map);
  if (same) return skip(p);
  await reload(p, () => skip(p).catch(() => {}));
}
async function lobby(p, mode = 'tdm', map) { await open(p, mode); await vote(p, map); }
const started = p => p.waitForFunction(() => __ctx.game?.started && __ctx.input.locked, null, { timeout: 20000 });
async function enter(p, mode, map) { await lobby(p, mode, map); await started(p); }
// a page of the menus from the first one: arms, career, opts
async function page(p, id) { await home(p); if (id === 'arms' || id === 'career') await go(p, 'multi'); await go(p, id); }
module.exports = { ready, reload, quit, back, at, home, go, page, open, vote, skip, choose, lobby, started, enter };
