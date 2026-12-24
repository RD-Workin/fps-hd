# Ville en ruine (carte 2) : décisions

Petite carte nerveuse pour Match à mort par équipe et Mêlée générale : 80 × 60 m, 8 à 16 joueurs, 20 au plus. Plan validé par le
joueur, une étape à la fois : 1 version grise (faite), 2 thème (ville en ruine, une rue témoin : la Ruelle ouest), 3 modèles,
4 objectifs, 5 bots. Le reste du décor attend la validation
de la rue témoin. Le thème a été choisi par le joueur parmi six maquettes (24/12/2026) ; il remplace le néon prévu au départ.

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
- Lisibilité : écart de couleur soldat / fond (ΔE, 16 positions au hasard entre 10 et 34 m), médiane 16 pour les attaquants couleur sable
  et 26 pour les défenseurs ; Port-Cassis : 18 et 29. Avec une brume de 0,019 on tombait à 14 et 19 : ne pas l'épaissir.
- Décor final dans la Ruelle ouest seulement (`DRESSED`). Ailleurs les couverts sont des blocs de béton, remplacés à l'étape 3.

## Mesures (`scripts/maps/smallmap.cjs`, `scripts/bots/spread.cjs`, `stuck.cjs` avec `?carte=ruines`)
- 0 zone isolée, 0 accrochage sur 500 trajets (20 km) avec le corps du joueur, 0 bot bloqué sur 150 s dans chaque mode.
- Base au centre 44 m, base à base 87 m ; plus longue ligne de vue 51 m, 95 % sous 19 m, aucune d'une base à l'autre.
- Éliminations par minute, bots seuls : 19 en 6 c 6, 38 en 10 c 10, 25 en Mêlée générale à 12.
- Réapparitions en vue d'un ennemi (120 s simulées) : 1 sur 27 en 6 c 6, 1 sur 61 en 10 c 10, 0 sur 42 en Mêlée générale.
