import {
  client,
  item,
  system,
  type Being,
  type CanvasPart,
  type Spot,
  type Thing,
} from '@uojs/server/scripting';
import type { Beverages } from '../../items/beverages.ts';
import type { Potions } from '../../items/potions.ts';
import { draw as drawFromKeg, heldIn, potionIn as kegPotion } from '../../items/potion-keg.ts';
import type { BuffIcons } from '../../combat/_buff-icons.ts';
import {
  PLANT_COLOURS,
  PECULIAR_GROUPS,
  randomBonsai,
  PLANT_KINDS,
  colourOf,
  crossColours,
  crossKinds,
  crossable,
  isBright,
  kindWords,
  plantKind,
  reproduces,
  resourceOf,
  seedName,
} from './_data.ts';
import { bedHeight } from '../store-items/_data.ts';
import { HOUSING_PLOTS, NO_GARDENS, within } from '../new-magincia/_data.ts';
import {
  Sheet,
  accessWindow,
  button,
  previews,
  row,
  text,
  window,
  windowKind,
  type Choice,
} from '../../_ui/index.ts';

/**
 * Plant growing, in every era this server offers: it asks no era of the
 * game but one, Mondain's Legacy halving the fertile dirt a bowl takes.
 *
 * A plant bowl, bought from a gardener or a provisioner, is filled from a
 * patch of dirt (any dirt, furrows and the like, land or scenery,
 * within three paces), or with forty fertile dirt (twenty from Mondain's
 * Legacy on) from the pack for a bowl of
 * fertile dirt. A seed is planted in a bowl whose dirt has been softened with
 * water; the bowl must be in the pack (or bank) or locked down in a house.
 *
 * Once a day (every 23 hours) a plant is looked at: a
 * locked-down one within the minute it is due, one in a pack or bank when its
 * owner next enters the game. One anywhere else does not grow
 * ("!" in its window). Potions poured on it work first (greater poison kills
 * pests, greater cure fungus, greater heal its poison and disease, or heals
 * it), then its ills hurt it (pests, fungus, poison, disease, too much water
 * or too little); then, if it is healthy, it grows a stage (two, one time in
 * ten, in fertile dirt), up to the ninth. Then it may catch pests and fungus
 * (the likelier the wetter, the more flowery and the brighter it is, the less
 * the more greater strength was poured on it), dries out a little, and the
 * poison and cure poured on it beyond what was needed turn into poison and
 * disease. Every pouring of water or a potion puts off its next look by a day.
 * A plant whose health runs out dies: back to a bowl of dirt
 * before it is grown, dead twigs after.
 *
 * Grown (stage seven) a plant of the seventeen crossable kinds gives pollen;
 * at stage nine it is pollinated by itself if no one has crossed it. Pollen
 * taken to another grown plant crosses them: the seeds it bears are of a kind
 * and colour between the two (_data.ts). At stage nine each day gives
 * a seed, up to eight, if it was pollinated, and, for a bright red elephant
 * ear plant, ponytail palm or century plant, a bright orange poppy, bulrush or
 * pampas grass, or a bright green snake plant or barrel cactus, a resource:
 * red leaves, orange petals or green thorns, up to eight. Black, white and
 * the rare colours are mutations: no pollen, no seeds. A plant at stage nine
 * may be set to decorative: it needs nothing, and gives nothing, again
 * (but from Stygian Abyss on clippers cut it, bowl and all, into plant
 * clippings or dry reeds of its colour: game/crafting/staining.ts).
 * Emptied, a bowl gives back its bowl, and its seed if it was no more than a
 * sapling.
 *
 * Locked down, a plant is used by the house's owner, whoever locked it down,
 * and, from Age of Shadows on, whoever its access level lets (Set Access
 * Level on its menu, for the owner: Owner Only, Co-Owners, Friends, from
 * Samurai Empire Guild Members, or Anyone): owners only, until it is set.
 * In a secure container, the container's level says who may.
 *
 * Red leaves seal a book's ink against writing; an orange petal eaten keeps
 * off any poison short of lethal for five minutes (from Stygian Abyss with
 * its icon, and a deadly poison or worse overcomes it one bite in four,
 * 1053093); a green thorn pushed into
 * the ground of Felucca or Trammel brings up what lives in it: reagents from
 * dirt, a vorpal bunny from furrows, a whipping vine from a swamp, ice worms
 * and snakes from snow, and from sand a hole into the solen hive for a minute.
 *
 * Differences: the plant windows' help buttons open a few lines of help here,
 * not the client's help topic (which ClassicUO does not show).
 *
 * From High Seas, raised garden beds (Publish 70.0.4; from Endless Journey
 * the field garden bed too): a house's add-on (game/housing/addons.ts), each
 * of its pieces a plot. A co-owner plants a seed in one (500364 to anyone
 * else; 1150367 where something grows), asked first whether to use twenty
 * fertile dirt if there is any in the pack. A plant there needs no water, no
 * potions and no care, and is never ill: it grows as a healthy one does, and
 * bears its seeds and resources as in a bowl. It is tended by the house's
 * owner, and by whoever planted it (any of their account) while they are a
 * co-owner (1150511 to another co-owner, 1150327 to anyone else). Set to decorative it goes to the pack, and
 * the plot is free; emptied, a seed or sapling comes back as its seed, and a
 * grown plant is lost. The bed cannot be taken up while anything grows in it
 * (1150383), and what grows in it goes with a house that falls.
 *
 * From High Seas, New Magincia's public gardens (Publish 70): a hoe, sold by
 * gardeners, tills the grass or dirt of Magincia (1150492) for a plant in
 * the ground, the planter's alone ("Only the owner of the seed can take care
 * of the plant", 1061856 to anyone else), not about the bazaar, the docks,
 * the bank's square, the moongate or two paces of a housing plot (1150457),
 * not on another (1150367), nor more than thirty-four within seventeen tiles
 * (1150491), nor while riding or in another form; four days before its
 * planter may till again (1150459), the mound going, and the wait with it,
 * if no seed is planted in two minutes. It grows as a bowl's plant does,
 * bearing neither seeds nor resources ("Seed- and resource-bearing plants
 * will not produce seeds or resources when planted this way"); plants that
 * block movement are not planted side by side (1150434). Its tooltip says
 * who planted it in Magincia and when (1150474, 1150478); set to decorative
 * it is dug up into the pack, keeping those and the day it was harvested
 * (1150490); emptied, the plot is abandoned (1150439). One that dies is
 * cleared away two to five minutes after, twigs or mound, and its planter
 * may till again. A gardener's contract
 * (Publish 89, February 2015) has a plant tended for two weeks, without
 * ills or thirst, once in a calendar month (1155760 to 1155763): it grows
 * as a healthy plant does, its dirt is soft, and nothing is poured on it
 * ("You don't need to water it.", 1150619). A restart takes an unplanted
 * mound away and frees its planter to till again. Publish
 * 70's "blue crystals" that "advance the growth of a plant in Magincia" are
 * left out: no source says what they are or where they come from.
 *
 * The peculiar plants (_data.ts, from Mondain's Legacy's Publish 55)
 * grow as any, from a seed called "peculiar seed" (the cocoa tree's
 * "fragrant seed") until what it is shows; they never cross. Flax, sugar
 * canes and the cocoa tree bear seeds of their own kind as they grow; the
 * cocoa tree gives cocoa pulp, and from Stygian Abyss (Publish 64) flax
 * gives cotton, the cypresses bark fragments and the sugar canes sacks of
 * sugar. The insane dryad, titan, tsuki wolf, juka mage, kappa, plague
 * beast, ant lion, mummy, serpentine dragon, hiryu, terathan warrior and
 * wisp carry a seed of their group one time in three (the dryad three in
 * five) from Mondain's Legacy on, and Time of Legends' wild tigers one
 * time in three, of any group (four, three, two and one in ten). The bonsai trees (Samurai Empire's) grow
 * the same way from a seed known by its rarity until it shows ("a common
 * seed"); Serado always carries one, and Tokuno's yamandon, deathwatch
 * beetles, oni, fan dancers, hiryu, lesser hiryu, bake kitsune, ladies of
 * the snow, rune beetles and yomotsu from a quarter to half the time. From
 * Stygian Abyss one seed gathered in
 * twenty is a Seed of Renewal, an imbuing ingredient, in its place ("less
 * than 5%", gathered "randomly from any seed producing plant").
 *
 * Offered as "plants".
 */

const DAY_MS = 23 * 3600 * 1000;
const BOWL = 0x15fd;
const DIRT_BOWL = 0x1602;
const GREEN_BOWL = 0x1600;
const TWIGS = 0x1b9d;
const BOTTLE = 0x0f0e;
const FERTILE_DIRT = 0x0f81;
const DIRT_NEEDED = 40;
/** New Magincia's plants in the ground: a patch of dirt (until a plant), then a young plant's green. */
const MOUND = 0x0913;
const MOUND_GREEN = 0x0c62;
/** A sapling in a garden bed. */
const BED_SAPLING = 0x0c7e;
/** The fertile dirt a garden bed's plot takes. */
const BED_DIRT = 20;
/** A gardener's contract: two weeks; one may begin once in a calendar month. */
const CONTRACT_MS = 14 * 86_400_000;
/** Between one New Magincia planting and the next, for a player: four days ("3 days, 23 hours, 59 minutes"). */
const MAGINCIA_DELAY_MS = 4 * 86_400_000;
/** Of New Magincia's plants, at most so many within so many tiles ("limit 34 in a 17 x 17 area"). */
const MAGINCIA_CROWD = 34;
const MAGINCIA_REACH = 17;
const HOE = 0x0e86;
const HOE_HUE = 2524;
const ML_DIRT_NEEDED = 20;
/** How often, from Stygian Abyss, a seed gathered is a Seed of Renewal. */
const SEED_OF_RENEWAL = 0.05;
/** Of the creatures that carry peculiar seeds, from Mondain's Legacy: each one's group (_data.ts), by its kind. */
const SEED_CARRIERS: Readonly<Record<string, number>> = {
  insanedryad: 0,
  titan: 0,
  tsukiwolf: 0,
  jukamage: 1,
  kappa: 1,
  plaguebeast: 1,
  antlion: 2,
  mummy: 2,
  serpentinedragon: 2,
  hiryu: 3,
  terathanwarrior: 3,
  wisp: 3,
};
/**
 * The wild tigers of Time of Legends carry a peculiar seed one time in three too, of any of
 * the four groups, the first most often: four, three, two and one in ten.
 */
const WILD_TIGERS: ReadonlySet<string> = new Set(['wildtiger', 'wildwhitetiger', 'wildblacktiger']);
const TIGER_GROUPS: readonly number[] = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3];

/**
 * Of Tokuno's creatures, from Samurai Empire: how often each carries a bonsai
 * seed, by its kind. Serado always; the yamandon and the deathwatch beetle
 * half the time; the oni, fan dancer and both hiryu a third; the bake
 * kitsune, lady of the snow, rune beetle and the three yomotsu a quarter.
 */
const BONSAI_CARRIERS: Readonly<Record<string, number>> = {
  serado: 1,
  yamandon: 0.5,
  deathwatchbeetle: 0.5,
  oni: 0.33,
  fandancer: 0.33,
  hiryu: 0.33,
  lesserhiryu: 0.33,
  bakekitsune: 0.25,
  ladyofthesnow: 0.25,
  runebeetle: 0.25,
  yomotsuelder: 0.25,
  yomotsupriest: 0.25,
  yomotsuwarrior: 0.25,
};

/** Stages: 0 a bowl of dirt, 1 a seed, 2 and 3 a sapling, 4 to 6 a plant, 7 to 9 grown; then decorative, and dead twigs. */
const SEED = 1;
const SAPLING = 2;
const PLANT = 4;
const GROWN = 7;
const LAST = 9;
const DECORATIVE = 10;
const DEAD = 11;

type Indicator = 'none' | 'invalid' | 'not healthy' | 'delay' | 'grown' | 'double grown';
type Level = 'owner' | 'co-owner' | 'friend' | 'guild' | 'anyone';

/** How a growing plant is. */
interface Growth {
  fertile: boolean;
  next: number;
  indicator: Indicator;
  water: number;
  hits: number;
  infestation: number;
  fungus: number;
  poison: number;
  disease: number;
  poisonPotion: number;
  curePotion: number;
  healPotion: number;
  strengthPotion: number;
  pollinated: boolean;
  seedType: string;
  seedHue: string;
  availableSeeds: number;
  leftSeeds: number;
  availableResources: number;
  leftResources: number;
}

/** A plant of New Magincia's public gardens (High Seas): who planted it, when, when it was dug up, and when a gardener's contract began. */
interface MaginciaGarden {
  owner: number;
  ownerName: string;
  planted: number;
  harvested?: number;
  contract?: number;
  /** Dead in the ground: when what is left of it is cleared away. */
  goesAt?: number;
}

interface PlantData {
  status: number;
  type: string;
  hue: string;
  showType: boolean;
  level: Level;
  /** Planted in New Magincia's ground, not in a bowl. */
  magincia?: MaginciaGarden;
  /** Planted in a garden bed, not in a bowl: the piece it grows in, and whose account planted it. */
  bed?: { piece: number; account: string | undefined };
  /** Nothing once it is decorative or dead. */
  growth?: Growth;
}

const clamp = (value: number, most: number): number => Math.max(0, Math.min(most, value));
const maxHits = (status: number): number => 10 + status * 2;
const between = (low: number, high: number): number =>
  low + Math.floor(Math.random() * (high - low + 1));

function freshGrowth(status: number, fertile: boolean): Growth {
  return {
    fertile,
    next: Date.now() + DAY_MS,
    indicator: 'none',
    water: 0,
    hits: maxHits(status),
    infestation: 0,
    fungus: 0,
    poison: 0,
    disease: 0,
    poisonPotion: 0,
    curePotion: 0,
    healPotion: 0,
    strengthPotion: 0,
    pollinated: false,
    seedType: PLANT_KINDS[0]!.name,
    seedHue: 'plain',
    availableSeeds: 0,
    leftSeeds: 8,
    availableResources: 0,
    leftResources: 8,
  };
}

