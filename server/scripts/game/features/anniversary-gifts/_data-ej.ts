/**
 * Endless Journey's 22nd, 23rd and 24th anniversary gifts, as data
 * (index.ts gives them, ej.ts and
 * features/anniversary-gifts/items-ej.ts are what they do):
 *
 * - The 22nd (Publish 106, 1 September to 18 November 2019): "a token" for
 *   "Copper Wings, a Copper Portrait Set, a Copper Sunflower, and a Copper
 *   Ship Relief"; "Rarely, an \"Antique\" version with a special hue and item
 *   property can be received": one time in ten, of hue 2951 and "Antique"
 *   (1076187). Each is named for something of Britannia's past (1159150 to
 *   1159153), the names below.
 * - The 23rd (Publish 109, 1 September to 1 October 2020): the Silver Plated
 *   Lamppost ("Delivered as one of 4 types. It can be turned on and off"),
 *   Bubbling Cauldron (a house add-on deed, of a colour at random) and Tome
 *   ("Can be turned in 4 directions", "named \"Tale of…\" with a random
 *   nobility title and city name", of a colour at random).
 * - The 24th (Publish 111, from its worldwide day, 22 September, to 15
 *   October 2021): the Opal Encrusted Mobius, Opal Standing Harp and
 *   Ornamental Opal, each "Hand set by Jewelers at" one of eight (1159743).
 *
 * Each comes as its year's gift bag with its token and a card of the year's
 * line ("In Commemoration Of Twenty-two Amazing Years!", 1159155, 1159510,
 * 1159737); a token's gift comes in a bag of its colour.
 *
 * The notes' "rare" hues of the cauldron (7) and the tome (6) and the opals'
 * "common and rare varieties" are named by no source: the colours are any at
 * random, as the reference server has them, and the opals have no rare kind.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** A token's gift: its key, its words, and what it makes. */
export interface EjChoice {
  readonly key: string;
  readonly cliloc: number;
  /** The kinds made, into the gift's bag. */
  readonly kinds: readonly string[];
  /** The look of each piece made, where it is not its kind's own: the 22nd's second copper portrait. */
  readonly looks?: readonly (number | undefined)[];
}

export interface EjAnniversary {
  readonly year: 22 | 23 | 24;
  readonly token: string;
  readonly tokenCliloc: number;
  readonly tokenHue: number;
  /** The colour of the bag a chosen gift comes in. */
  readonly bagHue: number;
  readonly choices: readonly EjChoice[];
  /** The year's card line. */
  readonly cardLine: number;
}

export const EJ_ANNIVERSARIES: readonly EjAnniversary[] = [
  {
    year: 22,
    token: 'twenty-second anniversary gift token',
    tokenCliloc: 1159145,
    tokenHue: 1286,
    bagHue: 1286,
    cardLine: 1159155,
    choices: [
      { key: 'copper wings', cliloc: 1159146, kinds: ['copper wings'] },
      // Two portraits, each its own: the second of the other look.
      {
        key: 'copper portraits',
        cliloc: 1159147,
        kinds: ['copper portrait', 'copper portrait'],
        looks: [undefined, 0xa3e3],
      },
      { key: 'copper ship relief', cliloc: 1159148, kinds: ['copper ship relief deed'] },
      { key: 'copper sunflower', cliloc: 1159149, kinds: ['copper sunflower'] },
    ],
  },
  {
    year: 23,
    token: 'twenty-third anniversary gift token',
    tokenCliloc: 1159506,
    tokenHue: 2725,
    bagHue: 2751,
    cardLine: 1159510,
    choices: [
      { key: 'silver plated lamppost', cliloc: 1159507, kinds: ['silver plated lamppost'] },
      {
        key: 'silver plated bubbling cauldron',
        cliloc: 1159508,
        kinds: ['silver plated bubbling cauldron deed'],
      },
      { key: 'silver plated tome', cliloc: 1159509, kinds: ['silver plated tome'] },
    ],
  },
  {
    year: 24,
    token: 'twenty-fourth anniversary gift token',
    tokenCliloc: 1159739,
    tokenHue: 2758,
    bagHue: 2758,
    cardLine: 1159737,
    choices: [
      { key: 'opal encrusted mobius', cliloc: 1159740, kinds: ['opal encrusted mobius'] },
      { key: 'opal standing harp', cliloc: 1159741, kinds: ['opal standing harp'] },
      { key: 'ornamental opal', cliloc: 1159742, kinds: ['ornamental opal'] },
    ],
  },
];

/** The 22nd's antique: its chance, its colour and its line. */
export const ANTIQUE = { chance: 0.1, hue: 2951, cliloc: 1076187 } as const;

