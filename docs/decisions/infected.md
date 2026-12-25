# Décisions — Infecté (src/game/infected.js, src/bots/infect.js)

`game.mode === 'inf'`. Survivants = `ATK`, infectés = `DEF`.
## Règles
- Demandé par Romain (25 déc. 2026) : X survivants et Y minutes au menu, 1 infecté au départ, armé jusqu'à sa première victime, puis couteau seulement
  (un coup = un mort), couteau à lancer ramassable, balise. Tout mort passe chez les infectés. Arme des survivants au hasard, la même pour tous. Dernier
  survivant visible sur la carte des infectés. Si les infectés gagnent, la killcam de fin est toujours celle du dernier survivant tué.
- Romain ensuite : pas de séries de kills sauf la nuke (25 de suite, survivants seulement, elle leur donne la victoire) ; chaque élimination rend des munitions.
- Choisi par Claude : 11 survivants et 5 min par défaut, retour en 4 s, un chargeur rendu par élimination (les bots n'en manquent jamais),
  une grenade et une flash par survivant. Une nuke lancée explose même si son auteur est tué, sauf si tous les survivants tombent avant.
  La balise reste en place après usage (`beaconStays`) jusqu'à être déplacée ou détruite. Le joueur peut être tiré comme premier infecté.
- Le dernier survivant tué perd ; ceux qui étaient déjà infectés gagnent.
## Technique
- Un survivant tué compte tout de suite comme infecté (`inf.fallen`, `isInfected`) mais ne change d'équipe qu'à son retour : corps et killcam gardent
  son camp. L'arme change dans `hands()`, à l'image suivante, jamais dans `actor:killed`.
- `weaponFor`, `grenadeKit`, `revealed(a, viewer)` (cartes), `last`, `gun`, `first`. Événements `inf:turned`, `inf:knife`, `inf:last`.
- Retour : la balise d'abord, sinon hors de vue et à environ 38 m d'un survivant (`COME_BACK`).
- Couteau : `MELEE` (weapon/index.js) pour le joueur, `BLOW` (bots/bot.js) pour les bots. `actor.melee` = couteau en main.
## Bots
- Infectés : la position de tous les survivants est connue en permanence. Chacun chasse le plus proche, réparti s'il y a déjà du monde, court en
  zigzag, pose sa balise à 10-26 m hors de vue, lance son couteau à 5-22 m ou sur quelqu'un de perché, puis va le reprendre.
- Survivants : groupes de 5 qui tiennent un endroit 40 à 75 s puis bougent, l'un d'eux avec le joueur. Ils entendent un porteur de couteau à 14 m,
  reculent en tirant et le touchent un peu mieux qu'un tireur.
- Repère (12 parties, joueur immobile, niveau Normal) : 9 gagnées par les infectés, en 1 min 45 à 4 min 40 ; 3 par les survivants.
## Killcam de fin (hud/killcam.js, `noteLast`)
- Remplace la meilleure action, même pour un tir, une grenade ou une mort sans tueur (« TOMBÉ SEUL »). Au couteau : pas de vol de balle.
## Test
- `node scripts/game/inftest.cjs [dossier|-] [rules|matches|all] [carte]` (serveur vite sur :5199).
- Apparence des infectés : corps de zombies (voir `zombies.md`, « Apparence »), choisis par `infectedBody` d'après le camp DEF et le mode ; aucun appel à faire ailleurs.
