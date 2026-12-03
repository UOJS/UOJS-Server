import type { EraKey } from '@uojs/server/scripting';

/**
 * Slayers, from Age of Shadows on: each group's super slayer, which slays every creature of the
 * group, and its lesser slayers, which slay a few of them. A creature is named by its kind, as this
 * server keys creatures (squashed to letters). The Fey group is here for completeness, but loot
 * never draws from it. Before Age of Shadows the abyss group was as the game had it then (`before`):
 * Exorcism slew fewer, and Daemon Dismissal and Balron Damnation were lesser slayers of it, both
 * Exorcism from Age of Shadows on. Time of Legends' four (the Dinosaur, Myrmidex, Eodon and Eodon Tribe
 * slayers) come after it, of that era only; loot never draws from them either.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the scripts
 * beside it.
 */

export interface Slayer {
  /** Its name, as staff say it: 'orc slaying'. */
  readonly name: string;
  /** The client's words for it, by number, for a tooltip. */
  readonly title: number;
  readonly kinds: readonly string[];
}

export interface SlayerGroup {
  readonly group: string;
  /** The groups opposed to this one: the creatures their super slayers slay hit twice as hard at someone carrying a slayer of this group. */
  readonly opposition: readonly string[];
  /** How much harder, in percent, the creatures of the opposed groups hit its bearer: a hundred (twice as hard) if not said. */
  readonly opposedBonus?: number;
  /** The expansion that brought it, where it came after Age of Shadows. */
  readonly since?: EraKey;
  /** The creatures whose loot, before Age of Shadows, may hold a weapon with one of this group's slayers and no other magic. */
  readonly foundOn?: readonly string[];
  readonly super: Slayer;
  readonly entries: readonly Slayer[];
  /**
   * How the group was before Age of Shadows, where it differed: the creatures its super slayer slew
   * then, and lesser slayers of those days alone, which from Age of Shadows on are its super slayer.
   */
  readonly before?: { readonly superKinds: readonly string[]; readonly entries: readonly Slayer[] };
}