const contracted = (data: PlantData): boolean =>
  data.magincia?.contract !== undefined && Date.now() < data.magincia.contract + CONTRACT_MS;

/** Whether it needs no care: in a garden bed, or under a gardener's contract. */
const tended = (data: PlantData): boolean => data.bed !== undefined || contracted(data);
/** Whether it grows in the ground or a bed, not a bowl. */
const inGround = (data: PlantData): boolean =>
  data.bed !== undefined || data.magincia !== undefined;
/** How near one must be to work on it: across a large garden bed, a tile more. */
const reachOf = (data: PlantData, bowl: number): number => (data.bed ? 4 : bowl);

const read = (plant: Thing): PlantData => {
  const kept = plant.data['plant'] as PlantData | undefined;
  return kept
    ? structuredClone(kept)
    : {
        status: 0,
        type: PLANT_KINDS[0]!.name,
        hue: 'plain',
        showType: false,
        level: 'owner',
        growth: freshGrowth(0, false),
      };
};

const health = (data: PlantData): 'dying' | 'wilted' | 'healthy' | 'vibrant' => {
  const percent = Math.floor(((data.growth?.hits ?? 0) * 100) / maxHits(data.status));
  return percent < 33 ? 'dying' : percent < 66 ? 'wilted' : percent < 100 ? 'healthy' : 'vibrant';
};
const HEALTH_CLILOC = {
  dying: 1060825,
  wilted: 1060824,
  healthy: 1060823,
  vibrant: 1060822,
} as const;
const dirtWords = (water: number): string =>
  water <= 1 ? 'hard' : water <= 2 ? 'soft' : water <= 3 ? 'squishy' : 'sopping wet';
/** What it is at its stage, as the client says: dirt, a seed, a sapling, a plant. */
const statusCliloc = (status: number): number =>
  status >= PLANT ? 1060812 : status >= SAPLING ? 1023305 : status >= SEED ? 1060810 : 1026951;
const statusWords = (status: number): string =>
  status >= PLANT ? 'plant' : status >= SAPLING ? 'sapling' : status >= SEED ? 'seed' : 'dirt';
const hasMaladies = (g: Growth): boolean =>
  g.infestation > 0 || g.fungus > 0 || g.poison > 0 || g.disease > 0 || g.water !== 2;
const isCrossable = (data: PlantData): boolean => crossable(data.type, data.hue);
const pollenProducing = (data: PlantData): boolean => isCrossable(data) && data.status >= GROWN;
const healthyEnough = (data: PlantData): boolean =>
  health(data) === 'healthy' || health(data) === 'vibrant';

/** What a plant is called. */
function nameOf(data: PlantData): string {
  if (data.status >= DEAD) return 'twigs';
  const g = data.growth;
  const bright = isBright(data.hue) ? 'bright ' : '';
  const colour = colourOf(data.hue).words;
  const kind = plantKind(data.type);
  const called = kindWords(kind);
  if (data.status >= DECORATIVE) return `a decorative ${bright}${colour} ${called}`;
  if (data.status >= GROWN)
    return `a ${health(data)} ${bright}${colour} ${called}${kind.containsPlant ? '' : ' plant'}`;
  // In a garden bed, or under a gardener's contract, its dirt is kept soft.
  const dirt = `a ${inGround(data) ? 'mound' : 'bowl'} of ${tended(data) ? 'soft' : dirtWords(g?.water ?? 0)} dirt`;
  if (data.status < SEED) return dirt;
  // Not yet known: by its colour, or by what its seed was called (a peculiar plant, a bonsai's rarity).
  if (!data.showType)
    return `${dirt} with a ${health(data)} ${kind.category ?? `${bright}${colour}`} ${statusWords(data.status)}`;
  if (data.status >= PLANT && kind.containsPlant)
    return `${dirt} with a ${health(data)} ${bright}${colour} ${called}`;
  return `${dirt} with a ${health(data)} ${bright}${colour} ${called} ${statusWords(data.status)}`;
}

/** The plant windows' help buttons: the client's help topics, in a few words. */
const HELP = {
  plants: [
    'Water the dirt and plant a seed. Keep the plant in your pack or bank, or lock it down in a house, and it is looked at once a day.',
    'A healthy plant grows a stage a day, to the ninth. Pests, fungus, poison, disease, and too much or too little water hurt it.',
    'The numbers on the right are the potions poured on it, waiting to work at its next look.',
  ],
  infestation: [
    'Pests: a "+" is a few, a red "+" many. A greater poison potion kills them at the next look. Flowery, bright and wet plants catch them more.',
  ],
  fungus: [
    'Fungus: a "+" is some, a red "+" a lot. A greater cure potion kills it at the next look. Wet plants catch it more.',
  ],
  poison: [
    'Poison: from poison potions poured beyond what the pests needed. A greater heal potion cures it.',
  ],
  disease: [
    'Disease: from cure potions poured beyond what the fungus needed. A greater heal potion cures it.',
  ],
  pollination: [
    'A grown plant gives pollen. Gather it and use it on another grown, healthy plant to cross them: the seeds it bears are of a kind and colour between the two. At the ninth stage a plant no one crossed pollinates itself.',
  ],
  resources: [
    'Some plants of the right colour give a resource once a day at the ninth stage, up to eight: red leaves, orange petals or green thorns.',
  ],
  seeds: ['A pollinated plant at the ninth stage bears a seed a day, up to eight.'],
  decorative: [
    'A decorative plant needs no water and no care, and gives no seeds or resources again.',
  ],
  empty: [
    'Emptying the bowl throws its dirt away and gives back the bowl, and the seed if it had not grown past a sapling.',
  ],
} as const satisfies Readonly<Record<string, readonly string[]>>;

export interface Plants {
  /** Whether something is a plant in a bowl (of any stage). */
  isPlant(thing: Thing): boolean;
  /** How a plant is: its stage, kind, colour and health, and what it holds; nothing for what is not one. */
  stateOf(thing: Thing): (PlantData & { health: string; name: string }) | undefined;
  /** A seed double-clicked. */
  useSeed(seed: Thing, by: Being): void;
  /** Looks at a plant now, as its day's look does, whether or not it is due. */
  grow(plant: Thing, force?: boolean): void;
  /** Whether someone has eaten an orange petal and it still keeps poison off them. */
  petalsOn(who: Being): boolean;
  /** Asked by the poisons each time one bites: true if an orange petal shrugged it off. */
  resistsPoison(who: Being, level: number): boolean;
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; range: number; run: () => void }[];
  /** Whether anything grows in a garden bed of these pieces, and clearing it away as the bed goes. */
  bedPlanted(pieces: readonly number[]): boolean;
  clearBed(pieces: readonly number[]): void;
  /** What grows in a garden bed of these pieces, each put in a bowl of its own: for a bed packed away as its house is made anew. */
  potBed(pieces: readonly number[]): Thing[];
  /** Whether a plant has been set to decorative. */
  isDecorative(thing: Thing): boolean;
  /** Whether someone may tend a plant: in their pack or bank, or locked down where its access level lets them. */
  mayTend(plant: Thing, by: Being): boolean;
}

// ---- the windows -------------------------------------------------------------------

/** The plant windows' kind: one at a time, each taking the last's place. */
const WINDOW = windowKind(5310, import.meta.url, 'a plant');
/** The help, and Set Access Level. */
const HELP_WINDOW = windowKind(0x7f82, import.meta.url, 'plant growing help');
const ACCESS_WINDOW = windowKind(0x7f83, import.meta.url, "a plant's Set Access Level");
const DIRT_WINDOW = windowKind(0x7f8f, import.meta.url, "a garden bed's fertile dirt");

type Topic = keyof typeof HELP;
type Potion = 'poison' | 'cure' | 'heal' | 'strength';
/** What the main window's buttons stand for: a window or help topic, the water, a potion to pour, emptying the bowl. */
type MainPress =
  | 'reproduction'
  | 'infestation'
  | 'fungus'
  | 'poison'
  | 'disease'
  | 'water'
  | { potion: Potion }
  | 'help'
  | 'empty';
type ReproductionPress =
  | 'main'
  | 'decorative'
  | 'pollination'
  | 'resources'
  | 'seeds'
  | 'gather pollen'
  | 'gather resources'
  | 'gather seeds';
/** The questions' buttons: CANCEL, the help and OK. */
type AskPress = 'cancel' | 'help' | 'ok';
/** A plant as its windows show it: one still growing. */
type Growing = PlantData & { growth: Growth };

const SQUARE = [0xd4, 0xd4] as const;
const ROUND = [0xd2, 0xd2] as const;

/** The plant windows' frame: the panel, and the four corners (turned about in the decorative question). */
const frame = (corners: 'main' | 'decorative' = 'main'): CanvasPart[] => [
  { x: 50, y: 50, panel: [200, 150], art: 0xe10 },
  ...(corners === 'main'
    ? [
        { x: 45, y: 45, item: 0xcef },
        { x: 45, y: 118, item: 0xcf0 },
        { x: 211, y: 45, item: 0xceb },
        { x: 211, y: 118, item: 0xcec },
      ]
    : [
        { x: 25, y: 45, item: 0xceb },
        { x: 25, y: 118, item: 0xcec },
        { x: 227, y: 45, item: 0xcef },
        { x: 227, y: 118, item: 0xcf0 },
      ]),
];
const plus = (x: number, y: number, value: number): CanvasPart[] =>
  value === 1
    ? [{ x, y, text: '+', hue: 0x35 }]
    : value === 2
      ? [{ x, y, text: '+', hue: 0x21 }]
      : [];
const plusMinus = (x: number, y: number, value: number): CanvasPart[] => {
  const signs: Record<number, [string, number]> = {
    0: ['-', 0x21],
    1: ['-', 0x35],
    3: ['+', 0x35],
    4: ['+', 0x21],
  };
  const sign = signs[value];
  return sign ? [{ x, y, text: sign[0], hue: sign[1] }] : [];
};
const level = (x: number, y: number, value: number): CanvasPart => ({
  x,
  y,
  text: String(value),
  hue: 0x835,
});
const INDICATOR: Partial<Record<Indicator, [string, number]>> = {
  invalid: ['!', 0x21],
  'not healthy': ['-', 0x21],
  delay: ['-', 0x35],
  grown: ['+', 0x3],
  'double grown': ['+', 0x3f],
};

/** The plant as its window draws it: the bowl and its green by its stage, or what it has grown into; and its health. */
function drawPlant(data: PlantData): CanvasPart[] {
  const parts: CanvasPart[] = [];
  const s = data.status;
  if (s < GROWN) {
    parts.push(
      { x: 110, y: 85, picture: 0x589 },
      { x: 122, y: 94, item: 0x914 },
      { x: 135, y: 94, item: 0x914 },
      { x: 120, y: 112, item: 0x914 },
      { x: 135, y: 112, item: 0x914 },
    );
    if (s >= 2) parts.push({ x: 127, y: 112, item: 0xc62 });
    if (s === 3 || s === 4) parts.push({ x: 129, y: 85, item: 0xc7e });
    if (s >= 4) parts.push({ x: 121, y: 117, item: 0xc62 }, { x: 133, y: 117, item: 0xc62 });
    if (s >= 5)
      parts.push(
        { x: 110, y: 100, item: 0xc62 },
        { x: 140, y: 100, item: 0xc62 },
        { x: 110, y: 130, item: 0xc62 },
        { x: 140, y: 130, item: 0xc62 },
      );
    if (s >= 6)
      parts.push(
        { x: 105, y: 115, item: 0xc62 },
        { x: 145, y: 115, item: 0xc62 },
        { x: 125, y: 90, item: 0xc62 },
        { x: 125, y: 135, item: 0xc62 },
      );
  } else {
    const kind = plantKind(data.type);
    parts.push({
      x: 130 + kind.offset[0],
      y: 96 + kind.offset[1],
      item: kind.graphic,
      hue: colourOf(data.hue).hue,
    });
  }
  if (s !== 0) {
    const now = health(data);
    const look = {
      dying: [0x1b9d, 92, 167, 161, 136, 0x00fc00],
      wilted: [0x18e6, 91, 164, 161, 132, 0x00c207],
      healthy: [0xc61, 96, 168, 162, 129, 0x008200],
      vibrant: [0x1a99, 93, 162, 162, 129, 0x0083e0],
    } as const;
    const [graphic, left, top, right, textX, color] = look[now];
    parts.push(
      { x: left, y: top, item: graphic },
      { x: right, y: top, item: graphic },
      { x: textX, y: 167, cliloc: HEALTH_CLILOC[now], width: 42, height: 20, color },
    );
  }
  return parts;
}

/** The sheet every plant window is drawn on, as the game places it: 270 by 215, at 20, 20. */
const plantSheet = <T>(): Sheet<T> =>
  new Sheet<T>({ width: 270, height: 215, frame: 0, kind: WINDOW, at: [20, 20] });

/**
 * The plant's main window, as the game draws it: the plant, its ills down
 * the left (each a button to its help, "+" for some, a red "+" for many),
 * its water and the potions poured on it down the right (each a button to
 * pour more), its stage and what its last look did, the help and Empty.
 */
