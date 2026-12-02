import { creature } from '@uojs/server/scripting';
import { LAYER, hue, oneOf, wear } from '../_people.ts';
import { brighten, townsperson, ware } from '../_townsperson.ts';

/**
 * The gypsy maiden: sells and buys a provisioner's wares, each ware by its
 * graphic; the plant bowl, the drink, the small ship's deed, hair dye, the
 * chess and checker boards, the guild deed (before Samurai Empire), the bag
 * balls, the mahjong game, the salvage bag and the skin tingeing tincture by
 * name, being kinds of their own.
 */
export default creature(
  'gypsy maiden',
  townsperson('the gypsy maiden', 0, {
    outfit: {
      then: (self) => {
        const hat = oneOf(['jesterHat', 'bandana', 'skullCap', undefined] as const);
        if (hat) wear(self, hat, hue.bright());
        if (Math.random() < 0.5) wear(self, 'halfApron', hue.bright());
        brighten(self, [LAYER.pants, LAYER.outerLegs, LAYER.outerTorso, LAYER.shirt]);
      },
    },
    sells: [
      ware('plant bowl', 2),
      { item: 0x0f3f, price: 2, stock: 20, buys: 1 }, // arrow
      { item: 0x1bfb, price: 5, stock: 20, buys: 2 }, // bolt
      { item: 0x09b2, price: 15, stock: 20, buys: 7 }, // backpack
      { item: 0x0e79, price: 6, stock: 20, buys: 3 }, // pouch
      { item: 0x0e76, price: 6, stock: 20, buys: 3 }, // bag
      { item: 0x0a28, price: 6, stock: 20, buys: 3 }, // candle
      { item: 0x0f6b, price: 8, stock: 20, buys: 4 }, // torch
      { item: 0x0a25, price: 2, stock: 20, buys: 1 }, // lantern
      { item: 0x1c18, price: 10, stock: 20 }, // oil flask
      { item: 0x14fc, price: 12, stock: 20, buys: 6 }, // lockpick
      { item: 0x1713, price: 7, stock: 20, buys: 3 }, // floppy hat
      { item: 0x1714, price: 8, stock: 20, buys: 4 }, // wide brim hat
      { item: 0x1715, price: 10, stock: 20, buys: 5 }, // cap
      { item: 0x1716, price: 8, stock: 20, buys: 4 }, // tall straw hat
      { item: 0x1717, price: 7, stock: 20, buys: 3 }, // straw hat
      { item: 0x1718, price: 11, stock: 20, buys: 5 }, // wizards hat
      { item: 0x1db9, price: 10, stock: 20, buys: 5 }, // leather cap
      { item: 0x171a, price: 10, stock: 20, buys: 5 }, // feathered hat
      { item: 0x171b, price: 8, stock: 20, buys: 4 }, // tricorne hat
      { item: 0x1540, price: 6, stock: 20, buys: 3 }, // bandana
      { item: 0x1544, price: 7, stock: 20, buys: 3 }, // skull cap
      { item: 0x103b, price: 6, stock: 10 }, // bread loaf
      { item: 0x160a, price: 8, stock: 20 }, // lamb leg
      { item: 0x1608, price: 5, stock: 20 }, // chicken leg
      { item: 0x09b7, price: 17, stock: 20 }, // cooked bird
      ware('bottle of ale', 7),
      ware('bottle of wine', 7),
      ware('bottle of liquor', 7),
      ware('jug of cider', 13),
      { item: 0x0994, price: 3, stock: 20 }, // pear
      { item: 0x09d0, price: 3, stock: 20 }, // apple
      { item: 0x1422, price: 1, stock: 20, buys: 1 }, // beeswax
      { item: 0x0f84, price: 3, stock: 20 }, // garlic
      { item: 0x0f85, price: 3, stock: 20 }, // ginseng
      { item: 0x0f0e, price: 5, stock: 20, buys: 3 }, // bottle
      { item: 0x0ff1, price: 15, stock: 20, buys: 7 }, // red book
      { item: 0x0ff2, price: 15, stock: 20, buys: 7 }, // blue book
      { item: 0x0ff0, price: 15, stock: 20, buys: 7 }, // tan book
      { item: 0x0e7d, price: 14, stock: 20, buys: 7 }, // wooden box
      { item: 0x100e, price: 2, stock: 20 }, // key
      { item: 0x0a59, price: 5, stock: 20 }, // bedroll
      { item: 0x0de1, price: 2, stock: 20, buys: 1 }, // kindling
      ware('small ship deed', 10177),
      ware('hair dye', 60, 30),
      ware('chessboard', 2, 1),
      ware('checkerboard', 2, 1),
      { item: 0x0e1c, price: 2, stock: 20, buys: 1 }, // backgammon
      ware('mahjong game', 6, undefined, undefined, 'aos'),
      { item: 0x0fa7, price: 2, stock: 20, buys: 1 }, // dices
      ware('small bag ball', 3, undefined, undefined, 'aos'),
      ware('large bag ball', 3, undefined, undefined, 'aos'),
      // Only before Samurai Empire, whose guilds need no deed.
      { ...ware('guild deed', 12450, 6225), until: 'se' },
      ware('salvage bag', 1255, undefined, undefined, 'ml'),
      ware('skin tingeing tincture', 1255, undefined, undefined, 'sa'),
    ],
    alsoBuysGraphics: [
      { graphic: 0x0f25, price: 25 }, // amber
      { graphic: 0x0f16, price: 50 }, // amethyst
      { graphic: 0x0f15, price: 25 }, // citrine
      { graphic: 0x0f26, price: 100 }, // diamond
      { graphic: 0x0f10, price: 50 }, // emerald
      { graphic: 0x0f13, price: 37 }, // ruby
      { graphic: 0x0f11, price: 50 }, // sapphire
      { graphic: 0x0f0f, price: 62 }, // star sapphire
      { graphic: 0x0f18, price: 47 }, // tourmaline
      { graphic: 0x108a, price: 13 }, // gold ring
      { graphic: 0x1085, price: 13 }, // necklace
      { graphic: 0x1088, price: 13 }, // gold necklace
      { graphic: 0x1089, price: 13 }, // gold bead necklace
      { graphic: 0x108b, price: 13 }, // beads
      { graphic: 0x1086, price: 13 }, // gold bracelet
      { graphic: 0x1087, price: 13 }, // gold earrings
    ],
  }),
);
