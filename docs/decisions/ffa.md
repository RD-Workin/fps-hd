# Décisions — Mêlée générale (src/game/ffa.js)

`game.mode === 'ffa'`, objet à part comme le CTF, branché dans la façade de createGame.
## Règles
- Demande de Romain (22 déc. 2026) : mêmes règles que le match à mort par équipe (tdm.md), chacun pour soi. Remplace les vies et le « dernier survivant ».
- Le joueur + N bots (1–39, 11 par défaut). Carte : la Citadelle (`world.coreBounds`, sites A/B classiques).
- 100 points par élimination, tête ou non. Réapparitions illimitées après 4 s, protection 2 s. Pas de limite de temps.
- Le premier joueur au score cible gagne : 2000 par défaut (`setFfaSettings({ bots, score })`), pris en compte au début de la partie.
  Repère (bots, joueur immobile) : 12 joueurs à 2000 ≈ 6 min, 8 joueurs à 1500 ≈ 6 min.
- Classement : score, puis moins de morts. Préparation 4 s (choix d'arme).
- Réapparition : cellules du nav au sol reliées à la cour de la citadelle (remplissage depuis le 1er spawn DEF, ≥ 1 m des murs), on garde
  parmi 28 tirages celle la plus loin des vivants et hors de leur vue (< 45 m).
## Hostilité
- `actor.ffa = {respawnAt, place}` sur chaque acteur pendant la mêlée. `core/teams.js` : `friends(a, b)` (même équipe ET pas de mêlée)
  / `foes(a, b)`. Utilisé par combat.js (pas de « tir allié »), bots/bot.js (perception, tir à travers un « allié », pas de partage de renseignement),
  grenades, stats R&D, assistances HUD. Le champ `team` ne sert plus qu'à l'uniforme : bots 'DEF' (tous en tenue ennemie), joueur 'ATK'
  ⇒ minimap / grande carte / sons ennemis marchent sans changement.
- Spectateur en attendant de réapparaître (core/player.js) : n'importe quel joueur vivant.
## Bots
- `Brain.assignHunt` (partagé avec le match à mort par équipe) : chaque bot connaît à peu près (erreur 2–10 m, 3 m quand ≤ 4 vivants) la position du joueur le plus proche et y va
  (70 %), sinon il rôde (30 m). Destination gardée 6–12 s ou jusqu'à l'arrivée. Combat et traque : bot.js inchangé. ~1 bot sur 6 en sniper, les autres avec des armes variées (bots/arms.js).
## API / événements
- `scoreToWin`, `scoreOf(a)` (points), `placeOf(a)` (1 = premier), `standings()`, `rival` (meilleur des autres), `elapsed` (s), `winner`, `ranking[]` (fin de partie).
  `score {us, them}` = le joueur / le meilleur des autres. `roundTimeLeft` = Infinity.
- `round:start {mode:'ffa'}` une fois, `round:live`, `player:respawn` / `actor:respawn`, `match:end {weWon, mode:'ffa', winner, place, reason, score}`.
- HUD : barre du haut VOUS + place / meilleur adversaire, avec barre vers l'objectif ; Tab = un seul classement.
