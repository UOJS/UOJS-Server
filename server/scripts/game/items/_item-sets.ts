import type { EraKey, ResistKind } from '@uojs/server/scripting';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';

/**
 * Mondain's Legacy's item sets, and the later eras' (item-sets.ts says what they do): armour, and
 * a weapon or two, made to be worn together. Each piece is something of its
 * own as an artifact is (_artifacts.ts): its name by the client's words, its
 * colour, its own properties and what it resists in place of its kind's. And
 * each says what its whole set gives once every piece is worn: more
 * properties, a skill, more resistance and a self repair, and a colour all
 * the pieces turn.
 *
 * Twelve sets, from Mondain's Legacy on:
 *
 * - Acolyte (Greymist Armor, leather), Assassin (leather), Hunter's Garb
 *   (leaf, for elves), the Elven Leafweave of the Mage (hide, for elves),
 *   Myrmidon (studded, with a bascinet), Death's Essence of the Necromancer
 *   (leather, with a bone helm) and the Plate of Honor of the Paladin: the
 *   peerless bosses' and some of the named creatures' drops.
 * - The Grizzle's (bone): the Monstrous Interred Grizzle's.
 * - Darkwood (woodland, with a raven helm as its crown, for elves): made by
 *   carpenters, each piece with one of the peerless bosses' own leavings.
 * - Juggernaut (Evocaricus, a viking sword, and Maleki's Honor, a metal kite
 *   shield) and Marksman (Swiftflight, a bow, and Feathernock, a quiver): a
 *   weapon with its armour or quiver, "Part of a Weapon/Armor Set".
 * - The Virtue Armor Set: the Cloak of Humility (its quest,
 *   quests/cloak-of-humility.ts), the Arms of Compassion, the Gorget of
 *   Honesty, the Legs of Honor, the Breastplate of Justice, the Sollerets of
 *   Sacrifice, the Helm of Spirituality and the Gauntlets of Valor; blessed,
 *   the shrine's purple, no properties of their own, and once all eight are
 *   worn five more of each resistance for every piece (forty in all) where the
 *   other sets give theirs once.
 *
 * A set's numbers are its whole bonus, given once (`resists` per piece for the
 * Virtue Armor Set, `perPiece`); a piece's `selfRepair` is what it mends by
 * while its set is whole, besides any of its own.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface SetPiece extends Omit<Artifact, 'hues'> {
  readonly hue?: number;
  readonly sort: 'armour' | 'weapon' | 'quiver' | 'clothing';
  /** Only an elf may wear it: elven armour. */
  readonly elfOnly?: true;
  readonly blessed?: true;
  readonly weight?: number;
  /** Its self repair while its set is whole. */
  readonly selfRepair?: number;
  /** Its armour's numbers, for a look that has none of its own: the virtue pieces'. */
  readonly armour?: { readonly rating: number; readonly material: string };
  /** Its look turned the other way, where no plain thing has it: the virtue pieces'. */
  readonly alsoGraphics?: readonly number[];
  /** Made by another script under the same kind: the Cloak of Humility, by its quest. */
  readonly elsewhere?: true;
  /** Takes no powder of fortifying: Clean Up Britannia's replicas ("cannot be enhanced with Powder of Fortification"). */
  readonly noFortify?: true;
  /** What it adds to bait, in a hundred, worn alone: a Fisherman's piece's (game/skills/fishing.ts reads `baitBonus`). */
  readonly baitBonus?: number;
}

export interface ItemSet {
  readonly key: string;
  readonly name: string;
  /** The colour every piece turns while the set is whole; none for a set that keeps its colours. */
  readonly hue?: number;
  /** What the whole set gives, once. */
  readonly properties?: Readonly<Record<string, number>>;
  readonly skills?: Readonly<Record<string, number>>;
  readonly resists?: Readonly<Record<ResistKind, number>>;
  /** The resistances are given for each piece worn, not once. */
  readonly perPiece?: true;
  /** A weapon with its armour: "Part of a Weapon/Armor Set". */
  readonly mixed?: true;
  readonly pieces: readonly SetPiece[];
  /** How many of its pieces make it whole, where it has more than are worn at once (a helm of four, a man's or a woman's chest): all of them if not said. */
  readonly needed?: number;
  /** The expansion that brought it, where it is not Mondain's Legacy. */
  readonly since?: EraKey;
  /** All its pieces worn add this much to bait, in a hundred, in place of what each adds alone: the Fisherman's. */
  readonly baitBonus?: number;
  /** Its own way, which item-sets.ts does not do itself: the Bestial's Berserk (game/features/cleanup-britannia/index.ts). */
  readonly berserk?: true;
  /** A slayer its wearer's blows are while it is whole (_slayers.ts), and the client's words every piece says of it: Time of Legends' Aloron's and Darden's. */
  readonly slayer?: string;
  readonly slayerCliloc?: number;
}

