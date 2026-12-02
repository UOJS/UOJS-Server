/**
 * High Seas' fish (Publish 68, 12 October 2010, with what Publishes 68.3, 70
 * and 71 added): the common fish of the shore, the deep sea and the
 * dungeons, the crabs and lobsters of the traps, the rare and legendary fish
 * of their own waters, their steaks and meats, the sixteen fish pies, and the
 * trophies the taxidermist makes of them. Read by fishing.ts, sea-fishing.ts,
 * game/items/taxidermy.ts, professional-fishing.ts and the items of skills/sea-fishing-items.ts;
 * not a script itself.
 *
 * Each kind is named by its words in the client's own (`cliloc`), which the
 * client shows, and by a name of its own here (its key). The graphics,
 * colours, waters, depths and least skills are those the game has.
 */

/** A common fish or crustacean: its key, the client's words for it and its looks (one at random). */
export interface CommonFish {
  readonly key: string;
  readonly cliloc: number;
  readonly graphics: readonly number[];
}

const CRAB_LOOKS = [17617, 17618] as const;
const LOBSTER_LOOKS = [17619, 17620] as const;
const fish = (key: string, cliloc: number, graphic: number): CommonFish => ({
  key,
  cliloc,
  graphics: [graphic],
});
const crab = (key: string, cliloc: number): CommonFish => ({ key, cliloc, graphics: CRAB_LOOKS });
const lobster = (key: string, cliloc: number): CommonFish => ({
  key,
  cliloc,
  graphics: LOBSTER_LOOKS,
});

/** The fish of the shore and of water that is not deep, from 50 Fishing. */
export const SHORE_FISH: readonly CommonFish[] = [
  fish('pumpkin seed sunfish', 1116412, 17159),
  fish('yellow perch', 1116413, 17155),
  fish('pike fish', 1116414, 17604),
  fish('brook trout', 1116415, 2508),
  fish('rainbow trout', 1116416, 17159),
  fish('bluegill sunfish', 1116417, 17158),
  fish('redbelly bream', 1116418, 17159),
  fish('smallmouth bass', 1116419, 2509),
  fish('uncommon shiner', 1116420, 2510),
  fish('green catfish', 1116421, 17606),
  fish('walleye', 1116422, 2511),
  fish('kokanee salmon', 1116423, 17155),
];

/** The fish of the deep sea, from 80 Fishing. */
export const DEEP_FISH: readonly CommonFish[] = [
  fish('haddock', 1116394, 2508),
  fish('cape cod', 1116395, 17158),
  fish('black seabass', 1116396, 2510),
  fish('tarpon', 1116397, 17603),
  fish('red snook', 1116398, 2509),
  fish('gray snapper', 1116399, 17159),
  fish('cobia', 1116400, 17155),
  fish('mahi mahi', 1116401, 17606),
  fish('amberjack', 1116402, 17606),
  fish('shad', 1116403, 17159),
  fish('yellowfin tuna', 1116404, 17604),
  fish('bonito', 1116405, 17155),
  fish('blue fish', 1116406, 2508),
  fish('red grouper', 1116407, 17159),
  fish('captain snook', 1116408, 17605),
  fish('bonefish', 1116409, 17603),
  fish('red drum', 1116410, 17159),
  fish('blue grouper', 1116411, 17158),
];

/** The fish of the dungeons' waters, from 106 Fishing. */
export const DUNGEON_FISH: readonly CommonFish[] = [
  fish('dungeon chub', 1116424, 17158),
  fish('demon trout', 1116425, 17154),
  fish('snaggletooth bass', 1116426, 2511),
  fish('cut throat trout', 1116427, 17155),
  fish('grim cisco', 1116428, 17603),
  fish('drake fish', 1116429, 17605),
  fish('orc bass', 1116430, 2508),
  fish('dark fish', 1116431, 17159),
  fish('crag snapper', 1116432, 17604),
  fish('infernal tuna', 1116433, 17159),
  fish('tormented pike', 1116434, 17603),
  fish('lurker fish', 1116435, 2510),
];

/** What a lobster trap brings up beside the rare ones, from 50 Fishing. */
export const TRAP_CATCH: readonly CommonFish[] = [
  crab('dungeoness crab', 1116373),
  crab('blue crab', 1116374),
  crab('king crab', 1116375),
  crab('rock crab', 1116376),
  crab('snow crab', 1116377),
  crab('apple crab', 1116378),
  lobster('spiney lobster', 1116379),
  lobster('rock lobster', 1116380),
  lobster('hummer lobster', 1116381),
  lobster('fred lobster', 1116382),
  lobster('crusty lobster', 1116383),
  lobster('shovel nose lobster', 1116384),
];

