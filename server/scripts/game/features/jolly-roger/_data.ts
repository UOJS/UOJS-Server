/**
 * Jolly Roger's numbers (Endless Journey, Publish 107, 3 December 2019, with
 * Publish 108's renouncing of 24 March 2020): the eight shrines and what each
 * is to the battles, the masters' armies and specialties, the quest's places
 * on Trammel, Felucca and Ilshenar, and its words. The system is
 * index.ts; the decoration it raises is in _decoration.ts.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;
export const ILSHENAR = 2;

export type Rect = readonly [x: number, y: number, width: number, height: number];
export type Point = readonly [x: number, y: number, z: number];

export const inRect = ([rx, ry, rw, rh]: Rect, x: number, y: number): boolean =>
  x >= rx && y >= ry && x < rx + rw && y < ry + rh;

// ---- the shrines -----------------------------------------------------------------------------

export interface ShrineDef {
  readonly key: string;
  /** The virtue by name, as the Tabard of ~1_VIRTUE~ is named. */
  readonly virtue: string;
  /** Its fragments' colour, and its tabard's. */
  readonly hue: number;
  /** The title it gives, shown on a character's tooltip: "The Valiant" (1159320 on). */
  readonly title: number;
  /** Its virtue as an adjective, for "*Thou are truly ~2_VIRTUE~...*": Valiant (1159331 on). */
  readonly adjective: number;
  /** Where a fragment is laid to sink: the shrine's floor (the same on Felucca and Trammel). */
  readonly floor: Rect;
  /** Where its battles' masters come, each in another of these. */
  readonly zones: readonly Rect[];
  /** Its representation in the Well of Souls, about Hawkwind (Ilshenar). */
  readonly well: Rect;
}

/** The eight shrines of Britannia, on Felucca and Trammel alike. */
export const SHRINES: readonly ShrineDef[] = [
  {
    key: 'honesty',
    virtue: 'Honesty',
    hue: 1916,
    title: 1159326,
    adjective: 1159337,
    floor: [4208, 561, 6, 6],
    zones: [
      [4211, 554, 11, 5],
      [4210, 580, 11, 6],
      [4223, 567, 7, 10],
    ],
    well: [2255, 1541, 4, 4],
  },
  {
    key: 'compassion',
    virtue: 'Compassion',
    hue: 1912,
    title: 1159327,
    adjective: 1159338,
    floor: [1856, 873, 4, 4],
    zones: [
      [1845, 855, 25, 9],
      [1839, 865, 6, 20],
      [1848, 889, 23, 5],
      [1870, 867, 6, 19],
    ],
    well: [2248, 1557, 4, 4],
  },
  {
    key: 'valor',
    virtue: 'Valor',
    hue: 1920,
    title: 1159320,
    adjective: 1159331,
    floor: [2488, 3928, 6, 6],
    zones: [
      [2483, 3921, 19, 5],
      [2498, 3927, 4, 14],
      [2483, 3927, 4, 14],
      [2483, 3942, 19, 5],
    ],
    well: [2276, 1547, 4, 4],
  },
  {
    key: 'justice',
    virtue: 'Justice',
    hue: 1914,
    title: 1159323,
    adjective: 1159334,
    floor: [1297, 629, 8, 8],
    zones: [
      [1287, 627, 6, 13],
      [1287, 617, 23, 7],
      [1310, 625, 9, 18],
      [1289, 643, 19, 7],
    ],
    well: [2269, 1541, 4, 4],
  },
  {
    key: 'sacrifice',
    virtue: 'Sacrifice',
    hue: 1922,
    title: 1159322,
    adjective: 1159333,
    floor: [3352, 286, 6, 7],
    zones: [
      [3334, 280, 10, 20],
      [3334, 303, 43, 10],
      [3367, 279, 10, 20],
      [3334, 266, 43, 10],
    ],
    well: [2276, 1557, 4, 4],
  },
  {
    key: 'honor',
    virtue: 'Honor',
    hue: 1918,
    title: 1159325,
    adjective: 1159336,
    floor: [1723, 3526, 5, 3],
    zones: [
      [1722, 3512, 13, 6],
      [1708, 3523, 6, 10],
      [1715, 3534, 11, 6],
    ],
    well: [2248, 1547, 4, 4],
  },
  {
    key: 'spirituality',
    virtue: 'Spirituality',
    hue: 2500,
    title: 1159321,
    adjective: 1159332,
    floor: [1600, 2489, 2, 2],
    zones: [
      [1586, 2477, 23, 6],
      [1577, 2477, 8, 26],
      [1586, 2497, 23, 6],
      [1611, 2477, 6, 26],
    ],
    well: [2262, 1561, 4, 4],
  },
  {
    key: 'humility',
    virtue: 'Humility',
    hue: 1910,
    title: 1159324,
    adjective: 1159335,
    floor: [4270, 3694, 7, 6],
    zones: [
      [4268, 3687, 7, 4],
      [4259, 3698, 5, 10],
      [4268, 3707, 7, 3],
    ],
    well: [2262, 1539, 4, 4],
  },
];
export const shrineOf = (key: string | undefined): ShrineDef | undefined =>
  SHRINES.find((one) => one.key === key);
