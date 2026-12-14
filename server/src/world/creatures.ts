import type { EraKey } from './eras.ts';
/**
 * Creatures as data: one entry per kind, no class per creature. Graphics and
 * hit points were checked against ServUO's scripts; pacing and wander ranges
 * are our own.
 *
 * These are the few the server knows without any data or scripts, so that a
 * bare server has something to spawn. Townsfolk (the healer, the shopkeepers,
 * the banker, the guard) are scripts: server/scripts/game/creatures.
 */
import type { VendorDefinition } from './vendors.ts';

/** The least time a step of a chase may be given, in milliseconds. */
const LEAST_CHASE_MS = 100;

/** A pace for a chase, as a script or staff say it in seconds: nothing, or nought (or no number at all), for the game's rules to say it. */
export const chasePaceOf = (seconds: number | undefined): number | undefined =>
  seconds !== undefined && Number.isFinite(seconds) && seconds > 0
    ? Math.max(LEAST_CHASE_MS, Math.round(seconds * 1000))
    : undefined;

export interface CreatureDefinition {
  /** Name shown to players, as the client displays it. */
  name: string;
  /** The expansion that brought it, where that is known of the extracted ones: a world of an earlier era makes none. */
  since?: EraKey;
  /** Body graphics; one is picked at random for each creature. */
  bodies: readonly number[];
  hue?: number;
  hits: readonly [min: number, max: number];
  /** Milliseconds per step when strolling about. */
  stepMs: number;
  /** Milliseconds per step when it is after someone, where its kind has a pace of its own for that; the game's rules say it otherwise. */
  chaseMs?: number | undefined;
  /** How the client colours its name: 3 is a creature that may be attacked, 6 is hostile. */
  notoriety: number;
  damage: readonly [min: number, max: number];
  /** Milliseconds between attacks. */
  swingMs: number;
  /** Fighting skill in points, used for both hitting and avoiding hits. */
  wrestling: number;
  /** What its blows are scaled by, as a player's are; an untrained 50 in Tactics, no Anatomy, and strength equal to its hit points if not said. */
  tactics?: number;
  anatomy?: number;
  str?: number;
  /** How close a player must come before a hostile creature attacks; 0 for creatures that only fight back. */
  aggroRange: number;
  /**
   * Whom it goes for within `aggroRange`, where that is not everyone: 'evil'
   * for one that attacks only those whose karma is below nothing (a pixie, a
   * unicorn, a serpentine dragon), 'good' for one that attacks only those
   * whose karma is above it (the void's creatures). A pet is judged by its
   * master's karma. Either still fights back whoever strikes it. See `preysOn`.
   */
  goesFor?: 'evil' | 'good';
  /**
   * Innocent by kind and nobody's: one whose name shows blue but which may be
   * fought freely, with no crime in it (a creature that is simply harmless).
   * A blue kind without this is someone the law protects: a wandering healer,
   * an escort.
   */
  initialInnocent?: boolean;
  /** It goes over water as over ground (a water elemental); and with `waterOnly`, over nothing else (a sea serpent, a dolphin). See movement.ts. */
  swims?: boolean;
  waterOnly?: boolean;
  /** Natural armour: how much of a blow its hide or bones turn aside. */
  armor?: number;
  /** Gold left on the corpse. */
  gold?: readonly [min: number, max: number];
  /** The fame and karma it has, which its killer gains a share of (karma below nothing for an evil thing). */
  fame?: number;
  karma?: number;
  /** How rich a treasure it would guard, from 0 to 6: a paragon's chest. */
  treasureLevel?: number;
  /** Its hides, where they are not plain: spined, horned or barbed, from Age of Shadows on. */
  hideKind?: 'spined' | 'horned' | 'barbed';
  /** Its master may ride it: a horse, an ostard, a nightmare. */
  ridable?: boolean;
  /** It carries a pack its master may open and fill: a pack horse, a pack llama. */
  packAnimal?: boolean;
  /** Cannot be attacked or hurt. */
  invulnerable?: boolean;
  /** Brings dead players who come close back to life. */
  healer?: boolean;
  /** Given names for people; the creature is called "<name> <title>". */
  givenNames?: readonly string[];
  /** What a person wears: item graphic, layer and hue. */
  wears?: readonly (readonly [itemId: number, layer: number, hue: number])[];
  /** Keeps a shop: what it sells and buys. */
  vendor?: VendorDefinition;
  /** Opens a player's bank box when asked. */
  banker?: boolean;
  /** For one that can be tamed: the least Animal Taming, in points, that it takes. May be below nothing: anyone can tame a rabbit. */
  taming?: number;
  /** How much of a master's hands it takes up, of the five they have. One, if not said. */
  petSlots?: number;
  /** How nimble and how clever it is: its stamina and its mana. Ten of each, if not said. */
  dex?: number;
  int?: number;
  /** What it is skilled at beyond fighting, in points, by the skill's number: Magery, Resisting Spells, Poisoning. */
  skills?: Readonly<Record<number, number>>;
  /** The strongest poison that does nothing to it, from 0 (lesser) to 4 (lethal). */
  poisonImmune?: number;
  /** The share of its health at or below which it runs from a fight, as an animal does. */
  flees?: number;
  /** With `flees`: it runs as a fighter does, now and then once so hurt, and keeps on until above half its health. */
  fleesByChance?: boolean;
  /** No bleeding harms it; it rummages through corpses; it must be beaten into submission before it is first tamed; taming costs it half its stats. */
  bleedImmune?: boolean;
  rummages?: boolean;
  subdueBeforeTame?: boolean;
  statLossAfterTame?: boolean;
  /** It attacks young players where they would otherwise be spared, from Mondain's Legacy on (game/social/young.ts). */
  ignoresYoungProtection?: boolean;
  /** For one that fights from a distance: how far it reaches, and the graphic of what flies. */
  ranged?: { range: number; effect: number };
  /**
   * What is to be had from its body with a blade, by how many: meat (ribs,
   * unless `meatKind` says a bird's or a leg of lamb), hides, feathers, a
   * dragon's scales and their colour (see `scalesOf`), dragon's blood (from
   * Stygian Abyss on), and fur with its colour's hue (a boura's, a kepetch's).
   */
  carves?: {
    meat?: number;
    meatKind?: MeatKind;
    hides?: number;
    feathers?: number;
    scales?: {
      amount: number;
      colour: ScaleColour | 'all' | readonly ScaleColour[];
      byBody?: Readonly<Record<number, ScaleColour>>;
    };
    dragonBlood?: number;
    fur?: { amount: number; hue?: number };
  };
  /** The first of its five sounds, by the client's numbers: idle, roused, attacking, hurt and dying follow one another. */
  sound?: number;
  /** Those of its five sounds that do not follow `sound` in a row, each by its own number; 0 for one it does not make. See `soundOf`. */
  sounds?: Partial<Record<CreatureSound, number>>;
  /** What it will eat from its master's hand, where it is not whatever is offered: see `eatsFood`. */
  eats?: readonly FoodKind[];
  /** The pack it hunts with, by name ("canine"): when one of a pack is hurt, those near it join in. */
  pack?: string;
  /** Sends back whatever was summoned to fight it. */
  dispels?: boolean;
  /**
   * What it shrugs off of each kind of harm from Age of Shadows on, in
   * percent: each one made has its own, somewhere in the range. A kind not
   * said is none.
   */
  resists?: Partial<
    Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', readonly [min: number, max: number]>
  >;
  /** What its blows are made of from Age of Shadows on, in percent of each: all physical if not said. */
  damageTypes?: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>;
}

