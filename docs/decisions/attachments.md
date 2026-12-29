# Décisions — Accessoires d'armes (src/weapon/attachments.js, src/weapon/attachparts.js)

Demande de Romain (27 déc. 2026) : silencieux, viseurs, poignée et grand chargeur à choisir dans les classes.
Les réglages sont de Claude. Le même jour : viseurs jugés trop cubiques et trop peu nombreux, d'où huit modèles détaillés au lieu de trois.
Le 29 déc. 2026 : « peut-être ajouter plus d'accessoires sur les armes (plus de variété ?) », d'où 24 accessoires au lieu de 11, un emplacement laser et les pistolets. Le choix est de Claude.
Chacun se débloque avec le niveau de l'arme : [unlocks.md](unlocks.md).
## Règles
- Un accessoire par emplacement (bouche, viseur, poignée, laser, chargeur), sur les deux armes de la classe. Champs `attach` (arme principale) et `attach2` (pistolet) de `nova.classes`.
- Partout où l'on joue avec sa classe : ni en Course aux armes, ni en Infecté. Les bots n'en ont pas.
- `FITS` : les snipers gardent leur lunette ; Vega, Rafale et Vipère ont déjà leur poignée ; Enclume, Rempart, Orage et Colosse leur bipied. Le choix reste enregistré si l'on change d'arme.
- Silencieux : ni flamme, ni point sur la carte des ennemis ; `player.quietShotTime` remplace `lastShotTime`, les bots l'entendent à 10 m (`QUIET.hear`)
  au lieu de 38. Dégâts entiers jusqu'à 15 m, -20 % à 45 m. Son `silenced`.
- Huit viseurs. Point rouge, point rouge ouvert, mire à chevron : visée plus rapide. Holographique et holographique compact : x1,2.
  Lunettes x2, x3, x4 : visée de plus en plus lente et sensibilité réduite (`SIGHT`). Dans une même famille, seuls la forme et le réticule changent.
- Autres bouches (`kick`, `reach`, `noFlash`) : compensateur, montée x0,7 ; frein de bouche, côtés x0,5 et montée x0,85 ; cache-flamme, ni flamme ni lueur la nuit
  (`player.noFlash`, bots/lamps.js) mais toujours entendu, montée x0,9 ; canon long, dégâts comptés à 0,65 fois la distance, visée x0,88.
- Poignées : verticale, recul x0,75 et sortie x1,2 ; inclinée, visée x1,3 ; butée, sortie x0,65 et retour de sprint plus rapide ; bipied, recul x0,4 accroupi seulement
  (les pieds s'ouvrent), sortie x1,2.
- Lasers (`hip`, laser.js) : point rouge là où part la balle, caché en visant. Boîtier et laser de pistolet : dispersion à la hanche x0,65. Compact : dispersion en mouvement x0,5.
- Chargeurs : à boucle, rechargement x0,8 ; jumelés, un rechargement sur deux x0,5 (`twin`) ; porte-cartouches du Brisant, x0,75.
- Grand chargeur : `BIG` (30 -> 45...), rechargement x1,15 ; la réserve ne change pas.
- `weapon.mine` = accessoires de la vie en cours, liés à l'arme de la classe : une autre arme ramassée est nue, la sienne reprise les garde.
## Technique
- `withAttach(def, att)` rend une définition modifiée (`WEAPONS` ne change jamais) ; `dress(vm, id, att, fit)` montre les pièces et rend la visée.
- Les pièces se posent seules sur le modèle HD : rayons depuis le dessus (rail, hauteur libre derrière et devant le viseur), bout du canon, point de paume.
  Laser : rayons depuis la gauche, le plus loin devant la main où le flanc reste plat. Boucle et second chargeur : fixés au chargeur, ils partent avec lui.
  `PLACE` ne garde que la place du viseur et la forme du grand chargeur. Nouvelle arme : une ligne dans `FITS`, `BIG` et `PLACE`.
- C-2 : son viseur d'origine est détaché du modèle (`clip`) et caché quand un autre est monté.
- Viseurs : modèles originaux faits dans Blender (`scripts/gfx/optics/build.py`, puis `pack.mjs` -> `public/assets/weapons/optics.glb`, `icons.cjs` -> images du menu).
  Nœuds `<id>_body`, `_foot` (serré sur le rail), `_neck` (s'allonge selon la hauteur demandée par l'arme), `_lens`, `_eye`. Verres et réticules : `OPTICS` (attachparts.js).
  Les autres pièces : un seul nœud `<id>_body` (bipied : `_legs` en plus), dans le même fichier.
  Nouveau viseur : une fonction dans build.py, une ligne dans `OPTICS`, `SIGHT`, `ATTACH` et `FITS`.
- Réticules (`reticle.js`, demande de Romain le 28 déc. 2026 : « comme un vrai laser », pas un point de peinture) : de la lumière calculée à l'infini sur l'axe du canon.
  Le boîtier bouge autour (`vm.floats`, index.js), le réticule reste sur la cible et disparaît au bord du verre quand l'œil n'est pas dans l'axe. Cœur clair, rouge, halo,
  second reflet du verre ; grain de laser sur les holographiques. `lit` = forme en distances signées, `ink` = traits gravés des lunettes. C-2, Rafale et Lynx : même lumière, point fixe.
- Lunettes : en visée, seul l'oculaire (`_eye`) reste ; `setLens` (viewmodel.js) abaisse ce qui est devant, sinon l'arme remplirait la lentille.
- Ses propres actions rejouées (action de la partie) montrent ses accessoires, vues de ses yeux. Pas encore : à la 3e personne et sur l'arme au sol.
## Tests
`scripts/weapons/attachtest.cjs [dossier]`, `scripts/weapons/reticleshot.cjs dossier` (images des réticules en jeu), `scripts/weapons/loadouttest.cjs`, `scripts/menu/menutest.cjs mouse`.
