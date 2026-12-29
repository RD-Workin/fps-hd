# HUD (src/hud/) — status: DONE (build green, tested headless with stub bots)
- Entry: `createHud(ctx)` (index.js) -> `{update(dt), toast(text, kind), banner(kind,k,t,s,dur,urgent), showMenu(mode|null)}`.
- Files: index.js (markup + logic), hud.css (all styles, `nv-` prefix), icons.js (original SVGs), minimap.js.
- Fonts: Barlow Condensed / Barlow / Rajdhani from Google Fonts (free), system fallback. All text French.
- Design: glass panels + chamfers; allies cyan #40d9ff, enemies ember #ff6a3c, gold #ffcf4d, danger #ff3b4a.
- Root `#hud.nv-hud` state classes: is-mainmenu, is-dead, is-freeze. DOM writes cached per element (write on change only).
## Menus
- Modes main / pause / end on `.nv-menu`. JOUER -> input.requestLock() + game.start() if !started. 'game:paused' -> pause
  (end if phase 'over', main if !started); 'game:resumed' -> hide. RECOMMENCER / REJOUER -> game.restart() + lock (else reload).
- 'match:end' -> banner VICTOIRE/DÉFAITE, exitPointerLock after 3.4 s -> end screen (score, É/M, ratio, % tête, précision, score).
  Fallback: if phase 'over' while locked, unlock after 3.6 s. pointerlockerror -> "cliquez à nouveau" note.
- Settings (localStorage `nova.hud` {quality, sens}): quality BASSE/HAUTE -> world.setQuality?.('low'|'high');
  sensitivity 0.4..6 -> input.sensitivity = v*0.001; volume -> audio.setVolume; mute buttons -> audio.toggleMute.
  Reflects 'audio:muted'/'audio:volume'; in-game toast "Son coupé/activé" + red speaker badge. Key M handled by audio module.
## In-game
- Crosshair gap = 4 + tan(spread)*(innerHeight/2)/tan(fov/2) + kick (+5 per weapon:fire, decays 60 px/s); hidden when dead/reloading.
- Hitmarker (WAAPI): white; kill red & bigger; headshot gold; HS kill + skull. Kill: "ÉLIMINÉ/TIR À LA TÊTE nom", "+100"/"+150 TÊTE",
  round streak DOUBLE/TRIPLE/QUADRUPLE/AS.
- 4 damage arcs from player:damaged.fromPos, re-oriented every frame with player yaw, fade 1.8 s; red hit flash; vignette < 60 HP, pulse < 30.
- Top: side names, score, win pips (roundsToWin), alive icons per team, clock (red < 10 s), planted -> bomb timer (1 decimal < 10 s).
- Killfeed 5 s (max 6, own kills highlighted, bomb icon for explosion), toasts, banner queue (round:start/end, sides:swap, bomb:planted,
  match:end), freeze countdown, death screen (killer + remaining HP), Tab scoreboard (actor.stats else own tally), use bar (game.useProgress/useLabel/useAction),
  bomb pill (player.hasBomb), ammo pips + low/empty prompts + reload ring.
- Ally name tags: DOM labels projected from actor.position + height + 0.32 m (camera.project), allies alive only, cyan,
  gold ◆ if carrying the bomb, LOS check 5 Hz (dimmed/dashed when behind walls), scale by distance, fade 60–80 m.
- Scoreboard (Tab + end screen « TABLEAU DES SCORES » button / Tab held / Échap closes): both teams side by side, cols É A M TÊTE OBJ MVP SCORE.
  HS tracked in HUD; assists come from `actor:assist` (core/combat.js; assist = damaged enemy, not killer). Match MVP = top score, gold row.
- Killcam (killcam.js + bullets.js): seen through the killer's eyes, see killcam.md. The FPS rig fpview.js is shared with the spectator view.
- Spectator FPS view (specview.js): while dead, V or right click toggles core shoulder cam <-> teammate's eyes (choice in localStorage
  'nv-spec-view'). Live: bot yaw/aimPitch/height, ADS/scope when it has a visible target or shot < 0.45 s ago, gun lowered while reloadT >= 0,
  recoil + flash on its 'bot:fire'; its body is hidden, its name tag skipped. Card: name, HP bar, weapon, mag/size, bomb. Runs before updateTags.
## Notes for others
- round:end reason string is shown as-is (uppercased). Hit points shown are cosmetic (+150 HS), real score comes from game stats.
- Bots' names only from actor.name.

## Capture du drapeau
- Réglages CTF sur l'accueil (captures, durée, pénalité par mort, vies ; 0 = AUTO), camp PORT / CITADELLE (menu.md).
- En jeu : grand chiffre = captures de la manche, losanges = manches (BO3) ; bandeau .nv-flags (état des deux drapeaux +
  vies restantes par équipe) ; écran de mort avec compte à rebours de réapparition ou « éliminé pour la manche » ;
  minimap : socles, drapeaux, porteurs (ennemis compris) ; tableau : vies, ⚑ porteur, OBJ = captures + drapeaux rendus.
- Killcam interrompue par 'player:respawn'.

## Ops de nuit
- Réglage « Ambiance » JOUR / OPS DE NUIT (`nova.hud` → `night`), appliqué en direct (`world.setNight`).
  Pastille « LAMPE F » au-dessus des munitions (allumée/éteinte), touche F dans les commandes.

## Réglages et manette
- Accueil, pause, fin de partie, pages Classes / Réglages : voir menu.md. Tout est gardé dans `nova.hud`.
- Menus à la manette et au clavier : `hud/padnav.js` (focus spatial `.nv-pf`, A / B / LB-RB / Menu), lit `ctx.gamepad.nav`.
- Touches : `core/keybinds.js` réécrit la touche physique en code canonique avant tous les modules ; `keys:changed` rafraîchit les libellés.
  Le clic molette est une touche comme les autres (`MouseMiddle`, demandé par Romain le 29 déc. 2026 pour le couteau). Test : `menutest.cjs wheel`.
  Onglet RÉTICULE (couleur, longueur, épaisseur, point, écartement). Réglages dans `nova.hud`, touches dans `nova.keys`.
