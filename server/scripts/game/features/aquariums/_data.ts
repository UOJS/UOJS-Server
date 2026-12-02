import type { Recipe } from '@uojs/server/scripting';

/**
 * What the aquariums are made of, as data (index.ts is the system):
 * Mondain's Legacy's aquarium (sold by fishermen, of the north and the east),
 * its creatures, food, water and rewards, and Endless Journey's elegant
 * aquariums and ancient creatures (Publish 106).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** An aquarium creature: its kind, its look, its name in the client's words and its own colour, if any. */
export interface AquariumCreature {
  readonly key: string;
  readonly graphic: number;
  readonly cliloc: number;
  readonly hue?: number;
  /** Other looks it may come in (coral's three). */
  readonly graphics?: readonly number[];
}

const fish = (key: string, graphic: number, cliloc: number, hue?: number): AquariumCreature => ({
  key,
  graphic,
  cliloc,
  ...(hue !== undefined ? { hue } : {}),
});

/**
 * Mondain's Legacy's creatures, as an aquarium fishing net brings them up
 * (`NET_CATCH`): in its order, the first the likeliest.
 */
export const NET_CATCH: readonly AquariumCreature[] = [
  fish('minoc blue fish', 0x3afe, 1073829),
  fish('shrimp', 0x3b14, 1074596),
  fish('fandancer fish', 0x3b02, 1074591),
  fish('golden broadtail', 0x3b03, 1073828),
  fish('red dart fish', 0x3b00, 1073834),
  fish('albino courtesan fish', 0x3b04, 1074592),
  fish('makoto courtesan fish', 0x3afd, 1073835),
  fish('nujelm honey fish', 0x3b06, 1073830),
  fish('jellyfish', 0x3b0e, 1074593),
  fish('speckled crab', 0x3afc, 1073826),
  fish('long claw crab', 0x3afc, 1073827, 0x527),
  fish('albino frog', 0x3b0d, 1073824, 0x47e),
  fish('killer frog', 0x3b0d, 1073825),
  fish('vesper reef tiger', 0x3b08, 1073836),
  fish('purple frog', 0x3b0d, 1073823, 0x4fa),
  fish('britain crown fish', 0x3aff, 1074589),
  fish('yellow fin bluebelly', 0x3b07, 1073831),
  fish('spotted buccaneer', 0x3b09, 1073833),
  fish('spined scratcher fish', 0x3b05, 1073832),
  fish('small mouth sucker fin', 0x3b01, 1074590),
];

/** What hatches in a tank kept well: brine shrimp, coral, a full moon fish, a sea horse, and two flake fish. */
export const HATCHLINGS: readonly (AquariumCreature & { readonly message: number })[] = [
  { ...fish('brine shrimp', 0x3b11, 1074415), message: 1074371 }, // Brine shrimp have hatched overnight in the tank.
  { ...fish('coral', 0x3af9, 1074588), graphics: [0x3af9, 0x3afa, 0x3afb], message: 1074365 }, // A new creature has hatched overnight in the tank.
  { ...fish('full moon fish', 0x3b15, 1074597), message: 1074365 },
  { ...fish('sea horse', 0x3b10, 1074414), message: 1074373 }, // A sea horse has hatched overnight in the tank.
  { ...fish('stripped flake fish', 0x3b0a, 1074595), message: 1074365 },
  { ...fish('stripped sosarian swill', 0x3b0a, 1074594), message: 1074365 },
];
/** The rare colours a hatchling may come in, one time in twenty. */
export const FISH_HUES = [0x1c2, 0x1c3, 0x2a3, 0x47e, 0x51d] as const;

/** An ancient creature's name is the client's, a number from its look: 1117256 more than the graphic (the seastar alone otherwise). */
const ancient = (key: string, graphic: number, cliloc = 1117256 + graphic): AquariumCreature =>
  fish(key, graphic, cliloc);

/**
 * Endless Journey's ancient creatures (Publish 106: "53 fish across five
 * tiers"), each tier opened by Fishing: Common at 50, Uncommon 80, Rare 100,
 * Exceedingly Rare 105 and Exotic 115, as the notes list them.
 */