const R = (
  physical: number,
  fire: number,
  cold: number,
  poison: number,
  energy: number,
): Record<ResistKind, number> => ({ physical, fire, cold, poison, energy });
const all = (n: number): Record<ResistKind, number> => R(n, n, n, n, n);

/** Pieces of one look and numbers: [key, graphic] each, with what they share. */
function alike(
  pieces: readonly (readonly [key: string, graphic: number, cliloc?: number])[],
  shared: Omit<SetPiece, 'key' | 'graphic' | 'cliloc'> & { cliloc?: number },
): SetPiece[] {
  return pieces.map(([key, graphic, cliloc]) => ({
    ...shared,
    key,
    graphic,
    cliloc: cliloc ?? shared.cliloc ?? 0,
  }));
}

export const ITEM_SETS: readonly ItemSet[] = [
  {
    key: 'acolyte',
    name: 'Acolyte',
    hue: 0xcb,
    properties: { luck: 100, nightSight: 1 },
    resists: all(3),
    pieces: alike(
      [
        ['greymist arms', 0x13cd],
        ['greymist chest', 0x13cc],
        ['greymist gloves', 0x13c6],
        ['greymist legs', 0x13cb],
      ],
      {
        sort: 'armour',
        cliloc: 1074307, // Greymist Armor
        properties: { manaBonus: 2, spellDamage: 2 },
        baseResists: R(7, 7, 3, 4, 4),
        selfRepair: 3,
      },
    ),
  },
  {
    key: 'assassin',
    name: 'Assassin',
    hue: 0x455,
    properties: { dexBonus: 12 },
    skills: { Stealth: 30 },
    resists: R(5, 4, 3, 4, 4),
    pieces: alike(
      [
        ['assassin arms', 0x13cd],
        ['assassin chest', 0x13cc],
        ['assassin gloves', 0x13c6],
        ['assassin legs', 0x13cb],
      ],
      {
        sort: 'armour',
        cliloc: 1074304, // Assassin Armor
        properties: { stamBonus: 2, swingSpeed: 5 },
        baseResists: R(9, 6, 3, 8, 4),
        selfRepair: 3,
      },
    ),
  },
  {
    key: 'darkwood',
    name: 'Darkwood',
    hue: 0x494,
    properties: { reflectPhysical: 25, strBonus: 10, nightSight: 1 },
    resists: R(2, 5, 5, 3, 5),
    pieces: alike(
      [
        ['darkwood crown', 0x2b71, 1073481],
        ['darkwood chest', 0x2b67, 1073482],
        ['darkwood gorget', 0x2b69, 1073483],
        ['darkwood legs', 0x2b6b, 1073484],
        ['darkwood pauldrons', 0x2b6c, 1073485],
        ['darkwood gloves', 0x2b6a, 1073486], // Darkwood Gauntlets
      ],
      {
        sort: 'armour',
        hue: 0x455,
        properties: { hitsBonus: 2, defendChance: 5 },
        baseResists: R(8, 5, 5, 7, 5),
        selfRepair: 3,
        elfOnly: true,
      },
    ),
  },
  {
    key: 'grizzle',
    name: 'Grizzle',
    hue: 0x278,
    properties: { defendChance: 10, strBonus: 12 },
    resists: R(3, 5, 3, 3, 5),
    pieces: alike(
      [
        ['grizzle tunic', 0x144f, 1074467], // Tunic of the Grizzle
        ['grizzle greaves', 0x1452, 1074468], // Greaves of the Grizzle
        ['grizzle helm', 0x1451, 1074469], // Skull Helm of the Grizzle
        ['grizzle vambraces', 0x144e, 1074470], // Vambraces of the Grizzle
        ['grizzle gauntlets', 0x1450, 1074471], // Gauntlets of the Grizzle
      ],
      {
        sort: 'armour',
        properties: { mageArmour: 1, hitsBonus: 5, nightSight: 1 },
        baseResists: R(6, 10, 5, 7, 10),
        selfRepair: 3,
      },
    ),
  },
  {
    key: 'hunter',
    name: 'Hunter',
    hue: 0x483,
    properties: { dexBonus: 10 },
    skills: { Stealth: 40 },
    resists: R(5, 4, 3, 4, 4),
    pieces: alike(
      [
        ['hunter arms', 0x2fc8],
        ['hunter gloves', 0x2fc6],
        ['hunter legs', 0x2fc9],
        ['hunter chest', 0x2fc5],
      ],
      {
        sort: 'armour',
        cliloc: 1074301, // Hunter's Garb
        properties: { regenHits: 1, luck: 50 },
        baseResists: R(9, 6, 3, 8, 4),
        selfRepair: 3,
        elfOnly: true,
      },
    ),
  },
  {
    key: 'juggernaut',
    name: 'Juggernaut',
    hue: 0x76d,
    properties: { defendChance: 10, strBonus: 10, swingSpeed: 35 },
    mixed: true,
    pieces: [
      {
        key: 'evocaricus',
        sort: 'weapon',
        graphic: 0x13b9, // a viking sword
        cliloc: 1074309, // Evocaricus (Juggernaut Set)
        properties: { damageIncrease: 50 },
        selfRepair: 3,
      },
      {
        key: 'malekis honor',
        sort: 'armour',
        graphic: 0x1b74, // a metal kite shield
        cliloc: 1074312, // Maleki's Honor (Juggernaut Set)
        baseResists: all(3),
        selfRepair: 3,
      },
    ],
  },
  {
    key: 'mage',
    name: 'Mage',
    hue: 0x47e,
    properties: { intBonus: 10, spellDamage: 15 },
    resists: R(4, 5, 3, 4, 4),
    pieces: alike(
      [
        ['leafweave chest', 0x2b74],
        ['leafweave gloves', 0x2b75],
        ['leafweave legs', 0x2b78],
        ['leafweave pauldrons', 0x2b77],
      ],
      {
        sort: 'armour',
        cliloc: 1074299, // Elven Leafweave
        properties: { regenMana: 1, mageArmour: 1 },
        baseResists: R(4, 9, 3, 6, 8),
        selfRepair: 3,
        elfOnly: true,
      },
    ),
  },
  {
    key: 'marksman',
    name: 'Marksman',
    hue: 0x594,
    properties: { hitChance: 15, dexBonus: 8, swingSpeed: 30, damageIncrease: 20 },
    mixed: true,
    pieces: [
      {
        key: 'swiftflight',
        sort: 'weapon',
        graphic: 0x13b2, // a bow
        cliloc: 1074308, // Swiftflight (Marksman Set)
        properties: { damageIncrease: 40 },
        selfRepair: 3,
      },
      {
        key: 'feathernock',
        sort: 'quiver',
        graphic: 0x2fb7, // an elven quiver
        cliloc: 1074324, // Feathernock (Marksman Set)
        properties: { damageIncrease: 10 },
      },
    ],
  },
  {
    key: 'myrmidon',
    name: 'Myrmidon',
    hue: 0x331,
    properties: { luck: 500, nightSight: 1 },
    resists: all(3),
    pieces: alike(
      [
        ['myrmidon arms', 0x13dc],
        ['myrmidon bascinet', 0x140c],
        ['myrmidon chest', 0x13db],
        ['myrmidon gloves', 0x13d5],
        ['myrmidon gorget', 0x13d6],
        ['myrmidon legs', 0x13da],
      ],
      {
        sort: 'armour',
        cliloc: 1074306, // Myrmidon Armor
        properties: { strBonus: 1, hitsBonus: 2 },
        baseResists: R(7, 7, 3, 5, 3),
        selfRepair: 3,
      },
    ),
  },
  {
    key: 'necromancer',
    name: 'Necromancer',
    hue: 0x455,
    properties: { lowerManaCost: 10 },
    skills: { Necromancy: 10 },
    resists: R(4, 5, 3, 4, 4),
    pieces: alike(
      [
        ['death arms', 0x13cd],
        ['death bone helm', 0x1451],
        ['death chest', 0x13cc],
        ['death gloves', 0x13c6],
        ['death legs', 0x13cb],
      ],
      {
        sort: 'armour',
        cliloc: 1074305, // Death's Essence
        properties: { regenHits: 1, regenMana: 1 },
        baseResists: R(4, 9, 3, 6, 8),
        selfRepair: 3,
      },
    ),
  },
  {
    key: 'paladin',
    name: 'Paladin',
    hue: 0x47e,
    properties: { reflectPhysical: 25, nightSight: 1 },
    skills: { Chivalry: 10 },
    resists: R(2, 5, 5, 3, 5),
    pieces: [
      ...alike(
        [
          ['paladin arms', 0x1410],
          ['paladin chest', 0x1415],
          ['paladin gloves', 0x1414],
          ['paladin gorget', 0x1413],
          ['paladin legs', 0x1411],
        ],
        {
          sort: 'armour',
          cliloc: 1074303, // Plate of Honor
          properties: { regenHits: 1, hitChance: 5 },
          baseResists: R(8, 5, 5, 7, 5),
          selfRepair: 3,
        },
      ),
      // The helm resists otherwise than the rest.
      {
        key: 'paladin helm',
        sort: 'armour',
        graphic: 0x1412,
        cliloc: 1074303,
        properties: { regenHits: 1, hitChance: 5 },
        baseResists: R(4, 9, 3, 6, 8),
        selfRepair: 3,
      },
    ],
  },
  {
    key: 'virtue',
    name: 'Virtue',
    properties: {},
    resists: all(5),
    perPiece: true,
    pieces: [
      ...(
        [
          ['compassion arms', 0x2b0a, 1075191, R(8, 11, 6, 8, 7), 3], // Arms of Compassion
          ['justice breastplate', 0x2b08, 1075190, R(10, 7, 8, 7, 8), 7], // Breastplate of Justice
          ['valor gauntlets', 0x2b0c, 1075238, R(6, 6, 8, 9, 6), 4], // Gauntlets of Valor
          ['honesty gorget', 0x2b0e, 1075189, R(7, 7, 9, 5, 7), 2], // Gorget of Honesty
          ['spirituality helm', 0x2b10, 1075237, R(8, 8, 7, 9, 8), 6], // Helm of Spirituality
          ['honor legs', 0x2b06, 1075193, R(8, 7, 10, 7, 8), 9], // Legs of Honor
        ] as const
      ).map(([key, graphic, cliloc, resists, weight]): SetPiece => ({
        key,
        sort: 'armour',
        graphic,
        cliloc,
        hue: 0x226,
        alsoGraphics: [graphic + 1],
        armour: { rating: 0, material: 'Plate' },
        baseResists: resists,
        durability: 255,
        blessed: true,
        weight,
        selfRepair: 5,
      })),
      {
        key: 'sacrifice sollerets',
        sort: 'clothing',
        graphic: 0x2b13,
        cliloc: 1075194, // Sollerets of Sacrifice
        hue: 0x226,
        alsoGraphics: [0x2b12],
        blessed: true,
        weight: 1,
        selfRepair: 5,
      },
      {
        key: 'cloak of humility',
        sort: 'clothing',
        graphic: 0x2b04,
        cliloc: 1075195, // Cloak of Humility (Virtue Armor Set)
        hue: 0x226,
        blessed: true,
        weight: 6,
        selfRepair: 5,
        elsewhere: true,
      },
    ],
  },
  ...CLEANUP_SETS(),
  ...EODON_SETS(),
  ...JOURNEYMAN_SETS(),
];

