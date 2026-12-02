import { creature, type Creature } from '@uojs/server/scripting';
import { bePerson, LAYER } from '../../people/_people.ts';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * The people of Fortune's Fire Casino on Trammel's Fire Island, from High Seas
 * (Publish 78, 31 August 2012; the Dice Rider dealer from Publish 79, 27
 * November 2012). They cannot be hurt and never fight; what they do when
 * double-clicked, and the drinks girls' calls, are the fire-casino system's
 * (game/features/fire-casino/index.ts), which places them.
 *
 * - The casino cashiers, who sell chips and buy them back: a fancy shirt of
 *   hue 2498, shoes of 2413 and elven pants of 1910. They stand still.
 * - The dealers of Chuckles' Luck, Hi-Middle-Lo and Dice Rider, men or women
 *   by chance: a fancy shirt and shoes of hue 1169 and elven pants of 1910.
 *   They stand still.
 * - The drinks girls, who go about with mugs of Fortune's Fire Grog: a
 *   studded bustier of hue 1927, a leather skirt of 1930, sandals of 1927,
 *   and a gold bracelet, ring, necklace and earrings of 1931.
 */

const FANCY_SHIRT = 0x1efd,
  SHOES = 0x170f,
  ELVEN_PANTS = 0x2fc3,
  BUSTIER = 0x1c0c,
  LEATHER_SKIRT = 0x1c08,
  SANDALS = 0x170d,
  BRACELET = 0x1086,
  RING = 0x108a,
  NECKLACE = 0x1085,
  EARRINGS = 0x1087;

const cashier = creature(
  'casino cashier',
  townsperson('the casino cashier', 0, {
    since: 'hs',
    wears: [
      [FANCY_SHIRT, LAYER.shirt, 2498],
      [SHOES, LAYER.shoes, 2413],
      [ELVEN_PANTS, LAYER.pants, 1910],
    ],
    onSpawn(self: Creature) {
      bePerson(self, 'the casino cashier', { beard: 0.3 });
    },
  }),
);

const dealer = (kind: string, title: string) =>
  creature(
    kind,
    townsperson(title, 0, {
      since: 'hs',
      wears: [
        [FANCY_SHIRT, LAYER.shirt, 1169],
        [SHOES, LAYER.shoes, 1169],
        [ELVEN_PANTS, LAYER.pants, 1910],
      ],
      onSpawn(self: Creature) {
        bePerson(self, title, { beard: 0.3 });
      },
    }),
  );

const drinksGirl = creature(
  'casino waitress',
  townsperson('the drinks girl', 0, {
    since: 'hs',
    bodies: [401],
    wears: [
      [BUSTIER, LAYER.innerTorso, 1927],
      [LEATHER_SKIRT, LAYER.pants, 1930],
      [SANDALS, LAYER.shoes, 1927],
      [BRACELET, 14, 1931],
      [RING, 8, 1931],
      [NECKLACE, LAYER.neck, 1931],
      [EARRINGS, 18, 1931],
    ],
    onSpawn(self: Creature) {
      bePerson(self, 'the drinks girl');
    },
  }),
);

export default [
  cashier,
  dealer('chuckles luck dealer', "the Chuckles' Luck dealer"),
  dealer('hi middle low dealer', 'the Hi-Middle-Lo dealer'),
  dealer('dice rider dealer', 'the Dice Rider dealer'),
  drinksGirl,
];
