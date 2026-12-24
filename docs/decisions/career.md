# Décisions — Carrière et profils (src/career/, src/hud/career.js)

Demande de Romain (24 déc. 2026) : un petit mode « Carrière - profil » avec niveaux, résumé des statistiques et choix d'un pseudo au lancement.
## Principes
- Rien ne se débloque et aucun niveau ne donne d'avantage : le jeu reste arcade (sa réponse du 23 déc.).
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
## Tests
- `scripts/menu/careertest.cjs match|profiles|pad`. Un test qui clique dans les menus doit d'abord créer un profil (voir menutest.cjs).