/** A plain crab or lobster, which a trap brings up when nothing better comes. */
export const PLAIN_CRAB = crab('crab', 1096489);
export const PLAIN_LOBSTER = lobster('lobster', 1096491);

/** A fish weighs ten stones; a crab or lobster two. */
export const FISH_WEIGHT = 10;
export const CRUSTACEAN_WEIGHT = 2;

/**
 * Where a rare fish is caught: a facet by number, a place of the content
 * folder's regions by name, or the lost lands ('t2a'), Felucca and Trammel
 * out of the lost lands ('britannia'), Gravewater Lake in Malas.
 */
export type Waters =
  | { readonly map: number }
  | { readonly place: string }
  | { readonly t2a: true }
  | { readonly britannia: true }
  | { readonly gravewater: true };

/** How a rare fish's trophy is mounted (game/items/taxidermy.ts). */
export type TrophyStyle =
  'marlin' | 'dragonfish' | 'board mahi' | 'board grouper' | 'lobster' | 'crab';

/** A rare or legendary fish, crab or lobster: where, how deep, how skilled, and what is made of it. */
export interface RareFish {
  readonly key: string;
  readonly cliloc: number;
  readonly hue: number;
  readonly graphics: readonly number[];
  readonly where: Waters;
  readonly deep: boolean;
  readonly legendary: boolean;
  /** The least Fishing it takes. */
  readonly skill: number;
  /** A crab or lobster, from a trap; otherwise a fish, from a pole. */
  readonly crustacean: boolean;
  /** Its steak or meat, carved from it: key, words, and its colour where that is not the fish's. */
  readonly steak?: { readonly key: string; readonly cliloc: number; readonly hue?: number };
  /** Its trophy: how it is mounted, and the client's words for the deed and for what hangs on the wall. */
  readonly trophy?: { readonly style: TrophyStyle; readonly deed: number; readonly addon: number };
}

/** One in so many tries, for a rare fish and a legendary one: three in four hundred, one in a thousand. */
export const RARE_CHANCE = 0.0075;
export const LEGENDARY_CHANCE = 0.001;

const DRAGONFISH = [17637, 17638] as const;
const MARLIN = [17156, 17157] as const;

