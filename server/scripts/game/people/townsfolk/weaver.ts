import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The weaver: sells and buys a weaver's wares, each ware by its graphic;
 * from High Seas the leather braid (50) too, by name.
 */
export default creature(
  'weaver',
  townsperson('the weaver', 0, {
    outfit: {
      feet: 'sandals',
    },
    sells: [
      { item: 0x0fa9, price: 8, stock: 20, buys: 4 }, // dyes
      { item: 0x0fab, price: 8, stock: 20, buys: 4 }, // dye tub
      { item: 0x1761, price: 3, stock: 20, buys: 1 }, // uncut cloth
      { item: 0x1762, price: 3, stock: 20, buys: 1 }, // uncut cloth
      { item: 0x1763, price: 3, stock: 20, buys: 1 }, // uncut cloth
      { item: 0x1764, price: 3, stock: 20, buys: 1 }, // uncut cloth
      { item: 0x0f9b, price: 100, stock: 20, buys: 50 }, // bolt of cloth
      { item: 0x0f9c, price: 100, stock: 20, buys: 50 }, // bolt of cloth
      { item: 0x0f96, price: 100, stock: 20, buys: 50 }, // bolt of cloth
      { item: 0x0f97, price: 100, stock: 20, buys: 50 }, // bolt of cloth
      { item: 0x0e1d, price: 18, stock: 20, buys: 9 }, // dark yarn
      { item: 0x0e1e, price: 18, stock: 20, buys: 9 }, // light yarn
      { item: 0x0e1f, price: 18, stock: 20, buys: 9 }, // light yarn unraveled
      { item: 0x0f9f, price: 11, stock: 20, buys: 6 }, // scissors
      { item: 'leather braid', price: 50, stock: 500, since: 'hs' }, // High Seas' refinement braid
    ],
  }),
);
