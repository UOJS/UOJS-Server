import type { EraKey } from '@uojs/server/scripting';

/**
 * The recipe scrolls: Mondain's Legacy's, Stygian Abyss's one (the bowl of
 * rotworm stew, 500, which Jaacar gives for "Bad Company" in his reward box)
 * High Seas' blackrock stew (604, Salis's, game/features/dish-best-served-cold/index.ts)
 * and Time of Legends' twenty tailor's of the Valley of Eodon (560 to 566,
 * 570 to 577 and 580 to 584, which its creatures carry, game/features/valley-of-eodon/index.ts): what each
 * teaches, by its number.
 *
 * Each of these things is made only by one who has learnt it, from a recipe
 * scroll (crafting/recipe-scroll.ts) or, for the bone machete, from Jamal at the
 * end of "Eureka!" (quests/ml-by-hand.ts). The content folder marks each
 * recipe with its scroll's number (`recipe`); what is learnt is kept among a
 * player's `recipes` by the label the trades list it under, so the bone
 * machete learnt from Jamal and the one learnt from a scroll are the same.
 *
 * Mondain's Legacy's scrolls come only in the Heartwood craftsmen's
 * satchels, each trade's from its own pool (`SATCHEL_RECIPES`): no vendor
 * sells one, and no creature carries one. Stygian Abyss's comes only in
 * Jaacar's box (crafting/sa-crafting.ts).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface RecipeScrollKind {
  /** The scroll's number. */
  readonly id: number;
  /** The trade it is of, by the name the content folder has it under. */
  readonly trade: string;
  /** What it makes, by the label its trade lists it under: what is kept among a player's `recipes`. */
  readonly label: string;
  /** The client's words for what it makes, as the scroll names it. */
  readonly cliloc: number;
  /** The expansion that brought it: Mondain's Legacy, or a later one. */
  readonly since: EraKey;
}