/** The rare fish (the first sixteen) and the legendary (the rest), in the game's order, which bait counts by. */
export const RARE_FISH: readonly RareFish[] = [
  {
    key: 'autumn dragonfish',
    cliloc: 1116090,
    hue: 2506,
    graphics: DRAGONFISH,
    where: { map: 2 },
    deep: false,
    legendary: false,
    skill: 105.4,
    crustacean: false,
    steak: { key: 'autumn dragonfish steak', cliloc: 1116314 },
    trophy: { style: 'dragonfish', deed: 1116124, addon: 1116185 },
  },
  {
    key: 'blue lobster',
    cliloc: 1116366,
    hue: 2591,
    graphics: LOBSTER_LOOKS,
    where: { place: 'Ice' },
    deep: false,
    legendary: false,
    skill: 103.1,
    crustacean: true,
    steak: { key: 'blue lobster meat', cliloc: 1116318 },
    trophy: { style: 'lobster', deed: 1149812, addon: 1149804 },
  },
  {
    key: 'bull fish',
    cliloc: 1116095,
    hue: 1157,
    graphics: [17605, 17606],
    where: { place: 'Labyrinth' },
    deep: false,
    legendary: false,
    skill: 105.4,
    crustacean: false,
    steak: { key: 'bull fish steak', cliloc: 1116310 },
    trophy: { style: 'board mahi', deed: 1116129, addon: 1116190 },
  },
  {
    key: 'crystal fish',
    cliloc: 1116092,
    hue: 1167,
    graphics: [17154, 17155],
    where: { place: 'Prism of Light' },
    deep: false,
    legendary: false,
    skill: 105.4,
    crustacean: false,
    steak: { key: 'crystal fish steak', cliloc: 1116309 },
    trophy: { style: 'board grouper', deed: 1116126, addon: 1116187 },
  },
  {
    key: 'fairy salmon',
    cliloc: 1116089,
    hue: 2578,
    graphics: [17154, 17155],
    where: { map: 5 },
    deep: false,
    legendary: false,
    skill: 85.8,
    crustacean: false,
    steak: { key: 'fairy salmon steak', cliloc: 1116312 },
    trophy: { style: 'board grouper', deed: 1116123, addon: 1116184 },
  },
  {
    key: 'fire fish',
    cliloc: 1116093,
    hue: 1461,
    graphics: [17158, 17159],
    where: { place: 'Shame' },
    deep: false,
    legendary: false,
    skill: 95.8,
    crustacean: false,
    steak: { key: 'fire fish steak', cliloc: 1116307 },
    trophy: { style: 'board grouper', deed: 1116127, addon: 1116188 },
  },
  {
    key: 'giant koi',
    cliloc: 1116088,
    hue: 1257,
    graphics: [17605, 17606],
    where: { map: 4 },
    deep: true,
    legendary: false,
    skill: 95.8,
    crustacean: false,
    steak: { key: 'giant koi steak', cliloc: 1116306 },
    trophy: { style: 'board mahi', deed: 1116122, addon: 1116183 },
  },
  {
    key: 'great barracuda',
    cliloc: 1116100,
    hue: 2579,
    graphics: [17603, 17604],
    where: { map: 0 },
    deep: true,
    legendary: false,
    skill: 89,
    crustacean: false,
    steak: { key: 'great barracuda steak', cliloc: 1116298, hue: 1287 },
    trophy: { style: 'board grouper', deed: 1116134, addon: 1116195 },
  },
  {
    key: 'holy mackerel',
    cliloc: 1116087,
    hue: 2959,
    graphics: [17154, 17155],
    where: { gravewater: true },
    deep: false,
    legendary: false,
    skill: 102.9,
    crustacean: false,
    steak: { key: 'holy mackerel steak', cliloc: 1116315 },
    trophy: { style: 'board grouper', deed: 1116121, addon: 1116182 },
  },
  {
    key: 'lava fish',
    cliloc: 1116096,
    hue: 2075,
    graphics: MARLIN,
    where: { place: 'Abyss' },
    deep: false,
    legendary: false,
    skill: 110,
    crustacean: false,
    steak: { key: 'lava fish steak', cliloc: 1116313 },
    trophy: { style: 'marlin', deed: 1116130, addon: 1116191 },
  },
  {
    key: 'reaper fish',
    cliloc: 1116094,
    hue: 2075,
    graphics: [17603, 17604],
    where: { place: 'Doom' },
    deep: false,
    legendary: false,
    skill: 98.1,
    crustacean: false,
    steak: { key: 'reaper fish steak', cliloc: 1116308, hue: 1152 },
    trophy: { style: 'board grouper', deed: 1116128, addon: 1116189 },
  },
  {
    key: 'spider crab',
    cliloc: 1116367,
    hue: 2539,
    graphics: CRAB_LOOKS,
    where: { place: 'Terathan Keep' },
    deep: false,
    legendary: false,
    skill: 103.1,
    crustacean: true,
    steak: { key: 'spider crab meat', cliloc: 1116320 },
    trophy: { style: 'crab', deed: 1149813, addon: 1149805 },
  },
  {
    key: 'stone crab',
    cliloc: 1116365,
    hue: 2558,
    graphics: CRAB_LOOKS,
    where: { t2a: true },
    deep: true,
    legendary: false,
    skill: 103.1,
    crustacean: true,
    steak: { key: 'stone crab meat', cliloc: 1116317 },
    trophy: { style: 'crab', deed: 1149811, addon: 1149803 },
  },
  {
    key: 'summer dragonfish',
    cliloc: 1116091,
    hue: 43,
    graphics: DRAGONFISH,
    where: { place: 'Destard' },
    deep: false,
    legendary: false,
    skill: 105.2,
    crustacean: false,
    steak: { key: 'summer dragonfish steak', cliloc: 1116311 },
    // Its deed's words are the next after the autumn dragonfish's, as each fish's follow another's: not the autumn's own.
    trophy: { style: 'dragonfish', deed: 1116125, addon: 1116186 },
  },
  {
    key: 'unicorn fish',
    cliloc: 1116086,
    hue: 1154,
    graphics: MARLIN,
    where: { place: 'Twisted Weald' },
    deep: false,
    legendary: false,
    skill: 110,
    crustacean: false,
    steak: { key: 'unicorn fish steak', cliloc: 1116316 },
    trophy: { style: 'marlin', deed: 1116120, addon: 1116181 },
  },
  {
    key: 'yellowtail barracuda',
    cliloc: 1116098,
    hue: 2515,
    graphics: [17603, 17604],
    where: { map: 1 },
    deep: true,
    legendary: false,
    skill: 81.9,
    crustacean: false,
    steak: { key: 'yellowtail barracuda steak', cliloc: 1116301 },
    trophy: { style: 'board grouper', deed: 1116132, addon: 1116193 },
  },
  // The legendary.
  {
    key: 'abyssal dragonfish',
    cliloc: 1116118,
    hue: 2406,
    graphics: DRAGONFISH,
    where: { place: 'Destard' },
    deep: false,
    legendary: true,
    skill: 120,
    crustacean: false,
    trophy: { style: 'dragonfish', deed: 1116140, addon: 1116201 },
  },
  {
    key: 'black marlin',
    cliloc: 1116099,
    hue: 2500,
    graphics: MARLIN,
    where: { map: 0 },
    deep: true,
    legendary: true,
    skill: 110.1,
    crustacean: false,
    trophy: { style: 'marlin', deed: 1116133, addon: 1116194 },
  },
  {
    key: 'blood lobster',
    cliloc: 1116370,
    hue: 2117,
    graphics: LOBSTER_LOOKS,
    where: { place: 'Shame' },
    deep: false,
    legendary: true,
    skill: 115.1,
    crustacean: true,
    trophy: { style: 'lobster', deed: 1149816, addon: 1149808 },
  },
  {
    key: 'blue marlin',
    cliloc: 1116097,
    hue: 0,
    graphics: MARLIN,
    where: { map: 1 },
    deep: true,
    legendary: true,
    skill: 105,
    crustacean: false,
    trophy: { style: 'marlin', deed: 1116131, addon: 1116192 },
  },
  {
    key: 'dread lobster',
    cliloc: 1116371,
    hue: 1777,
    graphics: LOBSTER_LOOKS,
    where: { place: 'Doom' },
    deep: false,
    legendary: true,
    skill: 115.1,
    crustacean: true,
    trophy: { style: 'lobster', deed: 1149817, addon: 1149809 },
  },
  {
    key: 'dungeon pike',
    cliloc: 1116107,
    hue: 1158,
    graphics: [17603, 17604],
    where: { place: 'Terathan Keep' },
    deep: false,
    legendary: true,
    skill: 105.1,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116143, addon: 1116204 },
  },
  {
    key: 'giant samurai fish',
    cliloc: 1116103,
    hue: 2576,
    graphics: [17158, 17159],
    where: { map: 4 },
    deep: true,
    legendary: true,
    skill: 110.1,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116138, addon: 1116199 },
  },
  {
    key: 'golden tuna',
    cliloc: 1116102,
    hue: 1281,
    graphics: [17154, 17155],
    where: { map: 4 },
    deep: true,
    legendary: true,
    skill: 105,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116137, addon: 1116198 },
  },
  {
    key: 'kingfish',
    cliloc: 1116085,
    hue: 2604,
    graphics: [17158, 17159],
    where: { britannia: true },
    deep: true,
    legendary: true,
    skill: 92.2,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116119, addon: 1116180 },
  },
  {
    key: 'lantern fish',
    cliloc: 1116106,
    hue: 1463,
    graphics: [17605, 17606],
    where: { place: 'Prism of Light' },
    deep: false,
    legendary: true,
    skill: 105.1,
    crustacean: false,
    trophy: { style: 'board mahi', deed: 1116142, addon: 1116203 },
  },
  {
    key: 'rainbow fish',
    cliloc: 1116108,
    hue: 1283,
    graphics: [17154, 17155],
    where: { place: 'Twisted Weald' },
    deep: false,
    legendary: true,
    skill: 105.1,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116144, addon: 1116205 },
  },
  {
    key: 'seeker fish',
    cliloc: 1116109,
    hue: 2076,
    graphics: [17158, 17159],
    where: { place: 'Labyrinth' },
    deep: false,
    legendary: true,
    skill: 105.1,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116145, addon: 1116206 },
  },
  {
    key: 'spring dragonfish',
    cliloc: 1116104,
    hue: 0,
    graphics: DRAGONFISH,
    where: { map: 2 },
    deep: false,
    legendary: true,
    skill: 120,
    crustacean: false,
    trophy: { style: 'dragonfish', deed: 1116139, addon: 1116200 },
  },
  {
    key: 'stone fish',
    cliloc: 1116110,
    hue: 1837,
    graphics: [17605, 17606],
    where: { t2a: true },
    deep: true,
    legendary: true,
    skill: 115.1,
    crustacean: false,
    trophy: { style: 'board mahi', deed: 1116135, addon: 1116196 },
  },
  {
    key: 'tunnel crab',
    cliloc: 1116372,
    hue: 2600,
    graphics: CRAB_LOOKS,
    where: { place: 'Underworld' },
    deep: false,
    legendary: true,
    skill: 115.1,
    crustacean: true,
    trophy: { style: 'crab', deed: 1149818, addon: 1149810 },
  },
  {
    key: 'void crab',
    cliloc: 1116368,
    hue: 2069,
    graphics: CRAB_LOOKS,
    where: { map: 5 },
    deep: false,
    legendary: true,
    skill: 120,
    crustacean: true,
    trophy: { style: 'crab', deed: 1149814, addon: 1149806 },
  },
  {
    key: 'void lobster',
    cliloc: 1116369,
    hue: 2071,
    graphics: LOBSTER_LOOKS,
    where: { place: 'Abyss' },
    deep: false,
    legendary: true,
    skill: 120,
    crustacean: true,
    trophy: { style: 'lobster', deed: 1149815, addon: 1149807 },
  },
  {
    key: 'winter dragonfish',
    cliloc: 1116105,
    hue: 2499,
    graphics: DRAGONFISH,
    where: { place: 'Ice' },
    deep: false,
    legendary: true,
    skill: 120,
    crustacean: false,
    trophy: { style: 'dragonfish', deed: 1116141, addon: 1116202 },
  },
  {
    key: 'zombie fish',
    cliloc: 1116101,
    hue: 2551,
    graphics: [17603, 17604],
    where: { gravewater: true },
    deep: false,
    legendary: true,
    skill: 115.1,
    crustacean: false,
    trophy: { style: 'board grouper', deed: 1116136, addon: 1116197 },
  },
];