function mainSheet(data: Growing): Sheet<MainPress> {
  const g = data.growth;
  const indicator = data.status <= LAST ? INDICATOR[g.indicator] : undefined;
  return plantSheet<MainPress>()
    .add(...frame(), ...drawPlant(data))
    .button(71, 67, 'reproduction', SQUARE)
    .item(59, 68, 0xd08)
    .button(71, 91, 'infestation', SQUARE)
    .item(8, 96, 0x372)
    .add(...plus(95, 92, g.infestation))
    .button(71, 115, 'fungus', SQUARE)
    .item(58, 115, 0xd16)
    .add(...plus(95, 116, g.fungus))
    .button(71, 139, 'poison', SQUARE)
    .item(59, 143, 0x1ae4)
    .add(...plus(95, 140, g.poison))
    .button(71, 163, 'disease', SQUARE)
    .item(55, 167, 0x1727)
    .add(...plus(95, 164, g.disease))
    .button(209, 67, 'water', ROUND)
    .item(193, 67, 0x1f9d)
    .add(...plusMinus(196, 67, g.water))
    .button(209, 91, { potion: 'poison' }, SQUARE)
    .item(201, 91, 0xf0a)
    .add(level(196, 91, g.poisonPotion))
    .button(209, 115, { potion: 'cure' }, SQUARE)
    .item(201, 115, 0xf07)
    .add(level(196, 115, g.curePotion))
    .button(209, 139, { potion: 'heal' }, SQUARE)
    .item(201, 139, 0xf0c)
    .add(level(196, 139, g.healPotion))
    .button(209, 163, { potion: 'strength' }, SQUARE)
    .item(201, 163, 0xf09)
    .add(level(196, 163, g.strengthPotion))
    .picture(48, 47, 0xd2)
    .add(level(54, 47, data.status))
    .picture(232, 47, 0xd2)
    .add(...(indicator ? [{ x: 239, y: 47, text: indicator[0], hue: indicator[1] }] : []))
    .button(48, 183, 'help', ROUND)
    .text(54, 183, '?', 0x835)
    .item(219, 180, BOWL)
    .button(232, 183, 'empty', SQUARE);
}

/**
 * The window of pollen, seeds and resources: back to the main window, Set
 * to decorative at the ninth stage, each a button to its help with how it
 * stands, and the three to gather. `resource` is whether the plant gives a
 * resource at all (in the world's era).
 */
function reproductionSheet(data: Growing, resource: boolean): Sheet<ReproductionPress> {
  const g = data.growth;
  const resources = g.availableResources + g.leftResources;
  const seeds = g.availableSeeds + g.leftSeeds;
  const state = (x: number, y: number, value: [string, number]): CanvasPart => ({
    x,
    y,
    text: value[0],
    hue: value[1],
  });
  const sheet = plantSheet<ReproductionPress>()
    .add(...frame())
    .picture(60, 90, 0xe17)
    .picture(120, 90, 0xe17)
    .picture(60, 145, 0xe17)
    .picture(120, 145, 0xe17)
    .button(70, 67, 'main', SQUARE)
    .item(57, 65, GREEN_BOWL)
    .text(108, 67, 'Reproduction', 0x835);
  if (data.status === LAST)
    sheet.button(212, 67, 'decorative', SQUARE).item(202, 68, 0xc61).text(216, 66, '/', 0x21);
  return sheet
    .button(80, 116, 'pollination', SQUARE)
    .item(66, 117, 0x1aa2)
    .add(
      state(
        106,
        116,
        !pollenProducing(data) ? ['-', 0x35] : !g.pollinated ? ['!', 0x21] : ['+', 0x3f],
      ),
    )
    .button(128, 116, 'resources', SQUARE)
    .item(113, 120, 0x1021)
    .add(
      !resource || resources === 0
        ? state(154, 116, ['X', 0x21])
        : state(149, 116, [`${g.availableResources}/${resources}`, colourOf(data.hue).gumpHue]),
    )
    .button(177, 116, 'seeds', SQUARE)
    .item(160, 121, 0xdcf)
    .add(
      !reproduces(data.type, data.hue) || seeds === 0
        ? state(204, 116, ['X', 0x21])
        : state(199, 116, [
            `${g.availableSeeds}/${seeds}`,
            colourOf(g.pollinated ? g.seedHue : data.hue).gumpHue,
          ]),
    )
    .button(70, 163, 'gather pollen', ROUND)
    .item(56, 164, 0x1aa2)
    .button(138, 163, 'gather resources', ROUND)
    .item(123, 167, 0x1021)
    .button(212, 163, 'gather seeds', ROUND)
    .item(195, 168, 0xdcf);
}

/** Whether to empty the bowl (or abandon a New Magincia plot): the dirt and the bowl, the seed if it would come back. */
function emptySheet(data: PlantData): Sheet<AskPress> {
  const withSeed = data.status !== 0 && data.status < PLANT;
  const sheet = plantSheet<AskPress>()
    .add(...frame())
    // Empty the bowl? / Abandon this plot?
    .cliloc(100, 70, 130, 20, inGround(data) ? 1150439 : 1053045, 0x1fe7)
    .item(90, 100, DIRT_BOWL)
    .item(160, 100, BOWL);
  if (withSeed) sheet.item(156, 130, 0xdcf);
  return sheet
    .picture(140, 102, 0x15e1)
    .button(98, 150, 'cancel', [0x47e, 0x480])
    .button(138, 151, 'help', ROUND)
    .text(143, 151, '?', 0x835)
    .button(168, 150, 'ok', [0x481, 0x483]);
}

/** Whether to use fertile dirt for a garden bed's plot: how much it takes, and how much there is. */
const dirtSheet = (have: number): Sheet<'use' | 'not'> =>
  new Sheet<'use' | 'not'>({ width: 300, height: 210, frame: 0, kind: DIRT_WINDOW, at: [50, 50] })
    .panel(0, 0, 300, 210, 9200)
    .tiled(5, 5, 290, 30, 2624)
    .tiled(5, 40, 290, 100, 2624)
    .tiled(5, 145, 150, 60, 2624)
    .tiled(160, 145, 135, 60, 2624)
    .cliloc(90, 10, 150, 16, 1150359, 0x7fff) // Raised Garden Bed
    .cliloc(10, 45, 280, 90, 1150363, 0x7fff) // Would you like to use fertile dirt? ...
    .cliloc(10, 150, 80, 16, 1150361, 0x7fff) // Needed:
    .cliloc(10, 180, 80, 16, 1150360, 0x7fff) // You have:
    .html(80, 150, 60, 20, `<BASEFONT COLOR=#FFFFFF>${BED_DIRT}</BASEFONT>`)
    .html(80, 180, 60, 20, `<BASEFONT COLOR=#FFFFFF>${have}</BASEFONT>`)
    .button(165, 150, 'use', [4023, 4025])
    .button(165, 180, 'not', [4017, 4019])
    .html(205, 150, 85, 20, '<BASEFONT COLOR=#FFFFFF>Use</BASEFONT>')
    .cliloc(205, 180, 85, 16, 1150364, 0x7fff); // Not Use

/** Whether to set the plant to decorative. */
const decorativeSheet = (): Sheet<AskPress> =>
  plantSheet<AskPress>()
    .add(...frame('decorative'))
    .text(115, 85, 'Set plant', 0x44)
    .text(82, 105, 'to decorative mode?', 0x44)
    .button(98, 140, 'cancel', [0x47e, 0x480])
    .button(138, 141, 'help', ROUND)
    .text(143, 141, '?', 0x835)
    .button(168, 140, 'ok', [0x481, 0x483]);

/** A help topic of the plant windows, and Back to the window it was asked from. */
const helpSheet = (topic: Topic) =>
  window<'back'>(
    { title: 'Plant Growing', width: 380, kind: HELP_WINDOW, gap: 'm' },
    HELP[topic].map((line) => text(line, { wrap: true })),
    row({ justify: 'end', width: 'grow' }, button('back', { look: 'back', label: 'Back' })),
  );

/** The access levels a plant locked down may be set to: Guild Members among them from Samurai Empire, with its guilds. */
const LEVELS: readonly Choice<Level>[] = [
  ['owner', 1061277], // Owner Only
  ['co-owner', 1061278], // Co-Owners
  ['friend', 1061279], // Friends
  ['guild', 1063455], // Guild Members
  ['anyone', 1061626], // Anyone
];
/** A plant's Set Access Level, the level in force lit: the seed box's look. */
const accessSheet = (now: Level, guild = false) =>
  accessWindow({
    look: 'simple',
    kind: ACCESS_WINDOW,
    choices: guild ? LEVELS : LEVELS.filter(([level]) => level !== 'guild'),
    now,
  });

/** A plant made up for the previews: a stage, a kind and a colour, and how it is growing. */
const sampled = (
  status: number,
  type: string,
  hue: string,
  growth: Partial<Growth> = {},
): Growing => ({
  status,
  type,
  hue,
  showType: true,
  level: 'owner',
  growth: { ...freshGrowth(status, false), water: 2, ...growth },
});
const toHelp = (topic: Topic) => ({ window: 'plant help', preview: topic });
const ILLS: readonly unknown[] = ['infestation', 'fungus', 'poison', 'disease'];

previews(
  'plant',
  {
    'a bowl of dirt': {
      draw: () => mainSheet(sampled(0, 'fern', 'plain', { water: 0 })),
      leads: (pressed) =>
        pressed === 'empty'
          ? 'emptying the bowl'
          : pressed === 'help'
            ? toHelp('plants')
            : undefined,
    },
    'a sapling, ailing': {
      draw: () =>
        mainSheet(
          sampled(3, 'poppies', 'bright red', {
            water: 4,
            infestation: 1,
            fungus: 2,
            poison: 1,
            disease: 2,
            poisonPotion: 1,
            curePotion: 2,
            healPotion: 1,
            strengthPotion: 2,
            indicator: 'not healthy',
            hits: 5,
          }),
        ),
      leads: (pressed) => (ILLS.includes(pressed) ? toHelp(pressed as Topic) : undefined),
    },
    'grown, vibrant': {
      draw: () =>
        mainSheet(sampled(8, 'snowdrops', 'yellow', { indicator: 'double grown', hits: 26 })),
      leads: { reproduction: 'reproduction' },
    },
    reproduction: {
      draw: () =>
        reproductionSheet(
          sampled(9, 'campion flowers', 'red', {
            hits: 28,
            pollinated: true,
            seedHue: 'blue',
            availableSeeds: 3,
            leftSeeds: 5,
            availableResources: 2,
            leftResources: 6,
          }),
          true,
        ),
      leads: {
        main: 'grown, vibrant',
        decorative: 'set to decorative',
        pollination: toHelp('pollination'),
        resources: toHelp('resources'),
        seeds: toHelp('seeds'),
      },
    },
    'emptying the bowl': {
      draw: () => emptySheet(sampled(2, 'poppies', 'red')),
      leads: { cancel: 'a bowl of dirt', help: toHelp('empty') },
    },
    'set to decorative': {
      draw: decorativeSheet,
      leads: { cancel: 'reproduction', help: toHelp('decorative') },
    },
  },
  {
    description:
      'A plant in a bowl double-clicked: its main window, its reproduction window, and the questions to empty the bowl and set it to decorative, as the game draws them.',
    file: import.meta.url,
  },
);
previews(
  'garden bed dirt',
  { 'fertile dirt in the pack': () => dirtSheet(34) },
  {
    description: 'A seed planted in a garden bed with fertile dirt in the pack: whether to use it.',
    file: import.meta.url,
  },
);
previews(
  'plant help',
  Object.fromEntries(
    (Object.keys(HELP) as Topic[]).map((topic) => [topic, () => helpSheet(topic)]),
  ),
  {
    description: "The plant windows' help buttons: a topic in a few words.",
    file: import.meta.url,
  },
);
previews(
  'plant access',
  { 'owner only': () => accessSheet('owner'), anyone: () => accessSheet('anyone') },
  {
    description: "A plant's Set Access Level, locked down in a house, from Age of Shadows on.",
    file: import.meta.url,
  },
);

