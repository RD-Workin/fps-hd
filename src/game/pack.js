// Zombie pack (kill streak reward, game/streaks.js): COUNT zombies of the Zombies mode come out of the ground close to their
// owner and hunt his enemies for DURATION seconds, up the stairs and on the roofs too. Same models, same paths as in
// that mode (src/zombies): the horde and its models (50 MB) are only loaded once somebody gets close to earning it (`warm`).
// One pack at a time, whoever called it. Its enemies can shoot them down (game/targets.js).
import * as THREE from 'three';
import { foes } from '../core/teams.js';
import { createHorde } from '../zombies/index.js';

export const PACK = { COUNT: 10, DURATION: 35, SPEED: 7.6, HEALTH: 220, DAMAGE: 55, NEAR: 7, WARM: 5 }; // -, s, m/s, points, points, m, kills before the price at which the models are fetched

export function createPack(ctx) {
  const { events } = ctx; let horde = null, owner = null, until = 0, left = 0;
  const out = []; // zombies of the pack
  function warm() {
    if (horde) return horde.ready;
    horde = createHorde(ctx);
    for (const z of horde.pool) {
      z.mark = 'zombie'; z.melee = true; z.aimK = 1;
      z.takeHit = (amount, by) => {
        if (!z.alive) return false; z.health -= amount; z.onHit(); if (z.health > 0) return false;
        horde._kill(z, by); events.emit('target:down', { target: z, kind: 'pack', owner, attacker: by, pos: z.position.clone() }); return true;
      };
    }
    // compiled now rather than at their first picture
    horde.ready.then(() => { try { ctx.renderer?.compileAsync?.(ctx.scene, ctx.camera)?.catch?.(() => {}); } catch { /* compiled when drawn */ } });
    return horde.ready;
  }
  ctx.targets.add({ get list() { return owner ? out : []; }, raycast: (o, d, max, skip) => (owner && out.length && !skip(out[0]) ? horde.raycast(o, d, max) : null) });

  function bite(z, a, dmg) {
    if (ctx.game?.phase !== 'live' || !a.alive) return;
    const from = z.position.clone(); ctx.combat.applyDamage(a, dmg, owner, { fromPos: from, weapon: 'pack' }); a.onHit?.(z);
    ctx.effects?.blood?.(a.position.clone().setY(a.position.y + 1.2), new THREE.Vector3(a.position.x - from.x, 0.2, a.position.z - from.z).normalize());
    events.emit('pack:bite', { pos: from }); if (a.isPlayer) { ctx.effects?.shake?.(0.35, 0.12); a.addRecoil?.(0.03, (Math.random() - 0.5) * 0.08); }
  }
  // free ground around the owner, in the street (the pack climbs by itself)
  function spots(a) {
    const nav = ctx.bots?.nav, y = (x, z) => ctx.world?.nav?.floorAt?.(x, z) ?? 0, list = [];
    for (let i = 0; i < PACK.COUNT; i++) { const p = nav?.randomPointNear(a.position.x, a.position.z, PACK.NEAR, Math.random, 1, 24) || { x: a.position.x, z: a.position.z }; list.push({ x: p.x, y: y(p.x, p.z), z: p.z }); }
    return list;
  }
  return {
    zombies: out, warm,
    get owner() { return owner; },
    get loaded() { return !!horde?.loaded; },
    get active() { return !!owner && owner === ctx.player && until > ctx.time; },
    get timeLeft() { return Math.max(0, until - ctx.time); },
    duration: PACK.DURATION,
    can: a => !owner && !!horde?.loaded && ctx.streaks.ready('pack', a),
    get taken() { return !!owner; },
    get canLaunch() { return this.can(ctx.player); },
    launch(a = ctx.player) {
      if (!this.can(a)) { if (a.isPlayer && !owner && !horde?.loaded && ctx.streaks.ready('pack', a)) { warm(); events.emit('hud:toast', { text: 'La meute se prépare : réessayez dans un instant' }); } return false; }
      ctx.streaks.spend('pack', a); owner = a; until = ctx.time + PACK.DURATION; out.length = 0;
      for (const at of spots(a)) {
        const z = horde.spawn(0, { at, speed: PACK.SPEED, health: PACK.HEALTH, damage: PACK.DAMAGE, delay: Math.random() * 1.2 }); if (!z) break;
        z.owner = a; z.team = a.team; z.ffa = a.ffa; out.push(z);
      }
      left = out.length; events.emit('pack:launch', { actor: a, duration: PACK.DURATION, pos: a.position.clone() });
      return left > 0;
    },
    cancel() { if (!owner) return; horde.clear(); out.length = 0; owner = null; until = 0; events.emit('pack:end', {}); },
    update(dt) {
      if (!owner) return;
      if (until <= ctx.time || ctx.game?.phase !== 'live') for (const z of out) if (z.alive) { z.alive = false; horde._kill(z, null); }
      horde.update(dt, ctx.actors.filter(a => a.alive && foes(a, owner) && !ctx.perks?.has(a, 'angle')), bite);
      for (let i = out.length - 1; i >= 0; i--) if (!out[i].active) out.splice(i, 1);
      if (until > ctx.time && !out.some(z => z.alive)) until = ctx.time;
      if (!out.length) { owner = null; events.emit('pack:end', {}); }
    },
  };
}
