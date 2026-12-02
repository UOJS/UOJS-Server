import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The stone crafter: sells and buys a stone crafter's wares, staves, a
 * carpenter's wares and wooden shields, each ware by its graphic; and from
 * Lord Blackthorn's Revenge's last days (Publish 16) on the two books of
 * stone, "Making Valuables With Stonecrafting" and "Mining For Quality
 * Stone" (10,625 gold, bought back at 5,000), and the mallet and chisel (3,
 * bought back at 1); from High Seas the carpenter's solvent flask (50).
 */
export default creature(
  'stone crafter',
  townsperson('the stone crafter', 0, {
    sells: [
      ware('masonry book', 10625, 5000, 10, 'lbr'),
      ware('stone mining book', 10625, 5000, 10, 'lbr'),
      ware('mallet and chisel', 3, 1, 50, 'lbr'),
      { item: 0x102e, price: 3, stock: 20 }, // nails
      { item: 0x105b, price: 2, stock: 20, buys: 1 }, // axle
      { item: 0x1bd7, price: 3, stock: 20, buys: 2 }, // board
      { item: 0x10e4, price: 10, stock: 20, buys: 6 }, // draw knife
      { item: 0x10e5, price: 10, stock: 20, buys: 6 }, // froe
      { item: 0x10e7, price: 10, stock: 20, buys: 6 }, // scorp
      { item: 0x10e6, price: 10, stock: 20, buys: 6 }, // inshave
      { item: 0x1028, price: 12, stock: 20, buys: 7 }, // dovetail saw
      { item: 0x1034, price: 15, stock: 20, buys: 9 }, // saw
      { item: 0x102a, price: 17, stock: 20, buys: 14 }, // hammer
      { item: 0x102c, price: 11, stock: 20, buys: 6 }, // moulding plane
      { item: 0x1032, price: 10, stock: 20, buys: 6 }, // smoothing plane
      { item: 0x1030, price: 11, stock: 20, buys: 6 }, // jointing plane
      { item: 0x0df1, price: 22, stock: 20, buys: 11 }, // black staff
      { item: 0x13f8, price: 16, stock: 20, buys: 8 }, // gnarled staff
      { item: 0x0e89, price: 19, stock: 20, buys: 9 }, // quarter staff
      { item: 0x0e81, price: 20, stock: 20, buys: 10 }, // shepherds crook
      { item: 0x0e9c, price: 21, stock: 20, buys: 10 }, // drums
      { item: 0x0e9d, price: 21, stock: 20, buys: 10 }, // tambourine
      { item: 0x0eb2, price: 21, stock: 20, buys: 10 }, // lap harp
      { item: 0x0eb3, price: 21, stock: 20, buys: 10 }, // lute
      { item: 0x1b7a, price: 30, stock: 20, buys: 15 }, // wooden shield
      ware('solvent flask', 50, undefined, 500, 'hs'), // High Seas' refinement solvent
    ],
    alsoBuysGraphics: [
      { graphic: 0x0e7d, price: 7 }, // wooden box
      { graphic: 0x13f8, price: 12 }, // gnarled staff
      { graphic: 0x0e89, price: 15 }, // quarter staff
      { graphic: 0x0e81, price: 12 }, // shepherds crook
      { graphic: 0x13b4, price: 13 }, // club
    ],
  }),
);