const plants = system(
  'plants',
  ({ engine, shard, store, provide, use, every, after, onLogin, onDeath }) => {
    const era = (key: 'se' | 'ml' | 'sa'): boolean => engine.era.atLeast(key);
    const resourceNow = (data: PlantData): string | undefined =>
      resourceOf(data.type, data.hue, era);
    const known = (): number[] => store.get<number[]>('plants') ?? [];
    const remember = (plant: Thing): void => {
      if (!known().includes(plant.serial)) store.set('plants', [...known(), plant.serial]);
    };

    /** Saves a plant and shows it as it now is: its graphic, its colour and its name. */
    function write(plant: Thing, data: PlantData): void {
      plant.set('plant', data);
      const kind = plantKind(data.type);
      if (data.status >= DEAD) {
        engine.setGraphic(plant, TWIGS);
        plant.setHue(colourOf(data.hue).hue);
      } else if (data.status >= GROWN) {
        engine.setGraphic(plant, kind.graphic);
        plant.setHue(colourOf(data.hue).hue);
      } else if (inGround(data)) {
        // In the ground: a patch of dirt, then a young plant's green.
        engine.setGraphic(
          plant,
          data.status >= PLANT
            ? MOUND_GREEN
            : data.bed && data.status >= SAPLING
              ? BED_SAPLING
              : MOUND,
        );
        plant.setHue(0);
      } else {
        engine.setGraphic(plant, data.status >= PLANT ? GREEN_BOWL : DIRT_BOWL);
        plant.setHue(0);
      }
      plant.rename(nameOf(data));
    }

    /** A new stage: health keeps its share of the most it can be. */
    function setStatus(data: PlantData, status: number): void {
      if (status === data.status || status < 0 || status > DEAD) return;
      const ratio = data.growth ? data.growth.hits / maxHits(data.status) : 1;
      data.status = status;
      if (status >= DECORATIVE) {
        delete data.growth;
        return;
      }
      data.growth ??= freshGrowth(status, false);
      const hits = Math.floor(maxHits(status) * ratio);
      data.growth.hits = clamp(hits === 0 && status > 0 ? 1 : hits, maxHits(status));
    }

    function reset(data: PlantData, potions: boolean): void {
      const g = (data.growth ??= freshGrowth(data.status, false));
      g.next = Date.now() + DAY_MS;
      g.indicator = 'none';
      g.hits = maxHits(data.status);
      g.infestation = g.fungus = g.poison = g.disease = 0;
      if (potions) g.poisonPotion = g.curePotion = g.healPotion = g.strengthPotion = 0;
      g.pollinated = false;
      g.availableSeeds = 0;
      g.leftSeeds = 8;
      g.availableResources = 0;
      g.leftResources = 8;
    }

    /** Health set; at nothing it dies: back to a bowl of dirt, or dead twigs once grown. */
    function setHits(data: PlantData, hits: number): void {
      const g = data.growth;
      if (!g) return;
      g.hits = clamp(hits, maxHits(data.status));
      if (g.hits > 0) return;
      if (data.status >= GROWN) return setStatus(data, DEAD);
      setStatus(data, 0);
      reset(data, true);
    }

    // ---- where and by whom ---------------------------------------------------

    const houses = () =>
      use<{
        owns(by: Being, house: number): boolean;
        coOwns(by: Being, house: number): boolean;
        befriends(by: Being, house: number): boolean;
        secureAccess(by: Being, house: number, level: Level): boolean;
      }>('houses');
    const lockedDown = (plant: Thing): boolean =>
      plant.spot !== undefined && plant.data['lockedDown'] !== undefined;
    const houseOf = (thing: Thing): number | undefined =>
      thing.spot && thing.map !== undefined
        ? engine.houseAt({ map: thing.map, ...thing.spot })?.serial
        : undefined;

    /** Whether a house's access level lets someone in. */
    function levelLets(by: Being, house: number, level: Level): boolean {
      if (by.isStaff || level === 'anyone') return true;
      const h = houses();
      if (!h) return false;
      return level === 'owner' ? h.owns(by, house) : h.secureAccess(by, house, level);
    }

    /** Whether a plant grows in a garden bed. */
    const inBed = (plant: Thing): boolean => {
      const data = read(plant);
      return (
        data.bed !== undefined &&
        plant.spot !== undefined &&
        !plant.holder &&
        data.status < DECORATIVE
      );
    };
    /** A garden bed's plant is its house's owner's to tend, and its planter's own account's while they are a co-owner. */
    function bedTendedBy(plant: Thing, by: Being): boolean {
      if (by.isStaff) return true;
      const house = houseOf(plant);
      const h = houses();
      if (house === undefined || !h) return false;
      const account = read(plant).bed?.account;
      return (
        h.owns(by, house) ||
        (account !== undefined && account === by.account && h.coOwns(by, house))
      );
    }

    /** Whether someone may use a plant: in the pack or bank, or locked down where they may use it, or in a secure container they may open. */
    function usableBy(plant: Thing, by: Being): boolean {
      // New Magincia's: in the ground, its planter's alone (not another of the account's).
      const garden = read(plant).magincia;
      if (garden && plant.spot && !plant.holder && read(plant).status < DECORATIVE)
        return by.isStaff || by.serial === garden.owner;
      if (inBed(plant)) return bedTendedBy(plant, by);
      if (by.pack && plant.isWithin(by.pack)) return true;
      const bank = by.bankIfAny;
      if (bank && plant.holder?.is(by) && plant.isWithin(bank)) return true;
      if (lockedDown(plant)) {
        const house = houseOf(plant);
        if (house === undefined) return by.isStaff;
        if (by.isStaff || houses()?.owns(by, house) || plant.data['lockedDown'] === by.serial)
          return true;
        return levelLets(by, house, read(plant).level);
      }
      let root: Thing | undefined = plant.container;
      while (root?.container) root = root.container;
      const secure = root?.data['secure'];
      if (root && typeof secure === 'string') {
        const house = houseOf(root);
        return house !== undefined && levelLets(by, house, secure as Level);
      }
      return false;
    }

    /** Where a plant grows: locked down on the ground, or in its holder's pack or bank. */
    function growsWhere(plant: Thing): boolean {
      if (lockedDown(plant)) return true;
      if (inGround(read(plant)) && plant.spot && !plant.holder) return true;
      const holder = plant.holder;
      if (!holder) return false;
      // Looking in the bank only if they have one: a bank box is not made just to look.
      const bank = holder.bankIfAny;
      return (
        (holder.pack !== undefined && plant.isWithin(holder.pack)) ||
        (bank !== undefined && plant.isWithin(bank))
      );
    }

    const whereOf = (plant: Thing): Spot | undefined =>
      plant.holder
        ? plant.holder
        : plant.spot && plant.map !== undefined
          ? { map: plant.map, ...plant.spot }
          : undefined;
    const near = (by: Being, plant: Thing, range: number): boolean => {
      const at = whereOf(plant);
      return at !== undefined && (at.map ?? 0) === by.map && by.distanceTo(at) <= range;
    };

    // ---- the day's look ----------------------------------------------------------

    /** A day's growth of a living plant: a stage (two now and then if fertile), or, grown, its seeds and resources; not if it is unhealthy. */
    function growOn(data: PlantData, now: Growth): void {
      if (!healthyEnough(data)) now.indicator = 'not healthy';
      else if (now.fertile && data.status <= 5 && Math.random() < 0.1) {
        setStatus(data, data.status + 2);
        now.indicator = 'double grown';
      } else if (data.status < LAST) {
        setStatus(data, data.status + 1);
        now.indicator = 'grown';
      } else {
        // New Magincia's plants bear neither seeds nor resources ("Seed- and resource-bearing plants will not produce seeds or resources when planted this way").
        if (
          !data.magincia &&
          now.pollinated &&
          now.leftSeeds > 0 &&
          reproduces(data.type, data.hue)
        ) {
          now.leftSeeds--;
          now.availableSeeds++;
        }
        if (!data.magincia && now.leftResources > 0 && resourceNow(data)) {
          now.leftResources--;
          now.availableResources++;
        }
        now.indicator = 'grown';
      }
      if (data.status >= LAST && !now.pollinated && !data.magincia) {
        now.pollinated = true;
        now.seedType = data.type;
        now.seedHue = data.hue;
      }
    }

    /** The daily look at a plant: its potions, its ills, its growth. */
    function grow(plant: Thing, force = false): void {
      const data = read(plant);
      const g = data.growth;
      if (!g || data.status > LAST || !plant.exists) return;
      if (!force && Date.now() < g.next) {
        g.indicator = 'delay';
        return write(plant, data);
      }
      g.next = Date.now() + DAY_MS;
      if (!growsWhere(plant)) {
        g.indicator = 'invalid';
        return write(plant, data);
      }
      if (data.status === 0) {
        if (g.water > 2 || Math.random() < 0.9) g.water = clamp(g.water - 1, 4);
        return write(plant, data);
      }
      // In a garden bed, or New Magincia's under a gardener's contract, a plant only grows, as any healthy one does: no ills, no thirst.
      if (tended(data)) {
        growOn(data, g);
        return write(plant, data);
      }
      // What was poured on it works.
      const cure = (
        malady: 'infestation' | 'fungus' | 'poison' | 'disease',
        potion: 'poisonPotion' | 'curePotion' | 'healPotion',
      ): void => {
        const used = Math.min(g[potion], g[malady]);
        g[potion] -= used;
        g[malady] -= used;
      };
      cure('infestation', 'poisonPotion');
      cure('fungus', 'curePotion');
      cure('poison', 'healPotion');
      cure('disease', 'healPotion');
      if (!hasMaladies(g)) setHits(data, g.hits + (g.healPotion > 0 ? g.healPotion * 7 : 2));
      g.healPotion = 0;
      // Its ills hurt it.
      let damage = 0;
      for (const level of [g.infestation, g.fungus, g.poison, g.disease, Math.abs(g.water - 2)])
        if (level > 0) damage += level * between(3, 6);
      setHits(data, (data.growth?.hits ?? 0) - damage);
      if (!data.growth || data.status === 0) {
        // Dead: in New Magincia's ground what is left of it is cleared away in a few minutes.
        if (data.magincia) data.magincia.goesAt = Date.now() + between(2, 5) * 60_000;
        return write(plant, data);
      }
      const now = data.growth;
      growOn(data, now);
      // It may catch pests and fungus, dries a little, and what was poured on it beyond its needs sours.
      let pests = 0.3 - now.strengthPotion * 0.075 + (now.water - 2) * 0.1;
      if (plantKind(data.type).flowery) pests += 0.1;
      if (isBright(data.hue)) pests += 0.1;
      if (Math.random() < pests) now.infestation = clamp(now.infestation + 1, 2);
      if (Math.random() < 0.15 - now.strengthPotion * 0.075 + (now.water - 2) * 0.1)
        now.fungus = clamp(now.fungus + 1, 2);
      if (now.water > 2 || Math.random() < 0.9) now.water = clamp(now.water - 1, 4);
      now.poison = clamp(now.poison + now.poisonPotion, 2);
      now.poisonPotion = 0;
      now.disease = clamp(now.disease + now.curePotion, 2);
      now.curePotion = 0;
      now.strengthPotion = 0;
      write(plant, data);
    }

    // Locked-down plants within the minute they are due; carried ones when their owner comes in.
    every(60, () => {
      const still: number[] = [];
      for (const serial of known()) {
        const plant = shard.thing(serial);
        if (!plant?.exists || plant.kind !== 'plant') continue;
        const data = read(plant);
        // A New Magincia plant that died goes from the ground, and its planter may till again.
        if (data.magincia?.goesAt !== undefined && plant.spot && !plant.holder) {
          if (Date.now() < data.magincia.goesAt) still.push(serial);
          else {
            store.delete(`magincia-delay:${data.magincia.owner}`);
            plant.remove();
          }
          continue;
        }
        if (data.status >= DECORATIVE) continue;
        // One whose garden bed is gone goes too.
        if (inBed(plant) && !shard.thing(data.bed!.piece)?.exists) {
          plant.remove();
          continue;
        }
        still.push(serial);
        if (!plant.holder && data.growth && Date.now() >= data.growth.next) grow(plant);
      }
      if (still.length !== known().length) store.set('plants', still);
    });
    const plantsIn = (where: Thing | undefined): Thing[] =>
      (where?.contents() ?? []).flatMap((thing) => [
        ...(thing.kind === 'plant' ? [thing] : []),
        ...(thing.isContainer ? plantsIn(thing) : []),
      ]);
    onLogin((who) => {
      // Looking in the bank only if they have one: a bank box is not made just to look.
      for (const plant of [...plantsIn(who.pack), ...plantsIn(who.bankIfAny)]) grow(plant);
    });

    // ---- the bowl and the seed --------------------------------------------------

    /** The tiles a bowl is filled from: land, or scenery by its graphic with 0x4000 added. */
    const DIRT: readonly (readonly [number, number])[] = [
      [0x9, 0x15],
      [0x71, 0x7c],
      [0x82, 0xa7],
      [0xdc, 0xe3],
      [0xe8, 0xeb],
      [0x141, 0x144],
      [0x14c, 0x15c],
      [0x169, 0x174],
      [0x1dc, 0x1ef],
      [0x272, 0x275],
      [0x27e, 0x281],
      [0x2d0, 0x2d7],
      [0x2e5, 0x2ff],
      [0x303, 0x31f],
      [0x32c, 0x32f],
      [0x33d, 0x340],
      [0x345, 0x34c],
      [0x355, 0x358],
      [0x367, 0x36e],
      [0x377, 0x37a],
      [0x38d, 0x390],
      [0x395, 0x39c],
      [0x3a5, 0x3a8],
      [0x3f6, 0x405],
      [0x547, 0x54e],
      [0x553, 0x556],
      [0x597, 0x59e],
      [0x623, 0x63a],
      [0x6f3, 0x6fa],
      [0x777, 0x791],
      [0x79a, 0x7a9],
      [0x7ae, 0x7b1],
      [0x98c, 0x99f],
      [0x9ac, 0x9bf],
      [0x5b27, 0x5b3e],
      [0x71f4, 0x71fb],
      [0x72c9, 0x72ca],
    ];
    const isDirt = (tile: number): boolean =>
      DIRT.some(([low, high]) => tile >= low && tile <= high);

    const isFertileDirt = (thing: Thing): boolean => thing.graphic === FERTILE_DIRT && !thing.kind;

    function useBowl(bowl: Thing, by: Being): void {
      if (!by.pack || !bowl.isWithin(by.pack)) return by.tellCliloc(1042664); // You must have the object in your backpack to use it.
      by.tellCliloc(1061897); // Choose a patch of dirt to scoop up.
      by.pickThen((picked) => {
        if (!picked || !bowl.exists) return;
        if (!by.pack || !bowl.isWithin(by.pack)) return by.tellCliloc(1042664);
        const thing = picked.thing;
        const at = thing ? whereOf(thing) : picked.spot;
        if (at && by.distanceTo(at) > 3) return by.tellCliloc(502825, by); // That location is too far away
        const fill = (fertile: boolean): boolean => {
          if (!by.pack?.fits(DIRT_BOWL, 1)) {
            by.tellCliloc(1061894, by); // There is no room in your backpack for a bowl full of dirt!
            return false;
          }
          const made = by.give('plant');
          if (!made) return false;
          write(made, { ...read(made), growth: freshGrowth(0, fertile) });
          bowl.remove();
          by.tellCliloc(1061895, by); // You fill the bowl with fresh dirt.
          return true;
        };
        if (thing && isFertileDirt(thing)) {
          if (!thing.isWithin(by.pack)) return by.tellCliloc(1042664);
          const needed = engine.era.atLeast('ml') ? ML_DIRT_NEEDED : DIRT_NEEDED;
          if (thing.amount < needed) return by.tellCliloc(1061896, by); // You need more dirt to fill a plant bowl!
          if (fill(true)) thing.consume(needed);
          return;
        }
        const ground =
          !thing && picked.spot ? engine.groundAt({ map: by.map, ...picked.spot }) : undefined;
        const patch = thing
          ? thing.fixed && isDirt((thing.graphic & 0x3fff) | 0x4000)
          : ground !== undefined &&
            (isDirt(ground.land) || ground.fixtures.some((one) => isDirt((one & 0x3fff) | 0x4000)));
        if (patch) return void fill(false);
        by.tellCliloc(1061893, by); // You'll want to gather fresh dirt in order to raise a healthy plant!
      });
    }

    function useSeed(seed: Thing, by: Being): void {
      if (!by.pack || !seed.isWithin(by.pack)) return by.tellCliloc(1042664);
      by.tellCliloc(1061916, seed); // Choose a bowl of dirt to plant this seed in.
      by.pickThen(
        (picked) => {
          if (!picked || !seed.exists) return;
          if (!by.pack || !seed.isWithin(by.pack)) return by.tellCliloc(1042664);
          const plant = picked.thing;
          if (plant?.kind === 'plant') return plantSeed(plant, by, seed);
          if (plant && isPlot(plant)) return plantInBed(plant, by, seed);
          if (plant) return by.tellCliloc(1061919, plant); // You must use a seed on a bowl of dirt!
          by.tellCliloc(1061919);
        },
        undefined,
        { ground: false },
      );
    }

    // ---- garden beds (High Seas) -------------------------------------------------

    /** Whether a thing is a piece of a garden bed placed in a house. */
    const isPlot = (thing: Thing): boolean =>
      thing.data['addon'] !== undefined && bedHeight(thing.graphic) !== undefined;
    /** What grows in any of a bed's pieces. */
    const growingIn = (pieces: readonly number[]): Thing[] =>
      known()
        .map((serial) => shard.thing(serial))
        .filter(
          (one): one is Thing =>
            one?.exists === true &&
            one.kind === 'plant' &&
            inBed(one) &&
            pieces.includes(read(one).bed!.piece),
        );

    /** A seed planted in a plot of a garden bed, asking first after fertile dirt if there is any in the pack. */
    function plantInBed(plot: Thing, by: Being, seed: Thing): void {
      /** Why it may not be planted there now, as the client's words. */
      const problem = (): number | undefined => {
        if (!plot.exists || !plot.spot || !isPlot(plot)) return 1061919; // You must use a seed on a bowl of dirt!
        if (plot.map !== by.map || by.distanceTo(plot.spot) > 4 || !by.lineTo(plot)) return 1019045; // I can't reach that.
        if (!by.pack || !seed.exists || !seed.isWithin(by.pack)) return 1042664;
        const house = houseOf(plot);
        if (!by.isStaff && (house === undefined || !houses()?.coOwns(by, house))) return 500364; // You can't use that, it belongs to someone else.
        if (growingIn([plot.serial]).length > 0) return 1150367; // This plot already has a plant!
        return undefined;
      };
      const plant = (fertile: boolean): void => {
        const wrong = problem();
        if (wrong !== undefined) return by.tellCliloc(wrong);
        // From the top of the pack, as the client's words say.
        const dirt = (by.pack?.contents() ?? []).filter(isFertileDirt);
        if (fertile && dirt.reduce((n, one) => n + one.amount, 0) < BED_DIRT)
          return by.tellCliloc(1150366); // You don't have enough fertile dirt in the top level of your backpack.
        const at = {
          map: by.map,
          x: plot.spot!.x,
          y: plot.spot!.y,
          z: (plot.spot!.z ?? 0) + bedHeight(plot.graphic)!,
        };
        const made = shard.create('plant', at);
        if (!made) return;
        if (fertile) {
          let left = BED_DIRT;
          for (const one of dirt) {
            const taken = Math.min(left, one.amount);
            if (taken > 0) one.consume(taken);
            left -= taken;
          }
        }
        made.place(at);
        made.setFixed(true);
        const data = read(made);
        data.bed = { piece: plot.serial, account: by.account };
        data.growth = { ...freshGrowth(0, fertile), water: 2 };
        sow(made, by, seed, data);
        remember(made);
      };
      const wrong = problem();
      if (wrong !== undefined) return by.tellCliloc(wrong);
      const have = by
        .pack!.contents()
        .filter(isFertileDirt)
        .reduce((n, one) => n + one.amount, 0);
      if (have <= 0) return plant(false);
      show(by, dirtSheet(have), (pressed) => plant(pressed === 'use'));
    }

    function plantSeed(plant: Thing, by: Being, seed: Thing): void {
      const data = read(plant);
      if (data.status >= GROWN) return by.tellCliloc(1061919, plant);
      if (inBed(plant)) return by.tellCliloc(1150367); // This plot already has a plant!
      if (!usableBy(plant, by)) return by.tellCliloc(1061921, plant); // The bowl of dirt must be in your pack, or you must lock it down.
      if (data.status !== 0)
        return data.magincia
          ? by.tellCliloc(1150441) // This mound of dirt already has a seed in it!
          : by.tellCliloc(1080389, undefined, { args: `#${statusCliloc(data.status)}` }); // This bowl of dirt already has a ~1_val~ in it!
      if ((data.growth?.water ?? 0) < 2) return by.tellCliloc(1061920, plant); // The dirt needs to be softened first.
      sow(plant, by, seed, data);
    }

    /** Puts a seed in a bowl or a plot that will take it. */
    function sow(plant: Thing, by: Being, seed: Thing, data: PlantData): void {
      data.type = plantKind(seed.data['plantType']).name;
      data.hue = PLANT_COLOURS[String(seed.data['plantHue'])]
        ? String(seed.data['plantHue'])
        : 'plain';
      data.showType = seed.data['showType'] === true;
      // In New Magincia's ground, plants that block movement may not stand side by side.
      if (
        data.magincia &&
        blocks(data.type) &&
        gardensNear(plant, 1).some((other) => other.serial !== plant.serial && blocksNow(other))
      )
        return by.tellCliloc(1150434); // Plants that block movement cannot be planted next to other plants that block movement.
      seed.consume(1);
      // A mound whose plant died, planted again before it is cleared away, stays.
      if (data.magincia) delete data.magincia.goesAt;
      setStatus(data, SEED);
      reset(data, false);
      write(plant, data);
      by.tellCliloc(inGround(data) ? 1150442 : 1061922, plant); // You plant the seed in the mound of dirt. / ... in the bowl of dirt.
    }

    // ---- pouring -------------------------------------------------------------------

    type Effect = 'poison' | 'cure' | 'heal' | 'strength' | 'weak' | 'other';
    const effectOf = (kind: string | undefined): Effect => {
      if (kind === 'greater poison potion' || kind === 'deadly poison potion') return 'poison';
      if (kind === 'greater cure potion') return 'cure';
      if (kind === 'greater heal potion') return 'heal';
      if (kind === 'greater strength potion') return 'strength';
      if (
        [
          'lesser poison potion',
          'poison potion',
          'lesser cure potion',
          'cure potion',
          'lesser heal potion',
          'heal potion',
          'strength potion',
        ].includes(kind ?? '')
      )
        return 'weak';
      return 'other';
    };
    const POTION_KEY = {
      poison: 'poisonPotion',
      cure: 'curePotion',
      heal: 'healPotion',
      strength: 'strengthPotion',
    } as const;

    /** A potion poured on a plant: why not, or that it was poured (applied unless only testing). */
    function applyPotion(
      data: PlantData,
      effect: Effect,
      test: boolean,
    ): { ok: boolean; cliloc: number } {
      if (data.status >= DECORATIVE) return { ok: false, cliloc: 1053049 }; // This is a decorative plant, it does not need watering!
      if (data.status === 0) return { ok: false, cliloc: 1053066 }; // You should only pour potions on a plant or seed!
      if (tended(data)) return { ok: false, cliloc: 1150619 }; // You don't need to water it.
      if (effect === 'weak') return { ok: false, cliloc: 1053068 }; // This potion is not powerful enough to use on a plant!
      if (effect === 'other' || !data.growth) return { ok: false, cliloc: 1053069 }; // You can't use that on a plant!
      const key = POTION_KEY[effect];
      if (data.growth[key] >= 2) return { ok: false, cliloc: 1053065 }; // The plant is already soaked with this type of potion!
      if (!test) data.growth[key]++;
      return { ok: true, cliloc: 1053067 }; // You pour the potion over the plant.
    }

    const kegKind = (thing: Thing): string | undefined =>
      thing.kind === 'potion keg' ? kegPotion(thing) : undefined;
    const kegHeld = (thing: Thing): number => (thing.kind === 'potion keg' ? heldIn(thing) : 0);

    /** Pouring on a plant: water from a vessel, or a potion, or one from a keg. */
    function pour(by: Being, plant: Thing, what: Thing): void {
      const data = read(plant);
      if (data.status >= DEAD) return;
      if (data.status === DECORATIVE) return by.tellCliloc(1053049, plant);
      if (!usableBy(plant, by)) return by.tellCliloc(1061856, plant); // You must have the item in your backpack or locked down in order to use it.
      if (tended(data)) return by.tellCliloc(1150619, plant); // You don't need to water it.
      const beverages = use<Beverages>('beverages');
      const drink = beverages?.stateOf(what);
      if (drink && beverages) {
        if (drink.quantity <= 0 || drink.drink !== 'water') return by.tellCliloc(1053069, plant);
        if (!(what.holder?.is(by) || (what.spot && by.distanceTo(what.spot) <= 2)))
          return by.tellCliloc(500446, by); // That is too far away.
        beverages.fill(what, drink.drink, drink.quantity - 1);
        data.growth!.water = clamp(data.growth!.water + 1, 4);
        data.growth!.next = Date.now() + DAY_MS;
        write(plant, data);
        by.sound(0x4e);
        return by.tellCliloc(1061858, plant); // You soften the dirt with water.
      }
      // A keg first: its data names the potion it holds, and it is not itself one to use up.
      const inKeg = kegKind(what);
      if (what.kind === 'potion keg') {
        if (!inKeg || kegHeld(what) <= 0) return by.tellCliloc(1053069, plant);
        const done = applyPotion(data, effectOf(inKeg), false);
        if (done.ok) {
          // The keg's own way of giving up a potion: its name and weight follow what is left.
          drawFromKeg(what, 1, by);
          by.sound(0x240);
          data.growth!.next = Date.now() + DAY_MS;
          write(plant, data);
        }
        return by.tellCliloc(done.cliloc, plant);
      }
      const potion = use<Potions>('potions')?.potionOf(what);
      if (potion) {
        const done = applyPotion(data, effectOf(potion.kind), false);
        if (done.ok) {
          what.consume(1);
          by.sound(0x240);
          by.give(BOTTLE);
          data.growth!.next = Date.now() + DAY_MS;
          write(plant, data);
        }
        return by.tellCliloc(done.cliloc, plant);
      }
      by.tellCliloc(1053069, plant);
    }

    /** Pick what to pour, then the plant's window again. */
    function pourTarget(by: Being, plant: Thing): void {
      by.tellCliloc(1060808, undefined, { args: `#${statusCliloc(read(plant).status)}` }); // Target the container you wish to use to water the ~1_val~.
      by.pickThen(
        (picked) => {
          if (picked?.thing && plant.exists && near(by, plant, 3)) pour(by, plant, picked.thing);
          if (
            plant.exists &&
            read(plant).status < DECORATIVE &&
            near(by, plant, 3) &&
            usableBy(plant, by)
          )
            mainWindow(plant, by);
        },
        undefined,
        { ground: false },
      );
    }

    // Water poured from a vessel onto a plant (BaseBeverage.Pour_OnTarget).
    let hooked = false;
    const hookPour = (): void => {
      const beverages = use<Beverages>('beverages');
      if (hooked || !beverages) return;
      hooked = true;
      beverages.onPour((by, vessel, into) => {
        if (into.kind !== 'plant') return false;
        pour(by, into, vessel);
        return true;
      });
    };
    after(0, hookPour);

    // ---- the windows -----------------------------------------------------------------

    /** Shows one of the plant's windows, its answer acted on unless it was closed. */
    const show = <T>(by: Being, sheet: Sheet<T>, then: (pressed: T) => void): void =>
      void sheet.showThen(by, (answer) => {
        if (answer) then(answer.pressed);
      });

    /** The plant's main window. */
    function mainWindow(plant: Thing, by: Being): void {
      const data = read(plant);
      if (!data.growth) return;
      show(by, mainSheet({ ...data, growth: data.growth }), (pressed) =>
        mainAnswer(plant, by, pressed),
      );
    }

    /** A help topic; whatever its answer, the window it was asked from again. */
    function help(by: Being, topic: Topic, back: () => void): void {
      helpSheet(topic).showThen(by, () => back());
    }

    /** The potions of a sort in the pack, or a keg of them (MainPlantGump.GetPotion). */
    function potionIn(by: Being, effect: Effect): Thing | undefined {
      const potions = use<Potions>('potions');
      const look = (where: Thing | undefined): Thing | undefined => {
        for (const thing of where?.contents() ?? []) {
          if (potions?.potionOf(thing) && effectOf(thing.kind) === effect) return thing;
          if (kegKind(thing) && kegHeld(thing) > 0 && effectOf(kegKind(thing)) === effect)
            return thing;
          const deeper = thing.isContainer ? look(thing) : undefined;
          if (deeper) return deeper;
        }
        return undefined;
      };
      return look(by.pack);
    }

    function waterIn(by: Being): Thing | undefined {
      const beverages = use<Beverages>('beverages');
      const look = (where: Thing | undefined): Thing | undefined => {
        for (const thing of where?.contents() ?? []) {
          const state = beverages?.stateOf(thing);
          if (state && state.quantity > 0 && state.drink === 'water') return thing;
          const deeper = thing.isContainer ? look(thing) : undefined;
          if (deeper) return deeper;
        }
        return undefined;
      };
      return look(by.pack);
    }

    function mainAnswer(plant: Thing, by: Being, button: MainPress): void {
      const data = read(plant);
      if (!plant.exists || data.status >= DECORATIVE) return;
      if (
        (button === 'water' || button === 'empty' || typeof button === 'object') &&
        !near(by, plant, reachOf(data, 3))
      )
        return by.tellCliloc(500446, by);
      if (!usableBy(plant, by)) return by.tellCliloc(1061856, plant);
      const again = (): void => mainWindow(plant, by);
      if (typeof button === 'object') {
        const effect = button.potion;
        const potion = potionIn(by, effect);
        if (potion) {
          pour(by, plant, potion);
          return again();
        }
        const test = applyPotion(data, effect, true);
        if (test.ok) {
          by.tellCliloc(1061884); // You don't have any strong potions of that type in your pack.
          return pourTarget(by, plant);
        }
        by.tellCliloc(test.cliloc, plant);
        return again();
      }
      switch (button) {
        case 'reproduction':
          if (data.status > 0) return reproductionWindow(plant, by);
          by.tellCliloc(1061885); // You need to plant a seed in the bowl first.
          return again();
        case 'infestation':
        case 'fungus':
        case 'poison':
        case 'disease':
          return help(by, button, again);
        case 'help':
          return help(by, 'plants', again);
        case 'water': {
          const water = waterIn(by);
          if (water) {
            pour(by, plant, water);
            return again();
          }
          return pourTarget(by, plant);
        }
        case 'empty':
          return emptyWindow(plant, by);
      }
    }

    /** The window of pollen, seeds and resources. */
    function reproductionWindow(plant: Thing, by: Being): void {
      const data = read(plant);
      if (!data.growth) return;
      show(
        by,
        reproductionSheet({ ...data, growth: data.growth }, resourceNow(data) !== undefined),
        (pressed) => reproductionAnswer(plant, by, pressed),
      );
    }

    function reproductionAnswer(plant: Thing, by: Being, button: ReproductionPress): void {
      const data = read(plant);
      const g = data.growth;
      if (!plant.exists || !g || data.status >= DECORATIVE || data.status === 0) return;
      if (button.startsWith('gather') && !near(by, plant, reachOf(read(plant), 3)))
        return by.tellCliloc(500446, by);
      if (!usableBy(plant, by)) return by.tellCliloc(1061856, plant);
      const again = (): void => reproductionWindow(plant, by);
      switch (button) {
        case 'main':
          return mainWindow(plant, by);
        case 'decorative':
          if (data.status === LAST) decorativeWindow(plant, by);
          return;
        case 'pollination':
        case 'resources':
        case 'seeds':
          return help(by, button, again);
        case 'gather pollen':
          if (!isCrossable(data))
            by.tellCliloc(1053050, plant); // You cannot gather pollen from a mutated plant!
          else if (!pollenProducing(data))
            by.tellCliloc(1053051, plant); // You cannot gather pollen from a plant in this stage of development!
          else if (!healthyEnough(data))
            by.tellCliloc(1053052, plant); // You cannot gather pollen from an unhealthy plant!
          else return pollinate(plant, by);
          return again();
        case 'gather resources': {
          const resource = resourceNow(data);
          if (!resource)
            by.tellCliloc(isCrossable(data) ? 1053056 : 1053055, plant); // This plant has no resources to gather! / Mutated plants do not produce resources!
          else if (g.availableResources === 0) by.tellCliloc(1053056, plant);
          else if (!by.pack?.fits(0x1e85, 1))
            by.tellCliloc(1053058, plant); // You attempt to gather as many resources as you can hold, but your backpack is full.
          else {
            by.give(resource);
            g.availableResources--;
            write(plant, data);
            by.tellCliloc(1053059, plant); // You gather resources from the plant.
          }
          return again();
        }
        case 'gather seeds':
          if (!reproduces(data.type, data.hue))
            by.tellCliloc(1053060, plant); // Mutated plants do not produce seeds!
          else if (g.availableSeeds === 0)
            by.tellCliloc(1053061, plant); // This plant has no seeds to gather!
          else if (!by.pack?.fits(0x0dcf, 1))
            by.tellCliloc(1053062, plant); // You attempt to gather as many seeds as you can hold, but your backpack is full.
          else {
            // From Stygian Abyss one in twenty is a Seed of Renewal in its place.
            if (era('sa') && Math.random() < SEED_OF_RENEWAL) by.give('seed of renewal');
            else makeSeed(by, g.seedType, g.seedHue, true);
            g.availableSeeds--;
            write(plant, data);
            by.tellCliloc(1053063, plant); // You gather seeds from the plant.
          }
          return again();
      }
    }

    function makeSeed(by: Being, kind: string, hue: string, showType: boolean): Thing | undefined {
      const seed = by.give('seed');
      if (!seed) return undefined;
      seed.set('plantType', kind);
      seed.set('plantHue', hue);
      seed.set('showType', showType);
      seed.setHue(colourOf(hue).hue);
      seed.rename(seedName(kind, hue, showType));
      return seed;
    }

    /** Pollen taken to another plant. */
    function pollinate(plant: Thing, by: Being): void {
      by.tellCliloc(1053054); // Target the plant you wish to cross-pollinate to.
      by.pickThen(
        (picked) => {
          const from = read(plant);
          if (plant.exists && from.status < DECORATIVE && near(by, plant, 3)) {
            const other = picked?.thing;
            const theirs = other?.kind === 'plant' ? read(other) : undefined;
            if (!usableBy(plant, by)) by.tellCliloc(1061856, plant);
            else if (!isCrossable(from)) by.tellCliloc(1053050, plant);
            else if (!pollenProducing(from)) by.tellCliloc(1053051, plant);
            else if (!healthyEnough(from)) by.tellCliloc(1053052, plant);
            else if (!other || !theirs || theirs.status >= DECORATIVE || theirs.status <= 0)
              by.tellCliloc(1053070, plant); // You can only pollinate other specially grown plants!
            else if (!usableBy(other, by)) by.tellCliloc(1061856, other);
            else if (!isCrossable(theirs))
              by.tellCliloc(1053073, other); // You cannot cross-pollinate with a mutated plant!
            else if (!pollenProducing(theirs))
              by.tellCliloc(1053074, other); // This plant is not in the flowering stage. You cannot pollinate it!
            else if (!healthyEnough(theirs))
              by.tellCliloc(1053075, other); // You cannot pollinate an unhealthy plant!
            else if (theirs.growth?.pollinated)
              by.tellCliloc(1053072, other); // This plant has already been pollinated!
            else if (other.serial === plant.serial) {
              theirs.growth!.pollinated = true;
              theirs.growth!.seedType = from.type;
              theirs.growth!.seedHue = from.hue;
              write(other, theirs);
              by.tellCliloc(1053071, other); // You pollinate the plant with its own pollen.
            } else {
              theirs.growth!.pollinated = true;
              theirs.growth!.seedType = crossKinds(from.type, theirs.type);
              theirs.growth!.seedHue = crossColours(from.hue, theirs.hue);
              write(other, theirs);
              by.tellCliloc(1053076, other); // You successfully cross-pollinate the plant.
            }
          }
          const now = read(plant);
          if (
            plant.exists &&
            now.status < DECORATIVE &&
            now.status !== 0 &&
            near(by, plant, 3) &&
            usableBy(plant, by)
          )
            reproductionWindow(plant, by);
        },
        undefined,
        { ground: false },
      );
    }

    /** The window that asks whether to empty the bowl. */
    function emptyWindow(plant: Thing, by: Being): void {
      show(by, emptySheet(read(plant)), (button) => {
        const now = read(plant);
        if (!plant.exists || now.status >= DECORATIVE) return;
        if (button === 'ok' && !near(by, plant, reachOf(now, 3))) return by.tellCliloc(500446, by);
        if (!usableBy(plant, by)) return by.tellCliloc(1061856, plant);
        if (button === 'cancel') return mainWindow(plant, by);
        if (button === 'help') return help(by, 'empty', () => emptyWindow(plant, by));
        if (button !== 'ok') return;
        const seedBack = now.status !== 0 && now.status < PLANT;
        // A New Magincia plot, or a garden bed's, is abandoned: no bowl to give back, the seed if it is still one.
        if (inGround(now)) {
          if (seedBack && !by.pack?.fits(0xdcf, 1)) return by.tellCliloc(1053047, plant);
          if (seedBack) makeSeed(by, now.type, now.hue, now.showType);
          if (now.magincia) store.delete(`magincia-delay:${now.magincia.owner}`);
          else by.tellCliloc(1150325); // You have removed the plant from the raised garden bed.
          return plant.remove();
        }
        if (!by.pack?.fits(BOWL, seedBack ? 2 : 1)) {
          by.tellCliloc(1053047, plant); // You cannot empty a bowl with a full pack!
          return mainWindow(plant, by);
        }
        by.give('plant bowl');
        if (seedBack) makeSeed(by, now.type, now.hue, now.showType);
        plant.remove();
      });
    }

    /** The window that asks whether to set the plant to decorative. */
    function decorativeWindow(plant: Thing, by: Being): void {
      show(by, decorativeSheet(), (button) => {
        const data = read(plant);
        if (!plant.exists || data.status !== LAST) return;
        if (button === 'ok' && !near(by, plant, reachOf(data, 3))) return by.tellCliloc(500446, by);
        if (!usableBy(plant, by)) return by.tellCliloc(1061856, plant);
        if (button === 'cancel') return reproductionWindow(plant, by);
        if (button === 'help') return help(by, 'decorative', () => decorativeWindow(plant, by));
        if (button !== 'ok') return;
        if (data.bed && !by.pack?.canHold(plant, by)) return by.tellCliloc(500720); // You don't have enough room in your backpack!
        setStatus(data, DECORATIVE);
        // A New Magincia plant is dug up, keeping who planted it and when, and when it was harvested.
        if (data.magincia) {
          data.magincia.harvested = Date.now();
          plant.setFixed(false);
          if (by.pack) plant.putIn(by.pack);
        }
        // Out of its garden bed, whose plot is free again.
        if (data.bed) {
          delete data.bed;
          plant.setFixed(false);
          if (by.pack) plant.putIn(by.pack);
        }
        write(plant, data);
        by.tellCliloc(1053077, plant); // You prune the plant. This plant will no longer produce resources or seeds, but will require no upkeep.
      });
    }

    function usePlant(plant: Thing, by: Being): void {
      const data = read(plant);
      if (data.status >= DECORATIVE) return;
      const at = whereOf(plant);
      if (!at || !near(by, plant, reachOf(data, 2)) || (!plant.holder && !by.lineTo(plant)))
        return by.tellCliloc(1019045, by); // I can't reach that.
      if (!usableBy(plant, by)) {
        if (!data.bed) return by.tellCliloc(1061856, plant);
        const house = houseOf(plant);
        const coOwner = house !== undefined && houses()?.coOwns(by, house) === true;
        return by.tellCliloc(coOwner ? 1150511 : 1150327); // That is not your gardening plot. / Only the house owner and co-owners can use the raised garden bed.
      }
      mainWindow(plant, by);
    }

    // ---- the access level -------------------------------------------------------------

    /** From Age of Shadows on, a locked-down plant's menu offers its house's owner (or whoever locked it down) Set Access Level. */
    function thingMenu(
      viewer: Being,
      thing: Thing,
    ): { cliloc: number; range: number; run: () => void }[] {
      if (
        thing.kind !== 'plant' ||
        !engine.era.atLeast('aos') ||
        !lockedDown(thing) ||
        read(thing).status === DECORATIVE
      )
        return [];
      const house = houseOf(thing);
      if (
        house === undefined ||
        !(houses()?.owns(viewer, house) || thing.data['lockedDown'] === viewer.serial)
      )
        return [];
      return [{ cliloc: 3006203, range: 6, run: () => setLevel(viewer, thing) }]; // Set Access Level
    }

    function setLevel(by: Being, plant: Thing): void {
      accessSheet(read(plant).level, era('se')).showThen(by, (answer) => {
        const level = answer?.pressed;
        const data = read(plant);
        if (!level || !plant.exists) return;
        if (level === data.level) return by.tellCliloc(1061281); // Access level unchanged.
        write(plant, { ...data, level });
        by.tellCliloc(1061280); // New access level set.
      });
    }

    // ---- orange petals and green thorns -------------------------------------------------

    /** Who has eaten an orange petal, and until when (five minutes). */
    const petals = new Map<number, () => void>();
    const petalsOn = (who: Being): boolean => petals.has(who.serial);
    /** The Orange Petals icon, by the buff icons' own keeping: death takes it away with the rest. */
    const petalsIcon = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    function eatPetal(petal: Thing, by: Being): void {
      if (!petal.holder?.is(by)) return by.tellCliloc(1042038); // You must have the object in your backpack to use it.
      if (petalsOn(by)) return by.tellCliloc(1061904, by); // * You already feel resilient! You decide to save the petal for later *
      by.tellCliloc(1061905, by); // * You eat the orange petal.  You feel more resilient! *
      by.sound(0x3b);
      const serial = by.serial;
      // From Stygian Abyss its icon shows the five minutes: "Orange Petals" (1153785, 1153814).
      if (engine.era.atLeast('sa')) petalsIcon()?.show(by, 'orange petals', { seconds: 300 });
      petals.set(
        serial,
        after(300, () => {
          petals.delete(serial);
          const who = shard.being(serial);
          if (who) petalsIcon()?.hide(who, 'orange petals');
          who?.tellCliloc(1053091, who, { hue: 0x3f }); // * You feel the effects of your poison resistance wearing off *
        }),
      );
      petal.consume(1);
    }
    /**
     * A poison short of lethal, on one who has eaten a petal, is shrugged off. From Stygian
     * Abyss a deadly one, at each bite, overcomes the petal one time in four, and it is spent.
     */
    function resistsPoison(who: Being, level: number): boolean {
      if (!petalsOn(who)) return false;
      if (engine.era.atLeast('sa') && level >= 3 && Math.random() < 0.25) {
        petals.get(who.serial)?.();
        petals.delete(who.serial);
        petalsIcon()?.hide(who, 'orange petals');
        who.tellCliloc(1053093, who, { hue: 0x3f }); // * The strength of the poison overcomes your resistance! *
        return false;
      }
      if (level > 3) return false;
      who.tellCliloc(1053092, who, { hue: 0x3f }); // * You feel yourself resisting the effects of the poison *
      for (const onlooker of who.watchers())
        if (!onlooker.is(who)) onlooker.tellCliloc(1114442, who, { hue: 0x3f, args: who.name }); // * ~1_NAME~ seems resistant to the poison *
      return true;
    }

    function sealBook(leaves: Thing, by: Being): void {
      if (!by.pack || !leaves.isWithin(by.pack)) return by.tellCliloc(1042664);
      by.tellCliloc(1061907); // Choose a book you wish to seal with the wax from the red leaf.
      by.pickThen(
        (picked) => {
          if (!leaves.exists) return;
          if (!by.pack || !leaves.isWithin(by.pack)) return by.tellCliloc(1042664);
          const book = picked?.thing;
          const books = use<{
            isBook(thing: Thing): boolean;
            read(book: Thing): { writable: boolean } | undefined;
            write(book: Thing, contents: { writable: boolean }): void;
          }>('books');
          if (!book || !book.isWithin(by.pack)) return by.tellCliloc(1042664);
          if (!books?.isBook(book)) return by.tellCliloc(1061911, book); // You can only use red leaves to seal the ink into book pages!
          if (!books.read(book)?.writable) return by.tellCliloc(1061909, book); // The ink in this book has already been sealed.
          leaves.consume(1);
          books.write(book, { writable: false });
          by.tellCliloc(1061910, book); // You seal the ink to the page using wax from the red leaf.
        },
        undefined,
        { ground: false },
      );
    }

    /** The ground a thorn may be pushed into, and what comes of it. */
    const THORN_GROUND: readonly {
      effect: 'dirt' | 'furrows' | 'swamp' | 'snow' | 'sand';
      tiles: readonly (readonly [number, number])[];
    }[] = [
      {
        effect: 'dirt',
        tiles: [
          [0x71, 0x7c],
          [0x82, 0xa7],
          [0xdc, 0xe3],
          [0xe8, 0xeb],
          [0x141, 0x144],
          [0x14c, 0x14f],
          [0x169, 0x174],
          [0x1dc, 0x1e7],
          [0x1ec, 0x1ef],
          [0x272, 0x275],
          [0x27e, 0x281],
          [0x2d0, 0x2d7],
          [0x2e5, 0x2ff],
          [0x303, 0x31f],
          [0x32c, 0x32f],
          [0x33d, 0x340],
          [0x345, 0x34c],
          [0x355, 0x358],
          [0x367, 0x36e],
          [0x377, 0x37a],
          [0x38d, 0x390],
          [0x395, 0x39c],
          [0x3a5, 0x3a8],
          [0x3f6, 0x405],
          [0x547, 0x54e],
          [0x553, 0x556],
          [0x597, 0x59e],
          [0x623, 0x63a],
          [0x6f3, 0x6fa],
          [0x777, 0x791],
          [0x79a, 0x7a9],
          [0x7ae, 0x7b1],
        ],
      },
      {
        effect: 'furrows',
        tiles: [
          [0x9, 0x15],
          [0x150, 0x15c],
        ],
      },
      {
        effect: 'swamp',
        tiles: [
          [0x9c4, 0x9eb],
          [0x3d65, 0x3d65],
          [0x3dc0, 0x3dd9],
          [0x3ddb, 0x3ddc],
          [0x3dde, 0x3ef0],
          [0x3ff6, 0x3ff6],
          [0x3ffc, 0x3ffe],
        ],
      },
      {
        effect: 'snow',
        tiles: [
          [0x10c, 0x10f],
          [0x114, 0x117],
          [0x119, 0x11d],
          [0x179, 0x18a],
          [0x385, 0x38c],
          [0x391, 0x394],
          [0x39d, 0x3a4],
          [0x3a9, 0x3ac],
          [0x5bf, 0x5d6],
          [0x5df, 0x5e2],
          [0x745, 0x748],
          [0x751, 0x758],
          [0x75d, 0x760],
          [0x76d, 0x773],
        ],
      },
      {
        effect: 'sand',
        tiles: [
          [0x16, 0x3a],
          [0x44, 0x4b],
          [0x11e, 0x121],
          [0x126, 0x12d],
          [0x192, 0x192],
          [0x1a8, 0x1ab],
          [0x1b9, 0x1d1],
          [0x282, 0x285],
          [0x28a, 0x291],
          [0x335, 0x33c],
          [0x341, 0x344],
          [0x34d, 0x354],
          [0x359, 0x35c],
          [0x3b7, 0x3be],
          [0x3c7, 0x3ca],
          [0x5a7, 0x5b2],
          [0x64b, 0x652],
          [0x657, 0x65a],
          [0x663, 0x66a],
          [0x66f, 0x672],
          [0x7bd, 0x7d0],
        ],
      },
    ];
    const REAGENTS = [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d, FERTILE_DIRT];
    /** Where the solen hive's hole leads (GreenThornsSHTeleporter.Destination). */
    const HIVE = { x: 5738, y: 1856, z: 0 };
    const thornWaits = new Map<number, number>();

    function plantThorn(thorn: Thing, by: Being): void {
      if (!by.pack || !thorn.isWithin(by.pack)) return by.tellCliloc(1042664);
      if ((thornWaits.get(by.serial) ?? 0) > engine.now()) return by.tellCliloc(1061908, by); // * You must wait a while before planting another thorn. *
      by.tellCliloc(1061906); // Choose a spot to plant the thorn.
      by.pickThen((picked) => {
        if (!picked || !thorn.exists) return;
        if (!by.pack || !thorn.isWithin(by.pack)) return by.tellCliloc(1042664);
        if ((thornWaits.get(by.serial) ?? 0) > engine.now()) return by.tellCliloc(1061908, by);
        if (by.map !== 0 && by.map !== 1)
          return by.tell('No solen lairs exist on this facet.  Try again in Trammel or Felucca.');
        const spot = picked.spot;
        if (picked.thing || picked.being || !spot) return by.tellCliloc(1061912, by); // * You cannot plant a green thorn there! *
        if (by.distanceTo(spot) > 3) return by.tellCliloc(502825, by);
        const at = { map: by.map, x: spot.x, y: spot.y };
        const land = engine.groundAt(at)?.land;
        const z = engine.standableZ(at);
        const ground =
          land === undefined || z === undefined
            ? undefined
            : THORN_GROUND.find((one) =>
                one.tiles.some(([low, high]) => land >= low && land <= high),
              );
        if (!ground || z === undefined) return by.tellCliloc(1061913, by); // * You sense it would be useless to plant a green thorn there. *
        thorn.consume(1);
        by.tellCliloc(1061914, by, { hue: 0x961 }); // * You push the strange green thorn into the ground *
        for (const onlooker of by.watchers())
          if (!onlooker.is(by)) onlooker.tellCliloc(1061915, by, { hue: 0x961, args: by.name }); // * ~1_PLAYER_NAME~ pushes a strange green thorn into the ground. *
        const serial = by.serial;
        const until = engine.now() + 180;
        thornWaits.set(serial, until);
        engine.later(180, () => {
          if (thornWaits.get(serial) === until) thornWaits.delete(serial);
        });
        thornEffect(ground.effect, { ...at, z }, by.serial);
      });
    }

    /** Words over a spot, from something no one sees, for twenty seconds. */
    function sayAt(at: Required<Spot>, text: string): void {
      const marker = shard.create(0x0001, at, 1, { passing: true });
      if (!marker) return;
      marker.setFixed(true);
      marker.say(text, 0x3b2);
      after(20, () => marker.remove());
    }
    const nearby = (at: Required<Spot>): Required<Spot> | undefined => {
      for (let tries = 0; tries < 5; tries++) {
        const spot = { map: at.map, x: at.x + between(-1, 1), y: at.y + between(-1, 1) };
        const z = engine.standableZ(spot);
        if (z !== undefined) return { ...spot, z };
      }
      return undefined;
    };
    const spawnReagents = (at: Required<Spot>): void => {
      const spot = nearby(at);
      if (spot) shard.create(REAGENTS[between(0, REAGENTS.length - 1)]!, spot, between(10, 25));
    };
    const spawnCreature = (kind: string, at: Required<Spot>, against: number): void => {
      const spot = nearby(at);
      const made = spot ? engine.makeCreature(kind, spot, 4) : undefined;
      const foe = shard.being(against);
      if (made && foe) made.attack(foe);
    };

    /** What a green thorn brings up, step by step. */
    function thornEffect(
      effect: 'dirt' | 'furrows' | 'swamp' | 'snow' | 'sand',
      at: Required<Spot>,
      by: number,
    ): void {
      const steps: { wait: number; run: () => void }[] = [
        { wait: 2.5, run: () => engine.sparkle(at, 0x3735, 0x106) },
        { wait: 4, run: () => engine.soundAt(at, 0x222) },
        { wait: 4, run: () => engine.soundAt(at, 0x21f) },
      ];
      if (effect === 'furrows') {
        // A hole the bunny comes out of.
        steps[1] = {
          wait: 4,
          run: () => {
            const hole = shard.create(0x0913, at, 1, { passing: true });
            hole?.setFixed(true);
            after(10, () => hole?.remove());
            engine.soundAt(at, 0x222);
          },
        };
      }
      const last = { dirt: 5, furrows: 4, swamp: 1, snow: 4, sand: 5 }[effect];
      if (effect === 'dirt') {
        steps.push({
          wait: last,
          run: () => {
            sayAt(at, '* The ground erupts with chaotic growth! *');
            engine.soundAt(at, 0x12d);
            spawnReagents(at);
            spawnReagents(at);
          },
        });
        for (const wait of [2, 2, 3])
          steps.push({
            wait,
            run: () => {
              engine.soundAt(at, 0x12d);
              spawnReagents(at);
              spawnReagents(at);
            },
          });
      } else if (effect === 'furrows') {
        steps.push({
          wait: last,
          run: () => {
            sayAt(
              at,
              "* A magical bunny leaps out of its hole, disturbed by the thorn's effect! *",
            );
            spawnCreature('vorpalbunny', at, by);
          },
        });
      } else if (effect === 'swamp') {
        steps.push({
          wait: last,
          run: () => {
            sayAt(at, '* Strange green tendrils rise from the ground, whipping wildly! *');
            engine.soundAt(at, 0x2b0);
            spawnCreature('whippingvine', at, by);
          },
        });
      } else if (effect === 'snow') {
        steps.push({
          wait: last,
          run: () => {
            sayAt(
              at,
              '* Slithering ice serpents rise to the surface to investigate the disturbance! *',
            );
            spawnCreature('gianticeworm', at, by);
            for (let i = 0; i < 3; i++) spawnCreature('icesnake', at, by);
          },
        });
      } else {
        steps.push({
          wait: last,
          run: () => {
            sayAt(at, '* The sand collapses, revealing a dark hole. *');
            const hole = shard.create('solen hole', at);
            if (hole) store.set('holes', [...(store.get<number[]>('holes') ?? []), hole.serial]);
            after(60, () => hole?.remove());
          },
        });
      }
      let total = 0;
      for (const step of steps) {
        total += step.wait;
        after(total, step.run);
      }
    }

    // A hole into the hive lasts a minute, and none outlasts a restart.
    for (const serial of store.get<number[]>('holes') ?? []) shard.thing(serial)?.remove();
    store.set('holes', []);

    function enterHole(hole: Thing, by: Being): void {
      if (!hole.spot || hole.map !== by.map || by.distanceTo(hole.spot) > 3)
        return by.tellCliloc(1019045); // I can't reach that.
      const from = { map: by.map, x: by.x, y: by.y, z: by.z };
      engine.teleport(by, { map: by.map, ...HIVE });
      use<{ bringAlong(master: Being, from: Spot): void }>('pets')?.bringAlong(by, from);
    }

    // From Mondain's Legacy the peculiar seeds' creatures carry one of their group's, one time in three (the dryad three in five).
    onDeath((victim) => {
      const tiger = WILD_TIGERS.has(victim.kind);
      const carried = SEED_CARRIERS[victim.kind];
      if ((carried === undefined && !tiger) || victim.isPlayer || victim.summoned || !era('ml'))
        return;
      if (Math.random() >= (victim.kind === 'insanedryad' ? 0.6 : 0.33)) return;
      const group = carried ?? TIGER_GROUPS[Math.floor(Math.random() * TIGER_GROUPS.length)]!;
      const kinds = groupSeeds(group);
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      if (!body || kinds.length === 0) return;
      const seed = body.add('seed', 1, { apart: true });
      seed?.set('plantType', kinds[Math.floor(Math.random() * kinds.length)]!);
      seed?.set('plantHue', 'plain');
      seed?.set('showType', false);
      seed?.setHue(0);
      seed?.rename(seedName(seed.data['plantType'], 'plain', false));
    });

    // From Samurai Empire Tokuno's creatures carry a bonsai seed, each as often as its kind does; Serado always.
    onDeath((victim) => {
      const chance = BONSAI_CARRIERS[victim.kind];
      if (chance === undefined || victim.isPlayer || victim.summoned || !era('se')) return;
      if (Math.random() >= chance) return;
      const body = shard
        .thingsAt({ map: victim.map, x: victim.x, y: victim.y, z: victim.z })
        .filter((thing) => thing.graphic === 0x2006)
        .at(-1);
      const seed = body?.add('seed', 1, { apart: true });
      if (!seed) return;
      const kind = randomBonsai();
      seed.set('plantType', kind);
      seed.set('plantHue', 'plain');
      seed.set('showType', false);
      seed.setHue(0);
      seed.rename(seedName(kind, 'plain', false));
    });

    // ---- New Magincia's public gardens (High Seas) -------------------------------------

    const blocks = (kind: string): boolean => engine.tileInfo(plantKind(kind).graphic).impassable;
    const blocksNow = (plant: Thing): boolean => {
      const data = read(plant);
      return data.status !== 0 && data.status < DEAD && blocks(data.type);
    };
    /** New Magincia's plants within so many tiles of one, or of a spot. */
    function gardensNear(
      of: Thing | { map: number; x: number; y: number },
      range: number,
    ): Thing[] {
      const at =
        'serial' in of
          ? of.spot && of.map !== undefined
            ? { map: of.map, x: of.spot.x, y: of.spot.y }
            : undefined
          : of;
      if (!at) return [];
      return known()
        .map((serial) => shard.thing(serial))
        .filter((one): one is Thing => {
          if (!one?.exists || one.kind !== 'plant' || !one.spot || one.map !== at.map) return false;
          const data = read(one);
          return (
            data.magincia !== undefined &&
            data.status < DECORATIVE &&
            Math.max(Math.abs(one.spot.x - at.x), Math.abs(one.spot.y - at.y)) <= range
          );
        });
    }
    /** How long before someone may plant in New Magincia again, in milliseconds. */
    const delayLeft = (by: Being): number =>
      by.isStaff
        ? 0
        : Math.max(0, (store.get<number>(`magincia-delay:${by.serial}`) ?? 0) - Date.now());

    /** Why a spot of New Magincia will not do for a garden, as the client's words; nothing if it will. */
    function gardenProblem(at: { map: number; x: number; y: number }): number | undefined {
      if (NO_GARDENS.some((rect) => within(rect, at.x, at.y))) return 1150457; // The ground here is not good for gardening.
      // Nor about the housing plots: two tiles about each, and seven to its south.
      if (
        HOUSING_PLOTS.some(({ bounds: [x, y, w, h] }) =>
          within([x - 2, y - 2, w + 4, h + 7], at.x, at.y),
        )
      )
        return 1150457;
      const here = gardensNear(at, MAGINCIA_REACH);
      if (here.some((one) => one.spot!.x === at.x && one.spot!.y === at.y)) return 1150367; // This plot already has a plant!
      if (shard.thingsAt(at).some((one) => !one.movable)) return 1150457;
      if (here.length >= MAGINCIA_CROWD) return 1150491; // There are too many objects in this area to plant (limit 34 per 17x17 area).
      if ((engine.groundAt(at)?.fixtures.length ?? 0) > 0) return 1150457;
      return undefined;
    }

    /** A hoe used: a patch of New Magincia's grass or dirt tilled for a plant, which goes in two minutes if no seed is planted. */
    function useHoe(hoe: Thing, by: Being): void {
      if (!by.pack || !hoe.isWithin(by.pack)) return by.tellCliloc(1042664);
      by.pickThen(
        (picked) => {
          if (!picked?.spot || picked.thing || picked.being || !hoe.exists) return;
          const at = { map: by.map, x: picked.spot.x, y: picked.spot.y };
          if (by.distanceTo(at) > 2) return by.tellCliloc(500446); // That is too far away.
          const ground = engine.groundAt(at);
          const land = ground ? engine.landInfo(ground.land).name : '';
          if (
            !engine.era.atLeast('hs') ||
            !engine.inPlace('Magincia', at) ||
            (land !== 'dirt' && land !== 'grass')
          )
            return by.tellCliloc(1150457); // The ground here is not good for gardening.
          const problem = gardenProblem(at);
          if (problem !== undefined) return by.tellCliloc(problem);
          const wait = delayLeft(by);
          if (wait > 0) {
            const minutes = Math.ceil(wait / 60_000);
            return by.tellCliloc(1150459, undefined, {
              args: `${Math.floor(minutes / 1440)}\t${Math.floor((minutes % 1440) / 60)}\t${minutes % 60}`,
            });
          }
          if (by.flying || by.worn().some(({ layer }) => layer === client.layers.mount))
            return by.tellCliloc(501864); // You can't mine while riding.
          if (!HUMAN_BODIES.has(by.body)) return by.tellCliloc(501865); // You can't mine while polymorphed.
          const uses = Number(hoe.data['uses'] ?? 50) - 1;
          hoe.set('uses', uses);
          by.tellCliloc(1150492, by); // You till a small area to plant.
          by.animate(9);
          if (uses <= 0) {
            hoe.remove();
            by.tellCliloc(1044038); // You have worn out your tool!
          }
          if (by.isStaff) by.tell('As staff, you bypass the 4 day plant delay.');
          else store.set(`magincia-delay:${by.serial}`, Date.now() + MAGINCIA_DELAY_MS);
          after(0.7, () => {
            const z = engine.standableZ(at) ?? by.z;
            const mound = shard.create('plant', { ...at, z });
            if (!mound) return;
            mound.setFixed(true);
            const data = read(mound);
            data.magincia = { owner: by.serial, ownerName: by.name, planted: Date.now() };
            write(mound, data);
            remember(mound);
            after(120, () => {
              if (mound.exists && read(mound).status === 0) {
                store.delete(`magincia-delay:${by.serial}`);
                mound.remove();
              }
            });
          });
        },
        undefined,
        { ground: true },
      );
    }
    // A mound left unplanted outlasts no restart, and its planter may till again; a dead plant
    // waits on to be cleared away by the minute's round, which frees its planter then.
    for (const serial of known()) {
      const one = shard.thing(serial);
      const data = one?.kind === 'plant' ? read(one) : undefined;
      if (!one || !data?.magincia || data.status !== 0 || data.magincia.goesAt !== undefined)
        continue;
      store.delete(`magincia-delay:${data.magincia.owner}`);
      one.remove();
    }

    /** A gardener's contract used on one's New Magincia plant: two weeks of no care needed. */
    function useContract(contract: Thing, by: Being): void {
      if (!by.pack || !contract.isWithin(by.pack)) return by.tellCliloc(1080058); // This must be in your backpack to use it.
      by.tellCliloc(1155765); // Target the New Magincia plant you wish to have a gardener tend to...
      by.pickThen(
        (picked) => {
          const plant = picked?.thing;
          if (!contract.exists) return;
          const data = plant?.kind === 'plant' ? read(plant) : undefined;
          if (!plant || !data?.magincia || data.status >= DECORATIVE)
            return by.tell('That is not a New Magincia plant.');
          if (contracted(data)) return by.tellCliloc(1155761); // A Gardener is already tending to this plant.
          const last =
            data.magincia.contract !== undefined ? new Date(data.magincia.contract) : undefined;
          const now = new Date();
          if (
            last &&
            last.getUTCMonth() === now.getUTCMonth() &&
            last.getUTCFullYear() === now.getUTCFullYear()
          )
            return by.tellCliloc(1155760); // You may do this once every other month.
          data.magincia.contract = Date.now();
          write(plant, data);
          contract.consume(1);
          by.tellCliloc(1155762); // You have hired a gardener to tend to your plant. ...
        },
        undefined,
        { ground: false },
      );
    }

    /** What a New Magincia plant says of itself: who planted it in Magincia and when, its contract, and when it was dug up. */
    function gardenTooltip(plant: Thing): { cliloc: number; args?: string }[] {
      const garden = (plant.data['plant'] as PlantData | undefined)?.magincia;
      if (!garden) return [];
      const date = (ms: number): string => {
        const d = new Date(ms);
        return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
      };
      return [
        { cliloc: 1150474, args: `#1011345\t${garden.ownerName}` }, // Planted in ~1_val~ by: ~2_val~
        { cliloc: 1150478, args: date(garden.planted) }, // Date planted: ~1_val~
        ...(garden.contract !== undefined && Date.now() < garden.contract + CONTRACT_MS
          ? [{ cliloc: 1155763, args: date(garden.contract + CONTRACT_MS) }] // Gardening Contract Expires: ~1_TIME~
          : []),
        ...(garden.harvested !== undefined
          ? [{ cliloc: 1150490, args: date(garden.harvested) }] // Date harvested: ~1_val~
          : []),
      ];
    }

    /** What a creature's peculiar seed may grow into in the world's era: its group's kinds of it. */
    function seedGroup(kind: string): string[] {
      const group = SEED_CARRIERS[kind];
      return group === undefined ? [] : groupSeeds(group);
    }
    /** What a peculiar seed of a group may grow into in the world's era. */
    function groupSeeds(group: number): string[] {
      if (!era('ml')) return [];
      return (PECULIAR_GROUPS[group] ?? []).filter((name) => {
        const since = plantKind(name).since;
        return !since || era(since);
      });
    }

    provide('plants', {
      seedGroup,
      isPlant: (thing: Thing) => thing.kind === 'plant',
      stateOf: (thing: Thing) =>
        thing.kind === 'plant'
          ? { ...read(thing), health: health(read(thing)), name: nameOf(read(thing)) }
          : undefined,
      useSeed,
      grow,
      petalsOn,
      resistsPoison,
      thingMenu,
      isDecorative: (thing: Thing) => thing.kind === 'plant' && read(thing).status === DECORATIVE,
      bedPlanted: (pieces: readonly number[]) => growingIn(pieces).length > 0,
      clearBed: (pieces: readonly number[]) => growingIn(pieces).forEach((one) => one.remove()),
      potBed: (pieces: readonly number[]) =>
        growingIn(pieces).map((one) => {
          const data = read(one);
          delete data.bed;
          one.setFixed(false);
          write(one, data);
          return one;
        }),
      mayTend: (plant: Thing, by: Being) => plant.kind === 'plant' && usableBy(plant, by),
      // For the items below.
      useHoe,
      useContract,
      gardenTooltip,
      useBowl,
      usePlant,
      remember,
      eatPetal,
      sealBook,
      plantThorn,
      enterHole,
    } satisfies Plants & Record<string, unknown>);
  },
  'Plant growing: plant bowls, dirt and fertile dirt, seeds, watering and potions, the daily growth, cross-pollination, seeds and resources from plants, and what red leaves, orange petals and green thorns do.',
);

