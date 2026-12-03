import type { EraKey } from '@uojs/server/scripting';
/**
 * What a talisman of Mondain's Legacy may be (talismans.ts): the creatures and
 * things it may call up, the creatures it may be a killer of or a ward
 * against, its slayers, the lasting harms it may lift, and the crafts it may
 * help with. Creatures are named by their kind as this server keys them
 * (squashed to letters).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The four looks of a talisman. */
export const TALISMAN_GRAPHICS = [0x2f58, 0x2f59, 0x2f5a, 0x2f5b] as const;

export interface Summons {
  /** A creature's kind (one of the summoned creatures/summoned-*.ts), or a thing's name. */
  readonly what: string;
  /** The client's name for it, for the talisman's own: "Talisman of ~1_name~ Summoning". */
  readonly cliloc: number;
  /** For a thing: how many are given at a time, and what the wearer is told. */
  readonly item?: { readonly amount: number; readonly told: number };
}

/** What a talisman may summon: seventeen creatures and three things, one as likely as another. */
export const SUMMONS: readonly Summons[] = [
  { what: 'summoned ant lion', cliloc: 1075211 },
  { what: 'summoned cow', cliloc: 1072494 },
  { what: 'summoned lava serpent', cliloc: 1072434 },
  { what: 'summoned orc brute', cliloc: 1072414 },
  { what: 'summoned frost spider', cliloc: 1072476 },
  { what: 'summoned panther', cliloc: 1029653 },
  { what: 'summoned doppleganger', cliloc: 1029741 },
  { what: 'summoned great hart', cliloc: 1018292 },
  { what: 'summoned bull frog', cliloc: 1028496 },
  { what: 'summoned arctic ogre lord', cliloc: 1018227 },
  { what: 'summoned bogling', cliloc: 1029735 },
  { what: 'summoned bake kitsune', cliloc: 1030083 },
  { what: 'summoned sheep', cliloc: 1018285 },
  { what: 'summoned skeletal knight', cliloc: 1018239 },
  { what: 'summoned wailing banshee', cliloc: 1072399 },
  { what: 'summoned chicken', cliloc: 1072459 },
  { what: 'summoned vorpal bunny', cliloc: 1072401 },
  { what: 'board', cliloc: 1015101, item: { amount: 10, told: 1075000 } }, // You have been given some wooden boards.
  { what: 'iron ingot', cliloc: 1044036, item: { amount: 10, told: 1075001 } }, // You have been given some ingots.
  { what: 'bandage', cliloc: 1023817, item: { amount: 10, told: 1075002 } }, // You have been given some clean bandages.
];

/** The Totem of the Void's: a skeletal knight or a sheep, by chance each time. */
export const TOTEM_SUMMONS = ['summoned skeletal knight', 'summoned sheep'] as const;

/** The creatures a talisman may be a killer of, or protect against, each with the client's name for it. */
export const KILLERS: readonly (readonly [kind: string, cliloc: number])[] = [
  ['orcbomber', 1072413],
  ['orcbrute', 1072414],
  ['sewerrat', 1072418],
  ['rat', 1072419],
  ['giantrat', 1072420],
  ['ratman', 1072421],
  ['ratmanarcher', 1072423],
  ['giantspider', 1072424],
  ['frostspider', 1072425],
  ['giantblackwidow', 1072426],
  ['dreadspider', 1072427],
  ['silverserpent', 1072428],
  ['deepseaserpent', 1072429],
  ['giantserpent', 1072430],
  ['snake', 1072431],
  ['icesnake', 1072432],
  ['iceserpent', 1072433],
  ['lavaserpent', 1072434],
  ['lavasnake', 1072435],
  ['yamandon', 1072438],
  ['strongmongbat', 1072440],
  ['mongbat', 1072441],
  ['vampirebat', 1072443],
  ['lich', 1072444],
  ['evilmage', 1072445],
  ['lichlord', 1072446],
  ['evilmagelord', 1072447],
  ['skeletalmage', 1072448],
  ['khaldunzealot', 1072449],
  ['ancientlich', 1072450],
  ['jukamage', 1072451],
  ['meermage', 1072452],
  ['beetle', 1072453],
  ['deathwatchbeetle', 1072454],
  ['runebeetle', 1072455],
  ['firebeetle', 1072456],
  ['deathwatchbeetlehatchling', 1072457],
  ['bird', 1072458],
  ['chicken', 1072459],
  ['eagle', 1072461],
  ['tropicalbird', 1072462],
  ['phoenix', 1072465],
  ['desertostard', 1072468],
  ['frenziedostard', 1072469],
  ['forestostard', 1072470],
  ['crane', 1072473],
  ['snowleopard', 1072474],
  ['icefiend', 1072477],
  ['frostooze', 1072478],
  ['frosttroll', 1072479],
  ['iceelemental', 1072480],
  ['snowelemental', 1072481],
  ['gianticeworm', 1072483],
  ['ladyofthesnow', 1072485],
  ['fireelemental', 1072486],
  ['firesteed', 1072487],
  ['hellhound', 1072489],
  ['hellcat', 1072490],
  ['predatorhellcat', 1072491],
  ['lavalizard', 1072492],
  ['firebeetle', 1072493],
  ['cow', 1072494],
  ['bull', 1072495],
  ['gaman', 1072498],
];

