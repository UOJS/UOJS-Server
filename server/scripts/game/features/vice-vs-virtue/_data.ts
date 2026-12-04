import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * Vice vs Virtue's numbers and places (index.ts is the system): the eight
 * cities its battles are fought in, on Felucca, with where each battle's
 * sigil may lie, its three altars, its two priests and the city's Silver
 * Trader; the battle's points and silver; and what the Silver Traders give
 * for silver. Publish 86 (25 September 2014) gives the rules and the
 * rewards, not the numbers: these are the game's own as the server long
 * known for it keeps them, as noted where one is our own reading.
 */

/** Virtue's blue and Vice's red (the robes, dyes, steeds and priests). */
export const VIRTUE_HUE = 2124;
export const VICE_HUE = 2118;

/** The battle's facet: Felucca, the one map without consent's rules where faction battles were fought. */
export const FACET = 0;

export interface Spot3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface VvVCity {
  readonly key: string;
  /** Its town region's name, as the content folder's regions call it. */
  readonly name: string;
  /** The client's word for the city (1154721's ~1_CITY~). */
  readonly cliloc: number;
  /** Where a battle's sigil may lie hidden, one of them at random. */
  readonly sigils: readonly Spot3[];
  /** The city's three altars, lit in turn. */
  readonly altars: readonly Spot3[];
  /** Where the Priests of Vice and of Virtue stand: a box, x, y, width, height. */
  readonly priests: readonly [x: number, y: number, width: number, height: number];
  /** The Silver Trader, by the bank. */
  readonly trader: Spot3;
}

const p = (x: number, y: number, z: number): Spot3 => ({ x, y, z });

export const CITIES: readonly VvVCity[] = [
  {
    key: 'britain',
    name: 'Britain',
    cliloc: 1011028,
    sigils: [p(1453, 1554, 30), p(1462, 1650, 10), p(1514, 1640, 20), p(1490, 1740, 0)],
    altars: [p(1592, 1680, 10), p(1423, 1625, 20), p(1461, 1734, 0)],
    priests: [1441, 1695, 20, 20],
    trader: p(1450, 1694, 0),
  },
  {
    key: 'jhelom',
    name: 'Jhelom',
    cliloc: 1011343,
    sigils: [p(1323, 3672, 0), p(1450, 3712, 8), p(1448, 3781, 0)],
    altars: [p(1336, 3769, 0), p(1401, 3839, 0), p(1423, 3803, 0)],
    priests: [1311, 3758, 20, 20],
    trader: p(1329, 3772, 0),
  },
  {
    key: 'minoc',
    name: 'Minoc',
    cliloc: 1011031,
    sigils: [p(2507, 475, 15), p(2418, 497, 15), p(2467, 535, 15), p(2507, 593, 0)],
    altars: [p(2476, 417, 15), p(2491, 485, 15), p(2517, 561, 0)],
    priests: [2504, 542, 20, 20],
    trader: p(2501, 560, 0),
  },
  {
    key: 'moonglow',
    name: 'Moonglow',
    cliloc: 1011344,
    // A fourth spot is written (4419, 111), far north of the town and outside it: a slip for a
    // spot in it, which nothing says; it is left out.
    sigils: [p(4479, 1122, 0), p(4413, 1136, 6), p(4387, 1107, 0)],
    altars: [p(4436, 1089, 0), p(4421, 1157, 0), p(4471, 1142, 0)],
    priests: [4476, 1168, 8, 8],
    trader: p(4468, 1176, 0),
  },
  {
    key: 'ocllo',
    name: 'Ocllo',
    cliloc: 1076027,
    sigils: [p(3672, 2476, 6), p(3611, 2581, 0), p(3635, 2655, -2)],
    altars: [p(3660, 2484, 0), p(3650, 2540, 0), p(3652, 2646, 0)],
    priests: [3614, 2593, 10, 10],
    trader: p(3697, 2522, 0),
  },
  {
    key: 'skara brae',
    name: 'Skara Brae',
    cliloc: 1011347,
    sigils: [p(651, 2163, 6), p(624, 2142, 0), p(574, 2152, 0), p(640, 2247, -2)],
    altars: [p(635, 2142, 0), p(582, 2246, 0), p(575, 2199, 0)],
    priests: [572, 2158, 15, 15],
    trader: p(601, 2150, 0),
  },
  {
    key: 'trinsic',
    name: 'Trinsic',
    cliloc: 1011029,
    sigils: [p(1846, 2688, 0), p(1824, 2685, 0), p(1845, 2744, 0), p(1903, 2715, 20)],
    altars: [p(1976, 2701, 0), p(2047, 2853, 0), p(1832, 2814, 0)],
    priests: [1905, 2684, 12, 12],
    trader: p(1908, 2691, 0),
  },
  {
    key: 'yew',
    name: 'Yew',
    cliloc: 1011032,
    sigils: [p(453, 963, 0), p(334, 965, 0), p(613, 880, 0), p(640, 938, 6)],
    altars: [p(631, 883, 0), p(650, 976, 0), p(299, 1010, 0)],
    priests: [628, 857, 12, 12],
    trader: p(638, 858, 0),
  },
];
export const cityOf = (key: string | undefined): VvVCity | undefined =>
  CITIES.find((city) => city.key === key);

