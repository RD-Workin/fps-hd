# Décisions — Domination (src/game/domination.js)

`game.mode === 'dom'`. Déroulement, départs et réapparitions communs avec le Match à mort par équipe : `src/game/teamScore.js`.
## Règles
- Demande de Romain (23 déc. 2026) : trois zones A, B et C à capturer, qui rapportent des points tant qu'on les tient.
- A = Place de l'Église, B = Chantier naval (les lettres des sites de bombe, déjà peintes sur la carte), C = Médina, en haut du Grand Escalier.
  Données : `DOMINATION` dans `src/world/layout.js`, lues par `ctx.world.domination`.
- Sur la Ville en ruine : A = Atelier ouest, B = Tour de l'horloge, C = Atelier est ([carte2.md](carte2.md)).
- Une zone tenue = 1 point par seconde. Une élimination ne rapporte rien à l'équipe. Score cible 500 par défaut (250 à 1000 au menu),
  soit 4 min 30 à 6 min par partie. Pas de manches ni de limite de temps.
- Prise : 5 s seul depuis une zone neutre, 10 s sur une zone ennemie (elle redevient d'abord neutre et ne paie plus). +50 % de vitesse par
  coéquipier présent, deux au plus. Les deux équipes dedans : rien ne bouge. Zone vide : retour lent vers son propriétaire.
- Un étage ou un toit au-dessus de la zone ne compte pas (2,2 m).
- Score personnel : 150 par prise, 50 pour avoir rendu une zone neutre, à tous les présents. `stats.captures` = colonne OBJ.
- Départ : le port est plus loin de A et C que la citadelle (92 m contre 77, et 58 contre 49). L'équipe du port part donc en deux groupes, aux
  deux bouts du quai (`DOMINATION_STARTS`). Avant ça, la citadelle gagnait 5 parties de bots sur 6.
- Réapparition après 5 s, près d'une zone tenue, à plus de 40 m d'une zone ennemie, neutre ou attaquée si possible (`spawnBias`).
## Bots (src/bots/domination.js)
- Toutes les 0,4 s, chaque équipe répartit ses bots vivants entre les zones selon un poids : zone attaquée > zone à prendre > zone calme.
  Une équipe qui tient moins de zones envoie le gros du groupe sur une seule cible, gardée 35 à 50 s, pour ne pas attaquer un par un.
- Un bot garde sa zone tant qu'elle a besoin de lui (30 m d'avance). Trajets par les rues de `lanes.js`, en évitant celles déjà prises.
- Sur place : trois bots au plus dans le cercle pour la prendre, les autres couvrent autour ; les gardes changent de poste toutes les 14 à 26 s.
- Mesure : `node scripts/bots/domination.cjs <url>/ <parCamp> <parties> [score]`. Dernière version : le port gagne 2 parties sur 4 en 10c10 et
  4 sur 8 en 5c5 ; C est pris 3 à 11 fois par partie, A et B ensemble 4 à 13 fois (premières prises comprises).
## API
- `game.zones[] = { name, center, radius, zone, owner: null|'ATK'|'DEF', control: -1 (DEF)..1 (ATK), contested, pull: équipe en train de prendre, count }`,
  `game.zoneAt(actor)`, `game.held(team)`, `setDomSettings({ score })`, `actor.dom = { respawnAt }`.
- Événements : `zone:captured {zone, team}`, `zone:neutral {zone, team, from}`, `zone:attacked {zone, team}` (une alerte par attaque), `zone:reward {points}` (joueur).
- Visuels : `src/game/zoneModel.js` (cercle au sol, drapeau qui monte avec le contrôle) ; HUD, repères à l'écran et dessin sur les cartes : `src/hud/zones.js`.
- Tests : `node scripts/game/domtest.cjs [dossier de captures|-]` (serveur vite sur :5199).
