# World module — decisions (status: DONE v4 "Citadelle de Port-Cassis", full redesign for S&D, 20v20, build green)
- Theme: terraced Mediterranean harbour town at golden hour, up to 20v20, 160 x 120 m. Zero cost: procedural textures
  (textures.js) + one CC0 HDRI `public/assets/world/venice_sunset_1k.hdr` (LICENSES.md).
- Files: layout.js (cell grid, WALLS, spawns, sites, labels, NAV), terrain.js (levels, stairs, parapets, floorAt),
  buildings.js (facades, covered rooms, `buildWalls`), props.js (`createKit`: base props), kit2.js (`extendKit`: plants,
  street furniture, market, military, interiors), ship.js (landing ship), zones.js (`dressZones`: per-zone dressing),
  env.js (sky/sun/lights/post), build.js (Geo builder + shader patches), index.js (assembly + API).
## Layout v4 (why: v3 was ~70 % solid blocks with narrow corridors, few connectors, no interiors)
- Open streets around building islands instead of corridors cut in a block. 22 named zones (LABELS), one hero piece each.
- Levels: port 0 (ATK spawn z=+50, landing ship), mid floors +1.5 (Cour, café terrace, platform, B dock), town +3
  (site A, Médina, Corniche, Bastion, Jardins), perches +4.5 (A balcony, Médina kiosk), citadel +6 (DEF spawn z=-50).
- Lanes (interleaved, 4 routes per site): West = Montée -> Cour -> Escalier de l'Église (A). A-short = Halle -> Rue des
  Filets -> back alley -> Passage -> Maison A (A). Centre = Grand-Rue -> Place Ronde -> Grand Escalier -> Médina, then
  Galerie/cloister (A) or Corniche (B). East = Hangar -> Entrepôt yard -> gate (B), Tunnel -> yard, Quai Est (B).
- Rotations: Rue des Filets (west<->centre), Tunnel (centre<->east), Médina (A<->B for DEF), Jardins / Bastion from the citadel,
  Café back stairs x[-8,-6] z[2,4] (+1.5 -> +3: terrace / back alley -> Café -> Médina, a second way into mid that skips
  the Grand Escalier).
- Site A (-56,-12) r7, floor +3: church square, statue = default plant cover, balcony +4.5 overwatch, Maison A window.
  Site B (60,-6) r7, floor 0: shipyard, hull on slip + gantry crane, dock +1.5, Corniche +3 overwatch.
- Timings (run 5 m/s): DEF->A 17 s, ATK->A 18 s, DEF->B 18 s, ATK->B 19 s. Sightlines broken every 25-35 m.
- Rooms (covered cells 'c' 0, 'e' +1.5, 'C' +3, ceiling 3.6 m): Halle, Hangar, Criée, Tunnel, Atelier, Café, Maison A, Galerie.
  `WALLS` = thin walls (0.3 m) `{m?, ax, p, a, b, y, open:[[t0,t1,'win'|'door'|'gate']]}`: windows (sill 1.0, head 2.3) are
  shoot-through but not walkable (sill collider navH 1), doors 2.4, gates 3.1.
## Terrain format (for bots / HUD)
- 2 m cell grid (layout.js `CARVES`, applied in order over solid '#'): '.' 0, ';' +1.5, ',' +3, '=' +4.5, ':' +6,
  'c'/'e'/'C' covered, '^v><' stairs (rising dir). Stair low/high come from the neighbour cells.
- No slopes: stairs = one AABB per step, 0.3 m risers. Drops > 1.6 m get a parapet (physics + nav wall).
- Drops <= 1.6 m have no railing: jump up (apex 1.18 + 0.45 step-up), drop freely. Nav-only walls, so the grid sends bots
  by the stairs; the bots module adds its own jump/drop links on top (see bots.md). Jump spots: café terrace, A balcony,
  Médina kiosk, Entrepôt platform, B dock.
- `world.nav.floorAt(x,z)` -> floor height (stairs interpolated per step), null inside buildings.
- Props: `P(fn)` lifts a point prop on `floorAt(x,z)`; rect props lift on their centre. A point exactly on a building
  edge returns null -> keep props >= 5 cm off walls.
## API (ctx.world)
- spawns.ATK/DEF: 20 each (two rows, up to 20v20), `pos.y` = floor height. bombSites: {name, center (y = floor), radius}.
- nav: {routes, holds, chokes, colliders, floorAt, grid:{x0,z0,w,h,cell,rows}}. routes[site] = ATK->site polylines [x,z];
  holds[site] = {x,z,yaw}, 11 per site; 18 chokes. All points checked walkable + physics-walked (Playwright test).
- nav.colliders / minimap.colliders: Box3 with min.y=0 and max.y = height ABOVE THE LOCAL FLOOR (terraces/steps excluded,
  overhead masses excluded). Use them with the 2D NavGrid as before; use floorAt for eye heights in LOS/aim.