/** Silver: what a new member is given (Publish 86: "Players start with 2,000"), and the most anyone holds ("and can have a maximum of 10,000"). */
export const START_SILVER = 2_000;
export const MOST_SILVER = 10_000;
/** The days of quitting (Publish 86: "a 3 day quitting period"). */
export const RESIGN_DAYS = 3;

/** A battle's numbers. */
export const BATTLE = {
  /** How long it lasts at most, and the rest before the next, in minutes. */
  minutes: 30,
  cooldownMinutes: 5,
  /** The points that win it, the bar filled. */
  scoreToWin: 10_000,
  /**
   * A second held alone, an altar claimed, a kill, a sigil handed in. Publish 89 (February 2015):
   * "match points for kills has been increased from 25 to 100 per kill ... occupation match points
   * has been decreased from 50 to 20 per second of occupation". The altar's and the sigil's are
   * the reference's, which no note gives.
   */
  occupy: 20,
  altar: 1_000,
  kill: 100,
  turnIn: 500,
  /** Silver for each, and for winning and disarming a trap; and fifty more for each guild or alliance against them. */
  silver: { altar: 100, turnIn: 100, kill: 50, win: 100, disarm: 50 },
  perOpponent: 50,
  /**
   * Publish 87's first update (23 October 2014): "silver points awarded for kills, altar claims,
   * and sigil returns has been increased by a factor of 5 for individuals and their guild mates,
   * and a factor of 2 for non-guild mates" (an allied guild's members on the side).
   */
  guildFactor: 5,
  allyFactor: 2,
  /** Publish 86: "a 5 minute timeout between a players death and your guild getting points for it". */
  killCooldownMinutes: 5,
  /** The first altar is lit a minute in, the next two minutes after one is claimed; the sigil comes one to three minutes in, and a minute after it is handed in. */
  firstAltarSeconds: 60,
  nextAltarSeconds: 120,
  sigilSeconds: [60, 180] as const,
  nextSigilSeconds: 60,
  /** Holding an altar: sixteen flames round it, two seconds each, its four braziers lit as they go. */
  altarTicks: 16,
  altarTickSeconds: 2,
  /** Publish 86: "Traps ... up to 20"; "Cannon Turrets ... a cap of 10 per region". */
  maxTraps: 20,
  maxTurrets: 10,
  /** Announcements of the city held or unheld, at most every two minutes. */
  announceSeconds: 120,
  /** A non-member warned in the battle's city is open to attack a minute later if still there. */
  warnSeconds: 60,
} as const;

