# Opération Nova — FPS Recherche & Destruction (navigateur)

FPS original jouable dans le navigateur : quatre cartes (Port-Cassis, et trois autres pour la Recherche & Destruction, le Match à mort par équipe, la Domination, l'Escouade, la Mêlée générale, la Course aux armes et Infecté : Ville en ruine, petite, Centre-ville, moyenne, et L'Archipel, très grande, où l'Escouade se joue aussi à 4 et 8 équipes), neuf modes (Escouade, Recherche & Destruction, Capture du drapeau, Match à mort par équipe, Domination, Zombies, Mêlée générale, Course aux armes et Infecté, jusqu'à 40c40 contre des bots).
Three.js 0.170 + Vite 5, 100 % gratuit (code open source, assets procéduraux ou CC0/MIT).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # dist/ (hébergeable tel quel)
```

Version en ligne : https://rd-workin.github.io/fps-hd/ (redéployée automatiquement à chaque push sur `main`
par `.github/workflows/pages.yml` ; activer une fois Settings > Pages > Source = « GitHub Actions »).

Contrôles : ZQSD (AZERTY) se déplacer · souris viser · clic gauche tirer · clic droit viser · R recharger · E poser/désamorcer · passer sur un cadavre = munitions ·
Maj sprinter (endurance limitée) · W marcher sans bruit · Espace sauter · C s'accroupir · V équipement létal · G ou T équipement tactique (Course aux armes : V grenade, G fumigène, T flash) · A lance la première série de kills prête puis les suivantes, 3 / 4 / 5 la 2e, la 3e ou la 4e avant · 1 arme principale, 2 pistolet (ou molette) · Tab scores · mort : maintenir X = avance rapide · H lâcher la bombe · E ramasser l'arme visée (adversaire mort, tous les modes sauf Zombies et Course aux armes) · mort : clic/Espace allié suivant, V ou clic droit vue FPS de l'allié · M couper le son · F3 compteur de perfs · Échap pause.
Toutes les touches du clavier se changent dans Réglages, onglet Commandes ; le clic molette peut remplacer n'importe laquelle.

Manette (Xbox, PlayStation, la plupart des manettes USB / Bluetooth) : stick gauche se déplacer (incliner peu = marcher) · stick droit viser · RT tirer ·
LT viser · A sauter · B s'accroupir · X recharger · Y poser/désamorcer · LB / RB équipement tactique · R3 équipement létal · L3 en courant sprint · croix ←/→ arme, ↑ carte, ↓ récompense de série prête, sinon (ou appui long) lampe · Vue scores · Menu pause.
Menus : Multijoueur (profil, classes, puis un lobby avec vote de la carte et classement de la dernière partie), Zombies et Réglages, à la souris, aux flèches + Entrée ou à la manette (A choisir, B retour). La carte ne se charge qu'au lancement de la partie. Voir [docs/decisions/menu.md](docs/decisions/menu.md) et [docs/decisions/multiplayer.md](docs/decisions/multiplayer.md). Aide à la visée et vibrations réglables.

Téléphone et tablette : même adresse, à l'horizontale. Pouce gauche se déplacer (pousser loin = sprint), pouce droit viser, boutons à l'écran ; séries, grenades, armes, carte et score se touchent directement. Voir [docs/decisions/mobile.md](docs/decisions/mobile.md).

Mode spectateur : « Regarder les bots jouer », dans les Paramètres du lobby ou la page Zombies, lance la partie choisie sans vous, dans tous les modes et sur toutes les cartes. K : vue cinématique, qui choisit seule les plans sur les actions importantes · clic gauche / droit : bot suivant / précédent · V : de ses yeux ou de l'extérieur ·
F : caméra libre (ZQSD, Espace / C, Maj, molette) · L : liste des bots · P : figer · X : accélérer · G : masquer l'analyse. Voir [docs/decisions/spectator.md](docs/decisions/spectator.md).

Menu RÉGLAGES : qualité graphique (basse, moyenne, haute), résolution de rendu, champ de vision, compteur d'i/s, réticule (couleur, taille, point), viser et s'accroupir en maintenant ou en basculant, sensibilité en visée, sensibilité souris
et manette, axe vertical inversé, volume, musique et voix. Météo au choix dans la partie : dégagé, pluie, orage, brouillard ou aléatoire
(le brouillard et la pluie réduisent aussi la vue des bots). Jarres, pots et caisses le long des murs se brisent sous les balles.

Carrière : un pseudo au premier lancement, puis un niveau (50), un grade et les statistiques de combat de ce profil, page Profil du menu. Trois défis par jour, 32 médailles à quatre paliers et un insigne qui s'embellit à chaque grade. Votre niveau débloque les armes des classes, et le niveau de chaque arme ses accessoires. Voir [docs/decisions/career.md](docs/decisions/career.md) et [docs/decisions/unlocks.md](docs/decisions/unlocks.md).
Le profil analyse aussi chaque arme (ratio, précision, rythme, distance), vos dernières parties, vos cartes et ce qui vous élimine le plus.
Jusqu'à 8 profils par navigateur, choisis au lancement, chacun avec ses niveaux et ses déblocages. Voir [docs/decisions/career.md](docs/decisions/career.md).

Cartes de visite : 75 dessins originaux, chacun gagné avec un défi (Carrière, onglet Cartes). Celle que vous portez se montre dans la killcam de ceux que vous éliminez, et les bots ont la leur. Voir [docs/decisions/cards.md](docs/decisions/cards.md).

Camouflages : 17 par arme et par couteau, à gagner avec des défis propres à chacune (éliminations, tirs à la tête, triplés sans mourir, éliminations enchaînées, tirs de loin), puis l'or, le diamant et Nova. Ils se choisissent dans Classes, sur la page de l'arme ou du couteau. Les bots en portent aussi, plus rares quand ils sont plus forts. Voir [docs/decisions/camos.md](docs/decisions/camos.md).

Armes : 25, de cinq familles (fusils d'assaut, mitraillettes, lourdes, précision, pistolets). Elles s'ouvrent avec le niveau du joueur, jusqu'à la Vipère au niveau 50. Deux tirent par rafales de 3 balles : le Trident (fusil d'assaut) et la Murène (mitraillette).

Classes : hors Course aux armes et Infecté, on joue avec l'une de ses cinq classes, à composer dans la page Classes : nom, arme principale et pistolet avec leurs accessoires (bouche, viseur, poignée, laser, chargeur, voir [docs/decisions/attachments.md](docs/decisions/attachments.md)),
un équipement létal (grenade, grenade collante, Claymore, couteau de lancer) et un tactique (fumigène, flash, détecteur, seringue, balise tactique). Elle se choisit avant la partie, ou pendant,
avec P (bouton Classes sur téléphone) : la partie continue derrière. Trois des cinq classes s'ouvrent en même temps que leur arme. Voir [docs/decisions/classes.md](docs/decisions/classes.md). L'arme d'un mort reste au sol : la viser et appuyer sur E l'échange contre la sienne, jusqu'à la fin de la manche ou de la vie.

Atouts : trois par classe, un dans chacun des trois groupes de cinq (Pilleur, Sprinteur, Assassin, Résistance, Silence de mort, Double arsenal...). Six au départ, les autres avec le niveau du joueur. Les bots ont aussi leur classe complète : accessoires, équipement, séries et atouts.
Voir [docs/decisions/perks.md](docs/decisions/perks.md).

Séries de kills (sans mourir, tous les modes sauf Zombies, Course aux armes ; en Infecté, seulement la nuke, pour les survivants). Chaque classe en choisit trois, la nuke s'y ajoute toujours :
3 drone (A, ennemis sur la carte pendant 15 s), 4 RC-XD (J, voiture piégée à conduire), 5 caisse de ravitaillement (Y, munitions, grenades et soin), 6 veste balistique (B, 100 points de bouclier),
7 frappe de mortier (U, cible à choisir sur la carte), 9 foudroiement (K, trois cibles bombardées par des avions), 10 meute de zombies (O, dix zombies chassent vos ennemis), 12 hélicoptère de combat (L, peut être abattu),
25 nuke (I, gagne la partie). Les bots ont les mêmes. Voir [docs/decisions/streaks.md](docs/decisions/streaks.md).

Modes (au choix dans le menu). La santé remonte après 6 s sans dégât :
- Recherche & Destruction : 10 contre 10, tir allié activé, camp de départ et difficulté des ennemis (Recrue, Normal, Vétéran) au choix, changement de camp à la mi-temps.
- Capture du drapeau : un drapeau côté port, un côté citadelle ; 3 captures ou meilleur score après 10 min, en BO3 (camps
  inversés en manche 2, tirés au sort en manche 3). Réapparition 3 s qui s'allonge à chaque mort (plus fort en grandes équipes),
  remise à zéro à chaque capture de son équipe ; nombre de vies limité par manche. Réglages sur l'accueil.
- Zombies : vagues de zombies sortant de la mer au port, munitions illimitées, nombre d'alliés au choix (ils vous suivent et tiennent la position avec vous, y compris dans les étages et sur les toits, où les zombies montent aussi par les escaliers), difficulté qui monte par le nombre, la vitesse ou les deux. Voir [docs/decisions/zombies.md](docs/decisions/zombies.md).
- Mêlée générale : chacun pour soi contre 1 à 39 bots dans la Citadelle, réapparitions illimitées, 100 points par élimination ; le premier
  joueur au score cible gagne (2000 par défaut). Voir [docs/decisions/ffa.md](docs/decisions/ffa.md).
- Course aux armes : chacun pour soi, tout le monde commence avec la même arme et chaque élimination donne la suivante ; le premier à
  réussir une élimination avec chacune des 12 armes gagne. Voir [docs/decisions/gungame.md](docs/decisions/gungame.md).
- Infecté : un infecté ou plus contre X survivants (nombres et durée au menu). Chaque mort passe chez les infectés : couteau, couteau à lancer et balise. Un survivant
  encore debout à la fin du temps suffit pour gagner. Voir [docs/decisions/infected.md](docs/decisions/infected.md).
- Match à mort par équipe : deux équipes, réapparitions illimitées, 100 points par élimination ; la première équipe au score cible gagne
  (5000 par défaut), sans manches ni limite de temps. Voir [docs/decisions/tdm.md](docs/decisions/tdm.md).
- Domination : trois zones A, B et C à prendre en restant dedans ; chaque zone tenue rapporte 1 point par seconde, la première équipe au
  score cible gagne (500 par défaut), réapparitions illimitées. Voir [docs/decisions/domination.md](docs/decisions/domination.md).
- Escouade : chaque équipe a une antenne dans sa base. Tant qu'elle est debout, l'équipe revient en jeu ; détruite, ses morts sont définitives.
  La dernière équipe en vie gagne. Voir [docs/decisions/escouade.md](docs/decisions/escouade.md).

## Architecture
Contrat complet : [ARCHITECTURE.md](ARCHITECTURE.md). Chaque module expose `createX(ctx)` et ne lit les autres que via `ctx`.

| Module | Dossier | Rôle |
|---|---|---|
| Socle (intégrateur) | `src/main.js`, `src/core/` | boucle, entrées, physique AABB, joueur, dégâts, bus d'événements |
| Carte | `src/world/` | map, éclairage, post-traitement, colliders, spawns, sites A/B |
| Arme | `src/weapon/` | viewmodel, tir, recul, recharge, effets (`ctx.effects`) |
| Bots | `src/bots/` | IA, navigation, animations, hitboxes |
| Mode de jeu | `src/game/` | manches, bombe, scores, changement de camp |
| HUD | `src/hud/` | menus, réticule, hitmarkers, minimap, killfeed |
| Carrière | `src/career/` | profils, niveaux, défis, médailles, statistiques (`localStorage`) |
| Son | `src/audio/` | synthèse Web Audio, voix de l'annonceur et des bots, mute (M) |

## Règles de collaboration (économie de tokens)
- Chaque partie ne modifie que son dossier (+ `public/assets/<module>/`). Le socle passe par l'intégrateur.
- Chaque partie tient `docs/decisions/<partie>.md` (≤ 40 lignes : décisions, API, constantes, TODO).
  C'est la seule source de contexte entre parties : on lit les fichiers de décisions, pas le code des autres.
- Une branche / PR par partie, `npx vite build` doit rester vert.