export interface TalismanSlayer {
  /** What a talisman, or a weapon that carries it, says of it. */
  readonly cliloc: number;
  readonly kinds: readonly string[];
  /** Kinds it slays from a later era on: the greater phoenix and the turkeys a bird slayer slays from Endless Journey (Publish 111). */
  readonly kindsSince?: { readonly since: EraKey; readonly kinds: readonly string[] };
}

/** Whether a talisman's slayer slays a creature of a kind in the world's era. */
export const talismanSlays = (
  slayer: TalismanSlayer | undefined,
  kind: string,
  atLeast: (era: EraKey) => boolean,
): boolean =>
  slayer !== undefined &&
  (slayer.kinds.includes(kind) ||
    (slayer.kindsSince !== undefined &&
      atLeast(slayer.kindsSince.since) &&
      slayer.kindsSince.kinds.includes(kind)));

/**
 * The talismans' own slayers, by name: worn, a talisman's makes every blow
 * at one of its creatures twice as hard (as a weapon's lesser slayer, but
 * added to it); a weapon may carry one too (the Flesh Ripper's mages, the
 * Misericord's wolves). A random talisman is a slayer of one of the first
 * nine.
 */
export const TALISMAN_SLAYERS: ReadonlyMap<string, TalismanSlayer> = new Map([
  [
    'bear',
    {
      cliloc: 1072504,
      kinds: ['grizzlybear', 'blackbear', 'brownbear', 'polarbear', 'grobu', 'raginggrizzlybear'],
    },
  ],
  [
    'vermin',
    {
      cliloc: 1072505,
      kinds: [
        'ratmanmage',
        'ratmanarcher',
        'barracoon',
        'ratman',
        'sewerrat',
        'rat',
        'giantrat',
        'chiikkaha',
        'clanribbonplaguerat',
        'clanrs',
        'clanrc',
        'vitavirenowned',
        'clanca',
        'clanct',
        'rakktavirenowned',
        'clansh',
        'clanss',
        'tikitavirenowned',
      ],
    },
  ],
  ['bat', { cliloc: 1072506, kinds: ['mongbat', 'strongmongbat', 'vampirebat'] }],
  [
    'mage',
    {
      cliloc: 1072507,
      kinds: [
        'evilmage',
        'evilmagelord',
        'ancientlich',
        'lich',
        'lichlord',
        'skeletalmage',
        'bonemagi',
        'orcishmage',
        'khaldunzealot',
        'jukamage',
        'khaldunsummoner',
        'mastertheophilus',
        'graygoblinmage',
        'meermage',
      ],
    },
  ],
  [
    'beetle',
    {
      cliloc: 1072508,
      kinds: [
        'beetle',
        'runebeetle',
        'firebeetle',
        'deathwatchbeetle',
        'deathwatchbeetlehatchling',
        'ironbeetle',
      ],
    },
  ],
  [
    'bird',
    {
      cliloc: 1072509,
      kinds: [
        'bird',
        'tropicalbird',
        'chicken',
        'crane',
        'desertostard',
        'eagle',
        'forestostard',
        'frenziedostard',
        'phoenix',
        'pyre',
        'swoop',
        'saliva',
      ],
      // Publish 111: "Added the phoenix, greater phoenix, turkey, and giant turkey to the bird slayer list" (the phoenix was already there).
      kindsSince: { since: 'ej', kinds: ['greaterphoenix', 'turkey', 'giantturkey'] },
    },
  ],
  [
    'ice',
    {
      cliloc: 1072510,
      kinds: [
        'arcticogrelord',
        'iceelemental',
        'snowelemental',
        'frostooze',
        'icefiend',
        'unfrozenmummy',
        'frostspider',
        'ladyofthesnow',
        'frosttroll',
        'icesnake',
        'snowleopard',
        'polarbear',
        'iceserpent',
        'gianticeworm',
        'icehound',
        'wight',
      ],
    },
  ],
  [
    'flame',
    {
      cliloc: 1072511,
      kinds: [
        'firebeetle',
        'hellhound',
        'lavaserpent',
        'fireelemental',
        'predatorhellcat',
        'phoenix',
        'firegargoyle',
        'hellcat',
        'pyre',
        'firesteed',
        'lavalizard',
        'lavasnake',
        'firerabbit',
      ],
    },
  ],
  [
    'bovine',
    {
      cliloc: 1072512,
      kinds: [
        'cow',
        'bull',
        'gaman',
        'minotaurcaptain',
        'minotaurscout',
        'minotaur',
        'tormentedminotaur',
        'lowlandboura',
        'ruddyboura',
        'highplainsboura',
        'meraktus',
      ],
    },
  ],
  [
    'wolf',
    {
      cliloc: 1075462,
      kinds: [
        'cusidhe',
        'gnaw',
        'timberwolf',
        'direwolf',
        'greywolf',
        'tsukiwolf',
        'dog',
        'hellhound',
        'icehound',
        'whitewolf',
        'bakekitsune',
        'clanssw',
      ],
    },
  ],
  // Stygian Abyss's goblins: the Talisman of Goblin Slaying's.
  [
    'goblin',
    {
      cliloc: 1095010,
      kinds: [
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
      ],
    },
  ],
]);