const ROWS: readonly (readonly [number, string, string, number])[] = [
  [100, 'Carpentry', 'warrior statue south deed', 1072887],
  [101, 'Carpentry', 'warrior statue east deed', 1072888],
  [102, 'Carpentry', 'squirrel statue south deed', 1072884],
  [103, 'Carpentry', 'squirrel statue east deed', 1073398],
  [104, 'Carpentry', 'acid proof rope', 1074886],
  [105, 'Carpentry', 'ornate elven chair', 1072870],
  [106, 'Carpentry', 'arcane book shelf deed south', 1072871],
  [107, 'Carpentry', 'arcane book shelf deed east', 1073371],
  [108, 'Carpentry', 'ornate elven chest south deed', 1072862],
  [109, 'Carpentry', 'elven dresser deed south', 1072864],
  [110, 'Carpentry', 'elven dresser deed east', 1073388],
  [111, 'Carpentry', 'fancy elven armoire', 1072866],
  [112, 'Carpentry', 'arcanists wild staff', 1073549],
  [113, 'Carpentry', 'ancient wild staff', 1073550],
  [114, 'Carpentry', 'thorned wild staff', 1073551],
  [115, 'Carpentry', 'hardened wild staff', 1073552],
  [116, 'Carpentry', 'tall elven bed south deed', 1072858],
  [117, 'Carpentry', 'tall elven bed east deed', 1072859],
  [118, 'Masonry', 'stone anvil south deed', 1072876],
  [119, 'Masonry', 'stone anvil east deed', 1073392],
  [120, 'Carpentry', 'ornate elven chest east deed', 1073383],
  [150, 'Carpentry', 'phantom staff', 1072919],
  [151, 'Carpentry', 'ironwood crown', 1072924],
  [152, 'Carpentry', 'bramble coat', 1072925],
  [200, 'BowFletching', 'barbed longbow', 1073505],
  [201, 'BowFletching', 'slayer longbow', 1073506],
  [202, 'BowFletching', 'frozen longbow', 1073507],
  [203, 'BowFletching', 'longbow of might', 1073508],
  [204, 'BowFletching', 'rangers shortbow', 1073509],
  [205, 'BowFletching', 'lightweight shortbow', 1073510],
  [206, 'BowFletching', 'mystical shortbow', 1073511],
  [207, 'BowFletching', 'assassins shortbow', 1073512],
  [250, 'BowFletching', 'blight gripped longbow', 1072907],
  [251, 'BowFletching', 'faerie fire', 1072908],
  [252, 'BowFletching', 'silvanis feywood bow', 1072955],
  [253, 'BowFletching', 'mischief maker', 1072910],
  [254, 'BowFletching', 'the night reaper', 1072912],
  [300, 'Blacksmithy', 'true spellblade', 1073513],
  [301, 'Blacksmithy', 'icy spellblade', 1073514],
  [302, 'Blacksmithy', 'fiery spellblade', 1073515],
  [303, 'Blacksmithy', 'spellblade of defense', 1073516],
  [304, 'Blacksmithy', 'true assassin spike', 1073517],
  [305, 'Blacksmithy', 'charged assassin spike', 1073518],
  [306, 'Blacksmithy', 'magekiller assassin spike', 1073519],
  [307, 'Blacksmithy', 'wounding assassin spike', 1073520],
  [308, 'Blacksmithy', 'true leafblade', 1073521],
  [309, 'Blacksmithy', 'luckblade', 1073522],
  [310, 'Blacksmithy', 'magekiller leafblade', 1073523],
  [311, 'Blacksmithy', 'leafblade of ease', 1073524],
  [312, 'Blacksmithy', 'knights war cleaver', 1073525],
  [313, 'Blacksmithy', 'butchers war cleaver', 1073526],
  [314, 'Blacksmithy', 'serrated war cleaver', 1073527],
  [315, 'Blacksmithy', 'true war cleaver', 1073528],
  [316, 'Blacksmithy', 'adventurers machete', 1073533],
  [317, 'Blacksmithy', 'orcish machete', 1073534],
  [318, 'Blacksmithy', 'machete of defense', 1073535],
  [319, 'Blacksmithy', 'diseased machete', 1073536],
  [320, 'Blacksmithy', 'runesabre', 1073537],
  [321, 'Blacksmithy', 'mages rune blade', 1073538],
  [322, 'Blacksmithy', 'rune blade of knowledge', 1073539],
  [323, 'Blacksmithy', 'corrupted rune blade', 1073540],
  [324, 'Blacksmithy', 'true radiant scimitar', 1073541],
  [325, 'Blacksmithy', 'darkglow scimitar', 1073542],
  [326, 'Blacksmithy', 'icy scimitar', 1073543],
  [327, 'Blacksmithy', 'twinkling scimitar', 1073544],
  [328, 'Blacksmithy', 'guardian axe', 1073545],
  [329, 'Blacksmithy', 'singing axe', 1073546],
  [330, 'Blacksmithy', 'thundering axe', 1073547],
  [331, 'Blacksmithy', 'heavy ornate axe', 1073548],
  [332, 'Blacksmithy', 'ruby mace', 1073529],
  [333, 'Blacksmithy', 'emerald mace', 1073530],
  [334, 'Blacksmithy', 'sapphire mace', 1073531],
  [335, 'Blacksmithy', 'silver etched mace', 1073532],
  [336, 'Blacksmithy', 'bone machete', 1020526],
  [350, 'Blacksmithy', 'rune carving knife', 1072915],
  [351, 'Blacksmithy', 'cold forged blade', 1072916],
  [352, 'Blacksmithy', 'overseer sundered blade', 1072920],
  [353, 'Blacksmithy', 'luminous rune blade', 1072922],
  [354, 'Blacksmithy', 'shard thrasher', 1072918],
  [400, 'Alchemy', 'invisibility potion', 1074860],
  [401, 'Alchemy', 'darkglow potion', 1072943],
  [402, 'Alchemy', 'parasitic potion', 1072942],
  [450, 'Tinkering', 'essence of battle', 1072935],
  [451, 'Tinkering', 'pendant of the magi', 1072937],
  [452, 'Tinkering', 'resilient bracer', 1072933],
  [453, 'Inscription', 'scrappers compendium', 1072940],
  [454, 'Alchemy', 'hovering wisp', 1072881],
  [501, 'Tailoring', 'elven quiver', 1032657],
  [502, 'Tailoring', 'quiver of fire', 1073109],
  [503, 'Tailoring', 'quiver of ice', 1073110],
  [504, 'Tailoring', 'quiver of blight', 1073111],
  [505, 'Tailoring', 'quiver of lightning', 1073112],
  [550, 'Tailoring', 'song woven mantle', 1072931],
  [551, 'Tailoring', 'spell woven britches', 1072929],
  [552, 'Tailoring', 'stitchers mittens', 1072932],
];
/** Stygian Abyss's. */
const SA_ROWS: readonly (readonly [number, string, string, number])[] = [
  [500, 'Cooking', 'bowl of rotworm stew', 1031706],
];
/** High Seas' blackrock stew, which Salis gives for "A Dish Best Served Cold" (Publish 69, game/features/dish-best-served-cold/index.ts). */
const HS_ROWS: readonly (readonly [number, string, string, number])[] = [
  [604, 'Cooking', 'bowl of blackrock stew', 1115752],
];
/**
 * Time of Legends' of the Valley of Eodon, which its creatures carry (game/features/valley-of-eodon/index.ts): "New crafting
 * recipes are available that will allow tailors to craft" the jester shoes, chef's toque, kilts,
 * flowered dress and evening gown and the tiger pelt armour (Publish 90), and "Dragon Turtle Armor
 * crafting recipes are now available as drops from creatures in the Valley of Eodon" (Publish 91).
 */
