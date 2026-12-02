/**
 * What a shopkeeper standing on Tokuno sells and buys besides its own wares,
 * from Samurai Empire on: the lists a weaponsmith, blacksmith, armourer,
 * bowyer, carpenter, cook, innkeeper and provisioner add to their own when on
 * that map. Each ware by its graphic: what one costs, then what the
 * shopkeeper pays for one.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the shopkeepers beside it add these.
 */

/** Tokuno's map. */
const TOKUNO = 4;

const tokuno = (item: number, price: number, buys?: number) =>
  ({
    item,
    price,
    ...(buys !== undefined ? { buys } : {}),
    since: 'se',
    map: TOKUNO,
  }) as const;

export const TOKUNO_WARES = {
  /** Tokuno's weapons. */
  weapons: [
    tokuno(0x27a2, 82, 41), // no dachi
    tokuno(0x27a3, 83, 41), // tessen
    tokuno(0x27a4, 38, 19), // wakizashi
    tokuno(0x27a6, 43, 21), // tetsubo
    tokuno(0x27a7, 108, 54), // lajatang
    tokuno(0x27a9, 66, 33), // daisho
    tokuno(0x27ab, 55, 22), // tekagi
    tokuno(0x27ac, 18, 9), // shuriken
    tokuno(0x27ad, 61, 30), // kama
    tokuno(0x27af, 56, 28), // sai
  ],
  /** Tokuno's plate and chain armour. */
  armour: [
    tokuno(0x2775, 76, 38), // plate hatsuburi
    tokuno(0x2777, 76, 38), // heavy plate jingasa
    tokuno(0x2778, 95, 47), // decorative plate kabuto
    tokuno(0x277d, 310, 155), // plate do
    tokuno(0x2780, 222, 111), // plate hiro sode
    tokuno(0x2788, 224, 112), // plate suneate
    tokuno(0x278d, 235, 117), // plate haidate
    tokuno(0x2774, 76, 38), // chain hatsuburi
  ],
  /** Tokuno's leather and studded armour. */
  leatherArmour: [
    tokuno(0x2776, 11, 5), // leather jingasa
    tokuno(0x27c6, 87, 42), // leather do
    tokuno(0x277e, 49, 23), // leather hiro sode
    tokuno(0x2786, 55, 26), // leather suneate
    tokuno(0x278a, 54, 28), // leather haidate
    tokuno(0x2791, 49, 25), // leather ninja pants
    tokuno(0x2793, 51, 26), // leather ninja jacket
    tokuno(0x279d, 61, 28), // studded mempo
    tokuno(0x27c7, 130, 66), // studded do
    tokuno(0x277f, 73, 32), // studded hiro sode
    tokuno(0x27d2, 78, 40), // studded suneate
    tokuno(0x278b, 76, 37), // studded haidate
  ],
  /** A bowyer's wares of Tokuno. */
  bowyer: [
    tokuno(0x27a5, 53, 26), // yumi
    tokuno(0x27aa, 20, 10), // fukiya
    tokuno(0x27ae, 35, 17), // nunchaku
    tokuno(0x2806, 3, 1), // fukiya darts
    tokuno(0x27a8, 21, 10), // bokuto
  ],
  /** A carpenter's wares of Tokuno. */
  carpenter: [
    tokuno(0x27a8, 21, 10), // bokuto
    tokuno(0x27a6, 43, 21), // tetsubo
    tokuno(0x27aa, 20, 10), // fukiya
    tokuno(0x2805, 21, 10), // bamboo flute
  ],
  /** A cook's wares of Tokuno. */
  cook: [
    tokuno(0x24e8, 2, 1), // wasabi
    tokuno(0x24e9, 2, 1), // wasabi
    tokuno(0x283e, 3, 1), // sushi rolls
    tokuno(0x2840, 3, 2), // sushi platter
    tokuno(0x284c, 3, 1), // green tea
    tokuno(0x284d, 3, 1), // miso soup
    tokuno(0x284e, 3, 1), // white miso soup
    tokuno(0x284f, 3, 1), // red miso soup
    tokuno(0x2850, 3, 1), // awase miso soup
    tokuno(0x2836, 6, 3), // bento box
    tokuno(0x2837, 6, 3), // bento box
  ],
  /** Tokuno's food. */
  food: [
    tokuno(0x24e8, 2, 1), // wasabi
    tokuno(0x24e9, 2, 1), // wasabi
    tokuno(0x2836, 6, 3), // bento box
    tokuno(0x2837, 6, 3), // bento box
    tokuno(0x284b, 1000, 1), // green tea basket
  ],
  /** Tokuno's hats. */
  hats: [
    tokuno(0x2798, 31, 15), // kasa
    tokuno(0x2776, 11, 5), // leather jingasa
    tokuno(0x278f, 33, 16), // cloth ninja hood
  ],
};