export const SLAYER_GROUPS: readonly SlayerGroup[] = [
  {
    group: 'humanoid',
    foundOn: ['boneknight', 'lich', 'lichlord'],
    opposition: ['undead'],
    super: {
      name: 'repond',
      title: 1060472,
      kinds: [
        'clanca',
        'clanct',
        'clanrs',
        'clanrc',
        'clanss',
        'clansh',
        'barracoon',
        'mastertheophilus',
        'lurg',
        'arcticogrelord',
        'cyclops',
        'ettin',
        'evilmage',
        'evilmagelord',
        'frosttroll',
        'meercaptain',
        'meereternal',
        'meermage',
        'meerwarrior',
        'ogre',
        'ogrelord',
        'orc',
        'orcbomber',
        'orcbrute',
        'orccaptain',
        'orcchopper',
        'orcscout',
        'orcishlord',
        'orcishmage',
        'ratman',
        'ratmanarcher',
        'ratmanmage',
        'savagerider',
        'savageshaman',
        'savage',
        'titan',
        'troglodyte',
        'troll',
        'mougguur',
        'chiikkaha',
        'minotaur',
        'minotaurgeneral',
        'medusa',
        'rakktavirenowned',
        'tikitavirenowned',
        'vitavirenowned',
        'enslavedgoblinscout',
        'enslavedgoblinkeeper',
        'enslavedgreengoblin',
        'enslavedgreengoblinalchemist',
        'enslavedgoblinmage',
        'enslavedgraygoblin',
        'greengoblinscout',
        'greengoblinalchemist',
        'greengoblin',
        'graygoblinmage',
        'graygoblinkeeper',
        'graygoblin',
        'greengoblinalchemistrenowned',
        'graygoblinmagerenowned',
        'corgulthesoulbinder',
        'piratecrew',
        'lizardmanwitchdoctor',
        'orcfootsoldier',
        'ratmanassassin',
        'ogrebonecrusher',
        'titanrockhunter',
      ],
    },
    entries: [
      {
        name: 'ogre trashing',
        title: 1060468,
        kinds: ['ogre', 'ogrelord', 'arcticogrelord', 'ogrebonecrusher'],
      },
      {
        name: 'orc slaying',
        title: 1060470,
        kinds: [
          'orc',
          'orcbomber',
          'orcbrute',
          'orccaptain',
          'orcchopper',
          'orcscout',
          'orcishlord',
          'orcishmage',
          'orcfootsoldier',
        ],
      },
      { name: 'troll slaughter', title: 1060480, kinds: ['troll', 'frosttroll'] },
    ],
  },
  {
    group: 'undead',
    opposition: ['humanoid'],
    super: {
      name: 'silver',
      title: 1060479,
      kinds: [
        'ancientlich',
        'ancientlichrenowned',
        'bogle',
        'boneknight',
        'bonemagi',
        'darkguardian',
        'darknightcreeper',
        'fleshgolem',
        'ghoul',
        'gorefiend',
        'hellsteed',
        'ladyofthesnow',
        'lich',
        'lichlord',
        'mummy',
        'pestilentbandage',
        'revenant',
        'revenantlion',
        'rottingcorpse',
        'shade',
        'shadowknight',
        'skeletalknight',
        'skeletalmage',
        'skeletalmount',
        'skeleton',
        'spectre',
        'wraith',
        'zombie',
        'unfrozenmummy',
        'reddeath',
        'sirpatrick',
        'ladyjennifyr',
        'mastermikael',
        'masterjonath',
        'ladymarai',
        'primevallich',
        'niporailem',
        'dreamwraith',
        'effeteundeadgargoyle',
        'undeadgargoyle',
        'undeadguardian',
        'putridundeadgargoyle',
        'putridundeadguardian',
        'juonar',
        'spellbinder',
        'angeredspirit',
        'boneswordslinger',
        'covetousrevenant',
        'diseasedlich',
        'vilecadaver',
        'grizzledmare',
        'skeletalcat',
      ],
    },
    entries: [],
  },
  {
    group: 'elemental',
    foundOn: ['balron', 'daemon', 'putrefier', 'firedaemonrenowned'],
    opposition: ['abyss'],
    super: {
      name: 'elemental ban',
      title: 1060464,
      kinds: [
        'lavaelemental',
        'toxicelemental',
        'acidelemental',
        'acidelementalrenowned',
        'fireelementalrenowned',
        'agapiteelemental',
        'airelemental',
        'summonedairelemental',
        'bloodelemental',
        'bronzeelemental',
        'copperelemental',
        'crystalelemental',
        'dullcopperelemental',
        'earthelemental',
        'summonedearthelemental',
        'efreet',
        'fireelemental',
        'summonedfireelemental',
        'goldenelemental',
        'iceelemental',
        'kazekemono',
        'poisonelemental',
        'raiju',
        'sandvortex',
        'shadowironelemental',
        'snowelemental',
        'valoriteelemental',
        'veriteelemental',
        'waterelemental',
        'summonedwaterelemental',
        'flurry',
        'mistral',
        'tempest',
        'unboundenergyvortex',
        'chaosvortex',
        'windelemental',
        'flameelemental',
        'quartzelemental',
        'voidmanifestation',
        'demonknight',
        'covetousearthelemental',
        'venomelemental',
        'searingelemental',
        'vortexelemental',
        'covetouswaterelemental',
      ],
    },
    entries: [
      { name: 'blood drinking', title: 1060459, kinds: ['bloodelemental', 'demonknight'] },
      {
        name: 'earth shatter',
        title: 1060463,
        kinds: [
          'agapiteelemental',
          'bronzeelemental',
          'copperelemental',
          'dullcopperelemental',
          'earthelemental',
          'summonedearthelemental',
          'goldenelemental',
          'shadowironelemental',
          'valoriteelemental',
          'veriteelemental',
          'quartzelemental',
          'demonknight',
          'covetousearthelemental',
        ],
      },
      {
        name: 'elemental health',
        title: 1060471,
        kinds: ['poisonelemental', 'demonknight', 'venomelemental'],
      },
      {
        name: 'flame dousing',
        title: 1060465,
        kinds: [
          'fireelemental',
          'fireelementalrenowned',
          'summonedfireelemental',
          'flameelemental',
          'demonknight',
          'searingelemental',
        ],
      },
      {
        name: 'summer wind',
        title: 1060476,
        kinds: ['snowelemental', 'iceelemental', 'demonknight'],
      },
      {
        name: 'vacuum',
        title: 1060457,
        kinds: [
          'airelemental',
          'summonedairelemental',
          'flurry',
          'mistral',
          'tempest',
          'unboundenergyvortex',
          'chaosvortex',
          'windelemental',
          'demonknight',
          'vortexelemental',
        ],
      },
      {
        name: 'water dissipation',
        title: 1060481,
        kinds: [
          'waterelemental',
          'summonedwaterelemental',
          'demonknight',
          'covetouswaterelemental',
        ],
      },
    ],
  },
  {
    group: 'abyss',
    foundOn: ['bloodelemental'],
    opposition: ['elemental', 'fey'],
    super: {
      name: 'exorcism',
      title: 1060461,
      kinds: [
        'devourerrenowned',
        'firedaemonrenowned',
        'abysmalhorror',
        'abyssalinfernal',
        'arcanedaemon',
        'balron',
        'bonedemon',
        'chaosdaemon',
        'daemon',
        'summoneddaemon',
        'demonknight',
        'devourer',
        'enslavedgargoyle',
        'fandancer',
        'firegargoyle',
        'gargoyle',
        'gargoyledestroyer',
        'gargoyleenforcer',
        'gibberling',
        'hordeminion',
        'firedaemon',
        'icefiend',
        'imp',
        'impaler',
        'moloch',
        'oni',
        'ravager',
        'semidar',
        'stonegargoyle',
        'succubus',
        'patchworkskeleton',
        'tsukiwolf',
        'szavetra',
        'crystaldaemon',
        'slasherofveils',
        'gargoyleshade',
        'putrefier',
        'chiefparoxysmus',
        'anzuanord',
        'ballem',
        'betballem',
        'skeletallich',
        'usagralemballem',
        'effeteputridgargoyle',
        'effeteundeadgargoyle',
        'pitfiend',
        'archdaemon',
        'abyssalabomination',
        'virtuebane',
        'lesseroni',
        'lifestealer',
      ],
    },
    // Before Age of Shadows Exorcism slew fewer, and Daemon Dismissal and Balron Damnation stood beside Gargoyle's Foe; Age of Shadows made both Exorcism.
    before: {
      superKinds: [
        'abysmalhorror',
        'balron',
        'bonedemon',
        'chaosdaemon',
        'daemon',
        'summoneddaemon',
        'demonknight',
        'devourer',
        'gargoyle',
        'firegargoyle',
        'gibberling',
        'hordeminion',
        'icefiend',
        'imp',
        'impaler',
        'ravager',
        'stonegargoyle',
        'arcanedaemon',
        'enslavedgargoyle',
        'gargoyledestroyer',
        'gargoyleenforcer',
        'moloch',
      ],
      entries: [
        {
          name: 'daemon dismissal',
          title: 1060461,
          kinds: [
            'semidar',
            'abyssalinfernal',
            'abysmalhorror',
            'balron',
            'bonedemon',
            'chaosdaemon',
            'daemon',
            'summoneddaemon',
            'demonknight',
            'devourer',
            'gibberling',
            'hordeminion',
            'icefiend',
            'imp',
            'impaler',
            'ravager',
            'arcanedaemon',
            'moloch',
          ],
        },
        { name: 'balron damnation', title: 1060461, kinds: ['balron'] },
      ],
    },
    entries: [
      {
        name: 'gargoyles foe',
        title: 1060466,
        kinds: [
          'enslavedgargoyle',
          'firegargoyle',
          'gargoyle',
          'gargoyledestroyer',
          'gargoyleenforcer',
          'stonegargoyle',
          'gargoyleshade',
          'effeteputridgargoyle',
          'effeteundeadgargoyle',
          'daemonmongbat',
          'covetousdoppleganger',
          'covetousfiredaemon',
          'gargoyleassassin',
          'lesseroni',
        ],
      },
    ],
  },
  {
    group: 'arachnid',
    foundOn: ['ancientwyrm', 'greaterdragon', 'dragon', 'ophidianmatriarch', 'shadowwyrm'],
    opposition: ['reptilian'],
    super: {
      name: 'arachnid doom',
      title: 1060458,
      kinds: [
        'dreadspider',
        'frostspider',
        'giantblackwidow',
        'giantspider',
        'mephitis',
        'scorpion',
        'terathanavenger',
        'terathandrone',
        'terathanmatriarch',
        'terathanwarrior',
        'miasma',
        'speckledscorpion',
        'ladylissith',
        'ladysabrix',
        'virulent',
        'silk',
        'malefic',
        'navrey',
        'sentinelspider',
        'wolfspider',
        'trapdoorspider',
        'anlorzen',
        'anlorlem',
      ],
    },
    entries: [
      { name: 'scorpions bane', title: 1060474, kinds: ['scorpion', 'miasma', 'speckledscorpion'] },
      {
        name: 'spiders death',
        title: 1060477,
        kinds: [
          'dreadspider',
          'frostspider',
          'giantblackwidow',
          'giantspider',
          'mephitis',
          'ladylissith',
          'ladysabrix',
          'virulent',
          'silk',
          'malefic',
          'navrey',
          'sentinelspider',
          'wolfspider',
          'trapdoorspider',
          'anlorzen',
        ],
      },
      {
        name: 'terathan',
        title: 1060478,
        kinds: [
          'terathanavenger',
          'terathandrone',
          'terathanmatriarch',
          'terathanwarrior',
          'anlorlem',
        ],
      },
    ],
  },
  {
    group: 'reptilian',
    foundOn: ['terathanavenger', 'terathanmatriarch'],
    opposition: ['arachnid'],
    super: {
      name: 'reptilian death',
      title: 1060473,
      kinds: [
        'rikktor',
        'serado',
        'skeletaldragonrenowned',
        'wyvernrenowned',
        'ancientwyrm',
        'deepseaserpent',
        'greaterdragon',
        'dragon',
        'drake',
        'gianticeworm',
        'iceserpent',
        'giantserpent',
        'hiryu',
        'icesnake',
        'jukalord',
        'jukamage',
        'jukawarrior',
        'lavaserpent',
        'lavasnake',
        'lesserhiryu',
        'lizardman',
        'ophidianarchmage',
        'ophidianknight',
        'ophidianmage',
        'ophidianmatriarch',
        'ophidianwarrior',
        'reptalon',
        'seaserpent',
        'serpentinedragon',
        'shadowwyrm',
        'silverserpent',
        'skeletaldragon',
        'snake',
        'swampdragon',
        'whitewyrm',
        'wyvern',
        'yamandon',
        'hydra',
        'crystalhydra',
        'crystalseaserpent',
        'rend',
        'thrasher',
        'abscess',
        'grim',
        'chickenlizard',
        'stygiandragon',
        'fairydragon',
        'skree',
        'slith',
        'stoneslith',
        'toxicslith',
        'raptor',
        'kepetch',
        'kepetchambusher',
        'frostdragon',
        'colddrake',
        'frostdrake',
        'coil',
        'skeletaldrake',
        'coralsnake',
      ],
    },
    entries: [
      {
        name: 'dragon slaying',
        title: 1060462,
        kinds: [
          'rikktor',
          'skeletaldragonrenowned',
          'wyvernrenowned',
          'ancientwyrm',
          'greaterdragon',
          'dragon',
          'drake',
          'hiryu',
          'lesserhiryu',
          'reptalon',
          'serpentinedragon',
          'shadowwyrm',
          'skeletaldragon',
          'swampdragon',
          'whitewyrm',
          'wyvern',
          'hydra',
          'crystalhydra',
          'rend',
          'abscess',
          'grim',
          'stygiandragon',
          'fairydragon',
          'skeletaldrake',
          'colddrake',
        ],
      },
      { name: 'lizardman slaughter', title: 1060467, kinds: ['lizardman'] },
      {
        name: 'ophidian',
        title: 1060469,
        kinds: [
          'ophidianarchmage',
          'ophidianknight',
          'ophidianmage',
          'ophidianmatriarch',
          'ophidianwarrior',
        ],
      },
      {
        name: 'snakes bane',
        title: 1060475,
        kinds: [
          'crystalseaserpent',
          'coil',
          'coralsnake',
          'deepseaserpent',
          'gianticeworm',
          'giantserpent',
          'iceserpent',
          'icesnake',
          'lavaserpent',
          'lavasnake',
          'seaserpent',
          'serado',
          'silverserpent',
          'snake',
          'yamandon',
        ],
      },
    ],
  },
  {
    group: 'fey',
    opposition: ['abyss'],
    super: {
      name: 'fey',
      title: 1070855,
      kinds: [
        'centaur',
        'cusidhe',
        'etherealwarrior',
        'kirin',
        'lordoaks',
        'pixie',
        'pixierenowned',
        'silvani',
        'treefellow',
        'unicorn',
        'wisp',
        'mldryad',
        'satyr',
        'changeling',
        'insanedryad',
        'corporealbrume',
        'crystallatticeseeker',
        'ladymelisande',
        'dreadhorn',
        'travesty',
        'shimmeringeffusion',
        'guile',
        'irk',
        'darkwisp',
        'feraltreefellow',
      ],
    },
    entries: [],
  },
  // Time of Legends' (Publish 90, 8 October 2015): the Valley of Eodon's. "Fixed an issue where
  // Dinosaur and Myrmidex slayers were giving triple damage instead of double damage": super
  // slayers both, each of a group of its own. No loot draws them: the Dinosaur slayer is Aloron's
  // Armor's and the Myrmidex Darden's (_item-sets.ts).
  {
    group: 'dinosaur',
    opposition: [],
    since: 'tol',
    super: {
      name: 'dinosaur',
      title: 1156240,
      kinds: [
        'allosaurus',
        'anchisaur',
        'archaeosaurus',
        'dimetrosaur',
        'gallusaurus',
        'najasaurus',
        'saurosaurus',
        'trex',
      ],
    },
    entries: [],
  },
  {
    group: 'myrmidex',
    opposition: [],
    since: 'tol',
    super: {
      name: 'myrmidex',
      title: 1156241,
      kinds: [
        'myrmidexlarvae',
        'myrmidexdrone',
        'myrmidexwarrior',
        'myrmidexqueen',
        'descicatedmyrmidexlarvae',
        'spectralmyrmidexwarrior',
      ],
    },
    entries: [],
  },
  {
    group: 'eodon',
    opposition: [],
    since: 'tol',
    super: {
      name: 'eodon',
      title: 1156126,
      kinds: [
        'allosaurus',
        'anchisaur',
        'archaeosaurus',
        'dimetrosaur',
        'gallusaurus',
        'najasaurus',
        'saurosaurus',
        'trex',
        'myrmidexlarvae',
        'myrmidexdrone',
        'myrmidexwarrior',
        'dragonturtle',
        'dragonturtlehatchling',
        'desertscorpion',
        'tribewarrior',
        'tribeshaman',
        'tribechieftan',
        'wildtiger',
        'wildwhitetiger',
        'wildblacktiger',
        'silverbackgorilla',
      ],
    },
    entries: [],
  },
  // "New super slayer category, Eodon Tribe gives double damage against Eodon tribal people,
  // causing 1.5x damage from other creatures found in the Valley of Eodon": its bearer is answered
  // half as hard again by the Valley's other creatures.
  {
    group: 'eodon tribe',
    opposition: ['eodon'],
    opposedBonus: 50,
    since: 'tol',
    super: {
      name: 'eodon tribe',
      title: 1156347,
      kinds: ['tribewarrior', 'tribeshaman', 'tribechieftan'],
    },
    entries: [],
  },
];

