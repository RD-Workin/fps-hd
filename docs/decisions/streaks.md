# Décisions — Séries de kills (src/game/streaks.js, drone.js, supply.js, strike.js, src/hud/streaks.js)

Demandes de Romain (déc. 2026) : un drone tous les 3 kills d'affilée sans mourir, puis « plus de séries de kills : un ravitaillement à 5
et une frappe à 7, à la suite du drone ». Les réglages ci-dessous ont été choisis par Claude, il n'a pas donné de détails.
## Règles communes
- `REWARDS` dans `src/game/streaks.js` : drone tous les 3 kills (`KeyQ`, A en AZERTY), caisse tous les 5 (`KeyY`), frappe tous les 7 (`KeyU`).
  3 / 4 / 5 étaient déjà pris par les grenades.
- Série du joueur seul (les bots n'ont pas de récompenses). Tir allié, suicide et kills de la frappe ne comptent pas (une frappe ne paie pas la suivante).
- Mourir remet la série à zéro mais garde les récompenses gagnées ; elles se cumulent. Survivre à la manche garde la série ; tout repart à
  zéro à la manche 1. Un début de manche arrête ce qui est en cours.
- Utilisable vivant, en phase `live`. Tous les modes sauf Zombies (horde déjà visible, kills trop faciles) et Course aux armes (`game.noStreaks`).
- Manette, croix ↓ : appui court = première récompense prête (drone, caisse, frappe), appui long ou rien de prêt = lampe.
## Drone — `DRONE = { DURATION: 15 }`
Tous les ennemis vivants en direct sur la minimap (petit point au bord si hors de portée) et la carte (N). Une mort n'arrête pas le vol.
## Caisse — `SUPPLY = { DURATION: 25, RADIUS: 2.6, HEAL: 30 }`
- Posée devant le joueur. Une fois par caisse : munitions et grenades au complet. Dans le cercle : 30 PV/s, pour lui et ses alliés.
- Compétitif : munitions, gilet et casque ; ni soin ni grenades (pas de régénération dans ce mode, grenades en boutique).
## Frappe — `STRIKE = { SHELLS: 6, DELAY: 2.5, GAP: 0.45, SPREAD: 7, RADIUS: 7.5, CORE: 2.5, DAMAGE: 150 }`
- La touche ouvre la carte entière : souris ou stick droit déplace la cible, on peut encore marcher ; clic gauche tire, clic droit ou la touche
  annule (récompense gardée). Mourir pendant la visée ferme la carte.
- Les obus éclatent sur la première surface sous le ciel, la rue de préférence : sous un toit ou derrière un mur, on est à l'abri.
- Alliés épargnés, joueur non. Les bots ennemis proches fuient par `bot.dodge(pos, left)`, le réflexe des grenades (`src/bots/bot.js`) : à garder compatible.
- Effets sans nouvelle lumière (celle de la bombe est réutilisée) ni nouvelle texture (`effects.shell`). Au rendu logiciel, sans carte graphique : environ +10 à 25 % en moyenne
  par rapport au repos, avec des images isolées jusqu'à deux fois plus longues. Non mesuré sur un vrai Mac.
## Affichage
Trois pastilles au-dessus de la santé (progression « 2 / 5 », touche dorée si prête avec ×N, compte à rebours en cours). Caisse et zone de frappe sur les cartes.
## API
- `ctx.streaks` : `list, enabled, count, stock, ready(id), spend(id), next, update(dt)` ; `ctx.drone`, `ctx.supply`, `ctx.strike` : `active, canLaunch, launch(), cancel(), update(dt)`.
- Événements : `streak:ready {id, streak, stock}`, `drone:launch`, `drone:end`, `supply:drop`, `supply:taken {comp}`, `strike:aim`, `strike:call {pos, close}`, `strike:shell`, `strike:impact`.
- Test : `node scripts/game/streaktest.cjs [dossier de captures|-] [parties]`, parties `sd,comp,ctf,tdm,ffa,rules,perf` (serveur vite sur :5199).
