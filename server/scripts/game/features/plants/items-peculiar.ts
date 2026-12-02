import { item } from '@uojs/server/scripting';

/**
 * What the peculiar plants give (game/features/plants/index.ts): the cocoa tree's
 * cocoa pulp (1080530), from Mondain's Legacy's Publish 55, which a cook
 * makes into cocoa butter and cocoa liquor; and the sugar canes' sack of
 * sugar (1080003), of the chocolatiers' recipes, which the sugar canes give
 * from Stygian Abyss's Publish 64.
 */

export default [
  item('cocoa pulp', {
    graphic: 0x0f7c,
    hue: 537,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1080530); // cocoa pulp
    },
  }),
  item('sack of sugar', {
    graphic: 0x1039,
    hue: 1121,
    since: 'ml',
    onCreate(thing) {
      thing.set('cliloc', 1080003); // Sack of sugar
    },
  }),
];
