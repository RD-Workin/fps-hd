# Budget de performance (validé avec la revue Challenge)

Mesure : touche **F3** en jeu (ou `?fps` dans l'URL) → i/s, ms/image, draw calls, triangles, ms des bots, pixel ratio.

| Cible | Qualité | Résolution | Objectif |
|---|---|---|---|
| iGPU portable (Intel Iris Xe / Apple M1) | BASSE | 1080p | **60 i/s** (≤ 16,6 ms) |
| GPU milieu de gamme (GTX 1660 / RTX 3050) | HAUTE | 1080p | **60 i/s** |
| GPU haut de gamme | HAUTE | 1440p | 90+ i/s |

Enveloppes par image (HAUTE, 1080p) :
- Draw calls ≤ **400** (BASSE ≤ 250) · triangles ≤ **1,5 M** (BASSE ≤ 700 k)
- Bots ≤ **2 ms** CPU — mesuré 0,56 ms en 10c10 et 1,17 ms en 20c20 (39 bots, IA + animation, Chromium headless, Citadelle)
- Bots en 40c40 (79 bots, grande carte) ≤ **3 ms** CPU en moyenne, p95 ≤ 5 ms
- Effectifs réglables dans le menu (0–39 alliés, 1–40 adversaires, boutons 5c5 / 10c10 / 20c20 / 40c40) ; avertissement au-delà de 25 acteurs, « lourd » au-delà de 33, « grande bataille » au-delà de 60
- Post-traitement ≤ 4 ms GPU en HAUTE (AO + bloom + AA), BASSE : AA seul
- Ombres : carte statique mise en cache (pas de re-rendu par image) ; en HAUTE, rafraîchissement partiel des seules zones touchées par les ombres mobiles (voir plus bas)
- Pixel ratio : BASSE ≤ 1,0 · HAUTE ≤ 1,5 (jamais `devicePixelRatio` brut sur écran Retina/4K)
- Mémoire GPU textures ≤ 256 Mo (la copie de la carte d'ombre statique coûte 64 Mo en HAUTE, 16 Mo en BASSE) · bundle JS ≤ 1,5 Mo (gzip ≤ 400 ko)

Toute PR qui dépasse une enveloppe le signale dans son fichier `docs/decisions/<partie>.md`.

## Passe d'optimisation (nov. 2026) — lags et chutes d'i/s

Mesures : `scripts/perf/*.cjs` (Chromium headless, rendu logiciel SwiftShader : on compare les comptes, pas les ms GPU).
Vue au spawn ATK en HAUTE (pire cas : les alliés groupés à moins de 10 m), même build avant/après.

| | 10c10 avant | 10c10 après | 20c20 avant | 20c20 après |
|---|---|---|---|---|
| Triangles / image (couleur + AO + ombres) | 1 932 k | 754 k (−61 %) | 2 405 k | 1 153 k (−52 %) |
| Rafraîchissement ombres (1 image sur 2) | 808 k tri, carte 4096² effacée + monde redessiné | 138 k tri, ~1 M texels réparés | 1 055 k tri | 284 k tri |
| Bots CPU (IA + animation) | 2,22 ms | 0,84 ms (−62 %) | 4,93 ms | 1,93 ms (−61 %) |
| Physique (raycast / pas de déplacement, bench Node) | 8,1 µs / 7,6 µs | 0,7 µs / 0,9 µs | | |

Ce qui a changé (aucun réglage visuel touché ; captures avant/après identiques au grain près) :
- **Ombres** (`world/shadowCache.js`) : avant, toute la carte 4096² (monde ≈ 700 k triangles) était re-rendue une image sur
  deux → images alternativement lourdes/légères = micro-saccades. Maintenant le monde est cuit une fois ; le rafraîchissement
  ne recopie (depuis la cuisson) que les rectangles où une ombre mobile était/est, puis dessine soldats/bombe. Vérifié
  identique au texel près à un re-rendu complet (`scripts/perf/shadowcheck.cjs` : 0 texel différent sur 16,7 M).
- **Soldats** : frustum culling (ils étaient dessinés et skinnés même derrière la caméra, dans 3 passes) ; LOD 10/30 m
  (au lieu de 14/38) corrigés par le FOV (la lunette garde le détail) ; LOD2 dans la passe d'ombre, LOD1 max dans la passe AO ;
  pose : matrices recalculées seulement le long de la chaîne lue (résultat identique, testé os par os) ; soldats hors champ
  posés une image sur deux (comme les lointains) ; cadavres immobiles plus recalculés ; le renderer ne re-parcourt plus
  leurs ~130 nœuds à chaque passe.
- **AO (GTAO)** calculée à ~0,75× la résolution CSS (0,75 à pr 1, 0,5 à pr 1,5) : 1,8 à 4× moins de fragments, y compris la
  pré-passe normales/profondeur.
- **Physique** (`core/physics.js`) : grille 2D de 4 m + parcours DDA pour les rayons, sans allocation. Résultats identiques
  à l'ancien balayage (200 k rayons et 120 k pas de déplacement comparés).
- **Pathfinding** : 3 A* max par image mais arrêt dès ~2 ms passées (les longs chemins du début de manche s'empilaient).
- **Préchauffage des shaders** au menu (`renderer.compileAsync`) : plus de gel au premier tir / impact / explosion.
- **Résolution dynamique** (HAUTE, écrans HiDPI seulement) : si l'image dépasse ~20 ms pendant 2 s, le sur-échantillonnage
  baisse par pas de 0,25 (jamais sous 1,0 = résolution native) et remonte après 10 s calmes. Visible dans F3 (`px`).

## Passe 40c40 (nov. 2026) — grande bataille sur la grande carte

Bancs : `scripts/perf/cpu.cjs` (CPU par module, rendu coupé), `scripts/perf/split.cjs` (bots : animation / A* / perception
par image + pires images), `scripts/perf/profile.cjs` (profil CPU, fonctions les plus chères), `scripts/perf/passes.cjs`
(draw calls / triangles par passe). Tous : `npx vite build && npx vite preview --port 4173` puis `node scripts/perf/<x>.cjs
http://localhost:4173/ 39 40 …` (`split.cjs 39 40 20` sans URL). Grande carte (branche h6ui6r), objectifs tirés au hasard.

| 40c40, CPU des bots par image | avant | après |
|---|---|---|
| moyenne (cpu.cjs) | 5,07 ms | 2,33 ms (−54 %) |
| p95 | 14,5 ms | 4,0 ms (−72 %) |
| A* : pics sur une image | 14–17 ms | ≤ 6 ms |

Le profil montrait l'animation des soldats à ~4× le coût de l'IA (mixer + IK + ~130 matrices par soldat et par image), et
des A* traversant la carte (12 ms chacun) relancés à chaque image quand ils échouaient.
- **LOD d'animation** (`soldiers/index.js`, `POSE_RATE`) : pose complète toutes les 1 à 6 images selon la distance
  (corrigée du FOV) et la visibilité. Au-delà de 40 soldats (`CROWD`), la table « crowd » anime aussi 10–30 m à 30 Hz.
  Les soldats sont échelonnés (une pose par image et par créneau, plus de pics une image sur deux). Entre deux poses, le
  squelette suit la racine par une matrice par nœud (`carry`, vérifié identique à 1e-14 près à un recalcul complet) :
  le déplacement reste fluide à 60 i/s, seuls les membres sont animés moins souvent.
- **Squelettes gelés hors champ** : hors champ et à plus de 40 m, seules les hitbox suivent ; le soldat est masqué et
  reposé dès qu'il revient dans le champ (sphère de test = sphère de culling des maillages, 2,3 m).
- **Chemins** (`bots/pathcache.js`) : cache par cellule d'arrivée de 4 m (réutilisé si le bot voit l'un des 4 premiers
  points en ligne droite, départ à moins de 6 m), cache des échecs 2 s, budget par image en ms (1,5 ms, 8 recherches max).

### Rendu en 40c40 (même partie rejouée : `SEED=1..3 node scripts/perf/passes.cjs … 39 40 high 20`)
| draw calls / image (moyenne des 3 graines) | avant | après |
|---|---|---|
| total | 563 | 426 (−24 %) |
| rafraîchissement des ombres | 459 | 297 (−35 %) |
| passe AO | 150 | 121 |
| triangles / image | 1 685 k | 1 529 k |
Le décor seul fait ~107 draw calls (`NOSOLD=1`) : le reste, ce sont les soldats.
- **Brassard fusionné** dans le maillage du corps (3 LOD, attribut `aBand`, teinte d'équipe dans le shader) : 1 draw call et
  1 squelette de moins par soldat et par passe. Vérifié au chargement : même squelette, même texture, même bind.
- **Passes ombre / AO** : sans brassard ni chargeur ; le chargeur n'est plus dessiné au-delà de 30 m.
- **Grande bataille** (> 40 soldats) : pas d'ombre dynamique au-delà de 60 m ; les soldats visibles au-delà de 60 m sont
  dessinés par `soldiers/crowd.js` en 2 draw calls pour tous (corps + fusil instanciés, matrices des os dans une texture
  flottante, une ligne par soldat). Capture comparée : mêmes poses et couleurs, seule l'AO des silhouettes lointaines manque.

### Décor découpé en tuiles (`core/chunks.js`)
Le monde est fusionné par matériau en maillages de ~350 m (`world_stone`, `world_leaf`…) : le frustum culling ne pouvait
jamais en écarter un, donc les passes couleur et AO dessinaient toute la carte (~520 k triangles) quel que soit le regard.
Après `createWorld`, `chunkStatics(scene)` découpe chaque maillage statique de plus de 15 k triangles en tuiles de 96 m
(index par tuile, tampons de sommets partagés, donc pas de mémoire GPU en plus hors index). Rendu identique au pixel près
(7 points de vue, culling actif / coupé, 0 pixel différent). Tuiles de 48 m essayées : −22 % de triangles mais +76 % de
draw calls, donc 96 m et seuil de 15 k triangles.
| 40c40, 3 graines | avant | après |
|---|---|---|
| triangles / image | 1 549 k | 1 116 k (−28 %) |
| draw calls / image | 450 | 444 |
| triangles passe AO | 567 k | 390 k |

Décor hors carte (nov. 2026) : tout ce qui dépasse la zone jouable (+4 m) est regroupé en UN chunk par côté (N/S/E/O)
au lieu d'une tuile tous les 96 m (`opts.bounds`) : 29 → 10 chunks lointains, 76 → 57 au total. 40c40 graine 7 :
1 181 → 1 092 draw calls par image (passe couleur 806 → 761, AO 357 → 313). Au passage, 3 vignes et 2 étagères de
`grandZones.js` avaient l'axe inversé et flottaient 50 à 110 m au nord de la carte (7,8 k triangles invisibles + 2
collisions fantômes) : remises sur leurs murs (Parvis, Rue Haute, Grande Place, Café, Notable).

### Feuillage et compteur d'i/s (nov. 2026)
- Touffes de feuillage < 0,35 m (fleurs, jardinières, tas de filets) en icosaèdre 20 triangles au lieu de 80
  (`world/kit2.js`, `blob`, accord du thread carte) : décor statique 556 k → 481 k triangles (−75 k, −13 %).
- Compteur d'i/s : F3, `?fps` ou menu Réglages « Compteur d'i/s » (mémorisé). Affiche i/s moyen, « 1 % bas » et pire image
  sur les ~240 dernières images, ms/image, draw calls, triangles, ms des bots, pixel ratio, nombre d'acteurs.
  Couleur : vert ≥ 55 i/s, jaune ≥ 40, rouge en dessous.

### Animation des soldats en 40c40 (nov. 2026, profil du thread escouades)
Mesure : `posecost` (40c40, graine 7, rendu coupé, 15 s), temps de `pose()` des 79 soldiers par image.
- `carry()` (squelette porté entre deux poses) faisait le produit 4x4 générique sur 68 matrices par soldat : c'était un
  tiers du temps de pose. Le déplacement du root est toujours un lacet + translation, donc un produit dédié de 12
  multiplications-additions par matrice (`yawPremul`, retombe sur le produit générique sinon ; écart max 1e-15).
- Hors champ au-delà de 40 m, le squelette est caché et seules les hitbox suivent : pose complète toutes les 16 images
  en 40c40 (au lieu de 6) et toutes les 8 en partie normale. Re-pose immédiate quand le soldat revient dans le champ.
| par image | avant | après |
|---|---|---|
| poses complètes | 19,6 | 15,0 |
| temps `pose()` | 3,39 ms | 2,66 ms (−22 %) |
| temps bots total | 4,87 ms | 4,12 ms (−15 %) |

### Météo et objets cassables (déc. 2026)
40c40, HAUTE, soldats masqués (`NOSOLD=1`), même vue : objets cassables (2 `BatchedMesh` culling par objet + éclats)
+4 draw calls et +32 k triangles par image (couleur + AO). Pluie : +2 draw calls (traînées + éclaboussures), ~40 k
sommets sans travail CPU par goutte (`WX=rain node scripts/perf/passes.cjs …`). Brouillard : aucun coût (densité du fog).
Qualité MOYENNE ajoutée entre BASSE et HAUTE (sans AO : la pré-passe normales/profondeur est un 2e rendu de la scène).

## Passe mémoire vidéo, à-coups et écrans noirs (déc. 2026, après la carte HD)
Symptômes après la carte photoréaliste (PR 52) : lags beaucoup plus forts et écrans noirs par moments. Bancs :
`scripts/perf/gpumem.cjs` (mémoire de chaque texture / renderbuffer vivant, uploads et shaders compilés en jeu),
`passes.cjs` (attend maintenant que la carte HD soit chargée), `draws.cjs` (qui fait les draw calls d'une passe),
`ctxloss.cjs` (perte / restauration du contexte WebGL), `propshots.cjs` (gros plans A/B des objets HD).

| HAUTE, 10c10, mêmes graines | avant | après |
|---|---|---|
| Mémoire vidéo des textures (en jeu) | 1 035 Mo | 587 Mo (−43 %) |
| Draw calls / image (couleur + AO + ombres) | 1 493 | 948 (−37 %) |
| Rafraîchissement des ombres (1 image sur 2) | 569 draw calls, 737 k triangles | 65, 104 k (−86 %) |
| Passe couleur | 1 282 draw calls | 735 |

- **Écrans noirs** : pas de NaN / Inf dans le rendu HDR (150 vues tirées au hasard sur la carte, 0 pixel non fini). La
  cause la plus probable est la **perte du contexte WebGL** (pilote ou processus GPU du navigateur qui lâche) : 1 Go de
  textures dès le menu, beaucoup pour un GPU intégré / un Mac. Le jeu ne la gérait pas : écran noir, puis à la
  restauration ombres vides (le `WebGLShadowMap` est un NOUVEL objet après restauration, le cache d'ombres gardait
  l'ancien) et reflets perdus (le PMREM est une render target). Maintenant : message « Récupération de l'affichage… »
  (puis « recharge la page » si rien après 8 s), ombres re-cuites, PMREM reconstruit, textures re-préchauffées. Testé :
  image identique avant / après (`ctxloss.cjs`, `?ctxloss=N` simule une perte N s après le chargement).
- **Mémoire** (`world/gpuMemory.js`) : les textures et géométries que seul l'ancien rendu procédural caché utilise
  (scans 2048², textures générées, ~170 Mo) sont libérées une fois la carte HD chargée (three les ré-uploaderait tout seul
  s'il les redessinait un jour). Les 315 textures des objets HD (`props.glb`) sont en **KTX2 / UASTC**
  (`scripts/gfx/ktx2/compress.mjs`, transcodé en BC7 / ASTC / ETC2 : 1 octet par texel au lieu de 4) avec un plafond de
  densité (couleur 768 texels/m, normales 384, ORM 256 : toujours 2× plus fin que les murs de la carte) : 375 → ~95 Mo.
  Gros plans comparés : 35–42 dB, identiques à l'œil. Coût : `props.glb` passe de 10,7 à 52 Mo à télécharger.
- **Préchauffage** : la carte HD et les objets arrivent après le préchauffage des shaders du menu ; leurs textures et
  shaders étaient envoyés au GPU au premier regard, en pleine partie (5–100 ms chacun). Maintenant tout est uploadé et
  compilé pendant le menu, quelques ms par image, objets cachés compris (`prewarm`).
- **Ombres** : `shadowCache.reset()` était déclaré deux fois ; la 2e version gardait la liste des objets statiques d'avant
  la carte HD, donc toute la carte HD était redessinée dans la carte d'ombre une image sur deux. Corrigé, vérifié au
  texel près (`shadowcheck.cjs` attend maintenant la carte HD : 0 texel différent sur 16,7 M).
- **Objets HD** : un `InstancedMesh` par partie de modèle ET par tuile de 48 m : le pick-up (23 matériaux) dans 4 tuiles
  faisait ~70 draw calls pour 4 véhicules. Les modèles dont toutes les instances font < 80 k triangles (hors petit
  mobilier, qui s'efface par tuile au-delà de 45 m) sont maintenant une seule instance par partie pour toute la carte.
- Reste au-dessus du budget : ~735 draw calls et ~2 M triangles dans la passe couleur, surtout la carte HD (28
  matériaux × tuiles de 48 m). Tuiles de 96 m essayées : −190 draw calls mais +245 k triangles ; gardé 48 m. Les
  textures de la carte (1024², `hdmap.js`, ~130 Mo) et des armes (12 × 1024², ~140 Mo) peuvent passer au même
  `compress.mjs` (−75 %).

### Écran noir qui suit l'arme (magnum, déc. 2026)
Un seul pixel NaN / Inf dans l'image HDR traverse la chaîne de flou du bloom et revient en tache noire sur presque tout
l'écran (`scripts/perf/nanguard.cjs` : 16 pixels NaN devant la caméra → 129 600 pixels noirs sur 129 600). L'entrée du
bloom (le filtre passe-haut) lit maintenant ces pixels comme noirs et plafonne le reste (`world/env.js`) : même test,
+20 pixels noirs. Source trouvée sur le M50 Magnum : son modèle range des cartes de HAUTEUR (gris ~127) dans l'emplacement
des cartes de normales de la culasse, de la carcasse et de la poignée ; lues comme normales, elles donnent un vecteur
quasi nul, NaN sur GPU (pas en rendu logiciel). Elles passent en bump map (`weapon/hdskin.js`).

## Passe fluidité (22 déc. 2026) — première mesure sur un vrai GPU
Mesuré sur la version en ligne, Apple M4, HAUTE, 1512 x 900 à pr 1,5 (2268 x 1350), 10c10 : débit rendu en boucle avec
`fenceSync` (pas de vsync), médiane sur 65 à 100 images, mêmes vues. Les ms sont celles d'un onglet en arrière-plan : bonnes pour
comparer, pas comme i/s absolues. Les réglages « après » ont été appliqués à chaud dans la page en ligne.

| Vue fixe (x, z) | avant | sans transmission |
|---|---|---|
| -8, 30 | 22,3 ms | 15,2 ms |
| 30, 20 | 22,9 ms | 14,0 ms |
| 0, -10 | 23,0 ms | 13,9 ms |
| -30, -25 | 21,9 ms | 14,2 ms |

(deux autres vues : une mesure parasitée chacune, écartées.) Comptes sur 6 vues, sans les soldats (`renderer.info`) :
942 -> 564 draw calls et 2,25 M -> 1,30 M triangles sur la vue -8, 30 ; -40 % / -42 % en moyenne.

- **Transmission** (`world/materialTune.js`) : dès qu'UN objet `MeshPhysicalMaterial` à `transmission > 0` est dans le
  champ, three redessine tous les objets opaques dans une 2e cible plein écran, demi-flottant, MSAA 4x, avec mipmaps
  (~180 Mo à cette résolution). Trois petits modèles l'avaient : applique murale, voyant du groupe électrogène, sacs de
  compost. Remplacé par une vitre translucide (sacs : opaques). **Ne pas réintroduire de `transmission`** : `prewarm`
  repasse `tuneMaterial` sur toute la scène.
- La résolution dynamique baisse le pixel ratio au-dessus de 20 ms par image : à 22 ms, le jeu tombait donc de 1,5 vers
  1,0 sur ce Mac. À 14 ms, il garde sa pleine netteté.
- **Transparents double face** : three les dessine deux fois et recalcule leur clé de shader à chaque image
  (`forceSinglePass` évite les deux). Matériaux BLEND à texture sans alpha : passés en opaque ; le logo des conteneurs
  bleus, caché par l'ordre de tri, redevient visible.
- **Post-traitement** : tone mapping + étalonnage en une passe (`mergeGrade`, la source reste `GradeShader`), masques SMAA
  en RGBA8 au lieu de demi-flottant.
- **Chargement** : `groundMask` floutait tout le canevas à chaque obstacle (821 fois) : 2,39 s -> 9 ms sur le M4, un seul
  flou à la fin. `props.glb` 52,5 -> 42,7 Mo (`scripts/gfx/ktx2/prune.mjs` : 11 modèles jamais posés, textures en double ;
  aucune texture ré-encodée). Scans qui ne servent qu'au décor procédural caché : plus téléchargés (~6 Mo), sauf si la
  carte HD échoue. `<link rel="preload">` pour les trois gros modèles.
- Essayé et écarté : UASTC avec plus de RDO (-5 à -14 % de taille, -1 à -9 dB), ETC1S (-60 à -70 % mais 27-35 dB sur une partie
  des textures : visible). KTX2 pour la carte et les armes : pas fait, ~100-200 Mo de mémoire vidéo de mieux mais
  plusieurs dizaines de Mo de téléchargement en plus.

## Écran de chargement (22 déc. 2026)
Avant : page noire pendant la construction du monde, puis menu ouvert pendant que la carte provisoire s'affichait, que la
vraie arrivait et que ses shaders compilaient. Maintenant (`index.html`, `boot.js`, `core/loading.js`, `start()` de `main.js`) :
- L'écran est en HTML / CSS dans `index.html`, affiché avant tout script ; `boot.js` attend qu'il soit peint pour charger le jeu.
- Captures de la carte et astuces (Romain, 27 déc. 2026) : `core/loadscreen.js`, voir [decisions/menu.md](decisions/menu.md).
- Barre réelle : octets des 4 gros fichiers (70 %), textures envoyées au GPU, shaders, 4 vues dessinées derrière l'écran.
- `ctx.loading` : ni simulation ni rendu pendant ce temps ; le décor provisoire n'est donc plus jamais dessiné ni envoyé au GPU.
- `prewarm` compile pour la cible de rendu réelle (`target`). Sans elle, three compilait une autre variante des shaders et
  tout était recompilé à la première image. Vérifié : 139 programmes au menu, 139 après les premières images de la manche.
- Rien ne bouge pendant 20 s : bouton « Continuer sans attendre » (la carte HD remplace le décor quand elle arrive).
  Fichier manquant : décor procédural. Script ou WebGL en échec : message et bouton « Recharger ».
- Bancs : attendre `window.__prewarmed`, maintenant posé quand tout est prêt.
