# Bots module — decisions & status
Status: DONE (build green). Files: index.js (manager, raycast, nav), bot.js (Actor + combat AI), brain.js (objective AI),
model.js (procedural soldier), nav.js (grid A*, `node src/bots/navtest.mjs`), selftest.js (dev only).

## API (contract + extras)
- `bots.list`, `setup(roster [{name, team, ally}])`, `update(dt)`, `raycast(o, dir, max) -> {actor, distance, point, headshot}`.
- Extras: `bots.difficulty` (= DIFFICULTY, live-tunable), `bots.nav`. Bot fields: yaw, pitch, velocity, moveSpeed, ally, isBot,
  mag, reloadT, using, goal, model.root. `bot.onHit(attacker)` (called by bot shots + 'weapon:hit').
- Emits `'bot:fire' {bot, origin, hit, target}` per shot. Uses ctx.effects?.tracer/impact/blood/muzzleFlash.
- Self-test: open `?bottest`, `await window.__botSelfTest({rounds: 6, layout: true})` (adds world.md planned blocks to physics!).
  Last run: 5 rounds, 4 plants, 1 defuse, 28 kills, 0 stuck, bots.update 0.14 ms/frame.

## Model (model.js) — zero assets
- Rigid-bone hierarchy root(yaw)->fallYaw->fall->unYaw->hips->{spine->{neck, shoulders->elbows, gun->mag/muzzle}, thighs->knees}.
  Forward = -Z. 13 meshes/bot, geometries shared, ONE MeshStandardMaterial per team (canvas atlas: camo|gear|metal|accent|vest
  + ORM (G rough, B metal) + fabric normal). Team swap = material swap. castShadow on.
- Pose: 2-bone IK (arms to rifle grip/handguard, legs to procedural feet), walk/run cycle from speed & local move dir,
  crouch, aim pitch, low-ready vs shouldered, recoil kick, reload (tilt + mag out/in with left hand), death = knees buckle
  then topple away from killer + limp limbs. Corpse stays until spawn().
- Hitboxes (from bones each frame): head sphere r0.14 (headshot) + torso capsule r0.2 + 4 leg + 4 arm capsules.
- Teams: ATK tan camo + red armband/patch; DEF navy digital + blue.

## Combat AI (bot.js), DIFFICULTY
- Perception every 0.12 s: fov 110°, view 70 m, LOS eye->head/chest, hearing shots 38 m & running steps 11 m, team intel.
- Reaction 0.25–0.55 s (x0.7 if alerted). Aim turns ≤7.5 rad/s; fires only when aim error small.
- Hit = probability: 0.55 x track(0.35→1 over 1.4 s) x dist x self-move x target-move x burst-index; dmg 25 / head 60
  (x0.85 > 30 m). Bursts 3–6 @0.1 s, pause 0.25–0.6 s, mag 30, reload 2.4 s. Miss = offset ray -> physics impact.
- Engaged: A-D strafe, crouch-spray at range; health<45 or reloading -> cover point hidden from threat (≤10 m).
  Lost target -> hunt last known pos (≤6 s, limited by goal.huntRange around its anchor). Speeds run 5 / walk 2.6 / crouch 1.7.

## Objective AI (brain.js, every 0.4 s)
- ATK: random site per round (or site nearest the player carrier). Bot carrier -> point in site -> `game.actorUse` each frame
  (keeps planting if progress > 55 %). 2 escorts follow the carrier; 2 closest fetch a dropped bomb; others via a random
  route point then the site. Post-plant: guard spots with LOS to bomb.
- DEF: roles A,B,mid,A,B; hold spots near cover seeing the ATK entries (cached per site); rotate toward a site where an
  enemy was seen (12 s). Planted: closest defuses (commits if timer < defuse+1.2 s), others retake around the bomb.
- Phases: only 'live' moves/shoots; frozen respected (except while using). Paths: max 3 A* per frame, repath 2.5–4 s, stuck nudge.

## TODO / ideas
- Tune DIFFICULTY once the real map lands (hit rate ~15 % in sim); nav rebuilds when colliders.length changes. Optional: HUD ally callouts.

## 20 par équipe (intégrateur, itération 3)
- ATK : escouades de ≤ 5 (hors porteur + 2 escortes), une voie `world.nav.routes[site]` par escouade (décalage aléatoire par manche) ;
  avec ≥ 3 escouades la dernière met la pression sur l'autre site. Départs échelonnés : 1,1 s par escouade + 0,5 s par membre.
