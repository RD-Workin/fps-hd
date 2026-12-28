// Page « Réglage avancé des bots » (rules > Niveau des ennemis > Avancé): level of each bot, and its side in the modes with two
// sides. The quick setting (one level for all the enemies) stays as it is: it is what a bot nobody has touched follows.
// settings.bots = { on, lv: { name: level | 'rand' }, camp (Escouade) }; the sides go with the sizes of the teams, kept per map:
// size().camp = { name: 'us' | 'them' }. Names and teams: game/roster.js. During a match the page shows who is playing: levels only.
import { teamNames, soloNames } from '../game/roster.js';
import { SQUADS } from '../core/teams.js';

const LEVELS = [['easy', 'Recrue', 'recrue'], ['normal', 'Normal', 'normal'], ['veteran', 'Vétéran', 'vétéran'], ['rand', 'Au hasard', 'au hasard']];
const SOLO = new Set(['ffa', 'gun', 'inf']);
const seg = attrs => `<div class="nv-seg" ${attrs}>${LEVELS.map(([v, l]) => `<button data-lv="${v}">${l}</button>`).join('')}</div>`;

export const botsPage = `
    <section class="nv-page nv-bots" data-page="bots">
      <div class="nv-hd"><button class="nv-bk" data-act="back">Retour</button><h2>Réglage avancé des bots</h2><p></p><button class="nv-breset">Réinitialiser</button></div>
      <div class="nv-bteams"></div>
    </section>`;