/**
 * The Deluxe Starter Pack's Journeyman's Armor, from Endless Journey
 * (Publish 99, 5 April 2018; game/features/store-items/starter-pack.ts gives
 * it): "a starter set of human/elf or gargish leather armor providing 70% in
 * all resists, +15 Hit Points, +17 Mana, +17 Stamina, +30 Lower Mana Cost, +6
 * Hit Point Regeneration, +6 Mana Regeneration, +10 Stamina Regeneration, +5
 * Strength, +5 Dexterity, +5 Intelligence, and 100% Lower Reagent Cost".
 * Those are the whole set's ("Full Armor Set Present Bonus", 1158374); no
 * source says what each piece has, so each is plain leather of its look,
 * "Journeyman's Armor" (1158375), and the set's bonus is the rest: its
 * properties, and each resistance brought to 70 with the pieces' own. Nor
 * does any source name the pieces: here the leather suit (cap, gorget,
 * gloves, sleeves, leggings and tunic) for humans and elves, and the
 * gargoyles' four (arms, chest, kilt and legs).
 */
function JOURNEYMAN_SETS(): ItemSet[] {
  const properties = {
    hitsBonus: 15,
    manaBonus: 17,
    stamBonus: 17,
    lowerManaCost: 30,
    regenHits: 6,
    regenMana: 6,
    regenStam: 10,
    strBonus: 5,
    dexBonus: 5,
    intBonus: 5,
    lowerReagentCost: 100,
  };
  const piece = (key: string, graphic: number): SetPiece => ({
    key,
    sort: 'armour',
    graphic,
    cliloc: 1158375, // Journeyman's Armor
  });
  return [
    {
      key: 'journeyman',
      name: "Journeyman's",
      properties,
      // Six pieces of leather, each 2, 4, 3, 3 and 3: to 70 each.
      resists: R(70 - 12, 70 - 24, 70 - 18, 70 - 18, 70 - 18),
      since: 'ej',
      pieces: [
        piece('journeymans leather cap', 0x1db9),
        piece('journeymans leather gorget', 0x13c7),
        piece('journeymans leather gloves', 0x13c6),
        piece('journeymans leather sleeves', 0x13cd),
        piece('journeymans leather leggings', 0x13cb),
        piece('journeymans leather tunic', 0x13cc),
      ],
    },
    {
      key: 'gargish journeyman',
      name: "Journeyman's",
      properties,
      // Four pieces of gargish leather, each 5, 6, 7, 6 and 6: to 70 each.
      resists: R(70 - 20, 70 - 24, 70 - 28, 70 - 24, 70 - 24),
      since: 'ej',
      pieces: [
        piece('journeymans gargish leather arms', 0x302),
        piece('journeymans gargish leather chest', 0x304),
        piece('journeymans gargish leather kilt', 0x311),
        piece('journeymans gargish leather legs', 0x306),
      ],
    },
  ];
}