/** The slayers of every era before Time of Legends' (the groups that say no `since`): what the older artifacts draw from. */
export const CLASSIC_SLAYER_GROUPS: readonly SlayerGroup[] = SLAYER_GROUPS.filter(
  (group) => group.since === undefined,
);

/** Every slayer there is, by name, with its group. */
export type Found = { slayer: Slayer; group: SlayerGroup; superior: boolean };
/**
 * The slayer a weapon with no other magic may have in the loot of a creature of a kind, before Age of
 * Shadows: one of a group's, its super slayer or any of its lesser, where the creature is one that
 * group's are found on; silver for any other creature.
 */
export function lootSlayer(kind: string | undefined): string {
  const bare = (kind ?? '').replaceAll(' ', '');
  const group = CLASSIC_SLAYER_GROUPS.find((one) => one.foundOn?.includes(bare));
  if (!group) return 'silver';
  const names = [
    group.super.name,
    ...group.entries.map((entry) => entry.name),
    ...(group.before?.entries ?? []).map((entry) => entry.name),
  ];
  return names[Math.floor(Math.random() * names.length)] ?? 'silver';
}

export const SLAYERS: ReadonlyMap<string, Found> = new Map(
  SLAYER_GROUPS.flatMap((group): [string, Found][] => [
    [group.super.name, { slayer: group.super, group, superior: true }],
    ...[...group.entries, ...(group.before?.entries ?? [])].map((slayer): [string, Found] => [
      slayer.name,
      { slayer, group, superior: false },
    ]),
  ]),
);

