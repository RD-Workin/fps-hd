# Décisions — Menus (src/hud/menu.js, menu.css, padnav.js)

Demande de Romain (déc. 2026) : menu d'accueil incompréhensible, le refaire en s'inspirant des grands jeux.
## Principes
- Lecture de gauche à droite : je choisis un mode (liste), je règle ma partie (panneau), je joue (gros bouton, toujours visible).
  Une liste et non des vignettes en vrac : c'est ce que les joueurs ont reproché au menu de Modern Warfare 2 (2022).
- Six pages dans la barre du haut : Jouer, Classes, Camouflages ([camos.md](camos.md)), Carrière ([career.md](career.md)), Commandes, Réglages. Les touches ont leur page, avec un lien depuis Réglages.
- Le panneau ne montre que les réglages du mode choisi ; les plus rares sont sous « Plus d'options ».
- Une seule couleur d'accent (cyan allié) : l'élément choisi et le bouton Jouer. Textes en français courant, 15 px au minimum.
## Structure
- `menu.js` : balisage (`menuMarkup`), liste `MODES` (nom, accroche, description), pages, image de fond, choix de l'arme.
  Les valeurs, leur sauvegarde (`nova.hud`) et leur envoi au jeu restent dans `index.js`, par `[data-set="…"]`.
- Une ligne de réglage : `row(modes, libellé, contrôle, { adv, live })`. `adv` = modes où elle est sous « Plus d'options » ;
  `live` = visible aussi en pause, car appliquée tout de suite.
- Nouveau mode : une entrée dans `MODES`, ses lignes `row`, une image `public/assets/ui/modes/<id>.jpg`.
- Ligne « Carte » (Recherche & Destruction, Match à mort par équipe, Domination, Mêlée générale, Course aux armes) : voir [carte2.md](carte2.md). « Jouer » devient « Charger la carte » si besoin.
- États main / pause / end. « Changer de mode » en pause revient à l'accueil sans perdre la partie (« Reprendre la partie en cours »
  remet le mode de cette partie). « Recommencer » demande un second clic.
- Actions des boutons : `data-act`, traitées par `menuAct` (index.js). Menu ouvert : `body.nv-menuopen` cache l'affichage de jeu.
## Performances
- À l'accueil, l'image du mode cache la carte : `hud.coversScene`, et main.js ne dessine plus la 3D que 2 fois par seconde.
## Images et tests
- `scripts/menu/weapons.cjs` : photos des armes, depuis les modèles du jeu. `scripts/menu/shots.cjs` : images des modes.
- `scripts/menu/menutest.cjs mouse|flow|ffa|ffalost|pad|map` : parcours réels à la souris, au clavier et à la manette (serveur vite sur :5199).
