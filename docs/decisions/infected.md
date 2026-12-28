# Décisions — Infecté (src/game/infected.js, src/bots/infect.js)

`game.mode === 'inf'`. Survivants = `ATK`, infectés = `DEF`.
## Règles
- Demandé par Romain (25 déc. 2026) : X survivants et Y minutes au menu, 1 infecté au départ, armé jusqu'à sa première victime, puis couteau seulement
  (un coup = un mort), couteau à lancer ramassable, balise. Tout mort passe chez les infectés. Arme des survivants au hasard, la même pour tous. Dernier
  survivant visible sur la carte des infectés. Si les infectés gagnent, la killcam de fin est toujours celle du dernier survivant tué.
- Romain ensuite : pas de séries de kills sauf la nuke (25 de suite, survivants seulement, elle leur donne la victoire) ; chaque élimination rend des munitions.
- Départ (Romain, 26 déc. 2026) : tout le monde survivant, dispersé au hasard sur la carte ; après 10 s l'un d'eux est infecté sur place. Repris de MW3
  (wiki Call of Duty, mp1st) : il garde son arme mais reçoit tout de suite couteau à lancer et balise ; 50 points à chaque survivant quand un autre tombe.
  La durée à tenir ne commence qu'à ce moment. Un tir ami avant l'infection fait revenir survivant.
- Nombre d'infectés au départ réglable au menu (Romain, 26 déc. 2026) : 1 à 10, 1 par défaut, en plus des survivants, dans la limite de la carte
  (40 soldats au plus). Gardé par carte, comme le nombre de survivants.
- Arme de l'infecté (Romain, 28 déc. 2026) : seulement tant qu'il est seul. À deux ou plus au départ, couteau tout de suite ; seul, il la perd dès
  qu'un survivant tombe, quelle qu'en soit la cause.
- Choisi par Claude : 11 survivants et 5 min par défaut, retour en 4 s, un chargeur rendu par élimination (les bots n'en manquent jamais),
  une grenade et une flash par survivant. Une nuke lancée explose même si son auteur est tué, sauf si tous les survivants tombent avant.
  La balise reste en place après usage (`beaconStays`) jusqu'à être déplacée ou détruite. Le joueur peut être tiré comme premier infecté.
- Si les infectés gagnent, tout le monde gagne, le dernier survivant tué compris (Romain). Les infectés doivent rester forts : aux survivants de se regrouper.
## Technique
- Un survivant tué compte tout de suite comme infecté (`inf.fallen`, `isInfected`) mais ne change d'équipe qu'à son retour : corps et killcam gardent
  son camp. L'arme change dans `hands()`, à l'image suivante, jamais dans `actor:killed`.
- `weaponFor`, `grenadeKit`, `revealed(a, viewer)` (cartes), `last`, `gun`, `first`. Événements `inf:first`, `inf:turned`, `inf:bonus`, `inf:knife`, `inf:last`.
- Retour : la balise d'abord, sinon hors de vue et à environ 38 m d'un survivant (`COME_BACK`).
- Couteau : `MELEE` (weapon/index.js) pour le joueur, `BLOW` (bots/bot.js) pour les bots. `actor.melee` = couteau en main.
  Portée 1,6 m d'un corps à l'autre, sans bond en avant, et 1 s entre deux coups, touché ou non (Romain), pour le joueur comme pour les bots.
## Bots
- Infectés : la position de tous les survivants est connue en permanence. Chacun chasse le plus proche, réparti s'il y a déjà du monde, court en
  zigzag, pose sa balise à 10-26 m hors de vue, lance son couteau à 5-22 m ou sur quelqu'un de perché, puis va le reprendre.
- Survivants : 2 ou 3 groupes à autant d'endroits (Romain, comme dans les vraies parties), dos à dos, qui bougent toutes les 40 à 75 s ; un groupe trop petit
  rejoint le plus proche. Le joueur est un survivant parmi d'autres (Romain, 28 déc. 2026) : un ou deux bots proches de lui l'accompagnent (`follow`), et
  le laissent s'il est à plus de 30 m ou si un infecté est près de lui ou sur le chemin ; aucun groupe ne lui est attaché. Entre alliés proches (22 m), joueur compris, on se tourne vers l'attaquant de l'autre et
  on vient l'aider s'il est caché. Ils entendent un porteur de couteau à 14 m, reculent en tirant et le touchent un peu mieux qu'un tireur.
- Repère (9 parties sur Port-Cassis, Ville en ruine et Centre-ville, joueur immobile, niveau Normal) : 8 gagnées par les infectés, en 1 min 35 à 4 min 20 ; 1 par les survivants.
## Killcam de fin (hud/killcam.js, `noteLast`)
- Remplace la meilleure action, même pour un tir, une grenade ou une mort sans tueur (« TOMBÉ SEUL »). Au couteau : pas de vol de balle.
## Test
- `node scripts/game/inftest.cjs [dossier|-] [rules|walk|matches|all] [carte]` (serveur vite sur :5199).
- Apparence des infectés : corps de zombies (voir `zombies.md`, « Apparence »), choisis par `infectedBody` d'après le camp DEF et le mode ; aucun appel à faire ailleurs.
