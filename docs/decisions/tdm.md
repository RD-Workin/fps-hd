# Décisions — Match à mort par équipe (src/game/tdm.js)

`game.mode === 'tdm'`, objet à part branché dans la façade de createGame. Effectifs et camp de départ : ceux de l'objet R&D.
## Règles
- Demande de Romain (déc. 2026) : pas de vies, juste un score, la première équipe à X gagne, 1 élimination = 100.
- 100 points par ennemi éliminé, tête ou non ; tir allié mortel et suicide : 0. Pas de manches, pas de limite de temps.
- Score cible : 5000 par défaut (`setTdmSettings({ score })`), pris en compte au début de la partie. Repère (bots, joueur immobile) :
  10c10 à 5000 ≈ 3 min, 5c5 à 3000 ≈ 3 min.
- Départ : chaque équipe à son point de départ. Réapparition après 4 s, protection 2 s et santé qui remonte (respawn.js).
- Lieu de réapparition : `quietSpawns.js` (partagé avec la mêlée) : loin des ennemis et hors de leur vue, plutôt près d'un coéquipier.
## Bots
- `Brain.assignHunt` (partagé avec la mêlée) : chacun va vers l'ennemi le plus proche (position approximative) ou rôde.
## API
- `score {us, them}` en points, `scoreToWin`, `elapsed` (s), `settings.score`, `lastResult {weWon, mvp, mode:'tdm'}`. `roundTimeLeft` = Infinity.
- `actor.tdm = {respawnAt}` pendant la partie. Événements : `round:start {mode:'tdm'}`, `player:respawn` / `actor:respawn`, `match:end`.
