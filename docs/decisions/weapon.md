# Weapon module — decisions (status: DONE, 2 weapons + loadout picker, build green)
## Files
- index.js — createWeapon(ctx): WEAPONS defs, fire/reload/ADS/scope/bolt logic, spring-driven viewmodel anim; creates ctx.effects.
- viewmodel.js — NV-4 rifle + hands; exports Builder, getMaterials, makeMuzzle, addRightHand/addLeftHand, VM_PROJ.
- sniper.js — SR-8 bolt-action (bolt group + separate right hand that works it). scope.js — full-screen DOM/SVG scope overlay.
- loadout.js — freeze-time picker. effects.js — particles/tracers/decals/casings/mags/lights/explosion/shake. textures.js.
## Weapons (WEAPONS in index.js)
- rifle NV-4: auto 600 rpm, 30/90 (max 180, corpse +30), dmg 30, HS x3.34, falloff >25 m to 73 %, reload 2.1 / 2.5 s, ADS FOV 55.
- sniper SR-8: semi, bolt 0.82 s after 0.14 s settle (unscoped while cycling, rescopes if right click still held), 5/20 (max 30,
  corpse +5), dmg by bots.raycast part: head 300, torso/arms 150 (one shot), thigh 90, shin 70. Reload 2.6 / 3.3 s (+bolt if empty).
  Spread: hip 0.05 (+move), scoped 0.0005 (+move 0.03, air 0.08). Recoil 0.05 rad. Every shot is a tracer.
- Scope: ADS ramps FOV 75->40 (adsK<0.6) then overlay fades in and FOV -> 13 (scopeK = smooth(0.55,0.95,adsK)); viewmodel hidden
  when scopeK > 0.97; weapon.scoped when scopeK > 0.9. Thin black duplex reticle, 2 px dark-red centre dot, no glow.
- weapon.sensScale (read by core/player.js): rifle 1-0.3*adsK, sniper scoped 0.24.
## Loadout (loadout.js): the player's classes, see classes.md
- `weapon.carried` is set by resetForRound(): every mode must call it at round start and at each respawn of the player.
  `weapon.slots` = carried. Keyboard 1 / 2 and the wheel out of the picker switch slots, ammo kept in `weapon.ammo`.
- Ammo from corpses: walking over any corpse feeds the weapon in hand, whatever it is and whatever the dead carried (`loot`). Every weapon
  holds at least 3 corpses more than its starting reserve (`LOOTS`), once per death. Test: `scripts/weapons/ammotest.cjs`.
- Weapons on the ground (game/drops.js, `ctx.game.drops`, asked by Romain on 24 Dec 2026): in every mode except Zombies and Course aux
  armes the dead drop their weapon and E swaps yours for the one in the crosshair (~30° cone, 2.6 m), with the ammo it had. Kept until the next round / death
  (resetForRound), 24 at most. Bots do not pick weapons up. Test: `scripts/weapons/pickuptest.cjs`.
- The chosen kit and both pistols are built at load so that the loading screen prepares them.
- Test: `node scripts/weapons/loadouttest.cjs [outdir]` (dev server on :5199), all modes.
- Bots (bots/index.js assignWeapons on setup + round:start): per team 1 sniper (85 %), sometimes a 2nd (20 %). Bot.setWeapon(id),
  Bot.wstats = SNIPER | DIFFICULTY (SNIPER: 85 body / 150 head, 1 shot ~1.8 s, mag 5, reload 3 s, accurate at range, x0.7 < 8 m).
  Bot model shows a long-barrel scoped rifle (model.setWeapon). bots.raycast now returns `part`.
## Viewmodel
- Child of ctx.camera, own projection (VM_FOV 56° via VM_PROJ) + NDC z squeezed => never clips walls. vmWorld(obj) maps a
  viewmodel point into the world (tracer/casing/smoke start). Debug: weapon._base / _brot (current kit, Vector3).
