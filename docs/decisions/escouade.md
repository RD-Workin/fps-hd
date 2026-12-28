# Décisions — Escouade (src/game/escouade.js)

`game.mode === 'esc'`. Déroulement commun avec le Match à mort par équipe : `src/game/teamScore.js`.
## Règles
- Demande de Romain (27 déc. 2026) : chaque équipe a une antenne (« relais » dans le code) dans sa base. Tant qu'elle est debout, l'équipe revient en jeu.
  Détruite, ses morts sont définitives. La dernière équipe qui a quelqu'un en vie gagne, même si son antenne est tombée.
- Pas de boutique, pas de pillage, pas de réparation : chaque dégât compte.
- Dégâts à l'antenne : les balles tirées à moins de 12 m, et les explosifs des soldats (grenade, collante, Claymore) ×3. Les séries de kills ne l'abîment jamais.
- Les 45 premières secondes, les antennes sont protégées (installation). À partir de 4 min, +25 % de dégâts chaque minute, annoncé à l'écran.
- Retour en jeu après 12 s (8 à 20 s au menu), dans sa base, de 15 à 30 m de l'antenne. La balise tactique marche, et disparaît avec l'antenne.
- Plus aucune antenne debout : tous les survivants apparaissent sur la carte 3 s toutes les 10 s.
- Points de vie : 2000 par membre de l'équipe (12 000 à 6 contre 6). `ESCOUADE.hp` d'une carte le change : L'Archipel, 800 à 2 équipes
  et 1000 (`hpMany`) à 4 et 8, parce qu'on y arrive de loin et moins souvent.
- 6 contre 6 par défaut, 4 à 10 au menu, équipes toujours égales.
## 4 et 8 équipes
- Seulement sur les cartes qui ont les bases pour (`squads: [2, 4, 8]` dans `maps/index.js`, `ESCOUADE.more`) : L'Archipel. 4 équipes par défaut, 32 soldats au
  plus : 4 fois 4 à 8, 8 fois 3 ou 4.
- L'équipe du joueur est toujours `ATK` (bleue), les autres `DEF`, `E3` à `E8` ; nom et couleur dans `SQUADS` (`core/teams.js`). Les bases sont redistribuées à
  chaque partie. Les soldats n'ont que deux tenues : celle du joueur, celle de tous les autres.
- Une équipe éliminée laisse les autres continuer (`squad:out {team, left}`). Quand c'est celle du joueur, la partie s'arrête pour lui, avec sa place
  (`placeOf(team)`). En spectateur elle va jusqu'au bout.
- À l'écran : une case par équipe sous le score (antenne en %, soldats encore en jeu), noms des kills, cartes et tableau dans la couleur des équipes. Dans le
  décor, seules les deux antennes ennemies les plus proches ont un repère ; la carte les montre toutes.
