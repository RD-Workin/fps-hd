# Décisions — Match à mort par équipe (src/game/tdm.js)

`game.mode === 'tdm'`, objet à part branché dans la façade de createGame. Déroulement partagé avec la Domination : `src/game/teamScore.js`. Effectifs et camp de départ : ceux de l'objet R&D.
## Règles
- Demande de Romain (déc. 2026) : pas de vies, juste un score, la première équipe à X gagne, 1 élimination = 100.
- 100 points par ennemi éliminé, tête ou non ; tir allié mortel et suicide : 0. Pas de manches, pas de limite de temps.
- Score cible : 5000 par défaut (`setTdmSettings({ score })`), pris en compte au début de la partie. Repère (bots, joueur immobile) :
  10c10 à 5000 ≈ 3 min, 5c5 à 3000 ≈ 3 min.
- Départ : chaque équipe à son point de départ. Réapparition après 4 s, protection 2 s et santé qui remonte (respawn.js).
- Lieu de réapparition : `quietSpawns.js` (partagé avec la mêlée) : loin des ennemis et hors de leur vue, un coéquipier à moins de 20 m si possible, mais pas là où plusieurs sont déjà regroupés.
## Bots
- `src/bots/lanes.js` : le terrain ouvert est découpé en zones tous les 16 m environ, reliées entre voisines (calculé une fois, pendant le compte à rebours).
- Chaque bot suit un itinéraire de zones, vers un ennemi que ses coéquipiers ne chassent pas déjà, ou (30 %) vers le coin que son équipe délaisse. Une zone coûte plus cher au-delà d'un coéquipier : les bots avancent surtout seuls ou à deux.
- Avant, chacun prenait le plus court chemin vers l'ennemi le plus proche (`assignHunt`, gardé pour la mêlée où chacun est seul), donc tout le monde au milieu.
- Mesure : `node scripts/bots/spread.cjs <url>/ <tdm|ffa|ctf> <parCamp> <secondes> [carte.png]`. Trois séries de 180 s en 10c10 : temps passé avec 5 bots ou plus dans 8 m : 9 à 21 % avant, moins de 1 % après (20c20 : 44 % puis 11 %) ; terrain occupé : environ deux fois plus.
## API
- `score {us, them}` en points, `scoreToWin`, `elapsed` (s), `settings.score`, `lastResult {weWon, mvp, mode:'tdm'}`. `roundTimeLeft` = Infinity.
- `actor.tdm = {respawnAt}` pendant la partie. Événements : `round:start {mode:'tdm'}`, `player:respawn` / `actor:respawn`, `match:end`.