/**
 * The Valley of Eodon's two, from Time of Legends: the creatures there carry
 * their pieces (game/features/valley-of-eodon/index.ts). Of their pieces four make a set whole (a helm, a
 * gorget or sleeves, a chest or bustier, and legs or a skirt); whole, each
 * piece resists more besides (`perPiece`), and the set slays its own
 * creatures (`slayer`), as any slayer does a weapon's blows.
 *
 * - Aloron's Armor (Publish 90, 8 October 2015), of tiger pelts: "Named for
 *   the great chief of the Kurak Tribe, Aloron's Armor consists of four
 *   pieces made from the pelts of a tiger", and whole "Mana Increase 15,
 *   Lower Mana Cost 20%, Dinosaur Slayer, Self Repair 3, Cold Eater 8%,
 *   Dexterity Bonus 12, Stamina Increase 16, Stamina Regeneration 12,
 *   Physical Resist 60%, Fire Resist 60%, Cold Resist 60%, Poison Resist 60%,
 *   Energy Resist 60%": each piece two Cold Eater, three Dexterity (twelve in
 *   the four; the reference server's four a piece make sixteen), four Stamina
 *   Increase and three Stamina Regeneration, and seven (cold six) of each
 *   resistance, eight more (cold nine) while whole.
 * - Darden's Armor (Publish 91, 17 November 2015), of dragon turtle hide:
 *   whole "Mana Increase 15, Lower Mana Cost 20%, Myrmidex Slayer, Self Repair
 *   3, Kinetic Eater 8%, Strength Bonus 16": each piece two Kinetic Eater,
 *   four Strength Bonus, four Hit Point Increase and fifteen Lower Reagent
 *   Cost, and seven (physical six) of each resistance, eight more (physical
 *   nine) while whole, "15%" a piece as the note has it.
 */