## Séries de kills
- Port-Cassis, Ville en ruine, Centre-ville : celles de la classe, gagnées aux kills, nuke comprise (elle fait gagner la partie).
- Carte avec des colis (`ESCOUADE.parcels` : L'Archipel) : les kills ne donnent rien et il n'y a pas de nuke (`game.noKillRewards`). Un colis tombe au
  centre à 45 s puis toutes les 60 s (45 s à 4 équipes, deux toutes les 45 s à 8), trois au plus au sol, annoncé 10 s avant. On l'ouvre en restant 2 s dessus ; la série au hasard se garde après la mort.
  Chances (`ODDS`, `parcels.js`) : plus une série coûte de kills ailleurs, plus elle est rare.
## Données d'une carte
- `ESCOUADE = { hp?, hpMany?, more?: { 4: [...], 8: [...] }, bases: [{ team, relay: [x, z], yaw, starts? }], centre: [[x, z]], parcels?: [[x, z]] }` dans `layout.js` et `maps/*.js`. `centre` : où les équipes
  se rencontrent pendant l'installation. Rien dans les règles ne compte sur deux équipes.
- L'antenne est une boîte à part dans `physics.solids` : avec les décors détaillés, les balles testent les triangles dessinés, pas les boîtes.
## Bots (src/bots/escouade.js)
- Un sixième de l'équipe garde l'antenne, davantage quand elle est attaquée, le reste attaque ; un seul va à chaque colis.
- Les attaquants prennent des rues différentes, se placent à moins de 12 m et vident leur chargeur sur l'antenne. 60 % tirent dessus avant de s'occuper des
  défenseurs. Ils gardent leurs explosifs pour elle.
- Antenne détruite (demande de Romain, 28 déc. 2026) : plus personne ne garde ni ne va aux colis, toute l'équipe attaque ensemble (`allin`). Elle se regroupe
  (20 s au plus), puis avance de zone en zone en attendant les derniers (9 s au plus), par les rues où elle n'a pas perdu quelqu'un, et entre dans la base
  ennemie d'un coup. À plus de 2 équipes elle vise une seule antenne, gardée jusqu'à sa chute : proche, déjà abîmée, avec peu de soldats en face.
  Mesuré avec `scripts/bots/allin.cjs` (antennes adverses à 40 % de vie ; à 15 % pour 55 des 103 assauts à 2 équipes), assauts qui détruisent une antenne, avec et sans :
  | Carte | Groupé | Chacun de son côté |
  |---|---|---|
  | L'Archipel, 4 équipes de 6 | 9 sur 37 | 1 sur 37 |
  | L'Archipel, 8 équipes de 4 | 5 sur 38 | 1 sur 38 |
  | Ville en ruine, Centre-ville, Port-Cassis (2 équipes) | 1 sur 103 | 1 sur 103 |

  À 2 équipes l'ennemi revient sans cesse sur le chemin : l'assaut n'aboutit presque jamais, groupé ou non. Sans gain, non gardés : fumigène à l'entrée,
  regroupement plus court, avancer sans s'arrêter pour les ennemis lointains, tous tirer d'abord sur l'antenne.
- Réglages (`PLAY`) comparés en faisant jouer une équipe de bots avec un réglage contre une équipe sans : `DUEL='{"save":1}' node scripts/bots/escouade.cjs …`.
  | Réglage essayé | Parties gagnées par l'équipe qui l'a | Gardé |
  |---|---|---|
  | Explosifs gardés pour l'antenne (`save`) | 9 sur 12 | oui |
  | Ne pas s'attendre avant d'entrer (`group: 1`) | 20 sur 34, parties un peu plus courtes | oui |
  | Tous tirent d'abord sur l'antenne (`zeal: 1`) | 10 sur 23 | non |
  | Fumigène à l'entrée (`smoke`) | 5 sur 12 | non |
  | Repartir par vagues de trois (`wave`) | 4 sur 12, parties bien plus longues | non |
  | Un seul garde à six (`guards: 0.17`), courir quand personne n'est là (`dash`), répondre sans s'arrêter aux ennemis à plus de 14 m (`drive`), ensemble | 20 sur 31 sur les trois premières cartes ; sur L'Archipel, 10 min au lieu de plus de 25 | oui |
  | Éviter les rues où l'on vient de mourir (`wary`) | 1,5 sur 5 à 4 équipes | non |
  | Toute l'équipe sur la même antenne (`focus`) | parties plus longues à 4 équipes | non |
  | S'attendre plus près, à 32 m (`rally`) | 5 sur 14 | non |
- Durée moyenne à 6 contre 6 entre bots : Ville en ruine 8 min, Centre-ville 8 min 30, Port-Cassis 11 min (mesuré à 1600 et 2200 de vie par membre), L'Archipel
  14 min à 2 équipes, 11 min à 4 équipes de 6 et à 8 équipes de 4. 0 bot bloqué. Les deux camps gagnent autant.
- Un garde tournait sans fin contre l'antenne : il cherchait un poste qui voie son centre, caché par elle-même (`guardAround`, `solid`).
## API
- `game.relays[] = { team, position, yaw, hp, max, alive, hitAt }`, `relayOf(team)`, `power()`, `setupLeft`, `bare`, `revealed(actor)`, `parcels[]`, `setEscSettings({ respawn, squads })`,
  `actor.esc = { respawnAt, out }`.
- Événements : `relay:open`, `relay:attacked {relay, by}` (une alerte toutes les 8 s au plus), `relay:hit {relay, by, dmg}`, `relay:destroyed {relay, by, team}`, `relay:weaker {k}`,
  `parcel:coming | landed | opening | opened {parcel, actor, id}`.
- Visuels : `relayModel.js`, `parcelModel.js` ; HUD, repères et dessin sur les cartes : `src/hud/escouade.js`.
- Tests : `node scripts/game/esctest.cjs [dossier de captures]`, et `squadtest.cjs` pour 4 et 8 équipes (serveur vite sur :5199). Parties entre bots : `scripts/bots/escouade.cjs`.
