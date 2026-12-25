# Décisions — Domination (src/game/domination.js)

`game.mode === 'dom'`. Déroulement, départs et réapparitions communs avec le Match à mort par équipe : `src/game/teamScore.js`.
## Règles
- Demande de Romain (23 déc. 2026) : trois zones A, B et C à capturer, qui rapportent des points tant qu'on les tient.
- Demande de Romain (25 déc. 2026) : les zones ne doivent plus être côte à côte au milieu. Sur toutes les cartes : A près du départ de l'attaque,
  B au milieu, C près du départ de la défense, A et C dans des coins opposés. Données : `DOMINATION` dans `src/world/layout.js` et `maps/*.js`.
  | Carte | A | B | C | Éliminations au tiers du milieu, avant → après |
  |---|---|---|---|---|
  | Port-Cassis | Cour des Pêcheurs | Médina | Bastion | 87 % → 57 % |
  | Centre-ville | Avenue sud | Grand pont | Avenue nord | 93 % → 53 % |
  | Ville en ruine | Atelier ouest | Tour de l'horloge | Atelier est | 43 % (zones inchangées, déjà réparties) |
- Les lettres A et B peintes sur Port-Cassis marquent les sites de bombe : cachées en Domination (`site_marks`), et la carte y écrit « Église » et
  « Chantier » (`place` dans `LABELS`).
- Une zone tenue = 1 point par seconde. Une élimination ne rapporte rien à l'équipe. Score cible 500 par défaut (250 à 1000 au menu),
  soit 4 min 30 à 6 min par partie. Pas de manches ni de limite de temps.
- Prise : 5 s seul depuis une zone neutre, 10 s sur une zone ennemie (elle redevient d'abord neutre et ne paie plus). +50 % de vitesse par
  coéquipier présent, deux au plus. Les deux équipes dedans : rien ne bouge. Zone vide : retour lent vers son propriétaire.
- Un étage ou un toit au-dessus de la zone ne compte pas (2,2 m).
- Score personnel : 150 par prise, 50 pour avoir rendu une zone neutre, à tous les présents. `stats.captures` = colonne OBJ.
- Départ sur Port-Cassis (`DOMINATION_STARTS`) : le port part à l'avant du quai, la citadelle au fond de sa cour. Les départs changent peu l'équilibre :
  ce qui compte est la place de A et C. A à (-55, 22) et C à (60, -35), quatre jeux de départs : le port gagnait 27 parties sur 76 ; A reculée et C au-dessus de l'escalier
  du Chantier : 6 sur 12, scores totaux égaux.
- Réapparition après 5 s, à 60 m au plus d'une zone tenue, à plus de 40 m d'une zone ennemie, neutre ou attaquée si possible (`spawnBias`).
## Bots (src/bots/domination.js)
- Toutes les 0,4 s, chaque équipe répartit ses bots vivants entre les zones selon un poids : zone attaquée > zone à prendre > zone calme.
  Une équipe qui tient moins de zones envoie le gros du groupe sur une seule cible, gardée le temps d'y aller (20 à 35 s + 0,45 s par mètre).
  La distance pèse peu dans ce choix, sinon personne ne va à la zone du camp d'en face ; un bot en route ne lâche pas sa cible pour une zone
  devant laquelle il passe, et contourne les autres zones (14 m autour). Sans cela aucun n'arrivait de A à C sur Port-Cassis (150 m).
- Un bot garde sa zone tant qu'elle a besoin de lui (30 m d'avance). Trajets par les rues de `lanes.js`, en évitant celles déjà prises.
- Sur place : trois bots au plus dans le cercle pour la prendre, les autres couvrent autour ; les gardes changent de poste toutes les 14 à 26 s.
- Mesure : `node scripts/bots/domination.cjs <url>/ <parCamp> <parties> [score]`. Avec un 5e paramètre, on essaie d'autres
  emplacements sans toucher à la carte. En 400 points, 10c10 : A et C sont repris à l'adversaire 0 à 5 fois chacune par partie, B 2 à 8 fois.
  Port-Cassis 5c5 : le port gagne 2 sur 5. Centre-ville 10c10 : 6 sur 8. Ville en ruine 8c8 : 7 sur 10. 0 bot bloqué, 16c16 compris.
## API
- `game.zones[] = { name, center, radius, zone, owner: null|'ATK'|'DEF', control: -1 (DEF)..1 (ATK), contested, pull: équipe en train de prendre, count }`,
  `game.zoneAt(actor)`, `game.held(team)`, `setDomSettings({ score })`, `actor.dom = { respawnAt }`.
- Événements : `zone:captured {zone, team}`, `zone:neutral {zone, team, from}`, `zone:attacked {zone, team}` (une alerte par attaque), `zone:reward {points}` (joueur).
- Visuels : `src/game/zoneModel.js` (cercle au sol, drapeau qui monte avec le contrôle) ; HUD, repères à l'écran et dessin sur les cartes : `src/hud/zones.js`.
- Tests : `node scripts/game/domtest.cjs [dossier de captures|-]` (serveur vite sur :5199).
