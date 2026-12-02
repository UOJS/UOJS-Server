import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The leather worker: sells and buys leather and studded armour and a
 * leather worker's wares, each ware by its graphic.
 */
export default creature(
  'leather worker',
  townsperson('the leather worker', 0, {
    sells: [
      { item: 0x13cd, price: 80, stock: 20, buys: 40 }, // leather arms
      { item: 0x13cc, price: 101, stock: 20, buys: 52 }, // leather chest
      { item: 0x13c6, price: 60, stock: 20, buys: 30 }, // leather gloves
      { item: 0x13c7, price: 74, stock: 20, buys: 37 }, // leather gorget
      { item: 0x13cb, price: 80, stock: 20, buys: 40 }, // leather legs
      { item: 0x1db9, price: 10, stock: 20, buys: 5 }, // leather cap
      { item: 0x1c06, price: 116, stock: 20, buys: 18 }, // female leather chest
      { item: 0x1c0a, price: 97, stock: 20, buys: 11 }, // leather bustier arms
      { item: 0x1c00, price: 86, stock: 20, buys: 14 }, // leather shorts
      { item: 0x1c08, price: 87, stock: 20, buys: 11 }, // leather skirt
      { item: 0x13dc, price: 87, stock: 20, buys: 43 }, // studded arms
      { item: 0x13db, price: 128, stock: 20, buys: 64 }, // studded chest
      { item: 0x13d5, price: 79, stock: 20, buys: 39 }, // studded gloves
      { item: 0x13d6, price: 73, stock: 20, buys: 36 }, // studded gorget
      { item: 0x13da, price: 103, stock: 20, buys: 51 }, // studded legs
      { item: 0x1c02, price: 142, stock: 20, buys: 71 }, // female studded chest
      { item: 0x1c0c, price: 120, stock: 20, buys: 60 }, // studded bustier arms
      { item: 0x1078, price: 4, stock: 999, buys: 2 }, // hides
      { item: 0x1711, price: 56, stock: 10, buys: 28 }, // thigh boots
    ],
    alsoBuysGraphics: [
      { graphic: 0x1c02, price: 25 }, // female studded chest
      { graphic: 0x1c0c, price: 27 }, // studded bustier arms
    ],
  }),
);
