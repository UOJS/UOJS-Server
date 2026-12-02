import { creature } from '@uojs/server/scripting';
import { HAIR, LAYER, oneOf, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The Necromancer: sells and buys a necromancer's wares, each ware by its
 * graphic.
 */
export default creature(
  'necromancer',
  townsperson('the Necromancer', 0, {
    outfit: {
      then: (self) => {
        for (const { thing, layer } of self.worn())
          if (layer === LAYER.hair || layer === LAYER.facialHair) thing.remove();
        self.dress(oneOf([HAIR.short, HAIR.pigtails, HAIR.receding, HAIR.krisna]), LAYER.hair, {
          hue: 0x3c6,
        });
        wear(self, 'shoes', 0x151);
        wear(self, 'robe', 0x455);
        wear(self, 'fancyShirt', 0x455);
      },
    },
    sells: [
      { item: 0x0f7a, price: 5, stock: 20, buys: 3 }, // black pearl
      { item: 0x0f7b, price: 7, stock: 20, buys: 4 }, // bloodmoss
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f88, price: 4, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders silk
      { item: 0x0f8c, price: 4, stock: 20, buys: 2 }, // sulfurous ash
      { item: 0x0f78, price: 4, stock: 20, buys: 1, since: 'aos' }, // bat wing
      { item: 0x0f8f, price: 4, stock: 20, buys: 1, since: 'aos' }, // grave dust
      { item: 0x0f7d, price: 4, stock: 20, buys: 3, since: 'aos' }, // daemon blood
      { item: 0x0f8e, price: 4, stock: 20, buys: 3, since: 'aos' }, // nox crystal
      { item: 0x0f8a, price: 4, stock: 20, buys: 2, since: 'aos' }, // pig iron
      { item: 0x2253, price: 150, stock: 10, since: 'aos' }, // necromancer spellbook
      { item: 0x0fbf, price: 8, stock: 10 }, // scribes pen
      { item: 0x0e34, price: 5, stock: 20 }, // blank scroll
      { item: 0x1f14, price: 25, stock: 10, buys: 13 }, // recall rune
      { item: 0x0efa, price: 50, stock: 10, buys: 25 }, // spellbook
    ],
    alsoBuysGraphics: [
      { graphic: 0x1718, price: 15 }, // wizards hat
    ],
  }),
);
