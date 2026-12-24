# Décisions — Séries de kills (src/game/streaks.js, drone.js, supply.js, strike.js, nuke.js, botStreaks.js, src/hud/streaks.js, nuke.js)

Demandes de Romain (déc. 2026) : un drone tous les 3 kills d'affilée sans mourir, puis « plus de séries de kills : un ravitaillement à 5
et une frappe à 7, à la suite du drone ». Ensuite : « la Nuke quand on fait 25 kills sans mourir, une explosion qui fait gagner la partie »,
et « s'assurer que les bots utilisent bien leur killstreak » (jusque-là, seul le joueur avait des séries). Les réglages ci-dessous ont été choisis par Claude, il n'a pas donné de détails.
## Règles communes
- `REWARDS` dans `src/game/streaks.js` : drone tous les 3 kills (`KeyQ`, A en AZERTY), caisse tous les 5 (`KeyY`), frappe tous les 7 (`KeyU`), nuke à 25 (`KeyI`).
  3 / 4 / 5 étaient déjà pris par les grenades.
- Mêmes règles pour le joueur et pour chaque bot (`streaks.of(actor)`). Tir allié, suicide et kills de la frappe ne comptent pas (une frappe ne paie pas la suivante).
- Mourir remet la série à zéro mais garde les récompenses gagnées ; elles se cumulent. Survivre à la manche garde la série ; tout repart à
  zéro à la manche 1. Un début de manche arrête ce qui est en cours.
- Utilisable vivant, en phase `live`. Tous les modes sauf Zombies (horde déjà visible, kills trop faciles) et Course aux armes (`game.noStreaks`).
- Manette, croix ↓ : appui court = nuke si elle est prête, sinon première récompense prête (drone, caisse, frappe), appui long ou rien de prêt = lampe.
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
## Nuke — `NUKE = { COUNTDOWN: 10, WAVE: 0.9, SHOW: 4.5 }`
- 10 s de compte à rebours avec sirène, puis le camp du lanceur gagne la partie entière, quel que soit le score (`game.forceWin(actor, raison)`,
  dans chaque mode). Rien ne l'arrête, ni la mort du lanceur ni un changement de manche ; seule une partie finie avant l'annule.
- Les ennemis tombent sans `actor:killed` : ce ne sont pas des kills, les statistiques restent celles du combat.
- Éclair blanc, puis vue du ciel sur le champignon au milieu de la ville (`effects.nuke`, caméra dans `src/hud/nuke.js`), puis l'écran de fin.
- Pastille masquée quand le score à atteindre ne laisse pas le temps d'y arriver (Mêlée générale à 2000 points = 20 kills).
## Bots — `BOT_STREAKS` dans `src/game/botStreaks.js`
- Drone dès qu'il est gagné ; caisse quand le bot ou un allié proche est blessé, sinon après 15 s ; frappe sur le plus gros groupe d'ennemis connus
  (vus par le drone ou qui viennent de tirer), à ciel ouvert et loin de lui ; nuke tout de suite. Un bot ennemi peut donc faire perdre la partie.
- Délai par camp entre deux récompenses de même type (drone 35 s, caisse 40 s, frappe 50 s), sinon il y aurait un drone en permanence à 20 contre 20.
  Un drone à la fois par camp ; le joueur n'attend jamais ce délai.
- Drone allié : le joueur voit les ennemis comme avec le sien. Drone ennemi : alerte, et les bots sans cible se tournent vers un ennemi à moins de 32 m.
  Caisse alliée : utilisable par le joueur. Frappe ennemie : alerte et zone rouge sur la carte seulement si le joueur est dessous.
- Mesures, bots seuls (`node scripts/bots/streaks.cjs <mode> <par camp> <secondes>`) : MME 10c10, 10 min : 27 drones gagnés, 23 utilisés, un drone en
  l'air 23 à 35 % du temps par camp, 6 caisses, 1 frappe ; 261 kills contre 259 sans récompenses. MME 20c20 : 40 % du temps. Plus longue série de
  bot sur environ une heure simulée, tous modes : 11, donc aucune nuke.
## Affichage
Quatre pastilles au-dessus de la santé (progression « 2 / 5 », touche dorée si prête avec ×N, compte à rebours en cours). Caisse et zone de frappe sur les cartes.
## API
- `ctx.streaks` : `list, enabled, count, stock, ready(id), spend(id), next, update(dt)` ; `ctx.drone`, `ctx.supply`, `ctx.strike`, `ctx.nuke` : `active, canLaunch, launch(actor), cancel(), update(dt)`.
- Événements : `streak:ready {id, streak, stock}` (joueur seul), `drone:launch {actor}`, `drone:end {actor}`, `supply:drop {actor, pos}`, `supply:taken {comp}`, `strike:aim`, `strike:call {actor, pos, close}`, `strike:shell`, `strike:impact`, `nuke:launch {actor}`, `nuke:tick {left}`, `nuke:blast {actor, pos}`.
- Test : `node scripts/game/streaktest.cjs [dossier de captures|-] [parties]`, parties `sd,comp,ctf,tdm,dom,ffa,rules,bots,perf` (serveur vite sur :5199).