type Own = Plants & {
  useHoe(hoe: Thing, by: Being): void;
  useContract(contract: Thing, by: Being): void;
  gardenTooltip(plant: Thing): { cliloc: number; args?: string }[];
  useBowl(bowl: Thing, by: Being): void;
  usePlant(plant: Thing, by: Being): void;
  remember(plant: Thing): void;
  eatPetal(petal: Thing, by: Being): void;
  sealBook(leaves: Thing, by: Being): void;
  plantThorn(thorn: Thing, by: Being): void;
  enterHole(hole: Thing, by: Being): void;
};
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('plants');

const plantBowl = item('plant bowl', {
  name: 'a plant bowl',
  graphic: BOWL,
  onCreate: (thing) => thing.set('weight', 1),
  onUse: (thing, by) => own(thing)?.useBowl(thing, by),
});

/** A bowl of dirt, and whatever grows in it. */
const plant = item('plant', {
  name: 'a bowl of hard dirt',
  graphic: DIRT_BOWL,
  // As far as across a garden bed; a bowl's two paces are `usePlant`'s to say.
  reach: 4,
  onCreate(thing) {
    thing.set('weight', 1);
    own(thing)?.remember(thing);
  },
  onUse: (thing, by) => own(thing)?.usePlant(thing, by),
  tooltip: (thing) => own(thing)?.gardenTooltip(thing) ?? [],
  onLook(thing) {
    // Clicked once: dead twigs, a decorative plant, the grown plant's kind, or "plant bowl".
    const status = (thing.data['plant'] as PlantData | undefined)?.status ?? 0;
    if (status >= DEAD) return 'twigs';
    if (status >= DECORATIVE) return { cliloc: 1061924 }; // a decorative plant
    if (status >= GROWN)
      return { cliloc: 1020000 + plantKind((thing.data['plant'] as PlantData).type).graphic };
    // A New Magincia plant not yet grown, or a garden bed's, is a patch of dirt.
    const data = thing.data['plant'] as PlantData | undefined;
    if (data && inGround(data)) return { cliloc: 1022321 };
    return { cliloc: 1029913 }; // plant bowl
  },
});