- physics colliders are absolute (terrace blocks are solid 0..level). Sea wall z=56.2 invisible.
- update(dt), render() (call instead of composer.render), resize(w,h), setQuality('low'|'high'), sun, quality.
## Lighting / readability
- Exposure 1.22, hemi 0.95, env 0.6, FogExp2 0.0022, plus a warm bounce light opposite the sun; grade = soft vignette
  0.2 + 2.5 % shadow lift. Shaded streets stay readable; silhouettes pop against bright plaster.
## Perf
- Geometry merged per material (~22 draw calls for the static world) + instanced crates/barrels/bags. v4: 659 physics
  colliders, 469 nav colliders (bots cost is dominated by model posing, not by colliders: see bots.md).
- Shadows cached (`shadowCache.js`): shadowMap.autoUpdate=false; static bake once (and on quality change) with dynamic
  casters hidden, then copied (64 MB at 4096). HIGH refreshes every 2nd frame WITHOUT clearing: a restore caster (first
  scene child, depthFunc Always, gl_FragDepth) copies the bake back over the light-space rectangles of every dynamic
  caster's bounding sphere (last refresh + this one), then soldiers/bomb draw on top. LOW never refreshes. Anything that
  moves and casts must NOT carry `userData.static` (everything present when createWorld ends is flagged static).
  `scene.userData.passHooks` (fn(mode: 'shadow'|'ao'|null)) are called around the shadow refresh and the AO pre-pass
  (soldiers use them to draw cheaper LODs there).
- GTAO at ~0.75x the CSS resolution (setSize wrapper in env.js). Dynamic resolution on HIGH/HiDPI (index.js `DR`).
- Debug/bench handles: `world.post` (composer + passes), `world.shadows` (cache). See docs/PERF.md and scripts/perf/.
- Pixel ratio: LOW 1.0, HIGH min(dpr,1.5). Shadow map 2048/4096. GTAO + bloom + dust on HIGH only.

