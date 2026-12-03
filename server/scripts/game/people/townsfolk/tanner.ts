import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';
import { STYGIAN_WARES, offTerMur } from '../shopkeepers/_stygian-wares.ts';

/**
 * The tanner: sells and buys a tanner's wares, each ware by its graphic, and
 * the taxidermy kit (game/items/taxidermy.ts), on Ter Mur as well. On
 * Ter Mur, from Stygian Abyss on, bags, leather and the gargoyles' leather
 * armour in their place.
 */
export default creature(
  'tanner',
  townsperson('the tanner', 0, {
    skills: { Tailoring: 52 },
    sells: [
      ...offTerMur([
        { item: 0x13c7, price: 31, stock: 20, buys: 15 }, // leather gorget
        { item: 0x1db9, price: 10, stock: 20, buys: 5 }, // leather cap
        { item: 0x13cd, price: 37, stock: 20, buys: 18 }, // leather sleeves
        { item: 0x13cc, price: 47, stock: 20, buys: 23 }, // leather tunic
        { item: 0x13cb, price: 36, stock: 20, buys: 18 }, // leather leggings
        { item: 0x13c6, price: 31, stock: 20, buys: 15 }, // leather gloves
        { item: 0x13d6, price: 50, stock: 20, buys: 22 }, // studded gorget
        { item: 0x13dc, price: 57, stock: 20, buys: 43 }, // studded sleeves
        { item: 0x13db, price: 75, stock: 20, buys: 37 }, // studded tunic
        { item: 0x13da, price: 67, stock: 20, buys: 33 }, // studded leggings
        { item: 0x13d5, price: 45, stock: 20, buys: 39 }, // studded gloves
        { item: 0x1c02, price: 62, stock: 20, buys: 31 }, // female studded chest
        { item: 0x1c04, price: 207, stock: 20, buys: 103 }, // female plate chest
        { item: 0x1c06, price: 36, stock: 20, buys: 18 }, // female leather chest
        { item: 0x1c00, price: 28, stock: 20, buys: 14 }, // leather shorts
        { item: 0x1c08, price: 25, stock: 20, buys: 12 }, // leather skirt
        { item: 0x1c0a, price: 25, stock: 20, buys: 12 }, // leather bustier
        { item: 0x1c0b, price: 30, stock: 20 }, // leather bustier (the other way)
        { item: 0x1c0c, price: 50, stock: 20, buys: 23 }, // studded bustier
        { item: 0x1c0d, price: 47, stock: 20 }, // studded bustier (the other way)
        { item: 0x0e76, price: 6, stock: 20, buys: 3 }, // bag
        { item: 0x0e79, price: 6, stock: 20, buys: 3 }, // pouch
        { item: 0x09b2, price: 15, stock: 20, buys: 7 }, // backpack
        { item: 0x1081, price: 6, stock: 20, buys: 5 }, // leather
        { item: 0x0ec4, price: 15, stock: 20, buys: 7 }, // skinning knife
        { item: 'taxidermy kit', price: 100000, stock: 20 }, // a taxidermy kit (game/items/)
      ]),
      ...STYGIAN_WARES.tanner,
    ],
  }),
);