/** The bodies one may till in: those of the races, not a creature's form. */
const HUMAN_BODIES = new Set([400, 401, 402, 403, 605, 606, 607, 608, 666, 667, 694, 695]);

/** New Magincia's hoe (High Seas): sold by gardeners, fifty uses of tilling, and an axe of a weapon. */
const hoe = item('hoe', {
  name: 'a hoe',
  graphic: HOE,
  hue: HOE_HUE,
  since: 'hs',
  weapon: {
    skill: 'Swordsmanship',
    damage: [12, 16],
    speed: 35,
    strength: 50,
    action: 9,
    hitSound: 0x232,
    missSound: 0x23a,
    axe: true,
    aos: {
      damage: [12, 16],
      speed: 35,
      strength: 50,
      abilities: ['DoubleStrike', 'Disarm'],
      ml: { damage: [12, 16], seconds: 3, strength: 50 },
    },
  },
  onCreate(thing) {
    thing.set('weight', 11);
    thing.set('uses', 50);
  },
  onUse: (thing, by) => own(thing)?.useHoe(thing, by),
  tooltip: (thing) => [{ cliloc: 1060584, args: String(thing.data['uses'] ?? 50) }], // uses remaining: ~1_val~
});

/** A gardening contract (Publish 89, February 2015): a New Magincia plant tended for two weeks. */
const gardeningContract = item('gardening contract', {
  name: 'a gardening contract',
  graphic: 0x14f0,
  since: 'hs',
  onCreate: (thing) => thing.set('weight', 1),
  onUse: (thing, by) => own(thing)?.useContract(thing, by),
});

