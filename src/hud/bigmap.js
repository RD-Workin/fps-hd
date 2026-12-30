// Whole-map view of the minimap (N cycles: close minimap → wide minimap → whole map → close): north up, the full map
// fitted in a panel at the minimap's place. Static layer (walls, props, floor) is rendered
// once per collider set into an offscreen canvas; the dynamic layer (sites, allies, bomb, smokes, flags, enemies heard
// firing) is redrawn at ~20 Hz while the map is open. Only what the player's team knows is shown.
import { modeName } from './menu.js';
import { viewActor } from './viewactor.js';
import { drawZone } from './zones.js';
import { drawEsc } from './escouade.js';
import { squadColor } from '../core/teams.js';
import { drawBeacon } from './minimap.js';
import { drawMark } from './marks.js';

const ALLY = '#40d9ff', ENEMY = '#ff4a3a', GOLD = '#ffcf4d';

export function createBigMap(ctx, root) {
  const el = document.createElement('div');
  el.className = 'nv-bigmap';
  el.innerHTML = `<div class="nv-bm-head"><b>CARTE</b><span class="nv-bm-obj"></span></div><canvas></canvas>
    <div class="nv-bm-leg"><i class="me"></i><b class="nv-bm-me">Vous</b><i class="al"></i>Alliés<i class="en"></i>Ennemi repéré (tir, drone, détecteur)<b class="nv-bm-sd"><i class="si"></i>Site visé<i class="bo"></i>Bombe</b><b class="nv-bm-esc"><i class="re"></i>Antenne</b><span>N : revenir à la minimap</span></div>`;
  root.appendChild(el);
  const cv = el.querySelector('canvas'), g = cv.getContext('2d'), objEl = el.querySelector('.nv-bm-obj'), meEl = el.querySelector('.nv-bm-me'), legSd = el.querySelector('.nv-bm-sd'), legEsc = el.querySelector('.nv-bm-esc');
  let open = false, acc = 1, sig = '', off = null, bb = null, W = 0, H = 0, dpr = 1;
  const SS = 4; // offscreen pixels per meter

  let hold = false; // shown (set by the HUD's N cycle)

  const cols = () => ctx.world?.minimap?.colliders || ctx.physics?.colliders || [];
  function bounds() {
    const b = ['zombie', 'ctf', 'ffa', 'gun', 'tdm', 'dom', 'inf', 'esc'].includes(ctx.game?.mode) ? (ctx.world?.coreBounds || ctx.world?.bounds) : ctx.world?.bounds;
    return b && isFinite(b.minX) ? { minX: b.minX - 4, maxX: b.maxX + 4, minZ: b.minZ - 4, maxZ: b.maxZ + 4 } : { minX: -60, maxX: 60, minZ: -50, maxZ: 50 };
  }
  function buildStatic() {
    bb = bounds(); el.style.setProperty('--a', ((bb.maxX - bb.minX) / (bb.maxZ - bb.minZ)).toFixed(3)); // a map as deep as it is wide still fits the screen
    off = document.createElement('canvas');
    off.width = Math.ceil((bb.maxX - bb.minX) * SS); off.height = Math.ceil((bb.maxZ - bb.minZ) * SS);
    const o = off.getContext('2d');
    o.setTransform(SS, 0, 0, SS, -bb.minX * SS, -bb.minZ * SS);
    o.fillStyle = 'rgba(70, 110, 140, .18)'; o.fillRect(bb.minX, bb.minZ, bb.maxX - bb.minX, bb.maxZ - bb.minZ);
    o.strokeStyle = 'rgba(120, 190, 230, .08)'; o.lineWidth = 1 / SS; o.beginPath();
    for (let x = Math.ceil(bb.minX / 10) * 10; x <= bb.maxX; x += 10) { o.moveTo(x, bb.minZ); o.lineTo(x, bb.maxZ); }
    for (let z = Math.ceil(bb.minZ / 10) * 10; z <= bb.maxZ; z += 10) { o.moveTo(bb.minX, z); o.lineTo(bb.maxX, z); }
    o.stroke();
    const props = [], walls = [], area = (bb.maxX - bb.minX) * (bb.maxZ - bb.minZ);
    for (const c of cols()) {
      const b = c.box; if (!b) continue;
      if (b.max.y < 0.9 || b.max.y - Math.max(b.min.y, 0) < 0.6 || b.min.y > 2.2) continue;
      const w = b.max.x - b.min.x, d = b.max.z - b.min.z; if (w * d > area * 0.4) continue;
      if (b.max.x < bb.minX || b.min.x > bb.maxX || b.max.z < bb.minZ || b.min.z > bb.maxZ) continue;
      (b.max.y >= 2.3 ? walls : props).push(b);
    }
    o.fillStyle = 'rgba(120, 145, 165, .38)';
    for (const b of props) o.fillRect(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z);
    o.fillStyle = 'rgba(150, 178, 200, .55)';
    for (const b of walls) o.fillRect(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z);
    o.strokeStyle = 'rgba(64, 217, 255, .35)'; o.lineWidth = 0.6 / SS;
    for (const b of walls) o.strokeRect(b.min.x, b.min.z, b.max.x - b.min.x, b.max.z - b.min.z);
    // multi-storey houses: hatched outline (enterable, several floors)
    for (const h of ctx.world?.nav?.storeys || []) {
      const r = h.house; if (!r) continue;
      o.fillStyle = 'rgba(255, 207, 77, .10)'; o.fillRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
      o.strokeStyle = 'rgba(255, 207, 77, .55)'; o.lineWidth = 1.2 / SS; o.strokeRect(r.x0, r.z0, r.x1 - r.x0, r.z1 - r.z0);
    }
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
    cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
  }

  let X = x => x, Y = z => z, scale = 1; // world -> panel px, set by draw()
  function draw() {
    const p = ctx.player; if (!p || !off) return;
    const v = viewActor(ctx), me = v === p ? (ctx.spectator?.on ? 'Caméra' : 'Vous') : v.name || 'Joueur observé'; // arrow: the player, or the actor he spectates once dead
    if (meEl.textContent !== me) meEl.textContent = me;
    legSd.hidden = ctx.game?.mode !== 'sd'; legEsc.hidden = ctx.game?.mode !== 'esc';
    if (cv.width !== Math.round(cv.getBoundingClientRect().width * dpr)) resize();
    const bw = bb.maxX - bb.minX, bh = bb.maxZ - bb.minZ, k = Math.min(W / bw, H / bh);
    const ox = (W - bw * k) / 2 - bb.minX * k, oz = (H - bh * k) / 2 - bb.minZ * k;
    X = x => ox + x * k; Y = z => oz + z * k; scale = k;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    g.drawImage(off, X(bb.minX), Y(bb.minZ), bw * k, bh * k);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const fs = Math.max(10, Math.min(15, k * 4.2));
    // zone labels
    g.font = `600 ${fs * 0.8}px "Barlow Condensed", Rajdhani, sans-serif`; g.fillStyle = 'rgba(220, 235, 245, .6)';
    for (const l of ctx.world?.minimap?.labels || []) if (l.x > bb.minX && l.x < bb.maxX && l.z > bb.minZ && l.z < bb.maxZ) g.fillText(String((['dom', 'esc'].includes(ctx.game?.mode) && l.place) || l.text).toUpperCase(), X(l.x), Y(l.z));
    // sites: active ones bright, others dimmed
    const active = new Set((ctx.world?.bombSites || []).map(s => s.name));
    const sites = ['ctf', 'zombie', 'ffa', 'gun', 'tdm', 'dom', 'inf', 'esc'].includes(ctx.game?.mode) ? [] : (ctx.world?.allSites || ctx.world?.bombSites || []);
    for (const s of sites) {
      const on = active.has(s.name), r = (s.radius || 6) * k;
      g.globalAlpha = on ? 1 : 0.35;
      g.fillStyle = on ? 'rgba(255, 190, 60, .2)' : 'rgba(255, 190, 60, .06)'; g.strokeStyle = GOLD; g.lineWidth = on ? 2 : 1;
      g.setLineDash([5, 4]); g.beginPath(); g.arc(X(s.center.x), Y(s.center.z), r, 0, Math.PI * 2); g.fill(); g.stroke(); g.setLineDash([]);
      g.fillStyle = 'rgba(20, 14, 2, .85)'; g.beginPath(); g.arc(X(s.center.x), Y(s.center.z), fs * 1.1, 0, Math.PI * 2); g.fill();
      g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
      g.fillStyle = GOLD; g.font = `700 ${fs * 1.3}px Rajdhani, "Barlow Condensed", sans-serif`; g.fillText(s.name, X(s.center.x), Y(s.center.z) + 1);
      g.globalAlpha = 1;
    }
    if (ctx.game?.mode === 'dom') for (const z of ctx.game.zones || []) drawZone(g, z, p.team, X(z.center.x), Y(z.center.z), z.radius * k, { font: fs * 1.3 });
    if (ctx.game?.mode === 'esc') drawEsc(ctx, g, p.team, q => [X(q.x), Y(q.z)], 12);
    { const bk = ctx.beacons?.of(p); if (bk) drawBeacon(g, X(bk.at.x), Y(bk.at.z), 7); }
    // smokes
    for (const c of ctx.grenades?.clouds || []) {
      const d = ctx.grenades.smokeDensity(c); if (d <= 0.05) continue;
      g.fillStyle = `rgba(200, 205, 210, ${(0.5 * d).toFixed(2)})`; g.beginPath(); g.arc(X(c.center.x), Y(c.center.z), ctx.grenades.smokeRadius(c) * k, 0, Math.PI * 2); g.fill();
    }
    // supply crates of the player's side
    for (const c of ctx.supply?.usable || []) {
      const x = X(c.position.x), y = Y(c.position.z);
      g.fillStyle = '#59e08a'; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 1.2; g.beginPath(); g.rect(x - 7, y - 7, 14, 14); g.fill(); g.stroke();
      g.fillStyle = '#0b2415'; g.fillRect(x - 1.5, y - 5, 3, 10); g.fillRect(x - 5, y - 1.5, 10, 3);
    }
    for (const i of ctx.gear?.usable || []) { // Claymores (their front) and detectors of the player's side
      const x = X(i.pos.x), y = Y(i.pos.z), a = -Math.PI / 2 - i.yaw; g.fillStyle = '#7fe3ff'; g.beginPath();
      if (i.kind === 'sensor') g.rect(x - 4, y - 4, 8, 8); else { g.moveTo(x, y); g.arc(x, y, 11, a - 0.6, a + 0.6); g.closePath(); } g.fill();
    }
    const now = ctx.time || 0, actors = ctx.actors || [];
    // enemies heard firing in the last 3 s, or all of them while the recon drone flies
    const drone = !!ctx.drone?.active, all = !!ctx.spectator?.on; // spectator: everybody
    for (const a of actors) {
      if (a === v || a === p || a.team === p.team || !a.alive) continue;
      const last = !!ctx.game?.revealed?.(a), scan = all || (drone && !ctx.perks?.hidden(a)) || !!ctx.gear?.seen(a) || !!ctx.perks?.traced(a), since = now - (a.lastShotTime ?? -1e9); if (!scan && !last && (since < 0 || since > 3)) continue;
      if (last) { const q = (now * 0.9) % 1; g.strokeStyle = `rgba(255, 74, 58, ${(0.95 * (1 - q)).toFixed(2)})`; g.lineWidth = 2.5; g.beginPath(); g.arc(X(a.position.x), Y(a.position.z), 5 + 24 * q, 0, Math.PI * 2); g.stroke(); } // Infecté: the last survivor
      g.globalAlpha = scan || last ? 1 : 1 - since / 3.5;
      g.fillStyle = 'rgba(255, 60, 60, .3)'; g.beginPath(); g.arc(X(a.position.x), Y(a.position.z), 9, 0, Math.PI * 2); g.fill();
      g.fillStyle = squadColor(ctx, a.team) || ENEMY; g.beginPath(); g.arc(X(a.position.x), Y(a.position.z), 4.5, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1;
    }
    // zombies
    const zs = ctx.game?.mode === 'zombie' ? ctx.game.zombie?.horde?.dots?.() : null;
    if (zs?.length) { g.fillStyle = '#9be35a'; for (const z of zs) { g.beginPath(); g.arc(X(z.position.x), Y(z.position.z), 3, 0, Math.PI * 2); g.fill(); } }
    // allies: heading cone, dot, name; dead = cross
    g.font = `600 ${fs * 0.78}px "Barlow Condensed", Rajdhani, sans-serif`;
    const named = [];
    for (const a of actors) {
      if (a === v || a.team !== p.team) continue; // spectating: the player's own body shows as a cross
      const x = X(a.position.x), y = Y(a.position.z);
      if (!a.alive) { g.strokeStyle = 'rgba(140, 200, 230, .7)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke(); continue; }
      if (typeof a.yaw === 'number') { g.fillStyle = 'rgba(64, 217, 255, .3)'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, 16, -Math.PI / 2 - a.yaw - 0.45, -Math.PI / 2 - a.yaw + 0.45); g.closePath(); g.fill(); }
      g.fillStyle = ALLY; g.strokeStyle = 'rgba(0, 20, 30, .85)'; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke();
      if (a.position.y > (ctx.world?.nav?.floorAt?.(a.position.x, a.position.z) ?? 0) + 2) { g.strokeStyle = GOLD; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.stroke(); } // upstairs / on a roof
      if (a.name && !named.some(q => Math.abs(q[0] - x) < 46 && Math.abs(q[1] - y) < 12)) { named.push([x, y]); g.fillStyle = 'rgba(200, 240, 255, .85)'; g.fillText(a.name, x, y - 11); } // no overlapping names
    }
    // bomb
    const bomb = ctx.game?.bomb;
    if (bomb && !['ctf', 'zombie', 'ffa', 'gun', 'tdm', 'dom', 'inf', 'esc'].includes(ctx.game?.mode)) {
      let pos = null;
      if ((bomb.state === 'dropped' && (!bomb.opening || p.team === 'ATK' || ctx.spectator?.on) || bomb.state === 'planted') && bomb.position) pos = bomb.position;
      else if (bomb.state === 'planted' && bomb.site) pos = ctx.world?.bombSites?.find(s => s.name === bomb.site)?.center;
      else if (bomb.state === 'carried' && bomb.carrier && (bomb.carrier.team === p.team || ctx.spectator?.on)) pos = bomb.carrier.position;
      if (pos) {
        const x = X(pos.x) + (bomb.state === 'carried' ? 9 : 0), y = Y(pos.z) - (bomb.state === 'carried' ? 9 : 0), planted = bomb.state === 'planted';
        if (planted) { const q = 0.5 + 0.5 * Math.sin(performance.now() / 120); g.fillStyle = `rgba(255, 40, 60, ${0.25 + 0.3 * q})`; g.beginPath(); g.arc(x, y, 12 + 5 * q, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = planted ? '#ff3b4a' : GOLD; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 1.2;
        g.beginPath(); g.rect(x - 7, y - 5, 14, 10); g.fill(); g.stroke(); g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x - 5, y - 2, 5, 4);
      }
    }
    // CTF flags and bases
    const flags = ctx.game?.mode === 'ctf' ? ctx.game.flags : null;
    if (flags) for (const team of ['ATK', 'DEF']) {
      const F = flags[team]; if (!F?.base) continue;
      const col = team === p.team ? ALLY : '#ff5a3c';
      g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(X(F.base.x), Y(F.base.z), 9, 0, Math.PI * 2); g.stroke();
      const pos = F.state === 'carried' && F.carrier ? F.carrier.position : F.position; if (!pos) continue;
      const x = X(pos.x), y = Y(pos.z);
      g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,.75)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(x - 3, y + 9); g.lineTo(x - 3, y - 10); g.lineTo(x + 9, y - 6); g.lineTo(x - 3, y - 2); g.closePath(); g.fill(); g.stroke();
    }
    // arrow of the player / spectated actor
    g.save(); g.translate(X(v.position.x), Y(v.position.z)); g.rotate(-(v.yaw || 0));
    g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0, 30, 45, .9)'; g.lineWidth = 1.5; g.shadowColor = 'rgba(64, 217, 255, .9)'; g.shadowBlur = 10;
    g.beginPath(); g.moveTo(0, -11); g.lineTo(8, 8); g.lineTo(0, 4); g.lineTo(-8, 8); g.closePath(); g.fill(); g.shadowBlur = 0; g.stroke();
    g.restore();
    for (const m of ctx.targets?.marks || []) drawMark(g, X(m.x), Y(m.z), m, m.yaw, 1.25);
    drawStrike();
  }

  // mortar strike: zone on its way, or the target being chosen
  function drawStrike() {
    const S = ctx.strike; if (!S) return;
    const r = S.radius * scale, zone = (x, y, foe, r) => {
      g.fillStyle = foe ? 'rgba(255, 60, 60, .25)' : 'rgba(255, 150, 40, .2)'; g.strokeStyle = foe ? ENEMY : '#ffa028'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke();
    };
    for (const z of S.zones) zone(X(z.x), Y(z.z), z.foe, z.r * scale);
    if (!S.aiming) return;
    S.marks.forEach((m, i) => { // targets already picked, numbered
      const x = X(m.x), y = Y(m.z); zone(x, y, false, r); g.fillStyle = '#fff'; g.font = '700 18px "Barlow Condensed", "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i + 1, x, y);
    });
    const x = X(S.cursor.x), y = Y(S.cursor.z); zone(x, y, false, r);
    g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + dx * 5, y + dy * 5); g.lineTo(x + dx * (r + 7), y + dy * (r + 7)); } g.stroke();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 2, 0, Math.PI * 2); g.fill();
  }

  function objectiveText() {
    if (ctx.strike?.aiming) {
      const S = ctx.strike, pad = ctx.input?.padLocked, touch = ctx.input?.touchLocked, many = S.aimingId === 'lightning', head = many ? `Foudroiement · cible ${S.marks.length + 1} sur ${S.marks.length + S.left}` : 'Frappe de mortier';
      return `${head} · ${touch ? 'glissez le doigt' : pad ? 'stick droit' : 'souris'} : viser · ${touch ? 'bouton de tir' : pad ? 'RT' : 'clic gauche'} : ${many ? 'choisir' : 'tirer'} · ${touch ? 'viseur' : pad ? 'LT' : 'clic droit'} : ${S.marks.length ? 'reprendre la dernière' : 'annuler'}`;
    }
    const p = ctx.player, mode = ctx.game?.mode;
    if (ctx.spectator?.on) return `Spectateur — ${modeName(mode)}`;
    if (mode === 'ctf') return 'Capture du drapeau';
    if (mode === 'zombie') return 'Survie';
    if (mode === 'ffa') return 'Mêlée générale — chacun pour soi';
    if (mode === 'esc') return ctx.game.setupLeft > 0 ? 'Escouade — les antennes sont protégées, prenez position' : ctx.game.relays.length > 2 ? 'Escouade — détruisez les autres antennes, protégez la vôtre' : 'Escouade — détruisez l\'antenne ennemie, protégez la vôtre';
    if (mode === 'dom') return `Domination — premier à ${ctx.game.scoreToWin}`;
    if (mode === 'inf') return p?.team === 'DEF' ? (ctx.game.last ? `Infecté — dernier survivant : ${ctx.game.last.name}` : 'Infecté — éliminez tous les survivants') : 'Infecté — restez en vie jusqu\'à la fin du temps';
    if (mode === 'gun') return 'Course aux armes — chaque élimination donne l\'arme suivante';
    if (mode === 'tdm') return `Match à mort par équipe — premier à ${ctx.game.scoreToWin}`;
    const names = (ctx.world?.bombSites || []).map(s => s.name);
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' ou ' + names[names.length - 1] : names[0] || '';
    const b = ctx.game?.bomb;
    if (b?.state === 'planted') return `Bombe posée sur le site ${b.site || ''}` + (p?.team === 'DEF' ? ' — désamorcez-la' : ' — défendez-la');
    return p?.team === 'DEF' ? `Défendre les sites ${list}` : `Poser la bombe sur le site ${list}`;
  }

  return {
    update(dt) {
      const aim = !!ctx.strike?.aiming, want = (hold || aim) && !ctx.paused && ctx.game?.phase !== 'menu' && !!ctx.player;
      if (want !== open) { open = want; el.classList.toggle('on', open); if (open) { const b = bounds(); cv.style.aspectRatio = `${b.maxX - b.minX} / ${b.maxZ - b.minZ}`; resize(); acc = 1; } }
      el.classList.toggle('aim', open && aim);
      if (!open) return;
      const s = cols().length + ':' + (ctx.game?.mode || '') + ':' + (ctx.world?.bounds?.maxX || 0);
      if (s !== sig || !off) { sig = s; try { buildStatic(); } catch (e) { console.warn('[hud] bigmap static', e); } }
      acc += dt;
      if (acc >= 1 / 20 || aim) { acc = 0; objEl.textContent = objectiveText() + (ctx.drone?.active ? ` · Drone : ${Math.ceil(ctx.drone.timeLeft)} s` : ''); draw(); }
      if (aim) Object.assign(ctx.strike.view, bb, { scale });
    },
    get open() { return open; },
    show(v) { hold = !!v; },
  };
}