function EODON_SETS(): ItemSet[] {
  const pieces = (
    list: readonly (readonly [key: string, graphic: number])[],
    cliloc: number,
    properties: Readonly<Record<string, number>>,
    baseResists: Record<ResistKind, number>,
  ): SetPiece[] =>
    list.map(([key, graphic]) => ({
      key,
      sort: 'armour',
      graphic,
      cliloc,
      properties,
      baseResists,
      selfRepair: 3,
    }));
  return [
    {
      key: 'aloron',
      name: "Aloron's",
      properties: { manaBonus: 15, lowerManaCost: 20 },
      resists: R(8, 8, 9, 8, 8),
      perPiece: true,
      needed: 4,
      slayer: 'dinosaur',
      slayerCliloc: 1156345, // Dinosaur Slayer
      since: 'tol',
      pieces: pieces(
        [
          ['alorons helm', 0x7828],
          ['alorons gorget', 0x7829],
          ['alorons tunic', 0x7822],
          ['alorons bustier', 0x7823],
          ['alorons legs', 0x7824],
          ['alorons shorts', 0x7825],
          ['alorons long skirt', 0x7826],
          ['alorons skirt', 0x7827],
        ],
        1156243, // Aloron's Armor
        { eaterCold: 2, dexBonus: 3, stamBonus: 4, regenStam: 3 },
        R(7, 7, 6, 7, 7),
      ),
    },
    {
      key: 'darden',
      name: "Darden's",
      properties: { manaBonus: 15, lowerManaCost: 20 },
      resists: R(9, 8, 8, 8, 8),
      perPiece: true,
      needed: 4,
      slayer: 'myrmidex',
      slayerCliloc: 1156346, // Myrmidex Slayer
      since: 'tol',
      pieces: pieces(
        [
          ['dardens helm', 0x782d],
          ['dardens sleeves', 0x782e],
          ['dardens tunic', 0x782a],
          ['dardens bustier', 0x782b],
          ['dardens legs', 0x782c],
        ],
        1156242, // Darden's Armor
        { eaterKinetic: 2, strBonus: 4, hitsBonus: 4, lowerReagentCost: 15 },
        R(6, 7, 7, 7, 7),
      ),
    },
  ];
}

