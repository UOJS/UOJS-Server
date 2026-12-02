import { item, type Being } from '@uojs/server/scripting';

/**
 * The Sea Market's dockmaster's shipping crate (game/features/sea-market/index.ts),
 * from High Seas: a ship's hold unloaded, for its owner alone to open,
 * load back into the ship or destroy, from its menu.
 */
const market = (by: Being) =>
  by.engine.service<{ useCrate(crate: unknown, by: Being): void }>('sea-market');

export default item('shipping crate', {
  name: 'a shipping crate',
  graphic: 0x09a9,
  since: 'hs',
  onLook: (crate) =>
    typeof crate.data['ownerName'] === 'string'
      ? { cliloc: 1116515, args: crate.data['ownerName'] } // Shipping Crate for ~1_name~
      : undefined,
  onUse: (crate, by) => market(by)?.useCrate(crate, by),
});