/** The slayers a talisman may be made with, one time in a hundred: the first nine. */
export const RANDOM_SLAYERS = [
  'bear',
  'vermin',
  'bat',
  'mage',
  'beetle',
  'bird',
  'ice',
  'flame',
  'bovine',
] as const;

/** The lasting harms a talisman may lift, by the client's numbers: "Talisman of ~1_name~" names it by its own (1072000 and the number). */
export const REMOVALS = { ward: 390, damage: 404, curse: 407 } as const;
export type Removal = keyof typeof REMOVALS;

export interface TalismanCraft {
  /** The trade it helps with, as game/crafting/crafting.ts names its trades; nothing for one there is none of here. */
  readonly trade: string | undefined;
  /** The skill's name in its tooltip: the client's name for a skill, or its own for glassblowing and masonry. */
  readonly label: number | string;
}

/** The eleven crafts a talisman may help with, by its own names for them. */
export const TALISMAN_CRAFTS: Readonly<Record<string, TalismanCraft>> = {
  alchemy: { trade: 'Alchemy', label: 'Alchemy' },
  blacksmithy: { trade: 'Blacksmithy', label: 'Blacksmithy' },
  fletching: { trade: 'BowFletching', label: 'Bowcraft and Fletching' },
  carpentry: { trade: 'Carpentry', label: 'Carpentry' },
  cartography: { trade: 'Cartography', label: 'Cartography' },
  cooking: { trade: 'Cooking', label: 'Cooking' },
  glassblowing: { trade: 'Glassblowing', label: 1072393 },
  inscription: { trade: 'Inscription', label: 'Inscription' },
  masonry: { trade: 'Masonry', label: 1072392 },
  tailoring: { trade: 'Tailoring', label: 'Tailoring' },
  tinkering: { trade: 'Tinkering', label: 'Tinkering' },
};

/** One creature a talisman is a killer of, or a ward against, and by how much in a hundred. */
export interface TalismanFoe {
  readonly kind: string;
  readonly cliloc: number;
  readonly amount: number;
}

