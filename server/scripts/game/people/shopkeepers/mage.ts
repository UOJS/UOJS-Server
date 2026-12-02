import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells spellbooks, runes, reagents, a scribe's pen, a magical wizard's hat,
 * the lesser potions, and scrolls of the first three circles, dearer by the
 * circle, and buys the scrolls of every circle; from Age of Shadows on, a
 * necromancer's book and reagents as well; from Samurai Empire on it buys a
 * necromancer's scrolls.
 *
 * The game's list and prices. The third number is what the mage pays for
 * one, where it buys them; the fourth how many it stocks.
 */
const SCROLLS: readonly (readonly [circle: number, spells: readonly string[]])[] = [
  [
    0,
    [
      'clumsy',
      'create food',
      'feeblemind',
      'heal',
      'magic arrow',
      'night sight',
      'reactive armor',
      'weaken',
    ],
  ],
  [
    1,
    ['agility', 'cunning', 'cure', 'harm', 'magic trap', 'magic untrap', 'protection', 'strength'],
  ],
  [
    2,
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
  ],
];

/** The circles from the fourth to the eighth, counted from nought as above. */
const HIGHER_SCROLLS: readonly (readonly [circle: number, spells: readonly string[]])[] = [
  [
    3,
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
  ],
  [
    4,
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
  ],
  [
    5,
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
  ],
  [
    6,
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
  ],
  [
    7,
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
  ],
];

export default creature(
  'mage',
  townsperson('the mage', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
      then: (self) => {
        wear(self, 'robe', hue.blue());
      },
    },
    sells: [
      // The game's list asks 18 for a spellbook and offers 25 for one, more than it asks: half is paid.
      ware('spellbook', 18, 9, 10),
      ware('blank scroll', 5),
      ware('recall rune', 15, 13, 10),
      ware('black pearl', 5, 3),
      ware('bloodmoss', 5, 4),
      ware('garlic', 3, 2),
      ware('ginseng', 3, 2),
      ware('mandrake root', 3, 2),
      ware('nightshade', 3, 2),
      ware("spiders' silk", 3, 2),
      ware('sulfurous ash', 3, 2),
      ware("scribe's pen", 8, undefined, 10),
      ware('magic wizards hat', 11, undefined, 10),
      ware('refresh potion', 15, undefined, 10),
      ware('agility potion', 15, undefined, 10),
      ware('night sight potion', 15, undefined, 10),
      ware('lesser heal potion', 15, undefined, 10),
      ware('strength potion', 15, undefined, 10),
      ware('lesser poison potion', 15, undefined, 10),
      ware('lesser cure potion', 15, undefined, 10),
      ware('lesser explosion potion', 21, undefined, 10),
      ...SCROLLS.flatMap(([circle, spells]) =>
        spells.map((spell) => ware(`${spell} scroll`, 12 + circle * 10, (circle + 2) * 2)),
      ),
      // From Age of Shadows on, a necromancer's book and reagents too.
      ware('necromancer spellbook', 115, undefined, 10, 'aos'),
      ware('bat wing', 3, 1, 999, 'aos'),
      ware('daemon blood', 6, 3, 999, 'aos'),
      ware('pig iron', 5, 2, 999, 'aos'),
      ware('nox crystal', 6, 3, 999, 'aos'),
      ware('grave dust', 3, 1, 999, 'aos'),
    ],
    // The scrolls of the higher circles it does not sell it buys, dearer by the circle as the rest.
    alsoBuys: Object.fromEntries(
      HIGHER_SCROLLS.flatMap(([circle, spells]) =>
        spells.map((spell) => [`${spell} scroll`, (circle + 2) * 2] as const),
      ),
    ),
    // From Samurai Empire on a mage buys a necromancer's scrolls, Exorcism's among them, by their graphics.
    alsoBuysGraphics: (
      [
        [0x2270, 3], // exorcism
        [0x2260, 8], // animate dead
        [0x2261, 8], // blood oath
        [0x2262, 8], // corpse skin
        [0x2263, 8], // curse weapon
        [0x2264, 8], // evil omen
        [0x2268, 8], // pain spike
        [0x226b, 8], // summon familiar
        [0x2265, 8], // horrific beast
        [0x2267, 10], // mind rot
        [0x2269, 10], // poison strike
        [0x226f, 15], // wraith form
        [0x2266, 16], // lich form
        [0x226a, 16], // strangle
        [0x226e, 16], // wither
        [0x226c, 20], // vampiric embrace
        [0x226d, 20], // vengeful spirit
      ] as const
    ).map(([graphic, price]) => ({ graphic, price, since: 'se' as const })),
  }),
);
