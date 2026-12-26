# Balise tactique et couteau de lancer (décisions & état)
Statut : FAIT. Équipement commun à tous les modes. Fichiers : `src/gear/beacon.js` (`ctx.beacons`), `src/gear/knife.js`
(lame, modèle du couteau de lancer), `src/grenades/index.js` (inventaire, gestes, vol, ramassage). Test : `scripts/game/geartest.cjs`.

## Les donner à quelqu'un
Deux types de plus dans l'inventaire des grenades, présents seulement si le kit les nomme (`game.grenadeKit(actor)`) :
`{ knife: 1 }` sur la touche V (celle de la grenade), `{ beacon: 1 }` sur T (celle de la flash). Une case du HUD par type du kit ;
un type absent n'a ni case ni touche. Deux types sur la même touche : celui qui reste en stock sort en premier.

## Balise
- `ctx.beacons.place(actor)` : posée un pas devant lui ; le retour se fait là où il se tenait. Remplace celle d'avant. Refusé en l'air
  (le joueur garde l'appareil en main jusqu'à l'atterrissage). `grenades.putBeacon(actor)` fait la même chose en la retirant du kit.
- `ctx.beacons.take(actor)` → `{pos, yaw}` ou null. Déjà appelé par `game/quietSpawns.js` (Match à mort, Domination, Mêlée, Course aux
  armes, Infecté) et `game/ctf.js`. Utilisée une fois, sauf si le mode a `beaconStays` (Infecté).
- Un adversaire la détruit d'une balle, d'un coup de couteau, d'une grenade ou d'un obus proche ; un bot adverse en marchant dessus.
- Lampe bleue pour son camp, rouge pour l'autre. Losange sur la mini-carte et la carte (la sienne seulement). Effacée à chaque manche.
- Événements : `beacon:placed`, `beacon:used`, `beacon:destroyed`.

## Couteau de lancer
- 42 m/s pour le joueur (clic droit : 12), 25 pour les bots, même gravité que les grenades (9,8), trajectoire prévue tant que la touche est tenue. Un coup tue ;
  il traverse les alliés sans les blesser. Cause de la mort : `throwknife` (icône dans les annonces, killcam avec l'arc du lancer).
- Reste planté dans ce qu'il touche ; trop haut (> 1,7 m) ou sur un corps, il tombe au sol. 24 au plus, 120 s.
- Lancer du joueur (Romain, 26 déc. 2026 : « j'ai pas l'impression de toucher ») : `knifeVel` calcule l'arc qui passe par le point sous le viseur, sans
  ajouter la vitesse de course, et donne l'avance qu'il faut si le viseur est sur un ennemi qui bouge. Il touche à 22 cm du corps (5 pour les bots).
  Avant : 25 m/s, tir relevé et dévié par la course ; en courant de côté aucun lancer ne touchait. Mesuré par `geartest.cjs` de 1,5 à 20 m.
- Ramassé en passant dessus par quiconque a le type `knife` dans son kit et la main libre ; un reflet montre au joueur le plus proche.
- Bots : `solveThrow(actor, 'knife', point du corps)` puis `throwFrom` (chemin vérifié contre les murs).
