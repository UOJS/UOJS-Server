/**
 * The tongues of the creatures that speak one of their own (game/creatures/tongues.ts): the
 * colour their words are said in, the sound they make as they speak, the syllables their words are
 * made of, and, for those that answer what is said to them, the words they listen for and the words
 * they answer with. These are the game's own lists.
 */

export interface Tongue {
  /** The colour of everything said in it. */
  readonly hue: number;
  /** The sound made with each line of it. */
  readonly sound: number;
  /** What its words are made of, one picked at a time; a syllable listed twice is twice as likely. */
  readonly syllables: readonly string[];
  /** The words of a player's speech it takes notice of; none for a tongue that never answers. */
  readonly keywords?: readonly string[];
  /** The words it may answer with, beside those it heard. */
  readonly responses?: readonly string[];
  /** Whether it cries out when hurt and when it dies, as well as when a player comes near. */
  readonly speaksInFight: boolean;
}

/** What orcs, ratmen and lizardmen all listen for. */
// prettier-ignore
const KEYWORDS = [
  'meat', 'gold', 'kill', 'killing', 'slay',
  'sword', 'axe', 'spell', 'magic', 'spells',
  'swords', 'axes', 'mace', 'maces', 'monster',
  'monsters', 'food', 'run', 'escape', 'away',
  'help', 'dead', 'die', 'dying', 'lose',
  'losing', 'life', 'lives', 'death', 'ghost',
  'ghosts', 'british', 'blackthorn', 'guild',
  'guilds', 'dragon', 'dragons', 'game', 'games',
  'ultima', 'silly', 'stupid', 'dumb', 'idiot',
  'idiots', 'cheesy', 'cheezy', 'crazy', 'dork',
  'jerk', 'fool', 'foolish', 'ugly', 'insult', 'scum',
] as const;

/** And what they answer with. */
// prettier-ignore
const RESPONSES = [
  'meat', 'kill', 'pound', 'crush', 'yum yum',
  'crunch', 'destroy', 'murder', 'eat', 'munch',
  'massacre', 'food', 'monster', 'evil', 'run',
  'die', 'lose', 'dumb', 'idiot', 'fool', 'crazy',
  'dinner', 'lunch', 'breakfast', 'fight', 'battle',
  'doomed', 'rip apart', 'tear apart', 'smash',
  'edible?', 'shred', 'disembowel', 'ugly', 'smelly',
  'stupid', 'hideous', 'smell', 'tasty', 'invader',
  'attack', 'raid', 'plunder', 'pillage', 'treasure',
  'loser', 'lose', 'scum',
] as const;

// prettier-ignore
export const RATMAN: Tongue = {
  hue: 149,
  sound: 438,
  speaksInFight: true,
  keywords: KEYWORDS,
  responses: RESPONSES,
  syllables: [
    'skrit',
    'ch', 'ch',
    'it', 'ti', 'it', 'ti',
    'ak', 'ek', 'ik', 'ok', 'uk', 'yk',
    'ka', 'ke', 'ki', 'ko', 'ku', 'ky',
    'at', 'et', 'it', 'ot', 'ut', 'yt',
    'cha', 'che', 'chi', 'cho', 'chu', 'chy',
    'ach', 'ech', 'ich', 'och', 'uch', 'ych',
    'att', 'ett', 'itt', 'ott', 'utt', 'ytt',
    'tat', 'tet', 'tit', 'tot', 'tut', 'tyt',
    'tta', 'tte', 'tti', 'tto', 'ttu', 'tty',
    'tak', 'tek', 'tik', 'tok', 'tuk', 'tyk',
    'ack', 'eck', 'ick', 'ock', 'uck', 'yck',
    'cka', 'cke', 'cki', 'cko', 'cku', 'cky',
    'rak', 'rek', 'rik', 'rok', 'ruk', 'ryk',
    'tcha', 'tche', 'tchi', 'tcho', 'tchu', 'tchy',
    'rach', 'rech', 'rich', 'roch', 'ruch', 'rych',
    'rrap', 'rrep', 'rrip', 'rrop', 'rrup', 'rryp',
    'ccka', 'ccke', 'ccki', 'ccko', 'ccku', 'ccky',
  ],
};

