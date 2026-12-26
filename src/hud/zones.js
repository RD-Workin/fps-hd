// Domination on the HUD: the three zones under the score, their markers in the world (seen through walls, kept on screen),
// messages when a zone changes hands. drawZone is shared by the minimap and the whole map. See docs/decisions/domination.md.
const ALLY = '#40d9ff', ENEMY = '#ff5a3c', NEUTRAL = '#e8edf0';
const EDGE = 46; // px kept between a marker and the sides of the screen (more above and below: score, health, weapon)

const sideOf = (team, mine) => (team ? (team === mine ? 'us' : 'them') : '');
const puller = z => (z.control > 0 ? 'ATK' : z.control < 0 ? 'DEF' : null);

// circle of the zone, letter in the middle (clamp: circle {x, y, r} the letter must stay in)
export function drawZone(g, z, mine, x, y, r, { font, clamp = null }) {
  const col = z.owner ? (z.owner === mine ? ALLY : ENEMY) : NEUTRAL, busy = z.contested || z.pull;
  const a = busy ? 0.55 + 0.45 * Math.sin(performance.now() / 130) : 1;
  g.save();
  g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 2;
  g.globalAlpha = 0.18; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 0.85 * a; g.stroke();
  if (clamp) { const dx = x - clamp.x, dy = y - clamp.y, d = Math.hypot(dx, dy); if (d > clamp.r) { x = clamp.x + dx / d * clamp.r; y = clamp.y + dy / d * clamp.r; } }
  g.globalAlpha = 1; g.fillStyle = 'rgba(6, 12, 18, .8)'; g.beginPath(); g.arc(x, y, font * 0.8, 0, Math.PI * 2); g.fill();
  g.globalAlpha = a; g.lineWidth = 1.8; g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.font = `700 ${font}px Rajdhani, "Barlow Condensed", sans-serif`; g.fillText(z.name, x, y + 1);
  g.restore();
}

export function createZonesHud(ctx, root, { toast, points }) {
  const bar = root.querySelector('.nv-zones'), layer = root.querySelector('.nv-zmarks'), v = new ctx.THREE.Vector3(), eye = new ctx.THREE.Vector3(), fwd = new ctx.THREE.Vector3();
  let icons = [], marks = [], names = '';
  const mine = () => ctx.player?.team, on = () => ctx.game?.mode === 'dom';

  function build(zones) {
    names = zones.map(z => z.name).join('');
    bar.innerHTML = zones.map(z => `<div class="nv-z">${z.name}</div>`).join('');
    layer.innerHTML = zones.map(z => `<div class="nv-zm"><b></b><div class="nv-z">${z.name}</div><small></small></div>`).join('');
    icons = [...bar.children].map(el => ({ el, sig: '' }));
    marks = [...layer.children].map(el => ({ el, act: el.querySelector('b'), dist: el.querySelector('small'), icon: { el: el.querySelector('.nv-z'), sig: '' }, txt: '' }));
  }
  // letter in the colour of the holder; the ring around it fills up in the colour of the team that controls the zone
  function paint(i, z) {
    const k = Math.round(Math.abs(z.control) * 50) * 2, p = sideOf(puller(z), mine()), sig = [z.owner, z.contested || z.pull, k, p].join();
    if (sig === i.sig) return; i.sig = sig;
    i.el.className = `nv-z ${sideOf(z.owner, mine())}${z.contested || z.pull ? ' busy' : ''}`;
    i.el.style.setProperty('--k', k + '%'); i.el.style.setProperty('--p', p === 'us' ? 'var(--ally)' : p === 'them' ? 'var(--enemy)' : 'var(--c)');
  }
  function order(z) {
    if (z.contested) return 'DISPUTÉE';
    if (ctx.spectator?.on) return '';
    if (z.owner === mine()) return z.pull ? 'DÉFENDRE' : '';
    return 'PRENDRE';
  }
  function place(m, z, inside, used) {
    const cam = ctx.camera, W = innerWidth, H = innerHeight;
    v.set(z.center.x, z.center.y + 3.2, z.center.z);
    const d = v.distanceTo(eye), front = fwd.dot(v.clone().sub(eye)) > 0.1; v.project(cam);
    let x = v.x, y = -v.y; if (!front) { x = -x; y = 1; } // behind: bottom of the screen, on the side to turn to
    let sy = Math.max(170, Math.min(H - 250, (y * 0.5 + 0.5) * H)); const sx = Math.max(EDGE, Math.min(W - EDGE, (x * 0.5 + 0.5) * W));
    if (!inside) { // two zones in the same direction: one above the other
      for (let k = 0; k < 2; k++) for (const q of used) if (Math.abs(q[0] - sx) < 60 && Math.abs(q[1] - sy) < 64) sy = q[1] - 64;
      used.push([sx, sy]);
    }
    const near = Math.hypot(sx - W / 2, sy - H / 2) < 70; // never hides what the player aims at
    m.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) translate(-50%, -50%)`;
    m.el.style.opacity = inside ? 0 : near || ctx.weapon?.aiming ? 0.3 : 0.9;
    const txt = order(z) + '|' + Math.round(d) + ' m'; if (txt !== m.txt) { m.txt = txt; [m.act.textContent, m.dist.textContent] = txt.split('|'); }
    paint(m.icon, z);
  }

  const ours = t => t === mine();
  ctx.events.on('zone:captured', ({ zone, team } = {}) => { if (on()) toast(ours(team) ? `Zone ${zone.name} prise` : `L'ennemi a pris la zone ${zone.name}`, ours(team) ? 'gold' : 'warn'); });
  ctx.events.on('zone:neutral', ({ zone, from } = {}) => { if (on() && ours(from)) toast(`Zone ${zone.name} perdue`, 'warn'); });
  ctx.events.on('zone:attacked', ({ zone, team } = {}) => { if (on() && !ours(team)) toast(`Zone ${zone.name} attaquée !`, 'warn'); });
  ctx.events.on('zone:reward', ({ points: n } = {}) => points(n, 'ZONE'));

  return {
    update() {
      const g = ctx.game, zones = on() && g.started ? g.zones : [], show = zones.length > 0 && g.phase !== 'over';
      bar.classList.toggle('on', show); layer.style.display = show && ctx.camera ? '' : 'none';
      if (!show) return;
      if (names !== zones.map(z => z.name).join('')) build(zones);
      ctx.camera.getWorldPosition(eye); ctx.camera.getWorldDirection(fwd);
      const here = ctx.player?.alive ? g.zoneAt(ctx.player) : null;
      const used = [];
      zones.forEach((z, i) => { paint(icons[i], z); place(marks[i], z, z === here, used); });
    },
  };
}
