# Décisions — Classes personnalisées et équipement (src/weapon/loadout.js, src/gear/, src/hud/classes.js)

Demande de Romain (25 déc. 2026) : « ajouter les nouveaux spéciaux (Claymore, balise tactique, etc.), avec la possibilité de créer de vraies
classes personnalisées qu'on peut choisir avant la partie ; pour les bots ça sera toujours un peu au hasard ». Les réglages sont de Claude.
## Classes
- Cinq classes : nom, arme principale (et ses accessoires, attachments.md), pistolet (les trois), un équipement létal, un tactique. `localStorage 'nova.classes'` ; l'ancienne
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
## Bots (botKit, src/gear/bots.js)
- Tirage à chaque vie : 30 % grenade, 20 % collante, 25 % Claymore, 25 % rien ; flash pour tous (les escouades comptent dessus),
  puis fumigène 55 %, seringue 20 %, détecteur 13 %, balise 12 % (détecteur si on ne réapparaît pas). Pas de couteau : réservé à l'Infecté.
- Équilibre R&D (bench 5c5) : attaque 71 % avant (92 manches), 73 % après (86).
- Ils posent en tenant une position, ou derrière eux dans un passage de moins de 5 m. Un ennemi peut voir l'objet à temps et tirer dessus (`skill.dodge`).
## Tests
`scripts/weapons/geartest.cjs [dossier]`, `scripts/weapons/loadouttest.cjs`, `scripts/menu/menutest.cjs mouse`, `scripts/menu/classmenutest.cjs [dossier]` (classes en pleine partie).
