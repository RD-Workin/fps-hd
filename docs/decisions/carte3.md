# Station polaire (carte 3) : décisions

Carte moyenne, 120 × 80 m, 20 à 32 joueurs (40 au plus), pour les cinq modes de Ville en ruine. Plan « Les deux rives » et thème
validés par le joueur (25/12/2026) parmi six maquettes. Une étape à la fois : 1 version simple (faite), 2 thème et un lieu témoin (faite),
3 modèles partout, 4 objectifs (Domination et Recherche & Destruction jouables dès l'étape 1, à régler), 5 bots.

## Plan (`src/world/maps/polaire.js`)
- Même format que les autres cartes, moitié ouest écrite, l'autre tournée de 180°. Fond de la crevasse 0, rives +3, Belvédères +6.
- Trois ponts (`BRIDGES`) franchissent la crevasse et on passe dessous. Les bâtiments montent à 10,6 m : personne ne voit
  par-dessus depuis un Belvédère, sinon les lignes de vue mesurées sur le plan seraient fausses.
- Les fenêtres des Halles donnent sur les sorties, élargies par rapport au schéma (elles donnaient sur un mur).
- Portes : bords placés pour que la grille des bots (cases de 0,5 m) laisse au moins 0,35 m, le rayon du corps.

## Deux sols l'un sur l'autre
- La grille donne le tablier (+3). Le tablier et ses parapets sont des boîtes qui s'arrêtent à 2,65 m (`terrain.js`).
- `floorAt(x, z, y)` rend 0 si `y` est sous le tablier (`T.underAt`) ; sans `y`, le tablier.
- Bots (`nav.js`, `setTunnels`) : chaque passage a sa petite grille, faite avec les boîtes physiques. On le traverse par des liens
  de la grille principale (`via` = points à suivre dessous) ; qui part de dessous ou y va passe par `tunnelPath`.
- `lanes.js` relie les zones des deux côtés d'un passage, et vise dessous quand l'ennemi suivi s'y trouve.
- Un couvert sous un pont est posé sans boîte de navigation (`noNav`) : il bloquerait le tablier.

## Décor de l'étape 1 (`maps/polarlook.js`)
- Ce qui bloque est exactement ce qui est dessiné : boîtes aux couleurs du thème, aucune image ni modèle à télécharger.
- Lumière propre à la carte : `POLAR.LIGHT` (couleurs du soleil, du ciel et du reflet de la neige lues par `env.js`).

## Mesures de l'étape 1
- `smallmap.cjs 4173 polaire` : 0 case isolée, 700 trajets marchés avec le corps du joueur dont 200 depuis ou vers le dessous d'un pont,
  0 ligne de vue d'une base à l'autre, plus longue 74 m, 95 % sous 29 m. Base à base 128 m, base au Grand pont 60 m.
- `shots.cjs` : 0 % de mur invisible, 0 % de tir à travers le décor. `stuck.cjs` : 0 bot bloqué en Match à mort, bombe et Domination.
- Bots seuls, Match à mort : 24 à 29 éliminations par minute en 10 c 10, 39 en 16 c 16 ; crevasse 6 % du temps.
- Réapparitions en vue d'un ennemi (150 s) : 1 sur 56 en 10 c 10, 0 sur 96 en 16 c 16.

## Décor de l'étape 2
- `maps/polarlook.js` construit tout au chargement à partir de la grille : chaque face de mur visible devient de la glace (rives,
  falaises, rochers) ou une façade (bâtiments). Les boîtes qui arrêtent les pieds n'ont pas bougé ; la glace dessinée reste à moins
  de 25 cm d'elles à hauteur d'homme, et la neige soufflée au pied des murs n'arrive qu'à la cheville.
- Garde-corps ajourés : on voit et on tire entre les barres. La plus longue ligne de vue passe ainsi de 74 à 115 m, 95 % restent sous 29 m.
- Cinq matières générées (`scripts/gfx/polaire/textures.py`, 500 Ko), presque blanches : la couleur vient des sommets.
- Neige qui tombe (`world/snowfall.js`) : un seul appel de dessin, rien sous les ponts ni dans les Halles.
- Charge par image (16 vues) : 116 appels et 494 000 triangles en médiane, contre 166 et 745 000 sur Ville en ruine.
- La pluie et l'orage du menu tombent encore en pluie sur cette carte.
