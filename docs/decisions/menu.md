# Décisions — Menus (src/hud/menu.js, menu.css, backdrop.js, padnav.js)

Demandes de Romain (déc. 2026) : un menu facile à comprendre, inspiré des grands jeux ; puis « jeu triple AAA » : des sous-menus,
ne pas tout afficher à la fois, des images à jour pour les trois cartes, du mouvement.
## Principes
- Une page = une décision. L'accueil ne montre que ce qui va être joué, le bouton Jouer et une ligne par chose à changer.
- Quatre pages dans la barre : Jouer, Classes, Carrière ([career.md](career.md)), Réglages (les touches sont dans son onglet Commandes, lien direct depuis la pause).
- On descend d'un cran en choisissant, on remonte avec Retour, Échap ou B. Une page neuve arrive de la droite, un retour de la gauche.
- Fenêtre très basse (téléphone tenu à l'horizontale) : cibles de 48 px, dans menu.css `max-height: 560px`.
- Une seule couleur d'accent (cyan allié) pour l'élément choisi et Jouer ; l'or pour les niveaux et les verrous. Français courant, 15 px au minimum.
## Pages (menu.js)
- `home` > `fam` (3 familles, `FAMILIES`) > `mode` > `map` (sautée si le mode n'a qu'une carte), puis retour à l'accueil. `rules` : onglets Partie / Ambiance / Avancé.
- `bots` (depuis `rules`, Niveau des ennemis > Avancé, demande de Romain du 28 déc. 2026) : `hud/botsetup.js`, voir « Bots réglés un par un » dans [bots.md](bots.md).
- `arms` (les 5 classes) > `gun` (l'arme et ses onglets) > `slot` (ce qu'un emplacement peut porter, par catégorie) : hud/classes.js.
- `goto(page, to)` empile dans `trail`, `back()` dépile. `ROOT` dit à quel onglet de la barre une page appartient.
- Les valeurs, leur sauvegarde (`nova.hud`) et leur envoi au jeu restent dans `index.js`, par `[data-set="…"]`.
- Ligne de réglage : `row(modes, libellé, contrôle, live)`, dans un `data-group`. `live` = visible aussi en pause, car appliquée tout de suite.
- Nouveau mode : une entrée dans `MODES`, son id dans une famille, ses lignes `row`, une image. Nouvelle carte : `MAP_TEXT` et ses trois images. Mode retiré : son nom dans `GONE` (anciens résultats).
- Nouvel onglet d'arme : un fichier dans `hud/armory/`, ajouté à `TABS` (contrat en tête de `armory/index.js`). L'arme y est en 3D (`preview.js`), la photo restant tant que le modèle n'est pas prêt. Camouflages : [camos.md](camos.md). Verrous : `lockOf` / `lockTag`, lus dans `ctx.unlocks`.
- Nouvelle catégorie d'armes : `CATS` dans hud/classes.js ; les armes viennent de `loadout.items`.
- États main / pause / end / live (seulement les classes, par-dessus la partie qui continue : hud/classmenu.js). Quitter vers l'accueil garde la partie (« Reprendre la partie en cours »). « Recommencer » demande un second clic.
## Mouvement
- Fond en deux plans (le lieu, puis les soldats détourés) : zoom lent, léger décalage à la souris, poussière, pluie, orage ou brume selon la météo choisie, assombri la nuit.
- Les bandes d'images s'ouvrent au survol ou au focus. Tout est coupé avec `prefers-reduced-motion`.
- L'image cache la carte : `hud.coversScene`, main.js ne dessine plus la 3D que 2 fois par seconde.
## Écran de chargement (`core/loadscreen.js`, `core/tips.js`)
- Demande de Romain (27 déc. 2026) : des captures de la carte qui charge, avec des astuces pour le mode ou la carte en dessous.
- Cinq captures par carte et une astuce, changées ensemble toutes les 7 s. Astuces dans l'ordre mode, carte, générale ; elles disent les touches choisies par le joueur
  (`{KeyE}`), et celles qui en parlent sont sautées au doigt.
- N'écrire dans `tips.js` que des faits qu'aucun réglage du menu ne change. Règle modifiée : relire ses astuces.
- Une image à la fois, téléchargée au moment de la montrer ; téléphone : copie de 960 × 540 (`-s`), la mémoire y manque pendant le chargement.
- Nouvelle carte : cinq scènes `load` dans `scripts/menu/shots.cjs` (`node scripts/menu/shots.cjs <carte> load`) et ses astuces.
## Images et tests
- `scripts/menu/shots.cjs <carte>` : photos posées dans les vraies cartes. `modes/<id>.jpg` et `maps/<id>.jpg` pour les bandes ; `-back.jpg` et `-front.webp` pour
  le fond : une par carte, plus Capture du drapeau et Zombies qui n'ont que Port-Cassis. `scripts/menu/weapons.cjs` : photos des armes.
- `scripts/menu/menutest.cjs mouse|flow|ffa|ffalost|tdm|tdmlost|pad|map|bots` et `unlocktest.cjs` : parcours réels (serveur vite sur :5199).
