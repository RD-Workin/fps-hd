# Soldiers module — decisions & status
Status: DONE, v4 (Dec. 2026: redone from zero, nothing left of the v3 body). Files: `src/soldiers/index.js` (runtime), `hands.js` (hand and
finger poses), `ik.js`, `crowd.js` (far soldiers, instanced), `weapons3p.js`; first-person arms: `src/weapon/arms.js`.
Assets: `public/assets/soldiers/soldier_{atk,def}.glb` (7.8 + 6.9 MB, meshopt + KTX2). Licences: assets LICENSES.md, CREDITS.md.

## Models
- One artist-made, game-ready body per side from Microsoft Rocketbox (MIT): ATK desert camouflage soldier, DEF navy tactical officer.
  Same skeleton (DEF-* names), so clips, IK, hitboxes and crowd are shared; the clips are only in the attackers' file.
- Team = whole outfit + armband (`TEAM_COLORS`) painted in the texture. LODs ATK 14.9k / 6.2k / 2k, DEF 10.9k / 4.5k / 1.4k tris, one material.
- Build: `scripts/gfx/soldier4/build.py` (Blender as a Python module; needs a Rocketbox checkout and the UAL clips of the former
  soldier.glb, in git at 0c8684d) then `finish.mjs` (LODs, KTX2, meshopt).
- `Arms` mesh in each file: finer forearms and hands, first person only.

## API (drop-in for bots/model.js)
- `new SoldierModel(team, ctx)`: root, setTeam (half-time: swaps to the other side's body, both kept), setWeapon, reset, kill(fallYawLocal),
  pose(s), muzzle, hitbox proxies hips/spine/neck/arms/legs, isHD. `preloadSoldiers(renderer)`, `soldierAssets()`. Procedural model until loaded.

## Animation
- Legs: motion-captured clips, weights from speed, shared phase, strafe = hips twist. Upper body: bladed stance, aim pitch on 3 vertebrae,
  head kept on the target, weapon in a holder, 2-bone IK for both arms, recoil.
- Hands: a target = palm point, hand direction, palm normal, 15 finger bends (`CURL`), in the weapon's frame. Points come from hdskin.js
  (ANCHOR / VM_FIT), never per weapon here. `ANCHOR.straight`: hand on the stock's neck; `ANCHOR.pull`: way the magazine comes out.
- Reload by type: magazine (out, pouch, fresh one in), one round at a time (shotgun, bolt rifles), bolt and pump worked after each shot.
- Death: clip turned away from the killer, `armsOnGround` keeps elbows and hands above the floor, the weapon drops and lies flat.

## Performance
- LOD_DIST [10, 30] m scaled by tan(fov/2), shadows at LOD2, AO at LOD1 at most, pose rate by distance, crowd beyond 60 m when > 40 soldiers.
- 40v40 against v3: same draw calls for soldiers, near view 2.9M instead of 4.0M triangles, bots' CPU time not higher (cpu.cjs).
- Weapon shown = `setWeapon(id)`, always, even when weapons.glb arrives late; the crowd has one InstancedMesh per kind of weapon.
- Checks: `node scripts/gfx/soldier4/lab.cjs outdir shots.json` (vite on :5199), soldiers alone in any pose / weapon / reload step.
- Third-person weapons (weapons3p.js): the procedural first-person models without the hands nor the depth patch, scale 0.88, merged by
  material up close (< 10 m), a single vertex-coloured mesh beyond and for the shadow / AO passes. HDSoldier.setWeapon(id).
