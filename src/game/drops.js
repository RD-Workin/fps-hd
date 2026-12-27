// Weapons on the ground, every mode except Zombies (unarmed enemies) and Course aux armes (imposed weapon). The dead drop
// their primary (or their pistol), E swaps the player's weapon for the one in the crosshair. Ammo stays with the weapon.
// Compétitif only: X drops the weapon in hand (thrown a couple of metres forward), walking over a weapon takes it when that
// slot is empty, bots take a better weapon they walk over. Cleared at every round start.
// Models: soldiers/weapons3p.js (same as the third-person weapons). See docs/decisions/competitive.md.
import * as THREE from 'three';
import { ARSENAL } from '../weapon/arsenal.js';
import { weapon3p, makeWeapon3p } from '../soldiers/weapons3p.js';

const PICK_R = 1.0;      // m: walking over a weapon (empty slot)
const SWAP_R = 2.6;      // m: E on a weapon in the crosshair (horizontal)
const BOT_R = 1.6;       // m: bots
const REST_Y = 0.035;    // m: a weapon lying on its side
const MAX_DROPS = 24;
const KEEP_R = 15;       // m: over MAX_DROPS, the oldest weapon further than this from the player goes first
const NEAR_LOD = 12;     // m: detailed model up to there, one merged mesh beyond
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);