/** A creature's five sounds, in the order the client's numbers run from a kind's first. */
export const CREATURE_SOUNDS = ['idle', 'anger', 'attack', 'hurt', 'death'] as const;
export type CreatureSound = (typeof CREATURE_SOUNDS)[number];

/**
 * The number of one of a kind's five sounds: its own where the kind says
 * (`sounds`), or else so far on from its first (`sound`). Undefined for a
 * kind that is silent there.
 */
export function soundOf(
  definition: Pick<CreatureDefinition, 'sound' | 'sounds'>,
  which: CreatureSound,
): number | undefined {
  const own = definition.sounds?.[which];
  if (own !== undefined) return own > 0 ? own : undefined;
  return definition.sound !== undefined && definition.sound > 0
    ? definition.sound + CREATURE_SOUNDS.indexOf(which)
    : undefined;
}

/** The sorts of food a pet may favour: what its kind eats from the hand. */
export const FOOD_KINDS = [
  'meat',
  'fruits and vegetables',
  'grains and hay',
  'fish',
  'eggs',
  'gold',
  'metal',
] as const;
export type FoodKind = (typeof FOOD_KINDS)[number];

/** Whether a kind eats a sort of food: any, where the kind does not say what it eats. */
export function eatsFood(definition: Pick<CreatureDefinition, 'eats'>, food: FoodKind): boolean {
  return definition.eats === undefined || definition.eats.includes(food);
}

/** What a body's meat is cut as: ribs, a bird's, or a leg of lamb. */
export type MeatKind = 'ribs' | 'bird' | 'lamb leg';

/** The colours a dragon's scales come in, each with the hue its scales have. */
export const SCALE_HUES = {
  red: 0x66d,
  yellow: 0x8a8,
  black: 0x455,
  green: 0x851,
  white: 0x8fd,
  blue: 0x8b0,
} as const;
export type ScaleColour = keyof typeof SCALE_HUES;