export interface AncientTier {
  readonly name: string;
  readonly fishing: number;
  readonly creatures: readonly AquariumCreature[];
}
export const ANCIENT_TIERS: readonly AncientTier[] = [
  {
    name: 'Common',
    fishing: 50,
    creatures: [
      ancient('sergeant major', 0xa360),
      ancient('humpback grouper', 0xa363),
      ancient('spotted parrotfish', 0xa364),
      ancient('squirrelfish', 0xa365),
      ancient('black durgeon', 0xa36d),
      ancient('rock beauty', 0xa376),
      ancient('french angelfish', 0xa377),
      ancient('spadefish', 0xa379),
      ancient('arrow crab', 0xa37e),
      ancient('sea urchin', 0xa388),
    ],
  },
  {
    name: 'Uncommon',
    fishing: 80,
    creatures: [
      ancient('moorish idol', 0xa35f),
      ancient('clownfish', 0xa362),
      ancient('clown triggerfish', 0xa36c),
      ancient('yellow boxfish', 0xa371),
      ancient('gray angelfish', 0xa375),
      ancient('spiny lobster', 0xa37a),
      ancient('queen triggerfish', 0xa361),
      ancient('scorpionfish', 0xa36b),
      ancient('beaugregory', 0xa378),
      ancient('horseshoe crab', 0xa380),
    ],
  },
  {
    name: 'Rare',
    fishing: 100,
    creatures: [
      ancient('mantis shrimp', 0xa37d),
      ancient('octopus', 0xa384),
      ancient('fire clam', 0xa385),
      ancient('lions mane jelly', 0xa387),
      ancient('banggai cardinalfish', 0xa367),
      ancient('spotted blue ray', 0xa374),
      ancient('banded coral shrimp', 0xa37b),
      ancient('feather duster', 0xa381),
      ancient('barrel sponge', 0xa38a),
      ancient('tree coral', 0xa38f),
      ancient('blue hermit crab', 0xa37f),
    ],
  },
  {
    name: 'Exceedingly Rare',
    fishing: 105,
    creatures: [
      ancient('pajama cardinalfish', 0xa366),
      ancient('magnificent shrimpgoby', 0xa368),
      ancient('frogfish', 0xa36a),
      ancient('picasso triggerfish', 0xa36e),
      ancient('pygmy seahorse', 0xa372),
      ancient('squid', 0xa383),
      ancient('filefish', 0xa36f),
      ancient('porcupinefish', 0xa370),
      ancient('giant anemone', 0xa386),
      ancient('sea fan', 0xa38c),
      ancient('fire coral', 0xa38b),
    ],
  },
  {
    name: 'Exotic',
    fishing: 115,
    creatures: [
      ancient('elkhorn coral', 0xa38e),
      ancient('leafy sea dragon', 0xa390),
      ancient('hippo tang', 0xa391),
      ancient('chironex jelly', 0xa392),
      ancient('chocolate chip seastar', 0xa395, 1159131),
      ancient('eagle ray', 0xa373),
      ancient('flamingo tongue', 0xa382),
      ancient('staghorn coral', 0xa38d),
      ancient('mandarinfish', 0xa369),
      ancient('orange elephant ear sponge', 0xa389),
      ancient('cleaner shrimp', 0xa37c),
    ],
  },
];
export const ANCIENT_CREATURES: readonly AquariumCreature[] = ANCIENT_TIERS.flatMap(
  (tier) => tier.creatures,
);
export const ALL_CREATURES: readonly AquariumCreature[] = [
  ...NET_CATCH,
  ...HATCHLINGS,
  ...ANCIENT_CREATURES,
];
export const creatureOf = (kind: string | undefined): AquariumCreature | undefined =>
  ALL_CREATURES.find((one) => one.key === kind);

/** A dead creature's look: fish bones. */
export const DEAD_FISH = 0x3b0c;
/** Out of water and out of a bowl, a creature gasps for five minutes, and dies. */
export const GASP_SECONDS = 300;

/**
 * What an aquarium fishing net brings up, by the fisher's Fishing (as the
 * reference servers have it): under 10 nothing ("The creatures are too
 * quick for you!"); else, with a chance of the skill in a hundred, one of
 * the first so many of the catch (a fifth of the skill, at most all twenty),
 * and otherwise a Minoc blue fish. `roll` and `pick` are from 0 up to 1.
 */
export function netCatch(
  fishing: number,
  roll: number,
  pick: number,
): AquariumCreature | undefined {
  if (fishing < 10) return undefined;
  if (fishing / 100 < roll) return NET_CATCH[0];
  const most = Math.max(1, Math.min(NET_CATCH.length, Math.floor(fishing / 5)));
  return NET_CATCH[Math.min(most - 1, Math.floor(pick * most))];
}

/**
 * What an ancient aquarium net brings up: below 50 Fishing what a plain net
 * would; from it, one of the tiers the fisher's skill has opened, each half
 * as likely as the one below it, and one of that tier's creatures. The notes
 * call the tiers by their rarity ("Common" to "Exotic") but give no odds;
 * one reference server draws evenly from everything opened, so that an
 * expert's Exotic catch is likelier than a Common one. `tierRoll` and `pick`
 * are from 0 up to 1.
 */