- DEF : ~20 % de rôdeurs sur les `world.nav.chokes` du milieu, le reste alterné A/B sur les `world.nav.holds` (9 par site).
- `spreadGoals` garde ≥ 2,2 m entre objectifs. Mesure 20c20 : bots 1,37 ms/image, 0,4 % du temps « bloqué en trajet ».

## Balance bench (bench2, bots only, player killed each round)
- Fixed 105/40 s: 10v10 88 % ATK, 20v20 63 %. Auto timers alone: 75 % / 69 %. Rounds end by elimination ~45 s: timers are not the cause.
- Fix: holder's advantage (holdCone/holdReact/holdPreAim), last ATK squad to other site, DEF threat radius site+24 m / 20 s window → full rotation.
- Result: 10v10 50 % ATK (60 rounds), 20v20 56 % (32 rounds, before the rotation change) then 46 % (24 rounds, after).

## Carte v4 (itération 4)
- Liaisons de saut (`nav.setLinks`, `findLinks` dans index.js) : balayage de la grille pour deux cellules praticables séparées
  par un rebord (1 à 4 cellules, écart de sol 0,5 à 1,55 m), un candidat tous les 2 m, validé par simulation physique
  (course + saut pour monter, marche pour descendre, 3 départs décalés). 30 liaisons sur la Citadelle v4. A* les traverse
  (coût = longueur + 6 cellules en montée, + 2 en descente) ; le chemin garde les deux bouts (`hard`), le second marqué
  `jump`. Le bot court et saute dès qu'il touche le sol ; s'il reste bloqué, la liaison prend +30 de coût.
- Assaut groupé : chaque escouade se regroupe à son point d'attente (dernier point de route à plus de 18 m du site),
  accroupie, arme vers le site, et entre quand 70 % sont là, ou après 7 s, ou au premier contact, ou s'il reste < 45 s.
  Le porteur attend avec la première escouade et entre 1,2 s après elle.
- Défense, lecture de la poussée : si au moins 30 % de l'équipe adverse (3 minimum) est vue du côté d'un site
  (plus proche de ce site de 18 m au moins, à moins de 62 m), le site devient « chaud » et la rotation part tout de suite.
- Profil 10v10 (swiftshader) : 2,1 à 3,5 ms/image dont ~2,1 ms de pose des modèles, 0,25 ms de perception,
  0,2 ms de déplacement, 0,07 ms de chemins. Les colliders de la carte ne sont pas le poste dominant.
- Banc : `/tmp` uniquement (non versionné) : parties bots seuls, joueur éliminé à chaque manche, dt 1/30.

## Difficulté (skill.js)
- `SKILLS` {easy RECRUE, normal NORMAL, veteran VÉTÉRAN} : multiplicateurs/valeurs appliqués par-dessus DIFFICULTY/SNIPER.
  `normal` = valeurs d'avant (banc équilibré). S'applique à l'équipe adverse du joueur (suit le changement de camp) ;
  les alliés jouent toujours `normal`. API : `bots.setSkill(level)`, `bots.skill`, `mgr.skillFor(bot)` / `skillForTeam(team)`.
- Visée : précision, chance de tête, temps d'ajustement (track), vitesse de rotation, tolérance avant de tirer, pauses de rafale.
- Réaction / perception : temps de réaction, période de perception (0,2 / 0,12 / 0,09 s), portée de vue, champ, ouïe,
  chance de rater une cible en périphérie, avantage du tenant d'angle.
- Décisions / tactique : PV de repli à couvert (25 / 45 / 60), couvert pendant la recharge (pas en recrue), recrue parfois
  immobile en duel et moins accroupie, durée de traque (3 / 6 / 9 s) ; vétéran : appels d'équipe (pré-vise la dernière
  position ennemie signalée par un coéquipier < 40 m). ATK recrue : pas de regroupement avant l'assaut ;
  DEF : rotation plus lente/rapide (fenêtre 10 / 20 / 25 s, seuil 45 / 30 / 20 %, rayon de menace 14 / 24 / 30 m).
