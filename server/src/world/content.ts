import type { EraKey } from './eras.ts';
import { forHaven, type Haven } from './haven.ts';
import { forMagincia, type Magincia } from './magincia.ts';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import type { Logger } from '../log.ts';
import { CREATURES, type CreatureDefinition } from './creatures.ts';
import { Skill } from './skills.ts';

/**
 * Game content as data: creatures, weapons and armour.
 *
 * The server always has a small built-in set. If a content folder is
 * configured, the JSON files of the game's data, made from ServUO's, are
 * loaded over it, which is how a thousand creatures and
 * a few hundred weapons arrive without being typed in. Only what the game can
 * already use is taken from each entry; the rest is ignored until it can be.
 */

export interface WeaponDefinition {
  skill: number;
  damage: readonly [number, number];
  /** Higher is faster; see the swing delay in combat.ts. */
  speed: number;
  /** Strength needed to hold it. */
  strength?: number;
  /** The animation a person swings it with; a one-handed slash if not said. */
  action?: number;
  hitSound?: number;
  missSound?: number;
  /** An axe: Lumberjacking adds to its damage. */
  axe?: boolean;
  /** A bow or crossbow: how far it shoots, the graphic that flies, and the item it uses up. */
  ranged?: { range: number; effect: number; ammo: number };
  /**
   * Its numbers from Age of Shadows on, where they are known: damage, speed
   * and the strength it needs were all changed, and it gained two special
   * moves (by ServUO's names for them). The numbers above are the pre-AOS
   * ones; which are used is the era's rules' to say.
   */
  aos?: {
    damage: readonly [number, number];
    speed: number;
    strength?: number;
    abilities?: readonly [string, string];
    /** From Mondain's Legacy on, where it changed again: its damage, the strength it needs, and its swing in seconds (2.5 for a katana). */
    ml?: { damage: readonly [number, number]; seconds: number; strength?: number };
  };
  /**
   * The era it is a weapon from, where it is one only from a later era than
   * the first: before it, a thing of this graphic is not a weapon at all,
   * and is held (if it is held) as bare hands. The smith's hammer and the
   * sledge hammer are such, weapons from Age of Shadows on and tools always.
   * Its numbers above are then that era's, as there are no earlier ones.
   */
  since?: EraKey;
  /**
   * A weapon only in a thing marked as one (its `asWeapon` data): a graphic that is a tool as well, where the
   * weapon is a thing of its own. The smithy hammer and the sledge hammer a tinker makes, and those of magic loot,
   * are weapons; the smith's hammer and sledge hammer a smith buys are tools only.
   */
  onlyMarked?: boolean;
}

/** What protects against each of the five kinds of harm, from Age of Shadows on: in percent. */
export interface Resists {
  readonly physical: number;
  readonly fire: number;
  readonly cold: number;
  readonly poison: number;
  readonly energy: number;
}

export const RESIST_KINDS: readonly (keyof Resists)[] = [
  'physical',
  'fire',
  'cold',
  'poison',
  'energy',
];

/** Arrows and crossbow bolts, and the graphic each shows in flight. */
export const ARROW = 0x0f3f;
export const BOLT = 0x1bfb;

/** A named part of the map with rules of its own: towns and whether they have guards, dungeons, and places where no house may be built. */
export interface Region {
  name: string;
  /** The map it is on: Felucca (0) if not said. */
  map?: number;
  /**
   * A town (guarded unless it says not), a dungeon (never guarded, and closed
   * to magic travel), a place where no house may be built and nothing
   * else is different (ServUO's NoHousingRegion: Tokuno's dojos), or an area:
   * a part of the map with something of its own for a script to do (a
   * dungeon's icy river, a quest's forest), which is never a town or a
   * dungeon to whoever asks where a spot is. A town if not said.
   */
  kind?: 'town' | 'dungeon' | 'no housing' | 'area';
  guarded: boolean;
  /** Rectangles as x, y, width, height. */
  rects: readonly (readonly [number, number, number, number])[];
  /** Which Haven or Magincia it is of, where it is of one alone: left out of a world whose map has the other. */
  place?: Haven | Magincia;
  /** The expansion it came with, where that is later than its map's: a world in an earlier era does not have it. */
  since?: EraKey;
  /** The expansion that took it away (the Haven of before, until Mondain's Legacy's New Haven): a world of that era or later does not have it. */
  until?: EraKey;
  /** What sort of place it is, where its kind alone does not say: 'mondain' (Mondain's Legacy's dungeons), 'crystal field', 'acid river'. */
  type?: string;
  /** The region it lies within, by name: an area's dungeon. */
  parent?: string;
  /** The heights it reaches, where it does not reach all of them: from `min` and below `max`. */
  z?: { readonly min?: number; readonly max?: number };
}

/** Where ServUO keeps creatures: a spot, how far they roam, how many of each kind, how long it waits, and the expansion it came with. */
export interface SpawnPoint {
  id: string;
  name: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  max: number;
  minDelay: number;
  maxDelay: number;
  entries: readonly SpawnEntry[];
  since?: EraKey;
  /** The expansion that took it away, where one did: not raised in a world of that era or later. */
  until?: EraKey;
  /** Which Haven or Magincia it is of, where it is of one alone: left out of a world whose map has the other. */
  place?: Haven | Magincia;
  /** Where it places (XmlSpawner's X, Y, Width and Height), where that is not the square of its range: a shopkeeper's is the point's own tile. */
  area?: { x1: number; y1: number; x2: number; y2: number };
  /** Its creatures keep to where each appeared (XmlSpawner's IsHomeRangeRelative), not to the point. */
  homeRelative?: boolean;
  /** Spawns all at once, and again only when all are gone. */
  group?: boolean;
  /** Spawns only when a player comes within so many steps. */
  proximity?: number;
  /** Spawns in sequence, from this subgroup (XmlSpawner's SequentialSpawning): see SpawnEntry. */
  sequential?: number;
}

