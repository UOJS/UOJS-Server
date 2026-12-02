import { recordWindows } from './support/window-goldens.ts';

recordWindows('w9b-veteran-rewards');

/**
 * The veterans' rewards' windows, as the game sends them: the flows of
 * `veteran-rewards.test.ts`, `veteran-rewards-eras.test.ts` and
 * `veteran-reward-items.test.ts` (the reward chosen and confirmed, the
 * half-stretch stat offer, the wall decorations and the ankh, re-deeded;
 * the soulstone, the portal, the bracelets, the statue maker, the engraving
 * tool, Set Access), run again with every window they send held to a golden.
 * The golden was written before the windows moved onto the window library,
 * so it proves each is sent as it was.
 */
import './veteran-rewards.test.ts';
import './veteran-rewards-eras.test.ts';
import './veteran-reward-items.test.ts';