- HUD : réglage « Difficulté des ennemis » (localStorage `nova.hud.skill`), appliqué en direct.
## Capture du drapeau (brain.assignCTF) — rôles dynamiques (v2)
- Rôles recalculés à chaque tick sur les bots VIVANTS : jamais que des défenseurs. Part de défense 20 % (30 % si on mène,
  10 % si on est mené ; dernières 2 min / prolongation : 10 %, 0 % si mené), 0 avec ≤ 2 bots ou si notre drapeau n'est pas
  à la base, toujours ≥ 1 attaquant. Garde de 35-60 s puis le défenseur passe à l'attaque, relevé par l'attaquant le plus proche.
- Défense mobile : interception des ennemis vus à < 40 m du drapeau (intel), sinon patrouille entre les points du socle
  (guardAround) et des lignes à 16-30 m (laneHolds), 3-7 s de guet par point, huntRange 30.
- Attaquants : chacun son trajet de zones vers le drapeau (`lanes.toward`, voir la dernière section).
- Priorités : porteur bot → base (goal.push) ; 2 plus proches → drapeau au sol ; porteur ennemi traqué (défenseurs + bots à
  < 35 m, moitié de l'équipe) ; escorte ≤ 4 bots à < 25 m de notre porteur. Impasse (les deux drapeaux pris) : 2 gardes
  autour de notre porteur caché, tout le reste chasse le porteur adverse.

## Ops de nuit (lamps.js)
- Perception (`nightSight`) quand `world.night` : un ennemi non éclairé n'est remarqué qu'à 16 m (× `nightView` :
  0,8 / 1 / 1,2) ; dans la flaque d'un lampadaire jusqu'à 45 m ; dans le faisceau de la propre lampe du bot (cône 0,3 rad)
  jusqu'à 30 m ; lampe allumée ou tir (flash de bouche, 0,5 s) : portée normale. Une lampe braquée sur le bot (< 45 m,
  cône 0,4) le fait repérer même hors de son champ de vision. Cible dans le noir : réaction × 1,25 et 30 % de chances
  par tick de la rater au-delà de 8 m tant qu'elle n'a pas été vue. L'ouïe ne change pas.
- Discipline de lampe (`skill.lamp`) : RECRUE toujours allumée ; NORMAL éteinte à l'arrêt (> 2 s hors combat) ;
  VÉTÉRAN éteinte à l'arrêt (> 0,8 s), en marche lente / traque, et en tenant un angle long en combat (> 18 m).
- Rendu : faisceau = cône additif coupé au premier mur (raycast) + reflet de lentille fort quand la lampe vise la
  caméra, 2 draw calls instanciés pour tous les bots. Les 3 lampes les plus proches de la caméra (BASSE : 1) ont un vrai
  SpotLight (nombre fixe la nuit). `actor._lit` (0..1, éclairage des lampadaires) recalculé à 10 Hz.

## Escouades tactiques (squads.js, itération 5, grande carte)
- **Équipes** de 2-4 bots formées par point d'insertion (grappes < 30 m, coupées en ~3,5). Le porteur marche au milieu de la
  première équipe (pointe devant, arrière derrière). Une route par équipe ; les équipes d'un même site prennent des rues
  différentes (`autoRoutes` ou routes faites main).
- **Formation** : la pointe suit la route ; les autres suivent le fil d'Ariane de la pointe (points tous les 1,5 m), 4,5 m
  d'écart, décalés de 1,7 m à gauche/droite si la rue le permet (colonne décalée, pas de file indienne). La pointe ralentit
  (allure `tac`) quand la colonne s'étire et tient l'angle si elle est trop loin devant. À < 30 m du site ou après un
  contact : allure tactique 3,6 m/s, arme vers un secteur (`goal.watch`) : appuis en avant-oblique de leur côté, l'arrière
  regarde derrière une partie du temps.
- **Tenaille** : chaque équipe se regroupe à son point d'attente (dernier point de route à > 18 m du site), accroupie, sur des
  points espacés de 2,6 m et cachés du site si possible. Toutes les équipes du site partent **ensemble** : quand toutes sont
  en place (70 %), ou 6 s après la première si les retardataires sont à < 2 s, ou 14 s max, ou contact (si au moins la moitié
  est en place), ou < 45 s de manche. Fumigène + flash par équipe au départ (`pushUtility(team)`). Le porteur entre 1,2 s après.
- **Contact** (info d'équipe < 1,5 s à < 40 m) : exercice de 5 s max puis la colonne repart au moins 4 s (pas de gel en duel
  longue distance). Pendant l'exercice : un flanqueur (le dernier libre) contourne à 8-15 m sous 50-90° ; l'arrière tient, accroupi,
  pré-visé ; les autres referment sur le contact à allure tactique, pré-visés (échange de tirs). Sans progrès 14 s : nouvelle
  route depuis la position actuelle, en s'éloignant du dernier contact.
