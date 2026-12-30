# Décisions — Classes personnalisées et équipement (src/weapon/loadout.js, src/gear/, src/hud/classes.js)

Demande de Romain (25 déc. 2026) : « ajouter les nouveaux spéciaux (Claymore, balise tactique, etc.), avec la possibilité de créer de vraies
classes personnalisées qu'on peut choisir avant la partie ; pour les bots ça sera toujours un peu au hasard ». Les réglages sont de Claude.
## Classes
- Cinq classes : nom, arme principale (et ses accessoires, attachments.md), pistolet (les trois), un équipement létal, un tactique, trois atouts ([perks.md](perks.md)). `localStorage 'nova.classes'` ; l'ancienne
  arme choisie (`nova.weapon`) devient celle de la première classe. Un champ inconnu reprend la valeur par défaut.
- Emplacements : Assaut et Éclaireur sont ouverts au départ. Les autres se voient dès le début, grisés, et s'ouvrent avec leur arme : Rupture (Brisant, 2),
  Tireur (SR-3, 4), Défense (Enclume, 20). Demande de Romain (27 déc.) : « ne pas mettre que les deux mêmes armes au début », « on débloque les slots
  de classes en même temps que les armes ». `loadout.slotLock(i)`, ordre à l'écran `SLOT_ORDER` ; l'indice enregistré ne change pas.
- Une classe où le joueur a déjà mis une arme ouverte reste ouverte (`keyOf`) ; aucune classe enregistrée n'est modifiée.
- Choix : page Classes, avant ou pendant la partie. Plus rien n'est proposé à l'apparition (Romain, 27 déc.) : seulement un rappel de la touche.
- En pleine partie (hud/classmenu.js) : P, flèche ↑ de la manette maintenue, ou bouton Classes au doigt. Fond transparent, la partie continue, le joueur ne
  bouge plus (`input.browsing`, ni `locked` ni `paused`). Appliqué à la vie suivante, tout de suite pendant un compte à rebours. Fenêtre quittée ou souris
  refusée par le navigateur : pause normale. Fermé à la fin du match.
- `loadout.current` = classe choisie, `loadout.active` = celle de cette vie (`begin()`, appelé par `weapon.resetForRound`).
- Pas dans un mode qui impose l'arme (`game.weaponFor`). `game.grenadeKit(actor)` garde toujours la priorité.
## Équipement (src/gear/items.js : noms, textes, quantités, icônes)
- V = létal, G et T = tactique (manette R3, LB / RB). Avant les classes, le joueur avait grenade, fumigène et flash à la fois.
- Nouvel objet : une entrée dans `ITEMS`, sa règle dans grenades/index.js (lancé) ou gear/placed.js (posé), son modèle.
- Claymore : armée en 1 s, se déclenche à 2,4 m dans un angle de 60° de chaque côté, 0,25 s de délai, 160 dégâts jusqu'à 3 m puis 25 % à 5,5 m.
  Épargne le poseur et son camp. Une balle ou une explosion proche la fait sauter. Deux par joueur, 32 objets sur la carte.
- Collante : 2 s, 140 dégâts, mortelle pour celui sur qui elle est collée. Détecteur : 14 m, 60 s, `gear.seen(actor)` lu par les cartes.
- Couteau de lancer et balise tactique : ceux de beacon.md, un par vie. Sans réapparition (`instead` : R&D, Zombies), des flashs remplacent la balise.
- Seringue : 100 PV en 1 s. Tout est retiré au début d'une manche ; mourir laisse ses objets en place.
## Bots (src/bots/classes.js, src/gear/bots.js)
- Chaque bot a une classe entière (`bot.cls`), comme le joueur : arme, accessoires, pistolet, un létal, un tactique, trois séries, trois atouts. Romain (30 déc. 2026) :
  « Et faut s'assurer que les bots aient aussi des accessoires & des classes ». Avant, chaque objet était tiré à part, à chaque vie.
- L'arme distribuée (arms.js) donne le type : Assaut ou Soutien (fusil), Éclaireur (mitraillette), Rupture (pompe), Défense (mitrailleuse), Tireur (précision). Le reste est tiré
  au hasard dans ce type (`TYPES`, des poids). Gardée d'une vie à l'autre, refaite quand l'arme est redistribuée (début de partie, chaque manche en R&D).
- En plus de sa classe, chaque bot garde une flash : les escouades comptent dessus. Fumigène pour un sur deux environ. Pas de couteau de lancer. Balise remplacée par un détecteur si on ne réapparaît pas.
- Deuxième arme (`Bot.sidearm`) : pistolet du tireur surpris à moins de 10 m, ou de celui dont le chargeur est vide devant un ennemi à moins de 12 m. Double arsenal : une
  mitraillette pour le tireur, un fusil pour une arme courte qui voit loin. Prises parmi les modèles déjà chargés, pour la mémoire vidéo.
- Contre les zombies aussi. Ni en Course aux armes, ni en Infecté.
- Équilibre R&D (bench 5c5) : attaque 71 % avant (92 manches), 73 % après (86).
- Ils posent en tenant une position, ou derrière eux dans un passage de moins de 5 m. Un ennemi peut voir l'objet à temps et tirer dessus (`skill.dodge`).
## Tests
`scripts/weapons/geartest.cjs [dossier]`, `scripts/weapons/loadouttest.cjs`, `scripts/menu/menutest.cjs mouse`, `scripts/menu/classmenutest.cjs [dossier]` (classes en pleine partie).

## Équipement visible sur les armes (28 déc. 2026)

Romain : « Quand on est dans les classes, il faut qu'on puisse voir les éléments sélectionnés (accessoires sur l'arme, camouflages, etc.) ». Choix de Claude pour le détail :

- Page Classes, liste des armes et menu pendant la partie : une arme équipée est montrée telle qu'elle est portée (accessoires montés, camouflage), pistolet et couteau compris. Une arme nue garde sa photo `assets/ui/weapons/<id>.webp`. Sous l'arme principale : l'icône et le nom de chaque accessoire, puis le motif du camouflage.
- Page de l'arme : l'arme en 3D porte les accessoires de la classe ; celui qui est sous la souris y est monté sans être choisi, comme les camouflages.
- `src/weapon/gunmodel.js` : `gunModel(L, id, camo, att)` pose les accessoires avec `dress()` sur un kit minimal, puis remplace les matériaux de la vue à la première personne (projection à part) par des copies ordinaires.
- `src/hud/armory/preview.js` : `picture(id, camo, att)` rend l'image avec le même cadrage que les photos, dans le seul contexte WebGL de l'aperçu (mémoire de l'iPhone). 40 images gardées ; plus petites sur téléphone. Fabriquées une par une, seulement pour ce qui est à l'écran ; la photo reste en attendant, ou si WebGL échoue.
- Le silencieux et la flamme du Rempart étaient posés au bout du bipied replié, plus avancé que le canon : point `muzzle` dans `hdskin.js`.
- Test : `node scripts/menu/equiptest.cjs [dossier]`.
