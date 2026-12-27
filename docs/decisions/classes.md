# Décisions — Classes personnalisées et équipement (src/weapon/loadout.js, src/gear/, src/hud/classes.js)

Demande de Romain (25 déc. 2026) : « ajouter les nouveaux spéciaux (Claymore, balise tactique, etc.), avec la possibilité de créer de vraies
classes personnalisées qu'on peut choisir avant la partie ; pour les bots ça sera toujours un peu au hasard ». Les réglages sont de Claude.
## Classes
- Cinq classes : nom, arme principale (et ses accessoires, attachments.md), pistolet (les trois), un équipement létal, un tactique. `localStorage 'nova.classes'` ; l'ancienne
  arme choisie (`nova.weapon`) devient celle de la première classe. Un champ inconnu reprend la valeur par défaut.
- Choix : accueil, page Classes (édition), compte à rebours (appliqué tout de suite), attente de réapparition (vie suivante).
- `loadout.current` = classe choisie, `loadout.active` = celle de cette vie (`begin()`, appelé par `weapon.resetForRound`).
- Pas en Compétitif ni dans un mode qui impose l'arme (`game.weaponFor`). `game.grenadeKit(actor)` garde toujours la priorité.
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
`scripts/weapons/geartest.cjs [dossier]`, `scripts/weapons/loadouttest.cjs`, `scripts/menu/menutest.cjs mouse`.