const redLeaves = item('red leaves', {
  name: 'red leaves',
  graphic: 0x1e85,
  hue: 0x21,
  onCreate: (thing) => thing.set('weight', 0.1),
  onUse: (thing, by) => own(thing)?.sealBook(thing, by),
});
const orangePetals = item('orange petals', {
  name: 'orange petals',
  graphic: 0x1021,
  hue: 0x2b,
  // A tenth of a stone, and a stone from High Seas on.
  onCreate: (thing) => thing.set('weight', thing.engine.era.atLeast('hs') ? 1 : 0.1),
  onUse: (thing, by) => own(thing)?.eatPetal(thing, by),
});
const greenThorns = item('green thorns', {
  name: 'green thorns',
  graphic: 0x0f42,
  hue: 0x42,
  onCreate: (thing) => thing.set('weight', 0.1),
  onUse: (thing, by) => own(thing)?.plantThorn(thing, by),
});
/** The hole a green thorn opens in the sand, into the solen hive, for a minute (GreenThornsSHTeleporter). */
const solenHole = item('solen hole', {
  name: 'a hole',
  graphic: 0x0913,
  hue: 0x1,
  onCreate: (thing) => thing.setFixed(true),
  onUse: (thing, by) => own(thing)?.enterHole(thing, by),
});

export default [
  plants,
  plantBowl,
  plant,
  hoe,
  gardeningContract,
  redLeaves,
  orangePetals,
  greenThorns,
  solenHole,
];