/** Charybdis's bait: no fish, the thirty-sixth in the game's order of what bait attracts (1150208, "Charybdis"). */
export const CHARYBDIS_BAIT = { key: 'charybdis', cliloc: 1150208, hue: 1170 } as const;

/** What a bait may be for: a rare fish by its key, or Charybdis. */
export const BAIT_FOR: readonly { key: string; cliloc: number; hue: number }[] = [
  ...RARE_FISH.map(({ key, cliloc, hue }) => ({ key, cliloc, hue })),
  CHARYBDIS_BAIT,
];

export const rareFish = (key: string | undefined): RareFish | undefined =>
  RARE_FISH.find((one) => one.key === key);

/** Every common fish and crustacean, by key. */
export const COMMON_FISH: readonly CommonFish[] = [
  ...SHORE_FISH,
  ...DEEP_FISH,
  ...DUNGEON_FISH,
  ...TRAP_CATCH,
  PLAIN_CRAB,
  PLAIN_LOBSTER,
];
export const isCrustacean = (key: string | undefined): boolean =>
  key !== undefined &&
  (TRAP_CATCH.some((one) => one.key === key) ||
    key === PLAIN_CRAB.key ||
    key === PLAIN_LOBSTER.key ||
    RARE_FISH.some((one) => one.key === key && one.crustacean));

