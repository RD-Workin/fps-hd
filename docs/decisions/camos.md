# Décisions — Camouflages (src/career/camos.js, src/weapon/camoskin.js, src/hud/armory/camo.js)

Demande de Romain (27 déc. 2026) : « des camouflages sur les armes qu'on pourrait débloquer avec des défis (comme Black Ops 2) » :
« tire dans la tête, série sans mourir, éliminations, etc. ». Dessins, noms et seuils : choix de Claude, dessins originaux.
## Règles
- 15 camouflages par arme, gagnés arme par arme, pour toutes celles de `PRIMARIES` et `PISTOLS`. Une nouvelle arme les a sans rien faire :
  il lui faut un `cat` dans WEAPONS et un modèle HD (hdskin.js).
- Éliminations : Désert 10, Forêt 30, Urbain 75, Arctique 150. À la tête : Tigre 5, Crânes 15, Braise 40. D'affilée sans mourir, avec cette
  arme : Écailles 3, Cerisier 5, Ruche 8. À moins de 4 s de la précédente : Carbone 3, Foudre 10. Environ la moitié pour les pistolets, les
  armes de précision et le fusil à pompe, qui tuent moins vite.
- Or : les 12 de l'arme. Diamant : l'or sur toute la catégorie. Nova : le diamant sur toutes les armes. Ce qui est gagné le reste, même
  quand une arme s'ajoute à la catégorie. Les zombies ne comptent pas. Aucun XP, aucun avantage en jeu.
- Les éliminations et les tirs à la tête faits avant comptent, sans annonce ; séries et enchaînements partent de zéro.
- Un seul camouflage par arme, le même dans toutes les classes et tous les modes. Les bots n'en ont pas.
## Données
- Profil : `weapons[id].streak` et `.doubles` à côté de `kills` et `hs` ; `camos[id] = { won: [...], on }`. `ctx.career.camos(id)`, `camoOf(id)`, `wear(id, camo)`.
- Événements : `career:camo` { weapon, camo } gagné (annonce en jeu, écran de fin), `career:camos` changé.
## Rendu (camoskin.js)
- Motifs 512 px peints par le code au premier usage : aucun fichier, aucun coût. Projetés sur trois côtés dans l'espace du modèle (attribut
  `camoP`), donc pas d'UV à prévoir et le motif suit d'une pièce à l'autre.
- Le relief, l'usure et les ombres de la texture d'origine restent lisibles (écart à sa moyenne locale). Un matériau cloné par couple
  (matériau, camouflage) : une arme sans camouflage ne change pas.
- Accessoires (attachparts.js) : seules les coques sont peintes (`SHELL` : anod, tan, green, matte). Peindre après `dress()`, jamais avant.
- Restent nus : chargeur, lunette, verres, bandages (`BARE`, noms de pièces et de matériaux).
- Visibles à la 1re personne, sur l'arme tombée au sol, sur son soldat dans les killcams et par ses yeux dans l'action de la partie.
- La page a son propre petit moteur 3D, créé à sa première ouverture et dessiné seulement quand elle est affichée.
## Tests
`node scripts/menu/camotest.cjs [dossier]` : défis, or, diamant, Nova, sauvegarde, page, peinture en jeu, une image par arme.
