import type { Creature, ResistKind } from '@uojs/server/scripting';
import { masteryOf } from '../../skills/_masteries.ts';

/**
 * The tribes of the Valley of Eodon (Time of Legends, Publish 90, 8 October
 * 2015), as "The Tribes of Eodon" tells of them and their people are made:
 * the Jukari of the volcano's lava flows, who worship fire, every one with a
 * torch; the Kurak of the jungle, tiger worshippers with tekagi like a
 * tiger's claws, in mempo; the Barrab on their bluffs above the Myrmidex
 * pits, who worship the Myrmidex; the Barako in the treetops, who worship
 * the ape, with no bladed weapon (the men in bear masks with war maces, the
 * women in deer masks with mauls); the Urali of the swamps by the Dragon
 * Turtle's beaches, whose women are all warriors with a shield and no
 * weapon and whose men are all shamans; and the Sakkhra of the plains by
 * the waterfalls, dinosaur worshippers with bows.
 *
 * Each tribe has its warriors, its shamans and its chieftains (a chieftess,
 * where a woman), each with its tribe's skin, hair, dress and arms
 * (people.ts makes them), and its tribe's resistances, one of them
 * whole (the Jukari's fire, the Kurak's cold, the Barrab's poison, the
 * Urali's energy, the Sakkhra's physical; the Barako none). Their numbers
 * are the reference server's.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TRIBES = ['Jukari', 'Kurak', 'Barrab', 'Barako', 'Urali', 'Sakkhra'] as const;
export type Tribe = (typeof TRIBES)[number];
export type Rank = 'warrior' | 'shaman' | 'chieftain';

/** The creature kinds of each rank, as the spawns name them (the chieftain's as the spawns spell it). */
export const RANK_KINDS: Readonly<Record<Rank, string>> = {
  warrior: 'tribewarrior',
  shaman: 'tribeshaman',
  chieftain: 'tribechieftan',
};
export const TRIBESMEN = Object.values(RANK_KINDS);

/** A tribe by its name, any case ("kurak", the spawns' "barako"). */
export const tribeOf = (name: unknown): Tribe | undefined =>
  typeof name === 'string'
    ? TRIBES.find((one) => one.toLowerCase() === name.trim().toLowerCase())
    : undefined;

/** Each tribe's skin. */
export const TRIBE_HUES: Readonly<Record<Tribe, number>> = {
  Jukari: 34723,
  Kurak: 33960,
  Barrab: 34214,
  Barako: 35187,
  Urali: 35356,
  Sakkhra: 34894,
};

/** Each tribe's resistances, each a range (or whole). */
export const TRIBE_RESISTS: Readonly<
  Record<Tribe, Readonly<Record<ResistKind, readonly [number, number]>>>
> = {
  Jukari: {
    physical: [20, 30],
    fire: [100, 100],
    cold: [10, 20],
    poison: [40, 50],
    energy: [40, 50],
  },
  Kurak: {
    physical: [20, 30],
    fire: [10, 20],
    cold: [100, 100],
    poison: [40, 50],
    energy: [40, 50],
  },
  Barrab: {
    physical: [20, 30],
    fire: [40, 50],
    cold: [40, 50],
    poison: [100, 100],
    energy: [10, 20],
  },
  Barako: {
    physical: [20, 30],
    fire: [40, 50],
    cold: [40, 50],
    poison: [10, 20],
    energy: [40, 50],
  },
  Urali: {
    physical: [20, 30],
    fire: [40, 50],
    cold: [40, 50],
    poison: [10, 20],
    energy: [100, 100],
  },
  Sakkhra: {
    physical: [100, 100],
    fire: [40, 50],
    cold: [40, 50],
    poison: [60, 70],
    energy: [40, 50],
  },
};

/** The strongest poison that does nothing to a tribe's people, from 0 (lesser) to 4 (lethal): the Barrab's deadly. */
export const TRIBE_POISON_IMMUNE: Readonly<Partial<Record<Tribe, number>>> = { Barrab: 3 };

/** Where things are worn, in the client's numbers. */
const L = {
  one: 1,
  two: 2,
  shoes: 3,
  pants: 4,
  shirt: 5,
  helm: 6,
  gloves: 7,
  neck: 10,
  hair: 11,
  waist: 12,
  inner: 13,
  earrings: 18,
  middle: 17,
  arms: 19,
  outer: 22,
  legs: 24,
} as const;

/** A thing worn: its graphic, its layer and its colour. */
export type Piece = readonly [graphic: number, layer: number, hue: number];

