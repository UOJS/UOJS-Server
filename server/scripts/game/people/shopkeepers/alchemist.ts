import { creature, type CreatureScript } from '@uojs/server/scripting';
import { between, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells potions, the mortar and pestle and empty bottles to make more, hair dye, from
 * Stygian Abyss the skin tingeing tincture, and the reagents they are made from; buys
 * every potion an alchemist makes.
 *
 * Prices are an alchemist's usual ones. The third number is what the alchemist
 * pays for one, where it buys them; the fourth how many it stocks.
 *
 * Ter Mur's two alchemists, Thepem and Zosilem, keep the same shop
 * (people/royal-city).
 */
export const ALCHEMIST_SHOP = {
  sells: [
    ware('refresh potion', 15, 7, 10),
    ware('agility potion', 15, 7, 10),
    ware('night sight potion', 15, 7, 10),
    ware('lesser heal potion', 15, 7, 10),
    ware('strength potion', 15, 7, 10),
    ware('lesser poison potion', 15, 7, 10),
    ware('lesser cure potion', 15, 7, 10),
    ware('lesser explosion potion', 21, 10, 10),
    ware('mortar and pestle', 8, 4, 10),
    ware('black pearl', 5, 3),
    ware('bloodmoss', 5, 3),
    ware('garlic', 3, 2),
    ware('ginseng', 3, 2),
    ware('mandrake root', 3, 2),
    ware('nightshade', 3, 2),
    ware("spiders' silk", 3, 2),
    ware('sulfurous ash', 3, 2),
    ware('empty bottle', 5, 3, 100),
    ware('heating stand', 2, undefined, 100),
    { item: 0x0eff, price: 37, stock: 10, buys: 19 }, // hair dye
    // From Stygian Abyss.
    ware('skin tingeing tincture', 1255, undefined, undefined, 'sa'),
  ],
  alsoBuys: {
    'cure potion': 11,
    'greater cure potion': 15,
    'heal potion': 11,
    'greater heal potion': 15,
    'poison potion': 9,
    'greater poison potion': 13,
    'deadly poison potion': 21,
    'explosion potion': 15,
    'greater explosion potion': 25,
  },
} satisfies Partial<CreatureScript>;

export default creature(
  'alchemist',
  townsperson('the alchemist', 0, {
    ...ALCHEMIST_SHOP,
    outfit: {
      feet: ['shoes', 'sandals'],
      // A robe of one of the pinks.
      then: (self) => {
        wear(self, 'robe', between(1201, 1254));
      },
    },
  }),
);
