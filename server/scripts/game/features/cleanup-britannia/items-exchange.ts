import { item } from '@uojs/server/scripting';
import type { CleanupBritannia } from './index.ts';

/**
 * The Cleanup Point Exchange (1158449), from Endless Journey (Publish 100): a
 * stone in the Britain Commons, where an account's characters pass their Clean
 * Up Britannia points between them (game/features/cleanup-britannia/index.ts places
 * it with the officers, and says what using it does).
 */
export default item('cleanup point exchange', {
  graphic: 0x0edd,
  hue: 1037,
  since: 'ej',
  onCreate: (stone) => stone.set('cliloc', 1158449),
  onLook: () => ({ cliloc: 1158449 }),
  onUse: (stone, by) =>
    stone.engine.service<CleanupBritannia>('cleanup-britannia')?.useExchange(stone, by),
});
