# Décisions — killcam

Statut : FAIT. Fichiers : src/hud/killcam.js (enregistrement, montage, caméra), src/hud/bullets.js (balles lentes).
Test : `node scripts/weapons/killcamshot.cjs <dossier> [mode] [arme|frag|strike] [distance]` (vite sur :5199).

## Pourquoi plus à travers les yeux du tueur
- La rediffusion durait 6,4 s après la mort ; la réapparition est à 4 s (mêlée, match à mort, course aux armes), 5 s (domination)
  ou 3 s et plus (drapeau). Elle était coupée avant le tir fatal.
- Dans l'axe du canon une balle est un point, et un traceur réel ne vit qu'une ou deux images.
- Les bots tirent selon une probabilité, pas selon leur viseur : la vue FPS montrait un réticule à côté de la cible. Les ratés
  étaient redessinés au hasard.
- Les tirs du combat en cours (traceurs, impacts, sons) se mélangeaient à la rediffusion.

## Montage
- 0,6 s après la mort. Caméra derrière l'épaule du tueur (côté et hauteur choisis pour voir le point touché), joueur au centre.
- `lead` : jusqu'à 2,6 s d'action, balles à 110 m/s avec traînée (rouge : tueur, bleu : joueur), 0,4 s finales à ×0,5.
- `flight` : tout se fige, la balle fatale traverse (0,4 à 1 s). Au-delà de 16 m, ou si un angle cache la victime, la caméra la suit.
- `hold` : le joueur tombe, la ligne du tir reste.
- Le tout est calé sur `respawnAt` du joueur : on raccourcit `lead` puis `hold`, jamais le tir fatal.
- Grenade et mortier (`weapon` 'frag' / 'strike') : caméra près de l'explosion, trajectoire tracée, nom du tueur au bord de l'écran.
- Étiquettes VOUS et nom du tueur ; fiche : arme, distance, balles reçues et dégâts, PV restants, autres tireurs.

## Technique
- `bot:fire` porte `end` (point d'arrivée réel). Tampon 30 Hz × 9,5 s, 100 acteurs, avec rechargement et posture.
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
  (3,5 s d'écart au plus, 6 s en tout, pèse le plus), tête, distance au-delà de 15 m, tueur sous 30 PV, petit bonus au joueur,
  malus au mortier. À égalité la première reste. Ne comptent pas : tirs alliés, tueur déjà mort, victimes de la nuke.
- L'extrait de la meilleure est gardé (images, tirs, grenades, armes, équipes) : il survit au changement de camp et aux manches.
- `ctx.replay.final` : les vrais modèles reprennent arme, uniforme et place d'alors, tombent quand ils sont tombés, puis sont remis
  en état ; les morts restent masqués ensuite. Le joueur spectateur est un troisième soldat à part.
- La caméra suit le tueur et se tourne vers chaque victime ; le tir figé est réservé à la dernière. Bleu : camp du joueur, rouge : ennemi.
- Le déroulé (`updateEnding`, hud/index.js) est en temps de jeu ; Échap pendant la rediffusion ouvre directement l'écran de fin.
- Test : `scripts/weapons/finalcam.cjs`.
