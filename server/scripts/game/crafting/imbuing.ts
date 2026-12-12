import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import {
  Sheet,
  categoriesWindow,
  previews,
  valueConfirm,
  windowKind,
  type Art,
} from '../_ui/index.ts';
import { lastingOf, relast } from '../combat/_condition.ts';
import { JEWELS, SA_JEWELS } from '../items/_loot-arms.ts';
import { leechCap } from '../items/_sa-properties.ts';
import { WAND_KINDS } from '../magic/wands.ts';
import { ESSENCES } from './imbuing-items.ts';
import { SAPPHIRE_LOOKS } from './_gem-jewels.ts';
import { KORPRE, PATHS, voidDrops, voidOf } from '../features/void-plague/_data.ts';
import type { SoulForges } from './soul-forges.ts';
import {
  CATEGORIES,
  CHANCE_NUMBERS,
  ESSENCE,
  GAIN_TIMES,
  IMBUABLE,
  IMBUABLE_BY_ID,
  IMBUABLE_BY_KEY,
  MAX_PROPERTIES,
  RELIC,
  RESIDUE,
  amounts,
  categoriesOf,
  gainRange,
  intensityOf,
  maxOf,
  maxWeight,
  offeredIn,
  propertyCount,
  propertyTrueWeight,
  propertyWeight,
  replacedBy,
  successChance,
  totalWeight,
  unravelOf,
  unravelRoll,
  valueOf,
  type Category,
  type Holding,
  type Imbuable,
  type ImbueSort,
} from './_imbuing.ts';

/**
 * Imbuing, from Stygian Abyss on: the artificer's skill. At a soul forge
 * (soul-forges.ts) an artificer gives a thing made by a craftsman a magic
 * property of their choosing, or unravels a magic thing into the
 * ingredients imbuing takes.
 *
 * Used from the skill list it opens the imbuing menu (the client's words
 * throughout): Imbue Item (a thing, then a property, then its intensity),
 * Reimbue Last (the same property at the same intensity on the same thing),
 * Imbue Last Item (the same thing, choosing again), Imbue Last Property (the
 * same property on another thing), Unravel Item and Unravel Container.
 *
 * What may be imbued: a weapon (melee or missile, thrown ones among the
 * missiles), a piece of armour or a shield, a ring or a bracelet, in the
 * pack, not blessed, not an artifact, not a faction's, not a gargoyle's wing
 * armour, and made by a craftsman, but for wands and silver rings and
 * bracelets, which may be imbued as found, and the surge shield, the one
 * artifact Publish 67 calls imbuable. Each sort is offered what it
 * could have (_imbuing.ts): a weapon its hit spells and slayers, a jewel its
 * skills by group, armour its resistances and stats, and so on. A Brittle
 * thing is never offered Durability (Publish 67: "Brittle items can no
 * longer have Durability imbued", 1149799).
 *
 * A thing holds at most five properties, and at most a weight of 450, 50 more
 * if it is exceptional, 50 more for a bow, 100 more for a two-handed melee
 * weapon (not for a thrown one), and 500 for a jewel: each property weighs
 * its intensity times its own weight (Hit Chance Increase 1.3, Night Sight
 * 0.5). A new hit area spell replaces the old, a hit spell another, a slayer
 * another, a skill another of its group; the same property is set anew; a
 * resistance replaces what the making gave of it. Self Repair is lost to the
 * first imbuing.
 *
 * The chance: by the artificer's Imbuing, the thing's weight with the new
 * property, a jewel being harder, and the forge's bonus (the Royal City's
 * two in a hundred, the Queen's six for her nobles); a gargoyle's numbers
 * are its own (_imbuing.ts). It is shown before the attempt. Success takes
 * the gem, the basic ingredient and, above nine tenths of the property's
 * most, the special one; failure only the basic ingredient. Each try teaches
 * Imbuing while the thing has been imbued fewer than twenty times. A thing
 * imbued says so in its tooltip ("(Imbued)"), and can no longer be
 * unravelled ("The magic in that item has been weakened due to either low
 * durability or the imbuing process", the client's words), nor made arcane.
 *
 * Unravelling destroys a magic thing for its weight in ingredients: magical
 * residue below 200, enchanted essence below 480 (45 Imbuing), a relic
 * fragment from 480 (95 Imbuing). A container is unravelled whole, each
 * thing in it that may be. From the expansion on Item Identification says
 * what a thing would unravel into (the expansion's own account: "Item
 * Identification will allow a Merchant who is also an Artificer" to know it).
 *
 * The ingredients (game/crafting/imbuing-items.ts) come from Ter Mur's creatures:
 * the renowned a fire ruby, white pearl, blue diamond and turquoise each half
 * the time, spiders their carapace and ichor, wolves their eyes, the Abyss's
 * fairies and wisps faery dust, bouras their pelts, silver serpents on Ter
 * Mur their skin, sliths their tongues, raptors their teeth, fire daemons
 * their claws, goblins their blood, lava elementals their crust, undead
 * guardians and Niporailem undying flesh, ore elementals crystalline
 * blackrock; and each of the Abyss's mini-champions its own essence ("Each
 * mini-champ drops an imbuing ingredient of Gargoyle virtue/principle
 * essences", Publish 60), the Cavern of the Discarded's ratmen the
 * crafting ingredients, five times in a hundred; the Void Plague's
 * creatures void orbs (game/features/void-plague/index.ts). Fairy dragons' fey wings and the
 * ratmen's lodestone come too, though nothing used them in the expansion's
 * years. None of it before the expansion.
 *
 * Offered as "imbuing": what the API and the panel read (the table, a
 * thing's state), staff's reset of a thing's times imbued, and Item
 * Identification's say. Told: `imbuing.imbued`, `imbuing.failed` and
 * `imbuing.unravelled`.
 */

const LABEL = 0x7fff;
const [ICE, GREEN, YELLOW, DARK_YELLOW, RED] = [0x481, 0x41, 0x36, 0x2e, 0x26];
/** One kind for every imbuing window: showing one closes the last. */
const WINDOW = windowKind(0x494d, import.meta.url, 'imbuing');
const SOUND_SUCCESS = 0x1eb;
const SOUND_FAIL = 0x1e4;

/** A ring's and a bracelet's looks: the only jewels that take imbuing. */
const RINGS_BRACELETS = new Set([...JEWELS, ...SA_JEWELS]);
/** Silver rings and bracelets, imbued though no craftsman made them. */
const SILVER = new Set([0x1f09, 0x1f06]);
/** A gargoyle's wing armour, leather and cloth: never imbued. */
const WINGS = new Set([0x457e, 0x457f, 0x45a4, 0x45a5]);
/** The layers of worn jewellery and of hats, which may be unravelled. */
const JEWEL_LAYERS = new Set([8, 10, 14, 18]);
const HELM = 6;