export const shrineByHue = (hue: number): ShrineDef | undefined =>
  SHRINES.find((one) => one.hue === hue);
export const shrineByFloor = (x: number, y: number): ShrineDef | undefined =>
  SHRINES.find((one) => inRect(one.floor, x, y));

/** The Chaos Shrine, where virtue is renounced: on Felucca and Trammel, and Ilshenar's. */
export const CHAOS_SHRINES: readonly { readonly map: number; readonly rect: Rect }[] = [
  { map: FELUCCA, rect: [1456, 840, 4, 7] },
  { map: TRAMMEL, rect: [1456, 840, 4, 7] },
  { map: ILSHENAR, rect: [1736, 224, 24, 24] },
];

// ---- the battles -------------------------------------------------------------------------------

/** Fragments laid at a shrine that lure an army out: "8 per shrine". */
export const FRAGMENTS_PER_BATTLE = 8;
/** Seconds a fragment laid takes to sink, and an army to come after the last. */
export const SINK_SECONDS = 5;
export const ARMY_COMES_SECONDS = 5;
/** Masters to a battle, each in another of its shrine's zones, and the henchmen of each. */
export const MASTERS = 3;
export const HENCHMEN = 10;
/** How far from where it came a henchman keeps, and how far a master may be drawn before it goes back. */
export const HENCHMAN_RANGE = [5, 10] as const;
export const MASTER_LEASH = 20;
/** How near a master's fall one must be to be credited with it. */
export const CREDIT_RANGE = 20;
/** "Top contributors are guaranteed 1 to 3 minor artifacts per Captain" (Publish 107). */
export const ARTIFACTS_PER_MASTER = [1, 3] as const;
/** The Fellowship minor artifacts: "~1_ITEM~ bearing the Fellowship Insignia", in their "new hue", of a reforged budget. */
export const FELLOWSHIP = { cliloc: 1159317, hue: 2751, budget: [600, 800] } as const;
/** "If you best eight of these armies at a single shrine": the tabard; three at each, the cloak. */
export const TABARD_ARMIES = 8;
export const CLOAK_ARMIES = 3;
/** The chance a Forgotten Treasures chest holds a mysterious fragment while Jolly Roger runs. */
export const CHEST_FRAGMENT_CHANCE = 0.1;