/**
 * What a spawn point keeps: so many of a kind, perhaps coloured, named or at
 * a height. For a point that spawns in sequence, the subgroup it is in (none
 * is 0), and on a subgroup's first entry the kills that move the point on to
 * the next subgroup, the minutes after which, without them, it goes back to
 * another (`resetTo`, 0 if not said), and whether only kills of its own
 * subgroup count.
 */
export interface SpawnEntry {
  kind: string;
  max: number;
  hue?: number;
  name?: string;
  z?: number;
  subgroup?: number;
  killsNeeded?: number;
  resetMinutes?: number;
  resetTo?: number;
  restrictKills?: boolean;
  /** What the spawner names after its kind, for its making, where each is a plain word: an Eodon tribesman's tribe ("Kurak"). */
  args?: readonly string[];
}

/** A spot that takes whoever steps on it somewhere else, perhaps on another map. */
export interface Teleporter {
  from: { x: number; y: number; z: number; map: number };
  to: { x: number; y: number; z: number; map: number };
  /** Which Haven or Magincia it is of, where it is of one alone: left out of a world whose map has the other. */
  place?: Haven | Magincia;
  /** The expansion it came with, where that is later than its map's: it does nothing in a world of an earlier era. */
  since?: EraKey;
  /** The expansion that took it away, where one did: it does nothing in a world of that era or later. */
  until?: EraKey;
  /** The dungeon whose entrance it is, where going in asks something of whoever steps on it (Blighted Grove's bone machete): it does nothing until that dungeon's script says who may pass. */
  requires?: string;
}

/**
 * A named place staff can go to ([go, the panel's Go to list): a dungeon's level, a town's shop,
 * a shrine, an island. `path` is the groups it is listed under ("Dungeons", "Despise").
 */
export interface Place {
  name: string;
  path: readonly string[];
  map: number;
  x: number;
  y: number;
  /** The height to stand at, where it is known; otherwise the ground's there. */
  z?: number;
  /** Which Haven or Magincia it is of, where it is of one alone: left out of a world whose map has the other. */
  place?: Haven | Magincia;
  /** The expansion the region it lies in came with: not offered in a world of an earlier era. */
  since?: EraKey;
  /** The expansion that took the region it lies in away. */
  until?: EraKey;
}

/**
 * One of ServUO's lists of decoration (Data/Decoration): a kind of thing by
 * ServUO's class name, its graphic, its settings ("Hue" "0x835", "Unlit"
 * true), the maps it is for, the expansion it came with where that is later
 * than its map's, and every place it stands (x, y, z, and sometimes more).
 */
export interface DecorationList {
  file: string;
  maps: readonly number[];
  since?: EraKey;
  /** The expansion that took it away, where one did: not placed in a world of that era or later. */
  until?: EraKey;
  /** Which Haven or Magincia it is of, where it is of one alone: left out of a world whose map has the other. */
  place?: Haven | Magincia;
  type: string;
  graphic: number;
  params?: Readonly<Record<string, string | true>>;
  spots: readonly (readonly [number, number, number] | readonly [number, number, number, string])[];
}

/** ServUO's decoration: its lists, the words of its books by class, and what each of its classes is (its chain of classes, whether it does anything of its own, and an add-on's pieces). */
export interface Decoration {
  readonly lists: readonly DecorationList[];
  readonly books: Readonly<
    Record<string, { title: string; author: string; pages: readonly (readonly string[])[] }>
  >;
  readonly classes: Readonly<
    Record<
      string,
      {
        chain: readonly string[];
        acts?: boolean;
        components?: readonly (readonly [graphic: number, dx: number, dy: number, dz: number])[];
      }
    >
  >;
}