/** The client's numbers for what is said. */
export const SAYS = {
  joined: 1155564, // You have joined Vice vs Virtue!
  guildUpdated: 1063156, // The guild information for ~1_val~ has been updated.
  noLonger: 1155561, // You are no longer in Vice vs Virtue!
  quitGuild: 1155580, // You have quit a guild while participating in Vice vs Virtue. ...
  battleActive: 1154721, // A Battle between Vice and Virtue is active! To Arms! The City of ~1_CITY~ is besieged!
  needMore: 1154936, // More players are needed before a VvV battle can begin!
  concluded: 1154722, // A VvV battle has just concluded. The next battle will begin in less than five minutes!
  occupying: 1154957, // ~1_NAME~ is occupying the city!
  unoccupied: 1154958, // The City is unoccupied! Slay opposing forces to claim the city for your guild!
  young: 1155562, // Young players may not join Vice vs Virtue. ...
  resignSure: 1155558, // Are you sure you wish to resign from Vice vs Virtue? You will not be allowed to rejoin for 3 days.
  resigning: 1155559, // You have begun the Vice vs Virtue resignation process.  You will be removed from VvV in 3 days.
  inResign: 1155560, // You are currently in the process of quitting Vice vs Virtue.
  onlyVvV: 1155496, // This item can only be used by VvV participants!
  onlyParticipants: 1155415, // Only participants in Vice vs Virtue may use this item.
  onlyBattle: 1155406, // This item can only be used in an active VvV battle region!
  vvvItem: 1154937, // VvV Item
  silverEarned: 1042736, // You have earned ~1_SILVER_AMOUNT~ pieces for vanquishing ~2_PLAYER_NAME~!
  noSilver: 1155585, // You have no silver to trade with. Join Vice vs Virtue and return to me.
  convert: 1155534, // I will convert your human artifacts to gargoyle versions if you hand them to me.
  vendor: 1155513, // Vice vs Virtue Reward Vendor
  openToAttack: 1155584, // You are now open to attack!
  warningTitle: 1155582,
  warning: 1155583, // You are in an active Vice vs Virtue battle region!  If you do not leave the City you will be open to attack!
  toMoongate: 1155647, // Teleport to nearest Moongate?
  signupTitle: 1155565, // Vice vs Virtue Signup
  signup: 1155566,
  accept: 1049011, // I Accept!
  joinButton: 1155556, // Join Vice vs Virtue
  resignButton: 1155557, // Resign Vice vs Virtue
  leaderboards: 1114982, // Leaderboards
  battleEnded: 1154945, // The Battle between Vice and Virtue has ended!
  sigil: 1123391, // Sigil
  useStealing: 1005225, // You must use the stealing skill to pick up the sigil
} as const;

/** The battle's end window's lines, each with its value: 1154947 Total Silver Points, then score, kills, assists, deaths, stolen, returned, vice, virtue and disarmed. */
export const STATS_LINES = [
  1154947, 1154948, 1154949, 1154950, 1154951, 1154952, 1154953, 1154954, 1154955, 1154956,
] as const;

// ---- what the Silver Traders give ----------------------------------------------

export type RewardMake =
  /** A scripted kind of item (features/vice-vs-virtue/items.ts and others), with what is set on it. */
  | {
      readonly item: string;
      readonly data?: Readonly<Record<string, unknown>>;
      readonly hue?: number;
    }
  /** An artifact of the artifact tables (or this file's), by its key. */
  | { readonly artifact: string };

export interface Reward {
  readonly key: string;
  readonly cost: number;
  /** Its picture in the window, and colour. */
  readonly graphic: number;
  readonly hue: number;
  /** Its name in the client's words, where it has one of its own; an artifact shows its tooltip. */
  readonly cliloc?: number;
  readonly make: RewardMake;
}

const r = (
  key: string,
  cost: number,
  graphic: number,
  hue: number,
  make: RewardMake,
  cliloc?: number,
): Reward => ({ key, cost, graphic, hue, make, ...(cliloc ? { cliloc } : {}) });

const BANNERS: readonly (readonly [key: string, graphic: number, cliloc: number])[] = [
  ['compassion', 39351, 1123375],
  ['honesty', 39353, 1123377],
  ['honor', 39355, 1123379],
  ['humility', 39357, 1123381],
  ['justice', 39359, 1123383],
  ['sacrifice', 39361, 1123385],
  ['spirituality', 39363, 1123387],
  ['valor', 39365, 1123389],
  ['covetous', 39335, 1123359],
  ['deceit', 39337, 1123361],
  ['despise', 39339, 1123363],
  ['destard', 39341, 1123365],
  ['hythloth', 39343, 1123367],
  ['pride', 39345, 1123369],
  ['shame', 39347, 1123371],
  ['wrong', 39349, 1123373],
];
export const BANNER_KINDS = BANNERS;