export interface ArmyKind {
  readonly key: string;
  /** "Master of Dragons" (1154196 on), on a master's tooltip. */
  readonly cliloc: number;
  readonly henchmen: readonly string[];
}
/** The armies, each a master's henchmen: the client's ten "Master of" words in their order. */
export const ARMIES: readonly ArmyKind[] = [
  ['dragons', ['dragon', 'drake', 'giantserpent', 'reptalon', 'hydra']],
  ['undead', ['mummy', 'lich', 'zombie', 'shade', 'skeletalknight', 'spectre']],
  [
    'elementals',
    ['enragedearthelemental', 'waterelemental', 'fireelemental', 'airelemental', 'bloodelemental'],
  ],
  ['daemons', ['daemon', 'succubus', 'imp', 'chaosdaemon', 'bonedemon']],
  ['orcs', ['orcchopper', 'orcbomber', 'orcishmage', 'orcishlord']],
  ['wildlings', ['raginggrizzlybear', 'greatermongbat', 'direwolf', 'giantrat', 'troglodyte']],
  ['frost', ['iceelemental', 'snowelemental', 'icefiend', 'frosttroll', 'iceserpent']],
  ['arachnids', ['dreadspider', 'giantblackwidow', 'scorpion', 'terathanwarrior', 'wolfspider']],
  ['fey', ['mldryad', 'cusidhe', 'wisp', 'satyr', 'centaur']],
  ['nature', ['swamptentacle', 'plaguebeast', 'bogling', 'feraltreefellow']],
].map(([key, henchmen], i) => ({
  key: key as string,
  cliloc: 1154196 + i,
  henchmen: henchmen as string[],
}));

/** A master's specialty: what it is called after its name, and how it fights. */
export interface Specialty {
  readonly key: string;
  readonly title: string;
  /** Plain melee, another fighter's ways (a samurai, a ninja, an archer), or a caster's. */
  readonly mind: 'melee' | 'fighter' | 'caster';
  readonly skills: readonly string[];
}
export const SPECIALTIES: readonly Specialty[] = [
  {
    key: 'swordsman',
    title: 'Swordsman',
    mind: 'fighter',
    skills: ['Swordsmanship', 'Parrying', 'Bushido'],
  },
  { key: 'fencer', title: 'Fencer', mind: 'fighter', skills: ['Fencing', 'Parrying', 'Ninjitsu'] },
  { key: 'macer', title: 'Macer', mind: 'melee', skills: ['Mace Fighting', 'Parrying'] },
  {
    key: 'archer',
    title: 'Archer',
    mind: 'fighter',
    skills: ['Archery', 'Resisting Spells', 'Swordsmanship'],
  },
  {
    key: 'wizard',
    title: 'Wizard',
    mind: 'caster',
    skills: ['Magery', 'Evaluating Intelligence', 'Meditation', 'Resisting Spells'],
  },
  {
    key: 'sampire',
    title: 'Sampire',
    mind: 'fighter',
    skills: ['Chivalry', 'Bushido', 'Necromancy', 'Spirit Speak', 'Swordsmanship', 'Parrying'],
  },
  {
    key: 'necromancer',
    title: 'Necromancer',
    mind: 'caster',
    skills: ['Necromancy', 'Spirit Speak', 'Resisting Spells', 'Magery', 'Evaluating Intelligence'],
  },
  {
    key: 'assassin',
    title: 'Assassin',
    mind: 'fighter',
    skills: ['Hiding', 'Stealth', 'Poisoning', 'Swordsmanship', 'Fencing', 'Ninjitsu'],
  },
  { key: 'bard', title: 'Bard', mind: 'melee', skills: ['Musicianship', 'Peacemaking'] },
  {
    key: 'rogue',
    title: 'Rogue',
    mind: 'fighter',
    skills: ['Archery', 'Resisting Spells', 'Swordsmanship', 'Poisoning', 'Hiding', 'Stealth'],
  },
  {
    key: 'mystic',
    title: 'Mystic',
    mind: 'caster',
    skills: [
      'Mysticism',
      'Focus',
      'Meditation',
      'Resisting Spells',
      'Magery',
      'Evaluating Intelligence',
    ],
  },
];
export const specialtyOf = (key: unknown): Specialty | undefined =>
  SPECIALTIES.find((one) => one.key === key);