export function ancientCatch(
  fishing: number,
  roll: number,
  tierRoll: number,
  pick: number,
): AquariumCreature | undefined {
  if (fishing < ANCIENT_TIERS[0]!.fishing) return netCatch(fishing, roll, pick);
  const open = ANCIENT_TIERS.filter((tier) => fishing >= tier.fishing);
  const weights = open.map((_, i) => 1 / 2 ** i);
  const whole = weights.reduce((sum, one) => sum + one, 0);
  let at = tierRoll * whole;
  let tier = open[open.length - 1]!;
  for (let i = 0; i < open.length; i++) {
    if (at < weights[i]!) {
      tier = open[i]!;
      break;
    }
    at -= weights[i]!;
  }
  return tier.creatures[
    Math.min(tier.creatures.length - 1, Math.floor(pick * tier.creatures.length))
  ];
}

// ---- the tanks ---------------------------------------------------------------------------------

/** An aquarium's pieces, from where its deed is aimed: the first holds what is in it. */
export interface AquariumFacing {
  readonly name: string;
  readonly parts: readonly { readonly graphic: number; readonly dx: number; readonly dy: number }[];
}
export interface AquariumType {
  readonly deed: string;
  readonly cliloc: number;
  readonly since: 'ml' | 'ej';
  readonly facings: readonly AquariumFacing[];
}
const at = (graphic: number, dx = 0, dy = 0) => ({ graphic, dx, dy });

/**
 * The tanks: Mondain's Legacy's large aquarium, north and east (1074497,
 * 1074501), and Endless Journey's elegant ones of the carpenters' recipes,
 * the small, the wall mounted and the large, the last two facing south or
 * east as their deeds are used.
 */
export const AQUARIUM_TYPES: readonly AquariumType[] = [
  {
    deed: 'aquarium north deed',
    cliloc: 1074497,
    since: 'ml',
    facings: [{ name: 'North', parts: [at(0x3060), at(0x3061, -1, 0)] }],
  },
  {
    deed: 'aquarium east deed',
    cliloc: 1074501,
    since: 'ml',
    facings: [{ name: 'East', parts: [at(0x3062), at(0x3063, 0, -1)] }],
  },
  {
    deed: 'small elegant aquarium deed',
    cliloc: 1159134,
    since: 'ej',
    facings: [{ name: 'South', parts: [at(0xa3a6)] }],
  },
  {
    deed: 'wall mounted aquarium deed',
    cliloc: 1159135,
    since: 'ej',
    facings: [
      { name: 'South', parts: [at(41909), at(41904, 1, 0), at(41914, -1, 0)] },
      { name: 'East', parts: [at(41924), at(41919, 0, 1), at(41929, 0, -1)] },
    ],
  },
  {
    deed: 'large elegant aquarium deed',
    cliloc: 1159136,
    since: 'ej',
    facings: [
      { name: 'South', parts: [at(41934), at(41940, -1, 0), at(41941, -2, 0), at(41939, 0, -1)] },
      { name: 'East', parts: [at(41942), at(41947, -1, 0), at(41948, 0, -1), at(41949, 0, -2)] },
    ],
  },
];
export const aquariumTypeOf = (deed: string | undefined): AquariumType | undefined =>
  AQUARIUM_TYPES.find((one) => one.deed === deed);

/** Thirty things at most, creatures and decorations together. */
export const MOST_ITEMS = 30;
/** The tank is looked at once a day, and alternate days count (the uo.com page: "every 2 days"). */
export const EVALUATION_SECONDS = 86_400;
/** An aquarium flake sphere keeps it seven days. */
export const VACATION_DAYS = 7;

/** The five states of each, worst first, and the client's words for them. */
export const FOOD = { dead: 0, starving: 1, hungry: 2, full: 3, overfed: 4 } as const;
export const WATER = { dead: 0, dying: 1, unhealthy: 2, healthy: 3, strong: 4 } as const;
export const foodWords = (state: number): number =>
  state === FOOD.full ? 1074240 : state === FOOD.overfed ? 1074239 : 1074236 + state;
export const waterWords = (state: number): number => 1074242 + state;

/** How it stands for one of food and water: its state, what keeps it so, what makes it better, and how much was given since the last evaluation. */
export interface Tending {
  state: number;
  maintain: number;
  improve: number;
  added: number;
}

/** How many live creatures it may keep: thirty, less the shortfall of its food and water raised to the power 1.75. */
export function mostLive(food: number, water: number): number {
  const short =
    (food === FOOD.overfed ? 1 : FOOD.full - food) + (WATER.strong - Math.min(WATER.strong, water));
  return MOST_ITEMS - Math.floor(Math.pow(Math.max(0, short), 1.75));
}

