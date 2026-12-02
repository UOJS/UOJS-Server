import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The thief: sells and buys a thief's wares, each ware by its graphic.
 */
export default creature(
  'thief',
  townsperson('the thief', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'shirt', hue.neutral());
        wear(self, 'longPants', hue.neutral());
        wear(self, 'thighBoots', hue.neutral());
        wear(self, 'dagger');
      },
    },
    sells: [
      { item: 0x09b2, price: 15, stock: 20, buys: 7 }, // backpack
      { item: 0x0e79, price: 6, stock: 20, buys: 3 }, // pouch
      { item: 0x0f6b, price: 8, stock: 20, buys: 3 }, // torch
      { item: 0x0a25, price: 2, stock: 20, buys: 1 }, // lantern
      { item: 0x14fc, price: 12, stock: 20, buys: 6 }, // lockpick
      { item: 0x09aa, price: 14, stock: 20, buys: 7 }, // wooden box
      { item: 0x100e, price: 2, stock: 20 }, // key
      { item: 0x0eff, price: 37, stock: 20, buys: 19 }, // hair dye
    ],
  }),
);