/** A master's numbers. */
export const MASTER = {
  hits: [20000, 25000],
  skills: [105, 130],
  resists: [20, 30],
  damage: { melee: [22, 30], fighter: [20, 28], caster: [10, 20] },
  fame: 48000,
  karma: -48000,
} as const;
/** The specialties' ways: how often and how hard. */
export const SPECIALS = {
  /** A macer's pull, a wizard's nuke or a dismount: one time in three as it thinks, then not for 30 to 60 seconds. */
  chance: 0.3,
  every: [30, 60] as const,
  /** A macer pulls a player within twelve tiles to its side. */
  pullRange: 12,
  /** A wizard's nuke: within eight tiles, 100 to 150 fire and cold, landing after 1.75 seconds, throwing them back up to twelve tiles and holding them three seconds. */
  nuke: { range: 8, harm: [100, 150] as const, delay: 1.75, hold: 3, thrown: 12 },
  /** Its dismount: 15 to 25 physical, and no riding for ten seconds. */
  dismount: { harm: [15, 25] as const, dazed: 10 },
  /** A rogue or an assassin hides, one time in ten as it thinks. */
  hide: 0.1,
} as const;

// ---- the quest's places ---------------------------------------------------------------------------

/** Admiral Jack's shipwreck north of Moonglow (Trammel and Felucca): the wreck about it, the broken ship, his book and his corpse. */
export const WRECK_AT: Point = [4269, 560, -14];
export const WRECK_SHIP: { readonly multi: number; readonly at: Point } = {
  multi: 33,
  at: [4268, 568, 0],
};
export const WRECK_BOOK: Point = [4266, 572, 0];
export const JACK_CORPSE: Point = [4267, 574, 0];

/** Iver's Rounding west of Skara Brae (Trammel and Felucca): the decoration, Shamino, the way into the Well of Souls, and where the ghosts walk. */
export const IVERS_AT: Point = [449, 2083, -5];
export const SHAMINO_AT: Point = [450, 2082, 34];
export const WHIRLPOOL: Point = [450, 2083, 34];
export const GHOSTS_AT: Point = [468, 2091, 7];
export const GHOST_RANGE = 15;
/** The ghosts' words, one to each of the five: 1159350, 1159351, 1159352, 1159348, 1159349. */
export const GHOST_WORDS = [1159350, 1159351, 1159352, 1159348, 1159349] as const;
/** The game's hours they walk, from midnight to four: "tis no small feat to assemble such a crowd at midnight". */
export const GHOST_HOURS = [0, 4] as const;

/** Castle British on Trammel and Felucca: Sherry the Mouse, her eight lutes on their stands, and her strongbox. */
export const SHERRY_AT: Point = [1347, 1644, 72];
export const STRONGBOX_AT: Point = [1347, 1642, 80];
export const STRONGBOX_TABLE: Point = [1347, 1642, 72];
export const LUTES: readonly Point[] = [
  [1350, 1646, 80],
  [1350, 1650, 80],
  [1350, 1655, 80],
  [1350, 1659, 80],
  [1355, 1646, 80],
  [1355, 1650, 80],
  [1355, 1655, 80],
  [1355, 1659, 80],
];
/** The scale Iolo had them practise, each note with its sound: "C4 D E F G A B C5". */
export const NOTES: readonly { readonly note: string; readonly sound: number }[] = [
  { note: 'C4', sound: 0x404 },
  { note: 'D', sound: 0x409 },
  { note: 'E', sound: 0x40e },
  { note: 'F', sound: 0x410 },
  { note: 'G', sound: 0x414 },
  { note: 'A', sound: 0x3fd },
  { note: 'B', sound: 0x401 },
  { note: 'C5', sound: 0x405 },
];

