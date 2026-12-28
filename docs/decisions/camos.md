# Décisions — Camouflages (src/career/camos.js, src/weapon/camoskin.js, src/hud/armory/camo.js)

Demande de Romain (27 déc. 2026) : « des camouflages sur les armes qu'on pourrait débloquer avec des défis (comme Black Ops 2) » :
« tire dans la tête, série sans mourir, éliminations, etc. ». Dessins, noms et seuils : choix de Claude, dessins originaux.
## Règles
- 17 camouflages par arme, gagnés arme par arme, pour toutes celles de `PRIMARIES` et `PISTOLS`. Une nouvelle arme les a sans rien faire :
  il lui faut un `cat` dans WEAPONS et un modèle HD (hdskin.js).
- Éliminations : Désert 10, Forêt 30, Urbain 75, Arctique 150. À la tête : Tigre 5, Crânes 15, Braise 40. Triplés (3 éliminations
  d'affilée sans mourir, avec cette arme), en cumulé d'une partie à l'autre : Écailles 1, Cerisier 3, Ruche 5. Romain, 28 déc. : pas de longue
  série, « impossible surtout avec le sniper » ; on augmente le nombre de triplés, pas leur longueur. À moins de 4 s de la précédente : Carbone 3, Foudre 10. Environ la moitié pour les pistolets, les
  armes de précision et le fusil à pompe, qui tuent moins vite.
- De loin (Romain, 28 déc., « longshot ») : Relief 5, Aurore 20. Distance selon l'arme (`farFrom`) : 45 m précision, 30 m fusils et armes
  lourdes, 20 m pistolets-mitrailleurs, 18 m pistolets, 12 m pompe et couteau de lancer. Couteau : en plein saut à la place.
- Or : les 14 de l'arme. Diamant : l'or sur toute la catégorie. Nova : le diamant sur toutes les armes. Ce qui est gagné le reste, même
  quand une arme s'ajoute à la catégorie. Les zombies ne comptent pas. Aucun XP, aucun avantage en jeu.
- Les éliminations et les tirs à la tête faits avant comptent, sans annonce ; le reste part de zéro.
- Un seul camouflage par arme, le même dans toutes les classes et tous les modes.
- Couteaux (demande de Romain, 27 déc.) : le couteau (rapide et celui des infectés) et le couteau de lancer ont les mêmes 17, avec moins
  d'éliminations : 5, 15, 40, 80 ; triplés 1, 2, 3 ; enchaînées 2, 5 (moins de 10 s pour le couteau de lancer, qu'il faut ramasser). Le couteau
  n'a pas de tir à la tête : 3, 8, 20 éliminations dans le dos à la place. Diamant : l'or sur les deux. Le Nova des armes ne demande pas les couteaux.
- Bots (demande de Romain, 27 déc. : « au hasard, plus d'or pour les vétérans ») : un camouflage par bot pour toute la partie, tiré selon son
  niveau (`camos` dans bots/skill.js). Recrue : 40 %, simples surtout. Normal, et toujours les alliés : 64 %, dont 5 % d'or et 1 % de diamant.
  Vétéran : 90 %, dont 20 % d'or, 10 % de diamant et 5 % de Nova.
## Données
- Profil : `weapons[id].triples`, `.doubles` et `.far` (et `.back`, `.air` pour le couteau) à côté de `kills` et `hs` ; `camos[id] = { won: [...], on }`. `ctx.career.camos(id)`, `camoOf(id)`, `wear(id, camo)`.
- Événements : `career:camo` { weapon, camo } gagné (annonce en jeu, écran de fin), `career:camos` changé.
## Rendu (camoskin.js)
- Motifs 512 px peints par le code au premier usage : aucun fichier, aucun coût. Projetés sur trois côtés dans l'espace du modèle (attribut
  `camoP`), donc pas d'UV à prévoir et le motif suit d'une pièce à l'autre.
- Le relief, l'usure et les ombres de la texture d'origine restent lisibles (écart à sa moyenne locale). Un matériau cloné par couple
  (matériau, camouflage) : une arme sans camouflage ne change pas.
- Accessoires (attachparts.js) : seules les coques sont peintes (`SHELL` : anod, tan, green, matte). Peindre après `dress()`, jamais avant.
- Restent nus : chargeur, lunette, verres, bandages (`BARE`, noms de pièces et de matériaux).
- Bots : les motifs et les shaders sont préparés pendant le chargement (`preloadCamos`), rien ne se compile en partie. Au loin, la foule
  (soldiers/crowd.js) garde un seul dessin par arme, teinté : autant d'appels de dessin avec ou sans camouflages (393 contre 393 à 40 contre 40).
- Visibles à la 1re personne, sur l'arme tombée au sol, sur son soldat dans les killcams et par ses yeux dans l'action de la partie.
- La page a son propre petit moteur 3D, créé à sa première ouverture et dessiné seulement quand elle est affichée.
## Tests
`node scripts/menu/camotest.cjs [dossier]` : défis, or, diamant, Nova, sauvegarde, page, peinture en jeu, une image par arme.
