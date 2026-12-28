// Shared by the tests: the way through the menus to a match. await lobby(page, mode[, map]) opens the lobby of a mode, votes and skips the clock, up to
// « Rejoindre la partie » (map: another one reloads the page); await enter(page, mode[, map]) also clicks it. home(page): back to the first page;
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
const skip = p => p.evaluate(() => { const L = __ctx.hud.lobby.room; for (let i = 0; i < 400 && L.phase !== 'ready'; i++) L.tick(0.1); });
async function vote(p, map) {
  const same = await p.evaluate(m => { const L = __ctx.hud.lobby.room; L.vote(m || (__ctx.world.map in L.counts() ? __ctx.world.map : Object.keys(L.counts())[0])); return L.mine === __ctx.world.map; }, map);
  if (same) return skip(p);
  await Promise.all([p.waitForNavigation({ waitUntil: 'commit', timeout: 60000 }), skip(p).catch(() => {})]);
  await p.waitForFunction(() => window.__ctx?.hud && !window.__ctx.loading, null, { timeout: 400000 });
}
async function lobby(p, mode = 'tdm', map) { await open(p, mode); await vote(p, map); }
const join = p => p.click('.nv-lobby .nv-play');
async function enter(p, mode, map) { await lobby(p, mode, map); await join(p); }
// a page of the menus from the first one: arms, career, opts
async function page(p, id) { await home(p); if (id === 'arms' || id === 'career') await go(p, 'multi'); await go(p, id); }
module.exports = { at, home, go, page, open, vote, skip, lobby, join, enter };