/**
 * What one talisman is, kept in its data as `talisman`: what it summons (by
 * its place in SUMMONS, or the Totem of the Void's own) or what it lifts;
 * its charges (none at all where `maxCharges` is 0) and the seconds it takes
 * to recharge (`chargeTime` is what is left, counted down ten at a time while
 * it is worn); whether it is bound to its first wearer, and to whom; its
 * slayer, killer and protection; the craft it helps and by how much; and the
 * creature it has called up, while that lasts.
 */
export interface TalismanState {
  summoner?: number;
  totem?: true;
  /** Calls up one of SUMMONS by chance each time (the Birds of Britannia library talisman): a thing given so, one of it. */
  randomSummoner?: true;
  removal?: Removal;
  maxCharges: number;
  charges: number;
  maxChargeTime: number;
  chargeTime: number;
  blessed?: true;
  owner?: number;
  ownerName?: string;
  slayer?: string;
  killer?: TalismanFoe;
  protection?: TalismanFoe;
  craft?: string;
  success?: number;
  exceptional?: number;
  creature?: number;
  /** The mana phasing orb's: used, the wearer's next uses of mana draw on the void (game/features/treasure-maps/artifacts.ts). */
  phasing?: true;
  /** From Time of Legends, a master craftsman talisman's (a bulk orders' reward): while it has charges, a failed attempt at its craft wastes nothing and spends a charge (game/crafting/crafting.ts asks). */
  failureProtection?: true;
  /** From Time of Legends, the guaranteed spellbook improvement talisman's: while it has charges, a spellbook its wearer writes with properties has one more, a charge spent. */
  improvesSpellbook?: true;
}

const random = (n: number): number => Math.floor(Math.random() * n);
const between = (least: number, most: number): number => least + random(most - least + 1);

/** A killer or a protection of one of the sixty-four creatures, of so much at least and at most. */
export function randomFoe(least: number, most: number): TalismanFoe {
  const [kind, cliloc] = KILLERS[random(KILLERS.length)]!;
  return { kind, cliloc, amount: between(least, most) };
}

/** A crafting bonus: one time in so many (`odds`), 40 less five times the natural log of 7 to 403, rounded; otherwise none. */
export function randomCraftBonus(odds: number): number {
  return odds > Math.random() ? Math.round(40 - Math.log(between(7, 403)) * 5) : 0;
}

/**
 * A talisman as loot and rewards make one: one time in forty a summoner (of
 * one of the twenty, ten to fifty charges, a minute to recharge for a thing
 * and half an hour for a creature); otherwise, nearly two times in three,
 * one that lifts wards, lasting harm or curses (half of them with ten to
 * fifty charges, the rest without end; twenty minutes to recharge). Then
 * bound to its first wearer one time in fifty, a slayer one time in a
 * hundred, a protection and a killer each one time in two, and a craft with
 * its exceptional bonus three times in ten and its success bonus three
 * times in four.
 */
export function randomTalisman(): TalismanState {
  const state: TalismanState = { maxCharges: 0, charges: 0, maxChargeTime: 0, chargeTime: 0 };
  if (0.025 > Math.random()) {
    state.summoner = random(SUMMONS.length);
    state.maxCharges = between(10, 50);
    state.maxChargeTime = SUMMONS[state.summoner]!.item ? 60 : 1800;
  } else if (0.65 > Math.random()) {
    state.removal = (['ward', 'damage', 'curse'] as const)[random(3)]!;
    state.maxCharges = 0.5 > Math.random() ? between(10, 50) : 0;
    state.maxChargeTime = 1200;
  }
  if (0.02 > Math.random()) state.blessed = true;
  if (0.01 > Math.random()) state.slayer = RANDOM_SLAYERS[random(RANDOM_SLAYERS.length)];
  if (Math.random() >= 0.5) state.protection = randomFoe(5, 60);
  if (Math.random() >= 0.5) state.killer = randomFoe(10, 100);
  state.craft = Object.keys(TALISMAN_CRAFTS)[random(Object.keys(TALISMAN_CRAFTS).length)];
  const exceptional = randomCraftBonus(0.3);
  const success = randomCraftBonus(0.75);
  if (exceptional !== 0) state.exceptional = exceptional;
  if (success !== 0) state.success = success;
  state.charges = state.maxCharges;
  return state;
}