/** The client's words for each ingredient's name. */
const NAMES: Readonly<Record<string, number>> = {
  [RESIDUE]: 1031697,
  [ESSENCE]: 1031698,
  [RELIC]: 1031699,
  tourmaline: 1023864,
  ruby: 1023859,
  diamond: 1023878,
  sapphire: 1023857,
  citrine: 1023861,
  emerald: 1023856,
  'star sapphire': 1023855,
  amethyst: 1023862,
  amber: 1023877,
  turquoise: 1032691,
  'white pearl': 1032694,
  'fire ruby': 1032695,
  'blue diamond': 1032696,
  'parasitic plant': 1032688,
  'luminescent fungi': 1032689,
  'crystalline blackrock': 1077568,
  'boura pelt': 1113355,
  'seed of renewal': 1113345,
  'chaga mushroom': 1113356,
  'crystal shards': 1113347,
  'bottle ichor': 1113361,
  'reflective wolf eye': 1113362,
  'faery dust': 1113358,
  'silver snake skin': 1113357,
  'arcanic rune stone': 1113352,
  'slith tongue': 1113359,
  'void orb': 1113354,
  'raptor teeth': 1113360,
  'spider carapace': 1113329,
  'daemon claw': 1113330,
  'vial of vitriol': 1113331,
  'goblin blood': 1113335,
  'lava serpent crust': 1113336,
  'undying flesh': 1113337,
  'crushed glass': 1113351,
  'powdered iron': 1113353,
  'elven fletching': 1113346,
  'delicate scales': 1113349,
  ...Object.fromEntries(ESSENCES.map(([kind, cliloc]) => [kind, cliloc])),
};

/** The menu's category buttons, by the game's numbers. */
const CATEGORY_BUTTONS: Readonly<Record<Category, number>> = {
  casting: 10001,
  combat: 10002,
  misc: 10003,
  resists: 10004,
  stats: 10005,
  hitArea: 10006,
  hitEffects: 10007,
  slayers: 10008,
  superSlayers: 10009,
  skills1: 10010,
  skills2: 10011,
  skills3: 10012,
  skills4: 10013,
  skills5: 10014,
  ranged: 10015,
};

// ---- creatures' drops ----------------------------------------------------------

/** What creatures carry for Imbuing: their kinds, how likely, and what; each of `items` rolled apart, or one of them. */
interface Drop {
  kinds: readonly string[];
  chance: number;
  items: readonly string[];
  /** One of the items, not each. */
  one?: true;
  /** Only on Ter Mur, or only in the Abyss. */
  where?: 'ter mur' | 'abyss';
}
const GOBLINS = [
  'greengoblin',
  'greengoblinalchemist',
  'greengoblinscout',
  'graygoblin',
  'graygoblinkeeper',
  'graygoblinmage',
];
const ENSLAVED = [
  'enslavedgoblinkeeper',
  'enslavedgoblinmage',
  'enslavedgoblinscout',
  'enslavedgraygoblin',
  'enslavedgreengoblin',
  'enslavedgreengoblinalchemist',
];
const ORE_ELEMENTALS = [
  'agapiteelemental',
  'bronzeelemental',
  'copperelemental',
  'goldenelemental',
  'shadowironelemental',
  'valoriteelemental',
  'veriteelemental',
];
export const GEMS = ['fire ruby', 'white pearl', 'blue diamond', 'turquoise'] as const;
export const DROPS: readonly Drop[] = [
  { kinds: ['trapdoorspider'], chance: 0.05, items: ['spider carapace'] },
  { kinds: ['wolfspider', 'sentinelspider'], chance: 0.15, items: ['bottle ichor'] },
  { kinds: ['navrey'], chance: 0.5, items: ['bottle ichor', 'spider carapace'] },
  { kinds: ['clanssw', 'leatherwolf'], chance: 0.2, items: ['reflective wolf eye'] },
  {
    kinds: ['fairydragon', 'pixie', 'sapixie', 'wisp', 'darkwisp'],
    chance: 0.25,
    items: ['faery dust'],
    where: 'abyss',
  },
  // A fairy dragon's wings, which have no use in Stygian Abyss's years.
  { kinds: ['fairydragon'], chance: 0.25, items: ['fey wings'], where: 'abyss' },
  { kinds: ['ruddyboura', 'lowlandboura'], chance: 0.05, items: ['boura pelt'] },
  { kinds: ['highplainsboura'], chance: 1, items: ['boura pelt'] },
  { kinds: ['silverserpent'], chance: 0.1, items: ['silver snake skin'], where: 'ter mur' },
  { kinds: ['acidslug'], chance: 0.1, items: ['vial of vitriol'] },
  { kinds: ['slith', 'stoneslith', 'toxicslith'], chance: 0.05, items: ['slith tongue'] },
  { kinds: ['raptor'], chance: 0.05, items: ['raptor teeth'] },
  { kinds: ['firedaemon'], chance: 0.6, items: ['daemon claw'] },
  { kinds: ['firedaemonrenowned'], chance: 1, items: ['daemon claw'] },
  { kinds: GOBLINS, chance: 0.1, items: ['goblin blood'] },
  { kinds: ENSLAVED, chance: 0.25, items: ['goblin blood'] },
  { kinds: ['lavaelemental'], chance: 0.25, items: ['lava serpent crust'] },
  { kinds: ['fireelementalrenowned'], chance: 1, items: ['lava serpent crust'] },
  { kinds: ['undeadguardian'], chance: 0.1, items: ['undying flesh'] },
  { kinds: ['niporailem'], chance: 1, items: ['undying flesh'] },
  { kinds: ORE_ELEMENTALS, chance: 0.25, items: ['crystalline blackrock'] },
];
/** Each of the Abyss's mini-champions (game/features/champion-spawns/mini-champs.ts, by its key): what any creature slain about it may carry, five times in a hundred. */
export const MINI_CHAMP_DROPS: Readonly<Record<string, readonly string[]>> = {
  'passage of tears': ['essence singularity'],
  'fairy dragon lair': ['essence diligence'],
  'abyssal lair': ['essence achievement'],
  'crimson veins': ['essence precision'],
  'lava caldera': ['essence passion'],
  'fire temple': ['essence order'],
  'enslaved goblins': ['goblin blood', 'essence control'],
  'lands of the lich': ['essence direction'],
  'secret garden': ['essence feeling'],
  'skeletal dragon': ['essence persistence'],
  ...Object.fromEntries(
    ['clan ribbon', 'clan scratch', 'clan chitter'].map((key) => [
      key,
      [
        'delicate scales',
        'arcanic rune stone',
        'powdered iron',
        'essence balance',
        'crushed glass',
        'crystalline blackrock',
        'elven fletching',
        'crystal shards',
        'lodestone',
        'abyssal cloth',
        'seed of renewal',
      ],
    ]),
  ),
};
const MINI_CHAMP_CHANCE = 0.05;
/** The Abyss's bounds on Ter Mur, for what only its creatures there carry. */
const ABYSS = { map: 5, x1: 235, x2: 1155, y1: 40, y2: 1040 } as const;

/** What one player has chosen last: the thing, the property and its value, and the menu's category. */
interface Context {
  item?: number;
  key?: string;
  value?: number;
  category?: Category;
}

/** What this system offers under the name "imbuing". */
export interface ImbuingService {
  /** Opens the imbuing menu. */
  open(by: Being): void;
  /** Imbues a property on a thing as the menu would, after its checks: true if it took. */
  imbue(by: Being, thing: Thing, key: string, value: number): boolean;
  /** Unravels a thing as the menu would, after its checks: true if it was. */
  unravel(by: Being, thing: Thing): boolean;
  /** What a thing is to Imbuing, for staff. */
  stateOf(thing: Thing): ImbuingState;
  /** Sets how many times a thing has been imbued (0 clears its mark). */
  setTimesImbued(thing: Thing, times: number): void;
  /** Says to someone what a thing would unravel into, as Item Identification does. */
  identify(by: Being, thing: Thing): void;
  /** The whole table, for the API. */
  table(): unknown;
  /** How much a thing holds by Imbuing's weights: what its insurance costs by, from High Seas (game/economy/insurance.ts). */
  weightOf(thing: Thing): number;
}

