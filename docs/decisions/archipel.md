# L'Archipel (carte 4) : décisions

Très grande carte (180 × 180 m) faite pour le mode Escouade à 4 ou 8 équipes. Plan et style validés par le joueur (27/12/2026) sur maquette :
une vraie île de paradis en plein jour, des ponts entre voisins, un centre qui attire (colis), des murs de protection mais pas trop, de vrais
modèles plutôt que des cubes, uniquement des ressources gratuites.

## Plan (`src/world/maps/archipel.js`)
- Un huitième est écrit, les 8 symétries du carré font le reste : aucune équipe n'a une meilleure place. Cases de 1 m (`CELL` par carte, `layout.js`).
- Huit îles de base, quatre villages entre elles et le centre, quatre bancs de sable, le phare au milieu sur une terrasse à +3. Tout le reste est à 0.
- `BASES` (1 à 8 dans le sens des aiguilles : antenne, 20 départs), `FOUR` = 2, 4, 6, 8 (la même île tournée d'un quart de tour, jamais en miroir),
  `DROPS` : 8 points de colis. Le mode dessine les antennes et les colis : garder 2 m libres autour.
- Les modes à deux camps jouent des îles 6 (ATK) et 2 (DEF). Pas de bombe ni de drapeau ici.
- L'eau est hors jeu : une corde sur piquets le long des rives montre où l'on s'arrête (`SHORE` dans `plan.mjs`) ; derrière, un mur (`open` : seuls les pieds sont arrêtés, balles, regards et grenades passent), et pour
  les bots l'eau compte comme un mur (sinon un but tombé dans l'eau les bloquait contre la rive : 2,2 % du temps en Domination, 0 ensuite).
- `world.seaAt(x, z)` : une grenade tombée dans l'eau coule sur place au lieu de rouler sur le sol invisible à y = 0.

## Décor
- Paillotes, ponts, écrans, murs de corail, barques et phare : construits hors du jeu sur les boîtes du plan (`scripts/gfx/archipel/build.py`,
  puis `props.mjs map`) -> `map.glb`. **Après un changement du plan, reconstruire `map.glb`.**
- Sable, eau, ciel et place des modèles : calculés au chargement (`archipellook.js`, `archipelwater.js`). La plage descend sous l'eau de façon
  irrégulière au-delà de la dernière case où l'on marche ; l'eau est un seul plan qui lit une petite carte des rives (couleur, transparence, écume).
- Plantes, palmiers et rochers sont tirés pour un huitième et posés huit fois : l'équité vaut aussi pour le décor.
- Les feuilles et les fleurs n'arrêtent ni les balles ni les regards.
- `LIGHT.sat` et `LIGHT.contrast` : image plus colorée que les autres cartes, ramenée à la normale la nuit.

## Mesures (Chromium sans carte graphique : on compte, on ne chronomètre pas)
- `smallmap.cjs 4173 archipel` : 500 trajets marchés, 0 bloqué, 0 ligne de vue d'une base à l'autre, plus longue 89 m, 95 % sous 24 m.
- `stuck.cjs` en 16 c 16, 90 s simulées : 0 % de temps bloqué en Match à mort, Domination et Mêlée générale.
- `shots.cjs` : 0 % de mur invisible, 0,1 % de tir à travers le décor (pétales, voulu).
- `walk.cjs` (« 4173/?carte=archipel&x= ») : 0,1 % des arrêts du joueur sur rien de visible (29 % avant les cordes, les murs d'escalier pleins, le socle carré du phare et les boîtes posées pièce par pièce sur caisses, tonneaux et sacs). `shots.cjs` ne voit que les balles : passer les deux après chaque changement de la carte.
- Avec 31 bots, qualité haute : 385 à 412 appels et 1,3 M triangles sur les vues les plus chargées (Centre-ville : 345 et 1,3 M). Mémoire de textures
  sans compression : 703 Mo contre 888 pour Centre-ville avec le même outil.
- Pas encore mesuré sur une vraie machine.
