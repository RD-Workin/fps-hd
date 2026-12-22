// Competitive mode ("Compétitif"): Search & Destroy (index.js, game.cmode) + a per-round economy and a buy menu.
// Money, kits (weapons kept by the survivors, armour, grenades, defuse kit), team buy decisions for the bots, round rewards.
// See docs/decisions/competitive.md. The shop UI lives in hud/shop.js and calls game.buy(actor, id).
import { ARSENAL, GEAR, ECONOMY as E, DEFAULT_PISTOL } from '../weapon/arsenal.js';
import { foes } from '../core/teams.js';
import { createDrops } from './drops.js';

const other = t => (t === 'ATK' ? 'DEF' : 'ATK');
const rnd = () => Math.random();
const pick = arr => arr[Math.random() * arr.length | 0];

export function createCompetitive(ctx, game, R) {
  const actors = () => ctx.actors || [];
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const survived = new Set();
  let liveAt = -1;
  const comp = {
    lossCount: { ATK: 0, DEF: 0 }, // consecutive-loss counter (loss bonus 1400 + 500 x count, max 4)
    lastBuy: { ATK: '', DEF: '' }, // team buy decision of the round (bots): 'pistol' | 'eco' | 'force' | 'full'
    boughtThisRound: new Map(),
  };

  // ---------------------------------------------------------------- kits & money
  function kitOf(a) {
    if (!a.kit) a.kit = { primary: null, secondary: DEFAULT_PISTOL[a.team] || 'p9', nades: { frag: 0, smoke: 0, flash: 0 }, defuser: false };
    return a.kit;
  }
  function resetKit(a) {
    a.kit = null; kitOf(a); a.armor = 0; a.helmet = false;
  }
  const money = a => a.money ?? 0;
  function addMoney(a, amount, reason) {
    if (!a || !amount) return;
    const before = money(a);
    a.money = Math.max(0, Math.min(E.MAX, before + amount));
    if (a.money !== before) ev('money', { actor: a, amount: a.money - before, total: a.money, reason });
  }

  // price of an item for this actor right now (helmet only = 350 when the vest is full), null = cannot buy
  function priceFor(a, id) {
    const W = ARSENAL[id], G = GEAR[id];
    if (W) {
      if (W.side && W.side !== a.team) return null;
      const k = kitOf(a); if (k.primary === id || k.secondary === id) return null;
      return W.price;
    }
    if (!G) return null;
    if (G.side && G.side !== a.team) return null;
    const k = kitOf(a);
    if (id === 'vest') return (a.armor ?? 0) >= 100 ? null : G.price;
    if (id === 'vesthelm') return a.helmet && (a.armor ?? 0) >= 100 ? null : (a.armor ?? 0) >= 100 ? 350 : G.price;
    if (id === 'defuser') return k.defuser ? null : G.price;
    if (id === 'flash' || id === 'smoke' || id === 'frag') return (k.nades[id] || 0) >= G.max ? null : G.price;
    return G.price;
  }
  function canBuyNow(a) {
    if (!game.cmode || !a?.alive || !game.started) return false;
    if (game.phase === 'freeze') return true;
    if (game.phase !== 'live' || ctx.time - liveAt > E.BUY_TIME) return false;
    const sp = ctx.world?.spawns?.[a.team] || [];
    return !sp.length || sp.some(s => Math.hypot(s.pos.x - a.position.x, s.pos.z - a.position.z) < E.BUY_RADIUS);
  }
  // -> {ok, reason}
  function buy(a, id, anyTime = false) {
    if (!anyTime && !canBuyNow(a)) return { ok: false, reason: 'Hors zone ou temps d\'achat écoulé' };
    const p = priceFor(a, id);
    if (p == null) return { ok: false, reason: 'Déjà équipé' };
    if (money(a) < p) return { ok: false, reason: 'Pas assez d\'argent' };
    const k = kitOf(a), W = ARSENAL[id];
    a.money -= p;
    if (W) {
      k[W.slot] = id;
      if (a.isPlayer) ctx.weapon?.give?.(id); else a.setWeapon?.(k.primary || k.secondary);
    } else if (id === 'vest') { a.armor = 100; }
    else if (id === 'vesthelm') { a.armor = 100; a.helmet = true; }
    else if (id === 'defuser') k.defuser = true;
    else if (id === 'flash' || id === 'smoke' || id === 'frag') k.nades[id] = (k.nades[id] || 0) + 1;
    ev('money', { actor: a, amount: -p, total: a.money, reason: 'buy', item: id });
    ev('shop:buy', { actor: a, id, price: p });
    return { ok: true };
  }

  // ---------------------------------------------------------------- bot purchases (one decision per team)
  function lossBonus(team) { return E.LOSS_BASE + E.LOSS_STEP * Math.min(E.LOSS_MAX_STEPS, comp.lossCount[team]); }
  function teamBuy(team) {
    const all = actors().filter(a => a.team === team), bots = all.filter(a => !a.isPlayer);
    if (!bots.length) return;
    const avg = all.reduce((s, a) => s + money(a), 0) / all.length;
    const pistolRound = game.round === 1 || game.round === R.SWAP_AFTER + 1;
    const decisive = game.score.us === game.roundsToWin - 1 || game.score.them === game.roundsToWin - 1 || game.round === R.SWAP_AFTER;
    const mode = pistolRound ? 'pistol' : avg >= 4100 ? 'full' : (avg >= 2700 || decisive || (comp.lossCount[team] >= 3 && avg >= 2000)) ? 'force' : 'eco';
    comp.lastBuy[team] = mode;
    let snipers = bots.filter(b => kitOf(b).primary === 'sniper').length;
    for (const b of bots.sort(() => rnd() - 0.5)) {
      const k = kitOf(b), try_ = id => (money(b) >= (priceFor(b, id) ?? 1e9) ? buy(b, id, true).ok : false);
      if (mode === 'pistol') {
        const r = rnd();
        if (r < 0.55) try_('vest'); else if (r < 0.8) try_('m50');
        if (rnd() < 0.6) try_('flash');
        if (team === 'DEF' && rnd() < 0.25) try_('defuser');
      } else if (mode === 'eco') {
        if (money(b) > 2200 && rnd() < 0.4) try_('vest');
        if (rnd() < 0.3) try_('flash');
      } else {
        // primary: survivors keep theirs (SMG / shotgun upgraded on a full buy)
        const cur = k.primary ? ARSENAL[k.primary] : null, weak = !cur || cur.cat === 'smg' || cur.cat === 'heavy' && k.primary === 'brisant';
        if (weak && mode === 'full') {
          const rifle = team === 'ATK' ? 'kr7' : 'rifle', m = money(b);
          let want;
          if (!snipers && m >= 4750 + 1000 && rnd() < 0.55) { want = 'sniper'; snipers++; }
          else if (rnd() < 0.05 && m >= 5200 + 1000) want = 'enclume';
          else if (rnd() < 0.07) want = 'sr3';
          else if (m >= ARSENAL[rifle].price + 1000) want = rifle;
          else want = 'c2';
          try_(want) || try_('c2') || try_('vega');
        } else if (!cur) { // force buy: best affordable while keeping the vest money
          const m = money(b) - 650;
          const order = m >= ARSENAL[team === 'ATK' ? 'kr7' : 'rifle'].price ? [team === 'ATK' ? 'kr7' : 'rifle'] : m >= 2000 ? ['c2'] : m >= 1200 ? [pick(['vega', 'frelon', 'brisant'])] : m >= 1050 ? [pick(['frelon', 'brisant'])] : [];
          for (const id of order) if (try_(id)) break;
        }
        if (!(b.helmet && (b.armor ?? 0) >= 100)) { if (mode === 'full' || money(b) >= 1000) try_('vesthelm') || try_('vest'); else try_('vest'); }
        if (team === 'DEF' && (mode === 'full' ? rnd() < 0.6 : rnd() < 0.25)) try_('defuser');
        if (rnd() < 0.85) try_('flash');
        if (mode === 'full' && rnd() < 0.5) try_('flash');
        if (rnd() < (mode === 'full' ? 0.65 : 0.3)) try_('smoke');
        if (rnd() < (mode === 'full' ? 0.6 : 0.2)) try_('frag');
      }
      b.setWeapon?.(k.primary || k.secondary);
    }
  }

  // ---------------------------------------------------------------- round hooks (called by index.js)
  Object.assign(comp, {
    kitOf, priceFor, canBuyNow, buy, lossBonus,
    matchStart() {
      comp.lossCount = { ATK: 0, DEF: 0 }; survived.clear();
      for (const a of actors()) { a.money = E.START; resetKit(a); }
    },
    // after spawnAll, before the player's weapon reset: survivors keep their kit, the dead start over with the side pistol
    roundStart() {
      drops.clear();
      for (const a of actors()) {
        if (!survived.has(a)) resetKit(a);
        const k = kitOf(a);
        if (!k.secondary) k.secondary = DEFAULT_PISTOL[a.team];
      }
      survived.clear();
      for (const team of ['ATK', 'DEF']) teamBuy(team);
      for (const a of actors()) if (!a.isPlayer) a.setWeapon?.(kitOf(a).primary || kitOf(a).secondary);
    },
    goLive() { liveAt = ctx.time; },
    roundEnd(winner, reason) {
      const loser = other(winner), planted = !!game.bomb.planter && ['planted', 'defused', 'exploded'].includes(game.bomb.state);
      for (const a of actors()) if (a.alive) survived.add(a);
      const win = reason === 'Bombe explosée' ? E.WIN_BOMB : reason === 'Bombe désamorcée' ? E.WIN_DEFUSE : reason === 'Temps écoulé' ? E.WIN_TIME : E.WIN_ELIM;
      const bonus = lossBonus(loser);
      for (const a of actors()) {
        if (a.team === winner) addMoney(a, win, 'win');
        else {
          // attackers still alive when the time runs out (no plant) get nothing: they should have planted or died trying
          if (loser === 'ATK' && reason === 'Temps écoulé' && a.alive) { ev('money', { actor: a, amount: 0, total: money(a), reason: 'timeout' }); continue; }
          addMoney(a, bonus + (loser === 'ATK' && planted ? E.LOST_PLANT_TEAM : 0), 'loss');
        }
      }
      comp.lossCount[loser] = Math.min(E.LOSS_MAX_STEPS, comp.lossCount[loser] + 1);
      comp.lossCount[winner] = Math.max(0, comp.lossCount[winner] - 1);
    },
    halftime() {
      comp.lossCount = { ATK: 0, DEF: 0 }; survived.clear();
      for (const a of actors()) { a.money = E.START; resetKit(a); }
    },
    leave() { drops.clear(); for (const a of actors()) { a.armor = 0; a.helmet = false; a.kit = null; } },
    defuseTime(a) { return kitOf(a).defuser ? 5 : 10; },
  });

  // ---------------------------------------------------------------- rewards during the round
  ctx.events?.on?.('actor:killed', ({ killer, victim, weapon } = {}) => {
    if (!game.cmode || !killer || !victim || killer === victim || !game.started) return;
    if (!foes(killer, victim)) { addMoney(killer, E.TEAMKILL, 'teamkill'); return; }
    const wid = weapon === 'frag' || weapon === 'strike' ? weapon : killer.isPlayer ? ctx.weapon?.current : killer.weaponId;
    addMoney(killer, ARSENAL[wid]?.reward ?? E.OTHER_KILL, 'kill');
  });
  ctx.events?.on?.('bomb:planted', ({ actor } = {}) => { if (game.cmode) addMoney(actor, E.PLANT_BONUS, 'plant'); });
  ctx.events?.on?.('bomb:defused', ({ actor } = {}) => { if (game.cmode) addMoney(actor, E.DEFUSE_BONUS, 'defuse'); });
  // weapons on the ground (drops.js)
  const drops = createDrops(ctx, game, kitOf);
  comp.drops = drops; comp.update = dt => drops.update(dt);
  Object.defineProperty(comp, 'buyTimeLeft', { get() { return game.phase === 'freeze' ? E.BUY_TIME + game.phaseTimeLeft : game.phase === 'live' ? Math.max(0, E.BUY_TIME - (ctx.time - liveAt)) : 0; } });
  return comp;
}