export interface ImbuingState {
  sort: ImbueSort | null;
  /** Why it may not be imbued, in words; null if it may. */
  notImbuable: string | null;
  timesImbued: number;
  imbued: boolean;
  properties: number;
  maxProperties: number;
  weight: number;
  maxWeight: number | null;
  /** The weight as the chance is reckoned, a hundred for each property at its most. */
  trueWeight: number;
  /** What it unravels into, and the Imbuing that takes; null for what cannot be. */
  unravelsInto: { ingredient: string; skill: number } | null;
}

// ---- the windows, as the game's -----------------------------------------------------

/** The dark see-through backing of an imbuing window, with its dividing lines across. */
function backing<T>(sheet: Sheet<T>, lines: readonly number[]): Sheet<T> {
  const { width, height } = sheet.options;
  sheet.tiled(10, 10, width - 20, height - 20, 2624);
  for (const y of lines) sheet.tiled(10, y, width - 20, 10, 5058);
  return sheet.alpha(10, 10, width - 20, height - 20);
}

/** The client's words in a line of the window's white. */
const words = <T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  cliloc: number,
  width = 430,
  args?: string,
): Sheet<T> =>
  sheet.cliloc(x, y, width, 20, cliloc, { color: LABEL, ...(args !== undefined ? { args } : {}) });

const PICK: Art = [4005, 4007];
const CANCEL: Art = [4017, 4019];

/** What the imbuing menu's buttons stand for. */
type MenuPress =
  'imbue' | 'reimbue' | 'last item' | 'last property' | 'unravel' | 'unravel container' | 'cancel';

/** The imbuing menu's entries: what each stands for, the game's number for it (players' macros press it), and its words. */
const MENU: readonly (readonly [MenuPress, number, number])[] = [
  ['imbue', 10005, 1080432], // Imbue Item - Adds or modifies an item property on an item
  ['reimbue', 10006, 1113622], // Reimbue Last - Repeats the last imbuing attempt
  ['last item', 10007, 1113571], // Imbue Last Item - Auto targets the last imbued item
  ['last property', 10008, 1114274], // Imbue Last Property - Imbues a new item with the last property
  ['unravel', 10010, 1080431], // Unravel Item - Extracts magical ingredients from an item, destroying it
  ['unravel container', 10011, 1114275], // Unravel Container - Unravels all items in a container
];

/** The imbuing menu: IMBUING MENU, its six entries, CANCEL. */
function menuSheet(): Sheet<MenuPress> {
  const sheet = backing(
    new Sheet<MenuPress>({ width: 520, height: 310, kind: WINDOW, at: [25, 50] }),
    [30, 270],
  );
  words(sheet, 10, 12, 1079588, 520); // IMBUING MENU
  MENU.forEach(([value, id, cliloc], i) => {
    sheet.button(15, 60 + i * 30, value, PICK, { id });
    words(sheet, 50, 60 + i * 30, cliloc, 470);
  });
  sheet.button(15, 280, 'cancel', CANCEL, { id: 1 });
  return words(sheet, 50, 280, 1011012, 50); // CANCEL
}

/** The warning before unravelling: its words, and those of the button that does it and the one that does not (CANCEL unless said). */
interface UnravelView {
  warning: number;
  yes: number;
  no?: number;
}

/** UNRAVEL MAGIC ITEM CONFIRMATION: the warning, scrolling on its backing, and the two buttons. */
function unravelSheet(view: UnravelView): Sheet<boolean> {
  const sheet = backing(
    new Sheet<boolean>({ width: 520, height: 245, kind: WINDOW, at: [60, 36] }),
    [30, 202],
  );
  words(sheet, 10, 12, 1112402, 520) // UNRAVEL MAGIC ITEM CONFIRMATION
    .cliloc(15, 58, 490, 113, view.warning, { back: true, scroll: true })
    .button(10, 180, true, PICK, { id: 1 });
  words(sheet, 45, 180, view.yes).button(10, 212, false, CANCEL, { id: 0 });
  return words(sheet, 45, 212, view.no ?? 1011012, 50);
}

/** What the properties window shows: the thing's categories, and what the one open offers (each its number and words). */
interface SelectView {
  categories: readonly Category[];
  offered: readonly { id: number; cliloc: number }[];
}

type SelectPress = { category: Category } | { property: number } | 'cancel';

/** The imbuing menu's properties, on the game's two-column window: CATEGORIES down the left, SELECTIONS down the right, CANCEL. */
function selectSheet(view: SelectView): Sheet<SelectPress> {
  return categoriesWindow<SelectPress>({
    look: 'imbuing',
    kind: WINDOW,
    title: 1079588, // IMBUING MENU
    categories: view.categories.map((category) => ({
      value: { category },
      cliloc: CATEGORIES[category],
      id: CATEGORY_BUTTONS[category],
    })),
    selections: view.offered.map((one) => ({
      value: { property: one.id },
      cliloc: one.cliloc,
      id: 10100 + one.id,
    })),
    foot: [{ value: 'cancel', label: { cliloc: 1011012 }, id: 1 }], // CANCEL
  });
}

/** What the imbuing confirmation shows: the property and what it would replace, its weight and intensity, the materials it takes, the results, and the value. */
interface ImbueView {
  property: number;
  replaced?: number;
  /** Its weight, in hundredths. */
  weight: number;
  /** Its intensity, out of a hundred. */
  intensity: number;
  description: number;
  /** Each ingredient it takes: its name and how many. */
  materials: readonly { cliloc: number; need: number }[];
  /** The properties the thing would have, its total weight and its most, the times it has been imbued. */
  properties: number;
  total: number;
  most: number;
  times: number;
  /** The chance of success, in hundredths of a point. */
  percent: number;
  /** The value as shown, and whether it may be stepped (more than one value to it). */
  value: string;
  stepped: boolean;
}

/** A step of the value (by so many steps; -Infinity to the least, Infinity to the most), back to the properties, or imbue. */
type ImbuePress = { move: number } | 'back' | 'imbue';

/** The colour of a count against its limit: under it green, at it yellow, past it red. */
const against = (value: number, limit: number): number =>
  value < limit ? GREEN : value === limit ? YELLOW : RED;
const chanceHue = (percent: number): number =>
  percent >= 100
    ? ICE
    : percent >= 80
      ? GREEN
      : percent >= 50
        ? YELLOW
        : percent >= 10
          ? DARK_YELLOW
          : RED;

/** The value's steps, from the least to the most: the game's number for each (players' macros press it) and how far it moves. */
const STEPS: readonly (readonly [id: number, move: number])[] = [
  [10053, -Infinity],
  [10052, -10],
  [10051, -1],
  [10054, 1],
  [10055, 10],
  [10056, Infinity],
];

/** IMBUING CONFIRMATION, the game's: PROPERTY INFORMATION and the description, MATERIALS and RESULTS, the value with its steps, Back and Imbue Item. */
function imbueSheet(view: ImbueView): Sheet<ImbuePress> {
  return valueConfirm<ImbuePress>({
    look: 'imbuing',
    kind: WINDOW,
    property: view.property,
    ...(view.replaced !== undefined ? { replaces: view.replaced } : {}),
    weight: `${(view.weight / 100).toFixed(1)}x`,
    intensity: `${view.intensity}%`,
    description: view.description,
    needs: view.materials.map((one) => ({ cliloc: one.cliloc, value: String(one.need), hue: ICE })),
    results: [
      {
        cliloc: 1113645, // Properties:
        value: `${view.properties}/${MAX_PROPERTIES}`,
        hue: against(view.properties, MAX_PROPERTIES),
      },
      {
        cliloc: 1113646, // Total Property Weight:
        value: `${view.total}/${view.most}`,
        hue: against(view.total, view.most),
      },
      {
        cliloc: 1113647, // Times Imbued:
        value: `${view.times}/${GAIN_TIMES}`,
        hue: against(view.times, GAIN_TIMES),
      },
    ],
    chance: { value: `${view.percent.toFixed(1)}%`, hue: chanceHue(view.percent) },
    value: view.value,
    ...(view.stepped ? { steps: STEPS.map(([id, move]) => ({ value: { move }, id })) } : {}),
    back: { value: 'back', label: { cliloc: 1114268 }, id: 10099 }, // Back
    go: { value: 'imbue', label: { cliloc: 1114267 }, id: 10100 }, // Imbue Item
  });
}

