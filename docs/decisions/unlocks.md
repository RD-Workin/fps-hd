# Décisions — Déblocages par niveau (src/career/unlocks.js)

Demandes de Romain (27 déc. 2026) : « déblocage d'armes et accessoires avec les montées de niveau (pour les classes) », « avec une analyse pour
savoir à quel niveau mettre tel ou tel objet », puis « des niveaux sur les armes (on débloque les accessoires au fur et à mesure) ».
Remplace son choix du 23 déc. (« rien ne se débloque »). Les niveaux choisis sont de Claude.
## Règles
- Niveau du joueur -> armes. Niveau de chaque arme -> ses accessoires. Départ : NV-4, Frelon, P9. L'équipement (grenades, etc.) reste libre.
- Rien n'est enregistré : tout se calcule depuis l'XP du profil et `profile.weapons[id]` (100 par élimination, 25 de plus à la tête). Ce qui a été
  joué avant compte donc déjà. Les zombies ne comptent pas pour les armes.
- Une classe qui demande une arme verrouillée joue avec la plus proche (`STAND_IN`) et reprend la sienne au bon niveau ; pareil pour ses accessoires.
  `loadout.classes` / `current` = ce qui se joue, `wanted(i)` = ce qui est enregistré.
- Un déblocage en pleine partie sert dès la vie suivante. Une arme verrouillée se ramasse et prend alors des niveaux. Course aux armes et Infecté
  donnent leurs armes comme avant ; les bots ne sont pas concernés.
- Défi du jour « avec telle arme » : jamais une arme verrouillée (`daily.level` = niveau au premier défi du jour, pour qu'il ne change pas en route).
- Trois emplacements de classe s'ouvrent avec leur arme : [classes.md](classes.md).
## Analyse : les armes
- Temps pour abattre un adversaire à 100 PV, au corps, à 5 / 15 / 30 / 50 m (s) :
  NV-4 0,30 0,30 0,30 0,40 · C-2 0,27 partout · KR-7 0,20 0,20 0,20 0,30 (et tête en 1 balle) · Frelon 0,22 0,30 0,38 0,60 ·
  Vega 0,27 0,36 0,45 0,72 · Enclume 0,24 partout, 100 coups · SR-3 2 balles, 1,0 · SR-8 1 balle au torse · Brisant 1 coup de près, rien à 30 m ·
  P9 0,45 0,60 0,60 0,90 · G45 0,34 0,51 0,51 0,68 · M50 0,45 0,45 0,68 0,90.
- D'où l'ordre : d'abord un style de jeu nouveau à chaque fois (pompe 2, précision 4, second PM 6), puis des armes un peu meilleures (C-2 10),
  puis les plus fortes (Enclume 20, KR-7 25, SR-8 30). Les dix nouvelles armes sont intercalées selon leur puissance, le Colosse à 40. La Murène est à 38 et le Trident à 45, entre les armes existantes. La Vipère (dessin de la MP7) est au niveau maximum, 50, comme Romain l'a demandé : environ 108 parties.
- Rythme estimé (20 éliminations par partie, une sur deux gagnée, défis et médailles compris) : niveau 10 en 6 parties, 20 en 20, 30 en 41, 40 en 72.
  Avec 12 éliminations par partie : 9, 28, 60, 101. Ce sont des calculs, pas des mesures.
## Analyse : les accessoires
- Éliminations cumulées par niveau d'arme : 5, 13, 24, 38, 55, 75, 98, 124, 153, 185, 220. Les trois premiers viennent en une ou deux parties.
- Ordre par catégorie (`ORDER`) : d'abord ce qui sert le plus à cette arme (point rouge, ou poignée pour les armes lourdes), le silencieux tôt sur les
  PM, le grand chargeur tard car il n'a presque pas de défaut, la lunette ×4 en dernier. La C-2 a déjà un point rouge : elle commence par la poignée.
- Depuis le 29 déc. 2026, un second accessoire arrive aux mêmes niveaux (`ALSO`) : deux fois plus de choix sans rallonger la montée, et ce qui était débloqué le reste.
- Snipers et pistolets : un par niveau, cinq au plus. Le silencieux des snipers reste au niveau 3, le grand chargeur au plus tard au niveau 6.
## Ajouter une arme ou un accessoire
- Arme : une ligne dans `WEAPON_LEVELS` et une dans `STAND_IN`. Accessoire : sa place dans `ORDER` ou `ALSO` (sinon il vient en dernier). Un identifiant absent du jeu est ignoré.
## Affichage
- Les menus demandent `ctx.unlocks.lock(type, id, arme)` : null, ou { text, have, need }. `rules` reçoit la règle des autres types (camouflages).
- Page Classes : cadenas et niveau, un élément verrouillé se consulte sans se choisir. Carrière, onglet Déblocages. Annonces `career:level` {…, from}
  et `career:weapon` { id, level, from }. Écran de fin : ligne « Débloqué ».
## Tests
`scripts/menu/unlocktest.cjs [dossier]`.