- Springs: recoil, mouse sway, figure-8 bob, land dip, strafe roll, crouch cant, breathing, draw (0.55 s) on equip.
- Reload (reloadPose, reloadProgress): gun comes up and rolls right to show the magwell. Tactical: left hand grabs the HD mag,
  pulls it out and stows it, brings a fresh one, inserts, seats (0.6), back on the handguard. Empty: the mag drops free at 0.1
  (world mesh, per-weapon copy), hand fetches a fresh one, seats it, palm smacks it home (bolt release, gun jolt) or, SR-8,
  the right hand works the bolt. Audio cues 0.10 magOut / 0.58 magIn / 0.69 charge (empty only, not the sniper).
  Sniper bolt: lift, back (casing ejected at 0.42), forward, lock; gun cants, right hand rides the knob.
- HD fit (hdskin.js VM_FIT, measured on side views of weapons.glb with scripts/weapons/lab): per weapon the left palm point
  (underside of the handguard / pump), the sight line [rear, front] and the magazine box. index.js fitKit: ADS turns the gun
  so the sight line is the view axis (front post on the crosshair), eye `adsEyeGrip` behind the grip (0.13, pistols 0.3,
  >= 8 cm from the rear sight); the reload path (mag grab point, pull / insert distances) comes from the split HD mag.
  Pistols whose model has only the base plate (M50) keep the procedural mag body (procMag). Tiny loose blocks sticking out of a
  model sideways are dropped at load (M50). Weapon light moved under the HD handguard.
- SR-8 = `sniper.glb` (scripts/gfx/sniper_hd/build.mjs, Poly Haven CC0, textured, own wear: no wearHD), loaded next to weapons.glb. Named meshes: `mag`, `bolt_handle` (turns + slides, vm.bolt), `bolt` (slides,
  vm.boltTail). Points in the model's own axes (hdskin.js NAMED: grip, palm, sight, bolt axis, knob); K.KNOB shifts the bolt hand to
  the real knob. Glass is a plain blend, never `transmission` (it redraws the scene). Gun = 3.6 % of the screen at the hip (was 16 %).
- P9, Frelon, Vega, Brisant, Enclume, C-2, KR-7, SR-3 = `arsenal.glb` (scripts/gfx/arsenal_hd: prepare.py in Blender, then pack.mjs;
  CC0 sources, 1k textures, materials `tx_*` without wearHD). Same principle as the SR-8: named meshes, points in the model's own axes
  (hdskin.js NAMED). `slide` / `charger` go into the kit's charger group and `pump` into its pump group, so shots, reloads and
  pumping really move them. GLTFLoader numbers repeated node names (`mag_1`): always go through partName(). weapons.glb keeps only NV-4, G45
  and M50; if arsenal.glb or sniper.glb is missing, those weapons show their procedural kit. The C-2 shares the NV-4's
  source rifle: kept apart by its sand furniture, short barrel without sight tower and red-dot sight (`dot`).
- `def.feel` (index.js FEEL): per-weapon look lag, walk bob, strafe roll, recoil shove, draw time, aim speed. SR-8 only for now.
- Spectator FPS view (hud/fpview.js) skin their own viewmodels the same way (skinViewmodel + aimFit): same HD
  weapon, hands and sight picture as the player's.
- Arms and hands: `arms.js`, the `Arms` mesh of the player's side (soldiers/), IK to the points of hdskin.js, fingers by grip type (soldiers.md).
  `ANCHOR.straight` / `ANCHOR.pull` for straight stocks and side magazines. `handdata.js` gloves = fallback if the soldiers do not load.
- HD guns: `wearHD` (hdskin.js) adds worn edges, scratches, uneven gloss and dust in the shader, wood gets a grain. No texture.
- Checks: `node scripts/weapons/vmlab.cjs outdir [ids]` (lab page, no map, ~15 s per weapon: hip, ADS, reload frames, sheet_<id>.png;
  TAC=1 tactical reload), `node scripts/weapons/vmshots.cjs` (same in the real game, slow under swiftshader).
## API (contract + extras)
- name, current ('rifle'|'sniper'), mag, magSize, reserve, reloading, reloadProgress, spread, aiming, adsK, scoped, cycling,
  sensScale, equip(id, switched), resetForRound(), startReload(), canFire(), fire(), defs, viewmodel, effects.