/**
 * The day's reckoning of food: too little drops it a state, enough to
 * improve raises it, and the next day's needs are drawn (`roll` from 0 up to
 * 1): what maintains it is its state's distance from overfed and one more,
 * or one more again; what improves it two more than that (nothing once
 * overfed).
 */
export function nextFood(food: Tending, roll: number): Tending {
  let state = food.state;
  if (food.added < food.maintain) state = Math.max(0, state - 1);
  else if (food.added >= food.improve) state = Math.min(FOOD.overfed, state + 1);
  const maintain = FOOD.overfed + 1 - state + Math.floor(roll * 2);
  return { state, maintain, improve: state === FOOD.overfed ? 0 : maintain + 2, added: 0 };
}
/** The same of water, one more to maintain, and nothing to improve once strong. */
export function nextWater(water: Tending, roll: number): Tending {
  let state = water.state;
  if (water.added < water.maintain) state = Math.max(0, state - 1);
  else if (water.added >= water.improve) state = Math.min(WATER.strong, state + 1);
  const maintain = WATER.strong + 2 - state + Math.floor(roll * 2);
  return { state, maintain, improve: state === WATER.strong ? 0 : maintain + 2, added: 0 };
}
/** A new tank's: full and strong, its first needs drawn (food one or two, improved by one or two more; water one to three). */
export const newFood = (roll: number, roll2: number): Tending => {
  const maintain = 1 + Math.floor(roll * 2);
  return { state: FOOD.full, maintain, improve: maintain + 1 + Math.floor(roll2 * 2), added: 0 };
};
export const newWater = (roll: number): Tending => ({
  state: WATER.strong,
  maintain: 1 + Math.floor(roll * 3),
  improve: 0,
  added: 0,
});

/**
 * The rewards a tank kept with live creatures gives at its reckoning, of
 * nine decorations: the more creatures, the further down the list it may
 * draw (the creatures' share of thirty of it).
 */
export const DECORATIONS: readonly { key: string; graphic: number; cliloc: number }[] = [
  { key: 'fish bones', graphic: 0x3b0c, cliloc: 1074601 },
  { key: 'waterlogged boots', graphic: 0x1711, cliloc: 1074364 },
  { key: 'captain blackhearts fishing pole', graphic: 0x0dc0, cliloc: 1074571 },
  { key: 'craftys fishing hat', graphic: 0x1713, cliloc: 1074572 },
  { key: 'aquarium fishing net', graphic: 0x0dc8, cliloc: 1074463 },
  { key: 'aquarium message', graphic: 0x099f, cliloc: 1073894 },
  { key: 'island statue', graphic: 0x3b0f, cliloc: 1074600 },
  { key: 'aquarium shell', graphic: 0x3b12, cliloc: 1074598 },
  { key: 'toy boat', graphic: 0x14f4, cliloc: 1074363 },
];
export function rewardOf(live: number, pick: number): (typeof DECORATIONS)[number] {
  const most = Math.floor((live / MOST_ITEMS) * DECORATIONS.length);
  const at = most <= 0 ? 0 : Math.floor(pick * most);
  return DECORATIONS[Math.min(DECORATIONS.length - 1, at)]!;
}

// ---- the elegant aquariums' recipes (Publish 106) ---------------------------------------------------

const BOARDS = [0x1bd7];
const SAND = [0x423a];
const GLASS = [0x4b80];
const LIVE_ROCK = [0xa3e9];
/**
 * The carpenter's elegant aquariums, of recipes 153 to 155 sold by the
 * fisherman for 375,000, 750,000 and 1,250,000 ("craftables from the
 * Carpentry Skill by GM Carpenters", the notes' amounts): never exceptional.
 */
export const AQUARIUM_RECIPES: readonly Recipe[] = (
  [
    ['small elegant aquarium deed', 153, 20, 2, 5, 1],
    ['wall mounted aquarium deed', 154, 50, 4, 10, 3],
    ['large elegant aquarium deed', 155, 100, 8, 20, 5],
  ] as const
).map(([label, recipe, boards, glass, sand, rock]): Recipe => ({
  label,
  graphic: 0x14f0,
  group: 'Add-ons',
  skill: [100, 160],
  needs: [
    { label: 'board', graphics: BOARDS, amount: boards },
    { label: 'workable glass', graphics: GLASS, amount: glass },
    { label: 'sand', graphics: SAND, amount: sand },
    { label: 'live rock', graphics: LIVE_ROCK, amount: rock },
  ],
  alsoSkills: [],
  all: false,
  plain: true,
  since: 'ej',
  recipe,
}));
/** What the fisherman asks for each recipe scroll. */
export const AQUARIUM_RECIPE_PRICES: readonly (readonly [recipe: number, price: number])[] = [
  [153, 375000],
  [154, 750000],
  [155, 1250000],
];
