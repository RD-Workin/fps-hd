// Pseudonyms of the bots, French and English, by how well they play. Made up for the game after the habits of real gamertags (menacing words, puns,
// food, animals, « xX », capitals, a year or a number at the end); none is copied from a known player. 16 characters at most, like the player's.
const words = s => s.trim().split(/\s+/);
export const PSEUDONYMS = {
  easy: words(`
    PouletPanique JeViseLeSol MamieGaming OuEstLaBombe Tonton_Lag PasLaTete ChaussetteSale OupsGrenade Tartiflette JeRechargeEncore ManetteCassee JaiPasVu
    PerduSurLaCarte Raclette Papy_Clic TropDeSensi Coquillette KebabSansOignon LaggyLuke Croissant2Guerre PatateDouce BiscotteMolle Jean_Bonbon CtrlAltDefaite
    AlloMamanBobo CestPasMoi LeStagiaire Camembert_Fou MonChatJoue DebutantFier SurLeCanape FromageRape Moustik MaSourisBugge PetitPoney RageQuitteur
    NoobMaster NotAHacker OopsMyBad SorryTeam LagIsReal BadAim PotatoAim SpawnedHere MyFirstGame AFK_Andy MomSaidNo CouchPotato PanicReload WrongButton
    TacoTuesday SnackBreak WhereAmI OneMoreGame SleepyPanda LostAgain ToasterPC CaptainOops ButterFingers NapTime DadGamer PizzaRoll HelpMePlz NoScopeNoHope
    CasualCarl Mr_Pickles WaffleKing SirMissALot KeyboardCat FreeKill4U`),
  normal: words(`
    Renard_Gris Kev_Assaut LeBreton Ragondin Nono_Tactique Capitaine_Flan Baroudeur Grizzly Milou_FPS Bourrasque Le_Plombier Ricochet Commando_Chou Sirocco
    Loup_Solitaire Tireur_Du_Nord Pastis_Sniper LeMarseillais Ch_ti_Sniper Tornade Max_La_Menace Le_Ptit_Lu Dragon_Bleu Faucon_Noir SoldatRyad Titi_Gaming
    Alex_FPS Lolo_Le_Fou LaTeam_Rocket Tonton_Sniper DarkVador_FR Chasseur_Alpin Legion_FR LucasPro Mathis_YT Le_Gaulois Gros_Minet Toto_Killer
    ShadowWolf DarkKnight NightRider IronFist StormBreaker BlueFalcon RedDragon LoneWolf SilentStrike FrostByte GhostRider SteelHawk ThunderCat DesertFox
    WildCard Maverick BlackJack RocketMan Viper Phoenix SilverBullet NightOwl IronBear RogueOne Outlaw Bulldog Wolverine Blaze Chaos_Theory TopGun
    SwiftFox MadMax Hunter Warrior Grim_Fox DarkAngel CrazyMonkey Bandit Titan ColdSteel`),
  veteran: words(`
    xX_Faucheuse_Xx ZeroPitie UneBalleUnMort Le_Dernier_Vu SansRetour Foudre_Noire Fossoyeur Oeil_De_Lynx Hors_De_Portee NuitBlanche Le_Chirurgien
    Dix_Sur_Dix Requiem Obsidienne Phantom_FR TropTard Glacial xX_SniperFR_Xx Ombre_Noire Le_Boucher Mort_Subite Ange_Dechu SansPitie Bourreau La_Faucheuse
    L_Executeur TirInstinctif Exterminateur Tueur_Discret Spectre_FR Headshot_FR LeMaudit Dernier_Souffle Croque_Mort
    xX_Reaper_Xx xX_Shadow_Xx xXSniperXx xX_Demon_Xx DeathDealer OneShotKill NoMercy SilentKiller HeadHunter KiLLSwiTcH GhostSniper GrimReaper DeadEye
    Nightmare Sh4dow R3aper N1ghtmare Ph4ntom Assassin Executioner BloodMoon LastBreath ColdBlooded Hitman4Hire KillStreak TriggerHappy QuickScope
    NoScopeKing Wraith Havoc Carnage Venom SoulTaker Vengeance Insomnia Untouchable AimGod DarkReaper Apex_Hunter Z3ro Fatality Omen Ruthless Oblivion`),
};

const MAX = 16, NUMBERS = ['007', '13', '33', '42', '59', '62', '75', '77', '99', '666', '974', '1337', '2000'];
/** one name for that level of play, not in used(name); about one out of three gets a number, like in real life */
export function pseudonym(skill, used, rnd = Math.random) {
  const list = PSEUDONYMS[skill], pick = a => a[rnd() * a.length | 0];
  const tail = () => { const k = rnd(), year = 1985 + (rnd() * 27 | 0); return k < 0.4 ? pick(NUMBERS) : k < 0.6 ? String(year) : k < 0.8 ? String(year).slice(2) : String(rnd() * 900 + 100 | 0); };
  for (let i = 0; ; i++) {
    const base = pick(list), free = !/\d$|Xx$/.test(base), full = free && (i > 40 || rnd() < 0.33) ? `${base}${rnd() < 0.4 ? '_' : ''}${tail()}` : base;
    if (full.length <= MAX && !full.endsWith('88') && !used(full)) return full;
  }
}