- Events: 'weapon:fire' {origin, dir, weapon}; 'weapon:hit' {actor, headshot, killed, point, weapon}; 'weapon:reload' {empty, weapon};
  'weapon:bolt'; 'weapon:dryfire'; 'weapon:equip' {id, name, switched}; 'weapon:ammo' {amount, from}.
- Audio (audio/): 'sniper' / 'sniperEnemy' shots, 'bolt' cycle; bot shots pick the sound from actor.weapon.
## ctx.effects
- impact, blood, tracer, muzzleFlash(pos, dir, {player}), explosion; extras smoke, casing, dropMag, shake, clear (on 'round:start').
- Impact : jet de poussière, nuage qui reste en suspension et éclats qui rebondissent, teintés selon la matière (`DUST`).
## TODO / ideas
- HUD prompt still says "CLIC D RECHARGER" (reload is R now) — HUD owner.
## Lampe torche (flashlight.js, Ops de nuit)
- F bascule la lampe (allumée à chaque début de manche, éteinte à la mort). N'existe que la nuit (`'world:night'`).
  `E` seul pose/désamorce désormais (F était un doublon de E dans input.js).
- Un SpotLight sans ombre (angle 0,36 rad, pénombre 0,5, portée 36 m, légèrement plongeant) enfant de la caméra, placé devant la bouche du
  canon (sinon il éclaire l'arme par derrière). Toujours présent la nuit (intensité 0 éteinte) : pas de recompilation.
- Petit boîtier + lentille sous le garde-main du fusil et du fusil de précision (matériaux du viewmodel).
- `ctx.player.lampOn` est lu par les bots (une lampe allumée se voit de loin) ; événement `'flashlight' {on}`.
## Treize variantes (Romain, 27 déc. 2026 : « plusieurs armes dans le même style », « 1 ou 2 armes par catégorie »)
- Fusils faucon (F-9, bullpup 857 cps/min) et mistral (MK-6, 7.62, 45 de dégâts, 20 coups) ; PM guepard (stable) et rafale (50 coups, chargeur
  sur le dessus) ; précision orage (DM-10, semi-automatique) et colosse (SR-12, .50, tue aussi dans les jambes, lent) ; lourdes tonnerre (calibre 12
  semi-automatique à chargeur) et rempart (boîtier de 75) ; pistolets guepe (automatique) et lynx (point rouge). Réglages de Claude, dans arsenal.js.
- vipere : demandée par Romain, dessin de la MP7, débloquée au niveau maximum avec « de très belles statistiques » : 28 de dégâts, 952 cps/min,
  40 coups, recul le plus faible des PM. Sa poignée avant fait partie du modèle (`foregrip`, donc pas d'accessoire poignée) et son chargeur est dans la
  poignée pistolet (`gripMag` : main de rechargement des pistolets).
- trident et murene (Romain, 28 déc. 2026 : un fusil d'assaut et une mitraillette « en tir à rafale, 3 balles par 3 balles ») : champ `burst: { shots, pause }`,
  `interval` = écart entre les balles d'une rafale. Un clic tire la rafale entière, garder le doigt appuyé les enchaîne, un sprint ou un rechargement la
  coupe. Le Trident tue d'une rafale au corps jusqu'à 30 m, sinon il faut attendre la suivante ; la Murène en demande deux, plus rapprochées.
  Les bots tirent les mêmes rafales (`salvo` dans bots/bot.js) et `rpmOf` donne au menu la cadence pauses comprises.
- Modèles faits de zéro par `scripts/gfx/arsenal_hd/models.py` (Blender en module Python, ~8 min par arme sur 4 cœurs à plusieurs, textures 1280) puis `pack.mjs` -> `arsenal2.glb` ;
  un jeu de textures par arme (`tx_<id>`), UV sans recouvrement. Les points de NAMED se lisent directement dans les coordonnées du script.
- `models/index.js` KIT : elles s'animent sur le kit d'une arme proche. Rafale : `pull: [0, 1, 0]`, le chargeur sort par le haut. `chargeTravel: 0` = levier fixe au tir.
- Bots (bots/arms.js) : chaque visite tire 8 armes et 2 fusils à lunette parmi les 20, pour ne pas alourdir la mémoire vidéo.
- La Course aux armes garde ses 12 armes (règle de Romain).
## Balles qui traversent les corps (pierce.js)
- Demandé par Romain (30 déc. 2026) : « que les balles puissent traverser les adversaires comme sur Call of », pour faire des collatéraux. Réglages de Claude.
- Dégâts gardés après chaque corps : précision 85 % (Colosse 95 %), lourdes 75 %, fusils 65 %, M50 70 %, PM et pistolets 50 %, plombs 40 % (`through` sur une arme
  pour s'en écarter). Sous 30 %, la balle reste dans le corps ; sinon elle finit dans le mur derrière.
- Un allié, un engin (hélicoptère, RC-XD) ou un mur arrête la balle. Tir allié activé : un allié derrière un adversaire est blessé.
- `also` dans 'weapon:hit' : corps suivants d'un même tir, une seule touche pour la précision (HUD, carrière). Tirs du joueur seulement.
- Éliminations du même instant (balle, grenade) : points additionnés à l'écran (« +200 »), « TÊTE ×2 » si les deux le sont (Romain, 30 déc.). Pas d'annonce « collatéral » ni de bonus.
## Arsenal
- Le mode Compétitif (économie, boutique, gilet) a été retiré le 27 déc. 2026 à la demande de Romain : hors de la direction artistique. Ses armes sont restées ;
  prix, prime, pen et vitesse dans arsenal.js ne servent plus.
- arsenal.js : ARSENAL (rangeMod, dispersion/recul, plombs, pompe, recharge cartouche par cartouche,
  verrou, lunette, sons). Les defs avec `model` sont fusionnées dans WEAPONS ; NV-4 et SR-8 n'y prennent que
  la catégorie et l'emplacement. Kits construits à la demande (kitFor). models/ : pistol.js (P9, G45, M50), smg.js (Frelon, Vega),
  heavy.js (Brisant, Enclume), rifles.js (KR-7, C-2, SR-3) ; materials bois/olive/bronzé/alliage dans viewmodel.js.
- Emplacements 1 = principale, 2 = pistolet (molette aussi). Evts 'weapon:bolt' {pump}, 'weapon:shell'.
## Jouabilité (sprint, recul, cadence)
- Mouvement : constantes `MOVE` dans core/player.js, lissages en 1 - exp(-k dt) : mêmes vitesses à 30, 60 et 144 i/s.
  Course 5,6 m/s, sprint 7,1 (7 s d'endurance, arme baissée `sprintK`, ni tir ni visée), saut accepté 0,1 s après un bord et 0,13 s avant le sol.
- Recul : tirer la souris contre le recul consomme d'abord le recul ; la vue ne plonge plus sous la cible en fin de rafale.
- Clic mémorisé 0,16 s ; rechargement automatique si on garde la détente sur un chargeur vide ; dispersion circulaire, plus dense au centre.
## Couteau rapide (quickknife.js, tous les modes)
- Demandé par Romain (27 déc. 2026) : frapper au corps à corps sans ranger son arme. Touche `<` (`IntlBackslash`, modifiable), aussi la touche
  au-dessus de Tab (certains navigateurs Mac échangent les deux codes), boutons latéraux de la souris, R3 à la manette (maintenu : équipement létal).
- Main gauche au couteau, arme écartée à droite. Même portée et mêmes dégâts que le couteau de l'Infecté (`MELEE`) : un coup tue, un par seconde (`QUICK`).
  Annule un rechargement, bloque tir, visée et grenade 0,5 s. Couteau déjà en main (Infecté) : la touche donne le coup normal.
- Zombies : pris dans `horde.nearest`, ils ne sont pas dans `ctx.actors`. Course aux armes : une victime au couteau recule d'une arme, le tueur n'avance pas (gungame.md).
- Les bots ne s'en servent pas. Action de la partie : le coup est rejoué arme en main (hud/fpview.js). Test : `scripts/weapons/knifetest.cjs`.