const TOL_ROWS: readonly (readonly [number, string, string, number])[] = [
  [560, 'Tailoring', 'jester shoes', 1109617],
  [561, 'Tailoring', 'chefs toque', 1109618],
  [562, 'Tailoring', 'guilded kilt', 1109619],
  [563, 'Tailoring', 'checkered kilt', 1109620],
  [564, 'Tailoring', 'fancy kilt', 1109621],
  [565, 'Tailoring', 'flowered dress', 1109622],
  [566, 'Tailoring', 'evening gown', 1109625],
  [570, 'Tailoring', 'tiger pelt chest', 1109626],
  [571, 'Tailoring', 'tiger pelt collar', 1109633],
  [572, 'Tailoring', 'tiger pelt helm', 1109632],
  [573, 'Tailoring', 'tiger pelt legs', 1109628],
  [574, 'Tailoring', 'tiger pelt shorts', 1109629],
  [575, 'Tailoring', 'tiger pelt bustier', 1109627],
  [576, 'Tailoring', 'tiger pelt long skirt', 1109630],
  [577, 'Tailoring', 'tiger pelt skirt', 1109631],
  [580, 'Tailoring', 'dragon turtle hide arms', 1109638],
  [581, 'Tailoring', 'dragon turtle hide chest', 1109634],
  [582, 'Tailoring', 'dragon turtle hide helm', 1109637],
  [583, 'Tailoring', 'dragon turtle hide legs', 1109636],
  [584, 'Tailoring', 'dragon turtle hide bustier', 1109635],
];
/**
 * Time of Legends' of the bulk orders' rewards (game/features/bulk-orders/index.ts): the tinker's Kotl black rod, Dr.
 * Spector's lenses and Kotl automaton head (Publish 95), the cook's gingerbread cookie and the
 * scribe's runic atlas (Publish 96: "Added the gingerbread cookie recipe to the cooking BOD
 * rewards", "Added the runic atlas recipe to the inscription BOD rewards").
 */
const BOD_ROWS: readonly (readonly [number, string, string, number])[] = [
  [170, 'Carpentry', 'kotl black rod', 1156990],
  [457, 'Tinkering', 'dr spectors lenses', 1156991],
  [458, 'Tinkering', 'kotl automaton head', 1156998],
  [599, 'Cooking', 'ginger bread cookie', 1031233],
  [800, 'Inscription', 'runic atlas', 1156443],
];
/**
 * Time of Legends' of Doom's rework (Publish 96, game/features/doom/rework.ts): the Gauntlet gives one of the
 * four as a reward, each made of an old Doom artifact and the blood of the Dark Father.
 */
const DOOM_ROWS: readonly (readonly [number, string, string, number])[] = [
  [355, 'Blacksmithy', 'britches of warding', 1157345],
  [356, 'Blacksmithy', 'gloves of feudal grip', 1157349],
  [456, 'Tinkering', 'bracelet of primal consumption', 1157350],
  [585, 'Tailoring', 'cuffs of the archmage', 1157348],
];
/**
 * Endless Journey's of the Black Market (Publish 110, game/features/rising-tide/index.ts): the carpenter's pirate shield, 50,000
 * doubloons.
 */
