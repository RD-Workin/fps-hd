# Décisions — Menus (src/hud/menu.js, menu.css, backdrop.js, padnav.js)

Demandes de Romain (déc. 2026) : un menu facile à comprendre, « jeu triple AAA », puis (28 déc.) au format de Modern Warfare 3, sans restes des anciens menus.
## Principes
- Une page = une décision. Accueil : Multijoueur, Zombies, Réglages. Multijoueur : Profil, Création de classe, Jouer. Jouer : Équipe, Solo, Escouade, puis le lobby ([multiplayer.md](multiplayer.md)).
- On descend d'un cran en choisissant, on remonte avec Retour, Échap ou B. Fenêtre très basse (téléphone tenu à l'horizontale) : cibles de 48 px, dans menu.css `max-height: 560px`.
- Une seule couleur d'accent (cyan allié) pour l'élément choisi ; l'or pour les niveaux et les verrous. Français courant, 15 px au minimum.
## Aucune carte dans les menus (demande de Romain, 28 déc. 2026)
- Deux chargements de la page (`boot.js`) : `menumain.js`, les menus seuls (ni 3D, ni monde, ni soldats, ni bots : `ctx.world`, `ctx.game` et `ctx.bots` n'existent pas), et `main.js`, la carte et le jeu.
- `world/maps/index.js` : `loadMap(état)` va vers la partie, `leaveMap(état)` revient aux menus. L'état passe par sessionStorage, lu une fois (`RESUME`). F5 ramène aux menus. Seul un rechargement rend toute la mémoire.
- HUD : ce qui n'existe qu'en partie est créé par `inMatch()`. Un nouvel élément qui lit `ctx.game` ou `ctx.world` à sa création doit y passer.
- Les modèles d'armes ne se téléchargent dans les menus qu'à l'ouverture d'une page d'arme (`wantWeapons()`), les voix seulement en partie.
- `?carte=<id>` (ou `?carte` : celle des réglages) charge tout de suite la carte et le jeu : pour les tests.
## Pages (menu.js)
- `home` > `multi` > `play` > `team` / `solo` > `lobby`. `rules` (« Paramètres ») : onglets Partie / Ambiance / Avancé ; pour Zombies, c'est la page qui lance.
- Zombies : « Jouer » charge la carte et revient sur la page, « Commencer » lance (le navigateur demande un clic pour prendre la souris).
- `bots` (depuis `rules`, Niveau des bots > Avancé) : `hud/botsetup.js`, voir « Bots réglés un par un » dans [bots.md](bots.md).
- `arms` (les 5 classes) > `gun` (l'arme et ses onglets) > `slot` (ce qu'un emplacement peut porter, par catégorie) : hud/classes.js.
- `goto(page, to)` empile dans `trail`, `back()` dépile.
- Les valeurs, leur sauvegarde (`nova.hud`) et leur envoi au jeu restent dans `index.js`, par `[data-set="…"]`.
- Ligne de réglage : `row(modes, libellé, contrôle, live)`, dans un `data-group`. `live` = visible aussi en pause, car appliquée tout de suite.
- Nouveau mode : une entrée dans `MODES`, son id dans une famille, ses lignes `row`, une image. Nouvelle carte : `MAP_TEXT` et ses trois images. Mode retiré : son nom dans `GONE` (anciens résultats).
- Nouvel onglet d'arme : un fichier dans `hud/armory/`, ajouté à `TABS` (contrat en tête de `armory/index.js`). L'arme y est en 3D (`preview.js`), la photo restant tant que le modèle n'est pas prêt. Camouflages : [camos.md](camos.md). Verrous : `lockOf` / `lockTag`, lus dans `ctx.unlocks`.
- Nouvelle catégorie d'armes : `CATS` dans hud/classes.js ; les armes viennent de `loadout.items`.
- États main / pause / end / live (seulement les classes, par-dessus la partie qui continue : hud/classmenu.js). Quitter abandonne la partie et libère la carte. Quitter et « Recommencer » demandent un second clic.
## Mouvement
- Fond en deux plans (le lieu, puis les soldats détourés) : zoom lent, léger décalage à la souris, poussière, pluie, orage ou brume selon la météo choisie, assombri la nuit.
- Les bandes d'images s'ouvrent au survol ou au focus. Tout est coupé avec `prefers-reduced-motion`.
- Carte chargée, dans le lobby : l'image la cache (`hud.coversScene`), main.js ne dessine plus la 3D que 2 fois par seconde.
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
- `scripts/menu/menutest.cjs mouse|flow|ffa|ffalost|tdm|tdmlost|bots|zombies`, `lobbytest.cjs` et `unlocktest.cjs` : parcours réels (serveur vite sur :5199).
