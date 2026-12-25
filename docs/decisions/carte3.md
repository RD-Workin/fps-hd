# Station polaire (carte 3) : décisions

Carte moyenne, 120 × 80 m, 20 à 32 joueurs (40 au plus), pour les cinq modes de Ville en ruine. Plan « Les deux rives » et thème
validés par le joueur (25/12/2026) parmi six maquettes. Une étape à la fois : 1 version simple (faite), 2 thème et un lieu témoin (faite),
3 modèles partout (faite), 4 objectifs (Domination et Recherche & Destruction jouables dès l'étape 1, à régler), 5 bots.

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

## Objets de l'étape 3 (`maps/polarprops.js`)
- Chaque abri du plan garde sa boîte pour les pieds et porte un nom d'objet (7e valeur de `COVERS`) : motoneige, traîneau, fûts, citerne,
  groupe électrogène, chenillette, étagère, paillasse, conteneur, caisses. Son jumeau de l'autre rive a le même objet, tourné de 180°.
- Les balles et les regards suivent l'objet dessiné : on tire au-dessus du siège d'une motoneige ou sous une citerne.
- Tout est construit au chargement, aucun modèle à télécharger. Changer un objet : changer son nom dans `polaire.js`.
- Murs : rien de plus de 25 cm d'épaisseur à hauteur d'homme ; échelles et chauffages commencent au-dessus des têtes. Les câbles laissent passer les balles.
- Panneaux avec le nom des lieux sur les façades, pour s'orienter.
- Charge par image (16 vues) : 134 appels et 642 000 triangles en médiane, toujours moins que Ville en ruine (166 et 745 000).

## « Centre-ville » (25 décembre 2026)

Le thème polaire ne plaît pas : le plan « Les deux rives » est rhabillé en centre-ville moderne au coucher du soleil.
- Même plan ; les abris de la chaussée et de la voie rapide sont des voitures, des fourgons, un camion et un bus à leur vraie taille (`maps/ville.js`).
- Style validé le 25 décembre : la carte remplace la station polaire, dont le décor est retiré du dépôt. Un ancien réglage ou un lien `?carte=polaire` mène au centre-ville.
- Façades (`villemats.js`) : des boîtes simples et un shader (vitres, cadres, pièces éclairées calculées depuis le regard). 140 000 triangles pour la carte, contre 314 000 pour la station polaire. Quatre sortes de boutiques, sans texture ni géométrie.
- Les immeubles côté soleil restent bas pour que la lumière entre ; les balles et les regards traversent le verre des garde-corps et les feuilles, pas les haies.
- Nuit propre à la carte (`NIGHT`) : une ville n'est jamais tout à fait noire.

### Objectifs et bots (25 décembre 2026)
- Domination : A et C passent des galeries aux passerelles nord et sud, à égale distance des deux gares. Avant, chaque équipe gardait la zone de son côté (96 % du temps) ; maintenant les trois zones changent de camp (A prise 6 fois, B 6 fois et C 7 fois en 500 s à 10 contre 10).
- R&D : sites inchangés. Les défenseurs mouraient au bord de la terrasse, vus à travers le verre : garde-corps plein à cet étage, haie haute côté ouest, postes reculés, milieu tenu depuis la rive est. L'attaque gagne 22 manches sur 37 en 10 contre 10 (68 % sur les premières mesures) ; Port-Cassis 4 sur 8, Ville en ruine 5 sur 8.
- Essayé puis écarté : le site B dans l'avenue est (l'attaque gagne 13 manches sur 15).
- `NAV.second` : part des attaques vers le site le plus éloigné (0,5 ici, 0,3 ailleurs).

### Moins de cubes, plus de relief (25 décembre 2026)
Demande du joueur : « un peu trop cubisme », plus de détail et de profondeur, vrais modèles gratuits, même ambiance (lumière et couleurs gardées).
- Modèles (`ville/props.glb`, 21 Mo, CC0) : arbres, arbustes, voitures, tables, bancs, pots, chariot à café. Posés par `prop()` / `fprop()` dans `villelook.js`,
  un `InstancedMesh` par modèle (`hdprops.js`). Les tuiles de tri font 24 m, les petits objets disparaissent à 26 m (`culling`).
- Formes arrondies en code (`villeshapes.js`) : `slab` (bloc à coins ronds), fourgon, camion, bus. Aucun modèle gratuit convenable trouvé pour ces trois-là.
- Façades : fenêtres en retrait, corniche, balcons, brise-soleil. Vitrines de 1,1 m de profondeur : le corps de l'immeuble recule au rez-de-chaussée et
  l'ancien shader de boutique fait le fond. Un mur de moins de 3 m d'épaisseur (`thick`) garde sa vitrine plate.
- Style des immeubles identique des deux côtés : un balcon cache autant de vue à l'est qu'à l'ouest.
- Mobilier de rue posé tout seul le long des murs (`fits`) : 2,6 m de passage devant, 1,5 m autour des abris, rien aux départs ni aux portes, et seulement
  si la place symétrique est libre. Il a ses boîtes : bots et joueurs le contournent.
- Feuillages, garde-corps, objets de vitrine et modèles restent hors de la passe d'occlusion ambiante, qui redessine tout.
- Mesures (16 vues) : 353 appels et 1,14 million de triangles en médiane, 1,43 au plus. Port-Cassis : 490, 1,14 et 1,60. Fluidité non mesurée sur une vraie carte graphique.
  0 trajet accroché sur 700, 0 % de mur invisible, 0 bot bloqué (Match à mort, bombe, Domination 16 c 16).
