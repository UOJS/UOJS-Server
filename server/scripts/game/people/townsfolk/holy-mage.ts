import { creature } from '@uojs/server/scripting';
import { HAIR, LAYER, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';
import { scrollBuys, scrollWares } from './_magery-scrolls.ts';

/**
 * The Holy Mage: sells and buys a holy mage's wares, each ware by its
 * graphic, the magical wizard's hat (11) and the scrolls of the first circle
 * (12) by name; buys back the scrolls of every circle, four gold for the
 * first and two more for each circle above.
 */
export default creature(
  'holy mage',
  townsperson('the Holy Mage', 0, {
    outfit: {
      only: true,
      then: (self) => {
        for (const { thing, layer } of self.worn())
          if (layer === LAYER.hair || layer === LAYER.facialHair) thing.remove();
        self.dress(self.female && Math.random() < 0.5 ? HAIR.ponytail : HAIR.long, LAYER.hair, {
          hue: 0x47e,
        });
        wear(self, 'robe', 0x47e);
        wear(self, 'thighBoots', 0x47e);
        wear(self, 'blackStaff', 0x47e);
        wear(self, self.female ? 'leatherGloves' : 'plateGloves', 0x47e);
        wear(self, self.female ? 'goldNecklace' : 'plateGorget', 0x47e);
      },
    },
    sells: [
      { item: 0x0efa, price: 18, stock: 10, buys: 9 }, // spellbook
      { item: 0x0fbf, price: 8, stock: 10 }, // scribes pen
      { item: 0x0e34, price: 5, stock: 20, buys: 3 }, // blank scroll
      { item: 'magic wizards hat', price: 11, stock: 10 },
      { item: 0x1f14, price: 15, stock: 10, buys: 8 }, // recall rune
      { item: 'refresh potion', price: 15, stock: 20, buys: 7 },
      { item: 'agility potion', price: 15, stock: 20, buys: 7 },
      { item: 'night sight potion', price: 15, stock: 20, buys: 7 },
      { item: 'lesser heal potion', price: 15, stock: 20, buys: 7 },
      { item: 'strength potion', price: 15, stock: 20, buys: 7 },
      { item: 'lesser cure potion', price: 15, stock: 20, buys: 7 },
      { item: 0x0f7a, price: 5, stock: 20, buys: 3 }, // black pearl
      { item: 0x0f7b, price: 5, stock: 20, buys: 3 }, // bloodmoss
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
      { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders silk
      { item: 0x0f8c, price: 3, stock: 20, buys: 2 }, // sulfurous ash
      ...scrollWares(1, 2),
    ],
    alsoBuys: scrollBuys(1, 2),
  }),
);