/** The era's question, where a slayer's work changed with it: `engine.era.atLeast`. Without it, a slayer slays what it does from Age of Shadows on, its own of the days before alone as then. */
type AtLeast = (era: EraKey) => boolean;

/** A slayer by name as it is in the era: from Age of Shadows on, one of the days before it alone is its group's super slayer (Daemon Dismissal and Balron Damnation are Exorcism). */
export function slayerOfName(name: string | undefined, atLeast?: AtLeast): Found | undefined {
  const found = name ? SLAYERS.get(name) : undefined;
  if (!found || !atLeast?.('aos')) return found;
  return found.group.before?.entries.includes(found.slayer)
    ? SLAYERS.get(found.group.super.name)
    : found;
}

/** What a slayer slays in the era: before Age of Shadows a super slayer its own fewer, where they were fewer. */
function kindsOf(found: Found, atLeast?: AtLeast): readonly string[] {
  if (atLeast && !atLeast('aos') && found.superior && found.group.before)
    return found.group.before.superKinds;
  return found.slayer.kinds;
}

/** Whether a slayer, by name, slays a creature of a kind; in the era, given it. */
export const slays = (name: string | undefined, kind: string, atLeast?: AtLeast): boolean => {
  const found = slayerOfName(name, atLeast);
  return found ? kindsOf(found, atLeast).includes(kind) : false;
};