const RISING_TIDE_ROWS: readonly (readonly [number, string, string, number])[] = [
  [172, 'Carpentry', 'pirate shield', 1159585],
];
/**
 * Endless Journey's of astronomy and the Krampus encounter: the telescope
 * (Publish 101, Willebrord's reward for a discovery, game/features/astronomy/index.ts); the
 * minions' hat, boots and talons and earrings (Publish 103), the three
 * whips (Publish 107) and the shield orb (Publish 111), Krampus's
 * (game/features/krampus/index.ts).
 */
const EJ_ROWS: readonly (readonly [number, string, string, number])[] = [
  [465, 'Tinkering', 'personal telescope', 1125284],
  [586, 'Tailoring', 'krampus minion hat', 1125639],
  [587, 'Tailoring', 'krampus minion boots', 1125637],
  [588, 'Tailoring', 'krampus minion talons', 1125644],
  [463, 'Tinkering', 'krampus minion earrings', 1125645],
  [466, 'Tinkering', 'barbed whip', 1159281],
  [467, 'Tinkering', 'spiked whip', 1159282],
  [468, 'Tinkering', 'bladed whip', 1159283],
  [357, 'Blacksmithy', 'shield orb', 1126890],
];
/**
 * Endless Journey's of Forsaken Foes (Publish 106, game/features/forsaken-foes/index.ts): the tailor's belts, collars, cowls
 * and hoods, the plain ones dropped by Scalis, Corgul and Charybdis and the named ones sold at the
 * Fellowship Shop; and the carpenter's elegant aquariums (Publish 106: "Recipes can be purchased from an
 * NPC Fisher", game/features/aquariums/index.ts).
 */
const FORSAKEN_FOES_ROWS: readonly (readonly [number, string, string, number])[] = [
  [1100, 'Tailoring', 'mace belt', 1159208],
  [1101, 'Tailoring', 'sword belt', 1159209],
  [1102, 'Tailoring', 'dagger belt', 1159210],
  [1103, 'Tailoring', 'elegant collar', 1159224],
  [1104, 'Tailoring', 'crimson mace belt', 1159211],
  [1105, 'Tailoring', 'crimson sword belt', 1159212],
  [1106, 'Tailoring', 'crimson dagger belt', 1159213],
  [1107, 'Tailoring', 'elegant collar of fortune', 1159225],
  [1108, 'Tailoring', 'assassins cowl', 1159226],
  [1109, 'Tailoring', 'mages hood', 1159227],
  [1110, 'Tailoring', 'cowl of the mace and shield', 1159228],
  [1111, 'Tailoring', 'mages hood of scholarly insight', 1159229],
  [153, 'Carpentry', 'small elegant aquarium deed', 1159134],
  [154, 'Carpentry', 'wall mounted aquarium deed', 1159135],
  [155, 'Carpentry', 'large elegant aquarium deed', 1159136],
];
/** Forsaken Foes' tailoring recipes, by number. */
export const FORSAKEN_FOES_RECIPES: readonly number[] = FORSAKEN_FOES_ROWS.map(([id]) => id).filter(
  (id) => id >= 1100,
);
/**
 * Time of Legends' of the 2015 holiday gift (Publish 91, game/features/holiday-gifts/index.ts): the dark, milk and white
 * chocolate nutcrackers, "wrapped in gold foil".
 */
const HOLIDAY_ROWS: readonly (readonly [number, string, string, number])[] = [
  [600, 'Cooking', 'dark chocolate nutcracker', 1156390],
  [601, 'Cooking', 'milk chocolate nutcracker', 1156391],
  [602, 'Cooking', 'white chocolate nutcracker', 1156392],
];
/**
 * Endless Journey's of the Huntmaster's Challenge (game/features/huntmaster/index.ts gives each for a point): the barbecue's
 * hamburger, hot dog and sausage (Publish 102), and grilled serpent steak, BBQ dino ribs and waku
 * chicken (Publish 106).
 */
