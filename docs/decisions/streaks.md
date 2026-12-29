# Décisions — Séries de kills (src/game/streakInfo.js, streaks.js, un fichier par série, targets.js, blast.js, streakModels.js, botStreaks.js, src/hud/streaks.js, marks.js, nuke.js)

Demandes de Romain (déc. 2026) : un drone tous les 3 kills d'affilée sans mourir, puis « plus de séries de kills : un ravitaillement à 5
et une frappe à 7, à la suite du drone ». Ensuite : « la Nuke quand on fait 25 kills sans mourir, une explosion qui fait gagner la partie »,
et « s'assurer que les bots utilisent bien leur killstreak » (jusque-là, seul le joueur avait des séries). Les réglages ci-dessous ont été choisis par Claude, il n'a pas donné de détails.

27 déc. 2026, Romain : plus de séries à la Call of Duty (« RC XD, unité canine qui serait des zombies, foudroiement, hélicoptère de combat qu'on peut détruire en tirant
dessus »), une veste balistique « pour ajouter du shield », et « un nombre de kill à atteindre pour les débloquer (selon leur efficacité) ».
Il a choisi **trois séries par classe, plus la nuke toujours disponible** : l'écran de jeu garde quatre pastilles.
## Règles communes
- `REWARDS` dans `src/game/streakInfo.js` (prix, noms, texte, icône : la seule liste, lue par le HUD, les classes, les touches, la carrière et la killcam).

| Série | Kills | Kills par usage (bots, MME 10c10 et Domination 14c14) |
|---|---|---|
| Drone | 3 | renseignement |
| RC-XD | 4 | 0,6 |
| Caisse | 5 | soin et munitions |
| Veste | 6 | une deuxième vie |
| Mortier | 7 | 1,5 |
| Foudroiement | 9 | 2,0 |
| Meute | 10 | 1,4, et elle occupe tout le camp d'en face |
| Hélicoptère | 12 | 2,2 |
| Nuke | 25 | la partie |

  Mesure : `node scripts/bots/streaks.cjs tdm 10 640 11 give` et `dom 14 640 13 give` (une série offerte toutes les 8 s). 10 à 17 usages de chaque par partie : un ordre de grandeur, pas plus.
- Choix par classe : `streaks` dans `src/weapon/loadout.js` (page Classes). Une nouvelle prend la place de la plus ancienne choisie. 28 déc. 2026, Romain : cliquer sur une série choisie la retire, et la nuke n'est plus dans la liste (comprise de base, rappelée dans la description). Une classe peut donc avoir moins de trois séries, même aucune : `cleanPicks` ne complète plus la liste. Seules les séries choisies se gagnent ; une série en stock reste utilisable
  quelle que soit la classe. Chaque bot en tire trois au début de la partie.