/** A weapon held: its graphic, layer and colour, the skill it is of, its two moves in Time of Legends, and how far it shoots, for a bow. */
export interface Arm {
  readonly piece: Piece;
  readonly skill: string;
  readonly moves: readonly [string, string];
  readonly ranged?: { readonly range: number; readonly effect: number };
}

const ARROW = 0xf42;
const arm = (
  graphic: number,
  layer: number,
  hue: number,
  skill: string,
  moves: readonly [string, string],
  ranged?: number,
): Arm => ({
  piece: [graphic, layer, hue],
  skill,
  moves,
  ...(ranged !== undefined ? { ranged: { range: ranged, effect: ARROW } } : {}),
});
const pickaxe = (hue: number) =>
  arm(0xe86, L.one, hue, 'Swordsmanship', ['DoubleStrike', 'Disarm']);
const tekagi = (hue: number) => arm(0x27ab, L.two, hue, 'Fencing', ['DualWield', 'TalonStrike']);
const spear = (hue: number) => arm(0xf62, L.two, hue, 'Fencing', ['ArmorIgnore', 'ParalyzingBlow']);
// From High Seas' Publish 81 a maul's moves are Double Strike and Concussion Blow.
const maul = (hue: number) =>
  arm(0x143b, L.one, hue, 'Mace Fighting', ['DoubleStrike', 'ConcussionBlow']);
const warMace = (hue: number) =>
  arm(0x1407, L.one, hue, 'Mace Fighting', ['CrushingBlow', 'MortalStrike']);
const scepter = (hue: number) =>
  arm(0x26bc, L.one, hue, 'Mace Fighting', ['CrushingBlow', 'MortalStrike']);
const wildStaff = (hue: number) =>
  arm(0x2d25, L.two, hue, 'Mace Fighting', ['Block', 'ForceOfNature']);
const bokuto = (hue: number) => arm(0x27a8, L.one, hue, 'Swordsmanship', ['Feint', 'NerveStrike']);
// A creature's bow shoots seven tiles, as the reference server keeps its archers at that range.
const bow = (hue: number) =>
  arm(0x13b2, L.two, hue, 'Archery', ['ParalyzingBlow', 'MortalStrike'], 7);
const yumi = (hue: number) => arm(0x27a5, L.two, hue, 'Archery', ['ArmorPierce', 'DoubleShot'], 7);
/** Bare hands: Wrestling, Disarm and Paralyzing Blow. */
export const FISTS: Omit<Arm, 'piece'> = {
  skill: 'Wrestling',
  moves: ['Disarm', 'ParalyzingBlow'],
};

const TORCH: Piece = [0xf6b, L.two, 0];

/** How one of a tribe and rank looks: its body (a man's and a woman's, or one alone), hair, dress and arms. */
export interface Outfit {
  /** 'either' for a man or a woman at random. */
  readonly sex: 'male' | 'female' | 'either';
  /** An elf's bodies (the Urali), in place of a human's. */
  readonly elf?: boolean;
  /** Its hair, by graphic (0 for none), for a man and a woman. */
  readonly hair: readonly [male: number, female: number];
  /** What it wears and holds, for a man and a woman. */
  readonly wears: (female: boolean) => readonly Piece[];
  readonly arm: (female: boolean) => Arm | undefined;
}

const same =
  <T>(value: T) =>
  (): T =>
    value;

