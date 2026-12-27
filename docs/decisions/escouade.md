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
- Points de vie : 1500 par membre de l'équipe (9000 à 6 contre 6). `ESCOUADE.hp` d'une carte le change : 800 sur Port-Cassis, où les bases sont à
  100 m l'une de l'autre et où les attaquants arrivent deux fois moins souvent.
- 6 contre 6 par défaut, 4 à 10 au menu, équipes toujours égales.
## Séries de kills
- Port-Cassis, Ville en ruine, Centre-ville : celles de la classe, gagnées aux kills, nuke comprise (elle fait gagner la partie).
- Carte avec des colis (`ESCOUADE.parcels`, prévue pour L'Archipel) : les kills ne donnent rien et il n'y a pas de nuke (`game.noKillRewards`). Un colis tombe au
  centre à 45 s puis toutes les 60 s, trois au plus au sol, annoncé 10 s avant. On l'ouvre en restant 2 s dessus ; la série au hasard se garde après la mort.
  Chances (`ODDS`, `parcels.js`) : plus une série coûte de kills ailleurs, plus elle est rare.
## Données d'une carte
- `ESCOUADE = { hp?, bases: [{ team, relay: [x, z], yaw, starts? }], centre: [[x, z]], parcels?: [[x, z]] }` dans `layout.js` et `maps/*.js`. `centre` : où les équipes
  se rencontrent pendant l'installation. Rien dans les règles ne compte sur deux équipes.
- L'antenne est une boîte à part dans `physics.solids` : avec les décors détaillés, les balles testent les triangles dessinés, pas les boîtes.
## Bots (src/bots/escouade.js)
- Un tiers de l'équipe garde l'antenne, davantage quand elle est attaquée, le reste attaque ; un seul va à chaque colis.
- Les attaquants prennent des rues différentes, se placent à moins de 12 m et vident leur chargeur sur l'antenne. 60 % tirent dessus avant de s'occuper des
  défenseurs. Ils gardent leurs explosifs pour elle.
- Réglages (`PLAY`) comparés en faisant jouer une équipe de bots avec un réglage contre une équipe sans : `DUEL='{"save":1}' node scripts/bots/escouade.cjs …`.
  | Réglage essayé | Parties gagnées par l'équipe qui l'a | Gardé |
  |---|---|---|
  | Explosifs gardés pour l'antenne (`save`) | 9 sur 12 | oui |
  | Ne pas s'attendre avant d'entrer (`group: 1`) | 20 sur 34, parties un peu plus courtes | oui |
  | Tous tirent d'abord sur l'antenne (`zeal: 1`) | 10 sur 23 | non |
  | Fumigène à l'entrée (`smoke`) | 5 sur 12 | non |
  | Repartir par vagues de trois (`wave`) | 4 sur 12, parties bien plus longues | non |
  | Un seul garde (`guards: 0.17`) | 10 sur 20 | non |
  | S'attendre plus près, à 32 m (`rally`) | 5 sur 14 | non |
- Durée moyenne à 6 contre 6 entre bots : Ville en ruine 8 min 30, Centre-ville 10 min, Port-Cassis 13 min. 0 bot bloqué.
- Un garde tournait sans fin contre l'antenne : il cherchait un poste qui voie son centre, caché par elle-même (`guardAround`, `solid`).
## API
- `game.relays[] = { team, position, yaw, hp, max, alive, hitAt }`, `relayOf(team)`, `power()`, `setupLeft`, `bare`, `revealed(actor)`, `parcels[]`, `setEscSettings({ respawn })`,
  `actor.esc = { respawnAt, out }`.
- Événements : `relay:open`, `relay:attacked {relay, by}` (une alerte toutes les 8 s au plus), `relay:hit {relay, by, dmg}`, `relay:destroyed {relay, by, team}`, `relay:weaker {k}`,
  `parcel:coming | landed | opening | opened {parcel, actor, id}`.
- Visuels : `relayModel.js`, `parcelModel.js` ; HUD, repères et dessin sur les cartes : `src/hud/escouade.js`.
- Tests : `node scripts/game/esctest.cjs [dossier de captures]` (serveur vite sur :5199). Parties entre bots : `scripts/bots/escouade.cjs`.
