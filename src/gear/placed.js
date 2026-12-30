// Equipment left on the ground: Claymore (mine with two beams) and detector (shows the opponents around it on the maps of its
// side). Player and bots alike. ctx.gear = { place(actor, kind), spot(actor), list, seen(actor), update(dt), clear() }.
// Placing from the hand: src/grenades. Counts and texts: items.js. See docs/decisions/classes.md.
// Events: 'gear:placed' {actor, kind, pos}, 'gear:tripped' {pos}, 'gear:broken' {actor, kind, pos}, 'gear:ping' {pos, owner, found};
// the blast of a Claymore is a 'grenade:frag' {pos, thrower, kind: 'claymore'}, like every small explosion.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { friends, foes } from '../core/teams.js';
import { PERK } from './perks.js';
import { wound } from '../game/targets.js';

export const CLAYMORE = { arm: 1, delay: 0.25, reach: 2.4, half: 0.5, radius: 5.5, core: 3, damage: 160, back: 1.3, each: 2 }; // s, s, m, cos of the half angle, m, m, HP, m, per owner
export const SENSOR = { life: 60, radius: 14, every: 1.5, shown: 1.7, each: 1 };
const MAX = 32; // on the whole map (40 v 40)
const COL = { ours: 0x4fd8ff, theirs: 0xff3b30 };

// ---------------------------------------------------------------- models: one draw call each, vertex colours
function paint(geo, hex) {
  const g = geo.index ? geo.toNonIndexed() : geo, c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const at = (g, x, y, z, rx = 0, rz = 0) => g.rotateX(rx).rotateZ(rz).translate(x, y, z);
// curved plate, its bulging side towards -z (the enemy)
function plate(w, h, d, y) {
  const g = new THREE.BoxGeometry(w, h, d, 12, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 2.6 * p.getX(i) ** 2);
  g.translate(0, y, 0); g.computeVertexNormals(); return g;
}
function claymoreGeometry() {
  const parts = [paint(plate(0.23, 0.115, 0.034, 0.125), 0x4c5634), paint(plate(0.205, 0.088, 0.006, 0.125).translate(0, 0, -0.018), 0x3b4428)];
  for (const y of [0.1, 0.125, 0.15]) parts.push(paint(plate(0.17, 0.007, 0.004, y).translate(0, 0, -0.023), 0x6f7a50)); // raised lines on the face
  for (const s of [-1, 1]) {
    for (const z of [-1, 1]) parts.push(paint(at(new THREE.CylinderGeometry(0.0035, 0.0035, 0.085, 6), s * 0.075, 0.034, 0.014 + z * 0.02, z * 0.5), 0x23261d)); // scissor legs
    parts.push(paint(at(new THREE.CylinderGeometry(0.008, 0.008, 0.022, 8), s * 0.07, 0.19, 0.012), 0x8d9086)); // detonator wells
    parts.push(paint(at(new THREE.BoxGeometry(0.016, 0.014, 0.022), s * 0.098, 0.186, 0.018), 0x17181a)); // beam emitters
  }
  parts.push(paint(at(new THREE.BoxGeometry(0.03, 0.014, 0.012), 0, 0.189, 0.002), 0x23261d)); // peep sight
  return mergeGeometries(parts);
}
function sensorGeometry() {
  return mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.06, 0.075, 0.05, 18), 0, 0.03, 0), 0x3a4046), paint(at(new THREE.CylinderGeometry(0.076, 0.076, 0.012, 18), 0, 0.008, 0), 0x17191c),
    paint(at(new THREE.CylinderGeometry(0.026, 0.03, 0.03, 14), 0, 0.068, 0), 0x22262b), paint(at(new THREE.CylinderGeometry(0.0025, 0.0025, 0.15, 5), 0.045, 0.125, 0), 0x8d9086),
    ...[0, 2.094, 4.189].map(a => paint(at(new THREE.BoxGeometry(0.03, 0.008, 0.02), Math.cos(a) * 0.078, 0.006, Math.sin(a) * 0.078), 0x555c63)),
  ]);
}
const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 });
const GEO = { claymore: claymoreGeometry(), sensor: sensorGeometry() };
export const gearMesh = kind => new THREE.Mesh(GEO[kind], material);