/** The eight dungeons' floor tiles, each two by two, facing north or east (`housing/addons-items.ts`'s deeds). */
export const TILES: readonly (readonly [dungeon: string, first: number, cliloc: number])[] = [
  ['covetous', 39372, 1155516],
  ['deceit', 39380, 1155517],
  ['despise', 39388, 1155518],
  ['destard', 39396, 1155519],
  ['hythloth', 39404, 1155520],
  ['pride', 39412, 1155521],
  ['shame', 39420, 1155522],
  ['wrong', 39428, 1155523],
];

/** The potions, by kind: their name, colour, and how long before another of the kind may be drunk (seconds). */
export const POTIONS = {
  'greater stamina': { cliloc: 1094764, hue: 437, cooldown: 10 },
  supernova: { cliloc: 1094718, hue: 13, cooldown: 120 },
  'stat loss removal': { cliloc: 1155541, hue: 2500, cooldown: 1200 },
  'anti paralysis': { cliloc: 1155543, hue: 2543, cooldown: 0 },
} as const;
export type PotionKind = keyof typeof POTIONS;

/** The trap kits, by kind: name, and how each harms. */
export const TRAPS = {
  poison: { cliloc: 1155527, name: 1028000, harm: [25, 35], kinds: { poison: 100 } },
  freezing: { cliloc: 1155528, name: 1113466, harm: [25, 35], kinds: { cold: 100 } },
  shocking: { cliloc: 1155529, name: 1154942, harm: [25, 35], kinds: { energy: 100 } },
  blades: { cliloc: 1155530, name: 1154943, harm: [25, 35], kinds: { physical: 100 } },
  explosion: { cliloc: 1155531, name: 1015027, harm: [40, 50], kinds: { fire: 50, physical: 50 } },
} as const;
export type TrapKind = keyof typeof TRAPS;

