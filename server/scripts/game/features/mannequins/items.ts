import { item } from '@uojs/server/scripting';
import type { Mannequins } from './index.ts';

/**
 * The Mannequin Deed (1151602), from High Seas: a deed, blessed, used from
 * the pack in one's house to place a mannequin (game/features/mannequins/index.ts).
 * From Time of Legends it is one of 2015's holiday gifts (Publish 91,
 * game/features/holiday-gifts/_data.ts); staff may make it in any era from
 * High Seas.
 */
export default item('mannequin deed', {
  graphic: 0x14f0,
  alsoGraphics: [0x14ef],
  since: 'hs',
  onCreate(deed) {
    deed.set('cliloc', 1151602); // Mannequin Deed
    deed.set('blessed', true);
  },
  onUse: (deed, by) => deed.engine.service<Mannequins>('mannequins')?.useDeed(deed, by),
});
