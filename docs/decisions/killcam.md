# Décisions — killcam

Statut : FAIT. Fichiers : src/hud/killcam.js (enregistrement, montage, caméra), src/hud/bullets.js (balles lentes).
Test : `node scripts/weapons/killcamshot.cjs <dossier> [mode] [arme|frag|strike] [distance]` (vite sur :5199).

## Par les yeux du tueur (choix de Romain)
Première version en 1re personne illisible, remplacée un temps par une vue derrière l'épaule, puis reprise une fois ses défauts corrigés :
- Rediffusion plus longue que la réapparition, coupée avant le tir fatal : tout est maintenant calé sur `respawnAt`.
- Les bots tirent selon une probabilité, pas selon leur viseur : le réticule était à côté. `gaze` tourne la vue rejouée vers la
  cible autour de chaque tir (0,5 s), et exactement sur le point touché dans les 0,3 dernières secondes.
- Balle invisible dans l'axe du canon : balles lentes à traînée (bullets.js), parties du canon affiché à l'écran.
- Les tirs du combat en cours se mélangeaient à la rediffusion : ils sont coupés.
Vue extérieure seulement là où ses yeux ne montrent rien : explosions (grenade, collante, mortier, Claymore), couteau de lancer,
survivant tombé seul.

## Montage
- 0,6 s après la mort. Arme, bras et lunette du tueur : `fpview.js`, le même montage que la vue spectateur. Il vise quand il tire.
- `lead` : jusqu'à 2,6 s d'action, balles à 110 m/s avec traînée (rouge : tueur, bleu : joueur), 0,4 s finales à ×0,5.
- `flight` : tout se fige, la balle fatale traverse (0,4 à 1 s). L'arme s'abaisse (en visée mécanique elle cacherait la victime),
  la lunette reste ; de loin, léger zoom (`SIZE`).
- `hold` : le joueur tombe, le regard suit le corps, la ligne du tir reste. Couteau : pas de balle, le coup est rejoué.
- Le tout est calé sur `respawnAt` du joueur : on raccourcit `lead` puis `hold`, jamais le tir fatal.
- Grenade et mortier (`weapon` 'frag' / 'strike') : caméra près de l'explosion, trajectoire tracée, nom du tueur au bord de l'écran.
- Étiquettes VOUS et nom du tueur ; fiche : arme, distance, balles reçues et dégâts, PV restants, autres tireurs.

## Technique
- `bot:fire` porte `end` (point d'arrivée réel). Tampon 30 Hz × 21,5 s, 100 acteurs, avec rechargement et posture.
- Une rediffusion lit un extrait copié (`clipFrom`), jamais le tampon : l'enregistrement continue derrière elle.
- Le tueur et le joueur sont deux soldats à part : le vrai tueur peut être mort ou réapparu.
- `ctx.replay` est posé pendant la rediffusion : les bots ne posent plus leur modèle, `ctx.effects` et les sons de tir du combat
  en cours sont coupés (`ctx.replay.mute`, levé le temps des effets rejoués).
- Ne pas appeler `pose()` avec dt = 0 : le mixer ne réécrit pas les os et les rotations s'accumulent.
- Balles en mélange normal : en additif elles disparaissent sur les murs clairs.

## Killcam finale : l'action de la partie
- Fin de partie : (explosion de la nuke) → bannière du résultat → action → écran de fin. Espace ou clic pour passer, pris en compte
  après 0,5 s (les derniers tirs du match ne doivent pas la couper). Tous les modes sauf Zombies. Aucune élimination : pas de rediffusion.
- N'importe qui sur n'importe qui, joueur compris. Note à chaque élimination (`scoreAction`, réglages `BEST`) : série du même tueur
  (6 s d'écart au plus, 18 s en tout, pèse le plus), tête, distance au-delà de 15 m, tueur sous 30 PV, bonus au joueur (15, 60 pour une série),
  malus au mortier. À égalité la première reste. Ne comptent pas : tirs alliés, tueur déjà mort, victimes de la nuke.
- Le délai était de 3,5 s / 6 s : les doublés et triplés d'un joueur, souvent à 4 ou 5 s d'écart, comptaient comme des éliminations
  simples et perdaient contre un tir à la tête de bot. Les temps morts d'une série lente sont coupés (`K.cuts`). Test : `besttest.cjs`.
- L'extrait de la meilleure est gardé (images, tirs, grenades, armes, équipes) : il survit au changement de camp et aux manches.
- `ctx.replay.final` : les vrais modèles reprennent arme, uniforme et place d'alors, tombent quand ils sont tombés, puis sont remis
  en état ; les morts restent masqués ensuite. Le joueur spectateur est un troisième soldat à part.
- Vue par les yeux du tueur, joueur compris (sa visée enregistrée) ; le tir figé est réservé à la dernière victime. Bleu : camp du joueur, rouge : ennemi.
- Le déroulé (`updateEnding`, hud/index.js) est en temps de jeu ; Échap pendant la rediffusion ouvre directement l'écran de fin.
- Test : `scripts/weapons/finalcam.cjs`.

## Killcam de la manche (Recherche & Destruction)
- Entre deux manches : bannière (2,9 s) → `playRound` → manche suivante aussitôt, aussi si on passe avec Espace ou clic.
- Montre la dernière élimination de la manche (et la série de son auteur), même si la manche finit par la bombe ou au temps.
  Aucune élimination : pause normale de 5 s. Dernière manche : seulement l'action de la partie.
- Le joueur est la dernière victime : sa killcam personnelle est remplacée par celle-ci. S'il regarde encore sa mort, on l'attend.
- `game.replayHold` ('wait' | 'play') prolonge la pause ; pendant 'play' tout le monde est figé, la bombe s'arrête et
  `applyDamage` ne fait rien (`ctx.replay.round`). Une nuke lancée passe devant : pas de killcam.
- Test : `node scripts/weapons/roundcam.cjs <dossier|-> [cas,cas]`.