/** The talismans that are artifacts or rewards, each its own: what they are beside their properties and colour. */
export function ownTalisman(key: string): TalismanState | undefined {
  const blank = (): TalismanState => ({
    maxCharges: 0,
    charges: 0,
    maxChargeTime: 0,
    chargeTime: 0,
  });
  const bound = (state: TalismanState): TalismanState => {
    if (0.02 > Math.random()) state.blessed = true;
    state.protection = randomFoe(5, 60);
    return state;
  };
  // Time of Legends' bulk order rewards: a master craftsman talisman of a craft and so many charges, a success and an exceptional bonus as any crafting talisman's, bound to its first wearer one time in fifty; the spellbook improvement talisman, an inscription one.
  const [rewardKind, ...rewardArgs] = key.split(':');
  if (
    rewardKind === 'master craftsman talisman' ||
    rewardKind === 'spellbook improvement talisman'
  ) {
    const craft = rewardKind === 'master craftsman talisman' ? rewardArgs[0] : 'inscription';
    const charges = Number(rewardArgs.at(-1) ?? 10);
    if (!craft || !TALISMAN_CRAFTS[craft] || !Number.isInteger(charges) || charges <= 0)
      return undefined;
    const success = randomCraftBonus(0.75);
    const exceptional = randomCraftBonus(0.3);
    return {
      ...blank(),
      craft,
      ...(success !== 0 ? { success } : {}),
      ...(exceptional !== 0 ? { exceptional } : {}),
      ...(rewardKind === 'master craftsman talisman' && 0.02 > Math.random()
        ? { blessed: true as const }
        : {}),
      maxCharges: charges,
      charges,
      ...(rewardKind === 'master craftsman talisman'
        ? { failureProtection: true as const }
        : { improvesSpellbook: true as const }),
    };
  }
  switch (key) {
    // Lifts lasting harm without end, twenty minutes apart.
    case 'bloodwood spirit':
      return bound({ ...blank(), removal: 'damage', maxChargeTime: 1200 });
    // Calls up a skeletal knight or a sheep without end, half an hour apart.
    case 'totem of the void':
      return bound({ ...blank(), totem: true, maxChargeTime: 1800 });
    // The Friends of the Library's token: a talisman that does nothing of itself.
    case 'friend of the library token':
      return blank();
    // Stygian Abyss's Conjurer's Trinket: a slayer of the undead, as a weapon's silver is.
    case 'conjurers trinket':
      return { ...blank(), slayer: 'silver' };
  }
  // The Britain Library's seven, each bound to its first wearer one time in fifty; some a ward against a creature half the time.
  const library = (state: Partial<TalismanState>): TalismanState => {
    const made: TalismanState = { ...blank(), ...state };
    if (0.02 > Math.random()) made.blessed = true;
    return made;
  };
  const maybeProtection = (): Partial<TalismanState> =>
    Math.random() < 0.5 ? {} : { protection: randomFoe(5, 60) };
  const craft = (name: string, exceptional: boolean): Partial<TalismanState> => {
    const success = randomCraftBonus(0.75);
    const bonus = exceptional ? randomCraftBonus(0.3) : 0;
    return {
      craft: name,
      ...(success !== 0 ? { success } : {}),
      ...(bonus !== 0 ? { exceptional: bonus } : {}),
    };
  };
  switch (key) {
    case 'treatise on alchemy talisman':
      return library(craft('alchemy', false));
    case 'primer on arms talisman':
      return library({ removal: 'damage', maxChargeTime: 1200 });
    case 'my book talisman':
      return library(craft('inscription', true));
    case 'talking to wisps talisman':
      return library({ removal: 'ward', maxChargeTime: 1200 });
    // Calls up an orc brute without end, half an hour apart.
    case 'grammar of orchish talisman':
      return library({
        ...maybeProtection(),
        summoner: SUMMONS.findIndex((one) => one.what === 'summoned orc brute'),
        maxChargeTime: 1800,
      });
    // A random summoner: one of all the talismans' summons, by chance each time it is used.
    case 'birds of britannia talisman':
      return library({ slayer: 'bird', randomSummoner: true, maxChargeTime: 1800 });
    case 'life of a traveling minstrel talisman':
      return library({ ...maybeProtection(), removal: 'curse', maxChargeTime: 1200 });
  }
  return undefined;
}