/** Castle Sallé Dacil in Ilshenar: the castle, the secret door in and its way back out, and its doors. */
export const CASTLE_AT: Point = [994, 1140, 43];
/** The carpet and the hall's decoration by day and by night stand three tiles south and east of it, five up. */
export const CASTLE_HALL: Point = [997, 1143, 48];
export const SECRET_DOOR: Point = [1316, 231, -26];
export const CASTLE_DOOR: Point = [982, 1126, 65];
/**
 * The castle's dark wood doors, shut: each a dark wood door's look by its
 * facing (0x6A5 west and clockwise, then east anticlockwise, west
 * anticlockwise, east clockwise, south clockwise, north anticlockwise, south
 * anticlockwise and north clockwise, two apart), and where it stands.
 */
export const CASTLE_DOORS: readonly (readonly [
  graphic: number,
  x: number,
  y: number,
  z: number,
])[] = [
  [0x6a9, 981, 1131, 65],
  [0x6b1, 990, 1134, 48],
  [0x6b3, 990, 1133, 48],
  [0x6a5, 998, 1131, 48],
  [0x6a9, 1012, 1131, 48],
  [0x6a7, 1004, 1136, 48],
  [0x6a5, 1003, 1136, 48],
  [0x6a9, 1003, 1141, 48],
  [0x6ab, 1004, 1141, 48],
  [0x6b1, 990, 1154, 48],
  [0x6b3, 990, 1153, 48],
  [0x6af, 995, 1153, 48],
  [0x6ad, 995, 1154, 48],
  [0x6b1, 1001, 1154, 48],
  [0x6b3, 1001, 1153, 48],
  [0x6af, 1006, 1154, 48],
  [0x6ad, 1006, 1155, 48],
];
/** The hours of the night the hall is dressed for it, from nine in the evening to midnight. */
export const NIGHT_HOURS = [21, 24] as const;
/** The sandalwood box in the hall, the Forgotten King's gift, where Stones is played at noon: "ready to go at noon on the nose". */
export const SANDALWOOD_BOX: Point = [997, 1146, 48];
export const NOON = 12;
/** How near the box the lute must be played. */
export const BOX_REACH = 3;
/** A medallion that bears the Forgotten King's blessing. */
export const BLESSED_MEDALLION_HUE = 1151;

/** The Well of Souls in Ilshenar: where no one marks a rune or opens a gate, and what stands in it. */
export const WELL_OF_SOULS: Rect = [2246, 1537, 36, 40];
/** Where the Well's ways from Iver's Rounding and the castle set one down. */
export const WELL_ARRIVAL: Point = [2263, 1572, -28];
export const WELL_EXIT: Point = [2264, 1574, -28];
export const WELL_EXIT_TO: Point = [1528, 1341, -3];
export const ANKH_AT: Point = [2263, 1549, -28];
export const TIME_GATE_AT: Point = [2263, 1553, -28];
export const TIME_LORD_AT: Point = [2263, 1554, -28];
export const HAWKWIND_AT: Point = [2267, 1563, -28];
/** What Hawkwind says to those who come near, a line each ten seconds. */
export const HAWKWIND_SAYS: readonly string[] = [
  'The Codex of Ultimate Wisdom has given me the information I need.',
  'I will carefully move the magic of the spell to Stonegate and finish the ritual there.',
  'Touch the Time Gate before you leave this place.',
  'Your spirit will strengthen the spell we cast together.',
  'Some of the Essence of a Nascent Time Gate will go with you.',
  'It will be part of you, and thus part of the magic of this shard.',
  'If enough do this on every shard, I will be able to mend the connection.',
  'Then the Time Gate will be stable enough for passage!',
  'We will speak again when this is all over. Thank you, Legend of Britannia!',
];
export const HAWKWIND_SAYS_SECONDS = 10;
/** The colour his words are said in. */
export const HAWKWIND_HUE = 946;
export const HAWKWIND_HEARS = 10;
