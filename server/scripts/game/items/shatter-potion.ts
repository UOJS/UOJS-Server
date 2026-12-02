import { item } from '@uojs/server/scripting';
import type { ShatterPotions } from './shatter-potions.ts';

/**
 * The shatter potion (1115759), of High Seas' years: one of the rare potions
 * the King's Collection's barrel sponge gives (Publish 82), a store item and
 * so not in the game here; staff make the potion. Used, it is thrown at
 * someone and breaks the potions they carry (game/items/shatter-potions.ts).
 */
export default item('shatter potion', {
  graphic: 0x0f0d,
  hue: 60,
  since: 'hs',
  onCreate(thing) {
    thing.set('cliloc', 1115759); // Shatter Potion
  },
  onUse(thing, by) {
    by.engine.service<ShatterPotions>('shatter-potions')?.throwAt(by, thing);
  },
});