const BEAM = 1.7; // m, drawn length: shorter than the reach, so that it reads as « do not come closer »
function beams() {
  const g = new THREE.BufferGeometry(), x = Math.sin(0.5) * BEAM, z = -Math.cos(0.5) * BEAM;
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.098, 0.186, 0, -x, 0.186, z, 0.098, 0.186, 0, x, 0.186, z], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 0, 0, 0, 1, 1, 1, 0, 0, 0], 3)); // fades out (additive)
  return g;
}

export function createPlaced(ctx) {
  const { scene, physics, events } = ctx, items = [], pool = { claymore: [], sensor: [] }, beamGeo = beams();
  const lampGeo = new THREE.SphereGeometry(0.008, 8, 6);
  const lit = Object.fromEntries(Object.entries(COL).map(([k, c]) => [k, {
    beam: new THREE.LineBasicMaterial({ color: c, vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }), lamp: new THREE.MeshBasicMaterial({ color: c }) }]));
  const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
  const shown = new Map(); // opponent -> { until, owner }: seen by a detector
  const ours = a => !!a && (a.isPlayer || friends(a, ctx.player));
  const chestOf = (a, out) => { out.copy(a.position); out.y += (a.height || 1.8) * 0.55; return out; };

  function model(kind) {
    const root = new THREE.Group(), body = gearMesh(kind); body.castShadow = body.receiveShadow = false; root.add(body);
    const lamp = new THREE.Mesh(lampGeo, lit.ours.lamp); lamp.position.set(0, kind === 'sensor' ? 0.088 : 0.2, kind === 'sensor' ? 0 : 0.012); root.add(lamp);
    const beam = kind === 'claymore' ? new THREE.LineSegments(beamGeo, lit.ours.beam) : null; if (beam) root.add(beam);
    root.visible = false; root.name = `gear_${kind}`; scene.add(root);
    return { root, lamp, beam };
  }
  for (const k in pool) pool[k].push(model(k)); // drawn behind the loading screen: no hitch at the first one
  const drop = it => { const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); it.m.root.visible = false; pool[it.kind].push(it.m); };

  // where it would stand: in front of the actor, on the ground he stands on. null = no room (ledge, wall in his face)
  function spot(a, dist = 0.85, yaw = a.yaw ?? 0) {
    _d.set(-Math.sin(yaw), 0, -Math.cos(yaw)); _o.copy(a.position); _o.y += 0.55;
    const wall = physics.raycast(_o, _d, dist + 0.25), d = wall ? wall.distance - 0.25 : dist; if (d < 0.2) return null;
    const pos = _o.clone().addScaledVector(_d, d), g = physics.raycast(pos, DOWN, 1.4);
    if (!g || g.normal.y < 0.7) return null;
    pos.copy(g.point); return { pos, yaw };
  }
  function place(a, kind, s = spot(a)) {
    if (!s) return false;
    const mine = items.filter(i => i.owner === a && i.kind === kind), each = kind === 'claymore' ? CLAYMORE.each : SENSOR.each;
    if (mine.length >= each) drop(mine[0]);
    if (items.length >= MAX) drop(items.find(i => !i.owner.isPlayer) || items[0]);
    const m = pool[kind].pop() || model(kind), side = lit[ours(a) ? 'ours' : 'theirs'];
    m.root.position.copy(s.pos); m.root.rotation.y = s.yaw; m.root.visible = true; m.lamp.material = side.lamp; if (m.beam) { m.beam.material = side.beam; m.beam.visible = false; }
    items.push({ kind, owner: a, team: a.team, pos: s.pos.clone(), yaw: s.yaw, fwd: new THREE.Vector3(-Math.sin(s.yaw), 0, -Math.cos(s.yaw)), t: 0, blow: null, next: 0.4, m, spotted: new Set() });
    events.emit('gear:placed', { actor: a, kind, pos: s.pos.clone() });
    return true;
  }

  // ---------------------------------------------------------------- Claymore
  const zombies = () => (ctx.game?.mode === 'zombie' ? ctx.game.zombie?.horde?.dots?.() || [] : []);
  // in the wedge in front of the mine, within r metres, on its floor, nothing in between
  function inFront(c, a, r, cos) {
    const dx = a.position.x - c.pos.x, dz = a.position.z - c.pos.z, d = Math.hypot(dx, dz);
    if (d > r || Math.abs(a.position.y - c.pos.y) > 1.6) return false;
    return d < 0.3 || (dx * c.fwd.x + dz * c.fwd.z) / d > cos;
  }
  const clear = (c, a) => { _o.copy(c.pos); _o.y += 0.3; _p.copy(a.position); _p.y += 0.5; return physics.lineOfSight(_o, _p) || physics.lineOfSight(_o, chestOf(a, _p)); };
  function blast(c) {
    drop(c);
    const p = c.pos.clone().addScaledVector(c.fwd, 0.15); p.y += 0.25;
    ctx.effects?.frag?.(p);
    events.emit('grenade:frag', { pos: p.clone(), thrower: c.owner, kind: 'claymore' });
    for (const k of physics.colliders.filter(k => (k.breakable || k.debris) && k.box.distanceToPoint(p) < 2.5)) events.emit('weapon:impact', { collider: k, point: p.clone(), dmg: 200, by: null });
    for (const a of [...ctx.actors, ...zombies(), ...ctx.targets.against(c.owner)]) {
      if (!a.alive || !(a.isZombie || foes(a, c.owner))) continue; // never the one who laid it nor his side
      const d = Math.hypot(a.position.x - c.pos.x, a.position.z - c.pos.z);
      if (!(inFront(c, a, CLAYMORE.radius, 0.3) || (d < CLAYMORE.back && Math.abs(a.position.y - c.pos.y) < 1.6)) || !clear(c, a)) continue;
      const dmg = CLAYMORE.damage * Math.min(1, 1 - 0.75 * (d - CLAYMORE.core) / (CLAYMORE.radius - CLAYMORE.core)), chest = chestOf(a, new THREE.Vector3());
      const killed = ctx.combat.applyDamage(a, dmg, c.owner, { fromPos: p.clone(), weapon: 'claymore', pen: 0.6, explosion: true });
      if (c.owner.isPlayer) events.emit('weapon:hit', { actor: a, headshot: false, killed, point: chest, weapon: 'claymore' }); else if (!killed) a.onHit?.(c.owner);
      wound(ctx, a, chest.clone(), chest.clone().sub(p).normalize());
    }
    ctx.effects?.shake?.(Math.max(0, 0.8 - ctx.player.position.distanceTo(p) / 24), 0.45);
  }
  // hit by a bullet or a blast: the mine goes off, the detector is lost
  function hit(it) {
    if (it.kind === 'claymore') { it.blow ??= 0.05; return; }
    const p = it.pos.clone().setY(it.pos.y + 0.06); drop(it);
    ctx.effects?.impact?.(p, new THREE.Vector3(0, 1, 0), 'metal'); events.emit('gear:broken', { actor: it.owner, kind: it.kind, pos: p });
  }
  function shot(o, dir) { // the bullet passes within 13 cm of it, nothing before
    for (const it of [...items]) {
      _p.copy(it.pos); _p.y += it.kind === 'claymore' ? 0.12 : 0.05;
      const k = _d.subVectors(_p, o).dot(dir); if (k < 0.2 || k > 200 || _d.addScaledVector(dir, -k).lengthSq() > 0.13 ** 2) continue;
      const w = physics.raycast(o, dir, k); if (!w || w.distance > k - 0.35) hit(it);
    }
  }
  events.on('weapon:fire', ({ origin, dir } = {}) => { if (items.length && origin && dir) shot(origin, dir); });
  const near = r => ({ pos } = {}) => { if (pos) for (const it of [...items]) { if (it.pos.distanceTo(pos) < r && physics.lineOfSight(_p.copy(pos).setY(pos.y + 0.2), _o.copy(it.pos).setY(it.pos.y + 0.2))) hit(it); } };
  events.on('grenade:frag', near(4)); events.on('strike:impact', near(5));

  // ---------------------------------------------------------------- detector
  function ping(s) {
    let found = 0;
    for (const a of ctx.actors) if (a.alive && foes(a, s.owner) && !ctx.perks?.hidden(a) && a.position.distanceTo(s.pos) < SENSOR.radius) { found++; shown.set(a, { until: ctx.time + SENSOR.shown, owner: s.owner }); }
    s.flash = 0.25; events.emit('gear:ping', { pos: s.pos, owner: s.owner, found });
    if (!found) return;
    // his bots close by turn towards the nearest one, as if called out (same as game/drone.js)
    for (const b of ctx.bots?.list || []) {
      if (!b.alive || b.target || !(b === s.owner || friends(b, s.owner)) || b.position.distanceTo(s.pos) > SENSOR.radius * 1.6) continue;
      let best = null, bd = Infinity; for (const [a, k] of shown) if (k.owner === s.owner && a.alive) { const d = a.position.distanceTo(b.position); if (d < bd) { bd = d; best = a; } }
      if (best) { b.lastKnown = best.position.clone(); b.lastKnownT = b.alertT = ctx.time; }
    }
  }
  // for the maps of the player
  const seen = a => { const k = shown.get(a); return !!k && k.until > ctx.time && ours(k.owner); };

  // an enemy bot that is not fighting may see the thing in time and shoot it from a distance (skill.dodge, like a grenade)
  function spotted(it) {
    for (const b of ctx.bots?.list || []) {
      if (!b.alive || b.target || it.spotted.has(b) || !foes(b, it.owner)) continue;
      const wary = !!ctx.perks?.has(b, 'demineur'), d = b.position.distanceTo(it.pos); if (d > (wary ? 14 : 9) || d < 3) continue;
      const eye = b.getEyePosition(new THREE.Vector3()); _p.copy(it.pos); _p.y += 0.12;
      if ((_p.x - eye.x) * -Math.sin(b.yaw) + (_p.z - eye.z) * -Math.cos(b.yaw) < d * 0.6 || !physics.lineOfSight(eye, _o.copy(_p).setY(_p.y + 0.1))) continue;
      it.spotted.add(b); if (!wary && Math.random() > (b.skill?.dodge ?? 0.5) * 0.45) continue;
      ctx.effects?.tracer?.(eye.clone().setY(eye.y - 0.2), _p.clone()); b.lastShotTime = ctx.time;
      events.emit('bot:fire', { bot: b, origin: eye.clone(), hit: false, target: null, end: _p.clone() });
      hit(it); return;
    }
  }

  function wipe() { for (const it of [...items]) drop(it); shown.clear(); }
  events.on('round:start', wipe); events.on('match:end', wipe);

  let scan = 0;
  return {
    list: items, place, spot, seen, clear: wipe,
    // on the player's maps: what his side has laid
    get usable() { return items.filter(i => ours(i.owner)); },
    update(dt) {
      if (!items.length) return;
      const poll = (scan -= dt) <= 0; if (poll) scan = 0.1;
      const horde = poll ? zombies() : null;
      for (const it of [...items]) {
        if (!items.includes(it)) continue; // taken away by the blast of another one
        it.t += dt;
        if (it.kind === 'sensor') {
          it.m.lamp.visible = (it.flash = (it.flash || 0) - dt) > 0;
          if (it.t > SENSOR.life) { drop(it); continue; }
          if ((it.next -= dt) <= 0) { it.next = SENSOR.every; ping(it); }
        } else {
          if (it.blow != null) { if ((it.blow -= dt) <= 0) blast(it); continue; }
          if (it.t < CLAYMORE.arm) continue;
          it.m.beam.visible = true;
          if (poll) for (const list of [ctx.actors, horde]) for (const a of list) {
            if (it.blow != null || !a.alive || !(a.isZombie || foes(a, it.owner)) || a.protectedUntil > ctx.time || !inFront(it, a, CLAYMORE.reach, CLAYMORE.half) || !clear(it, a)) continue;
            it.blow = CLAYMORE.delay + (ctx.perks?.has(a, 'rodeur') ? PERK.FUSE : 0); events.emit('gear:tripped', { pos: it.pos.clone() });
          }
        }
        if (poll && it.blow == null) spotted(it);
      }
    },
  };
}
