// Tips of the loading screen (core/loadscreen.js), by mode, by map, then for every game. {KeyE} = the key of that action, as the
// player set it; phones and tablets skip the tips with a key. Only facts that no setting of the menu can change: a wrong tip is
// worse than none. `not`: modes in which it is false or useless.
const MODES = {
  sd: [
    'Vous attaquez ? La bombe est au sol devant vous au départ. Passez dessus pour la prendre.',
    'Poser la bombe prend 3 secondes, la désamorcer 6. Faites-vous couvrir.',
    'Bombe posée : gardez vos distances. L’explosion tue à moins de 12 mètres.',
    'Une seule vie par manche. Écoutez avant d’entrer : les pas trahissent leur position.',
    'Appuyez sur {KeyH} pour lâcher la bombe et la laisser à un allié mieux placé.',
  ],
  tdm: [
    'Chaque élimination rapporte 100 points, à la tête ou non.',
    'Vous réapparaissez loin des ennemis, et près d’un coéquipier quand c’est possible.',
    'En revenant, vous êtes protégé 2 secondes. La protection tombe dès que vous tirez.',
  ],
  dom: [
    'Chaque zone tenue rapporte 1 point par seconde. Les éliminations ne rapportent rien à l’équipe.',
    'Tenir deux zones sur trois suffit pour gagner. Inutile de courir après la dernière.',
    'La prise va plus vite à plusieurs, jusqu’à trois soldats dans la zone.',
    'Un seul ennemi dans la zone bloque la prise. Trouvez-le d’abord.',
    'Se tenir à l’étage ou sur un toit au-dessus d’une zone ne compte pas.',
  ],
  ctf: [
    'Votre propre drapeau doit être à la base pour que la capture compte.',
    'Le porteur avance moins vite et tout le monde le voit sur la carte. Escortez-le.',
    'Votre drapeau est au sol ? Touchez-le pour le renvoyer aussitôt à la base.',
    'Chaque mort allonge l’attente de votre équipe. Une capture la remet à zéro.',
  ],
  esc: [
    'Approchez à moins de 12 mètres de l’antenne. De plus loin, vos balles ne l’abîment pas.',
    'Grenades et Claymores font trois fois plus de dégâts à une antenne. Gardez-les pour elle.',
    'Votre antenne est tombée ? Vous pouvez encore gagner tant que l’un de vous est en vie.',
    'Les antennes sont protégées pendant les 45 premières secondes. Profitez-en pour vous placer.',
    'Les séries d’éliminations n’abîment jamais les antennes. Il faut y aller soi-même.',
  ],
  ffa: [
    'Vous réapparaissez loin des autres joueurs et hors de leur vue.',
    'Deux ennemis se battent ? Attendez la fin du duel, le vainqueur sera blessé.',
    'En revenant, vous êtes protégé 2 secondes. La protection tombe dès que vous tirez.',
  ],
  gun: [
    'Tout le monde suit la même liste d’armes. Les pistolets arrivent à la fin.',
    'Un coup de couteau fait reculer votre victime d’une arme, mais ne vous en donne pas.',
    'Mourir sous les balles ne vous fait rien perdre. Prenez des risques.',
    'Vos munitions sont illimitées. Rechargez à couvert après chaque élimination.',
  ],
  inf: [
    'Survivants : restez groupés, et surveillez chacun un côté.',
    'Survivants : chaque élimination vous rend des munitions.',
    'Infectés : un seul coup de couteau suffit. Approchez hors de vue.',
    'Infectés : le couteau lancé reste planté. Repassez dessus pour le reprendre.',
    'Infectés : posez votre balise près des survivants, vous reviendrez à cet endroit.',
    'Le dernier survivant apparaît sur la carte des infectés. Ne restez pas sur place.',
  ],
  zombie: [
    'Les zombies courent plus vite que vous. Tenez une position au lieu de fuir.',
    'Arrêtez-vous : vos alliés se placent autour de vous, face à la horde.',
    'À l’étage ou sur un toit, les zombies arrivent par l’escalier. Gardez-le en joue.',
    'À la fin de chaque vague, vos alliés tombés reviennent et tout le monde est soigné.',
  ],
};
const MAPS = {
  port: [
    'Plusieurs maisons se visitent jusqu’au toit. Leurs fenêtres donnent sur les places.',
    'Dans la Vieille-Ville, les planches et les portes en bois cèdent sous les balles.',
    'Les jarres et les caisses le long des murs se brisent. Ne comptez pas dessus pour vous abriter.',
    'La Corniche domine le Chantier naval. Levez les yeux avant d’y entrer.',
  ],
  ruines: [
    'La tour de l’horloge se voit de presque partout. Servez-vous-en pour vous repérer.',
    'Presque tous les combats ont lieu à moins de 20 mètres. Une mitraillette y est à l’aise.',
    'Les fenêtres des Galeries donnent sur la rue. Levez les yeux avant de passer.',
  ],
  ville: [
    'Trois passerelles franchissent la voie rapide, et on peut aussi passer dessous.',
    'Les balles traversent les garde-corps en verre. Ils ne vous protègent pas.',
    'Voitures, fourgons et bus vous couvrent pour avancer dans les avenues.',
  ],
  archipel: [
    'On ne traverse pas l’eau. Pour changer d’île, prenez les pontons et les bancs de sable.',
    'Une grenade tombée dans l’eau coule sur place. Visez le sable.',
    'Les feuillages n’arrêtent ni les balles ni les regards. Cachez-vous derrière un mur.',
    'Le phare marque le centre exact de l’archipel. Servez-vous-en pour vous repérer.',
  ],
};
const BOTH = { // a mode on one map
  'esc archipel': ['Un colis tombe régulièrement au centre. Restez 2 secondes dessus pour l’ouvrir.', 'Le contenu d’un colis se garde après la mort. Il vaut le détour.'],
};
const ALL = [
  ['Visez la tête : les dégâts y sont bien plus élevés.'],
  ['Vos balles traversent les adversaires. Au fusil de précision, attendez qu’ils s’alignent.', 'gun inf'],
  ['À couvert quelques secondes, votre santé remonte toute seule.'],
  ['On ne peut ni tirer ni viser en plein sprint. Ralentissez avant l’angle de la rue.'],
  ['Marchez sur un soldat mort pour reprendre des munitions.', 'gun inf zombie'],
  ['L’arme d’un adversaire mort vous plaît ? Visez-la au sol et appuyez sur {KeyE}.', 'gun zombie'],
  ['Avec un silencieux, vos tirs ne vous montrent pas sur la carte ennemie.', 'gun inf zombie'],
  ['Le couteau élimine en un coup, sans ranger votre arme.', 'gun inf zombie'],
  ['Une flash va exploser ? Tournez-lui le dos, vous serez à peine aveuglé.', 'zombie'],
  ['Posez une Claymore dans votre dos avant de tenir un angle.', 'gun inf zombie'],
  ['Les bots ne voient pas à travers un fumigène. Vous non plus.', 'inf zombie'],
  ['Maintenez {KeyZ} pour marcher sans bruit.', 'zombie'],
];

const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
// Tips for this game in the order they are shown: the mode, the map and the general ones in turn. keys: false = no keyboard
export function tipsFor(mode, map, keys = true) {
  const ok = t => keys || !t.includes('{');
  const lists = [[...(BOTH[`${mode} ${map}`] || []), ...(MODES[mode] || [])], MAPS[map] || [], ALL.filter(([, not = '']) => !not.split(' ').includes(mode)).map(([t]) => t)].map(l => shuffle(l.filter(ok)));
  const out = []; for (let i = 0; lists.some(l => i < l.length); i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}
