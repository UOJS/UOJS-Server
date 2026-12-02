import { item, type Thing } from '@uojs/server/scripting';
import type { Beverages } from '../../items/beverages.ts';

/**
 * A mug of Fortune's Fire Grog, from High Seas (Publish 78, 31 August 2012):
 * what the drinks girls of Fortune's Fire Casino hand out
 * (game/features/fire-casino/index.ts). A glass mug holding one drink of liquor,
 * called "a mug of Fortune's Fire Grog" (1049515, 1153415) while it is full;
 * drunk, it is a mug like any other. Drinking it is as any liquor's
 * (game/items/beverages.ts).
 */

const beverages = (thing: Thing): Beverages | undefined =>
  thing.engine.service<Beverages>('beverages');
const full = (thing: Thing): boolean => {
  const state = beverages(thing)?.stateOf(thing);
  return state?.drink === 'liquor' && state.quantity > 0;
};

export default item('fortunes fire grog', {
  graphic: 0x09ee,
  since: 'hs',
  onCreate: (thing) => {
    thing.set('content', 'liquor');
    thing.set('quantity', 1);
  },
  onUse: (thing, by) => beverages(thing)?.use(by, thing),
  onLook: (thing) =>
    full(thing) ? { cliloc: 1049515, args: '#1153415' } : beverages(thing)?.nameOf(thing),
  tooltip: (thing) => beverages(thing)?.tooltip(thing) ?? [],
});