/**
 * The sets that are Clean Up Britannia's rewards, from High Seas (Publish 72,
 * 21 September 2011; game/features/cleanup-britannia/index.ts gives them):
 *
 * - The replicas of Spring Cleaning 2008's three: the Knight's (plate), the
 *   Scout's (studded) and the Sorcerer's (leather). "They cost less points,
 *   have only 100 durability and cannot be enhanced with Powder of
 *   Fortification." Each has more pieces than are worn at once (four helms,
 *   a man's and a woman's chest), and six worn make it whole.
 * - The new sets, made to be imbued (no properties of their own): the
 *   Fisherman's ("Boosts the effectiveness of Fish Bait used by the
 *   wearer": ten in a hundred a piece, fifty the whole), the Berserker's or
 *   Bestial ("The wearer gains a Berserk combat effect at low health",
 *   game/features/cleanup-britannia/index.ts), and the Virtuoso's ("Improves a Bard's Mastery
 *   Bonus"); each of eight pieces, four for humans and elves and four for
 *   gargoyles, four of them worn making it whole.
 * - Publish 83's (12 September 2013) Lune Rouge and Soleil Rouge, a ring and
 *   a bracelet as are Publish 72's Etoile Bleue and Novo Bleue.
 */
function CLEANUP_SETS(): ItemSet[] {
  const replica = (
    key: string,
    name: string,
    hue: number,
    own: Readonly<Record<string, number>>,
    whole: Readonly<Record<string, number>>,
    pieces: readonly (readonly [key: string, graphic: number, cliloc: number, weight: number])[],
  ): ItemSet => ({
    key,
    name,
    hue,
    properties: whole,
    resists: all(28),
    needed: 6,
    since: 'hs',
    pieces: pieces.map(([piece, graphic, cliloc, weight]) => ({
      key: piece,
      sort: graphic === 0x1718 ? 'clothing' : 'armour',
      graphic,
      cliloc,
      hue,
      properties: own,
      baseResists: all(7),
      durability: 100,
      weight,
      noFortify: true,
    })),
  });
  const imbuable = (
    key: string,
    name: string,
    hue: number,
    pieces: readonly (readonly [
      key: string,
      graphic: number,
      cliloc: number,
      resists: Record<ResistKind, number>,
      weight: number,
    ])[],
    more: Partial<ItemSet> = {},
    piece: Partial<SetPiece> = {},
  ): ItemSet => ({
    key,
    name,
    hue,
    needed: 4,
    since: 'hs',
    ...more,
    pieces: pieces.map(([one, graphic, cliloc, resists, weight]) => ({
      key: one,
      sort: graphic === 0x1716 || graphic === 0x171c ? 'clothing' : 'armour',
      graphic,
      cliloc,
      hue,
      baseResists: resists,
      durability: 125,
      weight,
      ...piece,
    })),
  });
  return [
    replica(
      'knights',
      "Knight's",
      1150,
      { hitsBonus: 1 },
      { hitsBonus: 6, regenHits: 2, regenMana: 2, hitChance: 10, defendChance: 10 },
      [
        ['knights bascinet', 0x140c, 1080159, 5],
        ['knights close helm', 0x1408, 1080156, 5],
        ['knights norse helm', 0x140e, 1080157, 5],
        ['knights plate helm', 0x1412, 1080158, 5],
        ['knights plate chest', 0x1415, 1080164, 10], // Knight's Breastplate
        ['knights female plate chest', 0x1c04, 1080164, 4],
        ['knights plate arms', 0x1410, 1080162, 5],
        ['knights plate gloves', 0x1414, 1080161, 2],
        ['knights plate gorget', 0x1413, 1080160, 2],
        ['knights plate legs', 0x1411, 1080163, 7],
      ],
    ),
    {
      ...replica(
        'scout',
        "Scout's",
        1148,
        { dexBonus: 1, mageArmour: 1 },
        { dexBonus: 6, regenHits: 2, regenMana: 2, hitChance: 10, defendChance: 10 },
        [
          ['scout circlet', 0x2b6e, 1080472, 2],
          ['scout small plate jingasa', 0x2784, 1080473, 5],
          ['scout chest', 0x13db, 1080476, 8], // Scout's Studded Tunic
          ['scout female chest', 0x1c02, 1080479, 6],
          ['scout bustier', 0x1c0c, 1080480, 1],
          ['scout arms', 0x13dc, 1080475, 4],
          ['scout gloves', 0x13d5, 1080477, 1],
          ['scout gorget', 0x13d6, 1080474, 1],
          ['scout legs', 0x13da, 1080478, 3],
        ],
      ),
    },
    replica(
      'sorcerer',
      "Sorcerer's",
      1165,
      { intBonus: 1, lowerReagentCost: 10 },
      { intBonus: 6, regenMana: 2, defendChance: 10, lowerManaCost: 5, lowerReagentCost: 40 },
      [
        ['sorcerer hat', 0x1718, 1080465, 1],
        ['sorcerer chest', 0x13cc, 1080468, 6], // Sorcerer's Tunic
        ['sorcerer female chest', 0x1c06, 1080469, 6],
        ['sorcerer arms', 0x13cd, 1080467, 2],
        ['sorcerer gloves', 0x13c6, 1080470, 1],
        ['sorcerer gorget', 0x13c7, 1080466, 1],
        ['sorcerer legs', 0x13cb, 1080489, 3],
        ['sorcerer skirt', 0x1c08, 1080471, 1],
      ],
    ),
    imbuable(
      'fisherman',
      "Fisherman's",
      2578,
      [
        ['fishermans hat', 0x1716, 1151190, R(3, 8, 23, 8, 8), 1], // Fisherman's Tall Straw Hat
        ['fishermans trousers', 0x13da, 1151191, R(6, 20, 7, 7, 8), 3],
        ['fishermans vest', 0x13cc, 1151192, R(4, 19, 5, 5, 5), 6],
        ['fishermans eelskin gloves', 0x13c6, 1151189, R(4, 19, 5, 5, 5), 1],
        ['fishermans chestguard', 0x30a, 1151574, R(24, 10, 9, 10, 9), 5],
        ['fishermans kilt', 0x408, 1151575, R(7, 21, 8, 8, 8), 5],
        ['fishermans arms', 0x302, 1151576, R(7, 8, 21, 8, 8), 4],
        ['fishermans earrings', 0x4213, 1151577, R(3, 4, 4, 4, 17), 1],
      ],
      { baitBonus: 50 },
      { baitBonus: 10 },
    ),
    imbuable(
      'bestial',
      'Bestial',
      2010,
      [
        ['bestial helm', 0x1545, 1151197, R(8, 6, 22, 7, 7), 5],
        ['bestial gloves', 0x13c6, 1151198, R(4, 19, 5, 5, 5), 1],
        ['bestial legs', 0x13cb, 1151199, R(4, 19, 5, 5, 5), 4], // Bestial Leggings
        ['bestial gorget', 0x13c7, 1151200, R(6, 20, 7, 7, 8), 1],
        ['bestial arms', 0x302, 1151545, R(7, 8, 21, 8, 8), 4],
        ['bestial kilt', 0x408, 1151546, R(24, 10, 9, 10, 9), 5],
        ['bestial earrings', 0x4213, 1151543, R(3, 4, 4, 4, 17), 1],
        ['bestial necklace', 0x4210, 1151544, R(3, 4, 4, 4, 17), 1],
      ],
      { berserk: true },
    ),
    imbuable('virtuoso', "Virtuoso's", 1374, [
      ['virtuosos cap', 0x171c, 1151320, R(3, 8, 23, 8, 8), 5],
      ['virtuosos tunic', 0x13db, 1151321, R(6, 20, 7, 7, 8), 6],
      ['virtuosos kid gloves', 0x13c6, 1151322, R(4, 19, 5, 5, 5), 1],
      ['virtuosos collar', 0x13c7, 1151555, R(4, 19, 5, 5, 5), 1],
      ['virtuosos armbands', 0x308, 1151558, R(24, 10, 9, 10, 9), 5],
      ['virtuosos kilt', 0x408, 1151559, R(7, 8, 21, 8, 8), 5],
      ['virtuosos earpieces', 0x4213, 1151557, R(3, 4, 4, 4, 17), 1],
      ['virtuosos necklace', 0x4210, 1151556, R(3, 4, 4, 4, 17), 1],
    ]),
    {
      key: 'luck',
      name: 'Etoile and Novo Bleue',
      hue: 1165,
      properties: { luck: 100, regenHits: 2, regenMana: 2, castSpeed: 1, castRecovery: 4 },
      since: 'hs',
      pieces: [
        ['novo bleue', 0x1086, 1080239],
        ['etoile bleue', 0x108a, 1080238],
      ].map(([key, graphic, cliloc]) => ({
        key: key as string,
        sort: 'clothing' as const,
        graphic: graphic as number,
        cliloc: cliloc as number,
        hue: 1165,
        properties: { luck: 150, castSpeed: 1, castRecovery: 1 },
        weight: 1,
      })),
    },
    {
      key: 'luck rouge',
      name: 'Soleil and Lune Rouge',
      hue: 1166,
      properties: {
        luck: 100,
        hitChance: 10,
        damageIncrease: 20,
        swingSpeed: 10,
        regenHits: 2,
        regenStam: 3,
      },
      since: 'hs',
      pieces: [
        ['soleil rouge', 0x1086, 1154371],
        ['lune rouge', 0x108a, 1154372],
      ].map(([key, graphic, cliloc]) => ({
        key: key as string,
        sort: 'clothing' as const,
        graphic: graphic as number,
        cliloc: cliloc as number,
        hue: 1166,
        properties: { luck: 150, hitChance: 10, damageIncrease: 20 },
        weight: 1,
      })),
    },
  ];
}