// ---- hooks --------------------------------------------------------------------------

/** A hook's condition by its uses: new, excellent, good, very good, fair, worn. */
export const hookCondition = (uses: number): number =>
  uses < 10
    ? 1149853
    : uses < 20
      ? 1149852
      : uses < 30
        ? 1149851
        : uses < 40
          ? 1149850
          : uses < 50
            ? 1149849
            : 1149848;

// ---- the fish pies ------------------------------------------------------------------

/**
 * What a fish pie does for five minutes once eaten (one of each at a time):
 * a property laid on its eater as properties are (`laid fish pie ...`), a
 * skill raised, harm of a kind soaked, or Soul Charge's share raised.
 */
export type PieEffect =
  | { readonly property: string }
  | { readonly skill: string }
  | { readonly soak: 'physical' | 'fire' | 'cold' | 'poison' | 'energy' }
  | { readonly soulCharge: true };

export interface FishPie {
  readonly key: string;
  readonly cliloc: number;
  /** The fish (or meat) whose colour it takes. */
  readonly fish: string;
  readonly hue?: number;
  readonly effect: PieEffect;
  readonly amount: number;
  /** The client's words for what it does, its tooltip's line ("~1_val~"). */
  readonly says: number;
}

/** How long a pie's effect lasts, in seconds. */
export const PIE_SECONDS = 5 * 60;
/** The most a pie soaks of a blow, of its kind. */
export const PIE_SOAK_MOST = 5;