export interface Content {
  creatures: Readonly<Record<string, CreatureDefinition>>;
  /** Weapons by item graphic. */
  weapons: ReadonlyMap<number, WeaponDefinition>;
  /** Armour rating by item graphic. Shields are here too: armour that is held, not worn. */
  armor: ReadonlyMap<number, number>;
  /** The strength a piece of armour or a shield asks of its wearer, by item graphic, where it asks any: none is built in. */
  armourStrength?: ReadonlyMap<number, number>;
  /** What armour and shields give against each kind of harm from Age of Shadows on, by item graphic. */
  resists: ReadonlyMap<number, Resists>;
  /** What armour and shields are made of, by item graphic, by ServUO's names: Plate, Chainmail, Studded and so on. */
  materials: ReadonlyMap<number, string>;
  /**
   * How much of an armour's rating gets in the way of meditation, by item graphic:
   * 0 for armour that allows it (leather), 0.5 for studded. Armour not listed hinders in full.
   */
  meditation: ReadonlyMap<number, number>;
  /** Towns. None are built in: without a content folder there are no guards anywhere. */
  regions: readonly Region[];
  /** The world's teleporters (dungeon stairs, the ways between facets): what stepping on a spot does. None are built in. */
  teleporters?: readonly Teleporter[];
  /** Where treasure lies buried in Britannia, which treasure maps lead to. None are built in. */
  treasure?: readonly { x: number; y: number }[];
  /** The places staff can go to by name, on every map and of every era. None are built in. */
  places?: readonly Place[];
  /** What bulk order deeds ask for, by trade: the small orders' lists and the large orders' sets, each a class and its graphic. */
  bulkOrders?: Readonly<
    Record<
      string,
      {
        small: Record<string, readonly { type: string; graphic: number }[]>;
        large: Record<string, readonly { type: string; graphic: number }[]>;
      }
    >
  >;
  /** The world's spawn points, as ServUO's spawn files have them: for staff to raise spawners from. None are built in. */
  spawns?: readonly SpawnPoint[];
  /** The world's decoration, as ServUO's decoration files have it, and the words of the books among it by class: for staff to place. None is built in. */
  decoration?: Decoration;
  /** The trades, by name ("Blacksmithy"), each with what it makes. What is done with them is a script's (scripts/game/crafting/crafting.ts). */
  crafts: Readonly<Record<string, CraftTrade>>;
  /** Where things are to be had from the land, by what is had ("ore", "wood"): which kinds of ground, and which of the map's own fixtures. */
  harvest: Readonly<Record<string, HarvestTiles>>;
}

const BUILT_IN_WEAPONS: readonly (readonly [number, WeaponDefinition])[] = [
  [
    0x0f52,
    {
      skill: Skill.fencing,
      damage: [3, 15],
      speed: 55,
      strength: 1,
      action: 10,
      hitSound: 0x23b,
      missSound: 0x238,
    },
  ], // dagger
  [
    0x0f51,
    {
      skill: Skill.fencing,
      damage: [3, 15],
      speed: 55,
      strength: 1,
      action: 10,
      hitSound: 0x23b,
      missSound: 0x238,
    },
  ],
  ...[0x13b2, 0x13b1].map((id): [number, WeaponDefinition] => [
    id,
    {
      skill: Skill.archery,
      damage: [9, 41],
      speed: 20,
      strength: 20,
      action: 18,
      hitSound: 0x234,
      missSound: 0x238,
      ranged: { range: 10, effect: 0x0f42, ammo: ARROW },
    },
  ]), // bow
  ...[0x0f50, 0x0f4f].map((id): [number, WeaponDefinition] => [
    id,
    {
      skill: Skill.archery,
      damage: [8, 43],
      speed: 18,
      strength: 30,
      action: 19,
      hitSound: 0x234,
      missSound: 0x238,
      ranged: { range: 8, effect: 0x1bfe, ammo: BOLT },
    },
  ]), // crossbow
  ...[0x13fd, 0x13fc].map((id): [number, WeaponDefinition] => [
    id,
    {
      skill: Skill.archery,
      damage: [11, 56],
      speed: 10,
      strength: 40,
      action: 19,
      hitSound: 0x234,
      missSound: 0x238,
      ranged: { range: 8, effect: 0x1bfe, ammo: BOLT },
    },
  ]), // heavy crossbow
];

/** Buckler, wooden, bronze, metal, wooden kite, metal kite and heater shields. */
const BUILT_IN_ARMOR: readonly (readonly [number, number])[] = [
  [0x1b73, 7],
  [0x1b7a, 8],
  [0x1b72, 10],
  [0x1b7b, 11],
  [0x1b78, 12],
  [0x1b74, 16],
  [0x1b76, 23],
];