- **Après la pose** : moitié des gardes regardent vers l'extérieur (accès de reprise), moitié la bombe.
- **Reprise (DEF)** : les défenseurs hors du site se regroupent à ~18 m de la bombe sur le chemin de leur centre, cachés,
  puis entrent ensemble (70 % présents, 9 s après le premier, ou quand l'horloge l'impose : distance/4,5 + désamorçage + 5 s).
  Ceux qui étaient sur le site tiennent leur position, accroupis, pré-visés sur la bombe.
- **Mesures** (`scripts/bots/bench.cjs`, bots seuls, carte v5 « auto ») — « collés » = bots ATK en mouvement avec un
  coéquipier à < 2,5 m, avant le premier contact :
  | | avant | après |
  |---|---|---|
  | 5c5 classique (24 manches) | collés 43 %, distance moy. 4,2 m, 83 % ATK (6 manches) | collés 10 %, 5,6 m, 63 % ATK, 22 poses / 24 |
  | 10c10 auto (30 manches) | collés 59 %, 3,0 m, 75 % ATK (8 manches) | collés 27 %, 4,8 m, **50 % ATK**, tués 211 / 212 |
  | 20c20 auto (12 manches) | collés 52 %, 3,9 m, 67 % ATK (6 manches) | collés 32 %, 4,2 m, 33 % ATK (10 poses, 6 désamorcées) |
  Bots CPU : 0,83 ms (10c10), 1,5 ms (20c20, contre 1,34 avant). À suivre : 20c20 penche DEF (reprises groupées fortes).

## Escouades, itération 6 (équilibre 20c20, perf)
- Assaut **tout ou rien** par site : quand l'exécution part (toutes en place, 14 s après la première, contact avec ≥ 66 %
  des hommes en place, ou fin de manche), toutes les équipes du site partent ; plus d'équipe seule dans un site tenu.
- Porteur : entre une fois le site tenu (un coéquipier dedans et aucun contact depuis 2 s) ou 8 s après le départ.
- Bombe tombée : un seul bot la récupère (deux si > 25 m), les bots à < 30 m couvrent le ramassage, tournés vers l'extérieur.
- Après la pose : un garde regarde la bombe, les autres font face à la reprise (défenseurs vus < 80 m depuis 10 s, sinon
  vers leurs postes). Défenseurs aux étages (`brain.highSpots`, `world.nav.holdsHigh` filtrés par vue sur le site) :
  1-2 par site ; le premier appui de chaque équipe d'attaque contrôle ces fenêtres en approchant.
- Perf : `autoRoutes` en cache pour toute la partie (par grille de nav, départ arrondi à 20 m) et précalculées pendant le gel
  (`squads.warmRoutes`, un jeu par tick) : plus de pic d'A* au go en 40c40.
- Banc : 10c10 auto 50 % ATK (24 manches, tués 183/172), 20c20 auto 42 % (12 manches, avant 25 %).
- Itération 7 : défenseur seul sur un site débordé (≥ 3 attaquants vus, ≤ 1 défenseur) → repli à ~24 m vers ses postes,
  caché (`fallbackSpot`), en attendant la reprise. Après la pose, postes ATK `guardAround(.., 'post')` : 7-18 m, à couvert,
  de préférence de l'autre côté de la bombe par rapport à la reprise ; défusage entendu → les 3 attaquants les plus
  proches (< 40 m) foncent sur la bombe. **Variance du banc** : en 20c20, 16 manches donnent ±20 points d'une série à
  l'autre ; décider sur ≥ 32 manches. 20c20 auto, 32 manches : 22 % → 31 % ATK avec la ruée au défusage.