// prettier-ignore
export const ORC: Tongue = {
  hue: 34,
  sound: 432,
  speaksInFight: true,
  keywords: KEYWORDS,
  responses: RESPONSES,
  syllables: [
    'bu', 'du', 'fu', 'ju', 'gu',
    'ulg', 'gug', 'gub', 'gur', 'oog',
    'gub', 'log', 'ru', 'stu', 'glu',
    'ug', 'ud', 'og', 'log', 'ro', 'flu',
    'bo', 'duf', 'fun', 'nog', 'dun', 'bog',
    'dug', 'gh', 'ghu', 'gho', 'nug', 'ig',
    'igh', 'ihg', 'luh', 'duh', 'bug', 'dug',
    'dru', 'urd', 'gurt', 'grut', 'grunt',
    'snarf', 'urgle', 'igg', 'glu', 'glug',
    'foo', 'bar', 'baz', 'ghat', 'ab', 'ad',
    'gugh', 'guk', 'ag', 'alm', 'thu', 'log',
    'bilge', 'augh', 'gha', 'gig', 'goth',
    'zug', 'pig', 'auh', 'gan', 'azh', 'bag',
    'hig', 'oth', 'dagh', 'gulg', 'ugh', 'ba',
    'bid', 'gug', 'bug', 'rug', 'hat', 'brui',
    'gagh', 'buad', 'buil', 'buim', 'bum',
    'hug', 'hug', 'buo', 'ma', 'buor', 'ghed',
    'buu', 'ca', 'guk', 'clog', 'thurg', 'car',
    'cro', 'thu', 'da', 'cuk', 'gil', 'cur', 'dak',
    'dar', 'deak', 'der', 'dil', 'dit', 'at', 'ag',
    'dor', 'gar', 'dre', 'tk', 'dri', 'gka', 'rim',
    'eag', 'egg', 'ha', 'rod', 'eg', 'lat', 'eichel',
    'ek', 'ep', 'ka', 'it', 'ut', 'ewk', 'ba', 'dagh',
    'faugh', 'foz', 'fog', 'fid', 'fruk', 'gag', 'fub',
    'fud', 'fur', 'bog', 'fup', 'hagh', 'gaa', 'kt',
    'rekk', 'lub', 'lug', 'tug', 'gna', 'urg', 'l',
    'gno', 'gnu', 'gol', 'gom', 'kug', 'ukk', 'jak',
    'jek', 'rukk', 'jja', 'akt', 'nuk', 'hok', 'hrol',
    'olm', 'natz', 'i', 'i', 'o', 'u', 'ikk', 'ign',
    'juk', 'kh', 'kgh', 'ka', 'hig', 'ke', 'ki', 'klap',
    'klu', 'knod', 'kod', 'knu', 'thnu', 'krug', 'nug',
    'nar', 'nag', 'neg', 'neh', 'oag', 'ob', 'ogh', 'oh',
    'om', 'dud', 'oo', 'pa', 'hrak', 'qo', 'quad', 'quil',
    'ghig', 'rur', 'sag', 'sah', 'sg',
  ],
};

// prettier-ignore
export const LIZARDMAN: Tongue = {
  hue: 58,
  sound: 418,
  speaksInFight: true,
  keywords: KEYWORDS,
  responses: RESPONSES,
  syllables: [
    'ss', 'sth', 'iss', 'is', 'ith', 'kth',
    'sith', 'this', 'its', 'sit', 'tis', 'tsi',
    'ssi', 'sil', 'lis', 'sis', 'lil', 'thil',
    'lith', 'sthi', 'lish', 'shi', 'shash', 'sal',
    'miss', 'ra', 'tha', 'thes', 'ses', 'sas', 'las',
    'les', 'sath', 'sia', 'ais', 'isa', 'asi', 'asth',
    'stha', 'sthi', 'isth', 'asa', 'ath', 'tha', 'als',
    'sla', 'thth', 'ci', 'ce', 'cy', 'yss', 'ys', 'yth',
    'syth', 'thys', 'yts', 'syt', 'tys', 'tsy', 'ssy',
    'syl', 'lys', 'sys', 'lyl', 'thyl', 'lyth', 'sthy',
    'lysh', 'shy', 'myss', 'ysa', 'sthy', 'ysth',
  ],
};

/** A wisp only chatters as a player comes near: it neither answers nor cries out. */
// prettier-ignore
export const WISP: Tongue = {
  hue: 89,
  sound: 466,
  speaksInFight: false,
  syllables: [
    'b', 'c', 'd', 'f', 'g', 'h', 'i',
    'j', 'k', 'l', 'm', 'n', 'p', 'r',
    's', 't', 'v', 'w', 'x', 'z', 'c',
    'c', 'x', 'x', 'x', 'x', 'x', 'y',
    'y', 'y', 'y', 't', 't', 'k', 'k',
    'l', 'l', 'm', 'm', 'm', 'm', 'z',
  ],
};

/**
 * Which kinds speak which tongue, by the kind's key. A kind the game makes from another (Chiikkaha
 * a ratman mage, the crystal wisp a wisp, the orc engineer an orc, the orcish lord an orc brute calls
 * up) speaks as that one does. The pirates' orcish crew of High Seas speak as orcs.
 */
export const TONGUES: Readonly<Record<string, Tongue>> = {
  ratman: RATMAN,
  ratmanarcher: RATMAN,
  ratmanmage: RATMAN,
  chiikkaha: RATMAN,
  rakktavirenowned: RATMAN,
  tikitavirenowned: RATMAN,
  vitavirenowned: RATMAN,
  orc: ORC,
  orcbomber: ORC,
  orccaptain: ORC,
  orcchopper: ORC,
  orcscout: ORC,
  orcengineer: ORC,
  orcishlord: ORC,
  spawnedorcishlord: ORC,
  orcishmage: ORC,
  orcishcrewmage: ORC,
  orcishcrewbomber: ORC,
  orcishcrewarcher: ORC,
  lizardman: LIZARDMAN,
  lizardmandefender: LIZARDMAN,
  lizardmansquatter: LIZARDMAN,
  wisp: WISP,
  darkwisp: WISP,
  crystalwisp: WISP,
};

/** What a creature cries as it is hurt, by a little (under five) and by more. */
export const HURT_LITTLE = [
  'Ouch!',
  'Me not hurt bad!',
  'Thou fight bad.',
  'Thy blows soft!',
  'You bad with weapon!',
];
export const HURT_MUCH = [
  'Ouch! Me hurt!',
  'No, kill me not!',
  'Me hurt!',
  'Away with thee!',
  'Oof! That hurt!',
  'Aaah! That hurt...',
  'Good blow!',
];
/** And as it dies. */
export const DYING = [
  'Revenge!',
  'NOOooo!',
  'I... I...',
  'Me no die!',
  'Me die!',
  'Must... not die...',
  'Oooh, me hurt...',
  'Me dying?',
];
