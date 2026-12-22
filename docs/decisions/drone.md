# Décisions — Drone de reconnaissance (src/game/drone.js, src/hud/drone.js)

Demande de Romain (déc. 2026) : tous les 3 kills d'affilée sans mourir, un drone qui affiche les adversaires sur la carte pendant X s.
## Règles
- Constantes en tête de `src/game/drone.js` : `DRONE = { KILLS: 3, DURATION: 15 }`.
- Série du joueur seul (les bots n'ont pas de drone). Tir allié et suicide ne comptent pas. Mourir remet la série à zéro mais garde les
  drones déjà gagnés ; ils se cumulent (3, 6, 9…). La série continue d'une manche à l'autre si on survit ; tout repart à zéro à la manche 1.
- Lancement avec `KeyQ` (A en AZERTY, modifiable), croix ↓ à la manette (sinon lampe) : vivant, phase `live`, un seul drone à la fois.
  3 / 4 / 5 étaient déjà pris par les grenades. Une mort n'arrête pas le vol, un début de manche oui.
- Tous les modes sauf Zombies (la horde est toujours visible sur la carte).
## Affichage
- Minimap : tous les ennemis vivants en direct, petit point sur le bord si hors de portée ; carte entière (N) : tous.
- Pastille au-dessus de la santé : losanges de progression, « DRONE PRÊT » + touche, puis compte à rebours.
## API
- `ctx.drone` : `streak, progress, charges, active, timeLeft, canLaunch, launch(), update()`.
- Événements : `drone:ready {charges, streak}`, `drone:launch {duration}`, `drone:end`.
- Test : `node scripts/game/dronetest.cjs [dossier de captures]` (serveur vite sur :5199).
