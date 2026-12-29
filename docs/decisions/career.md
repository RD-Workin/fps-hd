# Décisions — Carrière et profils (src/career/, src/hud/career.js)

Demande de Romain (24 déc. 2026) : un petit mode « Carrière - profil » avec niveaux, résumé des statistiques et choix d'un pseudo au lancement.
## Principes
- Les niveaux débloquent les armes et les accessoires des classes depuis le 27 déc. : [unlocks.md](unlocks.md).
- Pas de compte en ligne : tout est dans ce navigateur (`localStorage`). Vider les données du site efface les profils.
- Les réglages, les touches et l'arme choisie restent communs à tous les profils.
## Profils
- Premier lancement : le pseudo est demandé (2 à 16 caractères, unique sans tenir compte des majuscules). Un seul profil : entrée directe.
  Plusieurs : « Qui joue ? ». Recharger la page (changement de carte) ne redemande rien (`sessionStorage`).
- `ctx.player.name` = le pseudo : tableau des scores, fil des éliminations, MVP. « Vous » sans profil.
- Changer de profil en pleine partie : la suite de la partie compte pour le nouveau.
## Niveaux (levels.js)
- 50 niveaux, 1000 XP pour le premier puis 250 de plus à chaque niveau. Un grade tous les 5 niveaux, de Soldat à Général.
- Élimination 100, tête +25, assistance 25, zombie 15, vague 150, bombe posée ou désamorcée 150, drapeau capturé 300, rendu 50, zone 100,
  partie terminée 250, victoire +500.
## Statistiques
- `src/career/index.js` n'écoute que le bus d'événements ; les modes ne connaissent pas la carrière. Un nouveau mode compte tout seul s'il émet
  `round:start` (round 1), `actor:killed` et `match:end`.
- Une partie abandonnée garde ses éliminations et son XP, sans compter comme partie finie, victoire ou défaite.
- Les Zombies sont comptés à part, sinon ils écrasent le ratio. Précision : armes à feu seulement.
- Enregistré à la fin de chaque manche, en pause, en fin de partie et à la fermeture. `nova.profiles` = `{ v, last, list }` (store.js) ;
  la lecture ignore les données abîmées.
## Analyse par arme (arms.js, src/hud/careerstats.js)
Demande de Romain (29 déc. 2026) : une meilleure analyse statistique dans le profil, avec le ratio par arme.
- Onglet « Armes » : points forts, tableau à trier et à filtrer (éliminations, morts, ratio, précision, tête, rythme, dégâts, distance, temps en main),
  puis ce qui élimine le plus le joueur. Onglet « Statistiques » : ratio des 20 dernières parties et bilan par carte.
- Une mort compte pour l'arme en main. Une grenade n'est jamais « en main » : ni morts, ni ratio. Le temps en main ne compte que vivant et manche lancée.
- Un tir touche une fois au plus, même quand les plombs atteignent plusieurs adversaires.
- `profile.arms`, `killedBy`, `maps`, `armsSince`. Les morts par arme n'existaient pas avant : les anciennes éliminations restent affichées mais n'entrent pas dans
  le ratio, qui serait faux ; la page dit depuis quand il est mesuré. Les cartes d'un ancien profil partent de ses 10 dernières parties. `recent` en garde 30.
- Les points forts ne retiennent qu'une arme assez utilisée (10 éliminations et morts, 50 tirs, 3 minutes selon le cas).
- `damage:dealt` (core/combat.js) : dégâts réellement subis par un adversaire, avec l'arme.
## Défis et médailles (challenges.js)
Demande de Romain (24 déc.) : défis du jour, médailles, « faire tel mode », « tuer x personnes avec telle arme », et des icônes de plus en plus belles.
- Trois défis par jour : un mode, une arme, un défi de combat. Tirés de la date, donc les mêmes pour tous les profils de l'ordinateur (sauf une arme encore verrouillée, remplacée) ; ils changent à minuit
  (heure locale). 400 XP chacun, 600 de plus pour les trois.
- 32 médailles (combat, modes, armes) à quatre paliers, bronze, argent, or, diamant : 250, 750, 1500 et 3000 XP. Elles se lisent dans les statistiques
  du profil ; ce qui était déjà mérité avant leur arrivée est payé une fois, sans annonce.
- Dans le profil : `medals { id: palier }` et `daily { day, done[3], paid, level }`. Chaque gain émet `career:earned` (annonce en jeu, liste de fin de partie).
- L'écran de fin ne montre que le meilleur palier d'une médaille, six gains au plus (trois sur un écran bas), pour garder les boutons visibles.
## Insignes (src/hud/insignia.js)
- Dessinés en SVG par le code : aucun fichier à charger, aucun coût. Un dessin par grade (11) : fer, bronze, argent, or, puis glace et violet ;
  chevrons, étoiles, lauriers, ailes, rayons et couronne s'ajoutent en montant. Les points sous l'insigne montrent le niveau dans le grade.
## Tests
- `scripts/menu/careertest.cjs match|challenges|profiles|pad|arms`. Un test qui clique dans les menus doit d'abord créer un profil (voir menutest.cjs).