/**
 * Whether a creature of a kind hits twice as hard at someone carrying a
 * slayer: true when the slayer's group stands opposed to a group whose super
 * slayer slays the creature (a lich at someone with a repond weapon, say).
 */
export function opposes(name: string | undefined, kind: string, atLeast?: AtLeast): boolean {
  const found = slayerOfName(name, atLeast);
  if (!found) return false;
  // What the slayer slays itself is no enemy answering it (an Eodon tribesman at an Eodon Tribe slayer).
  if (kindsOf(found, atLeast).includes(kind)) return false;
  return found.group.opposition.some((other) => {
    const group = SLAYER_GROUPS.find((one) => one.group === other);
    const superior = group && SLAYERS.get(group.super.name);
    return superior ? kindsOf(superior, atLeast).includes(kind) : false;
  });
}

/** How much harder, in percent, an enemy that `opposes` a slayer hits its bearer: a hundred, or the Eodon Tribe's fifty. */
export const opposedBonus = (name: string | undefined): number =>
  (name ? SLAYERS.get(name)?.group.opposedBonus : undefined) ?? 100;

/**
 * How many times as hard a slayer strikes what it slays: a super slayer
 * twice, a lesser one three times. The Fey slayer, a group of one with no
 * lesser slayers under it, strikes three times as hard from Time of Legends
 * on, with weapons and with spells alike: today's game lists it with the
 * slayers that deal triple damage (uo.com's Slayer Property Items), where
 * the guides of the earlier years gave it double; Publish 92 made it a
 * property that can be imbued, with the fey wings.
 */
export const slayerMultiplier = (name: string, atLeast: (era: EraKey) => boolean): 2 | 3 =>
  slayerOfName(name, atLeast)?.superior && !(name === 'fey' && atLeast('tol')) ? 2 : 3;

/** Whether a slayer, by name, is of the world's era: Time of Legends' from it. */
export const slayerOfEra = (
  name: string | undefined,
  atLeast: (era: EraKey) => boolean,
): boolean => {
  const since = name ? SLAYERS.get(name)?.group.since : undefined;
  return since === undefined || atLeast(since);
};