/** The tiles something is gathered from: kinds of ground by number, and the map's fixtures by graphic. */
export interface HarvestTiles {
  land: readonly number[];
  fixtures: readonly number[];
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** Enough to make a start with no content folder: the commonest mountainside, and the commonest trees. */
const BUILT_IN_HARVEST: Readonly<Record<string, HarvestTiles>> = {
  ore: {
    land: [
      ...range(220, 231),
      ...range(236, 247),
      ...range(252, 263),
      ...range(268, 279),
      ...range(286, 297),
    ],
    fixtures: range(0x053b, 0x0553),
  },
  wood: {
    land: [],
    fixtures: [
      ...range(0x0cca, 0x0cce),
      0x0cd0,
      0x0cd3,
      0x0cd6,
      0x0cd8,
      0x0cda,
      0x0cdd,
      0x0ce0,
      0x0ce3,
      0x0ce6,
    ],
  },
};

/** One thing a trade makes. */
export interface CraftRecipe {
  /** What it is called where the client has no name for its graphic. */
  label: string;
  /** What is made: its graphic. */
  graphic: number;
  /** The other graphics what is made may have: the same thing turned the other way. */
  alsoGraphics?: readonly number[];
  /** What it is listed under: "Bladed", "Shields". */
  group: string;
  /** The client's own words for its name and for its group, by number, where the content has them (the crafting window's). */
  nameCliloc?: number;
  groupCliloc?: number;
  /** The skill at which it can first be tried, and at which it never fails, in points. */
  skill: readonly [min: number, max: number];
  /** What it is made of: so many of something, which may have more than one graphic. */
  needs: readonly {
    label: string;
    graphics: readonly number[];
    amount: number;
    aosAmount?: number;
  }[];
  /** Other skills it takes, by number, and how much of each. */
  alsoSkills?: readonly { skill: number; min: number; max: number }[];
  /** Made as many at a time as there is material for: arrows, shafts. */
  all?: boolean;
  /** Never of exceptional quality. */
  plain?: boolean;
  /** The eras it is made in: since the expansion that brought it, until the one that took it away. Every era, if neither. */
  since?: EraKey;
  until?: EraKey;
  /** The number of the recipe scroll it must be learnt from first (Mondain's Legacy's), if it must. */
  recipe?: number;
  /** The expansion from which it needs no scroll, where it stopped needing one. */
  recipeUntil?: EraKey;
  /** So much less skill than the least it shows is enough to try it, and to learn it from a scroll. */
  minSkillOffset?: number;
  /** Its own chance of success at the least skill, where it is not its trade's: a hollow prism's half. */
  chanceAtMin?: number;
  /** Made only by one who has read the book of basket weaving (Stygian Abyss's baskets). */
  basketWeaving?: boolean;
  /** Made only within two paces of a fire (a cook's charcoal) or of water (Endless Journey's potash). */
  needsHeat?: boolean;
  needsWater?: boolean;
  /** A tinker's container trap: no thing is made, but a trap of this sort is laid on a lockable chest. */
  trap?: 'dart' | 'poison' | 'explosion';
}

/** One thing a trade alters into a gargoyle's (Stygian Abyss's): what it is, by its graphics, and what it becomes. */
export interface CraftAlteration {
  /** What is altered, by name, and its graphics. */
  from: string;
  fromGraphics: readonly number[];
  /** What it becomes, by name, and its graphic (and the other ways it may be turned). */
  to: string;
  graphic: number;
  alsoGraphics?: readonly number[];
  since?: EraKey;
}

export interface CraftTrade {
  /** The skill it is practised with, by number. */
  skill: number;
  /** The chance of making a thing with just enough skill to try, from 0 to 1. */
  chanceAtMin: number;
  recipes: readonly CraftRecipe[];
  /** What it alters into a gargoyle's, if anything. */
  alters?: readonly CraftAlteration[];
}

const INGOT = { label: 'ingots', graphics: [0x1bf2, 0x1bef] };
const BOARD = { label: 'boards', graphics: [0x1bd7] };
/** Enough to make a start with no content folder: arrows and a bow, a dagger and a buckler, and the tools of each trade. */
const BUILT_IN_CRAFTS: Readonly<Record<string, CraftTrade>> = {
  BowFletching: {
    skill: Skill.fletching,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: 'shaft',
        graphic: 0x1bd4,
        group: 'Materials',
        skill: [0, 40],
        needs: [{ ...BOARD, amount: 1 }],
        all: true,
      },
      {
        label: 'arrow',
        graphic: ARROW,
        group: 'Ammunition',
        skill: [0, 40],
        needs: [
          { label: 'shafts', graphics: [0x1bd4], amount: 1 },
          { label: 'feathers', graphics: [0x1bd1], amount: 1 },
        ],
        all: true,
      },
      {
        label: 'crossbow bolt',
        graphic: BOLT,
        group: 'Ammunition',
        skill: [0, 40],
        needs: [
          { label: 'shafts', graphics: [0x1bd4], amount: 1 },
          { label: 'feathers', graphics: [0x1bd1], amount: 1 },
        ],
        all: true,
      },
      {
        label: 'bow',
        graphic: 0x13b2,
        group: 'Weapons',
        skill: [30, 70],
        needs: [{ ...BOARD, amount: 7 }],
      },
    ],
  },
  Blacksmithy: {
    skill: Skill.blacksmithy,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'dagger',
        graphic: 0x0f52,
        group: 'Bladed',
        skill: [-0.4, 49.6],
        needs: [{ ...INGOT, amount: 3 }],
      },
      {
        label: 'buckler',
        graphic: 0x1b73,
        group: 'Shields',
        skill: [-25, 25],
        needs: [{ ...INGOT, amount: 10 }],
      },
    ],
  },
  Tinkering: {
    skill: Skill.tinkering,
    chanceAtMin: 0,
    recipes: [
      {
        label: "tinker's tools",
        graphic: 0x1eb8,
        group: 'Tools',
        skill: [10, 60],
        needs: [{ ...INGOT, amount: 2 }],
      },
      {
        label: 'tongs',
        graphic: 0x0fbb,
        group: 'Tools',
        skill: [35, 85],
        needs: [{ ...INGOT, amount: 1 }],
      },
      {
        label: "fletcher's tools",
        graphic: 0x1022,
        group: 'Tools',
        skill: [35, 85],
        needs: [{ ...INGOT, amount: 3 }],
      },
      {
        label: 'pickaxe',
        graphic: 0x0e86,
        group: 'Tools',
        skill: [40, 90],
        needs: [{ ...INGOT, amount: 4 }],
      },
      {
        label: 'hatchet',
        graphic: 0x0f43,
        group: 'Tools',
        skill: [30, 80],
        needs: [{ ...INGOT, amount: 4 }],
      },
    ],
  },
};

export const builtInContent = (): Content => ({
  creatures: CREATURES,
  weapons: new Map(BUILT_IN_WEAPONS),
  armor: new Map(BUILT_IN_ARMOR),
  resists: new Map(),
  materials: new Map(),
  meditation: new Map(),
  regions: [],
  crafts: BUILT_IN_CRAFTS,
  harvest: BUILT_IN_HARVEST,
});