export const FISH_PIES: readonly FishPie[] = [
  {
    key: 'autumn dragonfish pie',
    cliloc: 1116224,
    fish: 'autumn dragonfish',
    effect: { skill: 'Meditation' },
    amount: 10,
    says: 1116280,
  },
  {
    key: 'bull fish pie',
    cliloc: 1116220,
    fish: 'bull fish',
    effect: { property: 'damageIncrease' },
    amount: 5,
    says: 1116276,
  },
  {
    key: 'crystal fish pie',
    cliloc: 1116219,
    fish: 'crystal fish',
    effect: { soak: 'energy' },
    amount: 5,
    says: 1116275,
  },
  {
    key: 'fairy salmon pie',
    cliloc: 1116222,
    fish: 'fairy salmon',
    effect: { property: 'castingFocus' },
    amount: 2,
    says: 1116278,
  },
  {
    key: 'fire fish pie',
    cliloc: 1116217,
    fish: 'fire fish',
    effect: { soak: 'fire' },
    amount: 5,
    says: 1116271,
  },
  {
    key: 'giant koi pie',
    cliloc: 1116216,
    fish: 'giant koi',
    effect: { property: 'defendChance' },
    amount: 5,
    says: 1116270,
  },
  {
    key: 'great barracuda pie',
    cliloc: 1116214,
    fish: 'great barracuda',
    hue: 1287,
    effect: { property: 'hitChance' },
    amount: 5,
    says: 1116269,
  },
  {
    key: 'holy mackerel pie',
    cliloc: 1116225,
    fish: 'holy mackerel',
    effect: { property: 'regenMana' },
    amount: 3,
    says: 1116283,
  },
  {
    key: 'lava fish pie',
    cliloc: 1116223,
    fish: 'lava fish',
    effect: { soulCharge: true },
    amount: 5,
    says: 1116279,
  },
  {
    key: 'reaper fish pie',
    cliloc: 1116218,
    fish: 'reaper fish',
    hue: 1152,
    effect: { soak: 'poison' },
    amount: 5,
    says: 1116274,
  },
  {
    key: 'summer dragonfish pie',
    cliloc: 1116221,
    fish: 'summer dragonfish',
    effect: { property: 'spellDamage' },
    amount: 5,
    says: 1116277,
  },
  {
    key: 'unicorn fish pie',
    cliloc: 1116226,
    fish: 'unicorn fish',
    effect: { property: 'regenStam' },
    amount: 3,
    says: 1116284,
  },
  {
    key: 'yellowtail barracuda pie',
    cliloc: 1116215,
    fish: 'yellowtail barracuda',
    effect: { property: 'regenHits' },
    amount: 3,
    says: 1116282,
  },
  {
    key: 'stone crab pie',
    cliloc: 1116227,
    fish: 'stone crab',
    effect: { soak: 'physical' },
    amount: 3,
    says: 1116272,
  },
  {
    key: 'spider crab pie',
    cliloc: 1116229,
    fish: 'spider crab',
    effect: { skill: 'Focus' },
    amount: 10,
    says: 1116281,
  },
  {
    key: 'blue lobster pie',
    cliloc: 1116228,
    fish: 'blue lobster',
    effect: { soak: 'cold' },
    amount: 5,
    says: 1116273,
  },
];

/** A pie's colour: its own where it has one, else its fish's. */
export const pieHue = (pie: FishPie): number => pie.hue ?? rareFish(pie.fish)?.hue ?? 0;
/** A steak's colour: its own where it has one, else its fish's. */
export const steakHue = (fish: RareFish): number => fish.steak?.hue ?? fish.hue;

// ---- the trophies -------------------------------------------------------------------