## Ops de nuit (night.js)
- `world.setNight(on)` / `world.night`, choisi dans le menu (« Ambiance »), émet `'world:night' {on}` ; combinable avec tous les
  modes : seuls l'éclairage, le ciel et l'étalonnage changent (géométrie, colliders, carte d'ombre en cache identiques).
- Lune = le soleil existant atténué (0,22, bleuté), même direction → la cuisson d'ombre reste valable. Hémi 0,07, env 0,04,
  rebond 0,03, exposition 1,0, brouillard 0x0b1020 densité 0,016. Dôme de nuit (dégradé, étoiles, lune) : 1 draw call.
  Étalonnage : `uNight` (noirs bleutés, moins de relèvement, vignette + grain un peu plus forts). Poussières masquées.
- Sources ponctuelles crédibles : les lampadaires (`lamp`) et lanternes (`lantern`) déjà posés sur la carte (34 points).
  Leurs ampoules émissives passent à 5 (bloom). Un nombre FIXE de PointLights (HAUTE 8, BASSE 4, sans ombre) est
  réattribué à ~10 Hz aux luminaires les plus proches de la caméra, avec fondu avant la passation (pas de pop). Tous les
  luminaires gardent une flaque de lumière additive au sol (1 draw call instancié), atténuée quand la vraie lumière est là.
- `world.litAt(pos)` 0..1 (lu par la perception des bots), `world.noAO` (les faux volumes de lumière y sont ajoutés).
- Coût : le nombre de lumières change seulement au basculement (menu) et au changement de qualité → recompilation des
  shaders, préchauffée par main.js sur `'world:night'`. En jeu : +8 lumières ponctuelles (HAUTE) + 1 spot joueur + 3 spots
  des lampes de bots, +3 draw calls (dôme, flaques, faisceaux + reflets des bots = 2).

## Citadelle seule (v7, décembre 2026)

À la demande du joueur, la carte revient au format de la Citadelle : 160 × 120 m (x[-80,80], z[-64,56]), avec les 3 voies (gauche → site A, centre Place Ronde → Médina, droite → site B). L'extension Vieille-Ville / Gare (sites C et D, insertions ouest / est, 4 sites) est retirée : `grand.js` ne garde que la paire A/B (exports conservés pour un seul chemin de code), `grandZones.js` est supprimé, le menu ne propose plus de choix d'objectifs. Les petits objets destructibles évitent désormais les routes et passages des bots. Le décor photoréaliste (kit Blender, scripts/gfx/street) remplacera ensuite l'habillage procédural.

## Réalisme : détail au sol et sur les murs, brume, collisions (`hddetail.js`, décembre 2026)
- Tout se fait au chargement, sans toucher à `map.glb` ni `props.glb`. `buildGroundMask` (texture RG à 0,25 m : distance au
  mur, hauteur du sol) sert au shader du sol (`surfaceFX` de hdmap.js : sable au pied des murs, joints, salissures) et au semis.
- Gravats, éclats, planches, papiers, douilles, herbes et feuilles des haies : fusionnés par dalle de 20 m, dessinés à moins
  de 42 m (~85 k triangles et ~12 appels par image). Haies (cœur sombre) et tentes kaki : un maillage toujours dessiné.
- Impacts, affiches, graffitis, fissures : 1 appel instancié. Atlas d'origine fait par `scripts/gfx/detail/atlas.py`, positions
  calculées dans le jeu par `scripts/gfx/detail/place.cjs` (à relancer, avec le serveur de prévisualisation, si des façades
  bougent) vers `detail.json`. Ombres de contact sous les objets : 1 appel instancié (les objets HD sont hors de l'occlusion).
- `sunHaze` (env.js) modifie les morceaux de shader de brouillard de three : brume chaude vers le soleil, plus dense au sol.
  Les couleurs multiplient celle du brouillard de la scène : nuit et météo restent valables.
- `world.surfaceAt(p)` : 'metal' | 'wood' | 'dirt' | 'concrete', utilisé par les pas.
- Collisions : une boîte par volume visible (colonnes des arcades, capot et cabine des voitures, pente des tentes, tronc des
  arbres, battant ouvert des conteneurs). Boîte pleine `navOnly` quand les bots doivent contourner l'ensemble.
  Contrôle : `node scripts/maps/collisions.cjs 4173 40` (décor traversable, murs invisibles). La limite du quai (z = 56,2)
  ressort comme invisible : c'est voulu.
## (historique) Grande carte « Port-Cassis » (v5, chantier Immersion R&D — voir aussi docs/DECISIONS.md)
- Grille étendue à x[-176,176] (GX0 -176, GW 176) ; la Citadelle v4 est inchangée au centre. `grand.js` = données de
  l'extension (carves, ROOMS → murs générés, sites, insertions, postes, objectifs, régions), `grandZones.js` = décor.
- Vieille-Ville (ouest) : 3 terrasses (+3 Haute-Ville, +1,5 Marché, 0 port de pêche), ruelles de 1 à 2 cellules, voûtes
  ('C'), Placette du Puits, Maison du Notable (+3), Café du Marché et Atelier (+1,5), Remise et Saurisserie (0).
  Site D = Place du Marché (-136, 10), fontaine au centre, kiosque, étals. Liaisons : Rue Haute → Jardins, Rue de
  l'Église → site A, Rue du Marché → Cour des Pêcheurs, quai.
- Gare (est) : quai et cour de fret, entrepôts (pièces 'c'), faisceau de 5 voies, 3 quais +1,5 coupés par le passage à
  niveau (Avenue de la Gare), trains de fret de 13 m (conteneurs, trémies, citernes, plats ; châssis solide, on passe
  entre les wagons), auvents sur poteaux, Hall de la Gare = cellule 'H' (plafond 7 m, `HALL_CEIL`, fenêtres et portails
  ×1,9 en hauteur). Site C = quai central (140, 0). Liaisons : Bastion (escalier), chantier naval, Quai Est, quai.
- ROOMS : `{ch, x0,x1,z0,z1, y, m?, sides:{N|S|E|W: [[centre, 'door'|'win'|'gate']]}}` → carve couvert + un mur mince par
  côté listé (WALLS acceptent `ceil`). Ne lister que les côtés qui donnent sur une rue (sinon la masse voisine ferme).
- Objectifs : `world.setObjectives(set)` change `bombSites`, `spawns` et cale la carte d'ombre sur `REGION` des sites actifs
  (densité de texels ≈ Citadelle seule pour 2 sites). Décalcomanies C/D ajoutées à l'atlas (A-D en 256 px).
- Coût mesuré : voir PR (draw calls inchangés : géométrie fusionnée par matériau).

## Cartes au choix : Barrage de la Gorge, Gare de Triage (`src/world/maps/`)
- Choix : `?carte=port|barrage|gare`, sinon `localStorage['nova.map']`, sinon Port-Cassis (`maps/index.js` : `MAP_ID`, `ALT`).
  Le menu (Réglages > Carte) enregistre le choix et RECHARGE la page : tous les modules (grille nav des bots, minimap,
  ombres) sont construits une seule fois pour la carte chargée. `world.mapId / mapName / mapShort / mapText`.
- Même chaîne que Port-Cassis : `layout.js`, `grand.js`, `storeys.js`, `breakables.js` prennent les données de `ALT`
  (CARVES, ROOMS, HOUSES, SITES, SPAWNS, NAV, CTF, LABELS, BREAKABLES, styleAt) ; `index.js` appelle `ALT.dress(K)` au
  lieu du port / des quartiers, sans mer. Objectifs : A/B seulement (`OBJECTIVES[2]`), la ligne « Objectifs » est masquée.
  `coreBounds = bounds` (Zombies / Mêlée / caméra du menu sur toute la carte). Cases 'X' = bordure pleine (falaise / mur).
- Barrage (160 x 128 m) : lit 0 (eau peu profonde), rives +3, pont bas +4,5, pont haut +7,5, couronnement +10,5. Les ponts
  sont des seuils pleins avec escaliers sur les 4 faces : la rivière reste une voie et tout franchissement est sur la grille
  des bots. ATK rive sud-ouest, DEF couronnement. A = cour de l'usine (+3), B = pied du barrage / salle des turbines (0).
  Zombies : sortent de la rivière (bord sud, comportement par défaut).
- Gare (160 x 128 m) : tranchée 0, sol +3, quais +4,5, viaduc +10 de bout en bout avec 3 arches (cases 'A' +3 sous un
  tablier). `ALT.DECK = {A: 10}` : terrain.js ne pose pas de parapet entre viaduc et arche (mur nav seul) ; le joueur
  passe sur le tablier, les bots voient 4 tronçons de viaduc. `world.nav.floorAt(x, z, y)` rend 10 sur le tablier.
  ATK rue du Fret (sud), DEF hall de la gare. A = poste d'aiguillage (+3), B = fosse du dépôt (0, reliée à la tranchée).
  Zombies : `world.zombieShore` (points dans la tranchée) remplace le bord sud.
- Tests : `scripts/maps/maptest.cjs <carte>` (routes, tenues, voies CTF, spawns sur la grille et reliés),
  `scripts/maps/modetest.cjs <carte> [s]` (R&D, CTF, Zombies, Mêlée simulés), `scripts/maps/shots.cjs <carte> <dossier>`.

## Météo (`weather.js`) — DÉGAGÉ / PLUIE / ORAGE / BROUILLARD
- `world.setWeather(k)` ('clear'|'rain'|'storm'|'fog'), `world.weather.kind`, `world.visibility` (m : 120 pluie, 95 orage,
  48 brouillard, ∞ dégagé ; plafonne la vue des bots, `bots/bot.js` perceive). Émet `world:weather` (main.js re-préchauffe les shaders).
- Se combine avec la nuit : instantané de l'éclairage de base (soleil, hémi, env, exposition, brouillard) pris après chaque
  bascule jour/nuit (`weather.onNight`), météo appliquée par-dessus. Aucune recompilation : uniforms / intensités / scalaires.
- Ciel couvert = fond uni couleur du brouillard (dômes masqués). Sol mouillé : rugosité ×0,5 et albédo ×0,8 sur pierre,
  enduit, béton, toits, bois, métal, sol.
- Pluie : 1 draw call de traînées instanciées (9 000 HAUTE/MOYENNE, 3 500 BASSE), ancrées au monde dans une boîte de 44 m
  autour de la caméra ; coupées sous les toits / auvents / dans les maisons par une carte de hauteurs des colliders
  (0,5 m, Float32, construite au 1er usage, lue dans le vertex shader). Éclaboussures (HAUTE) : 1 draw call, 900 couronnes
  posées sur la même carte. Orage : éclairs (pic hémi + fond) toutes les 7–21 s, `weather:thunder {delay, dist}` pour le son.
- `world.weather.covered` (0..1, caméra sous un toit) : le son de pluie baisse à l'intérieur.

## Éléments destructibles légers (`debris.js`)
- Jarres (112), pots (74), caisses légères (80) générés au chargement (graine fixe) contre les murs hauts (> 2,4 m) :
  rue libre ≥ 3,2 m devant, ≥ 6 m des spawns / postes / sites / socles CTF, ≥ 2,2 m des portes cassables, sol plat.
- Jarre / pot : 1 balle ; caisse : 45 PV. Explosion de la bombe : rayon 12 m. Éclats (600 max, 1 draw call) qui rebondissent
  sur le sol et s'écartent du mur. `world:debris {kind, sound, position}` (son). Tout revient à `round:start`.
- Rendu : 2 `BatchedMesh` (argile, bois), culling par objet, pas d'ombre portée (carte d'ombre cuite). Mesuré : +4 draw
  calls et +32 k triangles par image (couleur + AO).
- Physique : boîte déplacée à y = −1000 quand l'objet casse (pas de reconstruction de la grille, indexée en XZ). Le collider
  de nav reste (les bots contournent les éclats ; ni re-nav ni minimap à refaire).
- Qualité MOYENNE (nouvelle) : bloom, ombres 4096 + ombres des soldats, pr ≤ 1,25, sans AO. `world.setRenderScale(0.5..1)`.
