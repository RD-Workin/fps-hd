# Décisions — Course aux armes (src/game/gungame.js, src/hud/gungame.js)

`game.mode === 'gun'` : la Mêlée générale (ffa.js, paramètre `V`) avec une arme imposée. Lieux, réapparitions, hostilité et chasse des bots : voir ffa.md.
## Règles
- Demande de Romain (23 déc. 2026) : « chaque kill te donne l'arme suivante, et le premier à finir la liste gagne », avec les 12 armes. Le reste a été choisi par Claude.
- Ordre (`LADDER`) : Vega, Frelon, Brisant, C-2, NV-4, KR-7, Enclume, SR-3, SR-8, M50, G45, P9. Les armes faciles d'abord, les pistolets à la fin.
- Couteau rapide (Romain, 27 déc. 2026) : une victime au couteau ne donne pas d'arme, elle recule d'un niveau (jamais sous le premier). `gun:back {actor, by, back}`.
- Le niveau (`a.ffa.steps`) monte d'un par élimination à l'arme : mourir autrement ne fait rien perdre, deux éliminations d'un coup font avancer de deux armes.
- Une seule arme en main, munitions illimitées (rechargement normal). Ni grenade explosive ni séries de kills : chaque élimination qui compte vient de l'arme
  imposée. Fumigène et flash gardés.
- Repère (12 bots de niveau Normal) : 5 min 40 à 6 min 50 sur 3 parties.
## Technique
- L'arme change dans `live()`, à l'image suivante, jamais dans `actor:killed` : l'événement part au milieu du tir de l'ancienne arme.
- Un bot attend 0,6 s avant de tirer avec sa nouvelle arme. Les armes en main sont construites pendant le compte à rebours.
- `scoreOf(a)` = armes finies, `scoreToWin` = 12. `game.weaponFor(a)`, `levelOf(a)`, `ladder`, `noStreaks`, `infiniteAmmo`, `grenadeKit`.
  `weapon.arm(id)` = cette arme et rien d'autre. Un mode qui définit `weaponFor` masque aussi le choix d'arme (loadout.js).
- Événement `gun:level {actor, level, weapon, last}`. La killcam montre l'arme de l'événement `actor:killed`, le tueur en a déjà changé.
- `setFfaSettings` passe désormais par la façade (Mêlée et Course), même si un autre mode est en cours.
## Affichage et test
- Liste des 12 armes sous le score : finies en bleu, en main en doré, trait orange = le meilleur des autres. Annonce quand quelqu'un est à la dernière.
- `node scripts/game/guntest.cjs [dossier|-] [rules,ui,match]` (serveur vite sur :5199).