/** The warriors' looks. */
const WARRIORS: Readonly<Record<Tribe, Outfit>> = {
  Jukari: {
    sex: 'either',
    hair: [0, 0],
    wears: (female) => [
      ...(female
        ? ([
            [0x1c00, L.pants, 1175],
            [0x1c0a, L.inner, 1175],
          ] as const)
        : ([
            [0x13cb, L.pants, 1175],
            [0x1541, L.middle, 1175],
          ] as const)),
      // The torch in the other hand.
      TORCH,
    ],
    arm: same(pickaxe(1175)),
  },
  Kurak: {
    sex: 'either',
    hair: [0x2047, 0x2047],
    wears: same([
      [0x27c6, L.inner, 0],
      [0x2779, L.neck, 1192],
      [0x152e, L.pants, 1192],
      [0x170d, L.shoes, 1192],
    ]),
    arm: same(tekagi(0)),
  },
  Barrab: {
    sex: 'male',
    hair: [0x203b, 0x203b],
    wears: same([
      [0x277d, L.inner, 1828],
      [0x27a0, L.waist, 1828],
      [0x2788, L.pants, 1828],
      [0x2778, L.helm, 1834],
      [0x1f07, L.earrings, 0],
      [0x170d, L.shoes, 1828],
    ]),
    arm: same(spear(0)),
  },
  Barako: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: (female) => [
      female ? [0x1547, L.helm, 2414] : [0x1545, L.helm, 2414],
      [0x13db, L.inner, 2414],
      [0x13dc, L.arms, 2414],
      [0x13da, L.pants, 2414],
      [0x13d6, L.neck, 2414],
      [0x2792, L.gloves, 2414],
      [0x170b, L.shoes, 2414],
    ],
    arm: (female) => (female ? maul(2414) : warMace(2414)),
  },
  Urali: {
    sex: 'female',
    elf: true,
    hair: [0x2fc1, 0x2fc1],
    wears: same([
      [0x2641, L.inner, 2576],
      [0x2776, L.helm, 2576],
      [0x1b7b, L.two, 2576],
      [0x2796, L.shoes, 2576],
      [0x13be, L.pants, 2576],
    ]),
    arm: same(undefined),
  },
  Sakkhra: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: (female) => [
      ...(female
        ? ([
            [0x1c0a, L.inner, 2128],
            [0x1c08, L.pants, 2125],
          ] as const)
        : ([
            [0x13cc, L.inner, 2128],
            [0x1544, L.helm, 2125],
            [0x1537, L.legs, 2125],
          ] as const)),
      [0x1711, L.shoes, 2129],
    ],
    arm: same(bow(2125)),
  },
};

const SAKKHRA_ELDER: readonly Piece[] = [
  [0x13db, L.inner, 2118],
  [0x13cd, L.arms, 2106],
  [0x13c6, L.gloves, 2106],
  [0x1544, L.helm, 2118],
  [0x13f0, L.pants, 2106],
  [0x1711, L.shoes, 2106],
];

/** The shamans' looks: each with a wild staff of the tribe's colour. */
const SHAMANS: Readonly<Record<Tribe, Outfit>> = {
  Jukari: {
    sex: 'either',
    hair: [0, 0],
    // A wild staff takes both hands: the shaman's torch is left out.
    wears: same([
      [0x1c06, L.inner, 1933],
      [0x1c08, L.pants, 1933],
    ]),
    arm: same(wildStaff(1933)),
  },
  Kurak: {
    sex: 'either',
    hair: [0x203b, 0x203c],
    wears: same([
      [0x27c6, L.inner, 1150],
      [0x2779, L.neck, 1150],
      [0x279b, L.pants, 1150],
      [0x170d, L.shoes, 1150],
    ]),
    arm: same(wildStaff(1150)),
  },
  Barrab: {
    sex: 'female',
    hair: [0x203b, 0x203b],
    wears: same([
      [0x2684, L.outer, 1834],
      [0x27a0, L.waist, 1834],
      [0x170d, L.shoes, 1831],
    ]),
    arm: same(wildStaff(1831)),
  },
  Barako: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: same([
      [0x277e, L.arms, 1518],
      [0x13c6, L.gloves, 1518],
      [0x154b, L.helm, 1518],
      [0x2791, L.pants, 1518],
      [0x144f, L.inner, 1518],
      [0x13d6, L.neck, 1518],
      [0x170b, L.shoes, 1518],
      [0x1ffd, L.middle, 1518],
    ]),
    arm: same(wildStaff(1518)),
  },
  Urali: {
    sex: 'male',
    elf: true,
    hair: [0x2fc1, 0x2fc1],
    wears: same([
      [0x2647, L.pants, 2576],
      [0x1087, L.earrings, 0],
      [0x2797, L.shoes, 2576],
    ]),
    arm: same(wildStaff(2576)),
  },
  Sakkhra: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: same(SAKKHRA_ELDER),
    arm: same(wildStaff(2118)),
  },
};

