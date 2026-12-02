import { item } from '@uojs/server/scripting';
import type { Honesty } from './honesty.ts';

/**
 * The lost and found box, from High Seas on (Publish 72): in the bank of each
 * virtue town, on Felucca and Trammel, fixed where it stands. A lost item
 * dropped on it is handed in for Honesty; anything else is not a lost item.
 * Double-clicked it does nothing. What it does is game/social/honesty.ts's.
 */
export default item('lost and found box', {
  graphic: 0x09a9,
  since: 'hs',
  onCreate: (thing) => thing.set('cliloc', 1151529),
  onLook: () => ({ cliloc: 1151529 }), // lost and found box
  onUse: () => undefined,
  onReceive: (box, given, by) =>
    by.engine.service<Honesty>('honesty')?.turnIn(box, given, by) ?? false,
});