// game = the createGame facade (active mode), compKitOf = the bought kits of Compétitif
export function createDrops(ctx, game, compKitOf) {
  const enabled = () => game.started && game.mode !== 'zombie' && !game.weaponFor && ['freeze', 'live', 'post'].includes(game.phase);
  // outside Compétitif: the weapons the player carries (reset at every round / respawn), the single weapon of a bot
  const kitOf = a => game.cmode ? compKitOf(a) : a.isPlayer ? ctx.weapon.carried : { primary: null, secondary: null, [slotOf(a.weaponId)]: a.weaponId };
  const list = [];
  const ev = (n, p) => ctx.events?.emit?.(n, p);
  const prompt = makePrompt(() => ctx.input?.binds?.label('KeyE') ?? 'E');

  function spawn(id, pos, vel, ammo, yaw, from) {
    const t = weapon3p(id, from?.isPlayer ? ctx.career?.camoOf(id) : null); if (!t || !ctx.scene) return null;
    const w = makeWeapon3p(t); w.showLod(true);
    const g = new THREE.Group(); g.add(w.group); ctx.scene.add(g);
    g.position.copy(pos); g.rotation.set(0, yaw, 0);
    const d = { id, g, w, vel: vel.clone(), spin: new THREE.Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, 6 + Math.random() * 4),
      rest: false, ammo: ammo ? { ...ammo } : null, from, fromUntil: ctx.time + 1.2, t0: ctx.time };
    list.push(d);
    while (list.length > MAX_DROPS) remove(list.find(o => o !== d && dist2(o) > KEEP_R * KEEP_R) || list[0]);
    return d;
  }
  const dist2 = d => ctx.player ? d.g.position.distanceToSquared(ctx.player.position) : 0;
  function remove(d) { const i = list.indexOf(d); if (i >= 0) list.splice(i, 1); d.g.removeFromParent(); }
  function clear() { while (list.length) remove(list[0]); prompt.show(null); }

  // flight: gravity, bounce off walls (stops horizontal speed), lands on the floor and lies on its side
  function step(d, dt) {
    if (d.rest) return;
    d.vel.y -= 9.8 * dt;
    const p = d.g.position;
    const hv = _v.set(d.vel.x, 0, d.vel.z), hl = hv.length() * dt;
    if (hl > 1e-4 && ctx.physics?.raycast?.(_d.copy(p).setY(p.y + 0.05), hv.normalize(), hl + 0.12)) { d.vel.x *= -0.15; d.vel.z *= -0.15; }
    p.addScaledVector(d.vel, dt);
    const hit = ctx.physics?.raycast?.(_d.copy(p).setY(p.y + 0.6), DOWN, 30);
    const floor = hit ? hit.point.y : 0;
    d.g.rotation.x += d.spin.x * dt; d.g.rotation.z += d.spin.z * dt;
    if (p.y <= floor + REST_Y || ctx.time - d.t0 > 4) {
      p.y = floor + REST_Y; d.rest = true; d.vel.set(0, 0, 0);
      d.g.rotation.set(0, d.g.rotation.y, Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1));
    }
  }

  // ------------------------------------------------------------ actor side
  const slotOf = id => ARSENAL[id]?.slot || 'primary';
  const nameOf = id => ctx.weapon?.defs?.[id]?.name || ARSENAL[id]?.name || id; // NV-4 and SR-8 are named in weapon/index.js
  function heldId(a) { return a.isPlayer ? ctx.weapon?.current : a.weaponId; }
  function ammoOf(a) {
    if (a.isPlayer) { const w = ctx.weapon; return { mag: w.mag, reserve: w.reserve }; }
    return { mag: a.mag ?? null, reserve: null };
  }
  // drop `id` (default: weapon in hand). throwIt = X key (forward throw), otherwise falls at the feet (death / swap)
  function dropFrom(a, id = heldId(a), throwIt = false) {
    const k = kitOf(a), slot = slotOf(id);
    if (!id || k[slot] !== id) return null;
    const ammo = a.isPlayer && id === ctx.weapon?.current ? ammoOf(a) : a.isPlayer ? ctx.weapon?.ammo?.[id] : ammoOf(a);
    k[slot] = null;
    if (a.isPlayer && ctx.weapon?.ammo) ctx.weapon.ammo[id] = null;
    const yaw = a.yaw ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const pitch = a.isPlayer ? (a.pitch ?? 0) : 0;
    const pos = a.getEyePosition ? a.getEyePosition(new THREE.Vector3()) : a.position.clone().setY(a.position.y + 1.5);
    pos.y -= 0.25; pos.x += fx * 0.35; pos.z += fz * 0.35;
    const sp = throwIt ? 4.2 : 0.8 + Math.random() * 0.8;
    const vel = new THREE.Vector3(fx * sp * Math.cos(pitch), throwIt ? 1.6 + Math.sin(pitch) * sp : 0.5, fz * sp * Math.cos(pitch));
    if (!throwIt) vel.applyAxisAngle(THREE.Object3D.DEFAULT_UP, (Math.random() - 0.5) * 2);
    const d = spawn(id, pos, vel, ammo, yaw + Math.PI / 2, a);
    ev('weapon:dropped', { actor: a, id });
    return d;
  }
  // inHand (player): put it in hand; a walk-over pickup only does when it is a primary and the pistol is in hand
  function give(a, d, inHand = false) {
    const k = kitOf(a), slot = slotOf(d.id);
    k[slot] = d.id; remove(d);
    if (a.isPlayer) ctx.weapon?.take?.(d.id, d.ammo, inHand || (slot === 'primary' && slotOf(ctx.weapon?.current) === 'secondary'));
    else { a.setWeapon?.(k.primary || k.secondary); if (d.ammo?.mag != null) a.mag = Math.min(a.mag, Math.max(1, d.ammo.mag)); }
    ev('weapon:pickup', { actor: a, id: d.id });
  }
  const canTake = (a, d) => !(d.from === a && ctx.time < d.fromUntil);
  const near = (a, d, r) => Math.hypot(a.position.x - d.g.position.x, a.position.z - d.g.position.z) <= r && Math.abs(a.position.y - d.g.position.y) < 1.6;

  // player: drop key (X), use key (E) = swap for the weapon in the crosshair
  function playerDrop() {
    const p = ctx.player, k = kitOf(p), id = ctx.weapon?.current;
    if (!p?.alive || !id || ctx.grenades?.busy || ctx.shop?.open) return;
    const other = slotOf(id) === 'primary' ? k.secondary : k.primary;
    if (!other) { ev('hud:toast', { text: 'Impossible de lâcher votre seule arme' }); return; }
    if (!dropFrom(p, id, true)) return;
    ctx.weapon?.selectSlot?.(slotOf(other));
  }
  function aimed() {
    const p = ctx.player; if (!p?.alive) return null;
    const cam = ctx.camera; cam.getWorldPosition(_v); cam.getWorldDirection(_d);
    let best = null, bs = 0.86; // ~30° cone around the crosshair
    for (const d of list) {
      if (!d.rest || !near(p, d, SWAP_R) || !canTake(p, d)) continue;
      const to = d.g.position.clone().sub(_v); const dist = to.length(); to.divideScalar(dist);
      const s = to.dot(_d) + Math.min(0.06, 0.25 / Math.max(0.5, dist));
      if (s > bs) { bs = s; best = d; }
    }
    return best;
  }
  function playerSwap(d) {
    const p = ctx.player, k = kitOf(p), slot = slotOf(d.id), cur = k[slot];
    if (cur) {
      // keep the ammo of the weapon being dropped (the one in hand, or the one put away in that slot)
      dropFrom(p, cur, false);
    }
    give(p, d, true);
  }

  addEventListener('keydown', e => {
    if (e.repeat || ctx.paused || !enabled()) return;
    if (e.code === 'KeyX' && game.cmode && ctx.player?.alive && (game.phase === 'live' || game.phase === 'freeze')) playerDrop();
    if (e.code === 'KeyE' && ctx.player?.alive && !/^Maintenir/.test(game.useLabel || '')) { const d = aimed(); if (d) playerSwap(d); }
  });

  // ------------------------------------------------------------ hooks
  ctx.events?.on?.('round:start', clear);
  ctx.events?.on?.('actor:killed', ({ victim } = {}) => {
    if (!victim || !enabled()) return;
    const k = kitOf(victim), id = k.primary || k.secondary;
    if (id && dropFrom(victim, id, false)) victim.model?.hideWeapon?.();
  });

  let botT = 0;
  function update(dt) {
    for (const d of list) { step(d, dt); d.w.showLod(dist2(d) < NEAR_LOD * NEAR_LOD); }
    const p = ctx.player;
    if (!enabled()) { prompt.show(null); return; }
    // player: walk over a weapon whose slot is empty
    if (p?.alive) {
      const k = kitOf(p);
      for (const d of list) if (d.rest && !k[slotOf(d.id)] && canTake(p, d) && near(p, d, PICK_R)) { give(p, d); break; }
      const a = aimed();
      prompt.show(a ? `Ramasser ${nameOf(a.id)}${k[slotOf(a.id)] ? ` (lâcher ${nameOf(k[slotOf(a.id)])})` : ''}` : null);
    } else prompt.show(null);
    if (!game.cmode) return; // elsewhere the bots keep the weapon they were dealt: the mix stays varied (bots/arms.js)
    // bots: take a weapon lying at their feet if the slot is empty or it is clearly better (price), outside a fight
    if ((botT += dt) < 0.4) return; botT = 0;
    for (const b of ctx.bots?.list || []) {
      if (!b.alive || b.frozen || !list.length) continue;
      if (b.target && ctx.time - (b.targetSeenAt ?? -99) < 2) continue;
      const k = kitOf(b);
      for (const d of list) {
        if (!d.rest || !canTake(b, d) || !near(b, d, BOT_R)) continue;
        const slot = slotOf(d.id), cur = k[slot], W = ARSENAL[d.id];
        if (cur && (ARSENAL[cur]?.price ?? 0) + 400 > (W?.price ?? 0)) continue;
        if (cur) dropFrom(b, cur, false);
        give(b, d); break;
      }
    }
  }

  return { list, spawn, clear, update, dropFrom, give, playerDrop };
}

// "E  Ramasser …" prompt under the crosshair
function makePrompt(key) {
  const el = document.createElement('div');
  el.className = 'nv-hud nv-pickup';
  el.innerHTML = '<style>.nv-pickup { position: fixed; left: 50%; top: calc(50% + 46px); transform: translateX(-50%); z-index: 6; pointer-events: none;'
    + ' display: none; align-items: center; gap: 8px; padding: 5px 12px; background: rgba(6, 11, 18, .72); font-size: 14px; letter-spacing: .12em;'
    + ' font-weight: 700; color: #fff; white-space: nowrap; } .nv-pickup.on { display: flex; } .nv-pickup kbd { font-family: var(--f-num);'
    + ' border: 1px solid rgba(255,255,255,.6); border-radius: 3px; padding: 0 6px; } </style><kbd>E</kbd><span></span>';
  document.body.appendChild(el);
  const t = el.querySelector('span'), k = el.querySelector('kbd'); let last = null;
  return { show(text) { if (text === last) return; last = text; el.classList.toggle('on', !!text); if (text) { t.textContent = text.toUpperCase(); k.textContent = key(); } } };
}