/** A sample of the confirmation: Fire Resist on a ring, at a value. */
const sampleImbue = (more: Partial<ImbueView> = {}): ImbueView => ({
  property: IMBUABLE_BY_KEY.get('resist:fire')?.cliloc ?? 1061159,
  weight: 100,
  intensity: 20,
  description: IMBUABLE_BY_KEY.get('resist:fire')?.description ?? 1112009,
  materials: [
    { cliloc: NAMES[RESIDUE] ?? 0, need: 1 },
    { cliloc: 1023859, need: 1 },
  ],
  properties: 1,
  total: 20,
  most: 450,
  times: 0,
  percent: 100,
  value: '3%',
  stepped: true,
  ...more,
});

previews(
  'imbuing',
  {
    menu: {
      draw: () => menuSheet(),
      leads: { unravel: 'unravel an item', 'unravel container': 'unravel a container' },
    },
    'unravel an item': () => unravelSheet({ warning: 1112403, yes: 1114292 }),
    'unravel a container': () => unravelSheet({ warning: 1112404, yes: 1049717, no: 1049718 }),
    'a ring: its categories': {
      draw: () =>
        selectSheet({
          categories: ['casting', 'combat', 'misc', 'resists', 'stats', 'skills1'],
          offered: (
            ['resist:fire', 'resist:cold', 'resist:poison', 'resist:energy'] as const
          ).flatMap((key) => {
            const info = IMBUABLE_BY_KEY.get(key);
            return info ? [{ id: info.id, cliloc: info.cliloc }] : [];
          }),
        }),
      leads: (pressed) =>
        typeof pressed === 'object' && pressed !== null && 'property' in pressed
          ? 'the confirmation'
          : undefined,
    },
    'the confirmation': {
      draw: () => imbueSheet(sampleImbue()),
      leads: { back: 'a ring: its categories' },
    },
    'at its most, replacing, and hard': () =>
      imbueSheet(
        sampleImbue({
          replaced: IMBUABLE_BY_KEY.get('resist:fire')?.cliloc ?? 1061159,
          intensity: 100,
          materials: [
            { cliloc: NAMES[RESIDUE] ?? 0, need: 5 },
            { cliloc: 1023859, need: 5 },
            { cliloc: NAMES[ESSENCE] ?? 0, need: 2 },
          ],
          properties: 5,
          total: 470,
          times: 20,
          percent: 42.5,
          value: '15%',
        }),
      ),
    'a value of one': () => imbueSheet(sampleImbue({ stepped: false, value: '1' })),
  },
  {
    description:
      "Stygian Abyss's imbuing: the menu, the unravelling's warning, a thing's properties by category, and the confirmation with its value and chance.",
    file: import.meta.url,
  },
);

