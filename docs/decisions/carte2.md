# Quartier Néon (carte 2) : décisions

Petite carte nerveuse pour Match à mort par équipe et Mêlée générale : 80 × 60 m, 8 à 16 joueurs, 20 au plus. Plan validé par le
joueur, une étape à la fois : 1 version grise (faite), 2 thème (quartier néon sous la pluie, une rue témoin), 3 modèles,
4 objectifs, 5 bots. Aucun décor avant la validation du thème.

## Choix de la carte (`src/world/maps/index.js`)
- Une seule source : le réglage du menu (`nova.hud` : `mode` + `map`). `mapFor(mode, choix)` donne la carte jouée ; les modes sans
  version ici (bombe, drapeau, armes, zombies) restent sur Port-Cassis. `?carte=neon` force la carte pour les tests.
- Les données du monde sont lues une fois au chargement : changer de carte recharge la page. Le bouton « Jouer » devient « Charger la
  carte » quand la carte voulue n'est pas celle qui est chargée, donc parcourir les modes ne recharge rien.
- Seule la carte choisie est téléchargée : `boot.js` précharge les gros fichiers de Port-Cassis seulement pour elle.
- Effectifs propres à la carte (`settings.small`) : 6 c 6 par défaut, 10 c 10 au plus, 19 adversaires au plus en Mêlée générale.

## Carte (`maps/neon.js`)
- Même format que `layout.js` (cases de 2 m). La moitié ouest est écrite, l'autre est la même tournée de 180° : trajets égaux.
- Base, voie nord, voie sud, Ruelle vers la Place, Atelier couvert, Galerie à +3 m, Hall couvert, Perchoir à +1,5 m.
- Portes de l'Atelier à 2,2 m : à 1,8 m, un joueur qui coupe le virage s'accroche au montant.

## Version grise (`maps/grey.js`)
- Ce qui bloque est exactement ce qui est dessiné : les mêmes boîtes servent aux collisions, aux tirs et à l'image. Grille de 1 m.
- Couleurs : gris bleu sol, bleu +1,5 m, violet +3 m, jaune couvert bas (1,1 m), orange couvert haut (2,6 m), bande bleue / rouge
  au fond des bases. Ni photoréalisme, ni objets cassables, ni mer, ni lampes de nuit sur cette carte.

## Mesures (`scripts/maps/smallmap.cjs`, `scripts/bots/spread.cjs`, `stuck.cjs` avec `?carte=neon`)
- 0 zone isolée, 0 accrochage sur 500 trajets (20 km) avec le corps du joueur, 0 bot bloqué sur 150 s dans chaque mode.
- Base au centre 44 m, base à base 87 m ; plus longue ligne de vue 51 m, 95 % sous 19 m, aucune d'une base à l'autre.
- Éliminations par minute, bots seuls : 19 en 6 c 6, 38 en 10 c 10, 25 en Mêlée générale à 12.
- Réapparitions en vue d'un ennemi (120 s simulées) : 1 sur 27 en 6 c 6, 1 sur 61 en 10 c 10, 0 sur 42 en Mêlée générale.