- **Boîtes invisibles pour la grille** : un décor HD posé avec `noNav` bloque la physique mais pas la grille, les bots y restaient collés
  (camions, jusqu'à 68 s). `syncNav` (bots/index.js) ajoute à la grille toute boîte de plus de 1 m qu'elle ignore.
  Contrôle : `scripts/bots/stuck.cjs` (0 à 0,2 % du temps de trajet perdu selon le mode).
- **Armes** (`arms.js`) : chaque équipe pioche dans un paquet mélangé (NV-4, KR-7, C-2 ×2 chacun ; Frelon, Vega, Brisant, Enclume ×1),
  plus un sniper dans la plupart des équipes (30 % de SR-3). Même paquet des deux côtés. L'arme montrée est celle qui tire (dégâts, cadence, portée, son).
  Zombie : armes automatiques à portée seulement. Banc 5c5 : 60 % ATK avant (62 manches), 63 % après (86 manches).

## Bots plus crédibles : espacement, bombe au sol, couvert, contournement
- **Espacement** : légère poussée entre coéquipiers jusqu'à 2,2 m ; en duel, le pas de côté va vers le côté libre (`roomSide`) ; en duel à plus
  de 30 m, si 3 coéquipiers sont déjà à moins de 6 m, le bot continue sa route en visant (`crowdedSpot`). Chaque équipe d'attaque prend la
  rue la moins partagée avec les autres, tous sites confondus (`squads.freeLane`) ; deux équipes au plus sur le même ennemi.
- **Bombe tombée** : ramasseur en sprint (6,2 m/s) tant qu'il n'est pas repéré, qui court en tirant à moins de 14 m ; jamais seul s'il y a du
  monde (deux bots l'accompagnent), fumigène entre la bombe et les défenseurs. Son équipe entière suit la bombe vers le site
  (`retarget`), et une équipe de pression vient en renfort quand l'assaut principal a perdu plus de la moitié de ses hommes (`reinforce`).
  Ce qui reste long : tous les attaquants proches sont morts et les suivants arrivent de l'autre bout de la carte.
- **Couvert** : hors de vue, un bot qui recharge ou qui est blessé reste derrière son abri (`holdsCover`, `skill.recover` : 0 / 4 / 7 s) au lieu
  de ressortir aussitôt. S'il y est encore vu, il en cherche un autre. La recrue n'attend jamais.
- **Contournement** : si un coéquipier est déjà sur l'ennemi perdu de vue, le bot arrive par le côté (`flankSpot`, `skill.flank` : 0 / 60 / 90 %).
- **Drapeau** : 4 escorteurs au plus, les autres tiennent les lignes du retour ; 2 bots sur le drapeau, les autres autour.
- **Mesures** (`scripts/bots/tactics.cjs`, avant / après, mêmes graines, bots seuls) :
  | | R&D 20c20 | R&D 10c10 | MME 20c20 |
  |---|---|---|---|
  | temps en tas (5 bots ou plus à < 8 m) | 7,8 → 1,8 % | 1,9 → 0,1 % | 4,2 → 0,7 % |
  | coéquipier à < 1,6 m | 13,3 → 6,2 % | 7,3 → 3,8 % | 18,7 → 6,8 % |
  | blessé ou en recharge, à découvert | 47 → 38 % | 50 → 38 % | 52 → 44 % |
  | bombe au sol (moyenne) | 9,6 → 5,8 s | 10,9 → 6,9 s | |
  | manches ATK | 11 → 10 / 27 | 22 → 20 / 47 | |
  Capture du drapeau 20c20 : tas inchangés (1,9 → 2,1 %, surtout aux bases), coéquipiers collés 15 → 6 %. La part des éliminations prises de côté
  ne change pas nettement (7 % en R&D). Calcul des bots : inchangé (1,8 → 1,9 ms par image en R&D 20c20).

## Capture du drapeau : une rue par attaquant, et les coins
- **Causes des tas (20c20)** : 6 lignes fixes qui se rejoignent toutes aux deux bases (la Médina x = 0 servait à 2 lignes sur 6, le Bastion à 3) ;
  escorte de 4 bots à moins de 5,5 m du porteur, donc un tas par construction ; en duel, les suivants s'arrêtaient derrière les premiers.
- **Attaque** (`lanes.toward`) : chaque attaquant a son trajet de zones (celles de la MME), une zone coûte plus cher pour chaque coéquipier qui y
  passe. Si 3 coéquipiers se battent déjà au même endroit, il repart par une autre rue (au plus une fois toutes les 8 s), en visant l'ennemi à plus de 16 m.
- **Notre camp a le drapeau** : 2 escorteurs à 5 m, un éclaireur et une arrière-garde à 11-12 m ; les autres tiennent chacun une zone à 14-55 m de la
  base (`lanes.hold`). `world.ctf.lanes` ne sert plus qu'aux rondes des défenseurs.
- **Réapparition** : quand les places sont prises, le point de secours doit être sur la grille (des bots renaissaient derrière le mur du fond, 156 s perdues en 5 min).
- **Bot coincé** : au 2e blocage de suite, il marche droit vers une place libre à 1,2 m (`wayOut`), puis reprend un chemin. Les coins : `physics._corner` (world.md).
- **Mesures** (`tactics.cjs`, avant / après, mêmes graines, bots seuls ; tas = 4 coéquipiers ou plus à < 8 m) :
  | | CTF 20c20 (8 parties) | CTF 10c10 (4) | MME 20c20 (6) | R&D 20c20 (16) |
  |---|---|---|---|---|
  | temps en tas | 5,6 → 1,6 % | 1,0 → 0,1 % | 3,9 → 4,1 % | 5,3 → 6,1 % |
  | éliminations par minute | 33 → 33 | 18 → 18 | 47 → 48 | 20 → 20 |
  | drapeaux pris / marqués | 27 / 20 → 22 / 19 | 22 / 7 → 20 / 10 | | |
  R&D et MME ne changent que par les coins et `wayOut` : écarts dans la dispersion d'une partie à l'autre (2 à 10 % en R&D). Calcul stable.

## R&D : un poste par bot, venger un coéquipier, partir par des rues différentes
- **Sources** : MLMove (arXiv 2408.13934 : arriver de plusieurs côtés, défenseurs étalés mais capables de se regrouper, tirer d'un abri, venger ;
  les bots livrés avec les jeux échouent surtout sur l'étalement et le contournement), les escouades hiérarchiques de Guerrilla, les guides de *trade*.
- **Causes des tas** : défenseurs à 3 m les uns des autres sur le site, tous les gardes autour de la bombe posée, équipes d'attaque les unes derrière les
  autres. Sur « Ville en ruine », une équipe sautait tout point de passage plus loin du site qu'elle : les rues latérales commencent par s'éloigner,
  donc toutes les équipes sortaient par la même porte. `squads.passed` regarde maintenant si le point est derrière elle sur sa rue.
- **Postes** (`roles.js`) : pour chaque site et chaque camp, jusqu'à 14 places notées une fois (abri, vue sur une arrivée, vue sur la bombe, distance), à
  8,5 m les unes des autres (moins sur une petite carte, encore moins si le site est étroit), tirs croisés favorisés. Un bot garde sa place. Calculées
  pendant l'attente du début de manche. Les défenseurs quittent leur base par trois rues au plus, sans long détour.
- **Attaque** : départ par des rues qui ne s'ouvrent pas sur le même coin (`sameStart`), sinon 2,5 s d'écart ; une équipe laisse de l'avance à celle qui va au
  même coin (`behind`) ; si une équipe se bat déjà à côté, la suivante prend une autre rue. Sur le site, chacun a son poste. Bombe posée : deux
  bots près d'elle, les autres sur les arrivées.
- **Reprise du site** : les défenseurs se regroupent en 1 à 3 points sur des rues différentes, puis entrent ensemble (`squads.retake`).
- **Venger** (`roles.onKill`) : les deux coéquipiers les plus proches foncent sur la place du tireur pendant 4 s (`skill.trade` : 30 / 80 / 100 %).
- **Mesures** (`tactics.cjs`, avant / après, mêmes graines, bots seuls ; vengée = le tueur tombe en moins de 4 s) :
  | | Port 20c20 (8 avant, 14 après) | Port 10c10 (4 parties) | Ruine 10c10 (12 avant, 24 après) | Ruine 6c6 (4) |
  |---|---|---|---|---|
  | temps en tas (4 coéquipiers ou plus à < 8 m) | 6,1 → 2,7 % | 0,4 → 0,0 % | 5,1 → 3,5 % | 0,9 → 0,6 % |
  | morts vengées | 11,9 → 14,9 % | 11,0 → 13,3 % | 17,7 → 17,4 % | 15,8 → 19,1 % |
  | morts sans coéquipier à < 15 m | 24 → 26 % | 37 → 42 % | 24 → 26 % | 30 → 35 % |
  | manches ATK | 9 / 27 → 23 / 46 | 9 / 18 → 12 / 20 | 31 / 62 → 38 / 104 | 12 / 23 → 13 / 25 |
  Prix de l'étalement : un peu plus de morts isolées, et l'attaque passe de 50 à 37 % des manches sur « Ville en ruine » 10c10. Essayé : un
  3e garde près de la bombe posée y donne 60 à 65 % à l'attaque et ramène des tas (4,2 à 4,4 %) ; on reste à deux. Sur « Ville en ruine », les tas restants sont à la sortie de la base des attaquants. Calcul stable
  (2,7 → 2,6 ms par image en 20c20).

## Bots réglés un par un (28 déc. 2026)
- Demande de Romain : des parties plus variées, avec le niveau et l'équipe de chaque bot, sans perdre le réglage rapide. « Niveau des bots » garde
  Recrue / Normal / Vétéran, et « Avancé » ouvre la page `hud/botsetup.js`. Un autre niveau rapide la coupe, ses choix restent gardés.
- **Niveau** : par nom (`settings.bots.lv`), envoyé par `bots.setLevels`. Un bot jamais touché suit le réglage rapide (allié compris). « Au hasard » : tiré pour
  chaque joueur du lobby et gardé avec lui. Les décisions prises par toute une équipe (`skillForTeam`) suivent le niveau du milieu de l'équipe.
- **Camp** : gardé avec les tailles d'équipe, donc par carte (`size().camp`) ; Escouade garde le sien et n'accepte que des échanges (équipes égales). Équipe pleine :
  le dernier bot d'en face vient en échange. Noms et équipes : `game/roster.js` ; un camp changé vaut à la prochaine partie (`rosterStale`), un niveau tout de suite.
- Mêlée générale, Course aux armes, Infecté : une seule liste, et ce sont ces noms qui jouent (sinon ils sont tirés au sort). Zombies : non proposé.

## Chaque bot joue son arme (style.js, 28 déc. 2026)
- Demande de Romain : un pompe agressif qui évite les grands espaces, un sniper qui cherche les longues lignes, sans abîmer le jeu d'équipe ; les
  objectifs restent le principal (un sniper va chercher la bombe au sol si le porteur est mort).
- **Règle** : le cerveau d'équipe décide **quoi** (site, bombe, zone, drapeau, antenne) sans regarder l'arme ; l'arme décide **comment**. `onDuty(bot)` coupe
  tout le reste : porteur, `goal.use` / `push` / `noHunt` (ramassage, pose, désamorçage), bombe posée côté défense, moins de 40 s côté attaque.
- **Chemins** : `openness` mesure le terrain dégagé autour d'un point (-1 ruelle, 1 place). `lanes.route`, `squads.freeLane` et `roles.street` en tiennent
  compte : pompe et mitraillette par les ruelles, sniper par les longues rues. Leurs trajets (A*, coût `soft`) contournent aussi les places.
- **Places** : les mêmes postes sont remplis, `misfit` change seulement qui prend lequel ; fenêtres et toits plutôt au sniper ; dans une zone de Domination
  les armes courtes entrent, les longues couvrent (s'il n'y a que lui, le sniper entre) ; pompe et mitraillette pas derrière dans la colonne, sniper à l'arrière.
- **Duel** : pompe `rush` (fonce à moins de 13 m, 20 m si l'ennemi est occupé, sinon se cache 3 s ou poursuit sa route, ne tire pas au-delà de 18 m) ;
  mitraillette `press` (approche si l'ennemi est occupé) ; mitrailleuse `anchor` (accroupie, garde la ligne 2,5 s) ;
  sniper `scope` (s'arrête pour tirer, change de place après 2 à 4 tirs, pistolet de sa classe à moins de 10 m, fusil repris au-delà de 15 m).
- **Niveau** : `skill.craft`, tiré à chaque vie : 20 % des recrues, 75 % des normaux, tous les vétérans. Les autres jouent comme avec un fusil d'assaut.
- Zombies et Infecté : pas de style. Course aux armes : le style suit l'arme, sans pistolet de secours.
- Essayé : pompe en tête de colonne et mitraillette qui avance toujours ou fuit les longs duels : ils mouraient plus qu'avant. Tests : `scripts/bots/styletest.cjs` ; par arme : `arms-trace.js`.
- **Mesures** (`tactics.cjs`, bots seuls, avant / après) : R&D sur 3 cartes, attaque 55 % (225 manches) → 55 % (313), bombes posées 44 → 49 % des manches.
  Éliminations par mort : pompe 0,60 → 0,67, mitraillette 0,89 → 0,84, fusil d'assaut 1,13 → 1,07, mitrailleuse 1,11 → 1,26, sniper 0,92 → 1,16. Terrain
  dégagé autour du pompe 6,9 → 6,5 m. Rythme, tas et calcul stables dans les autres modes.
