# Décisions — Cartes de visite (src/career/cards.js, src/hud/cards/)

Demande de Romain (28 déc. 2026) : « des cartes de visites visibles avec de vraies petits designs droles, attachés au défi auxquelles ils se
rapportent », dans l'esprit des Calling Cards de MW3. Dessins, noms, défis et seuils : choix de Claude. Aucun dessin ne vient du jeu d'origine.
## Règles
- 75 cartes en 6 groupes (45 le 28 déc. ; 30 de plus le 29, Romain : « plus de défis et de longévité »). Deux sont offertes ; les autres se gagnent avec un défi. Aucun XP, aucun avantage en jeu.
- Les défis lisent ce que le profil compte déjà (modes, armes, camouflages, niveau) : ce qui a été fait avant compte, sans annonce.
- « Coups d'éclat » : compteurs neufs dans `profile.feats` (`self`, `revenge`, `ghost`, `jump`, `heli`, `nuke`), à partir de zéro. Vengeance : éliminer
  celui qui vous a tué en dernier, une fois par mort. Les zombies ne comptent pas.
- Compteurs du 29 déc. : `triple` et `penta` (3 et 5 éliminations, chacune à moins de 4 s de la précédente ; une même série compte une fois), `low` (20 points
  de vie ou moins), `far` (balle, 70 m ou plus), `last` (chargeur vide après le tir), `crouch`, `rcxd` (ennemi détruit), `defuse`, `flag`, `relay`,
  `map_<carte>` (victoires par carte). Romain, 29 déc. : aucun défi sur les idées écartées (glissade, atouts, nouveaux modes, prestige, jeu en ligne).
- Une carte gagnée le reste, même si son seuil change ensuite.
- Bots (Romain, 28 déc. : adaptées à leur difficulté) : `rare` de 0 à 3 sur chaque carte, chances par niveau dans `CHANCES`. La carte est tirée du
  nom et du niveau, donc la même du lobby à la partie. `bot.card = id` en impose une autre.
- Nuke (Romain, 28 déc. : « une ultra stylée pour ceux qui auraient fait exploser une nuke ») : la plus animée, `rare` 4, aucun bot ne la porte.
  Gagnée à l'explosion, pas au lancement.
## Données et API
- Profil : `cards { won: [id], on }`, `feats { clé: n }`. `ctx.career.cards()`, `.card` (portée), `.wearCard(id)`.
- Événements : `career:card` { card } gagnée (annonce, écran de fin), `career:cards` { card } changée.
- `cardFor(ctx, acteur)` et `botCard(nom, 'easy' | 'normal' | 'veteran')` rendent un id ; `cardArt(id)` (hud/cards/index.js) rend le SVG.
## Dessins
- SVG 480 x 120 (4:1) écrits à la main avec les outils de `draw.js` : contour épais, aplats, sans dégradé ni identifiant, donc réutilisables
  plusieurs fois dans une page. Aucun fichier à charger.
- Mouvement : classes `cf` flotte, `cs` tremble, `cr` tourne, `cb` scintille, `cg` se balance, `cp` palpite, `cw` onde de choc, `ce` braises, en CSS. Coupé avec `prefers-reduced-motion`
  ou la classe `still` sur un parent ; sur la page, seule la carte survolée bouge.
- Visibles : profil, killcam (tueur), action de la partie, annonce et écran de fin, et le joueur que l'on regarde (Romain, 28 déc.) : après sa
  mort, de dos ou par ses yeux, et en mode spectateur, fiche du bot et vue cinématique. L'annonce et la fin ne montrent que les cartes gagnées.
## Ajouter une carte
Une ligne dans `GROUPS` (career/cards.js) et un dessin du même id dans `combat.js`, `modes.js` ou `more.js`. Le test vérifie que les deux vont ensemble.
## Tests
`node scripts/menu/cardtest.cjs [dossier]`.
