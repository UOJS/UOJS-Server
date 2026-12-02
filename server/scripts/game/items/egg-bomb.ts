import { item } from '@uojs/server/scripting';
import smokeBomb from './smoke-bomb.ts';

/**
 * An egg bomb, from Samurai Empire on: what a
 * cook makes of eggs and flour (90 to 120 Cooking), and does just what a
 * smoke bomb does (smoke-bomb.ts): fifty Ninjitsu, ten mana, and a hiding
 * with no fight to keep one from it. It looks like a smoke bomb (it has
 * the same graphic, 0x2808), so it is an egg bomb only when made as
 * one, and is called by its own name (1030249). One to an item, as before
 * Mondain's Legacy.
 */
export default item('egg bomb', {
  name: 'an egg bomb',
  graphic: 0x2808,
  since: 'se',
  ...(smokeBomb.script.onUse ? { onUse: smokeBomb.script.onUse } : {}),
  onLook: () => ({ cliloc: 1030249 }), // egg bomb
});
