import { creature } from '@uojs/server/scripting';
import { salvaged } from './_sea-creatures.ts';
import { KRAKEN } from './kraken.ts';

/**
 * A kraken, as a special salvage hook pulls one up (High Seas): in all as any other (kraken.ts),
 * but gone half an hour after it rises, and not kept over a restart (_sea-creatures.ts).
 */
export default creature('hpkraken', salvaged(KRAKEN));
