# Décisions — Accessoires d'armes (src/weapon/attachments.js, src/weapon/attachparts.js)

Demande de Romain (27 déc. 2026) : silencieux, viseurs, poignée et grand chargeur à choisir dans les classes.
Depuis, chacun se débloque avec le niveau de l'arme : [unlocks.md](unlocks.md).
Les réglages sont de Claude.
## Règles
- Un accessoire par emplacement (bouche, viseur, poignée, chargeur), sur l'arme principale de la classe. Champ `attach` de `nova.classes`.
- Partout où l'on joue avec sa classe : ni en Compétitif, ni en Course aux armes, ni en Infecté. Les bots n'en ont pas.
- `FITS` : les snipers n'ont que silencieux et grand chargeur (ils ont leur lunette) ; la Vega a déjà sa poignée. Le choix reste enregistré si l'on change d'arme.
- Silencieux : ni flamme, ni point sur la carte des ennemis ; `player.quietShotTime` remplace `lastShotTime`, les bots l'entendent à 10 m (`QUIET.hear`)
  au lieu de 38. Dégâts entiers jusqu'à 15 m, -20 % à 45 m. Son `silenced`.
- Point rouge : visée plus rapide. Holographique : x1,2. Lunette x3 : visée plus lente, sensibilité 0,42. Poignée : recul x0,75, sortie de l'arme x1,2.
- Grand chargeur : `BIG` (30 -> 45...), rechargement x1,15 ; la réserve ne change pas.
- `weapon.mine` = accessoires de la vie en cours, liés à l'arme de la classe : une autre arme ramassée est nue, la sienne reprise les garde.
## Technique
- `withAttach(def, att)` rend une définition modifiée (`WEAPONS` ne change jamais) ; `dress(vm, id, att, fit)` montre les pièces et rend la visée.
- Les pièces se posent seules sur le modèle HD : rayons depuis le dessus (rail, hauteur libre derrière et devant le viseur), bout du canon, point de paume.
  `PLACE` ne garde que la place du viseur et la forme du grand chargeur. Nouvelle arme : une ligne dans `FITS`, `BIG` et `PLACE`.
- C-2 : son viseur d'origine est détaché du modèle (`clip`) et caché quand un autre est monté.
- Lunette x3 : en visée, seul l'anneau de l'oculaire reste ; `setLens` (viewmodel.js) abaisse ce qui est devant, sinon l'arme remplirait la lentille.
- Ses propres actions rejouées (action de la partie) montrent ses accessoires, vues de ses yeux. Pas encore : à la 3e personne et sur l'arme au sol.
## Tests
`scripts/weapons/attachtest.cjs [dossier]`, `scripts/weapons/loadouttest.cjs`, `scripts/menu/menutest.cjs mouse`.
