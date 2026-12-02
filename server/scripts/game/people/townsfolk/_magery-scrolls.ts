/**
 * The scrolls of Magery's eight circles, by the names of their kinds, the
 * first circle first: what the holy mage and the variety dealer sell of them
 * and buy back, dearer by the circle.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the townsfolk beside it use these.
 */
export const MAGERY_CIRCLES: readonly (readonly string[])[] = [
  [
    'reactive armor',
    'clumsy',
    'create food',
    'feeblemind',
    'heal',
    'magic arrow',
    'night sight',
    'weaken',
  ],
  ['agility', 'cunning', 'cure', 'harm', 'magic trap', 'magic untrap', 'protection', 'strength'],
  [
    'bless',
    'fireball',
    'magic lock',
    'poison',
    'telekinesis',
    'teleport',
    'unlock',
    'wall of stone',
  ],
  [
    'arch cure',
    'arch protection',
    'curse',
    'fire field',
    'greater heal',
    'lightning',
    'mana drain',
    'recall',
  ],
  [
    'blade spirits',
    'dispel field',
    'incognito',
    'magic reflection',
    'mind blast',
    'paralyze',
    'poison field',
    'summon creature',
  ],
  [
    'dispel',
    'energy bolt',
    'explosion',
    'invisibility',
    'mark',
    'mass curse',
    'paralyze field',
    'reveal',
  ],
  [
    'chain lightning',
    'energy field',
    'flamestrike',
    'gate travel',
    'mana vampire',
    'mass dispel',
    'meteor swarm',
    'polymorph',
  ],
  [
    'earthquake',
    'energy vortex',
    'resurrection',
    'air elemental',
    'summon daemon',
    'earth elemental',
    'fire elemental',
    'water elemental',
  ],
];

/**
 * The scrolls of the first circles, up to `circles` of them, each sold at 12
 * gold and 10 more for each circle above the first, and bought back at `each`
 * times two more than its circle's number counted from nought.
 */
export const scrollWares = (circles: number, each: number) =>
  MAGERY_CIRCLES.slice(0, circles).flatMap((spells, circle) =>
    spells.map((spell) => ({
      item: `${spell} scroll`,
      price: 12 + circle * 10,
      buys: (circle + 2) * each,
    })),
  );

/** What is paid for a scroll of each circle from `from` on (counted from nought), bought though not sold: as above. */
export const scrollBuys = (from: number, each: number): Record<string, number> =>
  Object.fromEntries(
    MAGERY_CIRCLES.flatMap((spells, circle) =>
      circle < from ? [] : spells.map((spell) => [`${spell} scroll`, (circle + 2) * each] as const),
    ),
  );