- `ctx.streaks.give(actor, id)` donne une série hors kills (prévu pour les colis d'Escouade) : sa pastille et sa touche apparaissent même si la classe ne l'a pas.
- Mêmes règles pour le joueur et pour chaque bot (`streaks.of(actor)`). Tir allié, suicide et kills d'une série ne comptent pas (`isStreakKill` : une frappe ne paie pas la suivante).
- 28 déc. 2026, Romain : « une fois qu'une série est obtenue, elle ne peut plus être obtenue tant qu'on n'a pas validé les 2 autres ». Avec drone, caisse, mortier : à 3, 5 et 7,
  puis tout se rouvre et le compte repart de zéro (drone suivant au 10e kill). Avant, chaque série revenait tous les N kills. « Quand on meurt c'est remis à 0 » : le compte et le blocage.
  La nuke est à part, tous les 25 kills d'affilée. Une classe d'une seule série la regagne donc tous les N kills (choix de Claude, pas demandé). Pastille « ✓ fait » : obtenue, attend les autres.
  Code : `got`, `run` et `renew` dans `streaks.js`, `streaks.locked(id, a)`, `streaks.toward(id, a)`, événements `streak:earned {actor, id}` (tous) et `streak:renew` (joueur).
- 28 déc. 2026, Romain : « 2 assistances permettent de débloquer 1 cran ». Deux assistances valent un kill pour les séries de la classe (`ASSISTS`), joueur et bots, perdues à la mort.
  La nuke reste à 25 vrais kills (choix de Claude, annoncé à Romain). Une assistance = avoir blessé l'ennemi depuis sa dernière vie sans le tuer, vivant au moment du kill.
  Les blessures d'une série de kills n'en donnent pas. Source unique : `actor:assist {actor, victim, killer}` émis par `core/combat.js`, lu aussi par le tableau des scores et la carrière
  (avant, chacun comptait de son côté, et les grenades des bots étaient oubliées). Pastille : « 1½ / 3 » quand une assistance attend la suivante.
- Mourir remet la série à zéro mais garde les récompenses gagnées ; elles se cumulent. Survivre à la manche garde la série ; tout repart à
  zéro à la manche 1. Un début de manche arrête ce qui est en cours.
- Utilisable vivant, en phase `live`. Tous les modes sauf Zombies (horde déjà visible, kills trop faciles) et Course aux armes (`game.noStreaks`).
- 29 déc. 2026, Romain : les touches ne visent plus une série mais une place dans la file (`SLOT_KEYS`, `streaks.queue`) : A lance la première prête, 3, 4 et 5 la 2e, la 3e, la 4e
  (défauts choisis par Claude, réglables dans Commandes). La plus ancienne d'abord, les suivantes avancent : A plusieurs fois les lance toutes (une frappe attend le choix de la cible).
  Hors de la file : une série déjà en cours, et une série unique qu'un autre utilise (`taken` : hélicoptère, meute, nuke, foudroiement), pastille « ATTEND ». 3, 4 et 5 ne lancent plus les grenades.
- Manette, croix ↓ : appui court = nuke si elle est prête, sinon la première de la file, appui long ou rien de prêt = lampe.
## Drone — `DRONE = { DURATION: 15 }`
Tous les ennemis vivants en direct sur la minimap (petit point au bord si hors de portée) et la carte (N). Une mort n'arrête pas le vol.
## Caisse — `SUPPLY = { DURATION: 25, RADIUS: 2.6, HEAL: 30 }`
- Posée devant le joueur. Une fois par caisse : munitions et grenades au complet. Dans le cercle : 30 PV/s, pour lui et ses alliés.
## Frappe — `STRIKE = { SHELLS: 6, DELAY: 2.5, GAP: 0.45, SPREAD: 7, RADIUS: 7.5, CORE: 2.5, DAMAGE: 150 }`
- La touche ouvre la carte entière : souris ou stick droit déplace la cible, on peut encore marcher ; clic gauche tire, clic droit ou la touche
  annule (récompense gardée). Mourir pendant la visée ferme la carte.
- Les obus éclatent sur la première surface sous le ciel, la rue de préférence : sous un toit ou derrière un mur, on est à l'abri.
- Alliés épargnés, joueur non. Les bots ennemis proches fuient par `bot.dodge(pos, left)`, le réflexe des grenades (`src/bots/bot.js`) : à garder compatible.
- Effets sans nouvelle lumière (celle de la bombe est réutilisée) ni nouvelle texture (`effects.shell`). Au rendu logiciel, sans carte graphique : environ +10 à 25 % en moyenne
  par rapport au repos, avec des images isolées jusqu'à deux fois plus longues. Non mesuré sur un vrai Mac.
## Cibles des séries — `src/game/targets.js`
RC-XD, hélicoptère et zombies de la meute ne sont pas des acteurs (ni score ni réapparition) : `ctx.targets` les ajoute aux balles, au couteau, aux explosions et aux yeux des bots.
`core/combat.js` leur passe les dégâts par `takeHit`. Les balles d'un camp traversent ce qui est à lui. Chaque dégât porte l'identifiant de la série dans `opts.weapon` (`rcxd`, `strike`, `lightning`, `heli`, `pack`).
## RC-XD — `RCXD` dans `src/game/rcxd.js`
- Le joueur conduit (mêmes touches que la marche, la souris tourne la voiture, Espace saute), son soldat reste debout sans défense. Clic ou J fait exploser ; fin de batterie (25 s) ou mort du soldat aussi.
- Une balle la détruit sans explosion mortelle. Celle d'un bot suit la navigation vers l'ennemi le plus proche.
- Que des entrées de `ctx.input` : souris, manette et tactile.
## Veste — `VEST = { SHIELD: 100 }`
Usée avant la santé, sur toutes les sources de dégâts. Perdue à la mort et au changement de manche.
## Foudroiement — `LIGHTNING` dans `src/game/strike.js`
Même carte de visée que le mortier, trois clics ; clic droit reprend la dernière cible. Trois avions en formation, trois bombes chacun en ligne. Un toit protège.
## Meute — `PACK` dans `src/game/pack.js`
Horde du mode Zombies (`src/zombies`), dix zombies qui sortent du sol près du lanceur, 35 s. Les 50 Mo de modèles ne sont chargés que 5 kills avant le prix, par le joueur ou un bot qui a choisi la meute.
## Hélicoptère — `HELI` dans `src/game/heli.js`
Vole seul 40 s autour des ennemis, tire par rafales sur ceux qu'il voit (murs, toits et fumée cachent). 1100 points de vie, soit environ 37 balles de NV-4 ; les bots comptent pour 60 %. Un seul en l'air à la fois.
Abattu, il tombe en flammes : +200 XP. Les bots l'abattent rarement (1 sur 20 dans la mesure).
## Killcam
Foudroiement comme le mortier, RC-XD comme une grenade. Rien pour l'hélicoptère et la meute : la vue du lanceur n'aurait rien montré.
## Modèles et sons
Voiture, hélicoptère et avion en géométrie procédurale (`streakModels.js`), sons synthétisés (`rotor`, `motor`, `jet`, `growl`), voix `announcer2.mp3` à part pour ne pas réencoder les autres. Ces voix n'ont pas été
relues par Whisper (modèle inaccessible le jour où elles ont été faites).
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
- Événements : `streak:ready {id, streak, stock}` (joueur seul), `drone:launch {actor}`, `drone:end {actor}`, `supply:drop {actor, pos}`, `supply:taken`, `strike:aim`, `strike:call {actor, pos, close}`, `strike:shell`, `strike:impact`, `nuke:launch {actor}`, `nuke:tick {left}`, `nuke:blast {actor, pos}`.
- Test : `node scripts/game/streaktest.cjs [dossier de captures|-] [parties]`, parties `sd,ctf,tdm,dom,ffa,rules,bots,perf` (serveur vite sur :5199).
