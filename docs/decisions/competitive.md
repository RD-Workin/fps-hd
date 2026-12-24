# Décisions — mode Compétitif (économie + boutique)

Statut : FAIT (build vert). Fichiers : src/game/comp.js, src/hud/shop.js, src/weapon/arsenal.js, src/weapon/models/*.
- Mode 'comp' = la Recherche & Destruction (bombe, rôles, mi-temps) avec un mode interne `sd.cmode` (comme zombies).
  `game.mode` renvoie 'comp'. Réglages : FREEZE 12 s, désamorçage 10 s (5 s avec kit), format au menu 4 / 7 / 13 manches
  gagnantes (changement de camp après format−1 manches). Pas de choix d'arme en freeze : on part avec le pistolet de son camp.
- Barème économique (constantes ECONOMY dans arsenal.js) : départ 800 $, plafond 16 000 $. Victoire par élimination ou au temps
  3 250 $, par explosion ou désamorçage 3 500 $. Défaite : 1 400 $ + 500 $ par défaite d'affilée (4 au plus), le compteur baisse
  de 1 à chaque victoire. Pose ou désamorçage +300 $ pour le joueur, +800 $ à toute l'attaque si elle perd après une pose.
  Les attaquants encore vivants à la fin du temps ne touchent rien. Tir allié mortel −300 $. Mi-temps : retour à 800 $.
- Prime par élimination, selon l'arme : pistolets 300, PM 600, fusil à pompe 900, fusils et mitrailleuse 300,
  SR-3 300, SR-8 100, autre (grenade, explosion) 300.
- Achat : pendant le freeze et 20 s de manche, à moins de 14 m de son point d'apparition. Touche B ou chiffres (colonne puis
  article). Le kit (armes, gilet, casque, grenades, kit de désamorçage) est conservé si on survit, perdu à la mort.
- Armes (noms et modèles originaux, rôles équivalents aux références du genre) :
  P9 Vesna (ATK, 200 $), G45 Garde (DEF, 200 $), M50 Magnum 700 $ · Frelon 1 050 $, Vega .45 1 200 $ · Brisant (pompe)
  1 050 $, Enclume (mitrailleuse) 5 200 $ · C-2 2 000 $, KR-7 2 700 $ (ATK), NV-4 3 100 $ (DEF) · SR-3 Éclair 1 700 $,
  SR-8 4 750 $. Gilet 650 $, gilet + casque 1 000 $ (350 $ le casque seul), kit 400 $ (DEF), flash 200 $ (×2), fumigène 300 $.
- Armure (core/combat.js) : `pen` de l'arme = part qui traverse ; le gilet absorbe la moitié du reste. Jambes jamais protégées,
  tête protégée seulement avec casque. Les explosions ignorent l'armure.
- Bots : teamBuy par camp (pistolet en manche 1, éco si l'équipe n'a pas de quoi s'équiper, force après deux défaites, sinon
  achat complet), un seul sniper par équipe, kit pour un défenseur sur deux, grenades avec le reste. Stats de tir dérivées de
  l'arme (botWeaponStats dans bots/bot.js).
- Armes en 3e personne (src/soldiers/weapons3p.js) : les mêmes modèles procéduraux que la vue FPS, sans les mains ni le
  patch de profondeur, à l'échelle 0,88, fusionnés par matériau (version proche < 10 m) et en un seul maillage à couleurs de
  sommets au-delà et pour les passes ombre / AO. Le NV-4 suit la même règle. HDSoldier.setWeapon(id) ;
  pistolet tenu à deux mains bras tendus, main gauche sous le garde-main de chaque arme.
- Vue spectateur FPS (hud/fpview.js) : modèle FPS de l'arme de l'allié suivi (killcam : killcam.md), lunette pour SR-3 / SR-8,
  fiche arme (silhouette, nom, type, caractéristiques ; icônes partagées dans hud/weaponicons.js), son de l'arme.
- Boutique : pas de flou d'arrière-plan ni de transition (clignotait sur le canvas 3D), textes réécrits seulement s'ils
  changent, curseur déplacé directement par les événements souris (gain 2,2) et testé sur des rectangles mesurés à l'ouverture.
- Armes au sol (game/drops.js ; hors Compétitif : weapon.md, « Weapons on the ground ») : X lance l'arme en main (refusé si c'est la seule), les morts lâchent leur
  principale (sinon le pistolet, le corps ne la tient plus), passer dessus la prend si l'emplacement est vide, E échange
  l'arme visée (cône ~30°, 2,6 m ; pas quand « Maintenir E » pose ou désamorce). Les munitions suivent l'arme
  (weapon.take). Bots : prennent en passant (1,6 m, hors combat) une arme si l'emplacement est vide ou si elle vaut
  400 $ de plus. Effacées à chaque début de manche, 24 au plus. Bombe (R&D et Compétitif) : H la pose 1,5 m devant soi
  (pas à travers un mur), son lanceur ne la reprend pas pendant 1,5 s.
- Avance rapide (hud/fastforward.js, tous les modes en équipe) : joueur mort, X maintenu = 4 pas de simulation par
  image (main.js) jusqu'à la fin de la manche, pastille « AVANCE RAPIDE ×4 ». Manette : L3.
- Limites connues : pas de revente ; pas de grenade incendiaire ; la foule
  instanciée (grandes batailles, > 60 m) garde le fusil.
- Scripts : scripts/weapons/botshot.cjs (bots alignés avec chaque arme), killcamshot.cjs (killcam pas à pas),
  dropstest.cjs (armes et bombe au sol, avance rapide).
- Outils de dev : scripts/weapons/comptest.cjs (captures hanche / visée de chaque arme dans une vraie partie, serveur vite
  sur :5199).
