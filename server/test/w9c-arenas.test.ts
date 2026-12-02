import { recordWindows } from './support/window-goldens.ts';

recordWindows('w9c-arenas');

/**
 * The arenas' and the Fire Casino's windows, as the game sends them: the
 * flows of `hs-arenas.test.ts` and `hs-casino.test.ts`, run again with every
 * window they send held to a golden. The golden was written before the
 * windows moved onto the window library, so it proves each is sent as it
 * was.
 */
import './hs-arenas.test.ts';
import './hs-casino.test.ts';
