import { skill } from '@uojs/server/scripting';
import type { ImbuingService } from '../crafting/imbuing.ts';

/**
 * Imbuing, from Stygian Abyss on: used from the skill list, it opens the
 * imbuing menu (game/crafting/imbuing.ts says what is done there). Before the
 * expansion, and wherever the imbuing system is not there, nothing.
 */
export default skill('Imbuing', {
  delay: 1,
  use(by) {
    by.engine.service<ImbuingService>('imbuing')?.open(by);
    return 1;
  },
});
