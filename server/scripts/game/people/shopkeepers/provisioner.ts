import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells what a traveller needs: packs, light, food and drink, arrows, hats,
 * books, a key, a bedroll, games, hair dye and a small ship's deed. Buys
 * most of them back, and gems and jewellery.
 *
 * The game's list and prices, with the mahjong game and the small and large
 * bag balls from Age of Shadows, the salvage bag from Mondain's Legacy and
 * the skin tingeing tincture from Stygian Abyss. The game dyes its hats a
 * colour of the shop's own; here they are sold plain. The third number is
 * what the shopkeeper pays for one, where it buys them at all: a price in
 * its own right, set by hand, usually near half. The fourth is how many it
 * stocks (twenty if not said).
 */
export default creature(
  'provisioner',
  townsperson('the provisioner', 0, {
    sells: [
      ware('plant bowl', 2),
      ware('arrow', 2, 1),
      ware('crossbow bolt', 5, 2),
      ware('backpack', 15, 7),
      ware('pouch', 6, 3),
      ware('bag', 6, 3),
      ware('candle', 6, 3),
      ware('torch', 8, 4),
      ware('lantern', 2, 1),
      ware('oil flask', 10),
      ware('lockpick', 12, 6),
      ware('floppy hat', 7, 3),
      ware('wide brim hat', 8, 4),
      ware('cap', 10, 5),
      ware('tall straw hat', 8, 4),
      ware('straw hat', 7, 3),
      ware('wizards hat', 11, 5),
      ware('leather cap', 10, 5),
      ware('feathered hat', 10, 5),
      ware('tricorne hat', 8, 4),
      ware('bandana', 6, 3),
      ware('skull cap', 7, 3),
      ware('loaf of bread', 6, undefined, 10),
      ware('leg of lamb', 8),
      ware('chicken leg', 5),
      ware('cooked bird', 17),
      ware('bottle of ale', 7),
      ware('bottle of wine', 7),
      ware('bottle of liquor', 7),
      ware('jug of cider', 13),
      ware('pear', 3),
      ware('apple', 3),
      ware('beeswax', 1, 1),
      ware('garlic', 3),
      ware('ginseng', 3),
      ware('empty bottle', 5, 3),
      ware('red book', 15, 7),
      ware('blue book', 15, 7),
      ware('tan book', 15, 7),
      ware('wooden box', 14, 7),
      ware('key', 2),
      ware('bedroll', 5),
      ware('kindling', 2, 1),
      ware('small ship deed', 10177),
      ware('hair dye', 60, 30),
      ware('chessboard', 2, 1),
      ware('checkerboard', 2, 1),
      ware('backgammon', 2, 1),
      ware('mahjong game', 6, undefined, undefined, 'aos'),
      ware('dices', 2, 1),
      ware('small bag ball', 3, undefined, undefined, 'aos'),
      ware('large bag ball', 3, undefined, undefined, 'aos'),
      // Only before Samurai Empire, whose guilds need no deed.
      { ...ware('guild deed', 12450, 6225), until: 'se' },
      ware('salvage bag', 1255, undefined, undefined, 'ml'),
      ware('skin tingeing tincture', 1255, undefined, undefined, 'sa'),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.hats,
    ],
    alsoBuys: {
      amber: 25,
      amethyst: 50,
      citrine: 25,
      diamond: 100,
      emerald: 50,
      ruby: 37,
      sapphire: 50,
      'star sapphire': 62,
      tourmaline: 47,
      'gold ring': 13,
      'silver ring': 10,
      necklace: 13,
      'gold necklace': 13,
      'gold bead necklace': 13,
      'silver necklace': 10,
      'silver bead necklace': 10,
      beads: 13,
      'gold bracelet': 13,
      'silver bracelet': 10,
      'gold earrings': 13,
      'silver earrings': 10,
    },
  }),
);
