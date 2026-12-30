// What the perks of the player (gear/perks.js) put on the screen: his three perks when a life starts, the enemy devices seen
// through the walls (Démineur), the name and distance of the opponent he looks at (Œil de lynx).
import { PERK, PERK_OF } from '../gear/perks.js';
import { ITEMS, ITEM_ICONS } from '../gear/items.js';
import { foes } from '../core/teams.js';
import './perks.css';

const SHOW = 4.5, CONE = Math.cos(0.12); // s; about 7° around the crosshair

export function createPerksHud(ctx) {
  const root = document.createElement('div'); root.className = 'nv-hud nv-perks';
  root.innerHTML = '<div class="nv-perkin"></div><div class="nv-perkmk"></div><div class="nv-lynx"><b></b><span></span></div>';
  document.body.appendChild(root);
  const [intro, marks, lynx] = root.children, V = ctx.THREE.Vector3, eye = new V(), dir = new V(), v = new V(), chest = new V(), pool = [];
  let life = null, showT = 0, scanT = 0, seen = null;
  const project = (el, p) => { // false when it is not on the screen
    v.copy(p).project(ctx.camera); if (v.z > 1 || v.z < -1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.96) return false;
    el.style.transform = `translate(${((v.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * innerHeight).toFixed(1)}px) translate(-50%, -100%)`; return true;
  };
  function look() { // the closest to the crosshair, in plain sight
    let best = null, bs = CONE;
    for (const a of ctx.actors) {
      if (!a.alive || !foes(a, ctx.player) || ctx.perks.hidden(a)) continue;
      chest.copy(a.position); chest.y += (a.height || 1.8) * 0.8; const d = chest.distanceTo(eye); if (d > Math.min(PERK.NAMES, ctx.world?.visibility ?? Infinity)) continue;
      const s = v.subVectors(chest, eye).dot(dir) / (d || 1); if (s < bs) continue;
      if (!ctx.physics.lineOfSight(eye, chest) || ctx.grenades?.blocksSight?.(eye, chest)) continue;
      bs = s; best = a;
    }
    return best;
  }
  return {
    update(dt) {
      const p = ctx.player, g = ctx.game, on = !!g?.started && !ctx.paused && !ctx.replay && !ctx.spectator?.on && p.alive && g.phase !== 'over', mine = on ? ctx.perks.of(p) : [];
      root.classList.toggle('on', on);
      if (!on) { if (!p.alive) life = null; return; }
      const now = ctx.weapon.loadout.active; // a new object at each life, or when the class changes during a countdown
      if (now !== life) { life = now; showT = mine.length ? SHOW : 0; intro.innerHTML = mine.map(id => `<div>${PERK_OF[id].icon}<b>${PERK_OF[id].name}</b></div>`).join(''); }
      showT -= dt; intro.classList.toggle('on', showT > 0);
      ctx.camera.getWorldPosition(eye); ctx.camera.getWorldDirection(dir);
      let n = 0;
      if (mine.includes('demineur')) {
        const put = (kind, at) => {
          const d = at.distanceTo(p.position); if (d > PERK.SPOT) return;
          const m = pool[n] ||= marks.appendChild(document.createElement('div')); if (m.dataset.k !== kind) { m.dataset.k = kind; m.innerHTML = `${ITEM_ICONS[kind]}<span></span>`; }
          chest.copy(at); chest.y += 0.35; if (!project(m, chest)) return;
          const t = `${Math.round(d)} m`; if (m.lastChild.textContent !== t) m.lastChild.textContent = t; m.title = ITEMS[kind].name; m.hidden = false; n++;
        };
        for (const i of ctx.gear.list) if (foes(i.owner, p)) put(i.kind, i.pos);
        for (const b of ctx.beacons.list) if (foes(b.actor, p)) put('beacon', b.at);
      }
      for (let i = n; i < pool.length; i++) pool[i].hidden = true;
      if (mine.includes('lynx')) { if ((scanT -= dt) <= 0) { scanT = 0.12; seen = look(); } } else seen = null;
      let shown = false;
      if (seen?.alive) {
        chest.copy(seen.position); chest.y += (seen.height || 1.8) + 0.25; shown = project(lynx, chest);
        const t = `${Math.round(chest.distanceTo(eye))} m`; if (lynx.firstChild.textContent !== seen.name) lynx.firstChild.textContent = seen.name; if (lynx.lastChild.textContent !== t) lynx.lastChild.textContent = t;
      }
      lynx.classList.toggle('on', shown);
    },
  };
}
