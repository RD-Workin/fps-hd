# Décisions : Multijoueur et lobby (src/multiplayer/, src/hud/lobby.js)

Demandes de Romain (28 déc. 2026) : un vrai lobby à la Call of Duty avant de brancher le jeu en ligne. Des bots prennent les places.
## Le lobby (multiplayer/lobby.js, sans DOM ni réseau)
- Phases : `vote` > `chosen` (8 s : « Carte validée, début dans N », les équipes se forment à l'écran) > `ready` (la carte charge) > `match`, dès qu'elle est chargée.
- Toutes les cartes du mode peuvent être votées, sauf celles trop petites pour les réglages. Les bots ne votent pas : le vote du joueur lance le chrono (10 s), il peut changer d'avis.
- Ordre des jeux officiels (Romain, 28 déc.) : vote, décompte avec les équipes, chargement ([menu.md](menu.md)), partie. Aucun bouton pour rejoindre.
- Le navigateur ne donne la souris et le son qu'après un clic ou une touche. La partie démarre sans attendre (`input.handsFree`, core/input.js) : une ligne le dit, le premier clic ou la première touche prend la souris. Manette et doigts : rien à faire.
- Équipes tirées au hasard à chaque partie. Celles faites dans « Avancé » sont respectées, et montrées comme un tirage (`draw` absent).
- Réglage rapide : tous les bots au même niveau, alliés compris, puisque les équipes sont tirées. Pour des niveaux différents : « Avancé ».
- Pour jouer en ligne : les arrivées viendront d'un serveur et `counts()` ajoutera les votes des autres ; l'écran ne lit que cet objet.
## Les joueurs
- `identity.js` : pseudo, niveau, chance (camouflage) d'un bot, tirés selon son niveau de jeu (Recrue 1 à 14, Normal 15 à 34, Vétéran 35 à 50). La place (`seat`, game/roster.js) reste le nom interne.
- `pseudonyms.js` : pseudos français et anglais dans le style des plus courants, aucun repris d'une vraie personne. 16 caractères au plus.
- Liste : niveau et pseudo seulement, jamais les camouflages. Au survol, au focus ou au doigt : carte de visite ([cards.md](cards.md)), niveau, grade, et Recrue / Normal / Vétéran pour un bot.
- En partie (Romain, 28 déc.) : le niveau se lit toujours avec son emblème, jamais le numéro seul. `hud/badge.js` le met à côté du nom : classement
  (en partie et à la fin), écran de mort et killcam (celui qui a tué), joueur regardé après sa mort, fiche du bot et vue cinématique du mode
  spectateur. Mêmes niveaux que dans le lobby (`actorLevel`) ; rien pour les zombies ni pour les bots d'une partie lancée sans lobby.
## Classement de la dernière partie
- « Retour au lobby » garde les mêmes joueurs, classés selon la partie finie : place, éliminations / morts, score (`L.last`, donné par `lastMatch()` du HUD).
- Il reste affiché pendant le vote puis dans les équipes (score seul). Quitter le lobby l'efface, le suivant a de nouveaux joueurs.
## L'écran (hud/lobby.js)
- À gauche Classe, Profil, Paramètres et les cartes ; au milieu les défis (hud/challenges.js : ceux du jour, puis le camouflage et la médaille les plus proches) ; à droite les joueurs.
- « Paramètres » mène aussi à Commandes et à Image et son : la page Réglages de l'accueil, dont « Retour » ramène au lobby (joueurs et vote gardés).
- Le chrono s'arrête quand une autre page est ouverte. Les lignes restent les mêmes éléments, pour garder le focus de la manette.
## Tests
`scripts/menu/lobbytest.cjs vote|teams|match|map|modes|pad|phone|logic`. Chemin des autres tests vers une partie : `scripts/menu/enter.cjs`.