/** The shapes of the extracted files, as far as they are used here. */
interface ExtractedCreature {
  /** The expansion that brought it, where its folder or the world's spawns say. */
  since?: EraKey;
  /** From Age of Shadows on: what it shrugs off of each kind of harm, as ranges, and what its blows are made of. */
  resists?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', [number, number]>>;
  damageTypes?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
  name?: string;
  nameList?: string;
  bodyIds?: number[];
  hue?: number;
  hits?: [number, number];
  damage?: [number, number];
  skills?: Record<string, [number, number]>;
  fightMode?: string;
  rangePerception?: number;
  passiveSpeed?: number;
  virtualArmor?: number;
  gold?: [number, number];
  fame?: number;
  karma?: number;
  treasureMapLevel?: number;
  hideType?: string;
  ridable?: boolean;
  packAnimal?: boolean;
  str?: [number, number];
  tamable?: boolean;
  minTameSkill?: number;
  controlSlots?: number;
}

interface ExtractedRecipe {
  item?: string;
  itemIds?: number[];
  name?: string;
  nameCliloc?: number;
  group?: string;
  groupCliloc?: number;
  skill?: [number, number];
  needs?: { item?: string; itemIds?: number[]; amount?: number; aosAmount?: number }[];
  alsoSkills?: { skill?: string; min?: number; max?: number }[];
  useAllRes?: boolean;
  neverExceptional?: boolean;
  since?: EraKey;
  until?: EraKey;
  recipe?: number;
  recipeUntil?: EraKey;
  minSkillOffset?: number;
  chanceAtMin?: number;
  basketWeaving?: boolean;
  needsHeat?: boolean;
  needsWater?: boolean;
  /** Which of its class's pieces it makes, where one class makes many (Time of Legends' house pieces: `RoughBlock`, `LeftMetalDoor_S_In`). */
  piece?: string;
  trap?: 'dart' | 'poison' | 'explosion';
  /** The drink its `BaseBeverage` is, where it is not water: milk for milk chocolate, wine for a colour fixative. */
  beverage?: string;
}

interface ExtractedTrade {
  skill?: string;
  chanceAtMin?: number;
  recipes?: ExtractedRecipe[];
  alters?: { from?: string; fromIds?: number[]; to?: string; toIds?: number[]; since?: EraKey }[];
}

/** ServUO's names for the skills that trades and their recipes ask for. */
const CRAFT_SKILLS: Readonly<Record<string, number>> = {
  Alchemy: Skill.alchemy,
  Blacksmith: Skill.blacksmithy,
  Fletching: Skill.fletching,
  Carpentry: Skill.carpentry,
  Cartography: Skill.cartography,
  Cooking: Skill.cooking,
  Inscribe: Skill.inscription,
  Tailoring: Skill.tailoring,
  Tinkering: Skill.tinkering,
  Magery: Skill.magery,
  Lumberjacking: Skill.lumberjacking,
  Mining: Skill.mining,
  Musicianship: Skill.musicianship,
};

/**
 * What the client calls the groups that the scripts give only by number.
 * The words are ours, kept to what each group plainly holds.
 */
const CRAFT_GROUPS: Readonly<Record<number, string>> = {
  1044457: 'Materials',
  1044565: 'Ammunition',
  1044566: 'Weapons',
  1062760: 'Armor',
  1044294: 'Other',
  1044291: 'Furniture',
  1044292: 'Containers',
  1044293: 'Instruments',
  1044290: 'Add-ons',
  1044297: 'Anvils and forges',
  1044298: 'Tailoring and cooking',
  1111809: 'Training',
  1044448: 'Maps',
  1044050: 'Miscellaneous',
  1044495: 'Ingredients',
  1044496: 'Preparations',
  1044497: 'Baking',
  1044498: 'Barbecue',
  1116348: 'Healing and curative',
  1116349: 'Enhancement',
  1116350: 'Toxic',
  1116351: 'Explosive',
  1044501: 'Decorations',
  1044502: 'Furniture',
  1044503: 'Statues',
  1111704: 'Armor',
  // Stygian Abyss's: a glassblower's glass sword and staff, a mason's stone armour and war sword.
  1111745: 'Weapons',
  1111705: 'Armor',
  1111719: 'Weapons',
};

