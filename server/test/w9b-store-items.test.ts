import { recordWindows } from './support/window-goldens.ts';

recordWindows('w9b-store-items');

/**
 * The store items' windows, as the game sends them: the flows of
 * `ej-store-crafts.test.ts` and `ej-veteran-rewards.test.ts` (the Anvil of
 * Artifacts, the transmogrification potion, the pet castle, the guildstone,
 * the pet whistle, Set Access), run again with every window they send held
 * to a golden. The golden was written before the windows moved onto the
 * window library, so it proves each is sent as it was.
 */
import './ej-store-crafts.test.ts';
import './ej-veteran-rewards.test.ts';