const HUNT_ROWS: readonly (readonly [number, string, string, number])[] = [
  [605, 'Cooking', 'hamburger', 1125202],
  [606, 'Cooking', 'hot dog', 1125200],
  [607, 'Cooking', 'cookable sausage', 1125198],
  [608, 'Cooking', 'grilled serpent steak', 1159197],
  [609, 'Cooking', 'bbq dino ribs', 1159198],
  [610, 'Cooking', 'waku chicken', 1159199],
];
/** The Huntmaster's barbecue recipe scrolls, by number. */
export const HUNT_RECIPES: readonly number[] = HUNT_ROWS.map(([id]) => id);
/** The holiday gift's nutcracker recipes, by number. */
export const NUTCRACKER_RECIPES: readonly number[] = HOLIDAY_ROWS.map(([id]) => id);
/** The bulk orders' recipe scrolls, by number. */
export const BOD_RECIPES: readonly number[] = BOD_ROWS.map(([id]) => id);

/** The Valley of Eodon's recipe scrolls, by number (game/features/valley-of-eodon/index.ts deals them). */
export const EODON_RECIPES: readonly number[] = TOL_ROWS.map(([id]) => id);

/** Every recipe scroll, by number: Mondain's Legacy's 95, Stygian Abyss's one and Time of Legends' twenty of the Valley of Eodon, five of the bulk orders and four of Doom's rework. */
export const RECIPE_SCROLLS: ReadonlyMap<number, RecipeScrollKind> = new Map([
  ...ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'ml' as EraKey }] as const,
  ),
  ...SA_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'sa' as EraKey }] as const,
  ),
  ...HS_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'hs' as EraKey }] as const,
  ),
  ...TOL_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'tol' as EraKey }] as const,
  ),
  ...BOD_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'tol' as EraKey }] as const,
  ),
  ...DOOM_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'tol' as EraKey }] as const,
  ),
  ...HOLIDAY_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'tol' as EraKey }] as const,
  ),
  ...HUNT_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'ej' as EraKey }] as const,
  ),
  ...RISING_TIDE_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'ej' as EraKey }] as const,
  ),
  ...EJ_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'ej' as EraKey }] as const,
  ),
  ...FORSAKEN_FOES_ROWS.map(
    ([id, trade, label, cliloc]) =>
      [id, { id, trade, label, cliloc, since: 'ej' as EraKey }] as const,
  ),
]);

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/**
 * What each craftsman's satchel may hold a scroll of, by the satchel's kind:
 * the alchemist's three potions (and the hovering wisp, which no scroll was
 * asked for from Endless Journey on: Publish 103), every one of the fletcher's, the
 * tailor's, the smith's and the carpenter's (the stonemason's two anvils
 * among the carpenter's), and the tinker's three jewels with the scribe's
 * Scrapper's Compendium.
 */
export const SATCHEL_RECIPES: Readonly<Record<string, readonly number[]>> = {
  'alchemist craftsman satchel': [400, 401, 402, 454],
  'fletcher craftsman satchel': [...range(200, 207), ...range(250, 254)],
  'tailors craftsman satchel': [...range(501, 505), ...range(550, 552)],
  'smiths craftsman satchel': [...range(300, 336), ...range(350, 354)],
  'tinkers craftsman satchel': [450, 451, 452, 453],
  'carpenters craftsman satchel': [...range(100, 120), 150, 151, 152],
};

/** A greater recipe, one of the artifacts made of a peerless boss's parts: a number whose last two figures are 50 or more. */
export const isGreater = (id: number): boolean => id % 100 >= 50;

/**
 * The scroll a satchel holds of a pool, if any. The tinker's holds one of
 * its four one time in a hundred. Any other: of a pool with greater recipes
 * and lesser, a greater one a time in a hundred and a lesser one 32 times;
 * of lesser alone, one 33 times in a hundred; of greater alone, one a time in
 * a hundred. `roll` is a number from 0 up to 1, `pick` one from 0 up to 1 for
 * which of them.
 */
export function satchelRecipe(
  satchel: string,
  pool: readonly number[],
  roll: number,
  pick: number,
): number | undefined {
  const of = (list: readonly number[]): number | undefined =>
    list[Math.min(list.length - 1, Math.floor(pick * list.length))];
  if (pool.length === 0) return undefined;
  if (satchel === 'tinkers craftsman satchel') return roll < 0.01 ? of(pool) : undefined;
  const greater = pool.filter(isGreater);
  const lesser = pool.filter((id) => !isGreater(id));
  if (greater.length === 0) return roll <= 0.33 ? of(lesser) : undefined;
  if (lesser.length === 0) return roll <= 0.01 ? of(greater) : undefined;
  if (roll <= 0.01) return of(greater);
  if (roll <= 0.33) return of(lesser);
  return undefined;
}
