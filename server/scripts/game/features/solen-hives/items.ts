import { item } from '@uojs/server/scripting';
import type { Translocation } from '../../items/translocation.ts';

/**
 * What the Solen hives yield, from Age of Shadows on: zoogi fungus, which
 * every solen carries, the powder of translocation the Solen Matriarch
 * makes of it, and the bag of sending the Ambitious Solen Queen gives. What the powder and the bag
 * do is in game/items/translocation.ts; the quests in index.ts.
 */
const translocation = (thing: {
  engine: { service<T extends object>(name: string): T | undefined };
}): Translocation | undefined => thing.engine.service<Translocation>('translocation');

const zoogiFungus = item('zoogi fungus', {
  name: 'zoogi fungus',
  graphic: 0x26b7,
  everyOne: true,
  since: 'aos',
});

const powder = item('powder of translocation', {
  name: 'powder of translocation',
  graphic: 0x26b8,
  everyOne: true,
  since: 'aos',
  onUse: (thing, by) => translocation(thing)?.usePowder(thing, by),
});

// A bag to look at, but not a container: what is dropped on it is not taken.
const bagOfSending = item('bag of sending', {
  name: 'a bag of sending',
  graphic: 0x0e76,
  since: 'aos',
  onCreate: (thing) => translocation(thing)?.newBag(thing),
  onUse: (thing, by) => translocation(thing)?.useBag(thing, by),
  onReceive: () => false,
  tooltip: (thing) => translocation(thing)?.bagTooltip(thing),
});

export default [zoogiFungus, powder, bagOfSending];