/** What each of the 22nd's copper gifts is named for, by kind, and the line it is said with. */
export const COPPER_NAMES: Readonly<Record<string, { line: number; names: readonly string[] }>> = {
  // Symbolizing Glory During the ~1_NAME~
  'copper wings': {
    line: 1159153,
    names: [
      "Hook's Pirate War",
      'Endless Struggle Between Platinum And Crimson',
      'Ophidian War',
      'Battle Of The Bloody Plains',
      'Expedition Against Khal Ankur',
      'Evacuation Of Haven',
      'Defeat Of Virtuebane',
      'Siege Of Ver Lor Reg',
      'Assault On The Temple Of The Abyss',
      'Fall Of Trinsic',
      'Despise Onslaught',
    ],
  },
  // Relief of ~1_NAME~
  'copper portrait': {
    line: 1159151,
    names: [
      'Long Tooth Riccia',
      'Long Leg Topaz',
      'Glass Tongue Takako',
      'Iron Fist Riccia',
      'Fat Eye Takako',
      'Bloody Back Greg',
      'Cursed Powder Mercury',
      'Lone Tongue Erebus',
      'Mad Powder Sarah',
      'Long Beard Jim',
      'Lazy Eye Thrixx',
      'Cursed Patch Artemis',
      'Mad Back Aeon',
      'Glass Tooth Asiantam',
      'Iron Mouth Artemis',
      'Stink Back Elizabella',
      'Lost Blade Mercury',
      'Lazy Mouth Malachi',
      'Glass Back Nekomata',
      'Tooth Silver Fox',
    ],
  },
  // Depicting the Maiden Voyage of ~1_NAME~
  'copper ship relief deed': {
    line: 1159152,
    names: [
      'The HMS Cape',
      'The Mustang',
      "The Dragon's Breath",
      'The Crown Jewel',
      'The Empire',
      'The Scaly Eel',
      'The Spartan',
      'The Beast',
      'The Ararat',
      'The Arabella',
      'The Lusty Wench',
      'The Golden Ankh',
      "The Poseidon's Fury",
      'The Silver Hart',
    ],
  },
  // Cast from Flowers Grown in The Warm Sun of ~1_NAME~
  'copper sunflower': {
    line: 1159150,
    names: [
      'Trinsic',
      'Jhelom',
      'Vesper',
      'Ocllo',
      'Yew',
      'Britain',
      'Minoc',
      'Moonglow',
      'Skara Brae',
      'Delucia',
    ],
  },
};

/** The copper ship relief's two pieces, facing south and east, from where its deed is aimed. */
export const RELIEF_FACINGS = {
  south: [
    { graphic: 41954, dx: -1, dy: 0 },
    { graphic: 41953, dx: 1, dy: 0 },
  ],
  east: [
    { graphic: 41957, dx: 0, dy: 1 },
    { graphic: 41958, dx: 0, dy: -1 },
  ],
} as const;

/** The bubbling cauldron: its pot, and its brew of the deed's colour, both on one tile. */
export const CAULDRON = { pot: 0xa5b4, brew: 0xa5b5 } as const;
/** The colours a cauldron's brew and a tome may be: any of these at random. */
export const CAULDRON_HUES = [18, 224] as const;
export const TOME_HUES = [8, 254] as const;

/** The lamppost: unlit, and its four lit looks, one of which each is delivered as. */
export const LAMPPOST = { unlit: 0xa5ba, lit: [0xa5bb, 0xa5c0, 0xa5c5, 0xa5ca] } as const;

/** The tome's four ways, and what it is named: "The Tale of the ~1_VAL~" (1159515), a title of a city. */
export const TOME_LOOKS = [0xa5ce, 0xa5cf, 0xa5d0, 0xa5d1] as const;
export const TOME_TITLES = [
  'Knight',
  'Marquis',
  'Earl',
  'Baroness',
  'Viscount',
  'Marquise',
  'Viscountess',
  'Citizen',
  'Baron',
  'Baronetess',
  'Countess',
] as const;
export const TOME_CITIES = [
  'Trinsic',
  'Jhelom',
  'Vesper',
  'Ocllo',
  'Yew',
  'Britain',
  'Minoc',
  'Moonglow',
  'Skara Brae',
  'Delucia',
  'New Magincia',
] as const;

/** The jewellers whose hand set the 24th's opals (1159743: "Hand set by Jewelers at ~1_JEWELER~"). */
export const JEWELERS = [
  1159745, 1159746, 1159747, 1159748, 1159749, 1159750, 1159751, 1159752,
] as const;
/** The harp's notes, one at random each time it is played. */
export const HARP_SOUNDS = [913, 914, 915] as const;

/** What turns between its looks (Rotate, 1151586), by kind: each look in turn. */
export const TURNS: Readonly<Record<string, readonly (readonly number[])[]>> = {
  'copper wings': [[0xa3de, 0xa3df]],
  'copper portrait': [
    [0xa3e0, 0xa3e4],
    [0xa3e3, 0xa3e7],
  ],
  'copper sunflower': [[0xa35d, 0xa35e]],
  'silver plated tome': [TOME_LOOKS],
  'opal encrusted mobius': [[0xa773, 0xa774]],
  'opal standing harp': [[0xa775, 0xa776]],
  'ornamental opal': [[0xa777, 0xa778]],
};
/** The next look of a thing that turns, if it is one. */
export function turnedLook(kind: string | undefined, graphic: number): number | undefined {
  for (const looks of TURNS[kind ?? ''] ?? []) {
    const at = looks.indexOf(graphic);
    if (at >= 0) return looks[(at + 1) % looks.length];
  }
  return undefined;
}