export const REWARDS: readonly Reward[] = [
  // Potions, in kegs of ten (Publish 86: "sold in kegs of 10").
  ...(Object.keys(POTIONS) as PotionKind[]).map((kind) =>
    r(
      `${kind} keg`,
      500,
      6870,
      POTIONS[kind].hue,
      { item: 'vvv potion keg', data: { potion: kind } },
      POTIONS[kind].cliloc,
    ),
  ),
  r('essence of courage', 250, 3838, 2718, { item: 'essence of courage' }, 1155554),
  r(
    'virtue war horse',
    500,
    8484,
    VIRTUE_HUE,
    { item: 'vvv steed statuette', data: { steed: 'horse' }, hue: VIRTUE_HUE },
    1155545,
  ),
  r(
    'vice war horse',
    500,
    8484,
    VICE_HUE,
    { item: 'vvv steed statuette', data: { steed: 'horse' }, hue: VICE_HUE },
    1155545,
  ),
  r(
    'virtue war ostard',
    500,
    8501,
    VIRTUE_HUE,
    { item: 'vvv steed statuette', data: { steed: 'ostard' }, hue: VIRTUE_HUE },
    1155546,
  ),
  r(
    'vice war ostard',
    500,
    8501,
    VICE_HUE,
    { item: 'vvv steed statuette', data: { steed: 'ostard' }, hue: VICE_HUE },
    1155546,
  ),
  r('virtue hair dye', 2_500, 3838, VIRTUE_HUE, { item: 'vvv hair dye', hue: VIRTUE_HUE }, 1155538),
  r('vice hair dye', 2_500, 3838, VICE_HUE, { item: 'vvv hair dye', hue: VICE_HUE }, 1155539),
  ...(Object.keys(TRAPS) as TrapKind[]).map((kind) =>
    r(
      `${kind} trap kit`,
      250,
      7866,
      0,
      { item: 'vvv trap kit', data: { trap: kind } },
      TRAPS[kind].cliloc,
    ),
  ),
  r('cannon turret', 3_000, 5360, 0, { item: 'cannon turret plans' }, 1155503),
  r('mana spike', 1_000, 2308, 0, { item: 'mana spike' }, 1155508),
  r('forged royal pardon', 10_000, 18098, 0x21, { item: 'forged royal pardon' }, 1155524),
  r('scroll of transcendence', 10_000, 5360, 0x490, { item: 'scroll of transcendence' }, 1094934),
  r('virtue robe', 5_000, 9859, VIRTUE_HUE, { item: 'vvv robe', hue: VIRTUE_HUE }, 1155532),
  r('vice robe', 5_000, 9859, VICE_HUE, { item: 'vvv robe', hue: VICE_HUE }, 1155533),
  ...TILES.map(([dungeon, , cliloc]) =>
    r(`${dungeon} tile`, 10_000, 5360, 0, { item: `${dungeon} vvv tile deed` }, cliloc),
  ),
  // The artifacts and arms, each as the trader shows it.
  r('morph earrings', 500, 4231, 0, { item: 'morph earrings' }, 1094746),
  r('mace and shield glasses', 500, 12216, 477, { item: 'mace and shield glasses' }),
  r('inquisitors resolution', 500, 5140, 1266, { artifact: 'inquisitors resolution' }),
  r('ornament of the magician', 500, 4230, 1364, { artifact: 'ornament of the magician' }),
  r('vesper order shield', 500, 7108, 0, { item: 'vesper order shield' }),
  r('clainins spellbook', 500, 3834, 2125, { item: 'clainins spellbook' }),
  r('folded steel glasses', 500, 12216, 1150, { item: 'folded steel glasses' }),
  r('crystalline ring', 500, 4234, 1152, { item: 'crystalline ring' }),
  r('spirit of the totem', 500, 5445, 1109, { artifact: 'spirit of the totem' }),
  r('wizards crystal glasses', 500, 12216, 688, { item: 'wizards crystal glasses' }),
  r('primer on arms talisman', 500, 12121, 0, { item: 'primer on arms talisman' }),
  r('tome of lost knowledge', 500, 3834, 1328, { artifact: 'tome of lost knowledge' }),
  r('hunters headdress', 500, 5447, 1428, { artifact: 'hunters headdress' }),
  r('heart of the lion', 500, 5141, 1281, { artifact: 'heart of the lion' }),
  r('crimson cincture', 500, 5435, 1157, { item: 'crimson cincture' }),
  r('ring of the vile', 500, 4234, 1271, { artifact: 'ring of the vile' }),
  r('fey leggings', 500, 5054, 0, { item: 'human fey leggings' }),
  r('stormgrip', 500, 10130, 0, { artifact: 'stormgrip' }),
  r('rune beetle carapace', 500, 10109, 0, { artifact: 'rune beetle carapace' }),
  r('kasa of the rajin', 500, 10136, 0, { artifact: 'kasa of the rajin' }),
  r('vvv wand of skill', 500, 3571, 0, { artifact: 'vvv wand of skill' }),
  r('vvv mage wand', 500, 3571, 0, { artifact: 'vvv mage wand' }),
  r('vvv wizards hat', 500, 5912, 0, { artifact: 'vvv wizards hat' }),
  r('vvv woodland arms', 500, 11116, 0, { artifact: 'vvv woodland arms' }),
  r('vvv dragon arms', 500, 9815, 0, { artifact: 'vvv dragon arms' }),
  r('vvv gargish plate arms', 500, 776, 0, { artifact: 'vvv gargish plate arms' }),
  r('vvv plate arms', 500, 5136, 0, { artifact: 'vvv plate arms' }),
  r('vvv epaulette', 500, 0x9985, 0, { artifact: 'vvv epaulette' }),
  r('vvv gargish epaulette', 500, 0x9986, 0, { artifact: 'vvv gargish epaulette' }),
  r('vvv gargish stone chest', 500, 0x286, 0, { artifact: 'vvv gargish stone chest' }),
  r('vvv studded chest', 500, 5083, 0, { artifact: 'vvv studded chest' }),
  r('vvv gargish earrings', 500, 16915, 0, { artifact: 'vvv gargish earrings' }),
  ...BANNERS.map(([key, graphic, cliloc]) =>
    r(`${key} banner`, 10_000, graphic, 0, { item: 'vvv banner', data: { banner: key } }, cliloc),
  ),
];
export const rewardOf = (key: string): Reward | undefined => REWARDS.find((one) => one.key === key);

/**
 * The client's name for a graphic: words 1020000 on for the first 16,384
 * graphics, 1078872 on past them.
 */