/** The chieftains' looks. */
const CHIEFTAINS: Readonly<Record<Tribe, Outfit>> = {
  Jukari: {
    sex: 'either',
    hair: [0, 0],
    wears: same([[0x13cb, L.pants, 1175], [0x1517, L.shirt, 1175], TORCH]),
    arm: same(bokuto(1175)),
  },
  Kurak: {
    sex: 'either',
    hair: [0x203b, 0x2046],
    wears: same([
      [0x27c6, L.inner, 1175],
      [0x1efd, L.shirt, 1175],
      [0x279b, L.pants, 0],
      [0x170d, L.shoes, 1175],
    ]),
    arm: same(tekagi(1175)),
  },
  Barrab: {
    sex: 'female',
    hair: [0x203b, 0x203b],
    wears: same([
      [0x277d, L.inner, 1828],
      [0x2788, L.pants, 1828],
      [0x2778, L.helm, 1834],
      [0x170d, L.shoes, 1828],
    ]),
    arm: same(spear(1828)),
  },
  Barako: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: same([
      [0x144f, L.inner, 2407],
      [0x2791, L.pants, 2407],
      [0x277f, L.arms, 2407],
      [0x1450, L.gloves, 2407],
      [0x13d6, L.neck, 2407],
      [0x170b, L.shoes, 2407],
    ]),
    arm: same(scepter(2407)),
  },
  Urali: {
    sex: 'female',
    elf: true,
    hair: [0x2fd0, 0x2fd0],
    wears: same(URALI_ELDER()),
    arm: same(undefined),
  },
  Sakkhra: {
    sex: 'either',
    hair: [0x203c, 0x203c],
    wears: same(SAKKHRA_ELDER),
    arm: same(yumi(2118)),
  },
};
function URALI_ELDER(): readonly Piece[] {
  return [
    [0x13be, L.pants, 2576],
    [0x2641, L.inner, 2576],
    [0x2657, L.arms, 2576],
    [0x1b7b, L.two, 2576],
    [0x2b6e, L.helm, 2576],
    [0x27a1, L.middle, 2592],
    [0x2796, L.shoes, 2576],
  ];
}

export const OUTFITS: Readonly<Record<Rank, Readonly<Record<Tribe, Outfit>>>> = {
  warrior: WARRIORS,
  shaman: SHAMANS,
  chieftain: CHIEFTAINS,
};

/** The High Chiefs' and Chieftesses' looks, who give the Valley of One's quests: as their tribe's chieftains, of one sex. */
export const HIGH_CHIEFS: Readonly<
  Record<Exclude<Tribe, 'Barrab'>, { readonly female: boolean; readonly hair: number }>
> = {
  Sakkhra: { female: true, hair: 0x203c },
  Urali: { female: true, hair: 0x2fd0 },
  Jukari: { female: false, hair: 0 },
  Kurak: { female: false, hair: 0x203b },
  Barako: { female: false, hair: 0x203c },
};

/** The skill masteries' abilities one of them uses, by the skill of what it fights with (every one but the passives). */
export const masteryAbilitiesFor = (skill: string): readonly number[] =>
  masteryOf(skill)?.abilities ?? [];

/** Seconds between a tribesman's uses of a mastery's ability in a fight: ten to sixty. */
export const MASTERY_WAIT: readonly [number, number] = [10, 60];

/** How far kin hear a fight and join it (the tribesmen's perception), and how long one that yelled waits to yell again: three to six minutes. */
export const KIN_RANGE = 10;
export const YELL_WAIT: readonly [number, number] = [180, 360];
/** What kin yell as they join a fight: "Ahhhh-OOOO! Ahhh-OOOO!" */
export const WAR_CRY = 1156584;
export const WAR_CRY_HUE = 0x47e;

/** The bodies of a man and a woman, human and elf. */
export const BODIES = { male: 0x190, female: 0x191, elfMale: 0x25d, elfFemale: 0x25e } as const;

/**
 * Dresses someone as one of a tribe and rank: its body, skin and hair, its
 * dress and its arms (a woman's or a man's, as `female` says or its outfit
 * has it), and what it fights with (its weapon's skill, moves and reach).
 * Whether it is a woman, and what it holds.
 */
export function dressAs(
  self: Creature,
  rank: Rank,
  tribe: Tribe,
  female?: boolean,
): { female: boolean; arm: Arm | undefined } {
  const outfit = OUTFITS[rank][tribe];
  const woman = female ?? (outfit.sex === 'either' ? Math.random() < 0.5 : outfit.sex === 'female');
  for (const { thing, layer } of self.worn()) if (layer !== 21 && layer !== 25) thing.remove();
  self.setBody(
    outfit.elf ? (woman ? BODIES.elfFemale : BODIES.elfMale) : woman ? BODIES.female : BODIES.male,
  );
  self.setHue(TRIBE_HUES[tribe]);
  const hair = outfit.hair[woman ? 1 : 0];
  if (hair) self.dress(hair, L.hair, { hue: 0 });
  for (const [graphic, layer, hue] of outfit.wears(woman)) self.dress(graphic, layer, { hue });
  const held = outfit.arm(woman);
  if (held) {
    const [graphic, layer, hue] = held.piece;
    // Its weapon is blessed: it stays with it.
    self.dress(graphic, layer, { hue }).set('blessed', true);
  }
  return { female: woman, arm: held };
}
