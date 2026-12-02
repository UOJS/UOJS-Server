import { item } from '@uojs/server/scripting';

/**
 * A dungeon's hitching post (1025351), where a pet may be stabled as at an
 * animal trainer: Stable and Claim All in its menu (game/creatures/stables.ts).
 * High Seas' Gravewater Lake (Exploring the Deep) and Castle Blackthorn's
 * dungeon have one.
 */
export default item('dungeon hitching post', {
  graphic: 0x14e7,
  alsoGraphics: [0x14e8],
  onCreate(thing) {
    thing.set('cliloc', 1025351); // hitching post
  },
});
