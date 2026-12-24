# Ville en ruine (carte 2) : décisions

Petite carte nerveuse pour Match à mort par équipe et Mêlée générale : 80 × 60 m, 8 à 16 joueurs, 20 au plus. Plan validé par le
joueur, une étape à la fois : 1 version grise (faite), 2 thème (ville en ruine, une rue témoin : la Ruelle ouest), 3 modèles,
4 objectifs, 5 bots. Rue témoin validée le 24/12/2026.
Le thème a été choisi par le joueur parmi six maquettes (24/12/2026) ; il remplace le néon prévu au départ.

## Choix de la carte (`src/world/maps/index.js`)
- Une seule source : le réglage du menu (`nova.hud` : `mode` + `map`). `mapFor(mode, choix)` donne la carte jouée ; les modes sans
  version ici (bombe, drapeau, armes, zombies) restent sur Port-Cassis. `?carte=ruines` force la carte pour les tests.
- Les données du monde sont lues une fois au chargement : changer de carte recharge la page. Le bouton « Jouer » devient « Charger la
  carte » quand la carte voulue n'est pas celle qui est chargée, donc parcourir les modes ne recharge rien.
- Seule la carte choisie est téléchargée : `boot.js` précharge les gros fichiers de Port-Cassis seulement pour elle.
- Effectifs propres à la carte (`settings.small`) : 6 c 6 par défaut, 10 c 10 au plus, 19 adversaires au plus en Mêlée générale.

## Carte (`maps/ruins.js`)
- Même format que `layout.js` (cases de 2 m). La moitié ouest est écrite, l'autre est la même tournée de 180° : trajets égaux.
- Base, voie nord, voie sud, Ruelle vers la Place, Atelier couvert, Galerie à +3 m, Hall couvert, Perchoir à +1,5 m.
- Portes de l'Atelier à 2,2 m : à 1,8 m, un joueur qui coupe le virage s'accroche au montant.

## Décor (`maps/ruinslook.js`), construit au chargement à partir de la grille
- Les joueurs et les bots marchent contre les mêmes boîtes que la version grise. Les balles et les regards suivent ce qui est dessiné
  (`buildShots`) : 0 % de mur invisible et 0 % de tir à travers le décor sur 3000 rayons (`scripts/maps/shots.cjs 4173 3000 ruines`).
- Un trou au niveau de la rue est toujours fermé (planches, rideau, briques) : personne n'essaie d'entrer dans un mur.
  Rien sans collision ne dépasse le genou loin d'un mur. Un nouveau couvert garde exactement la taille de celui du plan.
- Matières : scans de Port-Cassis recolorés par sommet (`hdMaterials`), plus brique, bastion et toile de sac générés
  (`scripts/gfx/ruins/textures.py`). Objets : `scripts/gfx/ruins/props.mjs` les extrait de ceux de Port-Cassis, mêmes licences.
- Les matières arrivent après `chunkStatics`, qui découpe les maillages : on remplace la matière provisoire partagée (`bare`), pas celle
  du maillage d'origine.
- Lumière propre à la carte (`RUINS.LIGHT`) : soleil à 34°, brume légère dans les rues, épaisse sur les tours lointaines. Des lampes
  murales tous les 8 m environ, sans elles la nuit est noire.
- Lisibilité : écart de couleur soldat / fond (ΔE, 16 positions au hasard entre 10 et 34 m), médiane 14 pour les attaquants couleur sable
  et 21 pour les défenseurs (Port-Cassis : 18 et 29 ; murs seuls à l'étape 2 : 16 et 26). Les bastions et les murs anti-souffle sont
  volontairement pâles. Ne pas épaissir la brume (0,019 donnait 14 et 19 avec des murs nus).

## Objets (`maps/ruinsdress.js`)
- `KIND` dit quel objet remplit chaque couvert du plan, dans l'ordre de `COVERS_HALF` ; l'autre moitié reçoit les mêmes, à égalité.
  L'objet remplit sa boîte (hauteur et emprise), donc trajets et collisions sont ceux de la version grise.
- Le reste (fûts, générateurs, gravats, sacs) n'a pas de collision : collé au mur ou sous le genou.
- La Ruelle est est dessinée au même endroit que la Ruelle ouest puis tournée de 180°, avec d'autres couleurs et d'autres objets.
- Repère central : la tour de l'horloge (14 m), visible de presque partout.
- Charge par image, 24 vues au hasard, qualité haute (médianes) : 161 appels de dessin et 0,65 M de triangles, contre 421 et
  1,07 M pour Port-Cassis. Fluidité jamais mesurée sur une vraie carte graphique.

## Mesures (`scripts/maps/smallmap.cjs`, `scripts/bots/spread.cjs`, `stuck.cjs` avec `?carte=ruines`)
- 0 zone isolée, 0 accrochage sur 500 trajets (20 km) avec le corps du joueur, 0 bot bloqué sur 150 s dans chaque mode.
- Base au centre 44 m, base à base 87 m ; plus longue ligne de vue 51 m, 95 % sous 19 m, aucune d'une base à l'autre.
- Éliminations par minute, bots seuls : 19 en 6 c 6, 38 en 10 c 10, 25 en Mêlée générale à 12.
- Réapparitions en vue d'un ennemi (120 s simulées) : 1 sur 27 en 6 c 6, 1 sur 61 en 10 c 10, 0 sur 42 en Mêlée générale.