export default system(
  'imbuing',
  ({ engine, shard, provide, use, onDeath, onLogout, after, command }) => {
    const sa = (): boolean => engine.era.atLeast('sa');
    const contexts = new Map<number, Context>();
    // What someone was about is kept only while they are in the game.
    onLogout(({ serial }) => void contexts.delete(serial));
    const contextOf = (by: Being): Context => {
      const found = contexts.get(by.serial) ?? {};
      contexts.set(by.serial, found);
      return found;
    };

    // ---- what a thing is ----------------------------------------------------------

    /** The sort of thing it is to Imbuing; nothing for what Imbuing has no part in. */
    function sortOf(thing: Thing): ImbueSort | undefined {
      const arms = thing.arms;
      if (arms?.weapon) return arms.weapon.ranged ? 'ranged' : 'melee';
      if (arms?.armour !== undefined) return thing.wornOn === 2 ? 'shield' : 'armour';
      return RINGS_BRACELETS.has(thing.graphic) ? 'jewel' : undefined;
    }
    const record = <T>(thing: Thing, key: string): Record<string, T> => {
      const kept = thing.data[key];
      return kept && typeof kept === 'object' ? { ...(kept as Record<string, T>) } : {};
    };
    const numbers = (thing: Thing, key: string): Record<string, number> =>
      Object.fromEntries(
        Object.entries(record<unknown>(thing, key)).flatMap(([name, value]) => {
          const amount = value === true ? 1 : value;
          return typeof amount === 'number' && Number.isFinite(amount) ? [[name, amount]] : [];
        }),
      );
    /** The resistances a thing has that are magic: for armour, less what its making gave it. */
    function magicResists(thing: Thing, sort: ImbueSort | undefined): Record<string, number> {
      const resists = numbers(thing, 'resists');
      if (sort !== 'armour' && sort !== 'shield') return resists;
      const natural = numbers(thing, 'naturalResists');
      return Object.fromEntries(
        Object.entries(resists).map(([kind, value]) => [
          kind,
          Math.max(0, value - (natural[kind] ?? 0)),
        ]),
      );
    }
    function holdingOf(thing: Thing): Holding {
      const sort = sortOf(thing);
      const weapon = thing.arms?.weapon;
      const seconds = weapon?.aos?.ml?.seconds;
      const properties = numbers(thing, 'properties');
      return {
        sort,
        properties,
        resists: magicResists(thing, sort),
        skills: numbers(thing, 'skillBonuses'),
        slayer: typeof thing.data['slayer'] === 'string' ? thing.data['slayer'] : undefined,
        // Damage Eater counts for Imbuing and unravelling only from High Seas' Publish 75.
        ...(engine.era.atLeast('hs') ? {} : { uncounted: ['eaterDamage'] }),
        ...(weapon && seconds !== undefined
          ? { leechMost: leechCap(seconds, properties['swingSpeed'] ?? 0, weapon.ranged) }
          : {}),
      };
    }
    const exceptional = (thing: Thing): boolean => thing.data['quality'] === 'exceptional';
    const weaponShape = (thing: Thing) => {
      const weapon = thing.arms?.weapon;
      return weapon
        ? {
            thrown: weapon.skill === 'Throwing',
            ranged: weapon.ranged,
            twoHanded: weapon.twoHanded || thing.wornOn === 2,
          }
        : undefined;
    };
    const mostWeightOf = (thing: Thing, sort: ImbueSort): number =>
      maxWeight(sort, exceptional(thing), weaponShape(thing));
    const timesImbued = (thing: Thing): number => {
      const times = thing.data['timesImbued'];
      return typeof times === 'number' && times > 0 ? times : 0;
    };
    /** Whether a craftsman made it, or it is one of what may be imbued as found (a wand, a silver ring or bracelet). */
    const madeOrAllowed = (thing: Thing): boolean =>
      thing.data['crafted'] === true ||
      SILVER.has(thing.graphic) ||
      (thing.kind !== undefined && WAND_KINDS.includes(thing.kind));
    const inPack = (by: Being, thing: Thing): boolean =>
      by.pack !== undefined && thing.exists && thing.isWithin(by.pack);
    const enchanted = (thing: Thing): boolean =>
      use<{ isEnchanted?(thing: Thing): boolean }>('mysticism')?.isEnchanted?.(thing) === true;

    /** Why a thing may not be imbued, by the client's words; nothing if it may (the forge apart). */
    function whyNot(by: Being | undefined, thing: Thing): number | undefined {
      if (by && !inPack(by, thing)) return 1079575; // The item must be in your backpack to imbue it.
      if (thing.data['blessed'] === true) return 1080438; // You cannot imbue a blessed item.
      if (enchanted(thing)) return 1080130; // You cannot imbue an item that is currently enchanted.
      if (thing.data['faction'] !== undefined) return 1114312; // You cannot imbue faction items.
      // Endless Journey's transmogrification: "The resulting item can not be imbued, reforged, or enhanced" (game/features/store-items/transmogrification.ts).
      if (thing.data['transmogrified'] === true) return 1079576; // You cannot imbue this item.
      const sort = sortOf(thing);
      // An artifact the game lets be imbued all the same: the surge shield (game/features/treasure-maps/artifacts.ts).
      const imbuable = thing.data['imbuable'] === true;
      if (
        !sort ||
        (!imbuable && (thing.data['artifact'] === true || !madeOrAllowed(thing))) ||
        WINGS.has(thing.graphic)
      )
        return 1079576; // You cannot imbue this item.
      return undefined;
    }
    const WHY_WORDS: Readonly<Record<number, string>> = {
      1079575: 'not in the pack',
      1080438: 'blessed',
      1080130: 'enchanted',
      1114312: "a faction's",
      1079576: 'not a thing a craftsman made that may be imbued',
    };

    /** The soul forge someone stands by, and whether they may use it, told if not. */
    function forge(by: Being, notNear: number): { bonus: number } | undefined {
      const forges = use<SoulForges>('soul-forges');
      const at = forges?.check(by);
      if (!at?.near) {
        by.tellCliloc(notNear);
        return undefined;
      }
      if (at.refused !== undefined) {
        by.tellCliloc(at.refused);
        return undefined;
      }
      return { bonus: at.bonus };
    }

    /** Whether imbuing a property leaves room on a thing: five properties and its weight. */
    function roomFor(by: Being, thing: Thing, info: Imbuable): boolean {
      const sort = sortOf(thing);
      if (!sort) return false;
      const holding = holdingOf(thing);
      if (
        propertyCount(holding, info) >= MAX_PROPERTIES ||
        totalWeight(holding, info) > mostWeightOf(thing, sort)
      ) {
        by.tellCliloc(1079772); // You cannot imbue this item with any more item properties.
        return false;
      }
      return true;
    }
    /** A Brittle thing takes no Durability (Publish 67, August 2010: "Brittle items can no longer have Durability imbued"). */
    const brittleBars = (thing: Thing, info: Imbuable): boolean =>
      info.key === 'durabilityBonus' && (numbers(thing, 'properties')['brittle'] ?? 0) > 0;
    /** Whether a thing's sort may have a property at all. */
    function mayHave(thing: Thing, info: Imbuable): boolean {
      const sort = sortOf(thing);
      if (!sort || info.offered[sort] === undefined) return false;
      if (info.since !== undefined && !engine.era.atLeast(info.since)) return false;
      if (brittleBars(thing, info)) return false;
      if (info.twoHanded && !weaponShape(thing)?.twoHanded) return false;
      return true;
    }
    const castingAllowed = (thing: Thing, sort: ImbueSort): boolean => {
      if (sort === 'jewel') return true;
      const own = numbers(thing, 'properties');
      return (own['spellChanneling'] ?? 0) <= 0 || (own['castSpeed'] ?? 0) < 0;
    };

    // ---- the pack's ingredients --------------------------------------------------

    function piles(by: Being, name: string): Thing[] {
      const named = engine.named(name);
      if (!named || !by.pack) return [];
      const found: Thing[] = [];
      const look = (container: Thing): void => {
        for (const thing of container.contents()) {
          const matches =
            named.kind !== undefined
              ? thing.kind === named.kind
              : (thing.graphic === named.graphic ||
                  (SAPPHIRE_LOOKS.includes(named.graphic) &&
                    SAPPHIRE_LOOKS.includes(thing.graphic))) &&
                thing.madeAs === undefined;
          if (matches && !thing.questItem) found.push(thing);
          else if (thing.isContainer) look(thing);
        }
      };
      look(by.pack);
      return found;
    }
    const count = (by: Being, name: string): number =>
      piles(by, name).reduce((sum, pile) => sum + pile.amount, 0);
    function spend(by: Being, name: string, amount: number): void {
      for (const pile of piles(by, name)) {
        if (amount <= 0) return;
        const taken = Math.min(amount, pile.amount);
        pile.consume(taken);
        amount -= taken;
      }
    }

    // ---- imbuing ---------------------------------------------------------------------

    /** The value a property would be imbued at, held within its least and most on the thing. */
    function within(thing: Thing, info: Imbuable, value: number): number {
      const sort = sortOf(thing) ?? 'melee';
      const max = maxOf(info, sort, holdingOf(thing).leechMost);
      const stepped = info.start + Math.round((value - info.start) / info.step) * info.step;
      return Math.max(info.start, Math.min(max, stepped));
    }

    /** What the menu shows of an imbuing: its weights, its ingredients, its chance. */
    function preview(by: Being, thing: Thing, info: Imbuable, value: number, bonus: number) {
      const sort = sortOf(thing) ?? 'melee';
      const holding = holdingOf(thing);
      const max = maxOf(info, sort, holding.leechMost);
      const weight = propertyWeight(info, max, value);
      const chance = successChance(
        by.skill('Imbuing'),
        by.race === 'gargoyle',
        sort === 'jewel',
        totalWeight(holding, info, true),
        propertyTrueWeight(info, max, value),
        bonus,
      );
      return {
        max,
        weight,
        total: totalWeight(holding, info),
        most: mostWeightOf(thing, sort),
        properties: propertyCount(holding, info),
        chance,
        need: amounts(info, max, value),
      };
    }

    /** The thing as it is after a property is imbued on it at a value. */
    function apply(thing: Thing, info: Imbuable, value: number): void {
      const lasted = lastingOf(thing);
      const sort = sortOf(thing);
      const properties = record<number>(thing, 'properties');
      const resists = record<number>(thing, 'resists');
      const natural = record<number>(thing, 'naturalResists');
      const skills = record<number>(thing, 'skillBonuses');
      // What it replaces goes: the same, or another of its group.
      for (const key of Object.keys(properties)) if (replacedBy(info, key)) delete properties[key];
      for (const skill of Object.keys(skills))
        if (replacedBy(info, `skill:${skill}`)) delete skills[skill];
      if (info.group === 'slayer') thing.set('slayer', undefined);
      const [kind, name] = info.key.includes(':') ? info.key.split(':') : ['', info.key];
      const channels = sort === 'melee' || sort === 'ranged' || sort === 'shield';
      if (kind === 'resist') {
        resists[name!] = value;
        delete natural[name!];
      } else if (kind === 'skill') skills[name!] = value;
      else if (kind === 'slayer') thing.set('slayer', name);
      else if (info.key === 'mageWeapon') properties['mageWeapon'] = 30 - value;
      else if (info.key === 'castSpeed')
        properties['castSpeed'] =
          channels && (record<number>(thing, 'properties')['spellChanneling'] ?? 0) > 0
            ? value - 1
            : value;
      else if (info.key === 'spellChanneling') {
        properties['spellChanneling'] = 1;
        // A weapon or shield that channels spells casts a little slower, unless it is made up for.
        if (channels && (properties['castSpeed'] ?? 0) >= 0)
          properties['castSpeed'] = (properties['castSpeed'] ?? 0) - 1;
      } else properties[info.key] = value;
      if (properties['castSpeed'] === 0) delete properties['castSpeed'];
      // The first imbuing undoes Self Repair.
      delete properties['selfRepair'];
      thing.set('properties', Object.keys(properties).length > 0 ? properties : undefined);
      relast(thing, lasted);
      thing.set('resists', Object.keys(resists).length > 0 ? resists : undefined);
      thing.set('naturalResists', Object.keys(natural).length > 0 ? natural : undefined);
      thing.set('skillBonuses', Object.keys(skills).length > 0 ? skills : undefined);
      thing.set('timesImbued', timesImbued(thing) + 1);
    }

    /** The whole attempt, at the forge: ingredients, room, the roll, and what it costs. */
    function tryImbue(by: Being, thing: Thing, info: Imbuable, asked: number): boolean {
      const at = forge(by, 1079787); // You must be near a soulforge to imbue an item.
      if (!at) return false;
      const ctx = contextOf(by);
      const value = within(thing, info, asked);
      Object.assign(ctx, { item: thing.serial, key: info.key, value });
      const shown = preview(by, thing, info, value, at.bonus);
      const staff = by.isStaff;
      if (
        !staff &&
        (count(by, info.gem) < shown.need.gem ||
          count(by, info.primary) < shown.need.primary ||
          count(by, info.special) < shown.need.special)
      ) {
        by.tellCliloc(1079773); // You do not have enough resources to imbue this item.
        return false;
      }
      if (shown.total + shown.weight > shown.most) {
        by.tellCliloc(1079772); // You cannot imbue this item with any more item properties.
        return false;
      }
      // Imbuing is learnt by trying, while the thing has been imbued fewer than twenty times.
      const skill = by.skill('Imbuing');
      if (timesImbued(thing) < GAIN_TIMES && by.baseSkill('Imbuing') < by.skillCap('Imbuing')) {
        const [least, most] = gainRange(shown.chance, skill);
        const span = most - least;
        by.checkSkill(
          'Imbuing',
          Number.isFinite(span) && span > 0 ? Math.max(0, Math.min(1, (skill - least) / span)) : 0,
        );
      }
      by.effect(0x375a, { speed: 1, duration: 17 });
      const described = { ...engine.describe(by), item: thing.serial, graphic: thing.graphic };
      if (shown.chance >= Math.random()) {
        if (!staff) {
          spend(by, info.gem, shown.need.gem);
          spend(by, info.primary, shown.need.primary);
          if (shown.need.special > 0) spend(by, info.special, shown.need.special);
        }
        apply(thing, info, value);
        by.tellCliloc(1079775); // You successfully imbue the item!
        by.sound(SOUND_SUCCESS);
        shard.emit('imbued', {
          ...described,
          property: info.key,
          value,
          chance: shown.chance,
          timesImbued: timesImbued(thing),
        });
        return true;
      }
      if (!staff) spend(by, info.primary, shown.need.primary);
      by.tellCliloc(1079774); // You attempt to imbue the item, but fail.
      by.sound(SOUND_FAIL);
      shard.emit('failed', { ...described, property: info.key, value, chance: shown.chance });
      return false;
    }

    /** Imbues as the menu would, every check made: for the menu's last steps, the API and tests. */
    function imbue(by: Being, thing: Thing, key: string, value: number): boolean {
      const info = IMBUABLE_BY_KEY.get(key);
      if (!info || !sa()) return false;
      if (!forge(by, 1079787)) return false;
      const why = whyNot(by, thing);
      if (why !== undefined) {
        by.tellCliloc(why);
        return false;
      }
      if (brittleBars(thing, info)) {
        by.tellCliloc(1149799); // That cannot be used on brittle items.
        return false;
      }
      if (!mayHave(thing, info)) {
        by.tellCliloc(1114291); // You cannot imbue the last property on that item.
        return false;
      }
      if (!roomFor(by, thing, info)) return false;
      return tryImbue(by, thing, info, value);
    }

    // ---- unravelling ---------------------------------------------------------------

    /** Whether a thing is one that magic may be unravelled from: arms, armour, a jewel, a hat. */
    const unravellable = (thing: Thing): boolean =>
      thing.arms !== undefined ||
      RINGS_BRACELETS.has(thing.graphic) ||
      (thing.wornOn !== undefined && (JEWEL_LAYERS.has(thing.wornOn) || thing.wornOn === HELM));

    /** Why a thing cannot be unravelled, by the client's words; nothing if it can. */
    function unravelWhyNot(by: Being, thing: Thing): number | undefined {
      if (!inPack(by, thing)) return 1080424; // The item must be in your backpack to magically unravel it.
      if (thing.data['blessed'] === true) return 1080421; // You cannot unravel the magic of a blessed item.
      if (!unravellable(thing) || timesImbued(thing) > 0) return 1080425; // You cannot magically unravel this item.
      if (enchanted(thing)) return 1080427; // You cannot magically unravel an item that is currently enchanted.
      if (thing.data['faction'] !== undefined) return 1112408; // You cannot magically unravel a faction reward item.
      return undefined;
    }

    /** Unravels one thing, told or not: true if it was. */
    function unravelOne(by: Being, thing: Thing, tell: boolean): boolean {
      const why = unravelWhyNot(by, thing);
      if (why !== undefined) {
        if (tell) by.tellCliloc(why);
        return false;
      }
      const weight = totalWeight(holdingOf(thing));
      const tier = unravelOf(weight);
      if (!tier) {
        // You cannot magically unravel this item. It appears to possess little or no magic.
        if (tell) by.tellCliloc(1080437);
        return false;
      }
      if (by.skill('Imbuing') < tier.skill) {
        // Your Imbuing skill is not high enough to magically unravel this item.
        if (tell) by.tellCliloc(1080434);
        return false;
      }
      const skill = by.skill('Imbuing');
      const got = unravelRoll(
        weight,
        (least, most) =>
          by.checkSkill(
            'Imbuing',
            skill >= most ? 1 : skill < least ? 0 : (skill - least) / (most - least),
          ),
        (n) => Math.floor(Math.random() * n),
      );
      if (!got) {
        if (tell) by.tell('You fail to magically unravel the item.');
        return false;
      }
      const was = { item: thing.serial, graphic: thing.graphic, weight };
      thing.remove();
      by.give(got.ingredient, got.amount);
      shard.emit('unravelled', {
        ...engine.describe(by),
        ...was,
        ingredient: got.ingredient,
        amount: got.amount,
      });
      return true;
    }

    function unravel(by: Being, thing: Thing): boolean {
      if (!sa()) return false;
      if (!forge(by, 1080433)) return false; // You must be near a soulforge to magically unravel an item.
      const done = unravelOne(by, thing, true);
      if (done) {
        by.effect(0x375a, { speed: 1, duration: 17 });
        by.sound(SOUND_SUCCESS);
        by.tellCliloc(1080429); // You magically unravel the item!
        by.tellCliloc(1072223); // An item has been placed in your backpack.
      }
      return done;
    }

    /** Unravels what a container holds, each thing that may be; says how many. */
    function unravelAll(by: Being, container: Thing): number {
      if (!forge(by, 1080433)) return 0;
      const things = container.contents();
      let done = 0;
      for (const thing of things) if (unravelOne(by, thing, false)) done++;
      if (done > 0) {
        by.effect(0x375a, { speed: 1, duration: 17 });
        by.sound(SOUND_SUCCESS);
        by.tellCliloc(1080429);
        by.tellCliloc(1072223);
      }
      by.tellCliloc(1111814, undefined, { args: `${done}\t${things.length}` }); // Unraveled: ~1_COUNT~/~2_NUM~ items
      return done;
    }

    // ---- the windows -----------------------------------------------------------------

    /** The imbuing menu. */
    function open(by: Being): void {
      if (!sa()) return;
      if (by.dead) return by.tellCliloc(500949); // You can't do that when you're dead.
      menuSheet().showThen(by, (answer) => mainAnswer(by, answer?.pressed));
    }

    function mainAnswer(by: Being, pressed: MenuPress | undefined): void {
      const ctx = contextOf(by);
      const last = (): Thing | undefined =>
        ctx.item !== undefined ? shard.thing(ctx.item) : undefined;
      switch (pressed) {
        case 'imbue':
          by.tellCliloc(1079589); // Target an item you wish to imbue.
          return by.pickThen((picked) => {
            if (!picked?.thing) return by.tellCliloc(1079576);
            chooseOn(by, picked.thing);
          });
        case 'reimbue': {
          const thing = last();
          const info = ctx.key ? IMBUABLE_BY_KEY.get(ctx.key) : undefined;
          if (!thing || !info || !ctx.value) return by.tellCliloc(1113572); // You haven't imbued anything yet!
          imbue(by, thing, info.key, ctx.value);
          return void after(1.5, () => open(by));
        }
        case 'last item': {
          const thing = last();
          if (!thing) return by.tellCliloc(1113572);
          return chooseOn(by, thing);
        }
        case 'last property': {
          const info = ctx.key ? IMBUABLE_BY_KEY.get(ctx.key) : undefined;
          if (!info) return by.tellCliloc(1113572);
          ctx.item = undefined;
          return by.pickThen((picked) => {
            if (!picked?.thing) return by.tellCliloc(1079576);
            imbue(by, picked.thing, info.key, ctx.value ?? info.start);
            after(1.5, () => open(by));
          });
        }
        case 'unravel':
          by.tellCliloc(1080422); // Target an item you wish to magically unravel.
          return by.pickThen((picked) => {
            const thing = picked?.thing;
            if (!thing) return by.tellCliloc(1080425);
            if (!forge(by, 1080433)) return;
            const why = unravelWhyNot(by, thing);
            if (why !== undefined) return by.tellCliloc(why);
            confirm(by, { warning: 1112403, yes: 1114292 }, () => unravel(by, thing));
          });
        case 'unravel container':
          by.tellCliloc(1080422);
          return by.pickThen((picked) => {
            const container = picked?.thing;
            // A container, or anything that holds things.
            if (!container || (!container.isContainer && container.contents().length === 0)) return;
            if (!inPack(by, container)) return by.tellCliloc(1062334); // This item must be in your backpack to be used.
            if (container.data['locked'] === true)
              return by.tellCliloc(1111814, undefined, { args: '0\t0' });
            if (!forge(by, 1080433)) return;
            if (!container.contents().some((one) => unravelWhyNot(by, one) === undefined))
              return by.tellCliloc(1111814, undefined, {
                args: `0\t${container.contents().length}`,
              });
            confirm(
              by,
              { warning: 1112404, yes: 1049717, no: 1049718 },
              () => void unravelAll(by, container),
            );
          });
        default:
          return;
      }
    }

    /** The warning before unravelling, done if they agree. */
    function confirm(by: Being, view: UnravelView, then: () => void): void {
      unravelSheet(view).showThen(by, (answer) => {
        if (answer?.pressed === true) then();
      });
    }

    /** The first step on a thing: may it be imbued, and then its properties to choose from. */
    function chooseOn(by: Being, thing: Thing): void {
      if (!forge(by, 1079787)) return;
      const why = whyNot(by, thing);
      if (why !== undefined) return by.tellCliloc(why);
      const ctx = contextOf(by);
      ctx.item = thing.serial;
      select(by, thing);
    }

    /** The imbuing menu's properties: its categories on the left, what one offers on the right. */
    function select(by: Being, thing: Thing): void {
      if (!forge(by, 1079787)) return;
      const sort = sortOf(thing);
      if (!sort) return;
      const ctx = contextOf(by);
      const shown = categoriesOf(sort);
      const category = ctx.category && shown.includes(ctx.category) ? ctx.category : shown[0]!;
      ctx.category = category;
      const twoHanded = weaponShape(thing)?.twoHanded === true;
      const offered = offeredIn(sort, category, twoHanded, castingAllowed(thing, sort), (era) =>
        engine.era.atLeast(era),
      ).filter((info) => !brittleBars(thing, info));
      selectSheet({
        categories: shown,
        offered: offered.map((info) => ({ id: info.id, cliloc: info.cliloc })),
      }).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (typeof pressed !== 'object') return;
        if ('category' in pressed) {
          ctx.category = pressed.category;
          return select(by, thing);
        }
        const info = IMBUABLE_BY_ID.get(pressed.property);
        if (!info || !offered.includes(info)) return;
        ctx.key = info.key;
        if (roomFor(by, thing, info)) intensity(by, thing, info, info.start);
      });
    }

    /** What imbuing a property would replace on a thing, by the client's words for it. */
    function replaces(thing: Thing, info: Imbuable): number | undefined {
      const holding = holdingOf(thing);
      if (valueOf(holding, info.key) > 0) return info.cliloc;
      const there = [
        ...Object.keys(holding.properties),
        ...Object.keys(holding.skills).map((skill) => `skill:${skill}`),
        ...(holding.slayer ? [`slayer:${holding.slayer}`] : []),
      ].find((key) => key !== info.key && replacedBy(info, key) && valueOf(holding, key) > 0);
      return there ? IMBUABLE_BY_KEY.get(there)?.cliloc : undefined;
    }

    /** The imbuing confirmation: the property at a value, what it takes, and the chance. */
    function intensity(by: Being, thing: Thing, info: Imbuable, asked: number): void {
      const at = forge(by, 1079787);
      if (!at) return;
      const value = within(thing, info, asked);
      const ctx = contextOf(by);
      Object.assign(ctx, { item: thing.serial, key: info.key, value });
      const shown = preview(by, thing, info, value, at.bonus);
      const replaced = replaces(thing, info);
      imbueSheet({
        property: info.cliloc,
        ...(replaced !== undefined ? { replaced } : {}),
        weight: info.weight,
        intensity: intensityOf(value, shown.max),
        description: info.description,
        materials: [
          { cliloc: NAMES[info.primary] ?? 0, need: shown.need.primary },
          { cliloc: NAMES[info.gem] ?? 0, need: shown.need.gem },
          ...(shown.need.special > 0
            ? [{ cliloc: NAMES[info.special] ?? 0, need: shown.need.special }]
            : []),
        ],
        properties: shown.properties + 1,
        total: shown.total + shown.weight,
        most: shown.most,
        times: timesImbued(thing),
        percent: Math.round(shown.chance * 1000) / 10,
        value:
          info.key === 'mageWeapon'
            ? `-${30 - value}`
            : shown.max <= 8 || info.key === 'luck' || info.key === 'lowerManaCost'
              ? String(value)
              : `${value}%`,
        stepped: shown.max > 1,
      }).showThen(by, (answer) => {
        const pressed = answer?.pressed;
        if (pressed === undefined) return;
        if (typeof pressed === 'object') {
          const next = !Number.isFinite(pressed.move)
            ? pressed.move < 0
              ? info.start
              : shown.max
            : value + pressed.move * info.step;
          return intensity(by, thing, info, Math.max(info.start, Math.min(shown.max, next)));
        }
        if (pressed === 'back') return select(by, thing);
        if (!roomFor(by, thing, info)) return;
        tryImbue(by, thing, info, value);
        after(1.5, () => open(by));
      });
    }

    // ---- what a thing is, for staff and Item Identification ----------------------------

    function stateOf(thing: Thing): ImbuingState {
      const sort = sortOf(thing);
      const holding = holdingOf(thing);
      const weight = totalWeight(holding);
      const why = whyNot(undefined, thing);
      const tier = unravellable(thing) && timesImbued(thing) === 0 ? unravelOf(weight) : undefined;
      return {
        sort: sort ?? null,
        notImbuable: why !== undefined ? (WHY_WORDS[why] ?? 'not imbuable') : null,
        timesImbued: timesImbued(thing),
        imbued: timesImbued(thing) > 0,
        properties: propertyCount(holding),
        maxProperties: MAX_PROPERTIES,
        weight,
        maxWeight: sort ? mostWeightOf(thing, sort) : null,
        trueWeight: totalWeight(holding, undefined, true),
        unravelsInto: tier ? { ingredient: tier.tier, skill: tier.skill } : null,
      };
    }

    function setTimesImbued(thing: Thing, times: number): void {
      thing.set('timesImbued', times > 0 ? Math.trunc(times) : undefined);
    }

    /** Item Identification's say, from the expansion on: what a thing would unravel into. */
    function identify(by: Being, thing: Thing): void {
      if (!sa()) return;
      if (!unravellable(thing)) return by.tellCliloc(1111878); // You conclude that item cannot be magically unraveled.
      // You conclude that item cannot be magically unraveled. The magic in that item has been weakened due to either low durability or the imbuing process.
      if (timesImbued(thing) > 0) return by.tellCliloc(1111877);
      const tier = unravelOf(totalWeight(holdingOf(thing)));
      // You conclude that item cannot be magically unraveled. It appears to possess little to no magic.
      if (!tier) return by.tellCliloc(1111876);
      // Your Imbuing skill is not high enough to identify the imbuing ingredient.
      if (by.baseSkill('Imbuing') < tier.skill) return by.tellCliloc(1111875);
      // You conclude that item will magically unravel into: ~1_ingredient~
      by.tellCliloc(1111874, undefined, { args: `#${NAMES[tier.tier]}` });
    }

    function table(): unknown {
      return {
        maxProperties: MAX_PROPERTIES,
        maxWeight: {
          base: 450,
          exceptional: 50,
          ranged: 50,
          twoHanded: 100,
          thrown: 0,
          jewel: 500,
        },
        gainTimes: GAIN_TIMES,
        chance: CHANCE_NUMBERS,
        unravel: [
          { ingredient: RESIDUE, from: 1, skill: 0 },
          { ingredient: ESSENCE, from: 201, skill: 45 },
          { ingredient: RELIC, from: 480, skill: 95 },
        ],
        properties: IMBUABLE.map((info) => ({
          id: info.id,
          key: info.key,
          cliloc: info.cliloc,
          weight: info.weight,
          start: info.start,
          max: info.max,
          step: info.step,
          ...(info.maxOn ? { maxOn: info.maxOn } : {}),
          primary: info.primary,
          gem: info.gem,
          special: info.special,
          offered: info.offered,
          ...(info.group ? { group: info.group } : {}),
          ...(info.twoHanded ? { twoHanded: true } : {}),
          ...(info.since ? { since: info.since } : {}),
        })),
        drops: [
          {
            kinds: 'every renowned creature',
            chance: 0.5,
            items: GEMS,
          },
          ...DROPS,
          ...Object.entries(MINI_CHAMP_DROPS).map(([champ, items]) => ({
            miniChamp: champ,
            chance: MINI_CHAMP_CHANCE,
            items,
            one: true,
          })),
          // The Void Plague's (game/features/void-plague/index.ts): void orbs, more the further a creature has evolved.
          ...[KORPRE, ...Object.values(PATHS).flat()].map((kind) => ({
            kinds: [kind],
            stage: voidOf(kind)?.stage ?? 0,
            ...Object.fromEntries(
              voidDrops(voidOf(kind)?.stage ?? 0).map((drop) => [drop.item, drop.chance]),
            ),
          })),
        ],
      };
    }

    // ---- creatures' drops ----------------------------------------------------------

    const inAbyss = (spot: Spot, map: number): boolean =>
      map === ABYSS.map &&
      spot.x >= ABYSS.x1 &&
      spot.x <= ABYSS.x2 &&
      spot.y >= ABYSS.y1 &&
      spot.y <= ABYSS.y2;

    onDeath((victim) => {
      // (A death that is only a change of form gives nothing.)
      if (
        !sa() ||
        victim.isPlayer ||
        victim.noKillAwards ||
        victim.master !== undefined ||
        victim.summoned
      )
        return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      if (!body) return;
      const kind = victim.kind;
      const put = (name: string): void => void body.add(name, 1);
      // The renowned: each of the four gems half the time.
      if (kind.endsWith('renowned')) for (const gem of GEMS) if (Math.random() < 0.5) put(gem);
      for (const drop of DROPS) {
        if (!drop.kinds.includes(kind)) continue;
        if (drop.where === 'ter mur' && victim.map !== 5) continue;
        if (drop.where === 'abyss' && !inAbyss(victim, victim.map)) continue;
        for (const name of drop.items) if (Math.random() < drop.chance) put(name);
      }
      // About one of the Abyss's mini-champions, its own ingredient now and then.
      const champ = use<{ placeOf?(spot: Spot & { map: number }): string | undefined }>(
        'mini-champs',
      )?.placeOf?.({ map: victim.map, x: victim.x, y: victim.y, z: victim.z });
      const items = champ ? MINI_CHAMP_DROPS[champ] : undefined;
      if (items && Math.random() < MINI_CHAMP_CHANCE)
        put(items[Math.floor(Math.random() * items.length)]!);
    });

    // ---- staff -------------------------------------------------------------------------

    command('imbueinfo', {
      access: 'gm',
      help: 'what a thing is to Imbuing: its properties and weight, the times it has been imbued, what it unravels into',
      run(by: Being) {
        if (!sa()) return by.tell('Imbuing is from Stygian Abyss on.');
        by.pickThen((picked) => {
          if (!picked?.thing) return;
          const state = stateOf(picked.thing);
          by.tell(
            `Imbuing: ${state.sort ?? 'not a sort Imbuing knows'}; ${state.properties} of ${state.maxProperties} properties; weight ${state.weight}${state.maxWeight !== null ? ` of ${state.maxWeight}` : ''} (true weight ${state.trueWeight}); imbued ${state.timesImbued} times; ${state.unravelsInto ? `unravels into ${state.unravelsInto.ingredient} (${state.unravelsInto.skill} Imbuing)` : 'cannot be unravelled'}${state.notImbuable ? `; may not be imbued: ${state.notImbuable}` : ''}.`,
          );
        });
      },
    });

    provide('imbuing', {
      open,
      imbue,
      unravel,
      stateOf,
      setTimesImbued,
      identify,
      table,
      weightOf: (thing: Thing) => totalWeight(holdingOf(thing)),
    } satisfies ImbuingService);
  },
  {
    about:
      "Imbuing, from Stygian Abyss on: an artificer at a soul forge gives a craftsman's thing the magic property of their choosing, or unravels magic things into imbuing's ingredients, which Ter Mur's creatures also carry.",
    since: 'sa',
  },
);
