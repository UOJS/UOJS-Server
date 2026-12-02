import { creature, type Creature } from '@uojs/server/scripting';
import { townsperson } from '../../people/_townsperson.ts';
import { bePerson, hue, LAYER, wear, WEAR } from '../../people/_people.ts';

/**
 * The people of the Collector's quest (game/features/collector/index.ts).
 * They stand at their places on Trammel, cannot be hurt, and
 * talk from their menu's "Talk"; all but Elwood only to one whose errand for
 * him has brought them there.
 *
 * - Elwood McCarrin the well-known collector, in Haven by its lake: a fancy
 *   shirt, long pants and shoes, a jester's hat and a full apron, a pony tail
 *   and a goatee.
 * - Alberta Giacco the respected painter, at the Colored Canvas in Vesper.
 * - Gabriel Piete the renowned minstrel, at Britain's Conservatory of Music.
 * - Tomas O'Neerlan the famed toymaker, in Trinsic.
 * - An impresario at each of the theaters of Britain, Nujel'm and Jhelom: a
 *   man of any name and skin, in a shirt and pants and shoes of random
 *   colours, with random hair and, half the time, a beard.
 */
const W = (what: keyof typeof WEAR, colour = 0): readonly [number, number, number] => [
  WEAR[what][0],
  WEAR[what][1],
  colour,
];

const elwood = creature(
  'elwood mccarrin',
  townsperson('the well-known collector', 0, {
    bodies: [0x190],
    hue: 0x83ed,
    givenNames: ['Elwood McCarrin'],
    wears: [
      W('fancyShirt'),
      W('longPants', 0x544),
      W('shoes', 0x454),
      W('jesterHat', 0x4d2),
      W('fullApron', 0x4d2),
      [0x203d, LAYER.hair, 0x47d],
      [0x2040, LAYER.facialHair, 0x47d],
    ],
    since: 'aos',
  }),
);

const alberta = creature(
  'alberta giacco',
  townsperson('the respected painter', 0, {
    bodies: [0x191],
    hue: 0x83f2,
    givenNames: ['Alberta Giacco'],
    wears: [
      W('fancyShirt'),
      W('skirt', 0x59b),
      W('boots'),
      W('featheredHat', 0x59b),
      W('fullApron', 0x59b),
      [0x203d, LAYER.hair, 0x457],
    ],
    since: 'aos',
  }),
);

const gabriel = creature(
  'gabriel piete',
  townsperson('the renowned minstrel', 0, {
    bodies: [0x190],
    hue: 0x83ef,
    givenNames: ['Gabriel Piete'],
    wears: [
      W('fancyShirt'),
      W('longPants', 0x5f7),
      W('shoes', 0x5f7),
      [0x2049, LAYER.hair, 0x460],
      [0x2041, LAYER.facialHair, 0x460],
    ],
    since: 'aos',
  }),
);

const tomas = creature(
  'tomas oneerlan',
  townsperson('the famed toymaker', 0, {
    bodies: [0x190],
    hue: 0x83f8,
    givenNames: ["Tomas O'Neerlan"],
    wears: [
      W('fancyShirt'),
      W('longPants', 0x546),
      W('boots', 0x452),
      W('fullApron', 0x455),
      [0x203b, LAYER.hair, 0x455],
    ],
    since: 'aos',
  }),
);

const impresario = creature(
  'impresario',
  townsperson('the impresario', 0, {
    bodies: [0x190],
    wears: [],
    since: 'aos',
    onSpawn(self: Creature) {
      bePerson(self, 'the impresario', { beard: 0.5 });
      wear(self, 'fancyShirt', hue.dyed());
      wear(self, 'longPants', hue.nondyed());
      wear(self, 'shoes', hue.neutral());
    },
  }),
);

export default [elwood, alberta, gabriel, tomas, impresario];
