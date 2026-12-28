# Décisions — Mode spectateur (src/spectator/, src/hud/spectate.js)

## Demande
- Romain (26 déc. 2026) : lancer des parties sans jouer pour analyser les bots, en caméra libre ou en suivant un bot précis.
- Choisi par Claude : disponible dans tous les modes et sur toutes les cartes, « Votre place > Regarder les bots jouer » dans les Paramètres du lobby, ou bouton de la page Zombies, mêmes réglages de partie.
  Un bot prend la place du joueur, donc les équipes gardent leur taille. Rien ne compte pour la carrière.
- « Niveau des ennemis » ne règle que les orange, les bleus restent en Normal, comme en jouant.
## Technique
- `ctx.spectator.on` : le joueur n'est ni dans `ctx.actors` ni vivant ; sa position suit la caméra (minicarte, sons). Son `team` reste le point de vue :
  `score.us` = bleus. `core/teams.js` : `seat(ctx)` = 1 bot de plus, `swapTeams(ctx)` = changement de camp, joueur compris même absent de la liste.
- `spectator.set(on)` marque l'effectif à refaire, `game.start()` / `restart()` le refont (`reseat`, game/index.js).
- Mêlée générale et Course aux armes : `game.lead` = le joueur, ou le premier du classement en spectateur.
- Zombies : sans joueur à suivre, l'escouade tient la première position choisie.
- Figer : main.js n'avance plus la partie (temps, bots, grenades, effets), la caméra oui. Avance rapide : `hud/fastforward.js`, inchangée.
- Vue de ses yeux : `hud/specview.js` avec `view` imposée (le choix du joueur mort n'est pas modifié).
## Analyse
- `bot.act` est écrit par la branche de `Bot.update` qui a servi à cette image : l'action affichée est la vraie, pas une déduction. Une nouvelle branche
  doit l'écrire et avoir son texte dans `spectator/describe.js` (`actionOf`). L'ordre (`orderOf`) est lu dans `brain.plan`, `zonePlay`.
- À l'écran : noms, vie et action de tous les bots à travers les murs (action jusqu'à 32 m, nom jusqu'à 90 m) ; pour le bot suivi, son chemin
  (pointillés), son objectif, un trait rouge vers la cible qu'il voit ou jaune vers le dernier endroit où il l'a vue.
- Cartes : tout le monde y est visible.
- `toast()` et `banner()` du HUD parlent au joueur : muets en spectateur. `spectate.js` écoute les mêmes événements avec des textes neutres ;
  un nouveau mode doit y ajouter les siens.
## Vue cinématique (src/spectator/director.js)
- Romain (26 déc. 2026) : une vue comme l'écran d'une compétition, plans sur les actions importantes, plans larges et vues de joueurs en alternance.
- Tous les 0,2 s, chaque bot reçoit une note (`interest`) : pose ou désamorçage, duel, série, drapeau, bombe, dernier en vie, ennemi proche.
  `foresee` ajoute ceux qui vont se trouver face à face dans la seconde : un duel est trop court pour y arriver après son début.
- Plans (`KINDS`) : `aerial` (début de manche), `wide`, `duel` (de côté), `over` (par-dessus l'épaule), `track` (la caméra court avec lui), `fixed`, `eyes`
  (`hud/specview.js`). Celui qui n'a pas servi depuis le plus longtemps passe d'abord, un plan large après trois plans serrés.
- Une caméra n'est posée que là où elle voit son sujet (essais au hasard + `lineOfSight`). Sujet caché : on coupe. La fin d'une action reste à l'écran.
- À l'écran : noms des bots que la caméra voit, bandeau du bot filmé avec la raison du plan, touches effacées après 6 s. Pas de chemins ni d'actions.
## Touches
- K : vue cinématique. Dedans, clic gauche : plan suivant ; clic droit ou V : suivre le bot filmé ; F : caméra libre depuis ce plan.
- Clic gauche / droit (ou 1 / 2) : bot suivant / précédent. V : vue extérieure ou de ses yeux. F : caméra libre. L : liste. P : figer. X : accélérer (×4).
  G : analyse. Souris et molette : tourner autour du bot, distance. Caméra libre : ZQSD, Espace / C, Maj ×3, molette = vitesse, clic = suivre le bot visé.
- Manette : RT / LT, Y, ↓, RB (liste), X (figer), L3, LB. ↓ passe du bot suivi à la caméra libre, puis à la vue cinématique.
- Cible morte : on attend son retour ; sans réapparition, on passe au suivant après 3 s.
## Test
- `node scripts/game/spectest.cjs [dossier|-] [port|ruines|ville]` (serveur vite sur :5199) : tous les modes, caméras, fin de partie, retour au jeu.
- `node scripts/game/cinetest.cjs [dossier|-] [port|ruines|ville] [secondes] [modes]` : rythme et variété des plans, sujet bien à l'image, touches.