/** Each set by its key, and the set each piece is of, by the piece's kind. */
export const ITEM_SET: ReadonlyMap<string, ItemSet> = new Map(ITEM_SETS.map((s) => [s.key, s]));
export const SET_OF_PIECE: ReadonlyMap<string, { set: ItemSet; piece: SetPiece }> = new Map(
  ITEM_SETS.flatMap((set) => set.pieces.map((piece) => [piece.key, { set, piece }] as const)),
);

/**
 * The properties a set says it gives, in the order its pieces' tooltips say
 * them, each with the client's words while the set is whole (a total) and
 * while it is not. Where the client of Mondain's Legacy has no such words
 * (they came later), the property's own words stand in.
 */
export const SET_LINES: readonly (readonly [key: string, whole: number, part: number])[] = [
  ['regenHits', 1080244, 1060444], // hit point regeneration ~1_val~ (total)
  ['regenStam', 1060443, 1060443], // stamina regeneration ~1_val~ (the Lune Rouge set's)
  ['regenMana', 1080245, 1080250], // mana regeneration ~1_val~ (total)
  ['defendChance', 1073493, 1060408], // defense chance increase ~1_val~% (total)
  ['hitChance', 1073490, 1060415], // hit chance increase ~1_val~% (total)
  ['strBonus', 1072514, 1060485], // strength bonus ~1_val~ (total)
  ['dexBonus', 1072503, 1080447], // dexterity bonus ~1_val~ (total)
  ['intBonus', 1072381, 1080439], // intelligence bonus ~1_val~ (total)
  ['hitsBonus', 1080360, 1080358], // hit point increase ~1_val~ (total)
  ['stamBonus', 1060484, 1060484], // stamina increase ~1_val~
  ['manaBonus', 1060439, 1060439], // mana increase ~1_val~
  ['damageIncrease', 1060401, 1060401], // damage increase ~1_val~%
  ['swingSpeed', 1074323, 1060486], // swing speed increase ~1_val~% (total)
  ['spellDamage', 1072380, 1060483], // spell damage increase ~1_val~% (total)
  ['castRecovery', 1080242, 1080248], // faster cast recovery ~1_val~ (total)
  ['castSpeed', 1080243, 1080247], // faster casting ~1_val~ (total)
  ['lowerManaCost', 1073488, 1060433], // lower mana cost ~1_val~% (total)
  ['lowerReagentCost', 1080441, 1080440], // lower reagent cost ~1_val~% (total)
  ['reflectPhysical', 1072513, 1060442], // reflect physical damage ~1_val~% (total)
  ['luck', 1073489, 1080246], // luck ~1_val~% (total)
];

/** A set's resistances, in its pieces' order: while not whole ("+~1_val~%"), and whole (the total). */
export const SET_RESIST_LINES: readonly (readonly [
  kind: ResistKind,
  part: number,
  whole: number,
])[] = [
  ['physical', 1072382, 1080361],
  ['fire', 1072383, 1080362],
  ['cold', 1072384, 1080363],
  ['poison', 1072385, 1080364],
  ['energy', 1072386, 1080365],
];

/**
 * A named creature's set pieces: so likely, one of these in its body. Coil,
 * Swoop, Miasma, Sir Patrick, Lady Sabrix, Lady Lissith and Virulent give
 * them, as the peerless do.
 */
export function setPieceDrop(
  chance: number,
  kinds: readonly string[],
): (self: unknown, killer: unknown, corpse: { add(kind: string): unknown } | undefined) => void {
  return (_self, _killer, corpse) => {
    if (corpse && Math.random() < chance)
      corpse.add(kinds[Math.floor(Math.random() * kinds.length)]!);
  };
}
