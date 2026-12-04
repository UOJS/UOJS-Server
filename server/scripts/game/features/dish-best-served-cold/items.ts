import { item } from '@uojs/server/scripting';

/**
 * The things of "A Dish Best Served Cold" (features/dish-best-served-cold/index.ts), from High
 * Seas' Publish 69 (16 December 2010):
 *
 * - The arms of a Terathan Avenger (1150044), which one avenger in four carries
 *   (creatures/monsters/spiders-and-insects/terathan-avenger.ts), for Salis.
 * - The bowl of blackrock stew (1115752) a cook makes once Salis's recipe
 *   (604) is learnt: a bowl of rotworm stew and a small piece of blackrock,
 *   over a fire, of 30 to 70 Cooking (crafts.json), in the bane dragon's
 *   colour. Not to be eaten: "You don't want to eat this, it smells
 *   horrible. It looks like food for some kind of demon." (1115751).
 */

export default [
  item('terathan avenger arms', {
    graphic: 0x1b9d,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1150044); // Terathan Avenger arms
    },
  }),
  item('bowl of blackrock stew', {
    graphic: 0x2dba,
    hue: 1954,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1115752); // blackrock stew
      thing.set('weight', 2);
    },
    onUse(_thing, by) {
      by.tellCliloc(1115751); // You don't want to eat this, it smells horrible.  It looks like food for some kind of demon.
    },
  }),
];
