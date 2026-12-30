# Décisions — Atouts des classes (src/gear/perks.js, src/hud/perks.js)

Demande de Romain (30 déc. 2026) : « On peut créer des atouts : les mêmes que MW3 (assassin - invi drone, resistance - bouclier explosion,
pillar - plus de balles dans le chargeur, silence de mort, sprinteur, etc) ». Les noms qu'il n'a pas donnés, les textes, les icônes, les réglages et les niveaux sont de Claude.
## Règles
- Trois groupes de cinq, un atout de chaque groupe par classe (`perk1`, `perk2`, `perk3` dans `nova.classes`). Actifs pour la vie en cours, comme les armes.
- Partout où l'on joue avec sa classe : ni en Course aux armes, ni en Infecté. Une classe enregistrée avant les atouts reçoit ceux de la classe par défaut.
- Tout est dans `PERKS` (noms, textes, icônes, niveaux) et `PERK` (chiffres). Le reste du jeu demande `ctx.perks.has(acteur, id)`.

| Groupe | Atout | Niveau | Effet |
|---|---|---|---|
| 1 | Pilleur | 1 | chargeurs +20 %, munitions x2 sur les corps |
| 1 | Sprinteur | 1 | sprint x2, souffle x1,5 plus vite |
| 1 | Mains agiles | 3 | recharge x0,65, sortie de l'arme x0,6 |
| 1 | Traceur | 11 | un ennemi blessé reste 5 s sur la carte de l'équipe |
| 1 | Angle mort | 19 | ignoré par l'hélicoptère, la meute et le RC-XD des bots |
| 2 | Assassin | 1 | invisible pour le drone, le détecteur, le Traceur et l'Œil de lynx ; tirer montre toujours |
| 2 | Résistance | 1 | explosions x0,45, flash x0,4 (une grenade collée tue toujours) |
| 2 | Visée éclair | 5 | visée x1,5 plus rapide |
| 2 | Raccourci | 9 | chaque série coûte un kill de moins, sauf la nuke |
| 2 | Double arsenal | 21 | une deuxième arme principale au lieu du pistolet |
| 3 | Silence de mort | 1 | pas x0,25 et inaudibles pour les bots |
| 3 | Tir instinctif | 1 | dispersion à la hanche x0,65, retour de sprint x1,5 |
| 3 | Rôdeur | 7 | pas de ralentissement en visant, 1 s de plus devant une Claymore |
| 3 | Démineur | 13 | Claymores, détecteurs et balises ennemis visibles à travers les murs (35 m), pas ennemis x1,8 |
| 3 | Œil de lynx | 16 | nom et distance de l'ennemi en vue près du réticule (130 m) |

- Les cinq atouts nommés par Romain sont ouverts au départ. Un atout verrouillé est remplacé par le premier de son groupe jusqu'au bon niveau (`openPerk`).
- Double arsenal : la deuxième arme et ses accessoires sont enregistrés à part (`second`, `attach3`), le pistolet n'est pas perdu. Jamais deux fois la même arme.
  Une arme ramassée remplace celle qu'on a en main (`placeOf` dans game/drops.js).
- Chiffres des armes : `withPerks` après `withAttach`, donc cumulés avec les accessoires, et montrés dans les barres de la page Classes.
## Bots
Trois atouts chacun, ceux de sa classe ([classes.md](classes.md)), avec les effets du joueur. Romain (30 déc. 2026) : « Et faut s'assurer que les bots aient aussi des accessoires & des classes ».
Un bot n'a ni viseur ni carte : là où l'effet passe par l'écran ou les mains du joueur, il devient (`BOT_` dans `PERK`) :
Visée éclair, sur la cible x0,8 du temps ; Tir instinctif, précision x1,15 en mouvement à moins de 10 m ; Rôdeur, pas de côté x1,25 ; Œil de lynx, vue x1,3 ;
Démineur, pas entendus x1,4 plus loin et objets posés vus à coup sûr à 14 m ; Traceur, son équipe va vers le blessé à moins de 30 m ; Sprinteur, il court plus tôt après un combat.
Assassin : environ un bot sur dix, pour que le drone du joueur garde son intérêt.
## Affichage
Les trois atouts 4,5 s au début de chaque vie. Carrière > Déblocages, annonce de niveau et écran de fin.
## Tests
`scripts/weapons/perktest.cjs levels|menu|game|bots [dossier]` (serveur vite sur :5199). R&D, bench 5c5 sur le port : attaque 64 % avant (22 manches), 61 % après (23) ; petit échantillon.