/** "IronIngot" to "iron ingot": what a thing is called when all that is known of it is its class. */
// "BasePoisonPotion" is any poison potion: the base of a sort reads as the sort.
const wordsOf = (className: string): string =>
  className
    .replace(/^Base(?=[A-Z])/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase();

function tradeFrom(e: ExtractedTrade): CraftTrade | undefined {
  const skill = CRAFT_SKILLS[e.skill ?? ''];
  if (skill === undefined) return undefined;
  const recipes: CraftRecipe[] = [];
  for (const r of e.recipes ?? []) {
    const graphic = r.itemIds?.[0];
    const [min, max] = r.skill ?? [];
    // A deed (for something placed in a house) is made as any thing is; what it places is the game's own (game/housing/).
    if (graphic === undefined || min === undefined || max === undefined || !r.item) continue;
    const needs = (r.needs ?? []).flatMap((n) =>
      n.itemIds?.length && n.amount && n.item
        ? [
            {
              // A cook's beverage is the water in it; a poison or explosion potion of any strength will do (a trap's).
              label:
                n.item === 'BaseBeverage'
                  ? (r.beverage ?? 'water')
                  : n.item === 'BasePoisonPotion'
                    ? 'poison potions'
                    : n.item === 'BaseExplosionPotion'
                      ? 'explosion potions'
                      : wordsOf(n.item),
              graphics: n.itemIds,
              amount: n.amount,
              ...(n.aosAmount ? { aosAmount: n.aosAmount } : {}),
            },
          ]
        : [],
    );
    const alsoSkills = (r.alsoSkills ?? []).flatMap((s) => {
      const id = CRAFT_SKILLS[s.skill ?? ''];
      return id !== undefined && s.min !== undefined && s.max !== undefined
        ? [{ skill: id, min: s.min, max: s.max }]
        : [];
    });
    // Whatever it needs that could not be read, it cannot be made without.
    if (
      needs.length === 0 ||
      needs.length !== (r.needs ?? []).length ||
      alsoSkills.length !== (r.alsoSkills ?? []).length
    )
      continue;
    recipes.push({
      // A house piece is named by the piece it is: one class makes them all.
      // A container trap by its sort: "dart trap".
      label:
        r.name ??
        (r.piece
          ? wordsOf(r.piece).replaceAll('_', ' ')
          : r.trap
            ? `${r.trap} trap`
            : wordsOf(r.item)),
      graphic,
      ...((r.itemIds?.length ?? 0) > 1 ? { alsoGraphics: r.itemIds!.slice(1) } : {}),
      group: r.group ?? CRAFT_GROUPS[r.groupCliloc ?? 0] ?? 'Other',
      ...(typeof r.nameCliloc === 'number' && r.nameCliloc > 0 ? { nameCliloc: r.nameCliloc } : {}),
      ...(typeof r.groupCliloc === 'number' && r.groupCliloc > 0
        ? { groupCliloc: r.groupCliloc }
        : {}),
      skill: [min, max],
      needs,
      ...(alsoSkills.length > 0 ? { alsoSkills } : {}),
      ...(r.useAllRes ? { all: true } : {}),
      ...(r.neverExceptional ? { plain: true } : {}),
      ...(r.since ? { since: r.since } : {}),
      ...(r.until ? { until: r.until } : {}),
      ...(r.recipe !== undefined ? { recipe: r.recipe } : {}),
      ...(r.recipeUntil ? { recipeUntil: r.recipeUntil } : {}),
      ...(r.minSkillOffset ? { minSkillOffset: r.minSkillOffset } : {}),
      ...(typeof r.chanceAtMin === 'number'
        ? { chanceAtMin: Math.min(1, Math.max(0, r.chanceAtMin)) }
        : {}),
      ...(r.basketWeaving ? { basketWeaving: true } : {}),
      ...(r.needsHeat ? { needsHeat: true } : {}),
      ...(r.needsWater ? { needsWater: true } : {}),
      ...(r.trap === 'dart' || r.trap === 'poison' || r.trap === 'explosion'
        ? { trap: r.trap }
        : {}),
    });
  }
  const alters = (e.alters ?? []).flatMap((a): CraftAlteration[] =>
    a.from && a.to && a.fromIds?.length && a.toIds?.length
      ? [
          {
            from: wordsOf(a.from),
            fromGraphics: a.fromIds,
            to: wordsOf(a.to),
            graphic: a.toIds[0]!,
            ...(a.toIds.length > 1 ? { alsoGraphics: a.toIds.slice(1) } : {}),
            ...(a.since ? { since: a.since } : {}),
          },
        ]
      : [],
  );
  return recipes.length > 0
    ? {
        skill,
        chanceAtMin: Math.min(1, Math.max(0, e.chanceAtMin ?? 0)),
        recipes,
        ...(alters.length > 0 ? { alters } : {}),
      }
    : undefined;
}

/**
 * Fight modes in which a creature attacks on sight. Three go for whoever is
 * nearest, weakest or strongest. Two choose by karma: "Good" goes for those
 * whose karma is above nothing (the void's creatures) and is as hostile as
 * the three; "Evil" goes only for those whose karma is below it (a pixie, a
 * unicorn), and is no monster to anyone else, so its name is not red.
 */
const HOSTILE_MODES: readonly string[] = ['Closest', 'Weakest', 'Strongest', 'Good'];
const WATCHFUL_MODES: readonly string[] = [...HOSTILE_MODES, 'Evil'];
const GOES_FOR: Readonly<Record<string, 'evil' | 'good'>> = { Evil: 'evil', Good: 'good' };
/** People need clothes, which extracted creatures do not carry, so they are left out for now. */
const PERSON_BODIES: readonly number[] = [400, 401, 402, 403, 605, 606, 666, 667];

function readJson<T>(path: string): Record<string, T> | undefined {
  return existsSync(path)
    ? (JSON.parse(readFileSync(path, 'utf8')) as Record<string, T>)
    : undefined;
}

/** "GreatHart" to "a great hart", for creatures whose name is not stated plainly. */
function nameFromClass(className: string): string {
  const words = className.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return `${/^[aeiou]/.test(words) ? 'an' : 'a'} ${words}`;
}

function creatureFrom(
  className: string,
  e: ExtractedCreature,
  builtIn: CreatureDefinition | undefined,
): CreatureDefinition | undefined {
  if (!e.bodyIds?.length || !e.hits || !e.damage) return undefined;
  if (e.bodyIds.some((body) => PERSON_BODIES.includes(body))) return undefined;
  const hostile = HOSTILE_MODES.includes(e.fightMode ?? '');
  const watchful = WATCHFUL_MODES.includes(e.fightMode ?? '');
  const goesFor = GOES_FOR[e.fightMode ?? ''];
  const middle = (range: [number, number] | undefined): number | undefined =>
    range ? Math.round((range[0] + range[1]) / 2) : undefined;
  const wrestling = e.skills?.['Wrestling'];
  const tactics = middle(e.skills?.['Tactics']);
  const anatomy = middle(e.skills?.['Anatomy']);
  const str = middle(e.str);
  const gold = e.gold ?? builtIn?.gold;
  return {
    name: e.name ?? nameFromClass(e.nameList ?? className),
    ...(e.since ? { since: e.since } : {}),
    bodies: e.bodyIds,
    ...(e.hue !== undefined ? { hue: e.hue } : {}),
    hits: e.hits,
    stepMs: Math.round(Math.min(1, Math.max(0.2, e.passiveSpeed ?? 0.4)) * 1000),
    notoriety: hostile ? 6 : 3,
    damage: e.damage,
    swingMs: 2000,
    wrestling: wrestling ? Math.round((wrestling[0] + wrestling[1]) / 2) : 0,
    aggroRange: watchful ? Math.min(10, e.rangePerception ?? 10) : 0,
    ...(goesFor ? { goesFor } : {}),
    ...(tactics !== undefined ? { tactics } : {}),
    ...(anatomy !== undefined ? { anatomy } : {}),
    ...(str !== undefined ? { str } : {}),
    ...(e.virtualArmor ? { armor: e.virtualArmor } : {}),
    ...(gold ? { gold } : {}),
    // What killing one is worth to its killer's fame and karma (karma below nothing for an evil thing).
    ...(e.fame !== undefined ? { fame: e.fame } : {}),
    ...(e.karma !== undefined ? { karma: e.karma } : {}),
    // How rich a chest it guards (a paragon's), and what sort of hides it yields, from Age of Shadows on.
    ...(e.treasureMapLevel !== undefined && e.treasureMapLevel >= 0
      ? { treasureLevel: e.treasureMapLevel }
      : {}),
    ...(e.hideType && e.hideType !== 'Regular'
      ? { hideKind: e.hideType.toLowerCase() as 'spined' | 'horned' | 'barbed' }
      : {}),
    ...(e.ridable ? { ridable: true } : {}),
    ...(e.packAnimal ? { packAnimal: true } : {}),
    ...(e.tamable && e.minTameSkill !== undefined ? { taming: e.minTameSkill } : {}),
    ...(e.tamable && e.controlSlots !== undefined && e.controlSlots !== 1
      ? { petSlots: e.controlSlots }
      : {}),
    ...(e.resists && Object.keys(e.resists).length > 0 ? { resists: e.resists } : {}),
    ...(e.damageTypes && Object.keys(e.damageTypes).length > 0
      ? { damageTypes: e.damageTypes }
      : {}),
  };
}

const CONTENT_DIR = 'content';
const LEGACY_CONTENT_DIR = 'content/generated';

/** A new shard prefers the current layout and can also use an existing legacy layout. */
export function suggestedContentDir(serverDir: string): string | null {
  return (
    [CONTENT_DIR, LEGACY_CONTENT_DIR].find((dir) =>
      existsSync(join(serverDir, dir, 'creatures.json')),
    ) ?? null
  );
}

/** Follow the relocated game data when an existing config still names its old folder. */
export function resolveContentDir(dir: string): string {
  const folder = resolve(dir);
  const parent = dirname(folder);
  return basename(folder) === basename(LEGACY_CONTENT_DIR) &&
    basename(parent) === CONTENT_DIR &&
    !existsSync(folder) &&
    existsSync(join(parent, 'creatures.json'))
    ? parent
    : dir;
}

/** Loads extracted content from a folder over the built-in set. A missing folder or file is not an error. */
export function loadContent(
  dir: string | null,
  log: Logger,
  haven?: Haven,
  magincia?: Magincia,
): Content {
  const content = builtInContent();
  if (!dir) return content;
  dir = resolveContentDir(dir);
  if (!existsSync(dir)) {
    log.warn(`content folder ${dir} does not exist; using built-in content only`);
    return content;
  }

  const creatures: Record<string, CreatureDefinition> = { ...CREATURES };
  for (const [className, entry] of Object.entries(
    readJson<ExtractedCreature>(join(dir, 'creatures.json')) ?? {},
  )) {
    const key = className.toLowerCase();
    const definition = creatureFrom(className, entry, CREATURES[key]);
    if (definition) creatures[key] = definition;
  }

  // A weapon's numbers and armour's are their item scripts' (game/items/catalogue), laid over these as the scripts are read.
  const { weapons, armor, resists, materials, meditation } = builtInContent();

  log.info(`content loaded from ${dir}: ${Object.keys(creatures).length} creatures`);
  const listed = existsSync(join(dir, 'regions.json'))
    ? (JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Region[])
    : [];
  // What is of one Haven alone is kept only for the Haven the world's map has (haven.ts), and so for Magincia (magincia.ts).
  let leftOut = 0;
  let maginciaLeftOut = 0;
  const here = <T extends { place?: string }>(things: T[]): T[] => {
    const forHere = haven === undefined ? things : things.filter((one) => forHaven(one, haven));
    leftOut += things.length - forHere.length;
    if (magincia === undefined) return forHere;
    const kept = forHere.filter((one) => forMagincia(one, magincia));
    maginciaLeftOut += forHere.length - kept.length;
    return kept;
  };
  const regions = here(
    listed.filter((region) => typeof region.name === 'string' && Array.isArray(region.rects)),
  );
  log.info(
    `${regions.filter((region) => (region.kind ?? 'town') === 'town').length} towns (${regions.filter((region) => region.guarded).length} guarded), ${regions.filter((region) => region.kind === 'dungeon').length} dungeons, ${regions.filter((region) => region.kind === 'no housing').length} places with no housing and ${regions.filter((region) => region.kind === 'area').length} areas`,
  );

  // A trade that is in the data is taken from it whole; one that is not keeps what is built in.
  const crafts: Record<string, CraftTrade> = { ...BUILT_IN_CRAFTS };
  for (const [name, entry] of Object.entries(
    readJson<ExtractedTrade>(join(dir, 'crafts.json')) ?? {},
  )) {
    const trade = tradeFrom(entry);
    if (trade) crafts[name] = trade;
  }
  log.info(
    `${Object.keys(crafts).length} trades with ${Object.values(crafts).reduce((sum, trade) => sum + trade.recipes.length, 0)} recipes`,
  );
  const harvest: Record<string, HarvestTiles> = { ...BUILT_IN_HARVEST };
  for (const [name, tiles] of Object.entries(
    readJson<Partial<HarvestTiles>>(join(dir, 'harvest.json')) ?? {},
  )) {
    if (Array.isArray(tiles.land) && Array.isArray(tiles.fixtures))
      harvest[name] = { land: tiles.land, fixtures: tiles.fixtures };
  }
  const isSpot = (s: unknown): boolean =>
    typeof s === 'object' &&
    s !== null &&
    ['x', 'y', 'z', 'map'].every((k) => Number.isInteger((s as Record<string, unknown>)[k]));
  const teleporters = here(
    (
      (readJson<Teleporter>(join(dir, 'teleporters.json')) as unknown as
        Teleporter[] | undefined) ?? []
    ).filter((t) => isSpot(t?.from) && isSpot(t?.to)),
  );
  log.info(`${teleporters.length} teleporters`);
  const treasure = (
    (readJson<{ x: number; y: number }>(join(dir, 'treasure.json')) as unknown as
      { x: number; y: number }[] | undefined) ?? []
  ).filter((t) => Number.isInteger(t?.x) && Number.isInteger(t?.y));
  const places = here(
    ((readJson<Place>(join(dir, 'places.json')) as unknown as Place[] | undefined) ?? []).filter(
      (p) =>
        typeof p?.name === 'string' &&
        Array.isArray(p.path) &&
        ['map', 'x', 'y'].every((k) =>
          Number.isInteger((p as unknown as Record<string, unknown>)[k]),
        ),
    ),
  );
  log.info(`${places.length} named places`);
  const spawns = here(
    (
      (readJson<SpawnPoint>(join(dir, 'spawns.json')) as unknown as SpawnPoint[] | undefined) ?? []
    ).filter(
      (p) =>
        typeof p?.id === 'string' &&
        Array.isArray(p.entries) &&
        [p.map, p.x, p.y, p.z].every(Number.isInteger),
    ),
  );
  log.info(`${spawns.length} spawn points`);
  const bulkOrders =
    (readJson<unknown>(join(dir, 'bulk-orders.json')) as unknown as Content['bulkOrders']) ?? {};
  const decorated = readJson<unknown>(join(dir, 'decoration.json')) as unknown as
    { lists?: unknown; books?: unknown; classes?: unknown } | undefined;
  const decoration = {
    lists: here(
      (Array.isArray(decorated?.lists) ? (decorated.lists as DecorationList[]) : []).filter(
        (list) =>
          typeof list?.type === 'string' &&
          Number.isInteger(list.graphic) &&
          Array.isArray(list.maps) &&
          Array.isArray(list.spots),
      ),
    ),
    books: (typeof decorated?.books === 'object' && decorated.books !== null
      ? decorated.books
      : {}) as Decoration['books'],
    classes: (typeof decorated?.classes === 'object' && decorated.classes !== null
      ? decorated.classes
      : {}) as Decoration['classes'],
  };
  log.info(
    `${decoration.lists.reduce((sum, list) => sum + list.spots.length, 0)} pieces of decoration`,
  );
  if (leftOut > 0)
    log.info(
      `${leftOut} regions, teleporters, spawn points and lists of decoration left out: they are for ${haven === 'old haven' ? 'New Haven' : 'Haven as it was before New Haven'}, and this world's map has ${haven === 'old haven' ? 'Haven as it was before it' : 'New Haven'}`,
    );
  if (maginciaLeftOut > 0)
    log.info(
      `${maginciaLeftOut} regions and lists of decoration left out: they are for ${magincia === 'old magincia' ? 'New Magincia' : 'Magincia as it was before it fell'}, and this world's map has ${magincia === 'old magincia' ? 'Magincia as it was before' : 'New Magincia'}`,
    );
  return {
    creatures,
    weapons,
    armor,
    resists,
    materials,
    meditation,
    regions,
    teleporters,
    treasure,
    places,
    bulkOrders,
    spawns,
    decoration,
    crafts,
    harvest,
  };
}