export const labelOf = (graphic: number): number =>
  graphic < 0x4000 ? 1_020_000 + graphic : 1_078_872 + graphic;

const arms = (key: string, graphic: number): Artifact => ({
  key,
  cliloc: labelOf(graphic),
  graphic,
  hues: [0],
  properties: { dexBonus: 4, hitsBonus: 5, stamBonus: 10, regenStam: 3 },
  baseResists: { physical: 15, fire: 6, cold: 17, poison: 18, energy: 18 },
  durability: 255,
});
const caster = (key: string, graphic: number): Artifact => ({
  key,
  cliloc: labelOf(graphic),
  graphic,
  hues: [0],
  properties: {
    hitsBonus: 5,
    regenMana: 3,
    defendChance: 4,
    spellDamage: 10,
    lowerReagentCost: 20,
  },
  baseResists: { physical: 6, fire: 6, cold: 6, poison: 6, energy: 25 },
  durability: 255,
});
const chest = (key: string, graphic: number): Artifact => ({
  key,
  cliloc: labelOf(graphic),
  graphic,
  hues: [0],
  properties: { eaterEnergy: 15, strBonus: 3, stamBonus: 10, regenStam: 3 },
  baseResists: { physical: 17, fire: 19, cold: 18, poison: 3, energy: 6 },
  durability: 255,
});

/** Vice vs Virtue's own arms and the one artifact the tables have not, made as the artifacts are (`dressArtifact`). */
export const VVV_ARTIFACTS: readonly Artifact[] = [
  {
    key: 'inquisitors resolution',
    cliloc: 1060206,
    graphic: 5140,
    hues: [0x4f2],
    properties: { castRecovery: 3, lowerManaCost: 8, mageArmour: 1 },
    baseResists: { cold: 22, energy: 17 },
    durability: 255,
  },
  {
    key: 'vvv wand of skill',
    cliloc: 1023570, // Wand
    graphic: 3571,
    hues: [0],
    properties: { spellChanneling: 1, useBestSkill: 1 },
    durability: 255,
  },
  {
    key: 'vvv mage wand',
    cliloc: 1023570, // Wand
    graphic: 3571,
    hues: [0],
    properties: { spellChanneling: 1, mageWeapon: 15 },
    durability: 255,
  },
  caster('vvv wizards hat', 5912),
  caster('vvv gargish earrings', 16915),
  arms('vvv woodland arms', 11116),
  arms('vvv dragon arms', 9815),
  arms('vvv gargish plate arms', 776),
  arms('vvv plate arms', 5136),
  {
    key: 'vvv epaulette',
    cliloc: labelOf(0x9985),
    graphic: 0x9985,
    hues: [0],
    properties: { hitChance: 5 },
    durability: 255,
  },
  {
    key: 'vvv gargish epaulette',
    cliloc: labelOf(0x9986),
    graphic: 0x9986,
    hues: [0],
    properties: { hitChance: 5 },
    durability: 255,
  },
  chest('vvv gargish stone chest', 0x286),
  chest('vvv studded chest', 5083),
];

/** The wands' arcane charges: fifty, of fifty. */
export const WAND_CHARGES = 50;

/** A human artifact a gargoyle may hand the trader for its gargish make, with what that one has in place of the human one's. */
export const GARGISH: readonly {
  readonly from: string;
  readonly graphic: number;
  readonly cliloc: number;
  readonly properties?: Readonly<Record<string, number>>;
  readonly resists?: Readonly<Record<string, number>>;
}[] = [
  // The gargish crimson cincture: a gargish half apron with ten more dexterity.
  { from: 'crimson cincture', graphic: 0x450d, cliloc: 1075043, properties: { dexBonus: 10 } },
  // The gargish glasses: worn on the face as gargoyles wear them.
  {
    from: 'mace and shield glasses',
    graphic: 0x4644,
    cliloc: 1073381,
    properties: { damageIncrease: 10 },
  },
  {
    from: 'wizards crystal glasses',
    graphic: 0x4644,
    cliloc: 1073374,
    resists: { physical: 5, fire: 5, cold: 5, poison: 5, energy: 5 },
  },
  {
    from: 'folded steel glasses',
    graphic: 0x4644,
    cliloc: 1073380,
    properties: { defendChance: 25 },
  },
];