// h: { settings, mode() what the page is about, size() { allies, enemies, fbots, infN, infK, camp } of the map chosen, max() soldiers
// in a team, escT() number of teams, live() a match is going on behind the page, changed(teams) saves and applies }
export function createBotSetup(ctx, el, h) {
  const page = el.querySelector('.nv-bots'), box = page.querySelector('.nv-bteams'), B = h.settings.bots, levels = new Set(LEVELS.map(l => l[0]));
  const isEsc = () => h.mode() === 'esc', campBox = () => (isEsc() ? B : h.size()), camp = () => campBox().camp || {};
  let drawn = '';

  // [{ side: 'us' | 'them' | 'all', names }] of the match being set, or going on
  function teams() {
    const m = h.mode(), solo = SOLO.has(m), s = h.size();
    if (h.live()) {
      const all = ctx.bots?.list || [], of = ok => all.filter(ok).map(b => b.name), pt = ctx.player?.team;
      return solo ? [{ side: 'all', names: of(() => true) }] : [{ side: 'us', names: of(b => b.team === pt) }, { side: 'them', names: of(b => b.team !== pt) }];
    }
    if (solo) return [{ side: 'all', names: soloNames({ on: true }, m === 'inf' ? h.settings.infN + h.settings.infK - 1 : s.fbots) }];
    const t = teamNames({ on: true, camp: camp() }, s.allies, s.enemies);
    return [{ side: 'us', names: t.us }, { side: 'them', names: t.them }];
  }
  const levelOf = (name, side) => (levels.has(B.lv[name]) ? B.lv[name] : side === 'us' ? 'normal' : h.settings.skill);
  const shown = () => Object.fromEntries(teams().flatMap(t => t.names.map(n => [n, levelOf(n, t.side)])));
  /** name -> level of everyone, for the game; null when the quick setting is on */
  function map() {
    if (!B.on || h.mode() === 'zombie') return null;
    return { ...B.lv, ...shown() };
  }
  function summary() {
    const all = Object.values(shown()), s = n => (n > 1 ? 's' : '');
    return LEVELS.map(([v, , w]) => [all.filter(l => l === v).length, v, w]).filter(c => c[0]).map(([n, v, w]) => `${n} ${v === 'rand' ? w : v === 'normal' ? (n > 1 ? 'normaux' : w) : w + s(n)}`).join(', ');
  }

  // the other side of a full team gives somebody back: its last bot
  const full = side => (isEsc() ? true : side === 'us' ? h.size().allies >= h.max() - 1 : h.size().enemies >= h.max());
  const same = (s, o) => s.allies === o?.allies && s.enemies === o.enemies; // sizes before the bots moved, given back by « Réinitialiser » unless changed since
  const least = side => (side === 'us' ? 0 : 1);
  function move(name, from) {
    const to = from === 'us' ? 'them' : 'us', T = teams(), dest = T.find(t => t.side === to).names, c = { ...camp() }, s = h.size();
    for (const t of T) for (const n of t.names) if (n === name) B.lv[n] = levelOf(n, from); // it keeps the level shown
    c[name] = to;
    if (full(to) || T.find(t => t.side === from).names.length <= least(from)) {
      const back = dest[dest.length - 1]; if (!back) return;
      B.lv[back] = levelOf(back, to); c[back] = from;
    } else {
      const was = s.was && same(s, s.was.left) ? s.was : { allies: s.allies, enemies: s.enemies };
      s.allies += to === 'us' ? 1 : -1; s.enemies += to === 'us' ? -1 : 1; s.was = { ...was, left: { allies: s.allies, enemies: s.enemies } };
    }
    campBox().camp = c; h.changed(true);
  }
  function resize(side, d) {
    const s = h.size(), k = side === 'us' ? 'allies' : 'enemies';
    s[k] = Math.max(least(side), Math.min(side === 'us' ? h.max() - 1 : h.max(), s[k] + d)); h.changed(true);
  }

  function render() {
    const T = teams(), live = h.live(), esc = isEsc(), many = esc && h.escT() > 2 && !live, key = JSON.stringify([T, live, many, esc]);
    page.querySelector('.nv-hd p').textContent = live ? 'Appliqué tout de suite.' : T.length > 1 ? 'La flèche envoie un bot dans l’autre équipe.' : 'Chaque bot a son niveau.';
    if (key !== drawn) {
      drawn = key; const top = page.scrollTop;
      box.classList.toggle('solo', T.length === 1);
      box.innerHTML = T.map(({ side, names }) => {
        const title = side === 'all' ? 'Tous les bots' : side === 'us' ? 'Votre équipe' : many ? 'Équipes adverses' : 'Équipe adverse', n = names.length, cap = side === 'us' ? h.max() - 1 : h.max();
        const count = side === 'us' && !ctx.spectator?.on ? `Vous et ${n} bot${n > 1 ? 's' : ''}` : `${n} bot${n > 1 ? 's' : ''}`;
        const sizer = live || esc || side === 'all' ? '' : `<button data-add="-1" aria-label="Un bot de moins"${n <= least(side) ? ' disabled' : ''}>−</button><button data-add="1" aria-label="Un bot de plus"${n >= cap ? ' disabled' : ''}>+</button>`;
        const row = (name, i) => {
          const squad = many && side === 'them' ? SQUADS[1 + Math.floor(i * (h.escT() - 1) / n)] : null, to = side === 'us' ? 'dans l’équipe adverse' : 'dans votre équipe';
          return `<div class="nv-bot" data-name="${name}">${side === 'them' && !live ? `<button class="mv" data-move aria-label="Envoyer ${name} ${to}">←</button>` : ''}<b>${squad ? `<i style="background:${squad.color}" title="Équipe ${squad.name}"></i>` : ''}${name}</b>${seg('')}${side === 'us' && !live ? `<button class="mv" data-move aria-label="Envoyer ${name} ${to}">→</button>` : ''}</div>`;
        };
        return `<div class="nv-bteam ${side}" data-side="${side}"><div class="hd"><h3>${title}</h3><span>${count}</span>${sizer}</div>${n ? `<div class="nv-bot all"><b>Tous</b>${seg('data-all')}</div>` : ''}<div class="ls">${names.map(row).join('')}</div></div>`;
      }).join('');
      page.scrollTop = top;
    }
    for (const t of T) {
      const col = box.querySelector(`[data-side="${t.side}"]`), lv = t.names.map(n => levelOf(n, t.side));
      const mark = (row, v) => { for (const b of row.querySelectorAll('[data-lv]')) { const on = b.dataset.lv === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); } };
      col.querySelectorAll('.ls .nv-bot').forEach((r, i) => mark(r, lv[i]));
      const all = col.querySelector('.nv-bot.all'); if (all) mark(all, lv.every(v => v === lv[0]) ? lv[0] : null);
    }
  }

  page.addEventListener('click', e => {
    const b = e.target.closest('button'), side = b?.closest('.nv-bteam')?.dataset.side; if (!b) return;
    if (b.matches('.nv-breset')) { for (const k of Object.keys(B.lv)) delete B.lv[k]; if (!h.live()) { const s = h.size(); if (s.was && same(s, s.was.left)) Object.assign(s, { allies: s.was.allies, enemies: s.was.enemies }); delete s.was; delete campBox().camp; } h.changed(true); return; }
    if (!side) return;
    const name = b.closest('.nv-bot')?.dataset.name, names = teams().find(t => t.side === side)?.names || [];
    if (b.dataset.lv) { for (const n of name ? [name] : names) B.lv[n] = b.dataset.lv; h.changed(false); return; }
    const pad = b.classList.contains('nv-pf'), again = b.dataset.add ? `.${side} [data-add="${b.dataset.add}"]` : `[data-name="${name}"] .mv`;
    if (b.dataset.add) resize(side, +b.dataset.add); else if (b.dataset.move != null) move(name, side);
    if (pad) h.focus?.(box.querySelector(again)); // the list was drawn again: the gamepad stays on the same bot
  });

  return { render, map, summary, plan: () => ({ on: !!B.on, camp: { ...camp() } }) };
}