/** What hangs on the wall for each style, facing north (on a north wall) and facing west: each piece's graphic, where it hangs from the first, and whether it takes the fish's colour. */
export const TROPHY_PIECES: Readonly<
  Record<
    TrophyStyle,
    Readonly<
      Record<
        'north' | 'west',
        readonly { graphic: number; dx: number; dy: number; coloured: boolean }[]
      >
    >
  >
> = {
  marlin: {
    north: [
      { graphic: 17641, dx: 0, dy: 0, coloured: true },
      { graphic: 17642, dx: -1, dy: 0, coloured: true },
      { graphic: 17643, dx: 1, dy: 0, coloured: true },
    ],
    west: [
      { graphic: 17644, dx: 0, dy: 0, coloured: true },
      { graphic: 17645, dx: 0, dy: 1, coloured: true },
      { graphic: 17646, dx: 0, dy: -1, coloured: true },
    ],
  },
  dragonfish: {
    north: [{ graphic: 17639, dx: 0, dy: 0, coloured: true }],
    west: [{ graphic: 17640, dx: 0, dy: 0, coloured: true }],
  },
  'board mahi': {
    north: [
      { graphic: 19283, dx: 0, dy: 0, coloured: false },
      { graphic: 19287, dx: 0, dy: 0, coloured: true },
    ],
    west: [
      { graphic: 19282, dx: 0, dy: 0, coloured: false },
      { graphic: 19286, dx: 0, dy: 0, coloured: true },
    ],
  },
  'board grouper': {
    north: [
      { graphic: 19281, dx: 0, dy: 0, coloured: false },
      { graphic: 19285, dx: 0, dy: 0, coloured: true },
    ],
    west: [
      { graphic: 19280, dx: 0, dy: 0, coloured: false },
      { graphic: 19284, dx: 0, dy: 0, coloured: true },
    ],
  },
  crab: {
    north: [{ graphic: 18106, dx: 0, dy: 0, coloured: true }],
    west: [{ graphic: 18107, dx: 0, dy: 0, coloured: true }],
  },
  lobster: {
    north: [{ graphic: 18108, dx: 0, dy: 0, coloured: true }],
    west: [{ graphic: 18109, dx: 0, dy: 0, coloured: true }],
  },
};

// ---- the fishing quests -------------------------------------------------------------

/**
 * What a fishmonger may order, in the guild's order: the shore fish (to
 * index 11), then the crustaceans (12 to 23) and the deep sea's (24 to 41),
 * then the dungeons' (42 to 53). One below 80 Fishing is asked for the
 * first, below 106 the first two, and the rest from 106.
 */
export const ORDERABLE: readonly string[] = [
  'bluegill sunfish',
  'brook trout',
  'green catfish',
  'kokanee salmon',
  'pike fish',
  'pumpkin seed sunfish',
  'rainbow trout',
  'redbelly bream',
  'smallmouth bass',
  'uncommon shiner',
  'walleye',
  'yellow perch',
  'crusty lobster',
  'fred lobster',
  'hummer lobster',
  'rock lobster',
  'shovel nose lobster',
  'spiney lobster',
  'apple crab',
  'blue crab',
  'dungeoness crab',
  'king crab',
  'rock crab',
  'snow crab',
  'amberjack',
  'black seabass',
  'blue grouper',
  'blue fish',
  'bonefish',
  'bonito',
  'cape cod',
  'captain snook',
  'cobia',
  'gray snapper',
  'haddock',
  'mahi mahi',
  'red drum',
  'red grouper',
  'red snook',
  'shad',
  'tarpon',
  'yellowfin tuna',
  'crag snapper',
  'cut throat trout',
  'dark fish',
  'demon trout',
  'drake fish',
  'dungeon chub',
  'grim cisco',
  'infernal tuna',
  'lurker fish',
  'orc bass',
  'snaggletooth bass',
  'tormented pike',
];
/** How many of the list one may be asked for, by their Fishing (as learnt): every shore fish below 80, and the deep sea's and crustaceans below 106. */
export const orderableBy = (fishing: number): number =>
  fishing < 80 ? 12 : fishing < 106 ? 42 : ORDERABLE.length;
/** What a line of an order is worth to the guild, by its place in the list: a shore fish one a fish, the deep sea's and crustaceans two, the dungeons' three. */
export const pointsFor = (index: number): number => (index <= 11 ? 1 : index <= 41 ? 2 : 3);
