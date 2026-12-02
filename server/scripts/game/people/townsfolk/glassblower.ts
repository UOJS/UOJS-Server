import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';
import { ALCHEMIST_SHOP } from '../shopkeepers/alchemist.ts';
import { TER_MUR } from '../shopkeepers/_stygian-wares.ts';

/**
 * The alchemist: the glassblower, who sells and buys a glassblower's wares,
 * each ware by its graphic; and from Lord Blackthorn's Revenge's last days
 * (Publish 16) on the two books of glass, "Crafting Glass With
 * Glassblowing" and "Finding Glass-Quality Sand" (10,637 gold, bought back
 * at 5,000), and the blowpipe (21, bought back at 10). It keeps an
 * alchemist's shop besides: hair dye (37, bought back at 19) away from Ter
 * Mur, the skin tingeing tincture (1,255) from Stygian Abyss on, and it buys
 * every potion an alchemist makes.
 */
export default creature(
  'glassblower',
  townsperson('the alchemist', 0, {
    sells: [
      { item: 'refresh potion', price: 15, stock: 10, buys: 7 },
      { item: 'agility potion', price: 15, stock: 10, buys: 7 },
      { item: 'night sight potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser heal potion', price: 15, stock: 10, buys: 7 },
      { item: 'strength potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser poison potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser cure potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser explosion potion', price: 21, stock: 10, buys: 10 },
      { item: 0x0e9b, price: 8, stock: 10, buys: 4 }, // mortar pestle
      { item: 0x0f7a, price: 5, stock: 20, buys: 3 }, // black pearl
      { item: 0x0f7b, price: 5, stock: 20, buys: 3 }, // bloodmoss
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
      { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders silk
      { item: 0x0f8c, price: 3, stock: 20, buys: 2 }, // sulfurous ash
      { item: 0x0f0e, price: 5, stock: 100, buys: 3 }, // bottle
      { item: 0x1849, price: 2, stock: 100 }, // heating stand
      { item: 0x0eff, price: 37, stock: 10, buys: 19, notOn: TER_MUR }, // hair dye
      ware('skin tingeing tincture', 1255, undefined, undefined, 'sa'),
      ware('glassblowing book', 10637, 5000, 30, 'lbr'),
      ware('sand mining book', 10637, 5000, 30, 'lbr'),
      ware('blowpipe', 21, 10, 100, 'lbr'),
    ],
    alsoBuys: ALCHEMIST_SHOP.alsoBuys,
  }),
);