/**
 * The scales one body of a kind gives: each colour with how many. One colour
 * for most; the colour its body has where the kind says so by body (a dragon
 * red or yellow); one of a list, drawn by `random`, where it may be any of
 * several (an ancient wyrm); and so many of every colour for 'all'.
 */
export function scalesOf(
  definition: Pick<CreatureDefinition, 'carves'>,
  body: number,
  random: () => number = Math.random,
): { colour: ScaleColour; hue: number; amount: number }[] {
  const scales = definition.carves?.scales;
  if (!scales || !(scales.amount > 0)) return [];
  const of = (colour: ScaleColour): { colour: ScaleColour; hue: number; amount: number } => ({
    colour,
    hue: SCALE_HUES[colour],
    amount: scales.amount,
  });
  if (scales.colour === 'all') return (Object.keys(SCALE_HUES) as ScaleColour[]).map(of);
  const byBody = scales.byBody?.[body];
  if (byBody) return [of(byBody)];
  if (typeof scales.colour === 'string') return [of(scales.colour)];
  const list = scales.colour;
  const drawn = list[Math.min(list.length - 1, Math.floor(random() * list.length))];
  return drawn ? [of(drawn)] : [];
}

/**
 * Whether a kind goes for someone on sight, by their karma (a pet's is its
 * master's): anyone, where the kind does not say; only the evil, or only the
 * good, where it does. Whom it fights back is another matter: anyone.
 */
export function preysOn(definition: Pick<CreatureDefinition, 'goesFor'>, karma: number): boolean {
  if (definition.goesFor === 'evil') return karma < 0;
  if (definition.goesFor === 'good') return karma > 0;
  return true;
}

const ANIMAL = 3;
const HOSTILE = 6;

export const CREATURES: Readonly<Record<string, CreatureDefinition>> = {
  rabbit: {
    name: 'a rabbit',
    bodies: [205],
    hits: [4, 6],
    stepMs: 400,
    notoriety: ANIMAL,
    damage: [1, 2],
    swingMs: 2500,
    wrestling: 5,
    aggroRange: 0,
    taming: -18.9,
  },
  chicken: {
    name: 'a chicken',
    bodies: [0xd0],
    hits: [3, 3],
    stepMs: 500,
    notoriety: ANIMAL,
    damage: [1, 1],
    swingMs: 2500,
    wrestling: 2,
    aggroRange: 0,
    taming: -0.9,
  },
  cat: {
    name: 'a cat',
    bodies: [0xc9],
    hits: [6, 6],
    stepMs: 400,
    notoriety: ANIMAL,
    damage: [1, 2],
    swingMs: 2000,
    wrestling: 9,
    aggroRange: 0,
    taming: -0.9,
  },
  dog: {
    name: 'a dog',
    bodies: [0xd9],
    hits: [17, 22],
    stepMs: 400,
    notoriety: ANIMAL,
    damage: [3, 7],
    swingMs: 2000,
    wrestling: 20,
    aggroRange: 0,
    taming: -21.3,
  },
  cow: {
    name: 'a cow',
    bodies: [0xd8, 0xe7],
    hits: [18, 18],
    stepMs: 700,
    notoriety: ANIMAL,
    damage: [1, 4],
    swingMs: 2500,
    wrestling: 5,
    aggroRange: 0,
    taming: 11.1,
  },
  sheep: {
    name: 'a sheep',
    bodies: [0xcf],
    hits: [12, 12],
    stepMs: 600,
    notoriety: ANIMAL,
    damage: [1, 2],
    swingMs: 2500,
    wrestling: 5,
    aggroRange: 0,
    taming: 11.1,
  },
  horse: {
    name: 'a horse',
    bodies: [0xc8, 0xe2, 0xe4, 0xcc],
    hits: [28, 45],
    stepMs: 400,
    notoriety: ANIMAL,
    damage: [3, 4],
    swingMs: 2000,
    wrestling: 30,
    aggroRange: 0,
    taming: 29.1,
    ridable: true,
  },
  mongbat: {
    name: 'a mongbat',
    bodies: [39],
    hits: [4, 6],
    stepMs: 400,
    notoriety: HOSTILE,
    damage: [1, 2],
    swingMs: 2000,
    wrestling: 10,
    aggroRange: 6,
    gold: [5, 15],
  },
  skeleton: {
    name: 'a skeleton',
    bodies: [50, 56],
    hits: [34, 48],
    stepMs: 500,
    notoriety: HOSTILE,
    damage: [3, 7],
    swingMs: 2200,
    wrestling: 45,
    aggroRange: 8,
    gold: [20, 50],
  },
  orc: {
    name: 'an orc',
    bodies: [17],
    hits: [58, 72],
    stepMs: 450,
    notoriety: HOSTILE,
    damage: [5, 10],
    swingMs: 2000,
    wrestling: 50,
    aggroRange: 8,
    gold: [30, 70],
  },
};
