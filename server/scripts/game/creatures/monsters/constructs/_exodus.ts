import type { Being, Thing } from '@uojs/server/scripting';
import type { ExodusEncounter } from '../../../features/exodus/index.ts';

/**
 * What a creature of Exodus's (or of Lord Dupre's) leaves to the Exodus
 * Encounter as it dies, from High Seas (game/features/exodus/index.ts):
 * a Key to its killer or in its body, an exodus minion's mechanical
 * component.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export function exodusSlain(
  self: Being,
  killer: Being | undefined,
  corpse: Thing | undefined,
): void {
  self.engine.service<ExodusEncounter>('exodus-encounter')?.slain(self, killer, corpse);
}
