# Ville en ruine (carte 2) : décisions

Petite carte nerveuse pour Recherche & Destruction, Match à mort par équipe, Domination, Mêlée générale et Course aux armes : 80 × 60 m, 8 à 16 joueurs, 20 au plus. Plan validé par le
joueur, une étape à la fois : 1 version grise (faite), 2 thème (ville en ruine, une rue témoin : la Ruelle ouest), 3 modèles,
4 objectifs, 5 bots. Étapes 1 à 3 validées, 4 et 5 faites ; la Recherche & Destruction a été
ajoutée à l'étape 4 par le joueur (24/12/2026).
Le thème a été choisi par le joueur parmi six maquettes (24/12/2026) ; il remplace le néon prévu au départ.

## Choix de la carte (`src/world/maps/index.js`)
- Une seule source : le réglage du menu (`nova.hud` : `mode` + `map`). `mapFor(mode, choix)` donne la carte jouée ; les modes sans
  version ici (Compétitif, drapeau, Zombies) restent sur Port-Cassis. `?carte=ruines` force la carte pour les tests.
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

## Objectifs (étape 4, données dans `maps/ruins.js`)
- Domination : A et C dans les deux Ateliers, à égalité par symétrie. B entoure la tour de l'horloge, au centre exact (rayon 7 m) : la rue
  et le Perchoir comptent. L'ancien point de la Place (0, 8) était plus près d'une des bases. Le centre de B est dans la tour :
  `guardAround` vise donc le sol au pied de la tour, sinon les gardes vont tous au centre. Départs : ceux des bases.
- Recherche & Destruction : A = Atelier est, B = Voie nord, sous les fenêtres de la Galerie. Défenseurs à 24 et 33 m de marche,
  attaquants à 65 et 69 m. Avec les sites dans les deux Halls (distances égales, comme sur Port-Cassis), l'attaque ne gagnait que
  15 manches sur 48. Rayon de B 4,5 m : il s'arrête au mur de la Galerie, on ne pose pas la bombe à l'étage.
- Les lettres A et B (`maps/sitemarks.js`) ne sont visibles qu'en Recherche & Destruction : en Domination, l'Atelier est s'appelle C.
- Routes d'attaque et postes de défense calculés par les bots (`autoRoutes`, `holdSpots`). Le brain suit l'axe d'une base à l'autre
  (`axis`) : x ici, z sur Port-Cassis.
- Bots seuls : Domination 15 victoires de l'attaque sur 26 en 6 c 6 et 6 sur 12 en 10 c 10, parties de 4 à 6 min ; bombe 25 manches
  sur 54 en 6 c 6 et 34 sur 72 en 10 c 10, posée une manche sur deux.
- Réapparitions en vue d'un ennemi (120 s) : 0 sur 114 en Domination, 2 sur 89 en Course aux armes.

## Bots (étape 5, données dans `RUINS.NAV`)
- `zones` : les lieux par où passent les routes (`lanes.js`), donnés à la main et symétriques. Tirés au hasard tous les 16 m, la Galerie et
  le Perchoir n'en avaient aucun. Troisième nombre = prix : la Ruelle est plus chère, les voies et les Halls moins.
- `posts` : 26 postes de tir (fenêtres, portes, angles). Match à mort : un tiers du camp au plus, 6 à 12 s, puis 15 s sans y revenir.
  Domination : ceux qui voient la zone servent à la garder. Recherche & Destruction : les fenêtres de la Galerie. Mêlée : au hasard des trajets.
- `reach` 0,6 : les seuils de distance des combats (marcher l'arme levée, se rapprocher, tirer accroupi) sont plus courts que sur Port-Cassis.
- La première route d'une vie part le plus souvent vers le lieu délaissé (`FIRST`) : le camp se déploie en sortant de sa base.
- Un couvert de la Ruelle bouchait la sortie de la Coupe (Atelier vers Ruelle) depuis la version grise : décalé de 1,8 m, de chaque côté.
- Sur les deux cartes : un bot qui pousse contre un montant de porte pendant 0,4 s revient au milieu de sa case (`snagT`, bot.js).
- Avant / après (`spread.cjs`, 6 c 6, 500 à 700 s simulées, Normal puis Vétéran) : bots dans le plus gros groupe, Match à mort 32 / 30 % → 29 / 30 %,
  Domination 34 / 37 % → 31 / 30 % ; surface occupée 58 / 60 → 61 / 61 et 47 / 43 → 50 / 49 ; en Domination, part au centre 59 / 63 % → 58 / 56 %.
  La Mêlée générale était déjà bien répartie (23 % avant et après). Le gain est net en Domination, léger en Match à mort.
- 0 bot bloqué sur 90 s dans chacun des 5 modes. Équilibre : bombe 31 manches sur 54 pour l'attaque, Domination 14 parties sur 29.

## Mesures (`scripts/maps/smallmap.cjs`, `scripts/bots/spread.cjs`, `stuck.cjs` avec `?carte=ruines`)
- 0 zone isolée, 0 accrochage sur 500 trajets (20 km) avec le corps du joueur, 0 bot bloqué sur 150 s dans chaque mode.
- Base au centre 44 m, base à base 87 m ; plus longue ligne de vue 51 m, 95 % sous 19 m, aucune d'une base à l'autre.
- Éliminations par minute, bots seuls : 19 en 6 c 6, 38 en 10 c 10, 25 en Mêlée générale à 12.
- Réapparitions en vue d'un ennemi (120 s simulées) : 1 sur 27 en 6 c 6, 1 sur 61 en 10 c 10, 0 sur 42 en Mêlée générale.
