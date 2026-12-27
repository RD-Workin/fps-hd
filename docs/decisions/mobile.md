# Décisions — Jeu sur téléphone et tablette (src/touch/)

Demande de Romain (déc. 2026) : un mode jouable sur mobile, boutons placés comme dans les grands FPS mobiles, « la carte etc. à gauche comme actuellement ».
## Principes
- Même jeu, même adresse : l'écran tactile est reconnu tout seul (`core/device.js` : `PHONE`, `TOUCH`).
- Sur téléphone, la page fait **1100 px de large** et le navigateur la réduit (`<meta viewport>` réglé dans index.html) : menus et affichage se
  disposent comme sur un petit portable, 1100 x 440 à 510. 1 px vaut environ 0,77 px d'iPhone : viser 48 px au moins pour une zone à toucher.
- À gauche : carte, séries, stick, santé. À droite : tir, visée, saut, accroupi, recharge, couteau, grenades. En bas au milieu : armes, munitions.
## Fonctionnement
- `touch/index.js` pilote `ctx.input` comme la manette : `input.touchLocked` (pas de pointer lock), `input.stick` (analogique : `forward`, `right`…
  valent de 0 à 1), `mouseDX/DY` pour la vue, touches synthétiques pour les boutons. **Un module ne doit lire que `ctx.input`**, jamais la souris.
- Stick poussé au-delà du cercle vers l'avant : sprint ; peu incliné : marche silencieuse. Viser et s'accroupir basculent.
- Un doigt sur Tirer, Viser ou une grenade continue de tourner la vue. Grenade : maintenir pour voir la trajectoire, lâcher pour lancer.
- Panneaux du jeu qui répondent au doigt (`PANELS`) : séries, grenades, armes, carte (zoom), score (maintenir : tableau), lampe, bombe (lâcher).
- Bouton Classes, à côté de Pause : ouvre les classes sans arrêter la partie.
- Bouton main : seulement quand il y a quelque chose à poser, désamorcer ou ramasser. Mort : suivant, vue, accélérer.
- Sensibilité : le réglage de la souris ; aide à la visée : celle de la manette (`core/aimassist.js`, commune).
- `body.nv-touch` : appareil tactile ; `body.nv-touching` : partie en cours au doigt. Tout le style est dans `touch.css`.
- Menu : disposé par `hud/menu.css` (`max-height: 560px`).
- Disposition (`touch/layout.js`, Réglages > Tactile) : le joueur déplace, agrandit et estompe chaque commande ; gardé dans `nova.touch`. **Nouveau bouton : l'ajouter à `ITEMS`** et à la règle `body.nv-tedit #nv-touch :is(…)` de `touch.css`, sinon il n'est pas réglable.
- Taille de l'image : celle de `#app`, vérifiée à chaque image (`fit()` dans `main.js`), jamais `innerWidth` au moment d'un `resize`. Au retour dans l'appli, l'iPhone peut annoncer la taille de l'autre orientation : la vue 3D restait agrandie et coupée.
## Performances (PHONE)
- Premier lancement : qualité basse, 5 contre 5. Résolution 1,25, baissée seule jusqu'à 0,75 si une image dépasse 24 ms.
- Textures réduites à 512 px avant l'envoi au GPU (`world/gpuMemory.js`) : un onglet trop gourmand est fermé sans prévenir sur iPhone.
## Plein écran
- iPhone : pas de plein écran depuis une page, d'où `manifest.webmanifest` et « Sur l'écran d'accueil ». `requestFullscreen` n'est pas
  utilisé sur Android non plus : Chrome abandonne alors les 1100 px de large.
## Tests et limites
- `scripts/touch/touchtest.cjs play|menu|streaks|layout|back` : iPhone simulé (Chromium), plusieurs doigts. Pas encore mesuré sur un vrai téléphone : i/s, mémoire, Safari.

## Mémoire du chargement (iPhone fermé par Safari vers 80 %)

- Mesuré sur un iPhone simulé (Chromium, `scripts/touch/memtest.cjs`) : la page montait à 1,9 Go et WebGL à 446 Mo. Après : 0,9 Go et 205 Mo sur Port-Cassis. Ruine et Centre-ville restent vers 1,1 Go. Aucun chiffre d'un vrai iPhone.
- Le build fabrique des copies légères des modèles et textures (`scripts/build/phone.mjs`, dossiers `dist/phone` et `dist/lite`). Rien à faire pour un nouveau modèle, et rien de plus dans le dépôt. `src/core/device.js` choisit la copie ; `src/core/assets.js` doit rester importé avant les modules qui chargent un fichier dès leur lecture.
- Sur téléphone : camouflages préparés à la demande, sons à demi-fréquence, son 3D simple au lieu de HRTF, textures générées deux fois plus petites, moitié moins de débris.
- Si la page est tuée pendant qu'elle est à l'écran, le chargement suivant prend `lite`, deux fois plus petit (`nova.lite` dans localStorage, ou `?lite`).
