import { item } from '@uojs/server/scripting';
import type { Crafting } from './crafting.ts';

/**
 * A repair service contract: written by a smith (or,
 * from Age of Shadows on, a tailor, carpenter or bowyer) on a blank scroll,
 * it mends arms or armour at its writer's skill for whoever holds it, in a
 * town near a shopkeeper of its trade (game/crafting/crafting.ts). It says
 * who wrote it, and it is always of exceptional make.
 */
export default item('repair service contract', {
  name: 'a repair service contract',
  graphic: 0x14f0,
  hue: 0x1bc,
  onUse(contract, by) {
    by.engine.service<Crafting>('crafting')?.useContract(contract, by);
  },
  tooltip: (contract) => [
    ...(typeof contract.data['maker'] === 'string'
      ? [{ cliloc: 1050043, args: contract.data['maker'] }]
      : []), // crafted by ~1_NAME~
    { cliloc: 1060636 }, // exceptional
  ],
});
